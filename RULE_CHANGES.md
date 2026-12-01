# Notes for the ROMA manuals

The digital game now plays the **original rules** (Official Rulebook v1.9, Nation Stats 050826, civilization
cards). Balance changes tested in simulation were rolled back on 1 December 2026 to start fresh; their results
are summarized in `DESIGN_NOTES.md` and the git history.

## 1. Rule changes you decided

| # | Where | Old | New |
|---|---|---|---|
| 1 | Grecia card, Nation Stats | Grow to 3, 6, 9 or 12: gain one free Phalanx | Grow to **4, 8 or 12**: gain one free Phalanx |
| 2 | Grecia card, Nation Stats | Colony 2P 2W 2O 2G | Colony **2P 3W 3O 3G** |
| 3 | Roma card, Nation Stats | Free **Colosseum** in Capital | Free **Aqueduct** in Capital |
| 4 | Gallia card, Nation Stats | Colony 3P 3W 3O 3G | Colony **2P 3W 3O 3G** |
| 5 | Gallia card (new ability) | – | **Swift Settlers:** a Colonist moving on its own (no other units) moves 2 segments per turn on routes with both ends inside Gallia |
| 6 | Rulebook 5.3 Overwhelming Force, Quick Reference, Strategy Guide | 50+ units and more than double every opponent's units | Same, **and control at least 10 cities** |
| 7 | Carthago card, Nation Stats | Free Port in Capital | Free Port in Capital **and in every coastal city it founds** |
| 8 | Carthago card, Nation Stats | Aqueduct 4P 4W 4O 4G | Aqueduct **3P 3W 3O 3G** |
| 9 | Carthago card | Free Infantry every time any city grows past Population 4 | Free Infantry when any city reaches Population **3** or more (once per city per level) |

## 2. Rules the manual doesn't settle

The digital game made these choices. Write them into the rulebook, or decide differently.

| Topic | What the game does |
|---|---|
| Free milestone units | Once per city per Population level for every nation (Rulebook 3.3). Gallia's and Carthago's cards say "every time any city grows past…", so add that the same once-per-city rule applies. |
| Masterpiece cost | Not given anywhere. Game uses **4P 8W 8O 8G**, pooled from any of your cities. |
| Pax Mediterranea | Both conditions need **at least 15 cities**. Without that, "more than double every opponent's cities" ends the game around turn 10 (3 cities against everyone's 1). |
| Growth per turn | A city grows at most **once per turn** (the WOG set isn't consumed, so otherwise it never stops). |
| Maximum Population | **12**, the last row of the growth table. |
| Starting resources | "2 basic resources of your choice." The game gives **1 Wine + 1 Oil**. |
| Roads | One Road purchase covers **one segment** of a land route touching the buying city. Double movement needs every segment of the route. |
| Elite bonuses | "+1 attack (max 3 per army)" read as **+1 per elite unit, at most +3 per army**. The same applies to defend bonuses and Gallic Infantry. |
| Walls and Masterpiece auras | **+5 / +3 once per army**, not once per unit. |
| Retreat | To your nearest own city within 5 segments, else the nearest safe site. With neither, the army is destroyed. |
| Heroes | Appear in the capital and count as one unit for scoring and losses. They survive Rout and Lucky Retreat. |
| Militarize: return | Infantry count as returned when they enter the city, or stand down there on a later turn. |
| Port rule | A sea route of 5+ segments must start from **your own** city with a Port. |
| Great Census | The extra card can't be held. It is resolved or discarded on your next Risk turn. |
| Pax Deorum | The "reposition up to 3 units" part isn't in the game. |
| Draft | Snake draft replaced by a setup screen. The last seat still gets +1 basic resource. |

## 3. Quick Strategy Guide v1.3

- **Gaul** "rewards ... road-building across the continent", but Gaul can't build roads.

## 4. Map

**Route changes (differ from the printed board):**
- Added: Syracusae – Sparta by sea, **6 segments**.
- Added sea routes from Cirta (Cirta becomes a coastal city): Cirta – Carthago Nova **8**, Utica – Cirta **3**,
  Cirta – Portus Magnus **5**. The land routes Utica – Cirta (5) and Cirta – Portus Magnus (7) stay as printed.
- Carthago – Caralis by sea: **5** (board: 3).


The digital map uses the route numbers on your printed board (`tools/board_routes.txt`); 132 of 167 routes
were checked against your close-ups. The only estimate is the unnumbered stretch from the Hellespont to
Byzantium (2 segments).
