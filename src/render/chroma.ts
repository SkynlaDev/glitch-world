/* Effet chromatique (zombie chromatique, Steven qui a volé le prisme) : teinte arc-en-ciel qui défile
   par-dessus le sprite, et étincelles en pixels autour du corps. */
import { ctx } from './view';

/** Couleur de l'arc-en-ciel à l'instant t (deux tours par seconde), décalée de k sixièmes de tour. */
export const rainbow = (t: number, k = 0) => `hsl(${Math.floor((t * 720 + k * 60) % 360)} 100% 62%)`;

const off = document.createElement('canvas'), oc = off.getContext('2d')!;

/**
 * Redessine une case de planche teintée (seulement là où le sprite a des pixels), à l'opacité a.
 * color = une couleur, ou un nombre t : bandes arc-en-ciel qui défilent de haut en bas, façon « étoile ».
 */
export function tintOver(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, color: string | number, a: number) {
  if (off.width !== sw || off.height !== sh) { off.width = sw; off.height = sh }
  oc.globalCompositeOperation = 'source-over';
  oc.clearRect(0, 0, sw, sh);
  oc.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  oc.globalCompositeOperation = 'source-atop';
  if (typeof color === 'number') {
    // Bandes horizontales de 3 pixels de sprite, chacune une teinte, qui glissent vers le bas.
    const band = 3, shift = Math.floor(color * 24);
    for (let y = 0; y < sh; y += band) { oc.fillStyle = rainbow(0, Math.floor((y / band) - shift)); oc.fillRect(0, y, sw, band) }
  } else {
    oc.fillStyle = color;
    oc.fillRect(0, 0, sw, sh);
  }
  ctx.globalAlpha = a;
  ctx.drawImage(off, 0, 0, sw, sh, dx, dy, dw, dh);
  ctx.globalAlpha = 1;
}

/** Étincelles arc-en-ciel qui tournent autour d'un corps : (x, y) = pieds, h = hauteur du sprite, P = taille d'un pixel. */
export function sparkles(x: number, y: number, h: number, P: number, t: number, seed: number) {
  for (let i = 0; i < 6; i++) {
    const a = t * 3 + i * 1.047 + seed, r = h * (0.35 + 0.1 * Math.sin(t * 5 + i));
    const sx = x + Math.cos(a) * r, sy = y - h * 0.5 + Math.sin(a) * r * 0.8;
    if ((t * 8 + i) % 3 < 1) continue; // scintillement
    ctx.fillStyle = rainbow(t, i);
    ctx.fillRect(Math.round(sx / P) * P, Math.round(sy / P) * P, P, P);
    if (i % 2 === 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(sx / P) * P, Math.round(sy / P) * P - P, P, P) }
  }
}
