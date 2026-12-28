// Cross the same gate triggers as a player. Only skip the walk across the plaza.
export async function enterAtrium(page) {
  await page.waitForFunction(() => window.__game?.()?.atrium && maploading.hidden);
  if (await page.evaluate(() => __game().paused)) await page.click('#catchtitle');
  await page.waitForFunction(() => !__game().paused && (document.pointerLockElement || !mobilecontrols.hidden));
}

export async function enterPortal(page, id) {
  await enterAtrium(page);
  await page.evaluate(id => {
    const { world:w, player:p } = __game();
    const portal = id === 'multiplayer' ? w.multiplayerPortal : w.portals.find(gate => gate.map === id);
    if (!portal) throw Error('No gate for ' + id);
    const side = Math.abs(portal.x) > 30;
    p.pos.set(portal.x - (side ? Math.sign(portal.x) : 0), portal.y ?? .1,
      portal.z - (side ? 0 : Math.sign(portal.z)));
    p.vel.set(0, 0, 0);
  }, id);
  if (id === 'multiplayer') await page.waitForSelector('#mpName');
  else await page.waitForFunction(id => __game()?.mapDef?.id === id && maploading.hidden && !__game().paused, id);
}
