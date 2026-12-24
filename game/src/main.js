// Boot and the one loop: input is read every frame, the isles advance in fixed 1/60 s steps and
// the renderer paints what is there. Four screens: title, play, paused and the win stroll.
//
// ?seed=N builds a fixed set of isles. ?shot=village|forest|dusk|night (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { QUESTS, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_PICKUP, EVENT_QUEST, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_INTERACT, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { labelFor, stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function extras() {
  return {
    isles: world.isles,
    villagers: world.villagers,
    slimes: world.slimes,
    gulls: world.gulls,
    quests: QUESTS,
    phaseOf: world.phase,
    interactLabel: world.state.dialog.open ? '' : labelFor(world.interactTarget()),
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, extras());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Driftwood Isles. Walk with WASD or the arrows, talk with E.');
  }

  function handleEvents(events) {
    if (events & EVENT_WIN) {
      screen = SCREEN_WIN;
      audio.chime();
      announce(`The lantern is lit! Quest complete after ${Math.round(world.state.elapsed)} seconds.`);
    } else if (events & EVENT_QUEST) {
      audio.chime();
      announce(`Journal updated: ${QUESTS[Math.min(world.state.quest, QUESTS.length - 1)].title}.`);
    } else if (events & EVENT_PICKUP) {
      audio.pickup();
      announce(world.state.quest === 1
        ? `A driftwood bottle, ${world.state.bottles} of 3.`
        : 'Pockets a little heavier.');
    } else if (events & 1) {
      audio.interact();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();

    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
      while (accumulator >= STEP) {
        world.step(STEP, { x: 0, y: 0, sprint: false }, 0, true);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY || screen === SCREEN_WIN) {
      if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        accumulator = 0;
      } else {
        const move = input.move();
        let events = 0;
        while (accumulator >= STEP) {
          events |= world.step(STEP, move, actions, false);
          accumulator -= STEP;
        }
        if (events) handleEvents(events);
        audio.tick(accumulator, true);
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      accumulator = 0;
    }

    renderer.draw(world.state, screen, extras());
  }

  // Leaving the tab pauses a wander rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Driftwood Isles. Click or press Space to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
