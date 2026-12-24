import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const bytes = readFileSync(new URL('../art/review/chapter/operator.glb', import.meta.url));
async function load() {
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  return (name: string) => {
    const nodes = scene.getObjectsByProperty('name', name);
    assert.equal(nodes.length, 1, name);
    const node = nodes[0];
    assert.ok(node instanceof Mesh, name);
    return node;
  };
}
const point = (o: Object3D) => o.getWorldPosition(new Vector3());
const bounds = (o: Object3D) => new Box3().setFromObject(o, true);
function near(actual: number, expected: number, tolerance = .001) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} 应接近 ${expected}`);
}

test('七队审查件离线加载，刚性分件、顶点色与灯罩材质完整', async () => {
  const node = await load();
  const children: Record<string, string[]> = {
    operator: ['torso', 'legL', 'legR'], legL: ['kneeL'], legR: ['kneeR'],
    torso: ['head', 'armL', 'armR', 'carryMount'], head: ['beacon'],
    armR: ['rifle', 'pistol', 'blade'], rifle: ['rifleTip'], pistol: ['pistolTip'],
  };
  for (const [parent, names] of Object.entries(children)) {
    for (const name of names) assert.equal(node(name).parent, node(parent), name);
  }
  node('operator').traverse(o => {
    assert.ok(o instanceof Mesh && o.material instanceof MeshStandardMaterial);
    assert.ok(o.material.vertexColors && !o.material.map, o.name);
    const { color, position } = o.geometry.attributes;
    assert.ok(color && position.count > 2 && color.count === position.count, o.name);
    near(o.quaternion.w, 1);
  });
  const glow = node('beacon').material.emissive;
  assert.ok(glow.r > glow.g && glow.g > glow.b && glow.g > .1);
});

test('脚底为原点，身体宽度适配诊所通行，盔灯在前、座垫在背', async () => {
  const node = await load();
  near(point(node('operator')).length(), 0);
  const body = bounds(node('operator'));
  near(body.min.y, 0);
  near(body.max.y, 1.85, .015);
  const width = body.max.x - body.min.x;
  assert.ok(width > .5 && width <= .7);
  for (const side of ['L', 'R']) {
    near(bounds(node('knee' + side)).min.y, 0);
    near(point(node('leg' + side)).y, .91, .015);
  }
  near(point(node('torso')).y, 1.01);
  assert.ok(point(node('armL')).x > 0 && point(node('armR')).x < 0);
  const head = bounds(node('head'));
  assert.ok(head.min.y > 1.45 && point(node('beacon')).z > .2);
  near(head.max.z, bounds(node('beacon')).max.z);
  const seat = node('carryMount');
  near(point(seat).distanceTo(new Vector3(0, 1.01, -.31)), 0);
  near(bounds(seat).max.y, point(seat).y, .005);
  assert.ok(bounds(seat).max.z < -.2);
});

test('三武器同握点且前伸量不同，实测枪口朝 +Z 并随肩腰转动', async () => {
  const node = await load();
  const grip = point(node('rifle'));
  for (const name of ['pistol', 'blade']) near(point(node(name)).distanceTo(grip), 0);
  const pistol = bounds(node('pistol')), rifle = bounds(node('rifle')), blade = bounds(node('blade'));
  assert.ok(pistol.max.z > .5 && pistol.max.z + .1 < blade.max.z && blade.max.z + .2 < rifle.max.z);
  for (const name of ['rifle', 'pistol']) {
    const tip = point(node(name + 'Tip'));
    near(tip.x, grip.x);
    near(tip.z, bounds(node(name)).max.z);
    assert.ok(tip.y > grip.y && tip.z > grip.z);
  }
  const hip = point(node('legL'));
  node('torso').rotation.y = Math.PI / 2;
  near(point(node('rifleTip')).x, rifle.max.z);
  near(point(node('carryMount')).x, -.31);
  near(point(node('legL')).distanceTo(hip), 0);
  const before = point(node('pistolTip'));
  node('armR').rotation.x = .36;
  assert.ok(point(node('pistolTip')).y < before.y - .15);
  near(point(node('carryMount')).x, -.31);
});
