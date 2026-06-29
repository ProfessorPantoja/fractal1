// Renderizador WebGL. Roda a matemática do fractal na GPU (um cálculo por pixel),
// o que mantém tudo fluido ao arrastar e dar pinça no celular.
//
// O shader é GERADO dinamicamente a partir da fórmula selecionada. Há dois
// caminhos:
//   - PRECISÃO SIMPLES (float 32 bits): rápido, usado em zooms rasos.
//   - PRECISÃO ESTENDIDA ("double-float", dois floats por número, ~46 bits):
//     liga automaticamente em zooms profundos para o fractal não virar borrão.
//     Vale para as fórmulas que elevam ao quadrado (potência 2).

const VERT_SRC = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

// Aritmética complexa para precisão simples.
const COMPLEX_PRELUDE = `
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x*b.x - a.y*b.y, a.x*b.y + a.y*b.x); }
vec2 cpow(vec2 z, float p) {
  float r = length(z);
  if (r < 1e-12) return vec2(0.0);
  float ang = atan(z.y, z.x);
  float rp = pow(r, p);
  return rp * vec2(cos(p*ang), sin(p*ang));
}
`;

// Emulação de precisão dupla com pares de float (Dekker / Thall).
// Cada número vira vec2(hi, lo). Dá ~46 bits de mantissa.
const DS_PRELUDE = `
vec2 ds_set(float a) { return vec2(a, 0.0); }
vec2 ds_add(vec2 a, vec2 b) {
  float t1 = a.x + b.x;
  float e = t1 - a.x;
  float t2 = ((b.x - e) + (a.x - (t1 - e))) + a.y + b.y;
  float hi = t1 + t2;
  return vec2(hi, t2 - (hi - t1));
}
vec2 ds_neg(vec2 a) { return vec2(-a.x, -a.y); }
vec2 ds_sub(vec2 a, vec2 b) { return ds_add(a, ds_neg(b)); }
vec2 ds_abs(vec2 a) { return a.x < 0.0 ? ds_neg(a) : a; }
vec2 ds_mul(vec2 a, vec2 b) {
  float SPLIT = 8193.0;
  float cona = a.x * SPLIT;
  float conb = b.x * SPLIT;
  float a1 = cona - (cona - a.x);
  float b1 = conb - (conb - b.x);
  float a2 = a.x - a1;
  float b2 = b.x - b1;
  float c11 = a.x * b.x;
  float c21 = a2 * b2 + (a2 * b1 + (a1 * b2 + (a1 * b1 - c11)));
  float c2 = a.x * b.y + a.y * b.x;
  float t1 = c11 + c2;
  float e = t1 - c11;
  float t2 = a.y * b.y + ((c2 - e) + (c11 - (t1 - e))) + c21;
  float hi = t1 + t2;
  return vec2(hi, t2 - (hi - t1));
}
vec2 ds_scale2(vec2 a) { return vec2(2.0 * a.x, 2.0 * a.y); } // multiplicar por 2 é exato
`;

function paramDecls(formula) {
  return formula.params.map((p) => `uniform float u_p_${p.id};`).join('\n');
}

// ---- Shader de precisão simples (todas as fórmulas) ----
function buildSingle(formula) {
  const paramAliases = formula.params.map((p) => `  float p_${p.id} = u_p_${p.id};`).join('\n');
  const mappingInit = formula.mapping === 'julia'
    ? `vec2 z = c0; vec2 c = vec2(u_p_cR, u_p_cI);`
    : `vec2 z = vec2(0.0); vec2 c = c0;`;

  return `
precision highp float;
uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_scale;
uniform float u_rotation;
uniform float u_maxIter;
uniform vec3 u_palA, u_palB, u_palC, u_palD, u_interior;
uniform float u_colorScale, u_colorOffset;
${paramDecls(formula)}
${COMPLEX_PRELUDE}
vec3 palette(float t) { return u_palA + u_palB * cos(6.28318530718 * (u_palC * t + u_palD)); }
vec2 fractalStep(vec2 z, vec2 c) {
${paramAliases}
  ${formula.step}
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  float s = sin(u_rotation), co = cos(u_rotation);
  uv = mat2(co, -s, s, co) * uv;
  vec2 c0 = u_center + uv * u_scale;
  ${mappingInit}
  float n = 0.0; bool escaped = false;
  for (int i = 0; i < 3000; i++) {
    if (float(i) >= u_maxIter) break;
    z = fractalStep(z, c);
    if (dot(z, z) > 256.0) { escaped = true; break; }
    n += 1.0;
  }
  if (!escaped) { gl_FragColor = vec4(u_interior, 1.0); return; }
  float sn = n + 1.0 - log(log(length(z))) / log(2.0);
  float t = sn * 0.02 * u_colorScale + u_colorOffset;
  gl_FragColor = vec4(palette(fract(t)), 1.0);
}
`;
}

// ---- Shader de precisão estendida (fórmulas com potência 2) ----
function buildHi(formula) {
  // Pré-transformação do z antes de elevar ao quadrado.
  let pre = '';
  if (formula.dsKind === 'abs') pre = `zx = ds_abs(zx); zy = ds_abs(zy);`;
  else if (formula.dsKind === 'conj') pre = `zy = ds_neg(zy);`;

  const mappingInit = formula.mapping === 'julia'
    ? `vec2 zx = c0x, zy = c0y; vec2 cx = ds_set(u_p_cR), cy = ds_set(u_p_cI);`
    : `vec2 zx = ds_set(0.0), zy = ds_set(0.0); vec2 cx = c0x, cy = c0y;`;

  return `
precision highp float;
uniform vec2 u_resolution;
uniform vec2 u_centerX; // (hi, lo)
uniform vec2 u_centerY;
uniform vec2 u_scaleDs; // (hi, lo)
uniform float u_rotation;
uniform float u_maxIter;
uniform vec3 u_palA, u_palB, u_palC, u_palD, u_interior;
uniform float u_colorScale, u_colorOffset;
${paramDecls(formula)}
${DS_PRELUDE}
vec3 palette(float t) { return u_palA + u_palB * cos(6.28318530718 * (u_palC * t + u_palD)); }
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  float s = sin(u_rotation), co = cos(u_rotation);
  // Mesma rotação do shader simples e do camera.js: mat2(co,-s,s,co) em GLSL.
  float rx = co * uv.x + s * uv.y;
  float ry = -s * uv.x + co * uv.y;
  // c0 = center + (uv girado) * scale, tudo em precisão dupla.
  vec2 c0x = ds_add(u_centerX, ds_mul(ds_set(rx), u_scaleDs));
  vec2 c0y = ds_add(u_centerY, ds_mul(ds_set(ry), u_scaleDs));
  ${mappingInit}
  float n = 0.0; bool escaped = false;
  for (int i = 0; i < 3000; i++) {
    if (float(i) >= u_maxIter) break;
    ${pre}
    vec2 zx2 = ds_mul(zx, zx);
    vec2 zy2 = ds_mul(zy, zy);
    vec2 nzx = ds_add(ds_sub(zx2, zy2), cx);
    vec2 nzy = ds_add(ds_scale2(ds_mul(zx, zy)), cy);
    zx = nzx; zy = nzy;
    float mag = ds_add(ds_mul(zx, zx), ds_mul(zy, zy)).x;
    if (mag > 256.0) { escaped = true; break; }
    n += 1.0;
  }
  if (!escaped) { gl_FragColor = vec4(u_interior, 1.0); return; }
  float lz = length(vec2(zx.x, zy.x));
  float sn = n + 1.0 - log(log(lz)) / log(2.0);
  float t = sn * 0.02 * u_colorScale + u_colorOffset;
  gl_FragColor = vec4(palette(fract(t)), 1.0);
}
`;
}

// Limiar de zoom em que o float simples começa a falhar -> liga a alta precisão.
export const HI_PRECISION_SCALE = 1e-4;

function split(x) { const hi = Math.fround(x); return [hi, x - hi]; }

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
      || canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true });
    if (!this.gl) throw new Error('WebGL indisponível');
    this.program = null;
    this.uniforms = {};
    this.formula = null;
    this.hiPrecision = false;
    this.debugForceHi = null; // null = automático; true/false força (usado em testes)
    this._initQuad();
  }

  _initQuad() {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.quad = buf;
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Erro ao compilar shader: ' + log);
    }
    return sh;
  }

  _link(formula, hi) {
    const gl = this.gl;
    const vs = this._compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this._compile(gl.FRAGMENT_SHADER, hi ? buildHi(formula) : buildSingle(formula));
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Erro ao linkar programa: ' + gl.getProgramInfoLog(prog));
    }
    if (this.program) gl.deleteProgram(this.program);
    this.program = prog;
    this.hiPrecision = hi;

    gl.useProgram(prog);
    const names = [
      'u_resolution', 'u_rotation', 'u_maxIter',
      'u_palA', 'u_palB', 'u_palC', 'u_palD', 'u_interior',
      'u_colorScale', 'u_colorOffset',
      'u_center', 'u_scale', 'u_centerX', 'u_centerY', 'u_scaleDs',
    ];
    for (const p of formula.params) names.push('u_p_' + p.id);
    this.uniforms = {};
    for (const n of names) this.uniforms[n] = gl.getUniformLocation(prog, n);

    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }

  setFormula(formula) {
    this.formula = formula;
    this._link(formula, false);
  }

  // Garante que o programa compilado corresponde ao modo de precisão pedido.
  ensurePrecision(hi) {
    if (hi !== this.hiPrecision) this._link(this.formula, hi);
  }

  render(state) {
    const gl = this.gl;

    // Decide a precisão: profunda só se a fórmula suportar (potência 2) e o zoom exigir.
    const canHi = !!this.formula.dsKind && (state.params.power === undefined || state.params.power === 2);
    const wantHi = this.debugForceHi !== null && this.debugForceHi !== undefined
      ? (this.debugForceHi && canHi)
      : (canHi && state.camera.scale < HI_PRECISION_SCALE);
    this.ensurePrecision(wantHi);

    // IMPORTANTE: pegar as localizações DEPOIS de ensurePrecision (que pode
    // recompilar e trocar o objeto this.uniforms).
    const u = this.uniforms;

    gl.useProgram(this.program);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.u_resolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.u_rotation, state.camera.rotation);

    // Iterações sobem automaticamente com o zoom (mais detalhe ao mergulhar).
    const zoom = 1.5 / state.camera.scale;
    const iter = Math.min(3000, Math.round(state.maxIter * (1 + 0.4 * Math.max(0, Math.log10(zoom)))));
    gl.uniform1f(u.u_maxIter, iter);

    const p = state.palette;
    gl.uniform3fv(u.u_palA, p.a);
    gl.uniform3fv(u.u_palB, p.b);
    gl.uniform3fv(u.u_palC, p.c);
    gl.uniform3fv(u.u_palD, p.d);
    gl.uniform3fv(u.u_interior, p.interior);
    gl.uniform1f(u.u_colorScale, state.colorScale);
    gl.uniform1f(u.u_colorOffset, state.colorOffset);

    if (this.hiPrecision) {
      const cx = split(state.camera.center[0]);
      const cy = split(state.camera.center[1]);
      const sc = split(state.camera.scale);
      gl.uniform2f(u.u_centerX, cx[0], cx[1]);
      gl.uniform2f(u.u_centerY, cy[0], cy[1]);
      gl.uniform2f(u.u_scaleDs, sc[0], sc[1]);
    } else {
      gl.uniform2f(u.u_center, state.camera.center[0], state.camera.center[1]);
      gl.uniform1f(u.u_scale, state.camera.scale);
    }

    for (const param of this.formula.params) {
      gl.uniform1f(u['u_p_' + param.id], state.params[param.id]);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
