/* Onde de choc en vrai pixel art : des carrés de taille fixe (P), quel que soit le rayon de l'onde.
   Tout est calculé depuis l'âge de l'onde et sa graine : rien à mettre à jour dans la logique. */
import { TAU } from '../core/util';
import { WAVE_LIFE, WAVE_STYLES, type WaveStyle } from '../data/wave-styles';
import type { Fx } from '../game/state';
import { ctx } from './view';
import { rainbow } from './chroma';
import { G } from '../game/state';

/** Hasard déterministe dans [0, 1[ à partir d'entiers. */
const hash = (a: number, b = 0, c = 0) => {
  const h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return h - Math.floor(h);
};
const ease = (x: number) => 1 - (1 - x) ** 3;

/** Taille d'un pixel de l'onde, en pixels écran (comme les sprites : environ 1/13 d'unité). */
export const waveP = (S: number) => Math.max(2, Math.round(S / 13));

/**
 * Dessine une onde. cx, cy = centre à l'écran ; S = pixels par unité.
 * base : la couleur passée à l'effet (écho, sur kill) remplace la bande principale.
 */
export function drawWave(f: Fx, cx: number, cy: number, S: number) {
  const st: WaveStyle = WAVE_STYLES[f.st ?? 'base'];
  const P = waveP(S), seed = f.s ?? 0, t = f.t, u = t / WAVE_LIFE;
  const core = f.st === 'base' || !f.st ? f.c : st.core;
  // Expansion en 0,22 s, puis l'anneau se dissout pixel par pixel.
  const R = f.r * S * (0.3 + 0.7 * ease(Math.min(1, t / 0.22)));
  const fade = Math.max(0, (t - 0.16) / (WAVE_LIFE - 0.16));
  // La foudre clignote : une image sur trois plus pâle.
  const flick = st.shape === 'jagged' && Math.floor(t * 30) % 3 === 0 ? 0.45 : 1;
  // Les carrés d'une même couleur sont regroupés dans un seul tracé, rempli une fois (bien plus rapide que fillRect).
  const cell = (x: number, y: number) => ctx.rect(cx + Math.round(x / P) * P - P / 2, cy + Math.round(y / P) * P - P / 2, P, P);

  // Flash à l'impact : disque tramé au centre.
  if (t < 0.08) {
    ctx.globalAlpha = 0.8 * (1 - t / 0.08); ctx.fillStyle = st.flash; ctx.beginPath();
    const fr = Math.max(P * 2, R * 0.5), n = Math.ceil(fr / P);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++)
      if ((i + j) % 2 === 0 && (i * P) ** 2 + (j * P / 0.6) ** 2 < fr * fr) cell(i * P, j * P);
    ctx.fill();
  }

  // Anneau : 6 couches de pixels, du bord avant vers l'intérieur.
  const layers: [string, number][] = [[st.edge, 0], [core, 0.05], [core, 0.15], [st.trail, 0.3], [st.trail, 0.45], [st.trail, 0.6]];
  const da = (0.8 * P) / Math.max(R, P);
  const zig = Math.floor(t * 20);
  for (let L = 0; L < layers.length; L++) {
    const [col, early] = layers[L];
    // Chromatique : chaque couche a sa couleur de l'arc-en-ciel, qui défile.
    ctx.fillStyle = f.st === 'chroma' && L > 0 ? rainbow(G.t, L) : col; ctx.globalAlpha = flick;
    const rl = R - L * P;
    if (rl <= P) continue;
    ctx.beginPath();
    for (let a = 0; a < TAU; a += da) {
      const k = Math.round(a / da);
      // Dissolution : chaque pixel disparaît à son tour ; la traînée part plus tôt.
      if (hash(k, L, seed) < fade + early) continue;
      if (L >= 3 && (k + L) % 2) continue; // traînée tramée
      let off = 0;
      if (st.shape === 'wavy') off = Math.round(Math.sin(a * 9 + t * 25 + seed) * 1.3);
      else if (st.shape === 'jagged') off = Math.round((hash(Math.floor(a * 7), zig, seed) - 0.5) * 4);
      // Glace : pics de cristal fixes, pointus (le bord avant monte de 3 pixels au centre du pic).
      else if (st.shape === 'spiky') { const q = (a * 10 + seed) % 1, h = Math.max(0, 1 - Math.abs(q - 0.5) * 6); off = L < 2 ? Math.round(h * 3) : 0 }
      const rr = rl + off * P;
      cell(Math.cos(a) * rr, Math.sin(a) * rr * 0.6);
    }
    ctx.fill();
  }

  // Particules le long de l'anneau.
  const n = Math.max(10, Math.min(40, Math.round(f.r * 8)));
  for (let i = 0; i < n; i++) {
    const a = hash(i, 1, seed) * TAU, born = hash(i, 2, seed) * 0.1, tt = t - born;
    if (tt <= 0) continue;
    const r0 = f.r * S * (0.55 + 0.45 * hash(i, 3, seed)), big = hash(i, 4, seed) < 0.3;
    const x0 = Math.cos(a) * r0, y0 = Math.sin(a) * r0 * 0.6;
    if (st.bit === 'debris' || st.bit === 'shard') {
      // Éclat de bitume : part vers l'extérieur en cloche, retombe et disparaît.
      const v = 1.5 + 2 * hash(i, 5, seed), up = 2.5 + 2 * hash(i, 6, seed), z = up * tt - 14 * tt * tt;
      if (z < 0) continue;
      ctx.globalAlpha = 1; ctx.fillStyle = st.bits[i % st.bits.length]; ctx.beginPath();
      const x = x0 + Math.cos(a) * v * tt * S, y = y0 + Math.sin(a) * v * tt * S * 0.6 - z * S;
      if (st.bit === 'shard') { cell(x, y); cell(x, y - P); if (big) cell(x, y - 2 * P) } // éclat de glace : fin et vertical
      else { cell(x, y); cell(x + P, y); if (big) { cell(x, y - P); cell(x + P, y - P) } }
      ctx.fill();
    } else if (st.bit === 'flame') {
      // Flammèche : monte en ondulant, passe du jaune au rouge sombre, rétrécit.
      const life = 0.3 + 0.2 * hash(i, 5, seed), q = tt / life;
      if (q >= 1) continue;
      ctx.globalAlpha = 1; ctx.fillStyle = st.bits[Math.min(st.bits.length - 1, Math.floor(q * st.bits.length))]; ctx.beginPath();
      const x = x0 + Math.sin(tt * 18 + i) * P, y = y0 - tt * (1.2 + hash(i, 6, seed)) * S;
      // Langue de feu : 2 pixels de large, haute au début, réduite à une braise à la fin.
      cell(x, y); cell(x + P, y);
      if (q < 0.6) { cell(x, y - P); cell(x + P, y - P); cell(x + (i % 2 ? P : 0), y - 2 * P) }
      if (big && q < 0.4) cell(x + (i % 2 ? 0 : P), y - 3 * P);
      ctx.fill();
    } else {
      // Étincelle : trait court et rapide qui file vers l'extérieur.
      const life = 0.12 + 0.15 * hash(i, 5, seed);
      if (tt >= life) continue;
      ctx.globalAlpha = 1; ctx.fillStyle = st.bits[i % st.bits.length]; ctx.beginPath();
      const d = tt * 7 * S, len = big ? 4 : 2;
      for (let s = 0; s < len; s++) cell(x0 + Math.cos(a) * (d + s * P), y0 + Math.sin(a) * (d + s * P) * 0.6);
      ctx.fill();
    }
  }

  // Foudre : arcs en zigzag du centre vers l'anneau pendant l'expansion, redessinés 20 fois par seconde.
  if (st.shape === 'jagged' && t < 0.2) {
    ctx.globalAlpha = flick; ctx.fillStyle = st.edge; ctx.beginPath();
    for (let b = 0; b < 4; b++) {
      let a = hash(b, zig, seed) * TAU, r = 0;
      while (r < R) {
        const step = P * 2;
        a += (hash(b, r, zig + seed) - 0.5) * 0.9;
        for (let s = 0; s < 2; s++) { r += step / 2; cell(Math.cos(a) * r, Math.sin(a) * r * 0.6) }
      }
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Arc électrique (fragment Foudre) entre deux points écran : zigzag en pixels, redessiné à chaque image. */
export function drawBolt(f: Fx, x0: number, y0: number, x1: number, y1: number, S: number) {
  const st = WAVE_STYLES.foudre, P = waveP(S), seed = f.s ?? 0, zig = Math.floor(f.t * 30);
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / P));
  const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1);
  const snap = (v: number) => Math.round(v / P) * P;
  for (const [col, w] of [[st.trail, 1], [st.edge, 0]] as [string, number][]) {
    ctx.globalAlpha = 1 - f.t / 0.18; ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const q = i / n, k = Math.sin(q * Math.PI);
      const off = (hash(Math.floor(i / 2), zig, seed) - 0.5) * 3 * P * k;
      const x = x0 + (x1 - x0) * q + nx * off, y = y0 + (y1 - y0) * q + ny * off;
      ctx.rect(snap(x) - P / 2 - w * P, snap(y) - P / 2, P * (1 + 2 * w), P);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Zombie qui brûle (fragment Feu) : petites flammes en pixels au-dessus de sa tête. top = haut du sprite. */
export function drawBurn(x: number, top: number, S: number, t: number, id: number) {
  const P = waveP(S), cols = WAVE_STYLES.feu.bits;
  for (let i = 0; i < 3; i++) {
    const ph = (t * 3 + i / 3 + id * 0.37) % 1, fx = x + (i - 1) * 2 * P + Math.sin(t * 15 + i + id) * P / 2;
    const fy = top + P - ph * 3 * P;
    ctx.fillStyle = cols[Math.min(cols.length - 1, Math.floor(ph * cols.length))];
    ctx.fillRect(Math.round(fx / P) * P, Math.round(fy / P) * P, P, ph < 0.5 ? 2 * P : P);
  }
}

/**
 * Zombie dans un glaçon (fragment Glace) : bloc de glace translucide qui l'enferme, bords en pixels,
 * reflets blancs, base plus épaisse. left = la dernière demi-seconde, le bloc se fissure et clignote.
 * top = haut du sprite ; (x, y) = pieds.
 */
export function drawIceBlock(x: number, y: number, top: number, S: number, id: number, t: number, left: number) {
  const P = waveP(S), [white, pale, blue] = WAVE_STYLES.glace.bits, sn = (v: number) => Math.round(v / P) * P;
  const h = y - top, w = h * 0.78;
  const x0 = sn(x - w / 2), x1 = sn(x + w / 2), y0 = sn(top - P), y1 = sn(y + P);
  if (left < 0.5 && Math.floor(t * 16) % 2) return; // dégel imminent : le bloc clignote
  // Corps du bloc : bleu translucide, plus dense en bas.
  ctx.globalAlpha = 0.38; ctx.fillStyle = pale;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.globalAlpha = 0.3; ctx.fillStyle = blue;
  ctx.fillRect(x0, sn(y - h * 0.3), x1 - x0, y1 - sn(y - h * 0.3));
  // Arêtes : contour clair, côté droit et bas plus sombres (volume).
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = pale; ctx.fillRect(x0, y0, x1 - x0, P); ctx.fillRect(x0, y0, P, y1 - y0);
  ctx.fillStyle = blue; ctx.fillRect(x1 - P, y0, P, y1 - y0); ctx.fillRect(x0, y1 - P, x1 - x0, P);
  // Reflets : diagonale blanche en haut à gauche, éclat qui glisse.
  ctx.fillStyle = white;
  for (let k = 0; k < 3; k++) ctx.fillRect(x0 + (2 + k) * P, y0 + (4 - k) * P, P, P);
  const g = ((t * 0.8 + hash(id, 9)) % 1) * (y1 - y0 - 4 * P);
  ctx.fillRect(x1 - 3 * P, sn(y0 + 2 * P + g), P, 2 * P);
  // Fissures quand le glaçon va céder.
  if (left < 0.8) {
    ctx.fillStyle = white;
    let cx = sn(x + (hash(id, 4) - 0.5) * w * 0.4), cy = y0 + P;
    while (cy < y1 - P) { ctx.fillRect(cx, cy, P, P); cy += P; cx += (hash(id, cy, 5) < 0.5 ? -P : P) * (hash(id, cy, 6) < 0.5 ? 1 : 0) }
  }
  ctx.globalAlpha = 1;
}

/** Zombie ralenti par la Glace (sans être gelé) : givre en pixels à ses pieds et quelques cristaux qui tombent. */
export function drawChill(x: number, y: number, top: number, S: number, id: number, t: number) {
  const P = waveP(S), [white, pale, blue] = WAVE_STYLES.glace.bits, sn = (v: number) => Math.round(v / P) * P;
  ctx.globalAlpha = 0.9;
  for (let i = -3; i <= 3; i++) {
    ctx.fillStyle = Math.abs(i) === 3 ? blue : (i + id) % 3 ? pale : white;
    ctx.fillRect(sn(x + i * P), sn(y), P, P);
    if (Math.abs(i) < 2 && hash(id, i, 8) < 0.6) { ctx.fillStyle = pale; ctx.fillRect(sn(x + i * P), sn(y - P), P, P) }
  }
  for (let i = 0; i < 2; i++) {
    const q = (t * 1.5 + i * 0.5 + hash(id, i)) % 1;
    ctx.fillStyle = white;
    ctx.fillRect(sn(x + (hash(id, i, 4) - 0.5) * (y - top) * 0.6), sn(top + (y - top) * q), P, P);
  }
  ctx.globalAlpha = 1;
}
