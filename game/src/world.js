// The isles themselves: a seeded tile world with biomes, a village, a lighthouse, a stone circle,
// villagers, pickups and wandering critters; plus the rules that move the player through it —
// collision, the day clock, discovery, the bottle quest chain and dialogs. No drawing and no
// browser lives here. step() advances one fixed step and returns bit flags; nothing allocates
// after createWorld returns.
import { CLOCK, PLAYER, QUESTS, STEP, TILE, WORLD } from './config.js';
import { ACTION_CONFIRM, ACTION_INTERACT } from './input.js';
import { createRandom, fbm, makeNoise2D } from './random.js';

export const T_WATER = 0;
export const T_SHALLOW = 1;
export const T_SAND = 2;
export const T_GRASS = 3;
export const T_FOREST = 4;
export const T_DESERT = 5;
export const T_SNOW = 6;
export const T_ROCK = 7;
export const T_PATH = 8;

export const EVENT_INTERACT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_QUEST = 4;
export const EVENT_WIN = 8;

const VILLAGE = { col: 60, row: 66 };
const CIRCLE = { col: 90, row: 39 };
const LIGHT_SEED = { col: 114, row: 46 };
const DISCOVER_RADIUS = 8;

function inVillageClearing(col, row) {
  return Math.abs(col - VILLAGE.col) <= 8 && Math.abs(row - VILLAGE.row) <= 7;
}

function nearCircle(col, row) {
  return Math.abs(col - CIRCLE.col) <= 4 && Math.abs(row - CIRCLE.row) <= 4;
}

/** Builds the static isles for a seed: tiles, props, landmarks. Built once, reused by reset(). */
function buildIsles(seed) {
  const rng = createRandom(seed);
  const elevation = makeNoise2D(seed ^ 0x5f2a);
  const moisture = makeNoise2D(seed ^ 0x1b93);
  const tiles = new Uint8Array(WORLD.cols * WORLD.rows);
  const solid = new Uint8Array(WORLD.cols * WORLD.rows);

  // Base biome map: rolling elevation against a radial sea mask, moisture picks the dry biomes.
  for (let row = 0; row < WORLD.rows; row += 1) {
    for (let col = 0; col < WORLD.cols; col += 1) {
      const nx = col * 0.05;
      const ny = row * 0.05;
      const dx = (col - WORLD.cols / 2) / (WORLD.cols / 2);
      const dy = (row - WORLD.rows / 2) / (WORLD.rows / 2);
      const mask = Math.sqrt(dx * dx + dy * dy);
      const e = fbm(elevation, nx, ny) * 1.18 - mask * mask * 0.85;
      const m = fbm(moisture, nx * 1.4 + 7.7, ny * 1.4 + 3.1);
      let tile = T_GRASS;
      if (e < 0.3) tile = T_WATER;
      else if (e < 0.38) tile = T_SHALLOW;
      else if (e < 0.42) tile = T_SAND;
      else if (e > 0.82) tile = m > 0.42 && row < WORLD.rows * 0.4 ? T_SNOW : T_ROCK;
      else if (m < 0.3) tile = T_DESERT;
      else if (m > 0.58) tile = T_FOREST;
      tiles[row * WORLD.cols + col] = tile;
    }
  }

  const setTile = (col, row, tile) => {
    if (col >= 0 && col < WORLD.cols && row >= 0 && row < WORLD.rows) tiles[row * WORLD.cols + col] = tile;
  };
  const getTile = (col, row) => (col >= 0 && col < WORLD.cols && row >= 0 && row < WORLD.rows ? tiles[row * WORLD.cols + col] : T_WATER);

  // Villagers need land: force the village meadow and the stone-circle clearing.
  for (let row = VILLAGE.row - 8; row <= VILLAGE.row + 8; row += 1) {
    for (let col = VILLAGE.col - 9; col <= VILLAGE.col + 9; col += 1) {
      if (!inVillageClearing(col, row)) continue;
      setTile(col, row, T_GRASS);
    }
  }
  for (let row = CIRCLE.row - 4; row <= CIRCLE.row + 4; row += 1) {
    for (let col = CIRCLE.col - 4; col <= CIRCLE.col + 4; col += 1) {
      if (!nearCircle(col, row)) continue;
      setTile(col, row, T_FOREST);
    }
  }

  // Find the lighthouse site: the first solid land near the seed point that touches the sea.
  let light = null;
  (function scan() {
    for (let ring = 0; ring < 30 && !light; ring += 1) {
      for (let dRow = -ring; dRow <= ring && !light; dRow += 1) {
        for (let dCol = -ring; dCol <= ring && !light; dCol += 1) {
          const col = LIGHT_SEED.col + dCol;
          const row = LIGHT_SEED.row + dRow;
          const tile = getTile(col, row);
          if (tile < T_SAND) continue;
          const sea = getTile(col + 1, row) < T_SHALLOW || getTile(col - 1, row) < T_SHALLOW
            || getTile(col, row + 1) < T_SHALLOW || getTile(col, row - 1) < T_SHALLOW;
          if (sea) light = { col, row };
        }
      }
    }
  })();
  if (!light) light = { col: LIGHT_SEED.col, row: LIGHT_SEED.row };
  for (let row = light.row - 2; row <= light.row + 2; row += 1) {
    for (let col = light.col - 2; col <= light.col + 2; col += 1) setTile(col, row, T_GRASS);
  }

  // Carve walking paths between the landmarks: a village-cross, west to the circle, east to the light.
  const carve = (from, to) => {
    const steps = Math.max(Math.abs(to.col - from.col), Math.abs(to.row - from.row)) * 2;
    for (let i = 0; i <= steps; i += 1) {
      const col = Math.round(from.col + ((to.col - from.col) * i) / steps);
      const row = Math.round(from.row + ((to.row - from.row) * i) / steps);
      for (const [c, r] of [[col, row], [col + 1, row]]) {
        if (getTile(c, r) > T_SHALLOW) setTile(c, r, T_PATH);
      }
    }
  };
  const cross = (col, row) => {
    for (let d = -4; d <= 4; d += 1) {
      if (getTile(col + d, row) > T_SHALLOW) setTile(col + d, row, T_PATH);
      if (getTile(col, row + d) > T_SHALLOW) setTile(col, row + d, T_PATH);
    }
  };
  cross(VILLAGE.col, VILLAGE.row);
  carve({ col: VILLAGE.col - 4, row: VILLAGE.row }, CIRCLE);
  carve({ col: VILLAGE.col + 4, row: VILLAGE.row }, { col: light.col, row: light.row });

  // Props, placed after the carve so paths and plazas stay open.
  const trees = [];
  const bushes = [];
  const rocks = [];
  for (let row = 0; row < WORLD.rows; row += 1) {
    for (let col = 0; col < WORLD.cols; col += 1) {
      const tile = getTile(col, row);
      if (tile === T_PATH || inVillageClearing(col, row) || nearCircle(col, row)) continue;
      if (Math.abs(col - light.col) <= 2 && Math.abs(row - light.row) <= 2) continue;
      const roll = rng();
      const px = col * TILE + TILE / 2 + (rng() - 0.5) * 10;
      const py = row * TILE + TILE / 2 + (rng() - 0.5) * 10;
      if (tile === T_FOREST && roll < 0.5) trees.push({ x: px, y: py, kind: 'broad', sway: rng() * 6.28 });
      else if (tile === T_SNOW && roll < 0.4) trees.push({ x: px, y: py, kind: 'pine', sway: rng() * 6.28 });
      else if (tile === T_DESERT && roll < 0.05) rocks.push({ x: px, y: py, cactus: true });
      else if (tile === T_ROCK && roll < 0.1) rocks.push({ x: px, y: py, cactus: false });
      else if (tile === T_GRASS && roll < 0.045) trees.push({ x: px, y: py, kind: 'broad', sway: rng() * 6.28 });
    }
  }

  // Village buildings around the well; each claims a solid footprint of tiles.
  const houses = [];
  const houseSpecs = [
    { col: VILLAGE.col - 5, row: VILLAGE.row - 4, w: 3, h: 2 },
    { col: VILLAGE.col + 2, row: VILLAGE.row - 5, w: 3, h: 2 },
    { col: VILLAGE.col - 6, row: VILLAGE.row + 2, w: 3, h: 2 },
    { col: VILLAGE.col + 3, row: VILLAGE.row + 2, w: 4, h: 2 },
  ];
  for (const spec of houseSpecs) {
    houses.push({ ...spec });
    for (let row = spec.row; row < spec.row + spec.h; row += 1) {
      for (let col = spec.col; col < spec.col + spec.w; col += 1) solid[row * WORLD.cols + col] = 1;
    }
  }
  const well = { col: VILLAGE.col, row: VILLAGE.row };
  solid[well.row * WORLD.cols + well.col] = 1;

  // The stone circle: eight monoliths on a ring.
  const monoliths = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const col = Math.round(CIRCLE.col + Math.cos(angle) * 3);
    const row = Math.round(CIRCLE.row + Math.sin(angle) * 2.4);
    monoliths.push({ col, row, height: 40 + rng() * 14 });
    solid[row * WORLD.cols + col] = 1;
  }

  // Dock planks reach from the lighthouse lawn into the sea.
  const dock = [];
  let dockDir = [1, 0];
  if (getTile(light.col - 1, light.row) < T_SHALLOW) dockDir = [-1, 0];
  else if (getTile(light.col, light.row + 1) < T_SHALLOW) dockDir = [0, 1];
  else if (getTile(light.col, light.row - 1) < T_SHALLOW) dockDir = [0, -1];
  for (let i = 1; i <= 4; i += 1) {
    dock.push({ col: light.col + dockDir[0] * i, row: light.row + dockDir[1] * i });
  }

  // Bottles on the sand of the southern shore, berries along the west path.
  // Guarantee at least 5: scan outward in rings, keep the nearest sand tiles, spread the picks.
  const bottles = [];
  const sandCandidates = [];
  for (let row = VILLAGE.row - 26; row <= VILLAGE.row + 26; row += 1) {
    for (let col = VILLAGE.col - 26; col <= VILLAGE.col + 26; col += 1) {
      if (getTile(col, row) !== T_SAND) continue;
      const dist = Math.hypot(col - VILLAGE.col, row - VILLAGE.row);
      if (dist > 26) continue;
      sandCandidates.push({ col, row, dist, jitter: rng() });
    }
  }
  sandCandidates.sort((a, b) => (a.dist + a.jitter) - (b.dist + b.jitter));
  for (let i = 0; i < sandCandidates.length && bottles.length < 5; i += 2) {
    const pick = sandCandidates[i];
    bottles.push({ col: pick.col, row: pick.row, taken: false, id: bottles.length });
  }
  // A shoreless edge case: drop bottles on any walkable land near the village so the quest stands.
  for (let ring = 4; ring < 20 && bottles.length < 5; ring += 2) {
    for (let a = 0; a < 6.28 && bottles.length < 5; a += 0.5) {
      const col = Math.round(VILLAGE.col + Math.cos(a) * ring);
      const row = Math.round(VILLAGE.row + Math.sin(a) * ring);
      const tile = getTile(col, row);
      if (tile >= T_GRASS && tile <= T_FOREST) {
        bottles.push({ col, row, taken: false, id: bottles.length });
      }
    }
  }
  const berries = [];
  for (let i = 0; i < 40 && berries.length < 7; i += 1) {
    const col = VILLAGE.col - 8 - Math.floor(rng() * 22);
    const row = VILLAGE.row - 9 + Math.floor(rng() * 18);
    const tile = getTile(col, row);
    if (tile === T_GRASS || tile === T_FOREST) berries.push({ col, row, taken: false });
  }

  const lighthouse = { col: light.col, row: light.row };
  solid[lighthouse.row * WORLD.cols + lighthouse.col] = 1;
  if (dockDir[1] === 0) solid[(lighthouse.row + 1) * WORLD.cols + lighthouse.col] = 1;

  return { tiles, solid, trees, bushes, rocks, houses, well, monoliths, dock, bottles, berries, lighthouse, getTile };
}

export function createWorld(random) {
  const seed = 7;
  const isles = buildIsles(seed);
  const { tiles, solid, getTile } = isles;

  const villagers = [
    {
      id: 'maren', name: 'Maren', col: VILLAGE.col + 2, row: VILLAGE.row + 1, cloak: '#7a9cc4',
      lines: [
        'Another grey dawn, and the lighthouse still dark. Old Finn\u2019s lantern cracked last storm.',
        'Would you gather the driftwood bottles along the shore? Finn mends lanterns with the brass inside.',
        'Bless you, wanderer. Follow the tide line and listen for glass in the wrack.',
      ],
    },
    {
      id: 'tomas', name: 'Tomas', col: VILLAGE.col - 1, row: VILLAGE.row + 6, cloak: '#c48a5a',
      lines: [
        'The berry brush along the west path is heavy this season \u2014 pick a few for the road.',
        'Mind the woods after dark. Slimes bounce about, though they scatter if you walk at them.',
      ],
    },
    {
      id: 'yuki', name: 'Yuki', col: VILLAGE.col + 14, row: VILLAGE.row - 4, cloak: '#7ab89a',
      lines: [
        'I fish the dock at dusk. The gulls know me \u2014 or they know my sardines.',
        'The stone circle west of the village hums some nights. Finn says it is only the sea breathing.',
      ],
    },
    {
      id: 'finn', name: 'Old Finn', col: 0, row: 0, cloak: '#b0a28a',
      lines: [
        'Ha! Bottles with their brass fittings \u2014 just what a tired lantern dreams of.',
        'The switch is by the door. Light her when the sky goes dark, would you?',
        'She has guided six generations home. Tonight she waits on you.',
      ],
    },
  ];

  const slimeNests = [];
  for (let i = 0; i < 5; i += 1) {
    slimeNests.push({
      col: CIRCLE.col + 6 + Math.floor(random() * 10),
      row: CIRCLE.row + 2 + Math.floor(random() * 8),
    });
  }

  const state = {
    player: { x: 0, y: 0, fx: 1, fy: 0, walking: false, sprinting: false, bob: 0 },
    clock: 0.32,
    elapsed: 0,
    quest: 0,
    bottles: 0,
    berries: 0,
    dialog: { open: false, npc: null, index: 0 },
    hint: { text: '', until: 0 },
    banner: '',
    bannerUntil: 0,
    won: false,
    lanternLit: false,
    discovered: new Uint8Array(WORLD.cols * WORLD.rows),
    discoveredCount: 0,
    bottlesLeft: 5,
  };

  const slimes = [];
  const gulls = [];

  function reset() {
    placeNear(VILLAGE.col + 1, VILLAGE.row + 4);
    state.player.fx = -1;
    state.player.fy = 0;
    state.clock = 0.32;
    state.elapsed = 0;
    state.quest = 0;
    state.bottles = 0;
    state.berries = 0;
    state.dialog.open = false;
    state.dialog.npc = null;
    state.dialog.index = 0;
    state.hint.until = 0;
    state.banner = '';
    state.won = false;
    state.lanternLit = false;
    state.bottlesLeft = 5;
    for (const bottle of isles.bottles) bottle.taken = false;
    for (const bush of isles.berries) bush.taken = false;
    state.discovered.fill(0);
    state.discoveredCount = 0;

    // Old Finn stands by his door; the wild things restart from their nests and anchors.
    villagers[3].x = (isles.lighthouse.col - dockDirX() * 2) * TILE + TILE / 2;
    villagers[3].y = (isles.lighthouse.row + 2) * TILE + TILE / 2;
    for (const v of villagers) {
      if (v.id === 'finn') continue;
      v.x = v.col * TILE + TILE / 2;
      v.y = v.row * TILE + TILE / 2;
    }
    slimes.length = 0;
    for (const nest of slimeNests) {
      slimes.push({
        x: nest.col * TILE, y: nest.row * TILE,
        tx: nest.col * TILE, ty: nest.row * TILE,
        timer: random() * 3, hue: random(),
        nestCol: nest.col, nestRow: nest.row,
      });
    }
    gulls.length = 0;
    for (let i = 0; i < 3; i += 1) {
      gulls.push({
        anchorX: (isles.lighthouse.col + 2 + i) * TILE,
        anchorY: (isles.lighthouse.row - 4 + i * 2) * TILE,
        radius: 60 + i * 26, angle: random() * 6.28, speed: 0.5 + random() * 0.3,
      });
    }
    reveal(state.player.x, state.player.y, DISCOVER_RADIUS + 2);
  }

  /** Put the wanderer on the nearest walkable tile to a target (used by spawns and staged scenes). */
  function placeNear(col, row) {
    for (let r = 0; r <= 4; r += 1) {
      for (let dRow = -r; dRow <= r; dRow += 1) {
        for (let dCol = -r; dCol <= r; dCol += 1) {
          if (Math.max(Math.abs(dCol), Math.abs(dRow)) !== r) continue;
          const c = col + dCol;
          const rr = row + dRow;
          const px = c * TILE + TILE / 2;
          const py = rr * TILE + TILE / 2;
          if (!blocked(px, py) && !treeBlocks(px, py)) {
            state.player.x = px;
            state.player.y = py;
            return;
          }
        }
      }
    }
    state.player.x = col * TILE + TILE / 2;
    state.player.y = row * TILE + TILE / 2;
  }

  function dockDirX() {
    return isles.dock.length > 0 && isles.dock[0].col < isles.lighthouse.col ? -1 : 1;
  }

  function reveal(px, py, radiusTiles) {
    const col = Math.floor(px / TILE);
    const row = Math.floor(py / TILE);
    const r2 = radiusTiles * radiusTiles;
    for (let dRow = -radiusTiles; dRow <= radiusTiles; dRow += 1) {
      for (let dCol = -radiusTiles; dCol <= radiusTiles; dCol += 1) {
        if (dCol * dCol + dRow * dRow > r2) continue;
        const c = col + dCol;
        const r = row + dRow;
        if (c < 0 || c >= WORLD.cols || r < 0 || r >= WORLD.rows) continue;
        const index = r * WORLD.cols + c;
        if (state.discovered[index] === 0) {
          state.discovered[index] = 1;
          state.discoveredCount += 1;
        }
      }
    }
  }

  function phase() {
    if (state.clock >= CLOCK.duskStart && state.clock < CLOCK.nightStart) return 'dusk';
    if (state.clock >= CLOCK.nightStart || state.clock < CLOCK.dawnStart) return 'night';
    if (state.clock >= CLOCK.dawnStart && state.clock < CLOCK.dayStart) return 'dawn';
    return 'day';
  }

  function blocked(px, py) {
    const col = Math.floor(px / TILE);
    const row = Math.floor(py / TILE);
    if (col < 0 || col >= WORLD.cols || row < 0 || row >= WORLD.rows) return true;
    const tile = tiles[row * WORLD.cols + col];
    if (tile <= T_SHALLOW) return true;
    return solid[row * WORLD.cols + col] === 1;
  }

  function treeBlocks(px, py) {
    for (const tree of isles.trees) {
      if (Math.abs(tree.x - px) < 14 && Math.abs(tree.y - py) < 12) return true;
    }
    for (const rock of isles.rocks) {
      if (Math.abs(rock.x - px) < 12 && Math.abs(rock.y - py) < 10) return true;
    }
    return false;
  }

  function tryMove(dx, dy) {
    const { player } = state;
    const radius = PLAYER.radius;
    if (dx !== 0) {
      const nx = player.x + dx;
      if (!blocked(nx + Math.sign(dx) * radius, player.y - radius * 0.6)
        && !blocked(nx + Math.sign(dx) * radius, player.y + radius * 0.6)
        && !treeBlocks(nx + Math.sign(dx) * radius, player.y)) player.x = nx;
    }
    if (dy !== 0) {
      const ny = player.y + dy;
      if (!blocked(player.x, ny + Math.sign(dy) * radius * 0.8)
        && !blocked(player.x - radius * 0.6, ny + Math.sign(dy) * radius * 0.8)
        && !blocked(player.x + radius * 0.6, ny + Math.sign(dy) * radius * 0.8)
        && !treeBlocks(player.x, ny + Math.sign(dy) * radius * 0.8)) player.y = ny;
    }
    const minX = TILE * 2;
    const maxX = (WORLD.cols - 2) * TILE;
    const minY = TILE * 2;
    const maxY = (WORLD.rows - 2) * TILE;
    player.x = Math.min(maxX, Math.max(minX, player.x));
    player.y = Math.min(maxY, Math.max(minY, player.y));
  }

  /** The interactable nearest the player: villager, berry bush, the lighthouse door, the well. */
  function interactTarget() {
    const { player } = state;
    let best = null;
    let bestDist = 52;
    for (const v of villagers) {
      const dist = Math.hypot(v.x - player.x, v.y - player.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { kind: 'npc', npc: v };
      }
    }
    for (const bush of isles.berries) {
      if (bush.taken) continue;
      const bx = bush.col * TILE + TILE / 2;
      const by = bush.row * TILE + TILE / 2;
      const dist = Math.hypot(bx - player.x, by - player.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { kind: 'berry', bush };
      }
    }
    const doorX = isles.lighthouse.col * TILE + TILE / 2;
    const doorY = (isles.lighthouse.row + 1) * TILE;
    const doorDist = Math.hypot(doorX - player.x, doorY - player.y);
    if (doorDist < 64) {
      best = { kind: 'lantern' };
      bestDist = doorDist;
    }
    if (best) return best;
    const wellX = isles.well.col * TILE + TILE / 2;
    const wellY = isles.well.row * TILE + TILE / 2;
    if (Math.hypot(wellX - player.x, wellY - player.y) < 60) return { kind: 'well' };
    return null;
  }

  function say(text, seconds) {
    state.hint.text = text;
    state.hint.until = state.elapsed + seconds;
  }

  function advanceDialog() {
    const { dialog } = state;
    if (!dialog.open) return EVENT_INTERACT;
    dialog.index += 1;
    const npc = dialog.npc;
    if (dialog.index >= npc.lines.length) {
      dialog.open = false;
      // Quest hand-offs: Maren starts the bottle hunt, Finn takes the bottles.
      if (npc.id === 'maren' && state.quest === 0) {
        state.quest = 1;
        return EVENT_QUEST;
      }
      if (npc.id === 'finn' && state.quest === 2 && state.bottles >= QUESTS[1].need) {
        state.quest = 3;
        return EVENT_QUEST;
      }
      return EVENT_INTERACT;
    }
    return EVENT_INTERACT;
  }

  function interact() {
    const { dialog } = state;
    if (dialog.open) return advanceDialog();
    const target = interactTarget();
    if (!target) return 0;
    if (target.kind === 'npc') {
      dialog.open = true;
      dialog.npc = target.npc;
      dialog.index = 0;
      return EVENT_INTERACT;
    }
    if (target.kind === 'berry') {
      target.bush.taken = true;
      state.berries += 1;
      return EVENT_PICKUP;
    }
    if (target.kind === 'lantern') {
      const now = phase();
      if (state.quest >= 3 && (now === 'dusk' || now === 'night')) {
        state.lanternLit = true;
        state.won = true;
        state.quest = 4;
        state.banner = 'The Lantern of Driftwood is lit \u2014 the isles sleep safe.';
        state.bannerUntil = state.elapsed + 12;
        return EVENT_WIN;
      }
      say(state.quest >= 3 ? 'The lantern waits for nightfall.' : 'A cracked lantern, dark since the storm.', 3);
      return EVENT_INTERACT;
    }
    if (target.kind === 'well') {
      say('The well is cool and clear. Someone dropped a copper coin in it, for luck.', 3);
      return EVENT_INTERACT;
    }
    return 0;
  }

  function updateCritters(dt) {
    const now = phase();
    const dark = now === 'night' || now === 'dusk';
    for (const slime of slimes) {
      slime.timer -= dt;
      if (slime.timer <= 0) {
        slime.timer = 1.6 + random() * 2.4;
        slime.tx = slime.x + (random() - 0.5) * 150;
        slime.ty = slime.y + (random() - 0.5) * 150;
        const cMin = (slime.nestCol - 6) * TILE;
        const cMax = (slime.nestCol + 6) * TILE;
        const rMin = (slime.nestRow - 6) * TILE;
        const rMax = (slime.nestRow + 6) * TILE;
        slime.tx = Math.min(cMax, Math.max(cMin, slime.tx));
        slime.ty = Math.min(rMax, Math.max(rMin, slime.ty));
      }
      if (dark) {
        const dx = slime.tx - slime.x;
        const dy = slime.ty - slime.y;
        const len = Math.hypot(dx, dy);
        if (len > 4) {
          slime.x += (dx / len) * 30 * dt;
          slime.y += (dy / len) * 30 * dt;
        }
      }
    }
    for (const gull of gulls) {
      gull.angle += gull.speed * dt;
    }
  }

  /** One fixed step. `move` is the walk vector; `actions` the ACTION_* presses; `harmless` is the
   * title screen's backdrop mode (time passes, nobody acts). */
  function step(dt, move, actions, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.clock = (state.clock + dt / CLOCK.dayLength) % 1;

    updateCritters(dt);

    if (!harmless) {
      const { player } = state;
      const speed = move.sprint ? PLAYER.sprint : PLAYER.speed;
      const length = Math.hypot(move.x, move.y);
      player.walking = length > 0.01;
      player.sprinting = player.walking && !!move.sprint;
      if (player.walking) {
        player.bob += dt * (player.sprinting ? 13 : 9);
        player.fx = move.x / length;
        player.fy = move.y / length;
        tryMove((move.x / length) * speed * dt, (move.y / length) * speed * dt);
      }

      // Bottle pickups are walk-overs.
      for (const bottle of isles.bottles) {
        if (bottle.taken) continue;
        const bx = bottle.col * TILE + TILE / 2;
        const by = bottle.row * TILE + TILE / 2;
        if (Math.hypot(bx - player.x, by - player.y) < 24) {
          bottle.taken = true;
          state.bottles += 1;
          state.bottlesLeft = Math.max(0, 5 - state.bottles);
          events |= EVENT_PICKUP;
          if (state.quest === 1 && state.bottles >= QUESTS[1].need) {
            state.quest = 2;
            events |= EVENT_QUEST;
          }
        }
      }

      if (actions) {
        if (state.dialog.open && actions & ACTION_CONFIRM) events |= advanceDialog();
        else if (actions & ACTION_INTERACT) events |= interact();
      }

      // Discovery trickles outward as the player walks.
      if (player.walking || state.elapsed % 1 < dt) reveal(player.x, player.y, DISCOVER_RADIUS);
    }
    return events;
  }

  return {
    state, isles, villagers, slimes, gulls,
    reset, step, interact, reveal, phase,
    interactTarget,
    advanceDialog,
    placeNear,
    setClock(value) {
      state.clock = value % 1;
    },
  };
}
