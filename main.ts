// Gearhaven hand-in program (Node 22, standard library only): copies game/
// and screenshots/ beside this file to /output and writes /output/dossier.json
// with the vendored make.fun library. Before copying, it measures every
// screenshot against the harness gate — 3 to 4 PNG/JPEG images, each at most
// 256 KiB, long side at most 1280 pixels, short side at least 480 — and
// refuses to hand in an entry the gate would leave unrated.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const GATE = { minShots: 3, maxShots: 4, maxBytes: 262144, maxLongSide: 1280, minShortSide: 480 };

function pngSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function jpegSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

function checkScreenshotGate(): string[] {
  const problems: string[] = [];
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const shots = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length < GATE.minShots || shots.length > GATE.maxShots) {
    problems.push(`screenshots/ holds ${shots.length} images, gate wants ${GATE.minShots} to ${GATE.maxShots}`);
  }
  for (const name of shots) {
    const path = join(dir, name);
    const bytes = statSync(path).size;
    if (bytes > GATE.maxBytes) problems.push(`${name} is ${bytes} bytes, over the ${GATE.maxBytes} gate cap`);
    const buf = readFileSync(path);
    const size = pngSize(buf) ?? jpegSize(buf);
    if (!size) {
      problems.push(`${name} is not a readable PNG or JPEG`);
      continue;
    }
    const longSide = Math.max(size.w, size.h);
    const shortSide = Math.min(size.w, size.h);
    if (longSide > GATE.maxLongSide) problems.push(`${name} long side ${longSide}px over ${GATE.maxLongSide}px gate`);
    if (shortSide < GATE.minShortSide) problems.push(`${name} short side ${shortSide}px under ${GATE.minShortSide}px gate`);
    console.log(`screenshot ${name}: ${size.w}x${size.h}, ${bytes} bytes`);
  }
  return problems;
}

const gateProblems = checkScreenshotGate();
if (gateProblems.length) {
  for (const problem of gateProblems) console.error(`screenshot gate: ${problem}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json: ${Buffer.byteLength(dossier)} bytes`);
} catch (err) {
  if (err instanceof DossierError) console.error(`dossier refused: ${err.message}`);
  else throw err;
  process.exitCode = 1;
}
