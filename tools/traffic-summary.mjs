// Compare matching arena-traffic captures on a common horizontal grid.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const [before, after, ...ids] = process.argv.slice(2);
assert.ok(before && after, 'Usage: node tools/traffic-summary.mjs BEFORE AFTER [MAP...]');

async function captures(dir) {
  const entries = (await readdir(dir)).filter(name => {
    const id = /^([a-z0-9]+)--?\d+\.json$/.exec(name)?.[1];
    return id && (!ids.length || ids.includes(id));
  });
  return entries.sort();
}

const files = await captures(before);
assert.ok(files.length, 'No traffic captures');
assert.deepEqual(await captures(after), files, 'Use the same maps and seeds');
const maps = new Map();
for (const file of files) {
  const id = file.split('-')[0];
  if (!maps.has(id)) maps.set(id, []);
  maps.get(id).push(file);
}
for (const id of ids) assert.ok(maps.has(id), 'Missing map '+id);

function axis(runs, i) {
  let low = Infinity, high = -Infinity;
  for (const { waypoints } of runs) for (const p of waypoints) {
    low = Math.min(low,p[i]);
    high = Math.max(high,p[i]);
  }
  const size = Math.max(1,high-low);
  return v => Math.min(5,Math.max(0,Math.floor((v-low)*6/size)));
}

function summary(runs, col, row) {
  const fire = Array(36).fill(0), movement = fire.slice();
  let shots = 0, still = 0, count = 0, kills = 0;
  for (const run of runs) {
    kills += run.kills;
    for (const [,,x,,z,fired,stalled] of run.samples) {
      const cell = col(x)+6*row(z);
      movement[cell]++;
      fire[cell] += fired;
      shots += fired;
      still += stalled;
      count++;
    }
  }
  assert.ok(count, 'No active bots');
  const pct = (n,d) => d ? (100*n/d).toFixed(1)+'%' : '—';
  const busiest = cells => {
    const [first, second] = cells.sort((a,b)=>b-a);
    return first + second;
  };
  return {
    'Top 2 firing':pct(busiest(fire),shots), 'Top 2 positions':pct(busiest(movement),count),
    'Quiet & still':pct(still,count), 'KOs/run':(kills/runs.length).toFixed(1),
  };
}

const rows = [];
for (const [arena, names] of maps) {
  const read = dir => Promise.all(names.map(async name => JSON.parse(await readFile(join(dir,name),'utf8'))));
  const a = await read(before), b = await read(after);
  const runs = a.concat(b);
  const mode = a[0].mode || 'ffa';
  assert.ok(runs.every(r => (r.mode || 'ffa')===mode && (r.seconds ?? 120)===(a[0].seconds ?? 120)),
    'Match the mode and duration for '+arena);
  const col = axis(runs,0), row = axis(runs,2);
  const prev = summary(a,col,row), now = summary(b,col,row);
  const change = { arena, mode, runs:names.length };
  for (const key in prev) change[key] = prev[key]+' → '+now[key];
  rows.push(change);
}
console.table(rows);
