import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const bytes = readFileSync(new URL('../art/review/chapter/escort.glb', import.meta.url));
const { scene, animations, parser } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
const point = (node: Object3D) => node.getWorldPosition(new Vector3());
const near = (a: number, b: number, tolerance = .001) => assert.ok(Math.abs(a-b) < tolerance, `${a} ≠ ${b}`);
const people = [
  { id: 'shen', height: 1.704, waist: .97, neck: 1.455, hip: .87, shoulder: 1.347 },
  { id: 'yu', height: 1.798, waist: 1.035, neck: 1.548, hip: .927, shoulder: 1.447 },
] as const;

function joint(name: string, tree: Object3D = scene) {
  const matches = tree.getObjectsByProperty('name', name);
  assert.equal(matches.length, 1, name);
  assert.ok(matches[0] instanceof Mesh, name);
  return matches[0];
}
function bounds(node: Object3D) {
  node.updateWorldMatrix(true, true);
  return new Box3().setFromObject(node, true);
}
function vertices(mesh: Mesh, visit: (p: Vector3) => void) {
  const p = new Vector3(), positions = mesh.geometry.getAttribute('position');
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < positions.count; i++) visit(p.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld));
}

test('队尾同场 GLB 离线加载，两棵树共用一份顶点色材质，无额外挂件或动画', () => {
  assert.deepEqual(scene.children.map(node => node.name).sort(), ['shen', 'yu']);
  assert.equal(animations.length, 0);
  assert.equal(parser.json.nodes.length, 14);
  assert.equal(parser.json.materials.length, 1);
  assert.equal(parser.json.images?.length ?? 0, 0);
  const paint = joint('shen').material;
  assert.ok(paint instanceof MeshStandardMaterial && paint.vertexColors && !paint.map);
  near(paint.roughness, .85);
  near(paint.metalness, 0);
  for (const root of scene.children) root.traverse(node => {
    assert.ok(node instanceof Mesh, node.name);
    assert.equal(node.material, paint);
    const { position, normal, color } = node.geometry.attributes;
    assert.ok(position.count > 0 && normal.count === position.count && color.count === position.count, node.name);
    near(node.quaternion.w, 1);
    near(node.scale.distanceTo(new Vector3(1, 1, 1)), 0);
    vertices(node, p => assert.ok(Math.hypot(p.x, p.z) <= .35, `${node.name} 静站超出通行半径`));
  });
});

for (const { id, height, waist, neck, hip, shoulder } of people) {
  test(`队尾 ${id} 脚底原点、成人比例、鞋尖和腰颈肩髋转轴正确`, () => {
    const root = joint(id), torso = joint(id+'Torso'), head = joint(id+'Head');
    assert.equal(torso.parent, root);
    assert.equal(head.parent, torso);
    near(point(root).length(), 0);
    near(point(torso).y, waist);
    near(point(head).y, neck);
    const body = bounds(root), face = bounds(head);
    near(body.max.y, height, .01);
    const ratio = body.max.y / (face.max.y - face.min.y);
    assert.ok(ratio > 6.8 && ratio < 8.5, `头身比 ${ratio}`);
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
      const leg = joint(id+'Leg'+side), arm = joint(id+'Arm'+side);
      assert.equal(leg.parent, root);
      assert.equal(arm.parent, torso);
      near(point(leg).y, hip);
      near(point(arm).y, shoulder);
      near(sign*point(leg).x, .095, .01);
      near(sign*point(arm).x, .2, .02);
      const foot = bounds(leg);
      near(foot.min.y, 0);
      assert.ok(foot.max.z > .17 && foot.min.z > -.13, '鞋尖应朝向 +Z');
    }
  });
}

test('不看颜色：后髻和前檐方向相反，横包与单侧立壶的轮廓不同', () => {
  const bun = bounds(joint('shenHead')), cap = bounds(joint('yuHead'));
  assert.ok(bun.min.z < -.15 && cap.min.z > -.1);
  assert.ok(cap.max.z > .22 && bun.max.z < .17);
  function luggage(id: string) {
    // Only the items on the back reach this far behind the waist plane.
    const box = new Box3();
    vertices(joint(id+'Torso'), p => { if (p.z < -.19) box.expandByPoint(p); });
    assert.ok(!box.isEmpty());
    return box;
  }
  const bag = luggage('shen'), flask = luggage('yu');
  assert.ok(bag.min.x < -.13 && bag.max.x > .13 && bag.max.y - bag.min.y < .20);
  assert.ok(flask.max.x < 0 && flask.max.y - flask.min.y > .30);
  const arm = joint('yuArmR', scene.clone());
  for (const swing of [.2, .3, .4, .5, .6]) {
    arm.rotation.x = swing;
    vertices(arm, p => {
      if (p.z < -.12 && p.y >= flask.min.y && p.y <= flask.max.y) {
        assert.ok(p.x < flask.min.x, '摆臂时右肘应在保温壶外侧');
      }
    });
  }
});

test('照护与迈步可独立施加，转颈不动肩、弯腰不动脚、另一人不随动', () => {
  const pair = scene.clone();
  const part = (name: string) => joint(name, pair);
  const yu = part('yu'), still = bounds(yu), head = part('shenHead'), left = part('shenArmL');
  part('shenTorso').rotation.x = .24;
  const shoulder = point(left), before = bounds(head);
  head.rotation.y = .65;
  near(point(left).distanceTo(shoulder), 0);
  assert.ok(!before.equals(bounds(head)));
  left.rotation.x = -1.3;
  assert.ok(bounds(left).max.z > .70 && bounds(part('shenArmR')).max.z < .20);
  for (const side of ['L', 'R']) near(bounds(part('shenLeg'+side)).min.y, 0);
  part('shen').position.set(1.2, 0, .6);
  assert.ok(bounds(yu).equals(still));
  part('yuLegL').rotation.x = -.4;
  assert.ok(bounds(part('yuLegL')).max.z > .5);
  near(bounds(part('yuLegR')).min.y, 0);
});
