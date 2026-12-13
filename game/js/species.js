// LANTERN TIDE — species table, depth zones, weather and tackle shop data.
// Every name, colour and price here is original to this game.
'use strict';
window.LT = window.LT || {};

/* Depth zones of the cross-section sea. y is in canvas pixels (surface = 192). */
LT.ZONES = [
  { id: 'shallows', name: 'SHALLOWS', y0: 192, y1: 262, tint: 'rgba(64,200,220,0.10)' },
  { id: 'midwater', name: 'MIDWATER', y0: 262, y1: 344, tint: 'rgba(30,120,210,0.10)' },
  { id: 'deep',     name: 'DEEP',     y0: 344, y1: 420, tint: 'rgba(16,60,160,0.14)' },
  { id: 'abyss',    name: 'ABYSS',    y0: 420, y1: 480, tint: 'rgba(6,16,80,0.22)' },
];

/* Nine species. zone = home depth, active = phases when they bite best,
   rarity 0 common .. 4 legendary, fight = reel-minigame strength. */
LT.SPECIES = [
  { id: 'sprat',   name: 'Ember Sprat',    zone: 'shallows', rarity: 0, kg: [0.2, 0.9],   coins: 14,  fight: 0.55, len: 52,
    body: '#ffb347', belly: '#ffe3ae', fin: '#e2701d', pattern: 'stripe', active: ['dawn', 'day', 'dusk'] },
  { id: 'darter',  name: 'Glass Darter',   zone: 'shallows', rarity: 1, kg: [0.4, 1.6],   coins: 30,  fight: 0.85, len: 66,
    body: '#7fe7dc', belly: '#eafffb', fin: '#1d9e96', pattern: 'stripe', active: ['day', 'dusk'] },
  { id: 'perch',   name: 'Copper Perch',   zone: 'midwater', rarity: 0, kg: [0.8, 3.2],   coins: 42,  fight: 0.9,  len: 84,
    body: '#d98a4a', belly: '#ffd9a8', fin: '#8a4b16', pattern: 'bars',   active: ['dawn', 'day', 'dusk', 'night'] },
  { id: 'mullet',  name: 'Velvet Mullet',  zone: 'midwater', rarity: 1, kg: [1.2, 4.5],   coins: 68,  fight: 1.1,  len: 96,
    body: '#9a7fd4', belly: '#e6dcff', fin: '#5b3fa8', pattern: 'spots',  active: ['dusk', 'night'] },
  { id: 'pike',    name: 'Lantern Pike',   zone: 'midwater', rarity: 2, kg: [2.0, 7.0],   coins: 130, fight: 1.45, len: 128,
    body: '#3fae6a', belly: '#d8ffd2', fin: '#14532d', pattern: 'spots',  active: ['dawn', 'dusk'] },
  { id: 'ray',     name: 'Dusk Ray',       zone: 'deep',     rarity: 2, kg: [3.0, 11.0],  coins: 190, fight: 1.5,  len: 132,
    body: '#5468c9', belly: '#cdd8ff', fin: '#26357c', pattern: 'spots',  active: ['dusk', 'night'], flat: true },
  { id: 'grouper', name: 'Barnacle Grouper', zone: 'deep',   rarity: 3, kg: [5.0, 18.0],  coins: 320, fight: 1.85, len: 142,
    body: '#b0524f', belly: '#ffd2b8', fin: '#6e2320', pattern: 'blotch', active: ['day', 'night'] },
  { id: 'eel',     name: 'Starless Eel',   zone: 'abyss',    rarity: 3, kg: [4.0, 14.0],  coins: 430, fight: 2.05, len: 168,
    body: '#54679e', belly: '#b9c9f2', fin: '#232f52', pattern: 'glow',   active: ['night'], eel: true },
  { id: 'koi',     name: 'Moon Lantern Koi', zone: 'abyss',  rarity: 4, kg: [6.0, 22.0],  coins: 1000, fight: 2.3, len: 190,
    body: '#ffd23e', belly: '#fff3c4', fin: '#e2701d', pattern: 'glow',   active: ['dusk', 'night'], legend: true },
];

LT.RARITY_NAMES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
LT.RARITY_COLORS = ['#cfe8ff', '#7fe7a0', '#57b6ff', '#c77dff', '#ffd23e'];

/* Four phases of one fishing day; each has its own sky palette in art.js. */
LT.PHASES = [
  { id: 'dusk',  name: 'DUSK' },
  { id: 'night', name: 'NIGHT' },
  { id: 'dawn',  name: 'DAWN' },
  { id: 'day',   name: 'DAY' },
];

/* Weather rolled once per day. Every kind changes how the day plays, not
   just the palette: wind bends casts and drifts the lure, rain lifts fish
   toward the surface and quickens bites, mist hides the species labels but
   pays a value premium, and calm glass widens the perfect-hook window. */
LT.WEATHER = [
  { id: 'calm',   name: 'Calm glass',   bite: 1.0,  surge: 1.0,  rain: 0, wind: 0,
    perfect: 1.6, valueMul: 1.0, rise: 0,   hideLabels: false,
    effect: 'wide perfect-hook window', short: 'wide perfect window' },
  { id: 'breeze', name: 'Sea breeze',   bite: 1.15, surge: 1.1,  rain: 0, wind: 30,
    perfect: 1.0, valueMul: 1.0, rise: 0,   hideLabels: false,
    effect: 'wind bends casts, lure drifts', short: 'lure drifts right' },
  { id: 'rain',   name: 'Warm rain',    bite: 1.35, surge: 1.2,  rain: 1, wind: 0,
    perfect: 1.0, valueMul: 1.0, rise: -18, hideLabels: false,
    effect: 'fish rise, bites come fast', short: 'fish rise, fast bites' },
  { id: 'mist',   name: 'Lantern mist', bite: 1.25, surge: 0.9,  rain: 0, wind: 0,
    perfect: 0.85, valueMul: 1.1, rise: 0,  hideLabels: true,
    effect: 'labels hidden, +10% fish value', short: 'no labels, +10% value' },
];

/* Tackle shop: four upgrade tracks, five levels each (index = current level). */
LT.UPGRADES = [
  { id: 'rod',  name: 'ROD',  icon: '🎣', blurb: 'Longer casts, deeper reach',
    levels: ['Bamboo', 'Cane', 'Carbon', 'Tournament', 'Moonwood'], prices: [0, 120, 300, 650, 1200] },
  { id: 'reel', name: 'REEL', icon: '⚙', blurb: 'Reel in faster, calmer tension',
    levels: ['Wooden spool', 'Brass', 'Ball-bearing', 'Pro drag', 'Tidewinch'], prices: [0, 110, 280, 600, 1100] },
  { id: 'lure', name: 'LURE', icon: '✦', blurb: 'Fish notice you sooner, rarer bites',
    levels: ['Bread ball', 'Glow grub', 'Firefly jig', 'Phantom minnow', 'Moon pearl'], prices: [0, 100, 260, 560, 1000] },
  { id: 'line', name: 'LINE', icon: '〰', blurb: 'Tension limit before the snap',
    levels: ['Twine', 'Nylon', 'Braided', 'Steel-core', 'Silk of tides'], prices: [0, 90, 240, 520, 950] },
];

/* Daily quest templates; one is rolled per day with a target value. */
LT.QUESTS = [
  { id: 'value',  text: 'Earn {n} coins of fish today',        target: 420 },
  { id: 'count',  text: 'Land {n} fish today',                 target: 5 },
  { id: 'deep',   text: 'Land {n} DEEP or ABYSS fish',         target: 2 },
  { id: 'heavy',  text: 'Land one fish over {n} kg',           target: 6 },
  { id: 'rare',   text: 'Land {n} RARE-or-better fish',        target: 2 },
];

LT.speciesById = function (id) {
  for (const s of LT.SPECIES) if (s.id === id) return s;
  return LT.SPECIES[0];
};
LT.zoneById = function (id) {
  for (const z of LT.ZONES) if (z.id === id) return z;
  return LT.ZONES[0];
};
