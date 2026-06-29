// Renderizador WebGL. Roda a matemática do fractal na GPU (um cálculo por pixel),
// o que mantém tudo fluido ao arrastar e dar pinça no celular.
//
// O shader é GERADO dinamicamente a partir da fórmula selecionada: o trecho GLSL
// da fórmula e seus parâmetros são injetados no template. Trocar de fórmula
// recompila o shader; mudar um parâmetro só atualiza um uniform (instantâneo).

const VERT_SRC = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

// Funções de aritmética complexa disponíveis para as fórmulas.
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

function buildFragSource(formula) {
  const paramUniforms = formula.params.map((p) => `uniform float u_p_${p.id};`).join('\n');
  const paramAliases = formula.params.map((p) => `  float p_${p.id} = u_p_${p.id};`).join('\n');
  const mappingInit = formula.mapping === 'julia'
    ? `vec2 z = c0; vec2 c = vec2(u_p_cR, u_p_cI);`
    : `vec2 z = vec2(0.0); vec2 c = c0;`;

  return `
precision highp float;

uniform vec2  u_resolution;
uniform vec2  u_center;
uniform float u_scale;
uniform float u_rotation;
uniform float u_maxIter;
uniform vec3  u_palA;
uniform vec3  u_palB;
uniform vec3  u_palC;
uniform vec3  u_palD;
uniform vec3  u_interior;
uniform float u_colorScale;
uniform float u_colorOffset;
${paramUniforms}

${COMPLEX_PRELUDE}

vec3 palette(float t) {
  return u_palA + u_palB * cos(6.28318530718 * (u_palC * t + u_palD));
}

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

  float n = 0.0;
  bool escaped = false;
  for (int i = 0; i < 3000; i++) {
    if (float(i) >= u_maxIter) break;
    z = fractalStep(z, c);
    if (dot(z, z) > 256.0) { escaped = true; break; }
    n += 1.0;
  }

  if (!escaped) {
    gl_FragColor = vec4(u_interior, 1.0);
    return;
  }

  // Smooth coloring: remove os "anéis" duros e deixa o degradê liso.
  float sn = n + 1.0 - log(log(length(z))) / log(2.0);
  float t = sn * 0.02 * u_colorScale + u_colorOffset;
  gl_FragColor = vec4(palette(fract(t)), 1.0);
}
`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
      || canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true });
    if (!this.gl) throw new Error('WebGL indisponível');
    this.program = null;
    this.uniforms = {};
    this.formula = null;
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

  // Recompila o shader para a fórmula dada e mapeia os uniforms.
  setFormula(formula) {
    const gl = this.gl;
    const vs = this._compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this._compile(gl.FRAGMENT_SHADER, buildFragSource(formula));
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Erro ao linkar programa: ' + gl.getProgramInfoLog(prog));
    }
    if (this.program) gl.deleteProgram(this.program);
    this.program = prog;
    this.formula = formula;

    gl.useProgram(prog);
    const names = [
      'u_resolution', 'u_center', 'u_scale', 'u_rotation', 'u_maxIter',
      'u_palA', 'u_palB', 'u_palC', 'u_palD', 'u_interior',
      'u_colorScale', 'u_colorOffset',
    ];
    for (const p of formula.params) names.push('u_p_' + p.id);
    this.uniforms = {};
    for (const n of names) this.uniforms[n] = gl.getUniformLocation(prog, n);

    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }

  render(state) {
    const gl = this.gl;
    const u = this.uniforms;
    gl.useProgram(this.program);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);

    gl.uniform2f(u.u_resolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.u_center, state.camera.center[0], state.camera.center[1]);
    gl.uniform1f(u.u_scale, state.camera.scale);
    gl.uniform1f(u.u_rotation, state.camera.rotation);
    gl.uniform1f(u.u_maxIter, state.maxIter);

    const p = state.palette;
    gl.uniform3fv(u.u_palA, p.a);
    gl.uniform3fv(u.u_palB, p.b);
    gl.uniform3fv(u.u_palC, p.c);
    gl.uniform3fv(u.u_palD, p.d);
    gl.uniform3fv(u.u_interior, p.interior);
    gl.uniform1f(u.u_colorScale, state.colorScale);
    gl.uniform1f(u.u_colorOffset, state.colorOffset);

    for (const param of this.formula.params) {
      gl.uniform1f(u['u_p_' + param.id], state.params[param.id]);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
