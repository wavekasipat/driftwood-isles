// Driftwood Isles — tuning and palette. The world is a fixed tile grid; the camera shows a
// window onto it and follows the player, so no rule below depends on the screen size.

export const TILE = 32;
export const WORLD = { cols: 176, rows: 132 };

/** Camera zoom: 1 shows 40x25 tiles on a 1280x800 window; close-ups trade breadth for detail. */
export const ZOOM = { wide: 1.0, close: 1.45 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = { speed: 152, sprint: 238, radius: 11 };

/** One full day is 4 minutes of play; the phases are fractions of that cycle. */
export const CLOCK = {
  dayLength: 240,
  dawnStart: 0.2,
  dayStart: 0.29,
  duskStart: 0.72,
  nightStart: 0.8,
};

/** The lantern may only be lit at dusk or night — the quest's final gate. */
export const QUESTS = [
  { key: 'maren', title: 'A voice from the plaza', text: 'Talk to Maren by the well in Driftwood village' },
  { key: 'bottles', title: 'Bottles on the tide line', text: 'Gather 3 driftwood bottles from the shore', need: 3 },
  { key: 'finn', title: 'The keeper of the light', text: 'Carry the bottles to Old Finn at the lighthouse' },
  { key: 'lantern', title: 'Lantern watch', text: 'After dusk, light the lighthouse lantern' },
  { key: 'done', title: 'The Lantern of Driftwood', text: 'The isles sleep safe tonight' },
];

export const PALETTE = {
  waterDeep: '#3a6ea8',
  waterShallow: '#5b93c9',
  waterStreak: 'rgba(233,244,255,0.30)',
  sand: '#e7d191',
  sandDark: '#dcc584',
  grass: '#9ec26b',
  grassDark: '#8ab35c',
  forest: '#6f9d52',
  forestDark: '#638f49',
  desert: '#dfc08a',
  desertDark: '#d4b47e',
  snow: '#eef2f4',
  rock: '#9aa0a6',
  rockDark: '#8a9096',
  path: '#c9a97a',
  pathDark: '#bd9c6e',
  canopy: '#4e7a3a',
  canopyDark: '#42692f',
  trunk: '#7a5a38',
  roof: '#b0563e',
  roofDark: '#96452f',
  wall: '#d8b98a',
  door: '#7a4a2e',
  nightTint: 'rgba(24,32,64,0.44)',
  duskTint: 'rgba(255,138,84,0.26)',
  dawnTint: 'rgba(255,186,120,0.16)',
  panel: 'rgba(22,26,34,0.82)',
  panelEdge: 'rgba(255,255,255,0.14)',
  text: '#f2f4f7',
  gold: '#ffd98a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
