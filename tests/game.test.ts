import { beforeEach, describe, expect, it } from 'vitest';
import { BOSSD, CHROMA, FLOUZ, HAMMER, VAULT, MODE, ZOMBIE_VARIANTS, need } from '../src/data/game-data';
import { bCard, chestCards, makeCards, rollR, trigCards } from '../src/game/cards';
import { G, hooks, newGame, pSpeed, vaultPrice, trigOpen, wCrit, wCritD, wDelay, wDmg, wZone } from '../src/game/state';
import { dirIndex, update } from '../src/game/update';
import { addXP, buildGrid, hit, hurt, rollFrag, spawn, spawnBoss, spawnChroma, takeFrag } from '../src/game/world';
import { FIRE } from '../src/game/weapons';
import { BURN, CHILL, castChain, freezeChance, compile, describeChains, splitPulses, swapFrag } from '../src/game/chain';
import { FRAG_IDS } from '../src/data/fragments';
import { FRAG, SLOTS } from '../src/data/fragments';

let ended: boolean | null, offered: number;
beforeEach(() => {
  newGame();
  ended = null; offered = 0;
  hooks.end = (w) => { ended = w; G.state = 'end' };
  hooks.sfx = () => {};
  hooks.hack = () => {};
  // Simule un joueur qui prend toujours la première carte.
  hooks.cards = (list) => { offered++; list[0].apply(); G.state = 'play' };
});

describe('formules', () => {
  it("courbe d'XP", () => {
    expect(need(1)).toBe(6);
    expect(need(2)).toBe(12);
    expect(need(10)).toBe(66);
  });
  it('stats de base de l’haltère', () => {
    expect(wDmg(G.main)).toBe(10);
    expect(wDelay(G.main)).toBe(1.6);
    expect(wZone(G.main)).toBe(2.5);
  });
  it('cadence plancher 0,3 s et zone plafonnée', () => {
    G.main.spd = 100; G.main.zone = 100;
    expect(wDelay(G.main)).toBe(0.3);
    expect(wZone(G.main)).toBe(8);
  });
  it('protéine : +5 % de dégâts par point', () => {
    G.bab.prot = 2;
    expect(wDmg(G.main)).toBeCloseTo(10 * 1.1);
  });
});

describe('cartes', () => {
  it("le premier niveau propose les 3 armes secondaires (MODE.secondary)", () => {
    MODE.secondary = true;
    try {
      const c = makeCards();
      expect(c.map((x) => x.title)).toEqual(['Épée', 'Arc', 'Météorite']);
      c[1].apply();
      expect(G.sec?.id).toBe('arc');
    } finally { MODE.secondary = false }
  });
  it('armes secondaires désactivées : jamais proposées, seule l’haltère évolue', () => {
    for (let i = 0; i < 100; i++) {
      const c = makeCards();
      expect(c.some((x) => ['Épée', 'Arc', 'Météorite'].includes(x.title))).toBe(false);
      c[0].apply();
    }
    expect(G.sec).toBeNull();
  });
  it('ensuite, 3 cartes sans doublon', () => {
    makeCards()[0].apply();
    for (let i = 0; i < 200; i++) {
      const keys = makeCards().map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
  it('rollR(min) respecte la rareté minimale', () => {
    for (let i = 0; i < 500; i++) expect(rollR(2)).toBeGreaterThanOrEqual(2);
    expect(chestCards().every((c) => c.r >= 2)).toBe(true);
  });
  it('la gourde augmente les PV max et actuels', () => {
    const used = new Set(['prot', 'perche', 'cafe', 'pans', 'casque', 'chaus', 'aimant', 'manuel', 'f5']);
    bCard(0, used).apply();
    expect(G.p.maxhp).toBe(130);
    expect(G.p.hp).toBe(130);
  });
  it('une stat au plafond (cadence, rayon, chance de critique) devient un débordement', () => {
    G.main.spd = 100; G.main.zone = 100; G.main.crit = 1;
    for (let i = 0; i < 50; i++) {
      const c = makeCards().find((x) => x.key?.startsWith('main') && !/(dmg|critD)$/.test(x.key));
      if (c) expect(c.tag).toBe('Arme · débordement');
    }
  });
  it("l'haltère ne propose que cadence, puissance, critique, dégâts critiques et rayon : pas de répétition", () => {
    const keys = new Set<string>();
    for (let i = 0; i < 300; i++) for (const c of makeCards()) if (c.key?.startsWith('main')) keys.add(c.key.slice(4));
    expect([...keys].sort()).toEqual(['crit', 'critD', 'dmg', 'spd', 'zone']);
  });
  it("l'onde de choc repousse les zombies dès le départ, sans carte", () => {
    const e = spawn('zombie', false, G.p.x + 1, G.p.y);
    e.hp = e.max = 1000;
    buildGrid();
    castChain(G.main, G.p.x, G.p.y, 2.5, 10, { main: true });
    expect(e.kx).toBeGreaterThan(0);
  });
  it('coup critique : chance plafonnée à 60 %, dégâts ×1,5 de base', () => {
    expect(wCrit(G.main)).toBeCloseTo(0.05);
    expect(wCritD(G.main)).toBe(1.5);
    G.main.crit = 5;
    expect(wCrit(G.main)).toBe(0.6);
    G.main.crit = 1; G.main.critD = 0.5;
    const es = Array.from({ length: 40 }, (_, i) => spawn('zombie', false, G.p.x + 0.3 + (i % 8) * 0.2, G.p.y + Math.floor(i / 8) * 0.2));
    for (const e of es) e.hp = e.max = 1000;
    buildGrid();
    castChain(G.main, G.p.x, G.p.y, 2.5, 10, { main: true });
    const lost = es.map((e) => Math.round(1000 - e.hp));
    expect(lost.every((v) => v === 10 || v === 20)).toBe(true);
    expect(lost.filter((v) => v === 20).length).toBeGreaterThan(10);
    expect(G.nums.some((n) => n.crit && n.v === 20)).toBe(true);
  });
});

describe('simulation', () => {
  it("l'XP déclenche les montées de niveau", () => {
    addXP(6 + 12);
    expect(G.lvl).toBe(3);
    expect(G.pendingLv).toBe(2);
  });
  it('chaque ennemi tué lâche un cube, visible un instant avant d’être aspiré', () => {
    const { x, y } = G.p;
    const es = Array.from({ length: 12 }, (_, i) => spawn('zombie', false, x + 0.5 + (i % 4) * 0.3, y + Math.floor(i / 4) * 0.3));
    for (const e of es) hit(e, 1e6);
    expect(G.kills).toBe(12);
    expect(G.orbs.length).toBe(12);
    const xp0 = G.xp, lv0 = G.lvl;
    for (let i = 0; i < 12; i++) update(1 / 60); // 0,2 s : encore en train de sauter
    expect(G.orbs.length).toBe(12);
    for (let i = 0; i < 120; i++) update(1 / 60);
    expect(G.orbs.filter((o) => o.t < 1).length).toBe(0); // tous les cubes lâchés ont été ramassés
    expect(G.lvl > lv0 || G.xp > xp0).toBe(true);
  });
  it('une minute de jeu tourne sans erreur et tue des ennemis', () => {
    for (let i = 0; i < 60 * 60 && G.state === 'play'; i++) update(1 / 60);
    expect(G.t).toBeGreaterThan(30);
    expect(G.kills).toBeGreaterThan(0);
    expect(G.en.length).toBeLessThanOrEqual(260);
  });
  it('le boss apparaît à 10:00 et sa mort termine la run en victoire (MODE.boss)', () => {
    MODE.boss = true;
    G.p.hp = G.p.maxhp = 1e9;
    G.t = 599.9; G.bossDone = false;
    update(0.2);
    expect(G.boss?.d).toBe(BOSSD);
    G.boss!.hp = 1;
    G.main.t = 0;
    G.boss!.x = G.p.x; G.boss!.y = G.p.y + 1;
    update(1 / 60);
    expect(ended).toBe(true);
    expect(G.bossDone).toBe(true);
    MODE.boss = false;
  });
  it('sans boss, tenir jusqu’à 10:00 est une victoire', () => {
    G.p.hp = G.p.maxhp = 1e9;
    G.t = 599.9;
    update(0.2);
    expect(ended).toBe(true);
    expect(G.boss).toBeNull();
  });
  it('mode itération : uniquement des zombies, avec les trois variantes', () => {
    G.p.hp = G.p.maxhp = 1e9;
    const seen = new Set<number>(), types = new Set<string>();
    for (let i = 0; i < 60 * 300 && G.state === 'play'; i++) {
      update(1 / 60);
      for (const e of G.en) { types.add(e.type); seen.add(e.variant) }
    }
    expect([...types]).toEqual(['zombie']);
    expect(seen.size).toBe(ZOMBIE_VARIANTS.length);
  });
  it('mourir termine la run en défaite', () => {
    G.p.hp = 1;
    const e = spawn('casseur', false, G.p.x + 0.3, G.p.y);
    e.hp = 1e9;
    update(1 / 60);
    expect(ended).toBe(false);
  });
});

describe('animation de Steven', () => {
  it('directions sur 8 axes, ordre des planches', () => {
    expect([[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]].map(([x, y]) => dirIndex(x, y))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it("l'image d'impact du marteau coïncide avec l'onde", () => {
    G.p.hp = G.p.maxhp = 1e9;
    const dt = 1 / 120;
    for (let i = 0; i < 120 * 8; i++) {
      const before = G.fx.filter((f) => f.k === 'ring').length;
      update(dt);
      if (G.fx.filter((f) => f.k === 'ring').length > before) {
        expect(G.p.atkT).toBeGreaterThanOrEqual(0);
        const frame = Math.floor((G.p.atkT / G.p.atkD) * HAMMER.frames);
        expect(Math.abs(frame - HAMMER.hit)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('ressenti des coups', () => {
  it("l'onde de l'haltère : son avec le nombre de touchés, fissure, tremblement et micro-gel à 8+", () => {
    const sounds: [string, number | undefined][] = [];
    hooks.sfx = (n, k) => { sounds.push([n, k]) };
    G.p.hp = G.p.maxhp = 1e9;
    for (let i = 0; i < 10; i++) spawn('zombie', false, G.p.x + Math.cos(i) * 1.2, G.p.y + Math.sin(i) * 1.2).hp = 1e6;
    G.main.t = 0;
    update(1 / 60);
    const slam = sounds.find(([n]) => n === 'slam');
    expect(slam?.[1]).toBe(10);
    expect(G.decals.length).toBe(1);
    expect(G.shake).toBeGreaterThan(0);
    expect(G.hitstop).toBeGreaterThan(0);
    // Pendant le micro-gel, le temps de jeu ne s'écoule pas.
    const t = G.t;
    update(1 / 60);
    expect(G.t).toBe(t);
  });
});

describe('fragments de code', () => {
  it('5 emplacements, 3 ouverts ; le 4e au niveau 10, le 5e au niveau 20', () => {
    expect(G.slots.length).toBe(SLOTS.total);
    expect(G.open).toBe(3);
    while (G.lvl < 10) addXP(G.need);
    expect(G.open).toBe(4);
    while (G.lvl < 20) addXP(G.need);
    expect(G.open).toBe(5);
  });
  it("l'ordre compte : Boucle double le fragment qui la suit", () => {
    expect(compile(['boucle', 'echo', 'echo']).echo).toBe(3);
    expect(compile(['echo', 'boucle', 'echo']).echo).toBe(3);
    expect(compile(['echo', 'echo', 'boucle']).echo).toBe(2);
    expect(compile(['boucle', 'scission', null]).split).toBe(2);
  });
  it('Surcharge : +60 % de dégâts, cadence ralentie de 25 %', () => {
    const d0 = wDelay(G.main);
    G.slots[0] = 'surcharge';
    expect(compile(G.slots).mult).toBeCloseTo(1.6);
    expect(wDelay(G.main)).toBeCloseTo(d0 * 1.25);
  });
  it('Écho programme la répétition', () => {
    G.en.length = 0; G.later.length = 0;
    G.slots[0] = 'echo';
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    expect(G.later.length).toBe(1);
  });
  it("Écho s'estompe : chaque répétition fait la moitié de la précédente", () => {
    G.en.length = 0; G.later.length = 0;
    G.slots = ['echo', 'echo', 'echo', 'echo', null];
    const z = spawn('zombie', false, 0.2, 0);
    z.hp = z.max = 1e6;
    buildGrid();
    const crit = G.main.crit; G.main.crit = -1;
    const hits: number[] = [];
    let last = z.hp;
    const rec = () => { hits.push(Math.round(last - z.hp)); last = z.hp };
    castChain(G.main, 0, 0, 2.5, 16, {}); rec();
    for (const l of G.later.splice(0)) { l.fn(); rec() }
    G.main.crit = crit;
    expect(hits).toEqual([16, 8, 4, 2, 1]);
  });
  it('Scission : 3 ondes de demi-taille en triangle autour du joueur, sans dépasser la portée', () => {
    const ps = splitPulses(3, 4, 2.5, 1, 0);
    expect(ps.length).toBe(3);
    // La pointe devant (angle 0), les autres à ±120°, toutes à 0,5 × le rayon.
    expect(ps[0].x).toBeCloseTo(3 + 1.25); expect(ps[0].y).toBeCloseTo(4);
    const ang = ps.map((p) => Math.atan2(p.y - 4, p.x - 3));
    expect(ang[1]).toBeCloseTo((2 * Math.PI) / 3); expect(ang[2]).toBeCloseTo((-2 * Math.PI) / 3);
    for (const p of ps) {
      expect(p.r).toBe(1.25); expect(Math.hypot(p.x - 3, p.y - 4)).toBeCloseTo(1.25);
      expect(Math.hypot(p.x - 3, p.y - 4) + p.r).toBeLessThanOrEqual(2.5 + 1e-9);
    }
    // Pas de malus de dégâts : un zombie collé prend 3 coups pleins.
    G.en.length = 0; G.later.length = 0; G.slots[0] = 'scission';
    spawn('zombie', false, 0.2, 0);
    const z = G.en[0]; z.hp = 1e6;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    expect(1e6 - z.hp).toBeGreaterThanOrEqual(30);
    expect(splitPulses(0, 0, 2.5, 2, 0).length).toBe(9);
  });
  it('la rareté ne règle que la fréquence : communs fréquents, Boucle (légendaire) rare, plus fréquente en fin de run', () => {
    const count = (t: number) => {
      G.t = t;
      const c: Record<string, number> = {};
      for (let i = 0; i < 20000; i++) { const f = rollFrag(); c[f] = (c[f] || 0) + 1 }
      return c;
    };
    const early = count(0), late = count(600);
    expect(early.echo).toBeGreaterThan(early.scission);
    expect(early.scission).toBeGreaterThan(early.boucle);
    expect(early.boucle / 20000).toBeLessThan(0.02);
    expect(late.boucle).toBeGreaterThan(early.boucle * 2);
    expect(FRAG.boucle.r).toBe(4);
  });
  it("l'onde laisse un effet pixel art au style choisi, qui dure WAVE_LIFE", () => {
    G.en.length = 0; G.fx.length = 0; G.wstyle = 'feu';
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    const w = G.fx.find((f) => f.k === 'wave')!;
    expect(w.st).toBe('feu');
    expect(G.decals[G.decals.length - 1].st).toBe('feu');
    G.state = 'play';
    for (let i = 0; i < 30; i++) update(1 / 60);
    expect(G.fx.includes(w)).toBe(true);
    for (let i = 0; i < 30; i++) update(1 / 60);
    expect(G.fx.includes(w)).toBe(false);
  });
  it('Feu : enflamme, brûle 2 s pour +50 % des dégâts, et colore l’onde', () => {
    G.en.length = 0; G.fx.length = 0; G.later.length = 0;
    G.slots = ['feu', null, null, null, null];
    expect(compile(G.slots)).toMatchObject({ burn: 1, style: 'feu' });
    spawn('zombie', false, 0.5, 0);
    const z = G.en[0]; z.hp = z.max = 1e6;
    G.main.crit = -1; // pas de critique : chiffres exacts
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    expect(1e6 - z.hp).toBeCloseTo(10);
    expect(G.fx.find((f) => f.k === 'wave')!.st).toBe('feu');
    G.state = 'play'; G.nextCarrier = G.nextHacker = 1e9; G.p.hp = G.p.maxhp = 1e9;
    z.x = 60; // hors de portée : on ne mesure que la brûlure
    for (let i = 0; i < 60 * (BURN.dur + 0.5); i++) update(1 / 60);
    expect(1e6 - z.hp).toBeCloseTo(15, 0);
  });
  it('Foudre : un arc touche le zombie le plus proche du zombie frappé, même hors de l’onde', () => {
    G.en.length = 0; G.fx.length = 0;
    G.slots = ['foudre', null, null, null, null];
    spawn('zombie', false, 2.2, 0); spawn('zombie', false, 3.8, 0);
    const [a, b] = G.en; a.hp = b.hp = 1e6;
    G.main.crit = -1;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    expect(1e6 - a.hp).toBeCloseTo(10);
    expect(1e6 - b.hp).toBeCloseTo(4);
    expect(G.fx.some((f) => f.k === 'bolt')).toBe(true);
    expect(describeChains()).toEqual(['Frappe : électrifiée.']);
  });
  it('Glace : ralentit toujours de 50 % pendant 2 s ; sans gel, pas de bonus de dégâts', () => {
    const c0 = CHILL.chance; CHILL.chance = 0;
    G.en.length = 0; G.fx.length = 0;
    G.slots = ['glace', null, null, null, null];
    expect(compile(G.slots)).toMatchObject({ chill: 1, style: 'glace' });
    spawn('zombie', false, 2, 0);
    const z = G.en[0]; z.hp = z.max = 1e6;
    G.main.crit = -1;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    CHILL.chance = c0;
    expect(1e6 - z.hp).toBeCloseTo(10);
    expect(z.slowT).toBe(CHILL.slowDur);
    expect(z.chillT ?? 0).toBe(0);
    // Il avance deux fois moins vite qu'un zombie normal placé de l'autre côté.
    spawn('zombie', false, -6, 0);
    const n = G.en[1]; n.hp = 1e6;
    z.x = 6; z.kx = z.ky = 0;
    G.state = 'play'; G.nextCarrier = G.nextHacker = 1e9; G.p.hp = G.p.maxhp = 1e9; G.main.t = 99;
    for (let i = 0; i < 30; i++) update(1 / 60);
    expect((6 - z.x) / (n.x + 6)).toBeCloseTo(0.5, 1);
  });
  it('Glace : chance de gel (20 %, cumulée avec plusieurs Glace)', () => {
    expect(freezeChance(1)).toBeCloseTo(0.2);
    expect(freezeChance(2)).toBeCloseTo(0.36);
  });
  it('Glace : glaçon de 2 s (immobile, sans recul, ne mord pas), +25 % de dégâts, puis immunité au gel', () => {
    const c0 = CHILL.chance; CHILL.chance = 1;
    G.en.length = 0; G.fx.length = 0;
    G.slots = ['glace', null, null, null, null];
    spawn('zombie', false, 0.3, 0);
    const z = G.en[0]; z.hp = z.max = 1e6;
    G.main.crit = -1;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    expect(1e6 - z.hp).toBeCloseTo(10 * CHILL.vuln);
    expect(z.chillT).toBe(CHILL.dur);
    // Collé à Steven pendant 2 s : il ne bouge pas et ne fait aucun dégât.
    G.state = 'play'; G.nextCarrier = G.nextHacker = 1e9; G.main.t = 99; G.p.hp = G.p.maxhp = 100;
    const x0 = z.x;
    for (let i = 0; i < 60 * 1.9; i++) { G.p.x = G.p.y = 0; update(1 / 60) }
    expect(z.x).toBe(x0);
    expect(G.p.hp).toBe(100);
    // Dégel : une nouvelle onde glacée ne le regèle pas tout de suite (mais le ralentit).
    for (let i = 0; i < 12; i++) update(1 / 60);
    expect(z.chillT).toBeLessThanOrEqual(0);
    expect(z.chillCd).toBeGreaterThan(0);
    buildGrid();
    castChain(G.main, z.x, z.y, 2.5, 10, { main: true });
    CHILL.chance = c0;
    expect(z.chillT).toBeLessThanOrEqual(0);
    expect(z.slowT).toBe(CHILL.slowDur);
  });
  it('Glace : le boss est ralenti mais pas gelé, sauf si CHILL.boss (future bénédiction)', () => {
    const c0 = CHILL.chance; CHILL.chance = 1;
    G.en.length = 0;
    G.slots = ['glace', null, null, null, null];
    spawnBoss();
    const b = G.boss!; b.x = 1; b.y = 0;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    expect(b.slowT).toBe(CHILL.slowDur);
    expect(b.chillT ?? 0).toBe(0);
    CHILL.boss = true;
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    CHILL.boss = false; CHILL.chance = c0;
    expect(b.chillT).toBe(CHILL.dur);
  });
  it('résumé lisible : une ligne par chaîne, élément hérité par le déclencheur sans élément', () => {
    G.slots = ['surcharge', 'feu', null, null, null];
    G.trigs = [{ id: 'kill', slots: ['scission', null, null] }, { id: 'hurt', slots: ['glace', null, null] }];
    expect(describeChains()).toEqual([
      'Frappe : dégâts ×1,6, enflammée.',
      'Sur kill : 3 ondes en triangle, enflammée (héritée).',
      'Sur coup reçu : glacée.',
    ]);
  });
  it("un porteur lâche un fragment ; il va en réserve, jamais directement dans l'arme", () => {
    G.t = 30;
    update(1 / 60);
    const c = G.en.find((e) => e.carry)!;
    expect(c).toBeTruthy();
    hit(c, 1e9);
    expect(G.gfr.length).toBe(1);
    G.gfr[0].x = G.p.x; G.gfr[0].y = G.p.y; G.gfr[0].t = 1;
    update(1 / 60);
    expect(G.slots.filter(Boolean).length).toBe(0);
    expect(G.bag.length).toBe(1);
    takeFrag('boucle');
    expect(G.bag.length).toBe(2); expect(G.bag[1]).toBe('boucle');
    expect(G.slots.filter(Boolean).length).toBe(0);
  });
  it("un emplacement déverrouillé reste vide jusqu'au passage chez le hacker", () => {
    G.bag = ['echo'];
    while (G.lvl < SLOTS.unlockAt[0]) addXP(G.need);
    expect(G.open).toBe(SLOTS.start + 1);
    expect(G.slots.filter(Boolean).length).toBe(0);
    expect(G.bag).toEqual(['echo']);
  });
  it("atelier : échanger, ranger en réserve ; un emplacement verrouillé reste fermé", () => {
    G.slots = ['echo', 'scission', null, null, null]; G.bag = ['boucle'];
    swapFrag({ z: 'slot', i: 0 }, { z: 'slot', i: 1 });
    expect(G.slots.slice(0, 2)).toEqual(['scission', 'echo']);
    swapFrag({ z: 'bag', i: 0 }, { z: 'slot', i: 2 });
    expect(G.slots[2]).toBe('boucle'); expect(G.bag).toEqual([]);
    swapFrag({ z: 'slot', i: 0 }, { z: 'bag', i: 0 });
    expect(G.slots[0]).toBeNull(); expect(G.bag).toEqual(['scission']);
    swapFrag({ z: 'bag', i: 0 }, { z: 'slot', i: 4 });
    expect(G.slots[4]).toBeNull();
  });
  it('le hacker arrive ; rester 3 s dans sa zone ouvre l’atelier', () => {
    let opened = 0;
    hooks.hack = () => { opened++; G.state = 'hack' };
    G.p.hp = G.p.maxhp = 1e9;
    G.t = 90; G.nextCarrier = 1e9;
    update(1 / 60);
    const hk = G.hacker!;
    expect(hk).toBeTruthy();
    for (let i = 0; i < 60 * 4 && G.state === 'play'; i++) { G.p.x = hk.x; G.p.y = hk.y; update(1 / 60) }
    expect(opened).toBe(1);
    expect(G.hacker).toBeNull();
  });
});

describe('mode test', () => {
  it('Hackintosh est là tout de suite, ne part jamais et revient si on s\'éloigne', () => {
    newGame(true);
    let opened = 0;
    hooks.hack = () => { opened++; G.state = 'play' };
    expect(G.open).toBe(SLOTS.total);
    update(1 / 60);
    expect(G.hacker).toBeTruthy();
    // Loin de sa zone longtemps : il reste.
    for (let i = 0; i < 60 * 60; i++) { G.p.hp = G.p.maxhp; update(1 / 60) }
    expect(G.hacker).toBeTruthy();
    // On entre dans sa zone : l'atelier s'ouvre, il reste, et ne se rouvre pas tant qu'on ne ressort pas.
    const hk = G.hacker!;
    for (let i = 0; i < 60 * 8; i++) { G.p.x = hk.x; G.p.y = hk.y; G.p.hp = G.p.maxhp; update(1 / 60) }
    expect(opened).toBe(1);
    expect(G.hacker).toBe(hk);
    // On s'éloigne beaucoup : il revient à quelques pas.
    G.p.x += 40;
    // Quelques images : un micro-gel (frappe sur 8+ zombies) peut sauter la première.
    for (let i = 0; i < 6; i++) update(1 / 60);
    expect(Math.hypot(G.hacker!.x - G.p.x, G.hacker!.y - G.p.y)).toBeLessThan(10);
  });
  it('le catalogue pose une copie illimitée ; y reposer un fragment le retire', () => {
    newGame(true);
    swapFrag({ z: 'cat', i: FRAG_IDS.indexOf('scission') }, { z: 'slot', i: 0 });
    swapFrag({ z: 'cat', i: FRAG_IDS.indexOf('scission') }, { z: 'slot', i: 4 });
    expect(G.slots).toEqual(['scission', null, null, null, 'scission']);
    swapFrag({ z: 'cat', i: 0 }, { z: 'bag', i: 0 });
    expect(G.bag).toEqual([FRAG_IDS[0]]);
    swapFrag({ z: 'slot', i: 0 }, { z: 'cat', i: 2 });
    swapFrag({ z: 'bag', i: 0 }, { z: 'cat', i: 0 });
    expect(G.slots[0]).toBeNull(); expect(G.bag).toEqual([]);
  });
});

describe('déclencheurs', () => {
  const runLater = () => { const l = G.later; G.later = []; for (const lt of l) lt.fn() };
  beforeEach(() => { G.en.length = 0; G.fx.length = 0; G.later.length = 0; G.main.crit = -1 });

  it('Sur kill : un kill de la frappe lance une petite onde, qui ne relance aucun déclencheur', () => {
    G.trigs = [{ id: 'kill', slots: [null, null, null] }];
    spawn('zombie', false, 1, 0); spawn('zombie', false, 2.3, 0);
    const [a, b] = G.en; a.hp = 1; b.hp = 1; // b est hors de la frappe (rayon 1,5), dans la petite onde
    buildGrid();
    castChain(G.main, 0, 0, 1.5, 10, { main: true });
    expect(a.dead).toBe(true); expect(b.dead).toBeFalsy();
    expect(G.later.length).toBe(1);
    runLater();
    expect(b.dead).toBe(true);
    expect(G.later.length).toBe(0); // le kill de b par l'onde déclenchée ne relance rien
  });
  it('sans le déclencheur, rien ne part', () => {
    G.trigs = [];
    spawn('zombie', false, 1, 0); G.en[0].hp = 1;
    buildGrid();
    castChain(G.main, 0, 0, 1.5, 10, { main: true });
    expect(G.later.length).toBe(0);
  });
  it("une chaîne de déclencheur sans élément hérite de celui de la frappe ; avec le sien, elle le garde", () => {
    G.slots = ['feu', null, null, null, null];
    G.trigs = [{ id: 'kill', slots: [null, null, null] }];
    spawn('zombie', false, 1, 0); spawn('zombie', false, 2.3, 0);
    const [a, b] = G.en; a.hp = 1; b.hp = b.max = 1e6;
    buildGrid();
    castChain(G.main, 0, 0, 1.5, 10, { main: true });
    G.fx.length = 0; runLater();
    expect(G.fx.find((f) => f.k === 'wave')!.st).toBe('feu');
    expect(b.burnT).toBeGreaterThan(0);
    G.trigs[0].slots[0] = 'glace';
    expect(describeChains()[1]).toBe('Sur kill : glacée.');
  });
  it('Sur coup reçu : riposte autour de Steven, une fois par seconde au plus', () => {
    G.trigs = [{ id: 'hurt', slots: [null, null, null] }];
    G.state = 'play'; G.p.hp = G.p.maxhp = 1e6;
    hurt(5);
    expect(G.later.length).toBe(1);
    G.p.inv = 0; hurt(5);
    expect(G.later.length).toBe(1);
    G.hurtCd = 0; G.p.inv = 0; hurt(5);
    expect(G.later.length).toBe(2);
  });
  it('Sur gros impact : 8 zombies touchés ou plus d’un coup', () => {
    G.trigs = [{ id: 'combo', slots: [null, null, null] }];
    for (let i = 0; i < 7; i++) { spawn('zombie', false, Math.cos(i) * 1.2, Math.sin(i) * 1.2); G.en[i].hp = 1e6 }
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 1, { main: true });
    expect(G.later.length).toBe(0);
    spawn('zombie', false, 0.5, 0); G.en[7].hp = 1e6;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 1, { main: true });
    expect(G.later.length).toBe(1);
  });
  it('Toutes les 3 frappes : une frappe sur trois', () => {
    G.trigs = [{ id: 'every', slots: [null, null, null] }];
    FIRE.main(G.main); FIRE.main(G.main);
    expect(G.later.length).toBe(0);
    FIRE.main(G.main);
    expect(G.later.length).toBe(1);
  });
  it('Sur critique : un coup critique de la frappe lance une petite onde', () => {
    G.trigs = [{ id: 'crit', slots: [null, null, null] }];
    G.main.crit = 10; // chance plafonnée à 60 %
    for (let i = 0; i < 12; i++) { spawn('zombie', false, Math.cos(i) * 1.2, Math.sin(i) * 1.2); G.en[i].hp = 1e6 }
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 1, { main: true });
    expect(G.later.length).toBeGreaterThan(0);
  });
  it("élite après 3:00 : cartouche de déclencheur ; au choix, 2 déclencheurs ; le 3e emplacement s'ouvre au niveau 15", () => {
    G.t = 200;
    const e1 = spawn('zombie', true, 5, 5); hit(e1, 1e9);
    expect(G.chests[G.chests.length - 1].trig).toBe(true);
    const e2 = spawn('zombie', true, 5, 5); hit(e2, 1e9);
    expect(G.chests[G.chests.length - 1].trig).toBe(false); // le palier de 3:00 est déjà donné : coffre normal
    const cards = trigCards();
    expect(cards.length).toBe(2);
    expect(cards[0].key).not.toBe(cards[1].key);
    cards[0].apply();
    expect(G.trigs.length).toBe(1);
    expect(trigOpen()).toBe(2);
    G.bag = ['echo', 'feu', 'glace'];
    swapFrag({ z: 'bag', i: 0 }, { z: 'slot', i: 0, c: 1 });
    expect(G.trigs[0].slots[0]).toBe('echo');
    swapFrag({ z: 'bag', i: 0 }, { z: 'slot', i: 2, c: 1 });
    expect(G.trigs[0].slots[2]).toBeNull(); // verrouillé avant le niveau 15
    while (G.lvl < 15) addXP(G.need);
    expect(trigOpen()).toBe(3);
  });
});

describe('SkynFlouz', () => {
  beforeEach(() => newGame());
  it('chaque kill rapporte de l’or, plus pour élites, chromatiques et boss', () => {
    const k = (e: ReturnType<typeof spawn>) => { const v = G.flouz; hit(e, 1e9); return G.flouz - v };
    expect(G.flouz).toBe(0);
    expect(k(spawn('zombie', false, 5, 5))).toBe(FLOUZ.kill);
    expect(k(spawn('zombie', true, 5, 5))).toBe(FLOUZ.elite);
    expect(k(spawnChroma())).toBe(FLOUZ.chroma);
    hooks.end = () => {};
    spawnBoss();
    expect(k(G.boss!)).toBe(FLOUZ.boss);
  });
});

describe('coffres à capturer', () => {
  beforeEach(() => { newGame(); G.en.length = 0; G.nextChroma = G.nextHacker = 1e9 });
  const stay = (s: number) => { for (let i = 0; i < s * 60 && G.state === 'play'; i++) update(1 / 60) };
  it('un coffre apparaît à quelques pas, au plus VAULT.max à la fois', () => {
    G.t = VAULT.first; update(1 / 60);
    expect(G.vaults.length).toBe(1);
    const d = Math.hypot(G.vaults[0].x - G.p.x, G.vaults[0].y - G.p.y);
    expect(d).toBeGreaterThanOrEqual(VAULT.dist - 0.1); expect(d).toBeLessThanOrEqual(VAULT.dist + VAULT.spread + 0.1);
  });
  it('sans assez de SkynFlouz la jauge ne monte pas ; avec, on paie et le suivant coûte plus cher', () => {
    let opened = 0;
    hooks.cards = () => { opened++ };
    G.nextVault = 1e9;
    G.vaults = [{ x: G.p.x + 0.5, y: G.p.y, fill: 0 }];
    G.flouz = VAULT.price - 1;
    stay(VAULT.fill + 0.5);
    expect(G.vaults[0].fill).toBe(0); expect(opened).toBe(0);
    G.flouz = 100;
    stay(VAULT.fill + 0.2);
    expect(opened).toBe(1);
    expect(G.vaults.length).toBe(0);
    expect(G.flouz).toBe(100 - VAULT.price);
    expect(vaultPrice()).toBe(Math.round(VAULT.price * VAULT.grow));
  });
});

describe('zombie chromatique', () => {
  beforeEach(() => { G.en.length = 0; G.later.length = 0; G.main.crit = -1 });
  it('apparaît à 2:30, jamais deux à la fois', () => {
    G.state = 'play'; G.p.hp = G.p.maxhp = 1e9; G.nextCarrier = G.nextHacker = 1e9;
    G.t = CHROMA.first; update(1 / 60);
    expect(G.en.filter((e) => e.chroma).length).toBe(1);
    G.t = G.nextChroma; update(1 / 60);
    expect(G.en.filter((e) => e.chroma).length).toBe(1);
  });
  it('insensible au recul, au gel et à la brûlure, mais il prend les dégâts', () => {
    const c0 = CHILL.chance; CHILL.chance = 1;
    G.slots = ['glace', 'feu', null, null, null];
    const z = spawnChroma(); z.x = 1; z.y = 0;
    const hp0 = z.hp;
    buildGrid();
    castChain(G.main, 0, 0, 2.5, 10, { main: true });
    CHILL.chance = c0;
    expect(z.hp).toBeLessThan(hp0);
    expect(z.kx).toBe(0);
    expect(z.chillT ?? 0).toBe(0); expect(z.slowT ?? 0).toBe(0); expect(z.burnT ?? 0).toBe(0);
    expect(z.max).toBeCloseTo(20 * CHROMA.hp);
  });
  it('tué, il lâche un prisme : Steven devient chromatique (invincible, rapide, blesse au contact)', () => {
    const z = spawnChroma(); z.x = 3; z.y = 0;
    hit(z, 1e9);
    const pr = G.chests.find((c) => c.prism)!;
    expect(pr).toBeTruthy();
    G.state = 'play'; G.nextCarrier = G.nextHacker = G.nextChroma = 1e9;
    const sp0 = pSpeed();
    G.p.x = pr.x; G.p.y = pr.y;
    update(1 / 60);
    expect(G.p.chroma).toBeGreaterThan(CHROMA.dur - 0.1);
    expect(offered).toBe(0); // pas de cartes : c'est un pouvoir, pas un coffre
    expect(pSpeed()).toBeCloseTo(sp0 * CHROMA.pSpeed);
    const hp = G.p.hp; G.p.inv = 0; hurt(50);
    expect(G.p.hp).toBe(hp);
    spawn('zombie', false, G.p.x + 0.5, G.p.y); const v = G.en[G.en.length - 1]; v.hp = v.max = 1e6;
    for (let i = 0; i < 30; i++) update(1 / 60);
    expect(v.hp).toBeLessThan(1e6);
    for (let i = 0; i < 60 * CHROMA.dur; i++) update(1 / 60);
    expect(G.p.chroma).toBeLessThanOrEqual(0);
  });
});
