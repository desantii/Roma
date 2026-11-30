# Changes to make in the ROMA manuals

Changes since Official Rulebook v1.9, Nation Stats 050826, the civilization cards and Quick Strategy Guide v1.3.
They come from computer-simulated playtests (see `DESIGN_NOTES.md`).

## 1. Rule changes you decided

| # | Where | Old | New |
|---|---|---|---|
| 1 | Rulebook 5.3 Overwhelming Force, Quick Reference, Strategy Guide | 50+ units and more than double every opponent's units | 50+ units, more than double every opponent's units, **and control at least 10 cities** |
| 2 | Gallia card, Nation Stats | Free Infantry every time any city grows past Population **2** | Free Infantry every time any city grows past Population **3** |
| 3 | Roma card, Nation Stats | Free **Colosseum** in Capital | Free **Aqueduct** in Capital |
| 4 | Roma card (new ability), Rulebook 3.4 | Pop 5 → 6 needs 1 Aqueduct; growth at Pop 8+ consumes 3 extra resources | **Roman Engineering:** Roman cities need **no Aqueduct to grow past Population 5**, and growth at Population 8+ **does not consume the 3 extra resources**. Pop 10 → 11 still needs 2 Aqueducts + 1 Colosseum. |
| 5 | Grecia card, Nation Stats | Colony 2P 2W 2O 2G | Colony **2P 3W 3O 3G** |
| 6 | Grecia card, Nation Stats | Grow to 3, 6, 9 or 12: gain one free Phalanx | Grow to **4, 8 or 12**: gain one free Phalanx |
| 7 | Gallia and Carthago cards | "Gain one free Infantry every time any city grows past 3 / past 4" | Add: **each Population level gives its free Infantry once per city**, as in Rulebook 3.3. Losing and regaining Population gives no new Infantry. |

## 2. Rules the manual doesn't settle

The digital game made these choices. Write them into the rulebook, or decide differently.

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

## 3. Quick Strategy Guide v1.3 lines now out of date

- **Rome** is described as "the balanced empire". It is now the growth empire: its cities pass Population 5 without an Aqueduct.
- **"An Aqueduct before turn 10"** (opening tips) and **"Pop 5 → 6: 1 Aqueduct"** (infrastructure table): add "except Rome".
- **Overwhelming Force** section and the Quick Reference: add the 10-city requirement.
- **Gaul** "rewards ... road-building across the continent", but Gaul can't build roads. This contradiction was already in v1.3.
- **Britannia** text says "free Infantry on every growth". Britannia isn't in the digital game and wasn't changed, but compare it with Gallia's new rule.

## 4. Map changes you decided

- **Caralis – Roma sea route: 6 segments** (the board shows 4). This slows Carthaginian landings near Roma.

## 5. Map (no change to the printed board)

The digital map was read automatically from `ROMA_Map.pdf`. Seven route numbers on the Carthaginian
coast were misread and have been fixed in the game; the printed board is correct. Twenty more were corrected from your
close-ups. Four sea routes still use estimates (listed in `DESIGN_NOTES.md`).
