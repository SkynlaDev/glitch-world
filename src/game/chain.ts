import { R, TAU, hyp } from '../core/util';
import { FRAG_IDS, type FragId } from '../data/fragments';
import type { WaveStyleId } from '../data/wave-styles';
import { G, hooks, shake, wCrit, wCritD, type Enemy, type Weapon } from './state';
import { hit, near } from './world';

/** Ce que produit la lecture d'une chaîne de fragments, de gauche à droite à partir de `from`. */
export interface WaveSpec {
  /** Multiplicateur de dégâts (Surcharge). */
  mult: number;
  /** Nombre de répétitions 0,4 s plus tard (Écho), plafonné à 4. */
  echo: number;
  /** Niveaux de division en 3 (Scission), plafonné à 2 : 1 → 3 ondes, 2 → 9 ondes. */
  split: number;
  /** Aspire au lieu de repousser (Inversion). */
  pull: boolean;
  /** Index du premier fragment après « Sur kill → » (−1 = pas de déclencheur). */
  payload: number;
  /** Nombre d'ondes déclenchées par zombie tué (Boucle devant « Sur kill → »). */
  trig: number;
  /** Éléments : nombre de Feu (brûlure) et de Foudre (arcs) actifs ; style = dernier élément lu. */
  burn: number; shock: number; chill: number; style: WaveStyleId | null;
}

/** Feu : la brûlure inflige BURN.part × les dégâts de l'onde (× nombre de Feu) sur BURN.dur s, par tics. */
export const BURN = { part: 0.5, dur: 2, tick: 0.5 };
/** Foudre : chaque zombie touché lance un arc vers le plus proche (portée en u), qui prend part × les dégâts. */
export const SHOCK = { part: 0.4, range: 2 };
/**
 * Glace : chaque coup ralentit (vitesse × slow pendant slowDur s) et a `chance` de geler.
 * Gel = glaçon de dur s : immobile, ni recul ni attaque, dégâts subis × vuln. Chance cumulée avec plusieurs Glace :
 * 1 − (1 − chance)^n. Après le dégel, immunisé immune s. boss = le boss peut-il être gelé (sinon seulement ralenti).
 * Valeurs modifiables : les futures bénédictions (chance, durée, boss) les augmenteront ici.
 */
export const CHILL = { slow: 0.5, slowDur: 2, chance: 0.2, dur: 2, vuln: 1.25, immune: 1.5, boss: false };
/** Chance de geler pour n fragments Glace. */
export const freezeChance = (n: number) => 1 - (1 - CHILL.chance) ** n;

export function compile(slots: readonly (FragId | null)[], from = 0): WaveSpec {
  const s: WaveSpec = { mult: 1, echo: 0, split: 0, pull: false, payload: -1, trig: 1, burn: 0, shock: 0, chill: 0, style: null };
  let rep = 1;
  for (let i = from; i < slots.length; i++) {
    const f = slots[i];
    if (!f) continue;
    if (f === 'boucle') { rep *= 2; continue }
    if (f === 'surkill') { s.payload = i + 1; s.trig = Math.min(rep, 4); break }
    for (let k = 0; k < rep; k++) {
      if (f === 'echo') s.echo++;
      else if (f === 'scission') s.split++;
      else if (f === 'inversion') s.pull = true;
      else if (f === 'surcharge') s.mult *= 1.6;
      else if (f === 'feu') { s.burn++; s.style = 'feu' }
      else if (f === 'foudre') { s.shock++; s.style = 'foudre' }
      else if (f === 'glace') { s.chill++; s.style = 'glace' }
    }
    rep = 1;
  }
  s.echo = Math.min(s.echo, 4);
  s.split = Math.min(s.split, 2);
  return s;
}

/** Profondeur maximale des réactions en chaîne (un kill qui déclenche une onde qui tue…). */
export const MAX_DEPTH = 3;
const ECHO_DT = 0.4;

interface Pulse { x: number; y: number; r: number }

/** Scission : chaque niveau remplace une onde par 3 cercles de la MOITIÉ de sa taille, dont les centres forment
 *  un triangle autour du sien (pointe devant le joueur), à 0,5 × son rayon. Chaque cercle passe par Steven et
 *  ne dépasse pas la portée d'origine ; ils se recoupent deux à deux. Pas un ×3 immédiat : ce sont les bonus
 *  de portée (cartes, Perche, Gonflette) qui font grossir les cercles et les chevauchements. Dégâts pleins. */
export const SPLIT = { dmg: 1, off: 0.5, r: 0.5 };
export function splitPulses(x: number, y: number, r: number, levels: number, a0: number): Pulse[] {
  let ps: Pulse[] = [{ x, y, r }];
  for (let l = 0; l < levels; l++)
    ps = ps.flatMap((p) => [0, 1, 2].map((k) => {
      const a = a0 + l * (TAU / 6) + (k * TAU) / 3;
      return { x: p.x + Math.cos(a) * p.r * SPLIT.off, y: p.y + Math.sin(a) * p.r * SPLIT.off, r: p.r * SPLIT.r };
    }));
  return ps;
}

/** Angle du regard de Steven (8 directions, voir dirIndex). */
const faceAngle = () => ((2 - G.p.dir) * Math.PI) / 4;

/**
 * Lance l'attaque de l'arme à partir du fragment `from`.
 * main = onde d'origine de l'haltère (gonflette, fissure, gros son) ; sinon onde secondaire (écho, scission, déclenchée).
 */
/** Éléments d'une onde (Feu, Foudre, Glace et le style qui va avec). */
type Elem = Pick<WaveSpec, 'burn' | 'shock' | 'chill' | 'style'>;
/**
 * Lit la chaîne à partir de `from`. Une onde déclenchée (Sur kill →) sans élément à elle hérite
 * de l'élément de l'onde qui l'a lancée ; si un élément est placé après le déclencheur, c'est lui qui compte.
 */
export function specAt(slots: readonly (FragId | null)[], from: number, parent?: Elem): WaveSpec {
  const s = compile(slots, from);
  if (parent && !s.burn && !s.shock && !s.chill) Object.assign(s, { burn: parent.burn, shock: parent.shock, chill: parent.chill, style: parent.style });
  return s;
}

export function castChain(w: Weapon, x: number, y: number, from: number, depth: number, R0: number, dmg: number, main: boolean, parent?: Elem) {
  const s = specAt(G.slots, from, parent);
  const pulses = splitPulses(x, y, R0, s.split, depth === 0 ? faceAngle() : G.t * 2.3);
  const dm = dmg * s.mult * SPLIT.dmg ** s.split;
  const onKill = (kx: number, ky: number) => {
    if (s.payload < 0 || depth >= MAX_DEPTH || G.chainBudget < 1) return;
    G.chainBudget--;
    for (let k = 0; k < s.trig; k++)
      G.later.push({ t: 0.08 + 0.12 * k, fn: () => castChain(w, kx, ky, s.payload, depth + 1, Math.max(1.1, R0 * 0.5), dmg * 0.6, false, s) });
  };
  const fire = (echo: number) => {
    let n = 0;
    for (const p of pulses) n += pulse(w, p, dm, s, onKill, depth > 0 ? '#ff2e88' : echo ? '#a9a4bc' : '#d6d2e2');
    if (main && echo === 0) slamFeel(x, y, R0, n, s.style ?? G.wstyle);
    else hooks.sfx('glitch', n);
  };
  fire(0);
  for (let e = 1; e <= s.echo; e++) G.later.push({ t: ECHO_DT * e, fn: () => fire(e) });
}

/** Une onde : touche les ennemis du disque, les repousse (ou les aspire avec Inversion), signale chaque kill. Rend le nombre de touchés. */
function pulse(w: Weapon, p: Pulse, dm: number, s: WaveSpec, onKill: (x: number, y: number) => void, col: string): number {
  const pull = s.pull, touched: Enemy[] = [];
  let n = 0;
  near(p.x, p.y, p.r + 1.5, (e) => {
    const dx = e.x - p.x, dy = e.y - p.y, d = hyp(dx, dy) || 1;
    if (d >= p.r + e.r) return;
    const c = R() < wCrit(w), dd = c ? dm * wCritD(w) : dm;
    // Glace : ralentit toujours ; parfois gèle (avant le coup, pour que ce coup profite déjà de la fragilité).
    if (s.chill) {
      e.slowT = CHILL.slowDur;
      const can = !(e.chillT && e.chillT > 0) && !(e.chillCd && e.chillCd > 0) && (!e.boss || CHILL.boss);
      if (can && R() < freezeChance(s.chill)) { e.chillT = CHILL.dur; e.kx = e.ky = 0 }
    }
    hit(e, dd, c); n++;
    touched.push(e);
    // Feu : la brûlure se rallume (la plus forte l'emporte), elle ne se cumule pas.
    if (s.burn && !e.dead) { e.burnT = BURN.dur; e.burnD = Math.max(e.burnD ?? 0, (dd * BURN.part * s.burn) / BURN.dur) }
    if (e.dead) { onKill(e.x, e.y); return }
    if (e.d.noKnock) return;
    if (pull) { const f = Math.min(9, d * 4); e.kx -= (dx / d) * f; e.ky -= (dy / d) * f }
    else { e.kx += (dx / d) * 7; e.ky += (dy / d) * 7 } // L'onde de choc repousse toujours (sauf Inversion, qui aspire).
  });
  if (G.fx.length < 120) G.fx.push({ k: 'wave', x: p.x, y: p.y, c: col, r: p.r, dir: 1, t: 0, st: s.style ?? G.wstyle, s: Math.floor(R() * 1000) });
  if (s.shock) for (const e of touched) shock(e, dm * SHOCK.part, s.shock, onKill);
  return n;
}

/** Ressenti de l'onde principale : son et tremblement selon le nombre d'ennemis écrasés, fissure, micro-gel à 8+. */
/** Foudre : depuis un zombie touché, arcs vers les `count` zombies les plus proches (portée SHOCK.range). */
function shock(from: Enemy, dm: number, count: number, onKill: (x: number, y: number) => void) {
  const c: [number, Enemy][] = [];
  near(from.x, from.y, SHOCK.range + 1, (o) => {
    if (o === from || o.dead) return;
    const d = hyp(o.x - from.x, o.y - from.y);
    if (d < SHOCK.range) c.push([d, o]);
  });
  c.sort((a, b) => a[0] - b[0]);
  for (const [, o] of c.slice(0, count)) {
    hit(o, dm, false, 'arc');
    if (G.fx.length < 160) G.fx.push({ k: 'bolt', x: from.x, y: from.y - 0.5, tx: o.x, ty: o.y - 0.5, c: '#fff35c', r: 0, dir: 1, t: 0, s: Math.floor(R() * 1000) });
    if (o.dead) onKill(o.x, o.y);
  }
}

function slamFeel(x: number, y: number, r: number, n: number, st: WaveStyleId) {
  const pl = G.p;
  pl.st = Math.min(25, pl.st + n);
  if (n) pl.lastHit = 0;
  hooks.sfx('slam', n);
  const k = Math.min(n, 12);
  shake(0.1 + 0.012 * k, 2 + 0.5 * k);
  if (n >= 8) G.hitstop = Math.max(G.hitstop, 0.05);
  G.decals.push({ x, y, r, t: 0, seed: G.nid++, st });
  if (G.decals.length > 6) G.decals.shift();
}

/** Résumé en français de ce que fait la chaîne (atelier du hacker, pause). */
export function describeChain(slots: readonly (FragId | null)[]): string[] {
  const out: string[] = [];
  let from = 0, label = 'Onde', parent: Elem | undefined;
  for (let depth = 0; depth <= MAX_DEPTH; depth++) {
    const s = specAt(slots, from, parent), bits: string[] = [];
    parent = s;
    if (s.mult !== 1) bits.push(`dégâts ×${String(Math.round(s.mult * 100) / 100).replace('.', ',')}`);
    if (s.split) bits.push(s.split === 1 ? '3 ronds en triangle' : '9 ronds en triangle');
    if (s.pull) bits.push('aspire les zombies');
    if (s.burn) bits.push(s.burn > 1 ? `enflammée ×${s.burn}` : 'enflammée');
    if (s.shock) bits.push(s.shock > 1 ? `électrifiée (${s.shock} arcs)` : 'électrifiée');
    if (s.chill) bits.push(s.chill > 1 ? `glacée ×${s.chill}` : 'glacée');
    if (s.echo) bits.push(`répétée ${s.echo} fois`);
    out.push(`${label} : ${bits.length ? bits.join(', ') : 'normale'}.`);
    if (s.payload < 0) break;
    label = `Sur kill → ${s.trig > 1 ? `${s.trig} petites ondes` : 'petite onde'}`;
    from = s.payload;
  }
  return out;
}

/** Position d'un fragment dans l'atelier : emplacement de l'arme, réserve, ou catalogue illimité (mode test). */
export type FragPos = { z: 'slot' | 'bag' | 'cat'; i: number };
export const fragAt = (p: FragPos): FragId | null =>
  p.z === 'slot' ? G.slots[p.i] : p.z === 'cat' ? FRAG_IDS[p.i] ?? null : G.bag[p.i] ?? null;

/** Échange deux positions (atelier du hacker). Poser sur la case vide de la réserve y range le fragment.
 *  Catalogue (mode test) : il pose une copie là où on le dépose ; y déposer un fragment le jette. */
export function swapFrag(a: FragPos, b: FragPos) {
  if ((a.z === 'slot' && a.i >= G.open) || (b.z === 'slot' && b.i >= G.open)) return;
  if (a.z === 'cat' || b.z === 'cat') {
    const [cat, to] = a.z === 'cat' ? [a, b] : [b, a];
    if (to.z === 'cat') return;
    const f = a.z === 'cat' ? fragAt(cat) : null;
    if (to.z === 'slot') G.slots[to.i] = f;
    else if (f) G.bag.splice(Math.min(to.i, G.bag.length), 1, f);
    else G.bag.splice(to.i, 1);
    G.dirty = 1;
    return;
  }
  const fa = fragAt(a), fb = fragAt(b), bag: (FragId | null)[] = [...G.bag];
  const put = (p: FragPos, f: FragId | null) => { if (p.z === 'slot') G.slots[p.i] = f; else bag[p.i] = f };
  put(a, fb); put(b, fa);
  G.bag = bag.filter((f): f is FragId => !!f);
  G.dirty = 1;
}
