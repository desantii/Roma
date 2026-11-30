# ROMA digital edition: design notes

The browser game in `game/` follows the Official Rulebook v1.9 file, Nation Stats 050826,
the civilization cards, the Sea Peril, Combat and Conquest card PDFs, Will of the Gods v1.5 and `ROMA_Map.pdf`.
Where those sources are silent or ambiguous, the game makes the choices below. Each one is
easy to change; tell Claude which ones you want different.

## Choices the sources don't settle

| Topic | What the game does | Where to change it |
|---|---|---|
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

These **25 routes had no readable number**, so their length was estimated from distance on the map.
Please check them against your board:

- Narona – Dyrrhachium (land): 6
- Thessalonice – Aegean junction (sea): 5
- Thessalonice – Byzantium (land): 10
- Nicaea – Byzantium (land): 1
- Nicaea – Attalia (land): 8
- Antiochia – Attalia (sea): 8
- Cyrene – Paraetonium (land): 2
- Cyrene – Berenice (sea): 1
- Cyrene – Syracusae (sea): 4
- Carthago – Girba (land): 2
- Carthago – Girba (sea): 6
- Cirta – Portus Magnus (land): 3
- Paraetonium – Alexandria (land): 3
- Berenice – Leptis Magna (sea): 3
- Leptis Magna – Girba (sea): 2
- Genua – Massilia (land): 2
- Caralis – Massilia (sea): 4
- Carthago Nova – Valentia (sea): 2
- Carthago Nova – Gades (sea): 6
- Rhodus – Miletus (sea): 2
- Rhodus – Attalia (sea): 2
- Pergamun – Ephesus (sea): 1
- Narbo – Massilia (sea): 1
- Byzantium – Aegean junction (sea): 2
- Aegean junction – Aegean junction (sea): 1

Sea Peril routes found: Cyrene–Syracusae, Salamis–Alexandria, Salamis–Rhodus, Caralis–Massilia,
Carthago Nova–Gades, Rhodus–Alexandria, Massilia–Palma, Byzantium–Sinope.

## Balance observations from computer-only test games

`node tools/sim.js 10 5` plays all-computer games. In early runs:

- **Greece** won most games on points. It has the most home sites (22) and the cheapest Colonist (2/2/2/2).
- **Gallia**'s free Infantry on every growth past Population 2 snowballs. It often reaches Overwhelming Force around turn 25–35 in 3-player games.
- **Roma** has many home sites but a slow capital start. It does better once it builds roads and Aqueducts.

These results come from a simple computer opponent, so treat them as hints, not verdicts.
