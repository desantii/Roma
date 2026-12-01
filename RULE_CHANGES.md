# Changes for the ROMA manuals

Everything that differs from Official Rulebook v1.9, Nation Stats 050826, the civilization cards and the printed
board, as decided after the simulated playtests (see `DESIGN_NOTES.md`). Last updated 1 December 2026.

## 1. Civilization cards and Nation Stats

| # | Civilization | Old | New |
|---|---|---|---|
| 1 | **Roma** | Free **Colosseum** in Capital | Free **Aqueduct** in Capital |
| 2 | **Grecia** | Grow to 3, 6, 9 or 12: gain one free Phalanx | Grow to **4, 8 or 12**: gain one free Phalanx |
| 3 | **Grecia** | Colony 2P 2W 2O 2G | Colony **2P 3W 3O 3G** |
| 4 | **Grecia** | Aqueduct 3P 3W 3O 3G | Aqueduct **4P 4W 4O 4G** |
| 5 | **Gallia** | Colony 3P 3W 3O 3G | Colony **2P 3W 3O 3G** |
| 6 | **Gallia** (new ability) | – | **Swift Settlers:** a Colonist moving on its own (no other units with it) moves 2 segments per turn on routes with both ends inside Gallia |
| 7 | **Carthago** | Free Port in Capital | Free Port in Capital **and in every coastal city it founds** |
| 8 | **Carthago** | Aqueduct 4P 4W 4O 4G | Aqueduct **3P 3W 3O 3G** |
| 9 | **Carthago** | Gain one free Infantry every time any city grows past Population 4 | Gain one free Infantry when any city reaches Population **3** or more (once per city per level, see 2.1) |

Aegyptus is unchanged.

## 2. Rulebook

| # | Section | Old | New |
|---|---|---|---|
| 1 | 3.3 Population Milestones, and the Gallia and Carthago cards | "Each milestone may only be claimed once per city" (the Gallia and Carthago cards say "every time any city grows past…") | State that Gallia's and Carthago's free Infantry follow the same rule: **each Population level gives its free unit once per city**. Losing and regaining Population gives no new unit. |
| 2 | 5.3 Overwhelming Force, Victory summary, Quick Strategy Guide | 50+ units and more than double every opponent's units | Same, **and control at least 10 cities** |

## 3. Map (differs from the printed board)

| # | Route | Board | New |
|---|---|---|---|
| 1 | Syracusae – Sparta (sea) | – | **New route, 6** |
| 2 | Cirta – Carthago Nova (sea) | – | **New route, 8** |
| 3 | Utica – Cirta (sea) | – (land route of 5 stays) | **New route, 3** |
| 4 | Cirta – Portus Magnus (sea) | – (land route of 7 stays) | **New route, 5** |
| 5 | Carthago – Caralis (sea) | 3 | **5** |

With these sea routes Cirta becomes a coastal city. The other route numbers come from your printed board
(`tools/board_routes.txt`). The only number not on the board is the stretch from the Hellespont to Byzantium,
which the game counts as 2 segments; please print a number there.

## 4. Gaps in the rulebook the game had to fill

Write these into the rulebook, or decide differently and tell Claude.

| Topic | What the game does |
|---|---|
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

## 5. Quick Strategy Guide v1.3

- **Rome:** "Aqueduct before turn 10" no longer applies to Rome, which starts with one.
- **Greece:** its early expansion is slower now (dearer Colonist and Aqueduct, fewer free Phalanxes).
- **Gaul:** "rewards ... road-building across the continent", but Gaul can't build roads. Mention Swift Settlers instead.
- **Carthage:** mention the free Port in every coastal city and the new sea routes from Cirta toward Hispania.
- **Overwhelming Force:** add the 10-city requirement.
