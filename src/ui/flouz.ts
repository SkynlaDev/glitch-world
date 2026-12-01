/* SkynFlouz : l'argent de la partie en cours. Il repart à zéro à chaque partie. */
import { FLOUZ } from '../data/game-data';
import { ICON } from '../data/icons';

/** 12345 → « 12 345 ». */
export const money = (n: number) => Math.floor(n).toLocaleString('fr-FR');

/** Pastille « pièce + montant », avec une légende facultative. */
export function flouzTag(n: number, label = ''): HTMLElement {
  const e = document.createElement('span');
  e.className = 'flouz';
  e.title = FLOUZ.name;
  e.innerHTML = `<span class="co">${ICON.flouz}</span><b></b>${label ? '<small></small>' : ''}`;
  e.querySelector('b')!.textContent = money(n);
  if (label) e.querySelector('small')!.textContent = label;
  return e;
}
