// Everything the player sees: tiles and their shore foam, swaying trees, the village, the
// lighthouse and its beam, villagers, the wanderer, night tint and stars, then the heads-up
// display — quest tracker, pockets, clock, minimap with fog, dialog box and banners. The
// renderer reads state and paints it; it never advances the world.
import { CLOCK, FONT, PALETTE, TILE, WORLD, ZOOM } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_WIN = 3;

const BIOME = [
  { fill: PALETTE.waterDeep, alt: '#35689f' },
  { fill: PALETTE.waterShallow, alt: '#548dc2' },
  { fill: PALETTE.sand, alt: PALETTE.sandDark },
  { fill: PALETTE.grass, alt: PALETTE.grassDark },
  { fill: PALETTE.forest, alt: PALETTE.forestDark },
  { fill: PALETTE.desert, alt: PALETTE.desertDark },
  { fill: PALETTE.snow, alt: '#e2e9ee' },
  { fill: PALETTE.rock, alt: PALETTE.rockDark },
  { fill: PALETTE.path, alt: PALETTE.pathDark },
];

function shade(hex, factor) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(candidate).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line !== '') lines.push(line);
  return lines;
}

function panel(ctx, x, y, width, height) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 9);
  ctx.fill();
  ctx.stroke();
}

function phaseLabel(clock) {
  if (clock >= CLOCK.duskStart && clock < CLOCK.nightStart) return 'Dusk';
  if (clock >= CLOCK.nightStart || clock < CLOCK.dawnStart) return 'Night';
  if (clock < CLOCK.dayStart) return 'Dawn';
  if (clock < 0.55) return 'Morning';
  return 'Afternoon';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawWorldTile(context, state, isles, col, row, camX, camY, zoom, screenW, screenH, elapsed) {
    const tile = isles.getTile(col, row);
    const spec = BIOME[tile];
    const x = (col * TILE - camX) * zoom;
    const y = (row * TILE - camY) * zoom;
    const size = TILE * zoom + 1;
    context.fillStyle = (col + row) % 2 === 0 ? spec.fill : spec.alt;
    context.fillRect(x, y, size, size);

    if (tile <= 1) {
      // Sea: soft light streaks that slide with the clock of the frame.
      const wobble = Math.sin(elapsed * 0.9 + col * 1.7 + row * 0.9);
      if (wobble > 0.35) {
        context.fillStyle = PALETTE.waterStreak;
        const sy = y + ((row * 13 + 9) % 28) * zoom;
        context.fillRect(x + 3 * zoom, sy, (14 + wobble * 10) * zoom, 2 * zoom);
      }
    } else if (tile === 2) {
      // Foam on sand that touches the sea.
      const sea = isles.getTile(col + 1, row) <= 1 || isles.getTile(col - 1, row) <= 1
        || isles.getTile(col, row + 1) <= 1 || isles.getTile(col, row - 1) <= 1;
      if (sea) {
        context.fillStyle = 'rgba(255,255,255,0.55)';
        for (let i = 0; i < 4; i += 1) {
          const dx = ((col * 7 + i * 5) % 26) * zoom;
          const dy = ((row * 11 + i * 8) % 26) * zoom;
          context.fillRect(x + dx, y + dy, 2.4 * zoom, 2.4 * zoom);
        }
      }
    }
  }

  function drawTree(context, tree, camX, camY, zoom, elapsed) {
    const x = (tree.x - camX) * zoom;
    const y = (tree.y - camY) * zoom;
    if (x < -60 || y < -90) return;
    const sway = Math.sin(elapsed * 1.2 + tree.sway) * 2.2 * zoom;
    if (tree.kind === 'pine') {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(x - 2 * zoom, y, 4 * zoom, 10 * zoom);
      context.fillStyle = shade(PALETTE.canopy, 0.8);
      for (let i = 0; i < 3; i += 1) {
        const width = (20 - i * 5) * zoom;
        const yy = y - (14 + i * 12) * zoom;
        context.beginPath();
        context.moveTo(x + sway * (0.4 + i * 0.3), yy - 16 * zoom);
        context.lineTo(x - width / 2, yy);
        context.lineTo(x + width / 2, yy);
        context.closePath();
        context.fill();
      }
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.beginPath();
      context.arc(x + sway, y - 48 * zoom, 3 * zoom, 0, 6.28);
      context.fill();
    } else {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(x - 3 * zoom, y - 4 * zoom, 6 * zoom, 14 * zoom);
      context.fillStyle = PALETTE.canopyDark;
      context.beginPath();
      context.arc(x + sway, y - 20 * zoom, 15 * zoom, 0, 6.28);
      context.fill();
      context.fillStyle = PALETTE.canopy;
      context.beginPath();
      context.arc(x - 4 * zoom + sway, y - 24 * zoom, 11 * zoom, 0, 6.28);
      context.fill();
      context.fillStyle = shade(PALETTE.canopy, 1.18);
      context.beginPath();
      context.arc(x - 7 * zoom + sway, y - 27 * zoom, 5.5 * zoom, 0, 6.28);
      context.fill();
    }
  }

  function drawHouse(context, house, camX, camY, zoom, night) {
    const x = (house.col * TILE - camX) * zoom;
    const y = (house.row * TILE - camY) * zoom;
    const w = house.w * TILE * zoom;
    const h = house.h * TILE * zoom;
    context.fillStyle = 'rgba(20,24,30,0.25)';
    context.fillRect(x + 4, y + h - 4, w, 6 * zoom);
    context.fillStyle = PALETTE.wall;
    context.fillRect(x, y + h * 0.35, w, h * 0.65);
    context.fillStyle = shade(PALETTE.wall, 0.88);
    context.fillRect(x, y + h * 0.35, w * 0.12, h * 0.65);
    context.fillStyle = PALETTE.roof;
    context.beginPath();
    context.moveTo(x - 5 * zoom, y + h * 0.38);
    context.lineTo(x + w / 2, y - h * 0.08);
    context.lineTo(x + w + 5 * zoom, y + h * 0.38);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.roofDark;
    context.fillRect(x - 5 * zoom, y + h * 0.3, w + 10 * zoom, h * 0.1);
    context.fillStyle = PALETTE.door;
    context.fillRect(x + w * 0.42, y + h * 0.62, w * 0.16, h * 0.38);
    context.fillStyle = night ? PALETTE.gold : '#4a5a70';
    context.fillRect(x + w * 0.16, y + h * 0.5, w * 0.14, h * 0.18);
    context.fillRect(x + w * 0.7, y + h * 0.5, w * 0.14, h * 0.18);
    if (night) {
      context.fillStyle = 'rgba(255,217,138,0.18)';
      context.fillRect(x + w * 0.1, y + h * 0.42, w * 0.26, h * 0.34);
      context.fillRect(x + w * 0.64, y + h * 0.42, w * 0.26, h * 0.34);
    }
  }

  function drawLighthouse(context, lighthouse, camX, camY, zoom, state, elapsed) {
    const x = (lighthouse.col * TILE + TILE / 2 - camX) * zoom;
    const baseY = ((lighthouse.row + 2) * TILE - camY) * zoom;
    const width = 26 * zoom;
    const height = 92 * zoom;
    context.fillStyle = 'rgba(20,24,30,0.25)';
    context.fillRect(x - width, baseY - 4, width * 2, 6 * zoom);
    context.fillStyle = '#f2f0ea';
    context.beginPath();
    context.moveTo(x - width / 2, baseY);
    context.lineTo(x - width * 0.32, baseY - height);
    context.lineTo(x + width * 0.32, baseY - height);
    context.lineTo(x + width / 2, baseY);
    context.closePath();
    context.fill();
    context.fillStyle = '#d05a4a';
    for (let i = 0; i < 2; i += 1) {
      const yy = baseY - height * (0.28 + i * 0.3);
      const frac = 1 - (0.28 + i * 0.3);
      const half = width * 0.5 * frac + width * 0.06;
      context.fillRect(x - half, yy, half * 2, height * 0.14);
    }
    const lanternY = baseY - height - 12 * zoom;
    context.fillStyle = '#6a6f78';
    context.fillRect(x - width * 0.42, lanternY + 10 * zoom, width * 0.84, 5 * zoom);
    const lit = state.lanternLit || state.clock >= CLOCK.duskStart || state.clock < CLOCK.dawnStart;
    context.fillStyle = lit ? '#ffd98a' : '#3a4048';
    context.fillRect(x - width * 0.3, lanternY - 4 * zoom, width * 0.6, 13 * zoom);
    context.fillStyle = '#2e333b';
    context.beginPath();
    context.arc(x, lanternY - 6 * zoom, width * 0.3, Math.PI, 0);
    context.fill();
    if (lit) {
      const flicker = 0.16 + Math.sin(elapsed * 6) * 0.04;
      const beam = context.createLinearGradient(x, lanternY, x + 340 * zoom, lanternY);
      beam.addColorStop(0, `rgba(255,233,168,${flicker})`);
      beam.addColorStop(1, 'rgba(255,233,168,0)');
      context.fillStyle = beam;
      context.beginPath();
      context.moveTo(x, lanternY + 2 * zoom);
      context.lineTo(x + 360 * zoom, lanternY - 44 * zoom);
      context.lineTo(x + 360 * zoom, lanternY + 52 * zoom);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.door;
    context.fillRect(x - 6 * zoom, baseY - 18 * zoom, 12 * zoom, 18 * zoom);
  }

  function drawVillager(context, v, camX, camY, zoom, elapsed, night) {
    const x = (v.x - camX) * zoom;
    const y = (v.y - camY) * zoom;
    const bob = Math.sin(elapsed * 2.1 + v.x * 0.05) * 1.6;
    context.fillStyle = 'rgba(20,24,30,0.3)';
    context.beginPath();
    context.ellipse(x, y + 12 * zoom, 10 * zoom, 4 * zoom, 0, 0, 6.28);
    context.fill();
    context.fillStyle = v.cloak;
    context.beginPath();
    context.roundRect(x - 8 * zoom, y - 14 * zoom + bob * zoom, 16 * zoom, 24 * zoom, 6 * zoom);
    context.fill();
    context.fillStyle = '#e8c39a';
    context.beginPath();
    context.arc(x, y - 20 * zoom + bob * zoom, 7 * zoom, 0, 6.28);
    context.fill();
    context.fillStyle = '#3d3630';
    context.beginPath();
    context.arc(x, y - 23 * zoom + bob * zoom, 6.4 * zoom, Math.PI, 0);
    context.fill();
    context.fillStyle = '#2b2b2b';
    context.fillRect(x - 3.4 * zoom, y - 20 * zoom + bob * zoom, 1.8 * zoom, 2 * zoom);
    context.fillRect(x + 1.6 * zoom, y - 20 * zoom + bob * zoom, 1.8 * zoom, 2 * zoom);
    context.font = `${11 * Math.max(1, zoom)}px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = 'rgba(242,244,247,0.92)';
    context.fillText(v.name, x, y - 34 * zoom + bob * zoom);
  }

  function drawPlayer(context, state, camX, camY, zoom) {
    const { player } = state;
    const x = (player.x - camX) * zoom;
    const y = (player.y - camY) * zoom;
    const bob = player.walking ? Math.abs(Math.sin(player.bob)) * 2.4 : 0;
    context.fillStyle = 'rgba(20,24,30,0.3)';
    context.beginPath();
    context.ellipse(x, y + 12 * zoom, 10 * zoom, 4 * zoom, 0, 0, 6.28);
    context.fill();
    context.fillStyle = '#d97a4a';
    context.beginPath();
    context.roundRect(x - 8 * zoom, y - 13 * zoom - bob * zoom, 16 * zoom, 24 * zoom, 6 * zoom);
    context.fill();
    context.fillStyle = '#8a5a3a';
    context.fillRect(x + 5 * zoom, y - 6 * zoom - bob * zoom, 5 * zoom, 9 * zoom);
    context.fillStyle = '#e8c39a';
    context.beginPath();
    context.arc(x, y - 19 * zoom - bob * zoom, 7 * zoom, 0, 6.28);
    context.fill();
    context.fillStyle = '#d8b25e';
    context.beginPath();
    context.ellipse(x, y - 23 * zoom - bob * zoom, 13 * zoom, 3.6 * zoom, 0, 0, 6.28);
    context.fill();
    context.beginPath();
    context.arc(x, y - 24 * zoom - bob * zoom, 7 * zoom, 0, 6.28);
    context.fill();
    context.fillStyle = '#2b2b2b';
    const ex = player.fx >= 0 ? 1 : -1;
    context.fillRect(x + 2 * ex * zoom, y - 19 * zoom - bob * zoom, 1.8 * zoom, 2 * zoom);
    context.fillRect(x + 5.4 * ex * zoom, y - 19 * zoom - bob * zoom, 1.8 * zoom, 2 * zoom);
  }

  function drawMinimap(context, state, isles, villagers, screenW) {
    const width = WORLD.cols + 14;
    const height = WORLD.rows + 14;
    const x = screenW - width - 16;
    const y = 16;
    panel(context, x, y, width, height);
    const originX = x + 7;
    const originY = y + 7;
    for (let row = 0; row < WORLD.rows; row += 1) {
      for (let col = 0; col < WORLD.cols; col += 1) {
        const index = row * WORLD.cols + col;
        if (state.discovered[index] === 0) {
          context.fillStyle = '#141920';
        } else {
          const tile = isles.getTile(col, row);
          context.fillStyle = BIOME[tile].fill;
          context.globalAlpha = 0.75;
        }
        context.fillRect(originX + col, originY + row, 1, 1);
        context.globalAlpha = 1;
      }
    }
    const marks = [
      { col: isles.well.col, row: isles.well.row, color: '#e8d9b0', size: 3 },
      { col: isles.lighthouse.col, row: isles.lighthouse.row, color: '#ffd98a', size: 3 },
    ];
    for (const mark of marks) {
      const index = mark.row * WORLD.cols + mark.col;
      if (state.discovered[index] === 0) continue;
      context.fillStyle = mark.color;
      context.fillRect(originX + mark.col - 1, originY + mark.row - 1, mark.size, mark.size);
    }
    context.fillStyle = '#ffffff';
    context.fillRect(originX + Math.floor(state.player.x / TILE) - 1, originY + Math.floor(state.player.y / TILE) - 1, 3, 3);
    context.font = `10px ${FONT}`;
    context.textAlign = 'left';
    context.fillStyle = 'rgba(242,244,247,0.8)';
    context.fillText('Driftwood Isles', x + 8, y + height - 6);
  }

  function drawHud(context, state, screenW, screenH, extras) {
    const quests = extras.quests;
    const quest = quests[Math.min(state.quest, quests.length - 1)];
    const questW = 300;
    panel(context, 16, 16, questW, 66);
    context.textAlign = 'left';
    context.fillStyle = PALETTE.gold;
    context.font = `bold 12px ${FONT}`;
    context.fillText(quest.title, 28, 36);
    context.fillStyle = PALETTE.text;
    context.font = `13px ${FONT}`;
    const lines = wrapText(context, quest.text, questW - (quest.need ? 76 : 44));
    for (let i = 0; i < Math.min(2, lines.length); i += 1) context.fillText(lines[i], 28, 56 + i * 17);
    if (quest.need) {
      context.fillStyle = PALETTE.gold;
      context.textAlign = 'right';
      context.fillText(`${Math.min(state.bottles, quest.need)}/${quest.need}`, questW - 4, 56);
    }

    // Pockets: bottles and berries, tiny icons beside their counts.
    context.textAlign = 'left';
    panel(context, 16, 92, 168, 34);
    context.fillStyle = '#8fb08a';
    context.beginPath();
    context.roundRect(26, 101, 10, 16, 3);
    context.fill();
    context.fillStyle = PALETTE.text;
    context.font = `13px ${FONT}`;
    context.fillText(`${state.bottles}`, 42, 114);
    context.fillStyle = '#c05050';
    context.beginPath();
    context.arc(78, 109, 6, 0, 6.28);
    context.fill();
    context.fillStyle = PALETTE.text;
    context.fillText(`${state.berries}`, 92, 114);
    const now = phaseLabel(state.clock);
    const icon = now === 'Night' ? '\u{1F319}' : now === 'Dusk' || now === 'Dawn' ? '\u2600' : '\u2600';
    panel(context, 16, 136, 168, 30);
    context.textAlign = 'left';
    context.fillStyle = PALETTE.gold;
    context.font = `14px ${FONT}`;
    context.fillText(`${icon} ${now}`, 28, 156);

    drawMinimap(context, state, extras.isles, extras.villagers, screenW);

    if (extras.interactLabel) {
      context.font = `14px ${FONT}`;
      const text = `E \u2014 ${extras.interactLabel}`;
      const width = context.measureText(text).width + 28;
      const x = screenW / 2 - width / 2;
      panel(context, x, screenH - 118, width, 30);
      context.fillStyle = PALETTE.text;
      context.textAlign = 'center';
      context.fillText(text, screenW / 2, screenH - 98);
    }

    if (state.dialog.open && state.dialog.npc) {
      const boxW = Math.min(720, screenW - 160);
      const boxH = 86;
      const x = screenW / 2 - boxW / 2;
      const y = screenH - boxH - 24;
      panel(context, x, y, boxW, boxH);
      context.fillStyle = state.dialog.npc.cloak;
      context.beginPath();
      context.roundRect(x + 14, y - 14, state.dialog.npc.name.length * 9 + 20, 26, 6);
      context.fill();
      context.fillStyle = '#1c2027';
      context.font = `bold 13px ${FONT}`;
      context.textAlign = 'left';
      context.fillText(state.dialog.npc.name, x + 24, y + 3);
      context.fillStyle = PALETTE.text;
      context.font = `15px ${FONT}`;
      const lines = wrapText(context, state.dialog.npc.lines[state.dialog.index], boxW - 120);
      for (let i = 0; i < Math.min(2, lines.length); i += 1) context.fillText(lines[i], x + 20, y + 32 + i * 21);
      context.fillStyle = PALETTE.gold;
      context.textAlign = 'right';
      context.fillText('E \u25B8', x + boxW - 18, y + boxH - 14);
    }

    if (state.hint.until > state.elapsed && state.hint.text) {
      context.font = `italic 14px ${FONT}`;
      const lines = wrapText(context, state.hint.text, 520);
      const height = lines.length * 20 + 18;
      panel(context, screenW / 2 - 270, 70, 540, height);
      context.fillStyle = PALETTE.text;
      context.textAlign = 'center';
      for (let i = 0; i < lines.length; i += 1) context.fillText(lines[i], screenW / 2, 90 + i * 20);
    }

    if (state.banner && state.bannerUntil > state.elapsed) {
      const text = state.banner;
      context.font = `bold 22px ${FONT}`;
      const width = context.measureText(text).width + 64;
      const x = screenW / 2 - width / 2;
      const y = screenH * 0.64;
      context.fillStyle = 'rgba(255,217,138,0.95)';
      context.beginPath();
      context.roundRect(x, y, width, 52, 10);
      context.fill();
      context.fillStyle = '#4a3410';
      context.textAlign = 'center';
      context.fillText(text, screenW / 2, y + 33);
    }
  }

  function draw(state, screen, extras = {}) {
    const width = canvas.clientWidth || 1280;
    const height = canvas.clientHeight || 800;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const { isles } = extras;
    const zoom = state.zoom ?? ZOOM.wide;
    const viewW = width / zoom;
    const viewH = height / zoom;
    let camX = state.player.x + state.player.fx * 20 - viewW / 2;
    let camY = state.player.y + state.player.fy * 20 - viewH / 2;
    camX = Math.min(WORLD.cols * TILE - viewW, Math.max(0, camX));
    camY = Math.min(WORLD.rows * TILE - viewH, Math.max(0, camY));
    const elapsed = state.elapsed;
    const phase = extras.phaseOf ? extras.phaseOf(state.clock) : 'day';
    const night = phase === 'night';

    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(0, 0, width, height);

    const col0 = Math.floor(camX / TILE);
    const row0 = Math.floor(camY / TILE);
    const col1 = Math.min(WORLD.cols - 1, col0 + Math.ceil(viewW / TILE) + 1);
    const row1 = Math.min(WORLD.rows - 1, row0 + Math.ceil(viewH / TILE) + 1);
    for (let row = row0; row <= row1; row += 1) {
      for (let col = col0; col <= col1; col += 1) {
        drawWorldTile(ctx, state, isles, col, row, camX, camY, zoom, width, height, elapsed);
      }
    }

    // Dock planks over the water, before any creature walks them.
    for (const plank of isles.dock) {
      const x = (plank.col * TILE - camX) * zoom;
      const y = (plank.row * TILE - camY) * zoom;
      ctx.fillStyle = '#a3865a';
      ctx.fillRect(x, y + 4 * zoom, TILE * zoom, 12 * zoom);
      ctx.fillStyle = '#8a6e46';
      ctx.fillRect(x, y + 4 * zoom, TILE * zoom, 3 * zoom);
      ctx.fillStyle = '#6e5636';
      ctx.fillRect(x + 6 * zoom, y + 16 * zoom, 4 * zoom, 8 * zoom);
      ctx.fillRect(x + TILE * zoom - 10 * zoom, y + 16 * zoom, 4 * zoom, 8 * zoom);
    }

    // Props that sit on the ground, drawn back-to-front so overlaps look right.
    const draws = [];
    for (const tree of isles.trees) {
      if (Math.abs(tree.x - state.player.x) > viewW && Math.abs(tree.y - state.player.y) > viewH) continue;
      draws.push({ y: tree.y, paint: () => drawTree(ctx, tree, camX, camY, zoom, elapsed) });
    }
    for (const rock of isles.rocks) {
      draws.push({
        y: rock.y,
        paint: () => {
          const x = (rock.x - camX) * zoom;
          const y = (rock.y - camY) * zoom;
          if (rock.cactus) {
            ctx.fillStyle = '#5f8f4e';
            ctx.fillRect(x - 3 * zoom, y - 22 * zoom, 6 * zoom, 24 * zoom);
            ctx.fillRect(x - 10 * zoom, y - 16 * zoom, 7 * zoom, 4 * zoom);
            ctx.fillRect(x - 10 * zoom, y - 22 * zoom, 4 * zoom, 8 * zoom);
          } else {
            ctx.fillStyle = shade(PALETTE.rock, 0.85);
            ctx.beginPath();
            ctx.ellipse(x, y, 11 * zoom, 7 * zoom, 0, 0, 6.28);
            ctx.fill();
            ctx.fillStyle = PALETTE.rock;
            ctx.beginPath();
            ctx.ellipse(x - 2 * zoom, y - 3 * zoom, 8 * zoom, 5 * zoom, 0, 0, 6.28);
            ctx.fill();
          }
        },
      });
    }
    for (const bush of isles.berries) {
      if (bush.taken) continue;
      const bx = bush.col * TILE + TILE / 2;
      const by = bush.row * TILE + TILE / 2;
      draws.push({
        y: by,
        paint: () => {
          const x = (bx - camX) * zoom;
          const y = (by - camY) * zoom;
          ctx.fillStyle = '#3f6633';
          ctx.beginPath();
          ctx.ellipse(x, y, 12 * zoom, 9 * zoom, 0, 0, 6.28);
          ctx.fill();
          ctx.fillStyle = '#c0392b';
          for (let i = 0; i < 3; i += 1) {
            ctx.beginPath();
            ctx.arc(x + (i - 1) * 5 * zoom, y - 2 * zoom + (i % 2) * 4 * zoom, 2.6 * zoom, 0, 6.28);
            ctx.fill();
          }
        },
      });
    }
    for (const bottle of isles.bottles) {
      if (bottle.taken) continue;
      const bx = bottle.col * TILE + TILE / 2;
      const by = bottle.row * TILE + TILE / 2;
      draws.push({
        y: by,
        paint: () => {
          const x = (bx - camX) * zoom;
          const y = (by - camY) * zoom + Math.sin(elapsed * 2 + bx) * 1.5;
          ctx.fillStyle = 'rgba(63,94,74,0.9)';
          ctx.beginPath();
          ctx.roundRect(x - 5 * zoom, y - 10 * zoom, 10 * zoom, 16 * zoom, 3 * zoom);
          ctx.fill();
          ctx.fillRect(x - 2 * zoom, y - 15 * zoom, 4 * zoom, 6 * zoom);
          const twinkle = Math.sin(elapsed * 3.2 + bx * 0.7);
          if (twinkle > 0.4) {
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.fillRect(x + 1 * zoom, y - 9 * zoom, 2 * zoom, 2 * zoom);
          }
        },
      });
    }
    for (const monolith of isles.monoliths) {
      draws.push({
        y: monolith.row * TILE + TILE,
        paint: () => {
          const x = (monolith.col * TILE + TILE / 2 - camX) * zoom;
          const y = (monolith.row * TILE + TILE - camY) * zoom;
          ctx.fillStyle = '#8d8f96';
          ctx.fillRect(x - 7 * zoom, y - monolith.height * zoom, 14 * zoom, monolith.height * zoom);
          ctx.fillStyle = '#777a82';
          ctx.fillRect(x + 2 * zoom, y - monolith.height * zoom, 5 * zoom, monolith.height * zoom);
          ctx.fillStyle = '#6d8a5a';
          ctx.fillRect(x - 7 * zoom, y - 8 * zoom, 14 * zoom, 5 * zoom);
        },
      });
    }
    for (const house of isles.houses) draws.push({ y: (house.row + house.h) * TILE, paint: () => drawHouse(ctx, house, camX, camY, zoom, night) });
    draws.push({ y: isles.well.row * TILE + TILE, paint: () => {
      const x = (isles.well.col * TILE + TILE / 2 - camX) * zoom;
      const y = (isles.well.row * TILE + TILE / 2 - camY) * zoom;
      ctx.fillStyle = '#9a9da4';
      ctx.beginPath();
      ctx.ellipse(x, y + 4 * zoom, 15 * zoom, 10 * zoom, 0, 0, 6.28);
      ctx.fill();
      ctx.fillStyle = '#5c6672';
      ctx.beginPath();
      ctx.ellipse(x, y + 1 * zoom, 11 * zoom, 7 * zoom, 0, 0, 6.28);
      ctx.fill();
      ctx.fillStyle = '#7a5a38';
      ctx.fillRect(x - 12 * zoom, y - 18 * zoom, 3 * zoom, 20 * zoom);
      ctx.fillRect(x + 9 * zoom, y - 18 * zoom, 3 * zoom, 20 * zoom);
      ctx.fillStyle = PALETTE.roof;
      ctx.beginPath();
      ctx.moveTo(x - 17 * zoom, y - 16 * zoom);
      ctx.lineTo(x, y - 30 * zoom);
      ctx.lineTo(x + 17 * zoom, y - 16 * zoom);
      ctx.closePath();
      ctx.fill();
    } });
    draws.push({ y: (isles.lighthouse.row + 2) * TILE, paint: () => drawLighthouse(ctx, isles.lighthouse, camX, camY, zoom, state, elapsed) });
    for (const v of extras.villagers) draws.push({ y: v.y, paint: () => drawVillager(ctx, v, camX, camY, zoom, elapsed, night) });
    draws.push({ y: state.player.y, paint: () => drawPlayer(ctx, state, camX, camY, zoom) });
    draws.sort((a, b) => a.y - b.y);
    for (const d of draws) d.paint();

    // Night slimes and day gulls.
    if (night || phase === 'dusk') {
      for (const slime of extras.slimes) {
        const x = (slime.x - camX) * zoom;
        const y = (slime.y - camY) * zoom;
        const hop = Math.abs(Math.sin(elapsed * 3 + slime.hue * 9)) * 3;
        ctx.fillStyle = `rgba(96,168,158,0.85)`;
        ctx.beginPath();
        ctx.ellipse(x, y - hop * zoom, 9 * zoom, 7 * zoom, 0, 0, 6.28);
        ctx.fill();
        ctx.fillStyle = '#20323a';
        ctx.fillRect(x - 4 * zoom, y - 2 * zoom - hop * zoom, 2 * zoom, 2.4 * zoom);
        ctx.fillRect(x + 2 * zoom, y - 2 * zoom - hop * zoom, 2 * zoom, 2.4 * zoom);
      }
    }
    if (!night) {
      for (const gull of extras.gulls) {
        const gx = gull.anchorX + Math.cos(gull.angle) * gull.radius;
        const gy = gull.anchorY + Math.sin(gull.angle * 1.3) * gull.radius * 0.5;
        const x = (gx - camX) * zoom;
        const y = (gy - camY) * zoom;
        const flap = Math.sin(elapsed * 7 + gull.angle * 5) * 3;
        ctx.strokeStyle = 'rgba(240,244,248,0.95)';
        ctx.lineWidth = 2 * zoom;
        ctx.beginPath();
        ctx.moveTo(x - 7 * zoom, y - flap * zoom);
        ctx.quadraticCurveTo(x, y + 3 * zoom, x + 7 * zoom, y - flap * zoom);
        ctx.stroke();
      }
    }

    // Sky light: tint by phase, stars and moon at night.
    if (phase === 'dawn') {
      ctx.fillStyle = PALETTE.dawnTint;
      ctx.fillRect(0, 0, width, height);
    } else if (phase === 'dusk') {
      ctx.fillStyle = PALETTE.duskTint;
      ctx.fillRect(0, 0, width, height);
    } else if (night) {
      ctx.fillStyle = PALETTE.nightTint;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(244,246,255,0.9)';
      for (let i = 0; i < 90; i += 1) {
        const sx = ((i * 97) % width + (i % 7) * 13) % width;
        const sy = ((i * 61) % (height * 0.7));
        const tw = 0.4 + Math.abs(Math.sin(elapsed * 2 + i)) * 0.6;
        ctx.globalAlpha = tw * 0.8;
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e8ecf4';
      ctx.beginPath();
      ctx.arc(width - 140, 110, 26, 0, 6.28);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,206,220,0.7)';
      ctx.beginPath();
      ctx.arc(width - 148, 104, 5, 0, 6.28);
      ctx.arc(width - 132, 118, 4, 0, 6.28);
      ctx.fill();
    }

    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(16,20,28,0.55)';
      ctx.fillRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 58px ${FONT}`;
      ctx.fillText('DRIFTWOOD ISLES', width / 2, height * 0.36);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('an island to wander \u00B7 a lantern to light', width / 2, height * 0.36 + 44);
      ctx.font = `16px ${FONT}`;
      ctx.globalAlpha = 0.85;
      ctx.fillText('Click or press Space to begin', width / 2, height * 0.62);
      ctx.globalAlpha = 1;
      return;
    }

    drawHud(ctx, state, width, height, { ...extras, phaseOf: undefined });

    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(16,20,28,0.5)';
      ctx.fillRect(0, 0, width, height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 30px ${FONT}`;
      ctx.fillText('Paused', width / 2, height / 2);
    }
    if (screen === SCREEN_WIN && !state.dialog.open) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `16px ${FONT}`;
      ctx.fillText('Wander on \u2014 the night is yours.', width / 2, height - 16);
    }
  }

  return { draw };
}
