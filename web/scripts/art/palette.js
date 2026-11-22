// Shared pastel palette. Every painter builds on these so locations, characters,
// food and UI read as one art direction. Add local tints derived from these
// rather than inventing unrelated colours.
export const PAL = {
  outline: '#6b5770',        // soft plum outline used on every sprite (never pure black)
  outlineSoft: 'rgba(107,87,112,0.55)',
  shadow: 'rgba(86,64,104,0.18)', // ground contact shadow (ellipse under props/characters)
  highlight: 'rgba(255,255,255,0.55)',

  // ground
  grass: '#bfe3a5', grassDark: '#a8d48f', grassLight: '#d6efc0',
  path: '#f3e2c2', pathEdge: '#e3c99f',
  plaza: '#efe5da', plazaLine: '#ddcfc2',
  water: '#a6d9ee', waterDeep: '#8ccbe6', waterLight: '#dcf3fb',
  sand: '#f8e8b8', sandDark: '#ecd69b',
  soil: '#c9a07f', soilDark: '#b48a6a',
  hedge: '#94c983', hedgeDark: '#7fb671',

  // interiors
  wood: '#ebcda6', woodDark: '#d8b286', woodLine: '#caa175',
  tile: '#f5f0ea', tileLine: '#e4dbd1',
  carpet: '#f6c9d2', carpetEdge: '#eeb0bd',
  wallHome: '#fff1dc', wallBakery: '#fde0e6', wallSchool: '#dcf3e7', wallClinic: '#ddeefa',
  wallTrim: '#e9d2bd', doormat: '#d9a77e',

  // architecture
  roofPink: '#f2a6b6', roofBlue: '#9fcbea', roofMint: '#a6dcc4', roofYellow: '#f7d48e', roofLilac: '#cdb6ec',
  wallCream: '#fff6e8', wallPeach: '#fde3cf', brick: '#eebfa5', door: '#c99a72', window: '#cfeffa',

  // nature
  leaf: '#9fd58a', leafDark: '#86c372', trunk: '#c79a74', blossom: '#f9c6d7',
  sky: '#d3ecfa', hill: '#b7dca2', hillFar: '#cbe6bd', cloud: '#ffffff',

  // character + food basics
  skin: ['#ffe3cf', '#f7cfae', '#e9b48c', '#cf9468', '#a86f4c', '#7d4f36'],
  cheek: 'rgba(255,128,150,0.35)',
  eye: '#4b3a4f',

  // learning colours (must stay clearly distinguishable for colour activities)
  red: '#ef6f6c', orange: '#f7a35c', yellow: '#f7d859', green: '#7cc96f',
  blue: '#6fa8e8', purple: '#b48be0', pink: '#f59ac0', brown: '#b88560',
  white: '#ffffff', cream: '#fffaf0',
};

// Colour ids used by the learning activities, in canonical order.
export const LEARN_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown'];

// Utility used by several painters: rounded rectangle path.
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Deterministic pseudo-random generator for decorative detail (stable between bakes).
export function seeded(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
