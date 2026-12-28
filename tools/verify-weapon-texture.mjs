// Run against a local game server with Playwright installed.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
let release;
const delayed=new Promise(done=>{release=done;});
try{
  const page=await browser.newPage({ignoreHTTPSErrors:true,serviceWorkers:'block'});
  await page.route('**/textures/blaster.webp',async route=>{await delayed;await route.continue();});
  await page.goto(process.env.NERF_TEST_URL || 'http://localhost:3000',{waitUntil:'domcontentloaded'});
  const early=await page.evaluate(async()=>{
    const {buildBlaster}=await import('/src/weapons.js');
    window.earlyShell=buildBlaster('blaster').children[0].material;
    return !!earlyShell.map;
  });
  assert.equal(early,false,'Test must create a cold, untextured shell');
  release();
  const loaded=await page.evaluate(async()=>{
    const {sharedTexturesReady}=await import('/src/maps.js');
    await sharedTexturesReady;
    return [window.earlyShell.map?.image?.src,!!window.earlyShell.normalMap];
  });
  assert.match(loaded[0] || '',/\/textures\/blaster\.webp$/,'Already-built gun must gain its orange texture');
  assert.equal(loaded[1],true);
  await page.waitForFunction(()=>window.__game?.()?.player && document.getElementById('maploading').hidden,null,{timeout:120000});
  for (const id of ['arena', 'oldwest', 'canopy', 'olympus']) {
    await page.evaluate(id => __start(id), id);
    await page.waitForFunction(id => __game()?.mapDef?.id === id && maploading.hidden, id, { timeout:120000 });
    const report = await page.evaluate(id => {
      const { pickups, player:p } = __game();
      if (p.vmWeapons.blaster.children[0].material !== earlyShell) throw Error('Lost original shell');
      const models = { ...p.vmWeapons, dual:p.dualBlasterViewmodel };
      const original = new Map();
      const checkModel = (model, template, name) => {
        if (model.children.length !== template.children.length) throw Error(name + ' missing trim');
        model.children.forEach((part, index) => {
          const expected = template.children[index];
          if (part.material !== expected.material || part.geometry !== expected.geometry)
            throw Error(name + ' pickup differs at part ' + index);
          if (part.material) original.set(part, part.material);
        });
      };
      for (const weapon of Object.keys(p.vmWeapons)) {
        pickups.addDrop({ kind:'drop', weapon, pos:p.pos.clone().setY(-1000) });
      }
      let count = 0;
      for (const { mesh, def } of pickups.items) {
        if (def.kind === 'grapple') checkModel(mesh.children[0], p.grappleLauncher, def.kind);
        if (!['dual-blaster','weapon','drop'].includes(def.kind)) continue;
        const weapon = def.kind === 'dual-blaster' ? 'blaster' : def.weapon;
        checkModel(mesh.children[0], p.vmWeapons[weapon], weapon);
        count++;
      }
      const painted = [];
      for (const [name, model] of Object.entries(models)) {
        const parts = model.children.filter(child => child.material?.vertexColors);
        if (parts.length < 2) throw Error('Missing sleeve on ' + name);
        if ((name === 'dual' || name === 'blaster') && !parts.some(part => part.name === 'drum'))
          throw Error('Missing Secret Shot drum');
        for (const part of parts) painted.push([part, part.material]);
      }
      const verify = kind => {
        for (const [part, normal] of painted) {
          if (kind ? !part.material.map?.image?.src.endsWith('/power-' + kind + '.webp') : part.material !== normal)
            throw Error('Incorrect ' + (kind || 'base') + ' finish on ' + (part.name || 'body'));
        }
        for (const [part, material] of original)
          if (part.material !== material) throw Error('Held finish leaked into a pickup');
      };
      if (id === 'olympus') {
        for (const kind of ['gold','silver']) {
          const it = pickups.items.find(item => item.def.kind === kind && item.active);
          p.pos.copy(it.def.pos);
          pickups.update(0, [p]);
          if (it.active || p.damageMult !== (kind === 'gold' ? 3 : 2)) throw Error('Did not collect ' + kind);
          verify(kind);
          p.powerup.timeLeft = .001;
          p.update(.02, () => {});
          verify(null);
          if (p.powerup || p.damageMult !== 1) throw Error('Powerup failed to expire');
        }
      } else {
        p.dualBlaster = true;
        p.showWeaponModel('blaster');
        if (!p.dualBlasterViewmodel.visible) throw Error('Missing offhand');
        for (const kind of ['gold', 'silver', null]) {
          p.setSkin(kind);
          verify(kind);
        }
      }
      return { weapons:Object.keys(p.vmWeapons).length, pickups:count, painted:painted.length };
    }, id);
    console.log(id, report);
  }
  console.log('Delayed texture, floor models, drops, both finishes and restoration passed.');
} finally { release(); await browser.close(); }
