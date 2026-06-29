// Construção do painel de controle. Tudo aqui é GERADO a partir do estado e da
// fórmula atual — em especial, as linhas de parâmetro são criadas lendo
// `formula.params`, então qualquer fórmula nova ganha seus sliders + ajuste
// fino automaticamente, sem mexer neste arquivo.

import { FORMULAS } from './formulas.js';
import { PALETTES, paletteToCssGradient } from './palettes.js';

const STEP_OPTIONS = [1, 0.1, 0.01, 0.001, 0.0001];

export function buildPanel(container, state, formula, actions) {
  container.innerHTML = '';

  // ----- Fórmulas -----
  const fSec = section('Fórmula');
  const grid = el('div', 'formula-grid');
  for (const f of FORMULAS) {
    const b = el('button', 'formula-btn');
    b.textContent = f.name;
    if (f.id === state.formulaId) b.classList.add('active');
    b.onclick = () => actions.selectFormula(f.id);
    grid.appendChild(b);
  }
  fSec.appendChild(grid);
  container.appendChild(fSec);

  // ----- Parâmetros (com ajuste fino) -----
  const pSec = section('Parâmetros');
  for (const param of formula.params) {
    pSec.appendChild(paramRow(state, param, actions));
  }
  container.appendChild(pSec);

  // ----- Cores -----
  const cSec = section('Cores');
  const palGrid = el('div', 'palette-grid');
  for (const p of PALETTES) {
    const b = el('button', 'palette-btn');
    b.style.background = paletteToCssGradient(p);
    b.textContent = p.name;
    if (p.id === state.palette.id) b.classList.add('active');
    b.onclick = () => actions.selectPalette(p.id);
    palGrid.appendChild(b);
  }
  cSec.appendChild(palGrid);
  cSec.appendChild(sliderRow('Variação de cor', state.colorScale, 0.1, 5, 0.01,
    (v) => actions.setColor({ colorScale: v })));
  cSec.appendChild(sliderRow('Deslocamento de cor', state.colorOffset, 0, 1, 0.001,
    (v) => actions.setColor({ colorOffset: v })));
  container.appendChild(cSec);

  // ----- Renderização -----
  const rSec = section('Renderização');
  rSec.appendChild(sliderRow('Iterações (detalhe)', state.maxIter, 50, 2000, 10,
    (v) => actions.setMaxIter(v), true));
  container.appendChild(rSec);
}

// Linha de parâmetro: nome + valor editável + slider + ajuste fino (− passo +).
function paramRow(state, param, actions) {
  const row = el('div', 'param-row');

  const head = el('div', 'param-head');
  const name = el('span', 'param-name'); name.textContent = param.name;
  const valInput = el('input', 'param-value');
  valInput.type = 'text';
  valInput.value = fmt(state.params[param.id]);
  head.appendChild(name); head.appendChild(valInput);
  row.appendChild(head);

  const slider = el('input');
  slider.type = 'range';
  slider.min = param.min; slider.max = param.max; slider.step = param.step;
  slider.value = state.params[param.id];
  row.appendChild(slider);

  const fine = el('div', 'fine-controls');
  const minus = el('button', 'step-btn'); minus.textContent = '−';
  const stepSel = el('select', 'step-select');
  for (const s of STEP_OPTIONS) {
    const o = el('option'); o.value = s; o.textContent = '± ' + s;
    if (s === param.step) o.selected = true;
    stepSel.appendChild(o);
  }
  const plus = el('button', 'step-btn'); plus.textContent = '+';
  fine.appendChild(minus); fine.appendChild(stepSel); fine.appendChild(plus);
  row.appendChild(fine);

  function apply(v) {
    v = clamp(v, param.min, param.max);
    state.params[param.id] = v;
    slider.value = v;
    valInput.value = fmt(v);
    actions.paramsChanged();
  }

  slider.addEventListener('input', () => apply(parseFloat(slider.value)));
  valInput.addEventListener('change', () => {
    const v = parseFloat(valInput.value.replace(',', '.'));
    if (!isNaN(v)) apply(v);
  });
  minus.onclick = () => apply(state.params[param.id] - parseFloat(stepSel.value));
  plus.onclick = () => apply(state.params[param.id] + parseFloat(stepSel.value));

  // Expõe um atualizador para o botão "aleatorizar" refletir na UI.
  row._sync = () => { slider.value = state.params[param.id]; valInput.value = fmt(state.params[param.id]); };
  return row;
}

function sliderRow(label, value, min, max, step, onInput, integer = false) {
  const row = el('div', 'slider-row');
  const lab = el('label');
  const txt = el('span'); txt.textContent = label;
  const val = el('span'); val.textContent = integer ? Math.round(value) : fmt(value);
  lab.appendChild(txt); lab.appendChild(val);
  const s = el('input'); s.type = 'range';
  s.min = min; s.max = max; s.step = step; s.value = value;
  s.addEventListener('input', () => {
    const v = parseFloat(s.value);
    val.textContent = integer ? Math.round(v) : fmt(v);
    onInput(v);
  });
  row.appendChild(lab); row.appendChild(s);
  return row;
}

function section(title) {
  const s = el('div', 'section');
  const t = el('div', 'section-title'); t.textContent = title;
  s.appendChild(t);
  return s;
}

function el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function fmt(v) {
  if (Math.abs(v) >= 1000 || (v !== 0 && Math.abs(v) < 0.001)) return v.toPrecision(4);
  return parseFloat(v.toFixed(5)).toString();
}
