/* Styles d'onde : palette, forme du bord, particules et trace au sol.
   Un futur fragment élémentaire (feu, foudre…) ne fera que choisir le style ; le dessin ne change pas. */

export type WaveStyleId = 'base' | 'feu' | 'foudre' | 'glace' | 'chroma';

export interface WaveStyle {
  id: WaveStyleId; n: string;
  /** Bord avant (1 pixel), bande principale (2 pixels), traînée tramée vers l'intérieur (3 pixels). */
  edge: string; core: string; trail: string;
  /** Forme du bord : lisse, ondulé (flammes) ou en zigzag qui change sans arrêt (éclairs). */
  shape: 'smooth' | 'wavy' | 'jagged' | 'spiky';
  /** Particules semées le long de l'anneau, et leurs couleurs (de la plus vive à la plus éteinte). */
  bit: 'debris' | 'flame' | 'spark' | 'shard'; bits: string[];
  /** Flash au centre à l'impact, et lueur des fissures au sol. */
  flash: string; crack: string;
}

export const WAVE_STYLES: Record<WaveStyleId, WaveStyle> = {
  // Onde de base : choc neutre (blanc et gris), pour que chaque élément se reconnaisse d'un coup d'œil.
  base: {
    id: 'base', n: 'Base', edge: '#ffffff', core: '#d6d2e2', trail: '#6f6a85', shape: 'smooth',
    bit: 'debris', bits: ['#8a83a8', '#5b5478', '#3a3550'], flash: '#ffffff', crack: '#b9b4cc',
  },
  // Brouillon feu : bord orange qui ondule, flammèches qui montent et s'éteignent.
  feu: {
    id: 'feu', n: 'Feu', edge: '#fff6b0', core: '#ff9a1f', trail: '#d1301c', shape: 'wavy',
    bit: 'flame', bits: ['#ffe14d', '#ff8a1f', '#ff4a1f', '#7a2216'], flash: '#fff1c4', crack: '#ff6a1f',
  },
  // Brouillon foudre : bord en zigzag qui clignote, étincelles et arcs depuis le centre.
  foudre: {
    id: 'foudre', n: 'Foudre', edge: '#ffffff', core: '#fff35c', trail: '#6fb8ff', shape: 'jagged',
    bit: 'spark', bits: ['#ffffff', '#fff35c', '#9fd8ff'], flash: '#ffffff', crack: '#9fd8ff',
  },
  // Glace : bord net hérissé de pics de cristal, éclats de glace qui volent, givre bleu au sol.
  glace: {
    id: 'glace', n: 'Glace', edge: '#ffffff', core: '#9fe8ff', trail: '#3a7bd5', shape: 'spiky',
    bit: 'shard', bits: ['#ffffff', '#bff4ff', '#6fc3ff'], flash: '#e8fbff', crack: '#bff4ff',
  },
  // Chromatique (Steven a volé le prisme) : couleurs recalculées à chaque image par drawWave, arc-en-ciel qui défile.
  chroma: {
    id: 'chroma', n: 'Chromatique', edge: '#ffffff', core: '#ff2e88', trail: '#29f0ff', shape: 'wavy',
    bit: 'spark', bits: ['#ffffff', '#ffe14d', '#29f0ff'], flash: '#ffffff', crack: '#ffffff',
  },
};
export const WAVE_IDS = Object.keys(WAVE_STYLES) as WaveStyleId[];

/** Durée de vie d'une onde à l'écran (s) : expansion rapide, puis l'anneau se dissout en pixels. */
export const WAVE_LIFE = 0.55;
