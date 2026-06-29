// Camada de entrada (gestos). Funciona igual para qualquer fórmula porque só
// mexe na câmera. Suporta:
//   - 1 dedo / mouse  -> arrastar (pan)
//   - 2 dedos         -> pinça (zoom) + rotação, ancorados no ponto entre os dedos
//   - roda do mouse   -> zoom no cursor (desktop)
//   - duplo toque     -> centraliza no ponto tocado
//
// Técnica do "âncora": a cada movimento guardamos o ponto complexo sob os dedos
// ANTES de mexer na câmera e, depois de aplicar zoom/rotação, deslocamos o
// centro para manter aquele ponto exatamente sob os dedos. Isso dá a sensação
// natural de "agarrar" o fractal.

import { screenToComplex, clampScale } from './camera.js';

export function attachInput(canvas, state, { onChange, onInteractStart, onInteractEnd }) {
  let active = false;
  let prevTouches = null;     // gesto de 2 dedos
  let prevSingle = null;      // arrastar com 1 dedo / mouse
  let lastTapTime = 0;

  // Rotação só "engata" depois de uma torção deliberada dos dedos, para que a
  // pinça de zoom não gire o fractal sem querer.
  let gestureStartAng = 0;
  let rotEngaged = false;
  const ROT_DEADZONE = 0.18; // ~10 graus

  function changed() { onChange(); }

  // Normaliza diferença de ângulo para o intervalo [-π, π].
  function normAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  function midDistAngle(a, b) {
    const mx = (a.clientX + b.clientX) / 2;
    const my = (a.clientY + b.clientY) / 2;
    const dx = b.clientX - a.clientX;
    const dy = b.clientY - a.clientY;
    return { mx, my, dist: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) };
  }

  // Mantém `anchorComplex` sob o ponto de tela `(cx, cy)` após mudar a câmera.
  function keepAnchor(anchorComplex, cx, cy) {
    const after = screenToComplex(state.camera, canvas, cx, cy);
    state.camera.center[0] += anchorComplex[0] - after[0];
    state.camera.center[1] += anchorComplex[1] - after[1];
  }

  // ---------- Toque ----------
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    onInteractStart();
    active = true;
    if (e.touches.length === 2) {
      prevTouches = midDistAngle(e.touches[0], e.touches[1]);
      gestureStartAng = prevTouches.ang;
      rotEngaged = false;
      prevSingle = null;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      prevSingle = { x: t.clientX, y: t.clientY };
      prevTouches = null;
      // Detecta duplo toque.
      const now = Date.now();
      if (now - lastTapTime < 300) {
        const target = screenToComplex(state.camera, canvas, t.clientX, t.clientY);
        state.camera.center[0] = target[0];
        state.camera.center[1] = target[1];
        changed();
      }
      lastTapTime = now;
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length === 2 && prevTouches) {
      const cur = midDistAngle(e.touches[0], e.touches[1]);
      // Âncora = ponto sob o MEIO dos dedos na posição anterior.
      const anchor = screenToComplex(state.camera, canvas, prevTouches.mx, prevTouches.my);
      state.camera.scale = clampScale(state.camera.scale * (prevTouches.dist / Math.max(cur.dist, 1e-6)));
      // Só gira depois que a torção total passar da zona morta (evita giro acidental no zoom).
      if (!rotEngaged && Math.abs(normAngle(cur.ang - gestureStartAng)) > ROT_DEADZONE) {
        rotEngaged = true;
      }
      if (rotEngaged) {
        state.camera.rotation -= normAngle(cur.ang - prevTouches.ang);
      }
      keepAnchor(anchor, cur.mx, cur.my);
      prevTouches = cur;
      changed();
    } else if (e.touches.length === 1 && prevSingle) {
      const t = e.touches[0];
      const anchor = screenToComplex(state.camera, canvas, prevSingle.x, prevSingle.y);
      keepAnchor(anchor, t.clientX, t.clientY);
      prevSingle = { x: t.clientX, y: t.clientY };
      changed();
    }
  }, { passive: false });

  function endTouch(e) {
    if (e.touches.length === 0) {
      active = false;
      prevTouches = null;
      prevSingle = null;
      onInteractEnd();
    } else if (e.touches.length === 1) {
      // Passou de 2 para 1 dedo: reinicia o arrasto.
      const t = e.touches[0];
      prevSingle = { x: t.clientX, y: t.clientY };
      prevTouches = null;
    }
  }
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);

  // ---------- Mouse (desktop) ----------
  canvas.addEventListener('mousedown', (e) => {
    onInteractStart();
    active = true;
    prevSingle = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('mousemove', (e) => {
    if (!active || !prevSingle) return;
    const anchor = screenToComplex(state.camera, canvas, prevSingle.x, prevSingle.y);
    keepAnchor(anchor, e.clientX, e.clientY);
    prevSingle = { x: e.clientX, y: e.clientY };
    changed();
  });
  window.addEventListener('mouseup', () => {
    if (!active) return;
    active = false;
    prevSingle = null;
    onInteractEnd();
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const anchor = screenToComplex(state.camera, canvas, e.clientX, e.clientY);
    const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12;
    state.camera.scale = clampScale(state.camera.scale * factor);
    keepAnchor(anchor, e.clientX, e.clientY);
    onInteractStart();
    changed();
    onInteractEnd();
  }, { passive: false });
}
