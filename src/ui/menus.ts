/* Écrans hors partie : écran titre, menu principal, sélection du personnage (galerie + fiche), options, comment jouer.
   Tout passe par l'overlay #ov, pour garder la navigation à la manette ; data-screen choisit la mise en page. */
import { MODE, RAR, HEROES, type Hero } from '../data/game-data';
import { FICON, ICON, TICON } from '../data/icons';
import { G, newGame } from '../game/state';
import { SPR, sil } from '../render/sprites';
import { $, controlsHint, overlay, settingsRow, start, type Btn } from './screens';

export const VERSION = 'v0.4';
let selHero = 'steven';

/** Remet le jeu en mode menu (fond animé, pas de HUD) et vide le contenu de l'overlay. */
function frame(screen: string): HTMLElement {
  if (!G || G.state !== 'menu') { newGame(); G.state = 'menu' }
  $('hud').classList.add('hide'); $('bb').classList.add('hide');
  const box = $('cards');
  box.innerHTML = '';
  box.className = '';
  $('ov').dataset.screen = screen;
  return box;
}
const el = (tag: string, cls: string, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e };
const txt = (tag: string, cls: string, t: string) => { const e = el(tag, cls); e.textContent = t; return e };

/** Logo : « GLITCH » et « WORLD » avec séparation rouge / cyan qui saute par moments. */
const logo = (big: boolean) => el('div', 'logo' + (big ? ' big' : ''), '<span data-t="GLITCH">GLITCH</span><span data-t="WORLD">WORLD</span>');

/* ---------- Écran titre ---------- */
export function title() {
  const box = frame('title');
  box.append(logo(true), txt('p', 'tagline', 'Une borne d’arcade buggée, une rue de boîtes de nuit, et des zombies jusqu’au bout de la nuit.'));
  const go = el('button', 'press', 'Appuie pour commencer');
  go.onclick = () => mainMenu();
  box.append(go, txt('p', 'ver', `${VERSION} · prototype`));
  overlay('', '', []);
  // N'importe quelle touche ou un clic n'importe où passe au menu.
  const any = (e: Event) => {
    if ($('ov').dataset.screen !== 'title') return;
    if (e instanceof KeyboardEvent && ['Tab', 'Shift', 'Alt', 'Control', 'Meta'].includes(e.key)) return;
    removeEventListener('keydown', any); $('ov').removeEventListener('pointerup', any);
    mainMenu();
  };
  addEventListener('keydown', any);
  $('ov').addEventListener('pointerup', any);
}

/* ---------- Menu principal ---------- */
export function mainMenu() {
  const box = frame('main');
  box.append(logo(false));
  const nav = el('nav', 'mnav');
  const item = (label: string, sub: string, fn: () => void, cls = '') => {
    const b = el('button', 'mbtn ' + cls, `<strong></strong><span></span>`);
    b.querySelector('strong')!.textContent = label; b.querySelector('span')!.textContent = sub;
    b.onclick = fn;
    nav.append(b);
  };
  item('Jouer', 'Choisis ton personnage', () => select(false), 'p');
  item('Comment jouer', 'Fragments, Hackintosh, déclencheurs…', howto);
  item('Options', 'Son, chiffres de dégâts', options);
  item('Mode test', 'Hackintosh toujours là, tous les fragments', () => select(true), 'dim');
  box.append(nav, txt('p', 'hint', controlsHint()), txt('p', 'ver', VERSION));
  overlay('', '', []);
}

/* ---------- Sélection du personnage ---------- */
function heroImg(h: Hero): string {
  return h.on ? h.portrait ?? SPR[h.sprite].c.toDataURL() : sil(h.sprite);
}
export function select(test: boolean) {
  const box = frame('select');
  const h = HEROES.find((x) => x.id === selHero)!;
  box.append(txt('h2', 'stitle', test ? 'Mode test · choisis ton personnage' : 'Choisis ton personnage'));
  const wrap = el('div', 'sel');

  // Galerie : une carte par héros ; les verrouillés en silhouette avec leur condition.
  const roster = el('div', 'gal');
  for (const x of HEROES) {
    const b = el('button', 'gcard' + (x.id === h.id ? ' sel' : '') + (x.on ? '' : ' locked'));
    b.style.setProperty('--rc', RAR[x.r].c);
    b.setAttribute('aria-pressed', String(x.id === h.id));
    b.innerHTML = `<span class="gr"></span><img class="px" alt="" src="${heroImg(x)}"><strong></strong>`;
    b.querySelector('.gr')!.textContent = RAR[x.r].n;
    b.querySelector('strong')!.textContent = x.on ? x.n : '???';
    b.onclick = () => { selHero = x.id; select(test) };
    roster.append(b);
  }

  // Fiche du héros choisi.
  const sheet = el('article', 'sheet');
  sheet.style.setProperty('--rc', RAR[h.r].c);
  const head = el('div', 'shead');
  const pic = el('div', 'spic');
  if (h.on && h.id === 'steven') {
    // Chemin relatif en style inline : le jeu est publié avec base './'.
    const a = el('div', 'anim steven');
    a.style.backgroundImage = 'url(art/steven/idle.png)';
    pic.append(a);
  }
  else pic.innerHTML = `<img class="px" alt="" src="${heroImg(h)}">`;
  const id = el('div', 'sid');
  id.append(txt('span', 'srar', RAR[h.r].n));
  const nm = txt('h3', 'sname', h.on ? h.n : '???');
  id.append(nm);
  if (h.on) {
    if (h.nick) id.append(txt('p', 'snick', `« ${h.nick} »`));
    if (h.style) id.append(txt('span', 'stag', h.style));
  } else id.append(txt('p', 'snick', 'Pas encore synchronisé'));
  head.append(pic, id);
  sheet.append(head);

  if (h.on) {
    if (h.pitch) sheet.append(txt('p', 'spitch', h.pitch));
    const stats = el('dl', 'sstats');
    for (const st of h.stats ?? []) {
      const bar = el('dd', '', `<span class="bar">${'<i></i>'.repeat(5)}</span><b></b>`);
      bar.querySelectorAll('i').forEach((i, k) => { if (k < st.lv) i.className = 'on' });
      bar.querySelector('b')!.textContent = st.v;
      stats.append(txt('dt', '', st.n), bar);
    }
    sheet.append(stats);
    const block = (icon: string, kind: string, n: string, d: string) => {
      const b = el('div', 'sblock', `<span class="si">${icon}</span><div><span class="sk"></span><strong></strong><p></p></div>`);
      b.querySelector('.sk')!.textContent = kind; b.querySelector('strong')!.textContent = n; b.querySelector('p')!.textContent = d;
      sheet.append(b);
    };
    if (h.weapon) block(ICON.main, 'Arme', h.weapon.n, h.weapon.d);
    if (h.passive) block(FICON.surcharge, 'Passif', h.passive.n, h.passive.d);
  } else {
    sheet.append(el('div', 'slock', '<span class="lk"></span>'));
    sheet.querySelector('.lk')!.textContent = `Pour le débloquer : ${h.lock}`;
  }
  wrap.append(roster, sheet);
  box.append(wrap);

  const btns: Btn[] = [['Retour', mainMenu]];
  if (h.on) btns.push([test ? 'Lancer le test' : 'Incarner', () => start(test), true]);
  overlay('', '', btns);
  $('ovb').firstElementChild!.setAttribute('data-back', '');
}

/* ---------- Options ---------- */
export function options() {
  const box = frame('options');
  box.append(txt('h2', 'stitle', 'Options'), settingsRow(options), txt('p', 'hint', controlsHint()));
  overlay('', '', [['Retour', mainMenu, true]]);
  $('ovb').firstElementChild!.setAttribute('data-back', '');
}

/* ---------- Comment jouer ---------- */
export function howto() {
  const box = frame('howto');
  box.append(txt('h2', 'stitle', 'Comment jouer'));
  const grid = el('div', 'how');
  const tip = (icon: string, t: string, d: string) => {
    const c = el('div', 'tip', `<span class="ti">${icon}</span><div><strong></strong><p></p></div>`);
    c.querySelector('strong')!.textContent = t; c.querySelector('p')!.textContent = d;
    grid.append(c);
  };
  tip(ICON.main, 'Bouge, Steven frappe', `Tu ne fais que te déplacer : l'haltère frappe toute seule autour de toi. ${MODE.boss ? 'Tiens 10 minutes et bats DJ Overflow.' : 'Tiens 10 minutes.'}`);
  tip(ICON.f5, 'Monte de niveau', 'Ramasse les cubes d’XP. À chaque niveau, choisis une carte : amélioration de l’haltère ou babiole.');
  tip(FICON.scission, 'Fragments de code', 'Les zombies au halo magenta lâchent des fragments. Ils vont en réserve : chaque fragment change ton onde (écho, scission, feu…).');
  tip(TICON.kill, 'Hackintosh', 'Le hacker passe de temps en temps. Reste 3 s dans sa zone pour ouvrir l’atelier et installer tes fragments. L’ordre compte.');
  tip(TICON.combo, 'Déclencheurs', 'Les élites après 3:00 et 6:00 lâchent une cartouche : choisis un déclencheur (sur kill, sur coup reçu…) avec sa propre chaîne.');
  tip(ICON.flouz, 'SkynFlouz et coffres', 'Chaque kill rapporte des SkynFlouz, valables pour la partie en cours. Des coffres apparaissent : reste dans leur zone pour les payer et les ouvrir. Chacun coûte plus cher que le précédent.');
  tip(FICON.boucle, 'Zombie chromatique', 'Il brille en arc-en-ciel et fonce. Tue-le et ramasse son prisme : 6 s d’invincibilité, tu blesses tout ce que tu touches.');
  box.append(grid);
  overlay('', '', [['Retour', mainMenu, true]]);
  $('ovb').firstElementChild!.setAttribute('data-back', '');
}
