// ROMA rules data: civilizations (from "Nation Stats 050826.xlsx" and the civilization cards),
// card decks (from the card PDFs) and the Will of the Gods deck (v1.5).
(function () {
  const C = (P, W, O, G) => ({ P, W, O, G });

  const CIVS = {
    rome: {
      name: 'Roma', adj: 'Roman', color: '#b3242f', light: '#e9a7ad',
      elite: { key: 'legion', name: 'Legion', cp: 2, bonus: 'attack', max: 3 },
      inf: { cp: 1 },
      milestones: { at: [4, 6, 8, 10, 12], unit: 'elite' },
      freeBuilding: 'aqueduct', // designer's change after simulation (was a free Colosseum)
      costs: {
        colony: C(2, 3, 3, 3), road: C(0, 1, 1, 1), aqueduct: C(2, 2, 2, 2), colosseum: C(3, 3, 3, 3),
        port: C(2, 3, 1, 1), walls: C(4, 4, 3, 3), inf: C(1, 2, 1, 2), elite: C(2, 3, 1, 2),
      },
      heroes: [
        { name: 'Caesar', cp: 3, req: 'Kill 10 enemy units', test: (p, s) => p.stats.kills >= 10 },
        { name: 'Trajan', cp: 4, req: 'Build 5 Aqueducts', test: (p, s) => p.stats.aqueducts >= 5 },
      ],
      masterpiece: 'The Pantheon',
    },
    greece: {
      name: 'Grecia', adj: 'Greek', color: '#2f9aa6', light: '#a6dce2',
      elite: { key: 'phalanx', name: 'Phalanx', cp: 2, bonus: 'defend', max: 3 },
      inf: { cp: 1 },
      milestones: { at: [4, 8, 12], unit: 'elite' }, // designer's change after simulation (was 3, 6, 9, 12)
      greekRoads: true,
      costs: {
        colony: C(2, 3, 3, 3) /* designer's change after simulation (was 2/2/2/2) */, road: C(0, 2, 2, 2), aqueduct: C(4, 4, 4, 4) /* designer's change (was 3/3/3/3) */, colosseum: C(4, 4, 4, 4),
        port: C(2, 3, 1, 1), walls: C(4, 4, 3, 3), inf: C(1, 2, 1, 2), elite: C(2, 3, 1, 2),
      },
      heroes: [
        { name: 'Alexander', cp: 3, req: 'Kill 10 enemy units', test: (p) => p.stats.kills >= 10 },
        { name: 'Leonidas', cp: 4, req: 'Grow 3 cities to Pop 6', test: (p, s) => ownedCities(s, p.id).filter(c => c.pop >= 6).length >= 3 },
      ],
      masterpiece: 'The Parthenon',
    },
    gaul: {
      name: 'Gallia', adj: 'Gallic', color: '#2f7a45', light: '#a9d3b4',
      elite: { key: 'cavalry', name: 'Cavalry', cp: 2, bonus: 'doublemove', max: 0 },
      inf: { cp: 1, attackBonus: 1, max: 3 },
      milestones: { growPast: 2, unit: 'inf' },
      noRoads: true, noWalls: true,
      fastColonists: 'home', // designer's change: Colonists moving alone get double movement inside Gallia
      costs: {
        colony: C(2, 3, 3, 3) /* designer's change after simulation (was 3P) */, road: null, aqueduct: C(3, 3, 3, 3), colosseum: C(4, 4, 4, 4),
        port: C(2, 3, 1, 1), walls: null, inf: C(1, 1, 1, 2), elite: C(2, 2, 2, 3),
      },
      heroes: [
        { name: 'Vercingetorix', cp: 3, req: 'Kill 10 enemy units', test: (p) => p.stats.kills >= 10 },
        { name: 'Brennus', cp: 4, req: 'Found 5 cities', test: (p) => p.stats.founded >= 5 },
      ],
      masterpiece: 'The Grand Oppidum',
    },
    carthage: {
      name: 'Carthago', adj: 'Carthaginian', color: '#6b3aa0', light: '#c9b3e3',
      elite: { key: 'elephant', name: 'Elephant', cp: 3, bonus: 'attack', max: 3 },
      inf: { cp: 1 },
      milestones: { growPast: 2, unit: 'inf' }, // designer's change: free Infantry from Population 3 (was past 4)
      freeBuilding: 'port', waterDouble: true,
      freePort: 'all', // designer's change: every coastal city Carthago founds starts with a Port
      costs: {
        colony: C(2, 3, 3, 3), road: C(0, 2, 2, 2), aqueduct: C(3, 3, 3, 3) /* designer's change (was 4/4/4/4) */, colosseum: C(5, 5, 5, 5),
        port: C(2, 3, 1, 1), walls: C(4, 4, 3, 3), inf: C(1, 2, 1, 2), elite: C(3, 3, 2, 4),
      },
      heroes: [
        { name: 'Hannibal', cp: 3, req: 'Build 6 Elephants', test: (p) => p.stats.elitesBuilt >= 6 },
        { name: 'Hamilcar', cp: 4, req: 'Build 5 Ports', test: (p) => p.stats.ports >= 5 },
      ],
      masterpiece: 'The Great Harbor',
    },
    egypt: {
      name: 'Aegyptus', adj: 'Egyptian', color: '#d98a1c', light: '#f3cf98',
      elite: { key: 'chariot', name: 'Chariot', cp: 2, bonus: 'defend', max: 3 },
      inf: { cp: 1 },
      milestones: { at: [3, 6, 9, 12], unit: 'elite' },
      freeBuilding: 'aqueduct', waterDouble: true,
      costs: {
        colony: C(2, 3, 3, 3), road: C(0, 2, 2, 2), aqueduct: C(3, 3, 3, 3), colosseum: C(4, 5, 5, 5),
        port: C(2, 3, 1, 1), walls: C(4, 4, 3, 3), inf: C(1, 2, 1, 2), elite: C(2, 3, 2, 4),
      },
      heroes: [
        { name: 'Ramses', cp: 3, req: 'Build 5 Chariots', test: (p) => p.stats.elitesBuilt >= 5 },
        { name: 'Cleopatra', cp: 4, req: 'Control 2 cities in foreign territory', test: (p, s) => ownedCities(s, p.id).filter(c => globalThis.ROMA_MAP.nodes[c.id].terr !== p.civ).length >= 2 },
      ],
      masterpiece: 'The Pyramids',
    },
  };

  // Not given in the source files: a design assumption, listed in DESIGN_NOTES.md.
  const MASTERPIECE_COST = { P: 4, W: 8, O: 8, G: 8 };

  function ownedCities(s, pid) { return Object.values(s.cities).filter(c => c.owner === pid); }

  // Deck compositions counted from sea_peril_combat_conquest_cards.pdf (15 cards each).
  const DECKS = {
    peril: [['safe', 6], ['storm', 4], ['winds', 3], ['monster', 2]],
    combat: [['rout', 7], ['lucky', 5], ['obliteration', 3]],
    conquest: [['conquest', 9], ['anarchy', 4], ['assimilation', 2]],
  };
  const CARD_TEXT = {
    safe: ['Safe Passage', 'No effect. Your fleet continues unharmed through the dangerous waters.'],
    storm: ['Massive Storm', 'Half the units in the group are lost (round up).'],
    winds: ['Favorable Winds', 'The group gains double movement for the rest of this route.'],
    monster: ['Sea Monster', 'All units in the group are destroyed.'],
    rout: ['Rout', 'Half the army is lost (round up). Survivors retreat up to 5 segments. Special units are not lost.'],
    lucky: ['Lucky Retreat', 'No units are lost. The army retreats up to 5 segments.'],
    obliteration: ['Obliteration', 'The entire army is destroyed, including all special units.'],
    conquest: ['Conquest!', 'Half the city\'s Population is lost (round up). Production resumes next turn. All silos are emptied.'],
    anarchy: ['Anarchy!', 'Half the city\'s Population is lost (round up). Production suspended for 5 turns. All silos are emptied.'],
    assimilation: ['Assimilation!', 'The city joins you at its current Population. Half the silo contents are lost (round up).'],
  };

  // Will of the Gods v1.5. "good" marks cards a player would not want to redraw.
  const GODS = [
    ['olympus', 'Gift from Olympus', '+1 basic resource (any W/O/G to any silo).', true],
    ['juno', "Juno's Bounty", '+2 basic resources (any W/O/G to any silo).', true],
    ['smile', 'The Gods Smile Upon You', 'Gain 1 Prayer token.', true],
    ['colonist', 'A Colonist Appears', 'A colonist appears in your capital, eager to settle new lands.', true],
    ['vines', 'Bountiful Harvest: The Vines Overflow', 'Double Wine for 5 turns in any city.', true],
    ['olives', 'Bountiful Harvest: The Olive Groves Thrive', 'Double Oil for 5 turns in any city.', true],
    ['fields', 'Bountiful Harvest: The Fields Are Rich', 'Double Grain for 5 turns in any city.', true],
    ['hephaestus', "Hephaestion's Blessing", 'Add a road to your network (Gaul gets 3 resources of choice instead).', true],
    ['agrippa', 'A Visit from Agrippa', 'Add an Aqueduct to a city of your choosing.', true],
    ['mars', 'The Blessing of Mars', 'Add an extra army unit to your capital.', true],
    ['bacchus', 'The Blessing of Bacchus', 'Add one Population to any city.', true],
    ['village', 'A Forgotten Village Is Discovered', 'Found a new city, max 10 segments from an existing city in your initial territory.', true],
    ['haste', 'Haste: Mercury Blesses Your Armies', 'Your units gain double movement for the next 3 turns.', true],
    ['plague', 'Plague Strikes Your Capital', 'Lose one Population.', false],
    ['famineW', 'Famine: The Vines Dry Up', 'No Wine production for 5 turns in one of your cities.', false],
    ['famineG', 'Famine: Scorched by Helios', 'No Grain production for 5 turns in one of your cities.', false],
    ['famineO', 'Famine: The Oil Is Sour', 'No Oil production for 5 turns in one of your cities.', false],
    ['volcano', 'Volcano: The Earth Shatters', 'One of your cities is destroyed.', false],
    ['rebellion', 'Rebellion: The Plebs Have Had Enough', 'Lose 3 Population in one of your cities.', false],
    ['uprising', 'Local Uprising: Unrest Boils Over', 'Lose an army unit.', false],
    ['pretender', 'Pretender to the Purple', 'The provinces revolt. Lose 2 army units.', false],
    ['earthquake', 'Earthquake: The Ground Buckles Under Hades', 'A building is destroyed in a city (your choice).', false],
    ['rains', 'Heavy Rains', "Your armies are stuck in the mud and can't move for 2 turns.", false],
    ['rogue', 'Rogue Legions: Deserters Terrorize the Land', 'Place 3 infantry 10 segments from one of your cities, controlled by the player to your left.', false],
    ['poseidon', 'Wrath of Poseidon', 'Half the units currently on the water are destroyed.', false],
    ['apollo', 'Plague of Apollo', 'Every city with Population 5 or higher loses 2 Population.', false],
    ['ares', 'Fury of Ares', 'The player with the most army units must disband 3 units of their choice.', null],
    ['demeter', 'Famine of Demeter', 'All players lose half their stored Grain across all cities (round up).', false],
    ['athena', 'Blessing of Athena', 'Each player gains 1 Prayer token.', true],
    ['festival', 'Harvest Festival', 'Every city produces 1 extra resource this turn.', true],
    ['hermes', 'Gift of Hermes', 'Your units gain double movement this turn.', true],
    ['bounty', 'Bounty of Bacchus', 'Each player gains 1 Wine for every city they control.', true],
    ['trial', 'Trial of Mars', 'The two players with the largest armies each lose 2 units of their choice.', null],
    ['oracle', "Oracle's Prophecy", 'Look at the top 3 Sea Peril cards and arrange them. Your next Sea Peril draw is the best of 3.', true],
    ['jealousy', 'Divine Jealousy', 'The player with the most total Population loses 1 from their largest city; the player with the least gains 1 in their smallest city.', null],
    ['gambit', "Hermes' Gambit", 'Choose one resource type for everyone to double; all players lose half of the other two types.', true],
    ['judgment', 'Judgment of the Gods', 'The player with the fewest army units gains 1 Prayer token; the player with the most loses 1.', null],
    ['pax', 'Pax Deorum: The Gods Demand Peace', 'No player may initiate combat for the next 2 turns.', null],
    ['triumph', 'Triumph', 'Each player who has won at least one battle gains 1 free army unit in their capital.', null],
    ['conscription', 'Divine Conscription', 'Each player gains 1 free Infantry unit in their capital.', true],
    ['golden', 'Golden Age', 'Each player gains 1 Population in any city of their choice.', true],
    ['census', 'The Great Census', 'On their next Risk turn, each player draws 1 extra Will of the Gods card.', null],
    ['nostrum', 'Mare Nostrum', 'Each player gains 1 resource for every Port they control.', true],
  ].map(([id, title, text, good]) => ({ id, title, text, good }));

  const RULES = { CIVS, DECKS, CARD_TEXT, GODS, MASTERPIECE_COST, MAX_POP: 12, OF_MIN_CITIES: 10 /* designer's change: Overwhelming Force also needs 10 cities */, TURN_LIMIT: 50, ARMY_TOKENS: 20 };
  globalThis.ROMA_RULES = RULES;
  if (typeof module !== 'undefined') module.exports = RULES;
})();
