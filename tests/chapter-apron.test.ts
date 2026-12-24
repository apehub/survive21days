import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Raycaster, Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {apronPoints, clinicPass, clinicPath, clinicPoints, clinicSight, thresholds, type Doors, type Point} from '../src/chapter/clinic';

const {landing, crate, aircraft, rally, step} = apronPoints;
const {street, porch, south, bedside} = clinicPoints;
const shut = {front: false, rear: false, apron: true};
const front = {...shut, front: true}, rear = {...shut, rear: true};
const stance = {x: 4.98, z: 20};

function walk(a: Point, b: Point, doors: Doors) {
  const path = clinicPath(a, b, doors);
  assert.deepEqual(path.at(-1), b);
  for (const p of path) {
    assert.ok(clinicSight(a, p, doors));
    assert.ok(clinicPass(a, p, doors));
    a = p;
  }
  return path;
}

test('未启用机坪时保留旧南界及双门路径；启用时南街无缝接到河堤，身体不能越界', () => {
  for (const gates of [{front: true, rear: false}, {front: false, rear: true}]) {
    const original = clinicPath(south, bedside, gates);
    assert.equal(original.length, gates.front ? 4 : 8);
    for (const doors of [gates, {...gates, apron: false}]) {
      assert.deepEqual(clinicPath(south, bedside, doors), original);
      assert.ok(clinicPass(street, {x: 0, z: 11.65}, doors));
      assert.ok(!clinicPass(street, {x: 0, z: 11.66}, doors));
      assert.ok(!clinicSight(street, landing, doors));
      assert.deepEqual(clinicPath(landing, street, doors), []);
    }
    assert.deepEqual(clinicPath(south, bedside, {...gates, apron: true}), original);
  }
  assert.deepEqual(walk(landing, porch, shut), [porch]);
  assert.ok(clinicPass(street, {x: 0, z: 27.65}, shut));
  assert.ok(!clinicPass(street, {x: 0, z: 27.66}, shut));
  assert.ok(clinicSight(street, {x: 0, z: 28}, shut));
  for (const p of [{x: 0, z: 28.01}, {x: -12.01, z: 19}, {x: 12.01, z: 19}, {x: 0, z: -12.01}]) {
    assert.ok(!clinicSight(p, p, shut));
    assert.deepEqual(clinicPath(landing, p, shut), []);
  }
});

test('机坪不增加诊所门；病床到集结点仍受两扇门、隔墙及厢车约束', () => {
  assert.deepEqual(Object.keys(thresholds), ['front', 'rear']);
  assert.deepEqual(clinicPath(bedside, rally, shut), []);
  const lobby = {x: 0, z: 3.5};
  assert.ok(!clinicSight(lobby, street, rear));
  assert.ok(clinicPass(lobby, street, front));
  assert.ok(!clinicSight(bedside, rally, front));
  assert.ok(!clinicSight(porch, {x: 10, z: 14}, front));
  assert.ok(walk(bedside, rally, front).every(p => p.z > bedside.z));
  assert.ok(walk(bedside, rally, rear).some(p => p.z < -5));
});

test('机身和箱体遮挡视线与直行，寻路能绕过箱角、机头和机尾', () => {
  for (const p of [aircraft, crate, {x: 5.45, z: 16.7}, {x: 7.55, z: 26.25},
    {x: -10.5, z: 20.6}, {x: -9.5, z: 21.4}]) {
    assert.ok(!clinicSight(p, p, shut));
    assert.deepEqual(clinicPath(landing, p, shut), []);
  }
  for (const [a, b] of [[{x: -11.5, z: 21}, {x: -8, z: 21}], [{x: 8.5, z: 20}, rally],
    [{x: 8.5, z: 25}, {x: 4.35, z: 25}]]) {
    assert.ok(!clinicSight(a, b, shut));
    assert.ok(!clinicPass(a, b, shut));
    const path = walk(a, b, shut);
    if (a.x < 0) assert.ok(path.some(p => Math.abs(p.z - crate.z) > .75));
    else if (a.z === 20) assert.ok(path.some(p => p.z < 16.35));
    else assert.ok(path.some(p => p.z > 26.6 && p.z <= 27.65));
  }
});

test('斜擦机身西北角射线通过，半径 0.35 米须绕；踏板可见但身体只到踏板外', () => {
  const a = {x: 4.85, z: 16.95}, b = {x: 5.7, z: 16.1};
  assert.ok(clinicSight(a, b, shut));
  assert.ok(clinicPass(a, b, shut, .2));
  assert.ok(!clinicPass(a, b, shut));
  assert.ok(walk(a, b, shut).length > 1);
  assert.deepEqual(walk(rally, stance, shut), [stance]);
  assert.ok(Math.hypot(step.x - stance.x, step.z - stance.z) < .43);
  assert.ok(clinicSight(stance, step, shut));
  assert.ok(!clinicPass(stance, step, shut));
  assert.deepEqual(clinicPath(rally, step, shut), []);
});

test('空运实模绕 Y 轴旋转 π 后机尾朝南、活动舱门朝西，踏板投影对准门外', async () => {
  const bytes = Uint8Array.from(readFileSync(new URL('../art/review/flight/flight.glb', import.meta.url)));
  const {scene} = await new GLTFLoader().parseAsync(bytes.buffer, '');
  const hull = scene.getObjectByName('transport')!;
  hull.position.set(aircraft.x, 0, aircraft.z);
  hull.rotation.y = Math.PI;
  const hatch = hull.getObjectByName('hatch')!.getWorldPosition(new Vector3());
  assert.ok(hull.getObjectByName('tailRotor')!.getWorldPosition(new Vector3()).z > aircraft.z);
  assert.ok(step.x < hatch.x && hatch.x < aircraft.x);
  assert.ok(Math.hypot(step.x - hatch.x, step.z - hatch.z) < .28);
  const below = (p: Point) => new Raycaster(new Vector3(p.x, 1, p.z), new Vector3(0, -1, 0), 0, 1)
    .intersectObject(hull, false);
  assert.ok(below(step).some(hit => hit.point.y > .5));
  assert.equal(below(stance).length, 0);
});
