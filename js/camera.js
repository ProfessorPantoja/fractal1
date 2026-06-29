// Câmera: estado de visualização independente da fórmula e das cores.
//   center   -> ponto central no plano complexo [x, y]
//   scale    -> "meia-altura" da vista em unidades do plano (quanto menor, mais zoom)
//   rotation -> rotação em radianos
//
// Esta camada é compartilhada por todas as fórmulas. A conversão tela->plano
// abaixo usa exatamente a mesma matemática do shader, para que os gestos
// (arrastar, pinça, rotação) caiam sempre no ponto certo do fractal.

export function makeCamera(view) {
  return { center: [view.center[0], view.center[1]], scale: view.scale, rotation: view.rotation };
}

// Converte um ponto da tela (clientX/clientY do evento) para coordenada complexa.
export function screenToComplex(cam, canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const dpr = canvas.width / rect.width;
  const fx = (clientX - rect.left) * dpr;
  // Eixo Y do WebGL aponta para cima; o da tela aponta para baixo -> inverte.
  const fy = canvas.height - (clientY - rect.top) * dpr;
  const minDim = Math.min(canvas.width, canvas.height);
  const ux = (fx - 0.5 * canvas.width) / minDim;
  const uy = (fy - 0.5 * canvas.height) / minDim;
  const co = Math.cos(cam.rotation);
  const s = Math.sin(cam.rotation);
  // Precisa ser EXATAMENTE a mesma matriz do shader. Em GLSL, mat2(co,-s,s,co)
  // é column-major, ou seja, a matriz [[co, s], [-s, co]]. Se aqui usarmos a
  // transposta, a conversão dedo->fractal gira ao contrário do desenho e o
  // arraste "perde a referência" depois de qualquer rotação.
  const rx = co * ux + s * uy;
  const ry = -s * ux + co * uy;
  return [cam.center[0] + rx * cam.scale, cam.center[1] + ry * cam.scale];
}

export const MIN_SCALE = 1e-7; // Limite de zoom para float de 32 bits (v1).
export const MAX_SCALE = 100;

export function clampScale(s) {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
}
