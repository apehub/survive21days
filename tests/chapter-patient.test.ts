import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const sides = [['L', 1], ['R', -1]] as const;
const near = (actual: number, expected: number, tolerance = .001) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected} ±${tolerance}`);

async function model(name: 'patient' | 'walker') {
  const bytes = readFileSync(new URL(`../art/review/chapter/${name}.glb`, import.meta.url));
  const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  assert.equal(animations.length, 0, '关节由实时状态控制');
  function joint(key: string) {
    const matches = scene.getObjectsByProperty('name', key);
    assert.equal(matches.length, 1, key);
    const node = matches[0];
    assert.ok(node instanceof Mesh, key);
    return node;
  }
  function bounds(node: Object3D = scene) {
    scene.updateMatrixWorld(true);
    return new Box3().setFromObject(node, true); // Measure actual transformed vertices, not rotated AABBs.
  }
  return { scene, joint, bounds };
}

for (const name of ['patient', 'walker'] as const) {
  test(`诊所 ${name} 独立加载、脚底原点、真实成人比例与零旋转关节`, async () => {
    const { scene, joint, bounds } = await model(name);
    const root = joint(name), torso = joint('torso'), head = joint('head');
    assert.equal(root.parent, scene);
    assert.equal(torso.parent, root);
    assert.equal(head.parent, torso);
    near(root.getWorldPosition(new Vector3()).length(), 0);
    near(torso.position.y, 1);
    near(head.getWorldPosition(new Vector3()).y, 1.51);
    const body = bounds(), face = bounds(head);
    near(body.min.y, 0);
    near(body.max.y, 1.75, .04);
    assert.ok(body.min.x >= -.35 && body.max.x <= .35);
    const heads = body.max.y / (face.max.y - face.min.y);
    assert.ok(heads > 6.8 && heads < 8.5, `头身比 ${heads}`);
    assert.ok(face.max.z > .15 && face.min.z > -.09);
    for (const [side, sign] of sides) {
      const arm = joint('arm' + side), leg = joint('leg' + side);
      assert.equal(leg.parent, root);
      assert.equal(arm.parent, torso);
      near(leg.position.x, sign * .093);
      near(leg.position.y, .9);
      near(arm.position.x, sign * .2);
      near(arm.getWorldPosition(new Vector3()).y, 1.41);
      const foot = bounds(leg);
      near(foot.min.y, 0);
      assert.ok(foot.max.z > .16 && foot.max.z > -foot.min.z, '鞋尖朝 +Z');
    }
    root.traverse(node => {
      assert.ok(node instanceof Mesh);
      near(node.quaternion.w, 1);
      near(node.scale.distanceTo(new Vector3(1, 1, 1)), 0);
      assert.ok(node.geometry.hasAttribute('normal') && node.geometry.hasAttribute('color'));
      assert.ok(node.material instanceof MeshStandardMaterial && node.material.vertexColors);
      assert.equal(node.material, root.material);
      near(node.material.roughness, .85);
    });
  });
}

test('普通感染者抬头、前伸和迈步可分开；弯腰不带动髋部', async () => {
  const { joint, bounds } = await model('walker');
  const torso = joint('torso'), head = joint('head');
  torso.rotation.x = .85;
  head.rotation.x = .32;
  const sleeping = bounds(head);
  head.rotation.x = -.55;
  const lifted = bounds(head);
  const shift = lifted.getCenter(new Vector3()).sub(sleeping.getCenter(new Vector3()));
  assert.ok(shift.y > .06 && shift.z < -.06 && shift.length() > .1, '只转颈时头部向上、向后移');
  torso.rotation.x = .19;
  assert.ok(bounds(head).max.y > sleeping.max.y + .2);
  joint('armL').rotation.x = -1.55;
  assert.ok(bounds(joint('armL')).max.z > .7);
  assert.ok(bounds(joint('armR')).max.z < .3);
  near(bounds(joint('legL')).min.y, 0);
  joint('legL').rotation.x = -.38;
  assert.ok(bounds(joint('legL')).max.z > .45);
  near(bounds(joint('legR')).min.y, 0);
});

test('张伯可平卧在 1.10 × 2.20 米床面，坐地伸腿时手指、鞋跟不穿地', async () => {
  const { scene, joint, bounds } = await model('patient');
  scene.position.set(0, .836, .875);
  scene.rotation.x = -Math.PI / 2;
  const bed = bounds();
  near(bed.min.y, .70);
  assert.ok(bed.min.x > -.55 && bed.max.x < .55 && bed.min.z > -1.1 && bed.max.z < 1.1);
  assert.ok(bounds(joint('head')).max.z < -.6);
  scene.position.set(0, -.79, 0);
  scene.rotation.x = 0;
  for (const [side] of sides) {
    joint('leg' + side).rotation.x = -Math.PI / 2;
    joint('arm' + side).rotation.x = -.5;
  }
  const seated = bounds();
  near(seated.min.y, 0);
  near(seated.max.z, .9);
  assert.ok(seated.max.y < 1 && seated.max.y > .9);
});

test('张伯跨坐：臀底对齐座面、双膝回折、双手搭肩，整人宽度小于南门', async () => {
  const { scene, joint, bounds } = await model('patient');
  scene.position.set(0, .22, -.4);
  joint('torso').rotation.x = .035;
  for (const [side, sign] of sides) {
    const leg = joint('leg' + side), knee = joint('knee' + side);
    const arm = joint('arm' + side), elbow = joint('elbow' + side);
    assert.equal(knee.parent, leg);
    assert.equal(elbow.parent, arm);
    leg.rotation.set(-1.36, sign * .76, 0, 'YXZ');
    knee.rotation.x = 1.6;
    arm.rotation.x = -1.65;
    elbow.rotation.x = .9;
    assert.ok(sign * knee.getWorldPosition(new Vector3()).x > .32);
    assert.ok(bounds(elbow).max.z > .2 && bounds(elbow).min.y > 1.3);
  }
  const seat = joint('patient');
  const pelvis = seat.geometry.boundingBox!.clone().applyMatrix4(seat.matrixWorld);
  near(pelvis.min.y, 1.01);
  const carried = bounds();
  assert.ok(carried.min.y > .45 && carried.max.y < 2);
  assert.ok(carried.max.x - carried.min.x < 1.5);
});
