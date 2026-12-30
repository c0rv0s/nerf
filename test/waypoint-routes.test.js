import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { buildWaypointGraph, findPath, waypointPath, waypointRoutes, wetWaypoints } from '../src/engine.js';

function network() {
  const waypoints = Array.from({length:12}, (_,i) => ({
    pos:new Vector3(i,0,0), manualLinksOnly:true,
  }));
  const edges = [[0,4],[0,1],[4,2],[1,2],[2,3],[3,5],[3,7],[5,8],[7,8],[0,6],[9,10]];
  const manualLinks = edges.map(([a,b]) => [a,0,0,b,0,0]);
  manualLinks.push([8,0,0,9,0,0,'drop'], [6,0,0,8,0,0,true]);
  const world = {waypoints, manualLinks};
  buildWaypointGraph(world);
  return world;
}

function search(wps, start, end, wet) {
  const queue = [[start]], visited = new Set([start]);
  while (queue.length) {
    const path = queue.shift();
    const cur = path.at(-1);
    if (cur === end) return path;
    for (const next of wps[cur].links) {
      if (visited.has(next) || wet?.[next]) continue;
      visited.add(next);
      queue.push([...path, next]);
    }
  }
  return null;
}

test('route trees preserve authored ties, directed drops and disconnected destinations', () => {
  const world = network();
  assert.deepEqual(findPath(world,0,2),[0,4,2]);
  assert.equal(findPath(world,9,8),null);
  for (const flooded of [null, [4,7,6], [8,0,3]]) {
    const wet = flooded && world.waypoints.map((_,i) => flooded.includes(i));
    for (let i=0; i<world.waypoints.length; i++) {
      const tree = waypointRoutes(world,i,wet);
      for (let j=0; j<world.waypoints.length; j++) {
        const path = search(world.waypoints,i,j,wet);
        assert.deepEqual(waypointPath(tree,j),path);
        assert.equal(tree.hops[j], path ? path.length-1 : -1);
      }
    }
  }
});

test('consuming a path, flooding a shortcut and rebuilding the map cannot corrupt future routes', () => {
  const world = network();
  findPath(world,0,2).shift();
  const wet = [];
  wet[4] = true;
  assert.deepEqual(waypointPath(waypointRoutes(world,0,wet),2),[0,1,2]);
  wet[4] = false;
  assert.deepEqual(waypointPath(waypointRoutes(world,0,wet),2),[0,4,2]);
  assert.deepEqual(findPath(world,0,2),[0,4,2]);
  world.manualLinks.unshift([0,0,0,2,0,0]);
  buildWaypointGraph(world);
  assert.deepEqual(findPath(world,0,2),[0,2]);
});

test('a moving breaker blocks only submerged routes behind its front', () => {
  const world = network();
  const wave = {dynamic:true,minX:-1,maxX:0,minZ:-1,maxZ:1,surfaceY:-5,bottomY:-2};
  world.waterZones = [wave];
  buildWaypointGraph(world);
  const open = () => false;
  assert.equal(wetWaypoints(world,open),null);
  wave.surfaceY = .45;
  wave.maxX = 1.5;
  const dryRoute = supported => waypointPath(waypointRoutes(world,0,wetWaypoints(world,supported)),2);
  assert.deepEqual(dryRoute(open),[0,4,2]);
  wave.maxX = 5;
  assert.equal(dryRoute(open),null);
  assert.deepEqual(dryRoute(x => x===1 || x===2),[0,1,2]);
  wave.minX = 3;
  assert.deepEqual(dryRoute(open),[0,1,2]);
  wave.surfaceY = -5;
  assert.deepEqual(dryRoute(open),[0,4,2]);
});

test('a clear sightline over a gap needs an explicit launch route', () => {
  const waypoints=[0,4,10].map(x=>({pos:new Vector3(x,0,0)}));
  const colliders=[[-1,5],[9,11]].map(([a,b])=>({
    type:'box', min:new Vector3(a,-1,-1), max:new Vector3(b,0,1),
  }));
  const world={waypoints,colliders,ramps:[],waypointLinkClearance:.4,waypointRequireFloor:true};
  buildWaypointGraph(world);
  assert.deepEqual(findPath(world,0,1),[0,1]);
  assert.equal(findPath(world,0,2),null);
  world.manualLinks=[[4,0,0,10,0,0,'launch']];
  buildWaypointGraph(world);
  assert.deepEqual(findPath(world,0,2),[0,1,2]);
  assert.equal(waypoints[1].launch,2);
  assert.equal(findPath(world,2,0),null);
  world.manualLinks=[];
  buildWaypointGraph(world);
  assert.equal(waypoints[1].launch,undefined);
});
