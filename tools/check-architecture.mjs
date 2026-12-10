#!/usr/bin/env node
// Deterministic static analysis, import-boundary, and dead-export checker.
// Zero dependencies, fast (<300 ms), designed to catch architecture drift
// and broken modules before runtime.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const PURE_MODULES = new Set([
  'src/network-sync.js',
  'src/net-codec.js',
  'src/multiplayer-session.js',
  'src/map-rules.js',
  'src/combat.js',
  'src/bot-strategy.js',
  'src/water-movement.js',
  'src/toad-effects.js',
  'src/triangle-ray-grid.js',
  'src/weapon-cadence.js',
  'src/orrery-motion.js',
  'src/bloom-seams.js',
  'src/vr-input.js',
  'src/spawn-visual.js',
]);

const SERVER_FORBIDDEN_IMPORTS = new Set([
  'three',
  'src/main.js',
  'src/maps.js',
  'src/hud.js',
  'src/audio.js',
  'src/multiplayer.js',
  'src/vr.js',
  'src/vr-ui.js',
  'src/player.js',
  'src/weapons.js',
]);

function walkJs(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('.') || entry === 'node_modules' || entry === 'blender') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkJs(full));
    else if (['.js', '.mjs'].includes(extname(full))) out.push(full);
  }
  return out;
}

function stripCommentsAndStrings(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');
}

function extractImports(src) {
  const specs = [];
  const re = /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src))) specs.push(m[1]);
  return specs;
}

function extractNamedExports(src) {
  const names = [];
  const clean = stripCommentsAndStrings(src);
  const declRe = /\bexport\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g;
  let m;
  while ((m = declRe.exec(clean))) names.push(m[1]);
  const listRe = /\bexport\s*\{([^}]+)\}(?!\s*from)/g;
  while ((m = listRe.exec(clean))) {
    for (const part of m[1].split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const asMatch = /\bas\s+([A-Za-z_$][\w$]*)$/.exec(trimmed);
      names.push(asMatch ? asMatch[1] : trimmed.split(/\s+/)[0]);
    }
  }
  return [...new Set(names)];
}

const files = [
  ...walkJs(join(ROOT, 'src')),
  ...walkJs(join(ROOT, 'server')),
  ...walkJs(join(ROOT, 'test')),
  ...walkJs(join(ROOT, 'tools')),
];

const errors = [];
const warnings = [];
const contents = new Map();

for (const file of files) {
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  const text = readFileSync(file, 'utf8');
  contents.set(rel, text);

  // 1. Parse / syntax check
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`Syntax error in ${rel}: ${err.stderr?.toString().trim() || err.message}`);
  }

  const clean = stripCommentsAndStrings(text);
  const imports = extractImports(clean);

  // 2. Broken relative import check
  for (const spec of imports) {
    if (!spec.startsWith('.')) continue;
    const target = resolve(dirname(file), spec);
    if (!existsSync(target)) {
      errors.push(`Broken import in ${rel}: '${spec}' does not resolve to an existing file`);
    }
  }

  // 3. Pure simulation/protocol module boundaries
  if (PURE_MODULES.has(rel)) {
    for (const spec of imports) {
      if (spec === 'three' || spec.startsWith('three/')) {
        errors.push(`Boundary violation in ${rel}: pure module must not import '${spec}'`);
      }
    }
    for (const forbidden of [/\bwindow\./, /\bdocument\./, /\blocalStorage\b/]) {
      if (forbidden.test(clean)) {
        errors.push(`Boundary violation in ${rel}: pure module references browser global ${forbidden}`);
      }
    }
  }

  // 4. Server import boundaries
  if (rel.startsWith('server/')) {
    for (const spec of imports) {
      if (spec === 'three' || spec.startsWith('three/')) {
        errors.push(`Boundary violation in ${rel}: server must not import '${spec}'`);
      }
      if (spec.startsWith('.')) {
        const resolvedRel = relative(ROOT, resolve(dirname(file), spec)).replaceAll('\\', '/');
        if (SERVER_FORBIDDEN_IMPORTS.has(resolvedRel)) {
          errors.push(`Boundary violation in ${rel}: server must not import browser module '${resolvedRel}'`);
        }
      }
    }
  }
}

// 5. Unused-export detection across src/
const allSearchableTexts = [...contents.entries()];
const indexHtml = join(ROOT, 'index.html');
if (existsSync(indexHtml)) {
  allSearchableTexts.push(['index.html', readFileSync(indexHtml, 'utf8')]);
}

for (const [rel, text] of contents.entries()) {
  if (!rel.startsWith('src/') || rel === 'src/main.js') continue;
  const exports = extractNamedExports(text);
  for (const sym of exports) {
    const tokenRe = new RegExp(`\\b${sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    let usedElsewhere = false;
    for (const [otherRel, otherText] of allSearchableTexts) {
      if (otherRel === rel) continue;
      if (tokenRe.test(otherText)) {
        usedElsewhere = true;
        break;
      }
    }
    if (!usedElsewhere) {
      warnings.push(`Unused export in ${rel}: '${sym}'`);
    }
  }
}

const strictUnused = process.argv.includes('--strict-unused');
if (strictUnused) errors.push(...warnings);

console.log(`Checked ${files.length} JS/MJS files (${PURE_MODULES.size} pure-boundary modules).`);
if (warnings.length) {
  console.log(`\nUnused exports (${warnings.length}):`);
  for (const w of warnings) console.log(`  - ${w}`);
}
if (errors.length) {
  console.error(`\nArchitecture check FAILED (${errors.length} error${errors.length === 1 ? '' : 's'}):`);
  for (const e of errors) console.error(`  ✖ ${e}`);
  process.exit(1);
}
console.log('✔ Architecture, syntax, and import-boundary checks passed.');
