// Ponto de entrada: liga todas as peças (renderizador, câmera, gestos, painel)
// e mantém o estado central da aplicação.

import { Renderer } from './renderer.js';
import { getFormula, defaultParams } from './formulas.js';
import { PALETTES } from './palettes.js';
import { makeCamera } from './camera.js';
import { attachInput } from './input.js';
import { buildPanel } from './ui.js';

const canvas = document.getElementById('fractal-canvas');

// ----- Estado central -----
const state = {
  formulaId: 'mandelbrot',
  camera: null,
  params: {},
  palette: PALETTES[0],
  maxIter: 350,
  colorScale: 1.0,
  colorOffset: 0.0,
};

let renderer;
try {
  renderer = new Renderer(canvas);
} catch (e) {
  document.getElementById('no-webgl').hidden = false;
  console.error(e);
  throw e;
}

// ----- Qualidade adaptativa -----
// Renderiza em resolução menor durante gestos (fluido) e em cheia ao parar (nítido).
const DPR_CAP = Math.min(window.devicePixelRatio || 1, 2);
let interacting = false;
let idleTimer = null;

function resize() {
  const q = interacting ? 0.55 : 1.0;
  const w = Math.max(1, Math.floor(window.innerWidth * DPR_CAP * q));
  const h = Math.max(1, Math.floor(window.innerHeight * DPR_CAP * q));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
}

// ----- Loop de renderização sob demanda -----
let dirty = true;
function requestRender() { dirty = true; }
function frame() {
  if (dirty) {
    dirty = false;
    renderer.render(state);
    updateReadout();
  }
  requestAnimationFrame(frame);
}

// ----- Leitura de coordenadas -----
const readout = document.getElementById('coord-readout');
function updateReadout() {
  const c = state.camera;
  const zoom = (1.5 / c.scale);
  readout.textContent =
    `x: ${c.center[0].toFixed(6)}\n` +
    `y: ${c.center[1].toFixed(6)}\n` +
    `zoom: ${formatZoom(zoom)}  •  rot: ${(c.rotation * 180 / Math.PI).toFixed(0)}°`;
}
function formatZoom(z) {
  if (z >= 1e6) return z.toExponential(2) + '×';
  if (z >= 1000) return (z / 1000).toFixed(1) + 'k×';
  return z.toFixed(1) + '×';
}

// ----- Ações do painel -----
const panelContent = document.getElementById('panel-content');

const actions = {
  selectFormula(id) {
    state.formulaId = id;
    const f = getFormula(id);
    state.camera = makeCamera(f.defaultView);
    state.params = defaultParams(f);
    renderer.setFormula(f);
    rebuildPanel();
    requestRender();
  },
  selectPalette(id) {
    state.palette = PALETTES.find((p) => p.id === id) || PALETTES[0];
    rebuildPanel();
    requestRender();
  },
  setColor(patch) { Object.assign(state, patch); requestRender(); },
  setMaxIter(v) { state.maxIter = v; requestRender(); },
  paramsChanged() { requestRender(); },
};

function rebuildPanel() {
  buildPanel(panelContent, state, getFormula(state.formulaId), actions);
}

// ----- Barra de ferramentas -----
const panel = document.getElementById('panel');
document.getElementById('btn-panel').onclick = () => panel.classList.toggle('open');
document.getElementById('panel-handle').onclick = () => panel.classList.toggle('open');

document.getElementById('btn-reset').onclick = () => {
  const f = getFormula(state.formulaId);
  state.camera = makeCamera(f.defaultView);
  requestRender();
};

document.getElementById('btn-random').onclick = () => {
  const f = getFormula(state.formulaId);
  for (const p of f.params) {
    state.params[p.id] = p.min + Math.random() * (p.max - p.min);
  }
  rebuildPanel();
  requestRender();
};

document.getElementById('btn-save').onclick = () => {
  // Renderiza um quadro nítido e exporta como PNG.
  const wasInteracting = interacting;
  interacting = false;
  resize();
  renderer.render(state);
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fractal-${state.formulaId}-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
  });
  interacting = wasInteracting;
};

// ----- Gestos -----
attachInput(canvas, state, {
  onChange: requestRender,
  onInteractStart: () => {
    interacting = true;
    if (idleTimer) clearTimeout(idleTimer);
    resize();
    requestRender();
  },
  onInteractEnd: () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      interacting = false;
      resize();
      requestRender();
    }, 180);
  },
});

window.addEventListener('resize', () => { resize(); requestRender(); });

// ----- Inicialização -----
const startFormula = getFormula(state.formulaId);
state.camera = makeCamera(startFormula.defaultView);
state.params = defaultParams(startFormula);
renderer.setFormula(startFormula);
resize();
rebuildPanel();
requestRender();
frame();

// Gancho leve para inspeção/testes (não afeta o uso normal).
window.__fractal = { state, renderer, requestRender };
