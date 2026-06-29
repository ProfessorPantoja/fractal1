// Registro de fórmulas — cada fórmula é um "plugin" independente.
//
// Para adicionar uma nova fórmula no futuro, basta acrescentar um objeto aqui:
//   - id / name: identificação
//   - mapping: 'mandelbrot' (z0 = 0, c = ponto da tela)
//              'julia'      (z0 = ponto da tela, c = parâmetros cR/cI)
//   - params: lista de parâmetros (vira slider + ajuste fino automaticamente)
//   - defaultView: posição/zoom/rotação inicial bonita
//   - step: trecho GLSL que calcula UMA iteração: recebe (z, c) e retorna o próximo z.
//           Os parâmetros ficam disponíveis como p_<id> (ex: p_power).
//
// O painel de parâmetros e o shader são gerados a partir daqui — nada precisa
// ser alterado no resto do programa para suportar uma fórmula nova.

export const FORMULAS = [
  {
    id: 'mandelbrot',
    name: 'Mandelbrot',
    mapping: 'mandelbrot',
    defaultView: { center: [-0.5, 0.0], scale: 1.6, rotation: 0 },
    params: [
      { id: 'power', name: 'Potência', min: 2, max: 8, step: 0.001, value: 2 },
    ],
    step: `return cpow(z, p_power) + c;`,
    dsKind: 'plain', // alta precisão (zoom profundo) quando potência = 2
  },
  {
    id: 'julia',
    name: 'Julia',
    mapping: 'julia',
    defaultView: { center: [0.0, 0.0], scale: 1.7, rotation: 0 },
    params: [
      { id: 'power', name: 'Potência', min: 2, max: 8, step: 0.001, value: 2 },
      { id: 'cR', name: 'C real', min: -2, max: 2, step: 0.0001, value: -0.8 },
      { id: 'cI', name: 'C imaginário', min: -2, max: 2, step: 0.0001, value: 0.156 },
    ],
    step: `return cpow(z, p_power) + c;`,
    dsKind: 'plain',
  },
  {
    id: 'burningship',
    name: 'Burning Ship',
    mapping: 'mandelbrot',
    defaultView: { center: [-0.5, -0.5], scale: 0.65, rotation: 0 },
    params: [
      { id: 'power', name: 'Potência', min: 2, max: 8, step: 0.001, value: 2 },
    ],
    step: `vec2 a = vec2(abs(z.x), abs(z.y)); return cpow(a, p_power) + c;`,
    dsKind: 'abs',
  },
  {
    id: 'tricorn',
    name: 'Tricorn',
    mapping: 'mandelbrot',
    defaultView: { center: [0.0, 0.0], scale: 1.7, rotation: 0 },
    params: [
      { id: 'power', name: 'Potência', min: 2, max: 8, step: 0.001, value: 2 },
    ],
    step: `return cpow(vec2(z.x, -z.y), p_power) + c;`,
    dsKind: 'conj',
  },
];

export function getFormula(id) {
  return FORMULAS.find((f) => f.id === id) || FORMULAS[0];
}

// Cria um objeto de valores de parâmetro a partir dos defaults de uma fórmula.
export function defaultParams(formula) {
  const out = {};
  for (const p of formula.params) out[p.id] = p.value;
  return out;
}
