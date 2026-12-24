// The screenshot scenes behind ?shot=village|forest|dusk|night. Each one resets the isles,
// walks the wanderer into position along a corridor the world guarantees is clear, sets the
// clock to the scene's hour and lets the world settle for a moment, so every frame is one a
// real game really shows and the same seed always gives the same frame.
import { QUESTS, STEP, ZOOM } from './config.js';
import { SCREEN_PLAY } from './render.js';

const SETTLE_SECONDS = 1.6;

/** Run the world forward, walking in a straight line. Deterministic: fixed steps, fixed input. */
function run(world, seconds, move) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, move, 0, false);
}

export function stageShot(name, world) {
  const { state } = world;
  world.reset();

  if (name === 'forest') {
    // The stone circle deep in the western woods, late morning, two bottles in the satchel.
    state.clock = 0.52;
    state.quest = 1;
    state.bottles = Math.min(2, world.isles.bottles.length);
    for (let i = 0; i < Math.min(2, world.isles.bottles.length); i += 1) world.isles.bottles[i].taken = true;
    world.placeNear(91, 41);
    state.player.fx = -0.5;
    state.player.fy = -0.9;
    state.zoom = ZOOM.wide;
    world.reveal(state.player.x, state.player.y, 15);
    run(world, 0.35, { x: -1, y: 0, sprint: false });
    run(world, SETTLE_SECONDS, { x: 0, y: 0, sprint: false });
    return { screen: SCREEN_PLAY };
  }

  if (name === 'dusk') {
    // The dock by the lighthouse at dusk, bottles found, Old Finn waiting by his door.
    state.clock = 0.74;
    state.quest = 2;
    state.bottles = 3;
    for (const bottle of world.isles.bottles) bottle.taken = true;
    const light = world.isles.lighthouse;
    world.placeNear(light.col - 1, light.row + 2);
    state.player.fx = 1;
    state.player.fy = -0.2;
    state.zoom = ZOOM.close;
    world.reveal(state.player.x, state.player.y, 16);
    run(world, SETTLE_SECONDS, { x: 0, y: 0, sprint: false });
    return { screen: SCREEN_PLAY };
  }

  if (name === 'night') {
    // The lantern lit: banner up, beam sweeping, slimes out, the isles asleep.
    state.clock = 0.88;
    state.quest = 4;
    state.bottles = 3;
    for (const bottle of world.isles.bottles) bottle.taken = true;
    state.lanternLit = true;
    state.won = true;
    state.banner = 'The Lantern of Driftwood is lit \u2014 the isles sleep safe.';
    state.bannerUntil = state.elapsed + 600;
    const light = world.isles.lighthouse;
    world.placeNear(light.col + 1, light.row + 2);
    state.zoom = 1.3;
    world.reveal(state.player.x, state.player.y, 17);
    run(world, SETTLE_SECONDS, { x: 0, y: 0, sprint: false });
    return { screen: SCREEN_PLAY };
  }

  // village (and any unknown name): morning at the well, Maren mid-sentence.
  state.clock = 0.36;
  const maren = world.villagers[0];
  state.dialog.open = true;
  state.dialog.npc = maren;
  state.dialog.index = 1;
  state.zoom = ZOOM.close;
  world.reveal(state.player.x, state.player.y, 17);
  run(world, SETTLE_SECONDS, { x: 0, y: 0, sprint: false });
  return { screen: SCREEN_PLAY };
}

/** The interact hint the HUD shows for whatever stands closest to the wanderer. */
export function labelFor(target) {
  if (!target) return '';
  if (target.kind === 'npc') return `Talk to ${target.npc.name}`;
  if (target.kind === 'berry') return 'Pick berries';
  if (target.kind === 'lantern') return 'Light the lantern';
  if (target.kind === 'well') return 'Peer into the well';
  return '';
}

export { QUESTS };
