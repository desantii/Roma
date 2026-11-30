# ROMA

A Game of Mediterranean Conquest for 3–5 players. This repository holds the board-game
source files and a playable browser edition.

## Play the digital edition

Open `game/index.html` through any local web server, for example:

```bash
cd game && python3 -m http.server 8000
```

Then visit http://localhost:8000. Each seat can be a human (hot-seat on one screen) or the computer.
The game saves itself in the browser after every turn.

## What's here

| Path | Contents |
|---|---|
| `ROMA_Official_Rulebook_v1_9.docx`, `Will of the  gods v1.5.docx`, `Nation Stats 050826.xlsx`, card PDFs, `ROMA_Map.pdf` | Original design files |
| `game/` | Browser edition: `engine.js` (rules), `ai.js` (computer players), `ui.js` (interface), `rules.js` (nation stats and decks), `mapdata.js` (generated map graph) |
| `tools/` | Map extraction scripts and `sim.js`, which plays computer-only games to test rules and balance |
| `DESIGN_NOTES.md` | Rule interpretations, estimated map routes and balance notes |

## Regenerating the map data

```bash
python3 tools/extract_map.py ROMA_Map.pdf /tmp/raw.json
python3 tools/build_graph.py /tmp/raw.json tools/graph.json ROMA_Map.pdf
pdftoppm -r 72 -png ROMA_Map.pdf /tmp/map72
python3 tools/territories.py tools/graph.json /tmp/map72-1.png
python3 tools/make_mapdata.py tools/graph.json game/mapdata.js
```
