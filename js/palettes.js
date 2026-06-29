// Paletas de cor procedurais (estilo "cosine gradient" de Inigo Quilez).
// Cada paleta é definida por 4 vetores: cor(t) = a + b * cos(2π * (c*t + d)).
// Isso produz gradientes suaves e contínuos — essencial para a "smooth coloring".
// `interior` é a cor dos pontos que NÃO escapam (dentro do conjunto).

export const PALETTES = [
  {
    id: 'fogo',
    name: 'Fogo',
    a: [0.5, 0.25, 0.1], b: [0.5, 0.35, 0.2], c: [1.0, 1.0, 1.0], d: [0.0, 0.15, 0.25],
    interior: [0.02, 0.0, 0.0],
  },
  {
    id: 'oceano',
    name: 'Oceano',
    a: [0.2, 0.4, 0.55], b: [0.25, 0.35, 0.45], c: [1.0, 1.0, 1.0], d: [0.6, 0.55, 0.45],
    interior: [0.0, 0.02, 0.05],
  },
  {
    id: 'galaxia',
    name: 'Galáxia',
    a: [0.5, 0.45, 0.55], b: [0.5, 0.45, 0.55], c: [1.0, 1.0, 0.6], d: [0.8, 0.95, 0.35],
    interior: [0.02, 0.0, 0.04],
  },
  {
    id: 'neon',
    name: 'Neon',
    a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [2.0, 1.0, 0.0], d: [0.5, 0.2, 0.25],
    interior: [0.0, 0.0, 0.0],
  },
  {
    id: 'arco',
    name: 'Arco-íris',
    a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.0, 0.33, 0.67],
    interior: [0.0, 0.0, 0.0],
  },
  {
    id: 'mono',
    name: 'Clássico P&B',
    a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.5, 0.5, 0.5],
    interior: [0.0, 0.0, 0.0],
  },
];

// Gera uma string CSS de degradê para mostrar a paleta no botão de seleção.
export function paletteToCssGradient(p) {
  const stops = [];
  const N = 8;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = Math.round(255 * clamp01(p.a[0] + p.b[0] * Math.cos(2 * Math.PI * (p.c[0] * t + p.d[0]))));
    const g = Math.round(255 * clamp01(p.a[1] + p.b[1] * Math.cos(2 * Math.PI * (p.c[1] * t + p.d[1]))));
    const b = Math.round(255 * clamp01(p.a[2] + p.b[2] * Math.cos(2 * Math.PI * (p.c[2] * t + p.d[2]))));
    stops.push(`rgb(${r},${g},${b}) ${Math.round(t * 100)}%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

function clamp01(x) { return Math.max(0, Math.min(1, x)); }
