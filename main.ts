/* Sunny Day GP — main.ts
   Entry program for the make.fun racing bounty. It copies the game's
   static files (game/ and screenshots/) into the output directory and
   writes the dossier that the kit's buildDossier produces from them.
   Node 22, standard library only. No network, no installs. */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps
} from './vendor/makefun-game.ts';

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
};

/* Keep the imported limits visible in the build log so a cap change in
   the kit shows up instead of failing silently. */
function logKitLimits(): void {
  console.log(
    'kit limits: dossier_max_bytes=' + DOSSIER_MAX_BYTES +
    ' dossier_max_images=' + DOSSIER_MAX_IMAGES +
    ' game_path_max_bytes=' + GAME_PATH_MAX_BYTES +
    ' index_html_max_bytes=' + INDEX_HTML_MAX_BYTES
  );
}

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true, dereference: false });
}

/* Walk the output tree and name every refusal in plain words, so a
   failed build says exactly what to fix. */
function diagnose(outDir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(outDir, 'game');
  const shotsDir = join(outDir, 'screenshots');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    problems.push('missing game/ directory in output');
    return problems;
  }
  const indexHtml = join(gameDir, 'index.html');
  if (!existsSync(indexHtml)) problems.push('missing game/index.html');
  else if (statSync(indexHtml).size > INDEX_HTML_MAX_BYTES) {
    problems.push('game/index.html is ' + statSync(indexHtml).size + ' bytes, over the ' + INDEX_HTML_MAX_BYTES + ' cap');
  }
  let count = 0;
  let bytes = 0;
  const walk = (dir: string, rel: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const relPath = rel ? rel + '/' + name : name;
      const st = statSync(full);
      if (st.isSymbolicLink()) { problems.push('symlink found: game/' + relPath); continue; }
      count += 1;
      if (st.isDirectory()) { walk(full, relPath); continue; }
      bytes += st.size;
      if (Buffer.byteLength(relPath, 'utf8') > GAME_PATH_MAX_BYTES) {
        problems.push('path too long: game/' + relPath);
      }
    }
  };
  walk(gameDir, '');
  if (count > CAPS.game_max_files!) problems.push('game/ holds ' + count + ' entries, over the ' + CAPS.game_max_files + ' cap');
  if (bytes > CAPS.game_max_bytes!) problems.push('game/ is ' + bytes + ' bytes, over the ' + CAPS.game_max_bytes + ' cap');
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    problems.push('missing screenshots/ directory in output');
    return problems;
  }
  const shots = readdirSync(shotsDir)
    .filter((n) => !n.startsWith('.'))
    .sort();
  const shotMax = CAPS.screenshots ? CAPS.screenshots.max : 4;
  const shotMaxBytes = CAPS.screenshots ? CAPS.screenshots.max_bytes : 262144;
  if (shots.length < 3 || shots.length > shotMax) {
    problems.push('screenshots/ holds ' + shots.length + ' images, need 3 or ' + shotMax);
  }
  for (const name of shots) {
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(name) || name.startsWith('-')) {
      problems.push('bad screenshot name: ' + name);
    }
    const full = join(shotsDir, name);
    const st = statSync(full);
    if (!st.isFile()) { problems.push('screenshot is not a regular file: ' + name); continue; }
    if (st.size > shotMaxBytes) problems.push('screenshot too big: ' + name + ' is ' + st.size + ' bytes');
    const head = readFileSync(full).subarray(0, 8);
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push('screenshot is neither PNG nor JPEG: ' + name);
  }
  return problems;
}

function main(): void {
  logKitLimits();
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
  const repoRoot = resolve(import.meta.dirname);
  mkdirSync(outDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
  try {
    const dossier = buildDossier(outDir, CAPS);
    writeFileSync(join(outDir, 'dossier.json'), dossier);
    console.log('wrote dossier.json (' + dossier.byteLength + ' bytes) to ' + outDir);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('buildDossier refused the entry: ' + err.message);
      if (err.limit) console.error('limit: ' + err.limit);
    } else {
      console.error('buildDossier failed: ' + (err instanceof Error ? err.message : String(err)));
    }
    const problems = diagnose(outDir);
    if (problems.length > 0) {
      console.error('diagnosis:');
      for (const p of problems) console.error('  - ' + p);
    } else {
      console.error('diagnosis: no problems found by the local walk; see the error above.');
    }
    process.exit(1);
  }
}

main();
