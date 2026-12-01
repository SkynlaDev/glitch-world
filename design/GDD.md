# GlitchWorld — règles implémentées (v0.1)

Reconstitué depuis le code du prototype le 2026-11-27. Les chiffres font foi tant que le code ne change pas.

## Boucle
- Run de 10 min ; DJ Overflow apparaît à 10:00. Après la victoire : mode endless possible.
- 1 unité (u) = 1/20 du plus petit côté de l'écran.
- Orbes d'XP sur chaque mort (×10 pour une élite). XP pour passer le niveau L : `round(6 + 5(L−1) + 0,15 L²)`.
- Niveau 2 : choix de l'arme secondaire (Épée, Arc, Météorite), gardée toute la run.
- Ensuite chaque niveau : 3 cartes (1 arme, 1 babiole, puis l'une ou l'autre). Relances via la Touche F5.

## Raretés
| Rareté | Multiplicateur | Incrément |
| --- | --- | --- |
| Commun | ×1 | +1 |
| Peu commun | ×1,5 | +1 |
| Rare | ×2 | +2 |
| Épique | ×2,5 | +2 |
| Légendaire | ×3 | +3 |

Poids de tirage à la minute m : `[max(30, 60−3m), 25+m, 10+m, 4+0,6m, 1+0,4m]`.

## Formules d'arme
- Dégâts = base × (1 + bonus dégâts arme + débordement) × (1 + 5 % × Protéine)
- Délai = cd / ((1 + cadence) × (1 + 4 % × Café)), plancher 0,3 s
- Zone = base × (1 + bonus zone) × (1 + 5 % × Perche), plafond par arme
- Une stat au plafond, ou une spéciale déjà prise, devient une carte « débordement » : +15 % × multiplicateur de dégâts.

| Arme | Dégâts | Délai | Zone (plafond) | Spéciales |
| --- | --- | --- | --- | --- |
| Haltère Ego (Steven) | 10 | 1,6 s | rayon 2,5 (8) | Aucune : l’onde de choc repousse toujours (Inversion aspire), critiques à la place |
| Épée | 14 | 1,2 s | portée 2 (8) | Frappe des deux côtés |
| Arc | 12 | 1 s | portée 8 (12) | +flèches (max 12) |
| Météorite | 35 | 3 s | zone 2 (8) | +météorites (max 8) |

**Améliorations de l'Haltère Ego** : seulement cadence, puissance, chance de critique (+4 points × multiplicateur, 5 % de base, plafond 60 %), dégâts critiques (+20 % × multiplicateur, ×1,5 de base) et rayon. Aucune répétition (double onde, échos, divisions) : elles viennent uniquement des fragments de code, pour que les glitchs aient un vrai intérêt. Un critique s'affiche en jaune avec « ! ».

PV des zombies : 20 × (1 + 0,35 par minute), soit 90 PV à 10 min. La carte de puissance donne +7 % × multiplicateur. Objectif mesuré par simulation (cartes tirées au hasard) : 2 à 2,5 coups pour tuer un zombie jusqu'au niveau 15 environ ; les one-shots viennent des critiques et des fragments (Surcharge), pas des cartes seules.

## Babioles
Protéine (+5 % dégâts), Perche à selfie (+5 % zone), Café serré (+4 % cadence), Gourde (+10 PV max), Pansement (0,3 PV/s), Casque de vélo (−4 % dégâts subis, plancher 40 %), Chaussettes antidérapantes (+5 % vitesse), Aimant (+15 % ramassage), Manuel de triche (+5 % XP), Touche F5 (+1 relance). Valeurs × multiplicateur de rareté.

## Steven « Go Muscu »
120 PV, vitesse 0,9 (3,6 u/s). Passif Gonflette : +1 cumul par ennemi touché par l'onde (max 25) = +2 % de rayon et +1 % de dégâts par cumul ; perd 1 cumul toutes les 0,15 s après 3 s sans toucher. Grossit à 10 et 20 cumuls.

Héros verrouillés : Maya (survivre 5 min), Mister Bounce (tuer 300 ennemis), Markico (toucher 15 ennemis d'un coup). Pas encore jouables.

## Ennemis
PV × (1 + 12 % par minute). Élites toutes les 75 s dès 2:00 : PV ×8, taille ×1,3, dégâts ×1,5, lâchent un coffre (3 babioles rares ou mieux).

| Ennemi | Arrive à | PV | Vitesse | Dégâts | Comportement |
| --- | --- | --- | --- | --- | --- |
| Copié-Collé | 0:00 | 20 | 0,45 | 5 | Nappe de fond, 30 + 20/min (max 220) |
| Livreur Express | 1:00 | 8 | 1,6 | 8 | Convois en ligne droite, meurt au contact |
| Casseur | 2:00 | 20 | 0,8 | 5 | S'arrête à 6,5 u, lance un pavé (8) toutes les 3 s |
| Videur Hitbox XXL | 3:00 | 150 | 0,4 | 15 | Hitbox géante visible, insensible au recul, bloque les flèches |
| Fêtard en boucle | 4:00 | 30 | 0,5 | 5 | Flaque toutes les 2,5 s : −30 % de vitesse pendant 3 s |

## Boss : DJ Overflow
2 500 PV, insensible au recul. Une attaque télégraphiée 1 s, toutes les 3,6 s :
- **Drop** (deux fois plus probable) : anneau qui s'étend avec 3 trous ; 15 dégâts si on n'y passe pas.
- **Sample** : zone de 2,5 u sous le joueur, 20 dégâts.
- **Chenille** : cercle de 14 Copié-Collé autour du joueur.
- **Disque rayé** : tous les ennemis reculent pendant 3 s.

## Prévu (annoncé à l'écran titre)
Glitchs, hacker, marchand.

## Fragments de code (v0.2)
L'arme principale a 5 emplacements : 3 ouverts au départ, le 4e au niveau 10, le 5e au niveau 20. Armes secondaires désactivées (`MODE.secondary`).
La chaîne se lit de gauche à droite ; chaque fragment agit sur ce qui sort du précédent. L'ordre compte.

| Fragment | Code | Rareté | Effet |
|---|---|---|---|
| Écho | `echo()` | Commun | L'onde se répète 0,4 s plus tard (4 max), chaque écho à 50 % du précédent (100 → 50 → 25 → 12 → 6 %) |
| Scission | `split(3)` | Rare | L'onde devient 3 ondes de **50 % de la taille** de l'onde de base, dont les centres forment un triangle autour de Steven (pointe dans la direction où il regarde), à 0,5 × le rayon. Chaque onde passe par Steven et aucune ne dépasse la portée d'origine ; elles se recoupent deux à deux. Dégâts inchangés. Ce n'est pas un ×3 immédiat : tout est proportionnel au rayon, donc les bonus de portée (cartes, Perche, Gonflette) agrandissent les ondes et leurs chevauchements. 2 scissions = chaque onde se redivise (tourné de 60°) : 9 ondes de 25 % |
| Inversion | `invert()` | Commun | Aspire au lieu de repousser |
| Surcharge | `overclock()` | Peu commun | Dégâts ×1,6 ; cadence −25 % par Surcharge présente |
| Feu | `fire()` | Peu commun | **Élément.** Les zombies touchés brûlent 2 s : +50 % des dégâts du coup, en tics de 0,5 s (chiffres orange, sans son). La brûlure se rallume au lieu de se cumuler (la plus forte l'emporte) ; 2 Feu (ou Boucle devant) = brûlure ×2. L'onde prend le style feu |
| Foudre | `shock()` | Peu commun | **Élément.** Chaque zombie touché lance un arc électrique sur le zombie le plus proche (2 u max), qui prend 40 % des dégâts (chiffres bleu pâle). 2 Foudre (ou Boucle devant) = arcs vers les 2 plus proches. L'onde prend le style foudre |
| Glace | `freeze()` | Peu commun | **Élément.** Chaque zombie touché est **ralenti de 50 % pendant 2 s** (givre à ses pieds) et a **20 % de chance d'être gelé** (1 − 0,8ⁿ avec n Glace, soit 36 % avec 2) : enfermé 2 s dans un glaçon, immobile, sans recul ni dégâts de contact, et +25 % de dégâts subis de toutes les sources dès ce coup. Après le dégel, immunisé au gel 1,5 s. Le boss est ralenti mais pas gelé. Tous ces chiffres sont dans `CHILL` (`src/game/chain.ts`), prévus pour de futures **bénédictions** : chance de gel, durée du gel, gel du boss. L'onde prend le style glace |
| Boucle | `loop(2)` | Légendaire | Le fragment suivant agit deux fois |

- **Obtention** : un zombie porteur (halo magenta, puce `</>` au-dessus de la tête, PV ×2) apparaît à 0:30 puis toutes les 40–60 s (2 max en même temps) et lâche un fragment. **Rareté** : chaque fragment a une rareté fixe, qui ne change que sa fréquence d'apparition (pas son effet). Le porteur tire une rareté avec les mêmes poids que les cartes (de plus en plus généreux avec le temps), puis un fragment de cette rareté. La couleur de la rareté borde le fragment au sol, dans le HUD et dans l'atelier. Ramassé, il va **toujours en réserve** (icône clignotante avec le nombre, à droite des emplacements du HUD) : seul Hackintosh peut l'installer dans l'arme. Un emplacement déverrouillé au niveau 10 ou 20 reste vide jusqu'au prochain passage chez lui.
- **Réarrangement** : seulement chez **Hackintosh**, le hacker (chibi PixelLab : mulet blond, lunettes rondes, veste marron, tee-shirt blanc, gant électronique ; clin d'œil aux hackers des années 80), qui apparaît à 1:30 puis toutes les 2 min, à 7 u, et reste 40 s (le temps ne s'écoule que hors de sa zone). Rester 3 s dans sa zone (rayon 1,6 u) remplit la jauge et ouvre l'atelier, en pause. Toucher un fragment puis un emplacement pour les échanger.

## Rendu de l'onde (v0.3)
L'onde est dessinée en vrai pixel art par le code (`src/render/wave.ts`) : carrés de taille fixe (environ 1/13 d'unité) quel que soit le rayon, donc cohérente sur les ondes de Scission, de Sur kill → et sous Gonflette. Expansion en 0,22 s, flash tramé au centre, anneau de 6 couches (bord avant, bande, traînée tramée), puis dissolution pixel par pixel ; durée 0,55 s. Particules le long de l'anneau.

Le **style d'onde** (`src/data/wave-styles.ts`) est une fiche de données : palette, forme du bord, particules, lueur des fissures. Les fragments d'élément (Feu, Foudre, Glace) choisissent le style : le dernier élément lu dans la partie de la chaîne l'emporte (les ondes de Sur kill → **héritent de l'élément de l'onde qui les lance** (effet et style) ; un élément placé après `onKill:` remplace cet héritage pour elles seulement). Sans élément, c'est Base (ou le style choisi en mode test).
| Style | Bord | Particules |
|---|---|---|
| Base | lisse, neutre (blanc et gris) | éclats de bitume qui volent en cloche |
| Feu (brouillon) | ondulé, orange → rouge | flammèches qui montent et s'éteignent |
| Foudre (brouillon) | zigzag qui change 20 fois/s, clignote | étincelles, arcs du centre vers l'anneau |
| Glace | hérissé de pics de cristal, bleu et blanc | éclats de glace fins qui volent |

En mode test, le menu pause a un bouton « Style d'onde » pour passer de l'un à l'autre. Prochaine étape envisagée : particules dessinées avec PixelLab (16–32 px), après validation d'une description en français.

## Zombie chromatique (v0.4)
Un zombie qui scintille en arc-en-ciel (bandes de couleurs qui défilent sur le sprite, étincelles autour). Il apparaît à **2:30** puis toutes les 2:30 à 3:00, jamais deux à la fois. Vitesse ×1,6, PV ×6, **insensible au recul, au gel et à la brûlure** (il prend quand même les dégâts et les arcs). Réglages : `CHROMA` dans `src/data/game-data.ts`.

Tué, il lâche un **prisme** (losange arc-en-ciel). Le ramasser rend **Steven chromatique pendant 6 s** : invincible, vitesse ×1,3, et toutes les 0,2 s les zombies à moins de 1,1 u prennent 60 % des dégâts de l'haltère et sont repoussés. Son onde passe en arc-en-ciel. Il clignote la dernière seconde et demie. En mode test, le menu pause a un bouton « Test : zombie chromatique ».

## Déclencheurs (v0.4)
La frappe a sa chaîne (5 emplacements). Les **déclencheurs** ne sont plus des fragments : chacun se débloque et arrive avec **sa propre chaîne** (3 emplacements, 2 ouverts, le 3e au niveau 15). Données : `src/data/triggers.ts`.

| Déclencheur | Code | Événement | Onde (× la frappe, Gonflette comprise) | Build |
|---|---|---|---|---|
| Sur kill → | `onKill:` | un zombie meurt | là où il meurt, rayon ×0,5 (min 1,1 u), dégâts ×0,6 | Horde |
| Sur coup reçu → | `onHurt:` | un zombie te touche (1 fois/s au plus) | autour de Steven, rayon ×1, dégâts ×1 | Tank |
| Sur critique → | `onCrit:` | un coup critique | sur le zombie critiqué, rayon ×0,5, dégâts ×0,6 | Critique |
| Sur gros impact → | `onCombo(8):` | la frappe touche 8 zombies ou plus | autour de Steven, rayon ×1,5, dégâts ×1 | Aspirateur |
| Toutes les 3 frappes → | `every(3):` | une frappe sur 3 | au même endroit, rayon ×1, dégâts ×2,5 | Rythme |

- **Seules les ondes de la frappe déclenchent** (échos, Scission et arcs de Foudre compris). Une onde de déclencheur n'en relance jamais : c'est le garde-fou contre l'explosion de puissance. Kill et critique puisent en plus dans le budget de 30 ondes (recharge 20/s).
- **Élément** : une chaîne de déclencheur sans élément hérite de celui de la frappe (« héritée » dans le résumé) ; avec son propre élément, c'est le sien.
- **Déblocage** : la première élite tuée après 3:00, puis après 6:00, lâche une **cartouche** (puce violette `</>`) au lieu d'un coffre. La ramasser propose 2 déclencheurs pas encore pris ; 2 déclencheurs max par partie.
- **Atelier** : une ligne par chaîne (« Frappe → », puis chaque déclencheur), « ??? → » dit quand gagner le suivant. HUD : une mini-chaîne par déclencheur sous l'arme.

## Menus (v0.4)
Écran titre (logo qui bugue, « Appuie pour commencer », n'importe quelle touche ou un clic) → menu principal (Jouer, Comment jouer, Options, Mode test) → **sélection du personnage** : galerie à gauche (rareté, silhouette pour les verrouillés), fiche à droite (portrait animé, surnom, style de jeu, accroche, 5 stats en barres avec leur valeur, arme et passif ; condition de déblocage pour un verrouillé). Barre d'actions collée en bas (Retour, Incarner). Échap ou B (manette) revient en arrière. « Écran titre » dans la pause ramène au menu principal. Code : `src/ui/menus.ts` ; données des héros : `HEROES` dans `src/data/game-data.ts`.

## Mode test
Bouton « Mode test » à l'écran titre (ou `__start(true)` dans la console). Pour essayer les combinaisons de fragments :
- Hackintosh est là dès le départ et ne part jamais ; si on s'éloigne à plus de 14 u, il réapparaît à 7 u.
- Après l'atelier, il faut sortir de sa zone puis y revenir pour le rouvrir.
- Les 5 emplacements sont ouverts dès le début.
- L'atelier montre un **catalogue** illimité : toucher un fragment du catalogue puis un emplacement y pose une copie ; reposer un fragment sur le catalogue le retire. Bouton « Tout retirer ».
- « Rejouer » relance en mode test.
- Atelier : ligne « Déclencheurs » pour activer ou retirer n'importe lequel des 5 ; leurs chaînes ont 3 emplacements ouverts.
- Menu pause : bouton « Style d'onde » (Base, Feu, Foudre, Glace ; sert quand la chaîne n'a pas d'élément).

## SkynFlouz (v0.4)

L'argent de la partie. Chaque kill en rapporte : zombie 1, élite 10, zombie chromatique 25, boss 100 (`FLOUZ` dans `game-data.ts`).
Il ne sert **que dans la partie en cours** : il repart à zéro à chaque partie, rien n'est gardé entre deux runs.
Affiché dans le HUD sous le compteur de kills (la pièce sautille quand il monte), dans la pause et sur l'écran de fin.
Il se dépense dans les coffres à capturer.

### Coffres à capturer

Un coffre apparaît toutes les 45 s (premier à 0:40) à 8-12 u de Steven, 2 au maximum sur la carte ; laissé à plus de 30 u, il disparaît.
Rester 2 s dans sa zone (rayon 1,6 u) **avec assez de SkynFlouz** remplit la jauge ; on paie alors le prix et on choisit une babiole parmi trois, rare ou mieux.
Sans assez d'argent, la zone et le prix passent en rouge (« il manque N ») et la jauge ne monte pas.
Prix : 20, puis ×1,5 à chaque coffre ouvert (20 → 30 → 45 → 68 → 101…). Réglages dans `VAULT` (`game-data.ts`).

