import { audio, setSound } from '../audio/sfx';
import { fmt, mmss } from '../core/util';
import { BAB, HEROES, MODE, RAR, UNLOCK, WD } from '../data/game-data';
import { FICON, ICON, TICON } from '../data/icons';
import { TRIG, TRIG_IDS, TRIGS } from '../data/triggers';
import { FRAG, FRAG_IDS, SLOTS } from '../data/fragments';
import { WAVE_IDS, WAVE_STYLES } from '../data/wave-styles';
import { describeChains, fragAt as at, openOf, swapFrag, type FragPos as Pos, type FragPos } from '../game/chain';
import { makeCards } from '../game/cards';
import { spawnChroma } from '../game/world';
import { G, bv, hooks, newGame, settings, wCrit, wCritD, wDelay, wDmg, wZone, type Card } from '../game/state';
import { SPR, sil } from '../render/sprites';

export const $ = (id: string) => document.getElementById(id)!;

type Btn = [label: string, fn: () => void, primary?: boolean];
function overlay(t: string, s: string, btns: Btn[], note = '') {
  $('ovt').textContent = t; $('ovs').textContent = s; $('ovn').textContent = note;
  const b = $('ovb');
  b.innerHTML = '';
  for (const [l, fn, p] of btns) {
    const e = document.createElement('button');
    e.className = p ? 'btn p' : 'btn'; e.textContent = l; e.onclick = fn;
    b.append(e);
  }
  $('ov').classList.remove('hide');
}
export const hideOv = () => { $('ov').classList.add('hide'); $('cards').innerHTML = ''; $('cards').classList.remove('menu') };
const resume = () => { hideOv(); G.state = 'play' };

export function showCards(list: Card[], t: string, s: string, reroll: boolean) {
  G.state = 'cards';
  const box = $('cards');
  box.innerHTML = '';
  box.classList.remove('menu');
  list.forEach((c, ix) => {
    const r = c.r >= 0 ? RAR[c.r] : null, b = document.createElement('button');
    b.className = 'card';
    b.style.setProperty('--rc', r ? r.c : '#29f0ff');
    b.innerHTML = `<span class="rib">${r ? r.n : 'Nouvelle arme'}</span><span class="key">${ix + 1}</span><span class="ic">${c.icon}</span><span class="tx"><span class="tag">${c.tag}</span><strong>${c.title}</strong><span class="lv">${c.lv}</span><span class="ds">${c.desc}</span></span>`;
    b.onclick = () => { c.apply(); resume() };
    box.append(b);
  });
  const btns: Btn[] = reroll && G.rerolls > 0 ? [[`Relancer (${G.rerolls})`, () => { G.rerolls--; showCards(makeCards(), t, s, true) }]] : [];
  overlay(t, s, btns);
}

/** Récapitulatif du build (pause et fin de run). */
function buildList() {
  const ul = document.createElement('ul');
  ul.className = 'build';
  const head = (txt: string) => { const li = document.createElement('li'); li.className = 'bh'; li.textContent = txt; ul.append(li) };
  const add = (ic: string, txt: string, cls = '') => {
    const li = document.createElement('li');
    if (cls) li.className = cls;
    li.innerHTML = ic;
    const sp = document.createElement('span');
    sp.textContent = txt; li.append(sp); ul.append(li);
  };
  head('Arme');
  for (const w of [G.main, G.sec]) {
    if (!w) continue;
    const d = WD[w.id], sp = Object.entries(w.sp).map(([k, v]) => (k === 'count' ? `${v} ${d.sp[0].n}s` : d.sp.find((x) => x.k === k)!.n));
    add(ICON[w.id], `${d.n} niv ${w.lv} : ${fmt(wDmg(w))} dégâts toutes les ${fmt(wDelay(w))} s, ${d.zl} ${fmt(wZone(w))} u · critique ${fmt(wCrit(w) * 100)} % ×${fmt(wCritD(w))}${sp.length ? ' · ' + sp.join(', ') : ''}${w.over ? ` · débordement +${fmt(w.over * 100)} %` : ''}`);
  }
  // Chaînes : une ligne par chaîne, avec ses fragments en icônes.
  head('Chaînes');
  const lines = describeChains(), chains = [G.slots, ...G.trigs.map((t) => t.slots)];
  lines.forEach((l, i) => {
    const icons = chains[i].filter(Boolean).map((f) => FICON[f!]).join('') || '<span class="em">vide</span>';
    add(i ? TICON[G.trigs[i - 1].id] : ICON.main, l, 'chain');
    ul.lastElementChild!.insertAdjacentHTML('beforeend', `<span class="ci">${icons}</span>`);
  });
  if (G.bag.length) add(FICON[G.bag[0]], `${G.bag.length} fragment${G.bag.length > 1 ? 's' : ''} en réserve, à installer chez Hackintosh`);
  if (BAB.some((b) => bv(b.id))) {
    head('Babioles');
    for (const b of BAB) if (bv(b.id)) add(ICON[b.id], `${b.n} niv ${G.babN[b.id]} : ${b.d(bv(b.id), bv(b.id))}`);
  }
  return ul;
}

/** Réglages en interrupteurs (son, chiffres de dégâts) : séparés des actions, ils ne ferment pas la pause. */
function settingsRow(redraw: () => void) {
  const row = document.createElement('div');
  row.className = 'sets';
  const tog = (label: string, on: boolean, fn: () => void) => {
    const b = document.createElement('button');
    b.className = 'tog' + (on ? ' on' : '');
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on));
    b.innerHTML = `<span class="sw"></span><span></span>`;
    b.lastElementChild!.textContent = label;
    b.onclick = () => { fn(); redraw() };
    row.append(b);
  };
  tog('Son', audio.on, () => setSound(!audio.on));
  tog('Chiffres de dégâts', settings.showNums, () => { settings.showNums = !settings.showNums });
  return row;
}

export function pause() {
  if (!G || G.state !== 'play') return;
  G.state = 'pause';
  const box = $('cards');
  box.innerHTML = '';
  box.classList.remove('menu');
  const redraw = () => { G.state = 'play'; pause() };
  box.append(settingsRow(redraw), buildList());
  const btns: Btn[] = [['Reprendre', resume, true], ['Écran titre', menu]];
  // Outils de test : seulement en mode test.
  if (G.test) btns.push(
    ['Test : zombie chromatique', () => { spawnChroma(); resume() }],
    [`Style d'onde : ${WAVE_STYLES[G.wstyle].n}`, () => { G.wstyle = WAVE_IDS[(WAVE_IDS.indexOf(G.wstyle) + 1) % WAVE_IDS.length]; redraw() }],
    ['Test : aller à 9:30', () => {
      G.t = Math.max(G.t, 570);
      for (const k of Object.keys(G.nx) as (keyof typeof UNLOCK)[]) G.nx[k] = Math.min(G.nx[k], 570);
      G.nextElite = Math.max(G.nextElite, 600);
      resume();
    }],
  );
  overlay('Pause', `${mmss(G.t)} · niveau ${G.lvl} · ${G.kills} ennemis tués`, btns);
}
/* ---------- Atelier du hacker ---------- */
let sel: FragPos | null = null;

export function showHack() {
  G.state = 'hack';
  const box = $('cards');
  box.innerHTML = '';
  box.classList.remove('menu');
  const wrap = document.createElement('div');
  wrap.className = 'hack';
  const mk = (p: Pos, locked = false) => {
    const f = locked ? null : at(p), b = document.createElement('button');
    const same = (q: Pos | null) => !!q && q.z === p.z && q.i === p.i && (q.c ?? 0) === (p.c ?? 0);
    b.className = 'fs' + (locked ? ' lock' : '') + (same(sel) ? ' sel' : '') + (f ? ' has' : '');
    if (f) b.style.setProperty('--rc', RAR[FRAG[f].r].c);
    const lvl = p.c ? TRIGS.openAt : SLOTS.unlockAt[p.i - SLOTS.start];
    b.innerHTML = locked ? `<span class="lk">🔒</span><span>Niv ${lvl}</span>` : f ? `<span class="rb">${RAR[FRAG[f].r].n}</span>${FICON[f]}<span>${FRAG[f].n}</span>` : '<span class="em">vide</span>';
    if (locked) { b.disabled = true; b.title = `S'ouvre au niveau ${lvl}` }
    b.onclick = () => {
      if (!sel) { if (f) sel = p }
      else if (same(sel)) sel = null;
      else { swapFrag(sel, p); sel = null }
      showHack();
    };
    return b;
  };
  const row = (label: string, items: HTMLElement[], cls: string) => {
    const r = document.createElement('div');
    r.className = 'frow ' + cls;
    const l = document.createElement('span'); l.className = 'fl'; l.textContent = label;
    r.append(l, ...items);
    return r;
  };
  wrap.append(row('Frappe →', G.slots.map((_, i) => mk({ z: 'slot', i }, i >= G.open)), 'chain'));
  // Une ligne par déclencheur débloqué, avec sa propre chaîne.
  G.trigs.forEach((t, k) => {
    const c = k + 1, r = row(TRIG[t.id].n, t.slots.map((_, i) => mk({ z: 'slot', i, c }, i >= openOf(c))), 'chain trig');
    r.querySelector('.fl')!.insertAdjacentHTML('afterbegin', TICON[t.id]);
    wrap.append(r);
  });
  // Déclencheur encore à gagner : on dit comment.
  const next = TRIGS.unlockAt[G.trigs.length];
  if (!G.test && next !== undefined) {
    const hint = document.createElement('span');
    hint.className = 'fnext';
    hint.textContent = `Bats une élite après ${mmss(next)} pour choisir un déclencheur et sa chaîne.`;
    wrap.append(row('??? →', [hint], 'chain locked'));
  }
  // Mode test : activer ou retirer n'importe quel déclencheur.
  if (G.test) wrap.append(row('Déclencheurs', TRIG_IDS.map((id) => {
    const b = document.createElement('button'), on = G.trigs.some((t) => t.id === id);
    b.className = 'tpick' + (on ? ' on' : '');
    b.innerHTML = `${TICON[id]}<span></span>`;
    b.querySelector('span')!.textContent = TRIG[id].n.replace(' →', '');
    b.onclick = () => {
      if (on) G.trigs = G.trigs.filter((t) => t.id !== id);
      else G.trigs.push({ id, slots: Array(TRIGS.total).fill(null) });
      sel = null; G.dirty = 1; showHack();
    };
    return b;
  }), 'bag'));
  wrap.append(row('Réserve', [...G.bag.map((_, i) => mk({ z: 'bag', i })), mk({ z: 'bag', i: G.bag.length })], 'bag'));
  if (G.test) wrap.append(row('Catalogue', FRAG_IDS.map((_, i) => mk({ z: 'cat', i })), 'bag cat'));
  const info = document.createElement('div');
  info.className = 'finfo';
  const sf = sel ? at(sel) : null;
  info.innerHTML = sf
    ? `<strong></strong> <code></code><p></p><p class="hint">Touche un autre emplacement pour l'échanger.</p>`
    : `<p class="hint">Touche un fragment, puis l’emplacement où le mettre. L’ordre compte : la chaîne se lit de gauche à droite.${G.test ? ' Mode test : le catalogue pose une copie ; repose un fragment sur le catalogue pour le retirer.' : ''}</p>`;
  if (sf) {
    const st = info.querySelector('strong')!;
    st.textContent = `${FRAG[sf].n} · ${RAR[FRAG[sf].r].n}`; st.style.color = RAR[FRAG[sf].r].c;
    info.querySelector('code')!.textContent = FRAG[sf].code;
    info.querySelector('p')!.textContent = FRAG[sf].d;
  }
  const res = document.createElement('ul');
  res.className = 'fres';
  for (const l of describeChains()) { const li = document.createElement('li'); li.textContent = l; res.append(li) }
  wrap.append(info, res);
  box.append(wrap);
  const btns: Btn[] = [['Terminer', () => { sel = null; resume() }, true]];
  if (G.test) btns.push(['Tout retirer', () => { G.slots.fill(null); for (const t of G.trigs) t.slots.fill(null); G.bag = []; G.dirty = 1; sel = null; showHack() }]);
  overlay('Hackintosh', G.test ? 'Mode test : compose tes chaînes.' : 'Une chaîne par déclencheur. Réarrange tes fragments de code.', btns);
}

export function togglePause() { if (G?.state === 'pause') resume(); else pause() }

export function endRun(win: boolean) {
  G.state = 'end';
  const lv = G.lvTimes.map(mmss).join(', ');
  $('cards').innerHTML = '';
  $('cards').classList.remove('menu');
  $('cards').append(buildList());
  const btns: Btn[] = [['Rejouer', () => start(G.test), true], ['Écran titre', menu]];
  if (win) btns.splice(1, 0, ['Continuer en endless', () => { resume(); G.bossDone = true; G.boss = null }]);
  overlay(win ? 'Victoire !' : 'Game over', `${win ? (MODE.boss ? 'DJ Overflow est tombé. ' : 'Tu as tenu 10 minutes. ') : ''}${mmss(G.t)} · niveau ${G.lvl} · ${G.kills} ennemis tués`, btns, lv ? `Niveaux gagnés à : ${lv}` : '');
}

let selHero = 'steven';
export function menu() {
  newGame();
  G.state = 'menu';
  $('hud').classList.add('hide'); $('bb').classList.add('hide');
  const box = $('cards');
  box.innerHTML = '';
  box.classList.add('menu');
  const img = (h: (typeof HEROES)[number]) => (h.on ? h.portrait ?? SPR[h.sprite].c.toDataURL() : sil(h.sprite));
  const roster = document.createElement('div');
  roster.className = 'roster';
  for (const h of HEROES) {
    const b = document.createElement('button');
    b.className = 'hero' + (h.id === selHero ? ' sel' : '');
    b.style.setProperty('--rc', RAR[h.r].c);
    b.innerHTML = `<img class="px" alt="" src="${img(h)}"><strong></strong><span></span>`;
    b.querySelector('strong')!.textContent = h.on ? h.n.split(' ')[0] : '???';
    b.querySelector('span')!.textContent = h.on ? RAR[h.r].n : 'Pas encore synchronisé';
    b.onclick = () => { selHero = h.id; menu() };
    roster.append(b);
  }
  box.append(roster);
  const h = HEROES.find((x) => x.id === selHero)!, f = document.createElement('div');
  f.className = 'fiche';
  f.innerHTML = `<img class="px" alt="" src="${img(h)}"><div><h3></h3><dl></dl></div>`;
  f.querySelector('h3')!.textContent = h.on ? h.n : `${h.n} · verrouillé`;
  const dl = f.querySelector('dl')!;
  const row = (a: string, b: string | number) => {
    const t = document.createElement('dt'); t.textContent = a;
    const d = document.createElement('dd'); d.textContent = String(b);
    dl.append(t, d);
  };
  row('Rareté', RAR[h.r].n);
  if (h.on) { row('PV', h.hp!); row('Vitesse', h.spd!); row('Arme', h.arme!); row('Passif', h.pas!) }
  else row('Déblocage', h.lock!);
  box.append(f);
  overlay('GlitchWorld', MODE.boss ? "Choisis ton avatar. La rue des boîtes de nuit t'attend : survis 10 minutes et bats DJ Overflow." : "Choisis ton avatar. La rue des boîtes de nuit grouille de zombies : tiens 10 minutes.", h.on ? [['Incarner', () => start(), true], ['Mode test', () => start(true)]] : [],
    controlsHint());
}

/** Aide aux contrôles de l'appareil utilisé : manette branchée, écran tactile, ou clavier. */
function controlsHint(): string {
  if (navigator.getGamepads?.().some(Boolean)) return 'Manette : stick ou croix pour bouger et choisir, A pour valider, B pour revenir, Start pour la pause.';
  if (matchMedia('(pointer: coarse)').matches) return "Pose le pouce n'importe où et glisse pour bouger. Steven frappe tout seul. Bouton II pour la pause.";
  return 'ZQSD, WASD ou flèches pour bouger : Steven frappe tout seul. 1 2 3 pour les cartes, Échap ou P pour la pause.';
}

export function start(test = false) {
  newGame(test);
  hideOv();
  $('hud').classList.remove('hide');
  G.state = 'play';
}

hooks.end = endRun;
hooks.cards = showCards;
