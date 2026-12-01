# ROMA digital edition: design notes

The browser game in `game/` follows the Official Rulebook v1.9 file, Nation Stats 050826,
the civilization cards, the Sea Peril, Combat and Conquest card PDFs, Will of the Gods v1.5 and `ROMA_Map.pdf`.
Where those sources are silent or ambiguous, the game makes the choices below. Each one is
easy to change; tell Claude which ones you want different.

## Choices the sources don't settle

| Topic | What the game does | Where to change it |
|---|---|---|
| Gallia Colonist | Costs **2 Population + 3/3/3** (was 3P), designer's change after simulation. | `CIVS.gaul.costs.colony` in `game/rules.js` |
| Gallia Swift Settlers | Colonists moving alone get double movement on routes inside Gallia, designer's change after simulation. | `CIVS.gaul.fastColonists` in `game/rules.js` |
| Overwhelming Force | Also requires **at least 10 cities**, designer's change after simulation. | `OF_MIN_CITIES` in `game/rules.js` |
| Carthago Aqueduct and milestones | Aqueduct **3P 3/3/3** (was 4/4/4/4); free Infantry from Population **3** (was past 4). Designer's changes after simulation. | `CIVS.carthage` in `game/rules.js` |
| Carthago free Ports | Every coastal city Carthago founds starts with a Port, designer's change after simulation. | `CIVS.carthage.freePort` in `game/rules.js` |
| Syracusae – Sparta | New 6-segment sea route added by the designer (not on the printed board). | `ADDED` in `tools/make_mapdata.py` |
| Carthaginian sea routes | Added sea routes Cirta – Carthago Nova (8), Utica – Cirta (3) and Cirta – Portus Magnus (5); Carthago – Caralis lengthened to 5 (board 3). Designer's changes. | `ADDED` in `tools/make_mapdata.py` |
| Roma free building | **Free Aqueduct** in the capital instead of a free Colosseum, designer's change after simulation. | `CIVS.rome.freeBuilding` in `game/rules.js` |
| Grecia Aqueduct | Costs **4P 4/4/4** (was 3/3/3/3), designer's change after simulation. | `CIVS.greece.costs.aqueduct` in `game/rules.js` |
| Grecia Colonist | Costs **2 Population + 3/3/3**, like the others (was 2/2/2/2), designer's change after simulation. | `CIVS.greece.costs.colony` in `game/rules.js` |
| Grecia milestones | Free Phalanx at Population **4, 8 and 12** (was 3, 6, 9, 12), designer's change after simulation. | `CIVS.greece.milestones` in `game/rules.js` |
| Free milestone units | Each Population level gives its free unit **once per city**, for every nation (Rulebook 3.3), including Gallia's and Carthago's "every time a city grows past…" Infantry. | `milestone` in `game/engine.js` |
| Masterpiece cost | **4 Population + 8 Wine + 8 Oil + 8 Grain**, resources pooled from any of your cities. The sources give no cost. | `MASTERPIECE_COST` in `game/rules.js` |
| Pax Mediterranea | Both conditions need at least **15 cities**. Read literally, "more than double every opponent's cities" ends the game on turn ~10 the moment one player founds a third city. | `checkVictory` in `game/engine.js` |
| Growth per turn | A city grows at most **once per turn**. The full WOG set is not consumed, so without this limit it would grow without end. | `produce` in `game/engine.js` |
| Maximum Population | **12**, the last row of the growth table and the last milestone. | `MAX_POP` in `game/rules.js` |
| Starting resources | Each capital starts with **1 Wine + 1 Oil**, so the first turn's production completes a set. | `setup` in `game/engine.js` |
| Snake draft | Replaced by the setup screen: pick seats and turn order, or shuffle. The last seat still gets +1 Grain. | `game/ui.js` |
| Movement | Units move 1 segment per turn, or 2 on a fully roaded route, at sea for Carthage and Egypt, for cavalry-only Gallic armies, or under Haste. An army given a distant destination keeps marching on later turns. | `isDouble` in `game/engine.js` |
| Roads | One Road purchase improves **one segment** of a land route touching the buying city. A route gives double movement once every segment has a road. Greece's bold routes start fully roaded. | `buy` in `game/engine.js` |
| Ports | A sea route of 5+ segments can only be entered from your own city with a Port. | `canEnterRoute` |
| Elite bonuses | "+1 attack (max 3 per army)" means +1 CP per elite unit when attacking, at most +3 per army. Defend bonuses work the same way. Gallic Infantry get +1 each when attacking, at most +3. | `cp` in `game/engine.js` |
| Walls and Masterpiece auras | +5 CP (Walls, 3 segments) and +3 CP (Masterpiece, 5 segments) are added once per army, not once per unit. | `cp` |
| Retreat | A defeated army retreats to the nearest of its own cities within 5 segments, otherwise to the nearest safe site within 5. If neither exists, it is destroyed. | `retreat` |
| Heroes | Earned heroes appear in the capital as +3 or +4 CP units, count as one unit, and survive Rout and Lucky Retreat. | `checkHeroes` |
| Militarize: return | Infantry count as "returned" when they enter the city, or when you choose **Stand down** with them in the city on a later turn. | `demobilize` |
| Gods: Great Census | The extra card is drawn on your next Risk turn. You resolve it or discard it; it can't be held in hand. | `willOfTheGods` |
| Gods: Oracle's Prophecy | Your next Sea Peril draw is the best of three cards. | `draw` |
| Gods: Pax Deorum | Blocks all attacks through the end of turn +2. The free repositioning is not implemented. | `resolveGods` |
| Prayer tokens | You're offered a redraw (one per turn) when you draw a harmful card. | `offerPrayer` |
| Britannia | Not included; it's marked as an expansion on the map. | – |

## Map data

`tools/extract_map.py` and `tools/build_graph.py` read the cities, routes and segment numbers
straight from `ROMA_Map.pdf`. Each nation's territory comes from the map colours (Hispania counts as
Carthage, since it is the same purple), and Sea Peril routes come from the sea-monster icons.

Route numbers come from the designer's close-ups of the board wherever they cover it: `tools/board_routes.txt`
lists them, and `tools/make_mapdata.py` applies them (plus two routes the extraction attached to the wrong
city) over the automatic reading of `ROMA_Map.pdf`. 132 of 167 routes are checked this way. The only
estimate left is the unnumbered stretch from the Hellespont to Byzantium (2 segments).

Sea Peril routes: Antiochia–Attalia, Cnossus–Alexandria, Cyrene–Syracusae, Salamis–Alexandria, Salamis–Rhodus,
Caralis–Massilia, Carthago Nova–Gades, Rhodus–Alexandria, Massilia–Palma, Byzantium–Sinope.

## Balance observations from computer-only test games

`node tools/batch.js 1000 5` plays 1000 computer-only games and prints statistics. Win rates with the
original rules plus the changes listed in the table above, the map checked against the board, and the
current computer players:

| Players | Grecia | Gallia | Aegyptus | Carthago | Roma |
|---|---|---|---|---|---|
| 3 | 37.7% | 12.9% | – | – | 49.4% |
| 4 + Carthago | 75.6% | 12.0% | – | 4.6% | 7.8% |
| 4 + Aegyptus | 11.2% | 16.0% | 30.6% | – | 42.2% |
| 5 | 36.5% | 11.3% | 35.7% | 4.5% | 12.0% |

- Grecia dominates: most home sites, the cheapest Colonist (2/2/2/2), pre-built roads and early Phalanxes.
- Gallia has the fewest home sites (10) and the costliest Colonist (3 Population); it averages about 11 cities.
- Roma loses its capital in about a third of games when Carthago plays (Caralis – Roma is 4 sea segments).
- `tools/batch.js` accepts switches to test changes without editing the rules (ROME_FREE, ROME_GROWTH,
  GREECE_COLONY, GREECE_MS, GAUL_PAST, CARTH_PAST, ROUTE_PATCH, AGGRO, GROW).
- These results come from a simple computer opponent, so treat them as hints, not verdicts.
