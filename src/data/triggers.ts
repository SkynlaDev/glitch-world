/* Déclencheurs : chacun a sa propre chaîne de fragments et lance une onde quand son événement arrive.
   Seules les ondes de la frappe (et leurs échos, scissions…) déclenchent : une onde de déclencheur n'en relance jamais. */

export type TrigId = 'kill' | 'hurt' | 'crit' | 'combo' | 'every';

export interface TrigDef {
  id: TrigId; n: string; code: string; d: string;
  /** Style de build, affiché sur la carte de choix. */
  tag: string;
  /** Rayon et dégâts de l'onde, × ceux de la frappe (Gonflette comprise). */
  rad: number; dmg: number;
  /** Où part l'onde : sur la cible (zombie tué, zombie critiqué) ou autour de Steven. */
  at: 'target' | 'player';
}

export const TRIG: Record<TrigId, TrigDef> = {
  kill: { id: 'kill', n: 'Sur kill →', code: 'onKill:', tag: 'Horde', rad: 0.5, dmg: 0.6, at: 'target',
    d: 'Chaque zombie tué lance une petite onde là où il meurt.' },
  hurt: { id: 'hurt', n: 'Sur coup reçu →', code: 'onHurt:', tag: 'Tank', rad: 1, dmg: 1, at: 'player',
    d: 'Quand un zombie te touche, une onde de riposte part autour de toi (une fois par seconde au plus).' },
  crit: { id: 'crit', n: 'Sur critique →', code: 'onCrit:', tag: 'Critique', rad: 0.5, dmg: 0.6, at: 'target',
    d: 'Chaque coup critique de la frappe lance une petite onde sur le zombie touché.' },
  combo: { id: 'combo', n: 'Sur gros impact →', code: 'onCombo(8):', tag: 'Aspirateur', rad: 1.5, dmg: 1, at: 'player',
    d: 'Si une frappe touche 8 zombies ou plus, une grosse onde part autour de toi juste après.' },
  every: { id: 'every', n: 'Toutes les 3 frappes →', code: 'every(3):', tag: 'Rythme', rad: 1, dmg: 2.5, at: 'player',
    d: 'Une frappe sur trois lance une onde lourde au même endroit (dégâts ×2,5).' },
};
export const TRIG_IDS = Object.keys(TRIG) as TrigId[];

export const TRIGS = {
  /** Emplacements d'une chaîne de déclencheur : 3, dont 2 ouverts ; le 3e au niveau openAt. */
  total: 3, start: 2, openAt: 15,
  /** Une élite tuée après ces instants (s) lâche une cartouche de déclencheur au lieu d'un coffre. */
  unlockAt: [180, 360],
  /** Sur coup reçu : délai minimal entre deux ripostes (s). Sur gros impact : touchés nécessaires. Rythme : 1 frappe sur n. */
  hurtCd: 1, combo: 8, every: 3,
  /** Délai avant l'onde déclenchée (s), pour qu'on la voie suivre l'événement. */
  delay: 0.08,
};
