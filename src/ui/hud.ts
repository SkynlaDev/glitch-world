import { mmss } from '../core/util';
import { BAB, MODE, RAR } from '../data/game-data';
import { FRAG } from '../data/fragments';
import { FICON, ICON, TICON } from '../data/icons';
import { G, trigOpen } from '../game/state';
import { $ } from './screens';
import { money } from './flouz';

function slots() {
  const ws = $('wslots');
  ws.innerHTML = '';
  // La case de l'arme secondaire n'apparaît que si ce mode est actif.
  for (const w of MODE.secondary || G.sec ? [G.main, G.sec] : [G.main]) {
    const d = document.createElement('div');
    d.className = 'slot w';
    d.innerHTML = w ? `${ICON[w.id]}<b>${w.lv}</b>` : '';
    ws.append(d);
  }
  // Emplacements de fragments sous l'arme : ouverts, vides ou verrouillés.
  const fs = $('fslots');
  fs.innerHTML = '';
  G.slots.forEach((f, i) => {
    const d = document.createElement('div');
    d.className = 'fslot' + (i >= G.open ? ' lock' : '');
    if (f) { d.innerHTML = FICON[f]; d.style.borderColor = RAR[FRAG[f].r].c }
    fs.append(d);
  });
  // Fragments ramassés mais pas encore installés : ils attendent Hackintosh.
  if (G.bag.length) {
    const d = document.createElement('div');
    d.className = 'fbag';
    d.title = 'Fragments en réserve : à installer chez Hackintosh';
    d.innerHTML = `${FICON[G.bag[G.bag.length - 1]]}<b>${G.bag.length}</b>`;
    fs.append(d);
  }
  // Chaînes des déclencheurs : petite icône, puis leurs emplacements.
  const ts = $('ftrigs');
  ts.innerHTML = '';
  for (const t of G.trigs) {
    const r = document.createElement('div');
    r.className = 'fslots ftrig';
    r.innerHTML = `<span class="tic">${TICON[t.id]}</span>`;
    t.slots.forEach((f, i) => {
      const d = document.createElement('div');
      d.className = 'fslot' + (i >= trigOpen() ? ' lock' : '');
      if (f) { d.innerHTML = FICON[f]; d.style.borderColor = RAR[FRAG[f].r].c }
      r.append(d);
    });
    ts.append(r);
  }
  const bs = $('babs');
  bs.innerHTML = '';
  for (const b of BAB) if (G.babN[b.id]) {
    const d = document.createElement('div');
    d.className = 'slot';
    d.innerHTML = `${ICON[b.id]}<b>${G.babN[b.id]}</b>`;
    bs.append(d);
  }
}

export function hud(fps: number) {
  if (G.dirty) { G.dirty = 0; slots() }
  $('ht').textContent = mmss(G.t);
  $('hl').textContent = `NIV ${G.lvl}`;
  $('hx').style.width = `${Math.min(100, (G.xp / G.need) * 100)}%`;
  $('hk').innerHTML = `<span class="sk">${ICON.skull}</span>${G.kills}`;
  // SkynFlouz : la pièce sautille quand le compte monte.
  const hg = $('hg');
  if (hg.dataset.v !== String(G.flouz)) {
    hg.classList.remove('up');
    if (Number(hg.dataset.v) < G.flouz) { void hg.offsetWidth; hg.classList.add('up') }
    hg.dataset.v = String(G.flouz);
    hg.innerHTML = `<span class="co">${ICON.flouz}</span>${money(G.flouz)}`;
  }
  // Images par seconde : seulement en mode test.
  $('hf').classList.toggle('hide', !G.test);
  if (G.test) $('hf').textContent = `${Math.round(fps)} i/s · ${G.en.length} ennemis`;
  // PV : barre en haut à gauche, qui pulse sous 30 %.
  const p = G.p, r = Math.max(0, p.hp / p.maxhp);
  $('hpi').style.width = `${r * 100}%`;
  $('hpt').textContent = `${Math.ceil(Math.max(0, p.hp))} / ${Math.round(p.maxhp)}`;
  $('hpb').classList.toggle('low', r < 0.3);
  // Notification (fragment ramassé, hacker arrivé…) : sous le chrono, elle s'efface en douceur.
  const ts = $('toast'), bn = G.banner;
  if (bn && bn.txt !== ts.textContent) ts.textContent = bn.txt;
  ts.classList.toggle('show', !!bn && bn.t > 0.3);
  const b = G.boss;
  $('bb').classList.toggle('hide', !b);
  if (b) $('bbi').style.width = `${Math.max(0, (b.hp / b.max) * 100)}%`;
}
