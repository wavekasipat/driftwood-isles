// Hands Driftwood Isles in (Node 22, standard library only): copies game/ and screenshots/ to
// the output directory and writes dossier.json — the judge's summary of the entry — through the
// vendored make.fun library. Run it where you like with MAKEFUN_OUTPUT_DIR standing in for
// /output:   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's caps, restated so a local run refuses exactly what the grader would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/** Every refusal a local build would meet, one line each, so the first surprise is here not at the grader. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  try {
    found.push(...refusals(dir, caps));
  } catch {
    // A file that vanished mid-walk: buildDossier's own message below still names the refusal.
  }
  return [
    `main.ts: dossier.json was not written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at: ${err.message})`,
  ].join('\n');
}

function refusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const isDir = (p: string): boolean => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };

  // game/: walk the whole tree once, counting entries, bytes and over-long paths.
  const tree = join(dir, 'game');
  if (!isDir(tree)) {
    found.push('dossier: game/ is missing or not a directory (game/index.html lives at its root)');
  } else {
    const entries = { count: 0, bytes: 0 };
    const stack: string[] = [''];
    const tooLong: string[] = [];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? tree : join(tree, rel);
      for (const e of readdirSync(abs, { withFileTypes: true })) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          tooLong.push(`dossier cap: game/${path} is a path of ${n(Buffer.byteLength(path))} bytes`);
        }
        entries.count += 1;
        const st = lstatSync(join(abs, e.name));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) entries.bytes += st.size;
        else found.push(`dossier: game/${path} is a link or special file (plain files only)`);
      }
    }
    found.push(...tooLong.slice(0, 5));
    if (entries.count > caps.game_max_files) found.push(`dossier cap: game/ holds ${n(entries.count)} files and directories (max ${n(caps.game_max_files)})`);
    if (entries.bytes > caps.game_max_bytes) found.push(`dossier cap: game/ comes to ${n(entries.bytes)} bytes (max ${n(caps.game_max_bytes)})`);
    const index = join(tree, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing (the page a browser opens)');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(lstatSync(index).size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: 3-4 PNG or JPEG files, each under the size cap, names the dossier accepts.
  const shots = join(dir, 'screenshots');
  if (!isDir(shots)) found.push('dossier: screenshots/ is missing (3 or 4 PNG/JPEG screenshots, the first by name the cover)');
  else {
    const names = readdirSync(shots, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length < 3) found.push(`dossier: screenshots/ holds ${n(names.length)} images (need 3 to 4)`);
    if (names.length > caps.screenshots.max) found.push(`dossier cap: screenshots/ has ${n(names.length)} files (max ${n(caps.screenshots.max)})`);
    for (const name of names) {
      const p = join(shots, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -`);
      const size = lstatSync(p).size;
      if (size > caps.screenshots.max_bytes) found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max ${n(caps.screenshots.max_bytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(p, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const jpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!head.equals(png) && !jpeg) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return found;
}
