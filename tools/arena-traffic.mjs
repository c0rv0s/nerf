// Sample real solo matches with the human spectating. Use the same seeds for comparisons.
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { LOBBY_MAPS } from '../src/map-rules.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.NERF_TEST_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
const output = process.env.NERF_CAPTURE_DIR;
if (output) await mkdir(output, { recursive:true });
const seconds = Number(process.env.NERF_TEST_SECONDS || 120);
assert.ok(seconds >= 5 && seconds < 300);
const mode = process.env.NERF_TEST_MODE || 'ffa';
assert.ok(['ffa','tdm'].includes(mode));
const seeds = (process.env.NERF_SEEDS || '227').split(',').map(Number);
assert.ok(seeds.every(Number.isSafeInteger) && new Set(seeds).size===seeds.length);
const ids = process.argv.length > 2 ? process.argv.slice(2) : LOBBY_MAPS.map(m=>m.id);
const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio','--ignore-gpu-blocklist'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport:{width:800,height:450}, serviceWorkers:'block' });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base.href, {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.__game?.()?.player && maploading.hidden);
  for (const id of ids) for (const seed of seeds) {
    assert.ok(LOBBY_MAPS.some(m=>m.id===id));
    await page.evaluate(([id, seed, mode]) => {
      Math.random = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
      return __start(id,mode);
    },[id,seed,mode]);
    await page.waitForFunction(id=>__game()?.mapDef?.id===id && maploading.hidden,id);
    const result = await page.evaluate(seconds=>{
      const g = __game(), w = g.world;
      g.paused = true;
      g.player.alive = false;
      const bots = g.characters.filter(c=>!c.isPlayer);
      const round = n => Math.round(n*10)/10;
      const xyz = v => v.toArray().map(round);
      const samples=[], contacts=[], histories=bots.map(()=>[]);
      const sinceSpawn = bots.map(()=>0);
      const shots = new Set();
      const fire = g.projectiles.fire.bind(g.projectiles);
      g.projectiles.fire = (owner,...args) => {
        shots.add(owner);
        return fire(owner,...args);
      };
      const interval = .496;
      for (let t=interval; t<=seconds; t+=interval) {
        shots.clear();
        __step(interval);
        bots.forEach((b,i)=>{
          const history = histories[i];
          if (!b.alive) {
            history.length=0;
            sinceSpawn[i]=0;
            return;
          }
          if (sinceSpawn[i]!==null) {
            sinceSpawn[i]+=interval;
            if (shots.has(b)) {
              contacts.push(round(sinceSpawn[i]));
              sinceSpawn[i]=null;
            }
          }
          history.push({pos:b.pos.clone(), fired:shots.has(b)});
          if (history.length>13) history.shift();
          const stalled = history.length===13 && history.every(h=>!h.fired && h.pos.distanceToSquared(b.pos)<9);
          samples.push([round(t),i,...xyz(b.pos),+shots.has(b),+stalled,b.shopping?.def.kind||'',+(!!b.grind)]);
        });
      }
      return { samples, contacts, kills:bots.reduce((s,b)=>s+b.kills,0),
        deaths:bots.reduce((s,b)=>s+b.deaths,0), waypoints:w.waypoints.map(n=>xyz(n.pos)),
        pickups:w.pickups.map(p=>[...xyz(p.pos),p.kind,p.weapon]) };
    },seconds);
    assert.deepEqual(errors,[]);
    if (output) await writeFile(output+'/'+id+'-'+seed+'.json', JSON.stringify({mode,seconds,...result}));
    const {samples,waypoints,contacts,kills,deaths} = result;
    const axis = i => {
      const coords=waypoints.map(v=>v[i]), low=Math.min(...coords), high=Math.max(...coords);
      return v=>Math.min(5,Math.max(0,Math.floor((v-low)*6/Math.max(1,high-low))));
    };
    const x=axis(0), z=axis(2), cell=(a,b)=>x(a)+z(b)*6;
    const cells=new Set(waypoints.map(p=>cell(p[0],p[2])));
    const busy = rows => {
      const counts = new Array(36).fill(0);
      for (const r of rows) counts[cell(r[2],r[4])]++;
      const visited = [...cells].filter(i=>counts[i]>0).length;
      const [a,b] = counts.sort((a,b)=>b-a);
      return {top2:rows.length ? Math.round((a+b)*100/rows.length) : null, visited:visited+'/'+cells.size};
    };
    const firing=samples.filter(r=>r[5]);
    contacts.sort((a,b)=>a-b);
    console.log(id,seed,JSON.stringify({kills,deaths, firstShot:contacts[contacts.length>>1],
      occupied:busy(samples), firing:busy(firing), volleys:firing.length,
      stalled:+(100*samples.filter(r=>r[6]).length/samples.length).toFixed(1),
      grinding:samples.filter(r=>r[8]).length}));
  }
} finally { await browser.close(); }
