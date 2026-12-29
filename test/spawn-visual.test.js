import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { prismUp, spawnHeading, spawnRisk } from '../src/engine.js';

import { openingView, showSpawnedMesh } from '../src/spawn-visual.js';

test('Prism keeps a runner on a beam but resets their gravity on a wall spawn', () => {
  const world = { colliders: [
    {type:'box', min:new Vector3(-25,0,-24), max:new Vector3(-24,48,24)},
    {type:'box', min:new Vector3(-24,22,-2), max:new Vector3(24,26,2)},
  ] };
  const point = new Vector3(-23.4,28,0), up = new Vector3(0,1,0);
  assert.deepEqual(prismUp(world,point,up),up);
  assert.deepEqual(prismUp(world,point),new Vector3(1,0,0));
  assert.equal(prismUp(world,new Vector3(0,2,0),null,1.1),null);
});

test('a first visit can open on the bridge tower without moving the bridge start', () => {
  const bridge = new Vector3(40,.1,0), tower = new Vector3(40,11.1,0);
  const starts = [tower, bridge];
  assert.equal(openingView('fortress', starts).pos, tower);
  assert.ok(openingView('fortress', starts).pitch < 0);
  assert.equal(openingView('city', starts), null);
  assert.deepEqual(starts, [tower, bridge]);
});

test('respawns favor cover over close battles and still separate teammates', () => {
  const player = { team: 'red', height: 1.8 };
  const enemy = { team:'blue', alive:true, height:1.8, pos:new Vector3() };
  const cover = { type:'box', min:new Vector3(-2,0,5), max:new Vector3(2,3,6) };
  const world = { colliders:[cover], ramps:[] };
  const risk = (x,z) => spawnRisk(new Vector3(x,0,z), player, [player,enemy], world);
  assert.ok(risk(15,0) > risk(0,15));
  assert.ok(risk(4,0) > risk(15,0));
  assert.equal(risk(40,0), 0);
  enemy.team = player.team;
  assert.equal(risk(15,0), 0);
  assert.ok(risk(4,0) > 0);
  enemy.alive = false;
  assert.equal(risk(4,0), 0);
});

test('spawn visuals move to the new position before becoming visible', () => {
  const events = [];
  const mesh = {
    _visible: false,
    position: {
      copy(position) {
        events.push(`position:${position.x},${position.y},${position.z}`);
      },
    },
    set visible(value) {
      events.push(`visible:${value}`);
      this._visible = value;
    },
    get visible() {
      return this._visible;
    },
  };

  showSpawnedMesh(mesh, { x: 12, y: 0.1, z: -8 });

  assert.deepEqual(events, ['position:12,0.1,-8', 'visible:true']);
  assert.equal(mesh.visible, true);
});

test('spawn visuals can synchronize a hidden authoritative state', () => {
  const mesh = {
    visible: true,
    position: { copy(position) { this.value = position; } },
  };
  const position = { x: -4, y: 2, z: 9 };

  showSpawnedMesh(mesh, position, false);

  assert.equal(mesh.position.value, position);
  assert.equal(mesh.visible, false);
});

test('spawn angles favor open lanes and retain center aim in open space', () => {
  const wall = { type: 'box', min: new Vector3(-6,0,1), max: new Vector3(6,5,2) };
  const world = { colliders: [wall], ramps: [] };
  assert.equal(spawnHeading(new Vector3(0,0,22),1.6,world), 0);
  const angle = spawnHeading(new Vector3(0,0,4),1.6,world);
  assert.ok(Math.abs(Math.sin(angle)) > .9 && Math.cos(angle) < .001, 'faces the open lane');
  world.startHeading = () => -Math.PI/2;
  assert.equal(spawnHeading(new Vector3(0,0,4),1.6,world), -Math.PI/2);
});
