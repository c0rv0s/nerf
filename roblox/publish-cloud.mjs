#!/usr/bin/env node
/**
 * Publishes `roblox/FoamArenaBlast.rbxl` directly to Roblox using the official
 * Open Cloud Place Publishing API.
 *
 * Reads ROBLOX_API_KEY, ROBLOX_UNIVERSE_ID, and ROBLOX_PLACE_ID from the
 * environment or gitignored `.env.local` in the repo root.
 *
 * Usage:
 *   rojo build roblox/default.project.json -o roblox/FoamArenaBlast.rbxl
 *   node roblox/publish-cloud.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const BIN_FILE = path.join(__dirname, 'FoamArenaBlast.rbxl');
const XML_FILE = path.join(__dirname, 'FoamArenaBlast.rbxlx');

function loadEnvLocal() {
  const out = {};
  const envPath = path.join(ROOT_DIR, '.env.local');
  if (!fs.existsSync(envPath)) return out;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    out[key] = val;
  }
  return out;
}

const fileEnv = loadEnvLocal();
const apiKey = (process.env.ROBLOX_API_KEY || fileEnv.ROBLOX_API_KEY || '').trim();
const universeId = (process.env.ROBLOX_UNIVERSE_ID || fileEnv.ROBLOX_UNIVERSE_ID || '').trim();
const placeId = (process.env.ROBLOX_PLACE_ID || fileEnv.ROBLOX_PLACE_ID || '').trim();

if (!apiKey || !universeId || !placeId) {
  console.error(
    'Missing Roblox Open Cloud config! Set ROBLOX_API_KEY, ROBLOX_UNIVERSE_ID, and ROBLOX_PLACE_ID in .env.local or env.'
  );
  process.exit(1);
}

const useBinary = fs.existsSync(BIN_FILE);
const placeFile = useBinary ? BIN_FILE : XML_FILE;
const contentType = useBinary ? 'application/octet-stream' : 'application/xml';

if (!fs.existsSync(placeFile)) {
  console.error(`Missing ${placeFile}. Run: rojo build roblox/default.project.json -o roblox/FoamArenaBlast.rbxl`);
  process.exit(1);
}

const payload = fs.readFileSync(placeFile);
const url = `https://apis.roblox.com/universes/v1/${universeId}/places/${placeId}/versions?versionType=Published`;

console.log(
  `Uploading ${(payload.length / 1024).toFixed(1)} KB (${path.basename(placeFile)}, ${contentType}) to Universe ${universeId} / Place ${placeId}...`
);

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'x-api-key': apiKey,
    'Content-Type': contentType,
  },
  body: payload,
});

const text = await res.text();
if (!res.ok) {
  console.error(`Publish failed (HTTP ${res.status}): ${text}`);
  process.exit(1);
}

console.log(`Published successfully! ${text}`);
