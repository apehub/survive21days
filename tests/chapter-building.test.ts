import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3, Matrix4, Mesh, MeshStandardMaterial, Raycaster, Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clinicLight, clinicSight} from '../src/chapter/clinic';

const bytes = Uint8Array.from(readFileSync(new URL('../art/review/chapter/clinic.glb', import.meta.url)));
const {scene} = await new GLTFLoader().parseAsync(bytes.buffer, '');
scene.updateMatrixWorld(true);
const names = ['street', 'floor', 'roof', 'front', 'rear', 'wallSouth', 'wallNorth', 'wallEast', 'wallWest',
  'divider', 'cabinet', 'bench', 'bed', 'van'];
const openings = {wallSouth: 0, wallNorth: 3, divider: -1.9};
const near = (n: number, target: number) => assert.ok(Math.abs(n - target) < 1e-5, `${n} ≠ ${target}`);

function node(name: string) {
  const object = scene.getObjectByName(name);
  assert.ok(object instanceof Mesh, name);
  return object;
}

function above(name: string, x: number, z: number) {
  return new Raycaster(new Vector3(x, 8, z), new Vector3(0, -1, 0)).intersectObject(node(name))[0];
}

test('诊所合场可离线加载：独立同原点网格、共享绘色、地坪和卧姿床面', () => {
  assert.deepEqual(scene.children.map(m => m.name).sort(), [...names].sort());
  for (const name of names) {
    const m = node(name);
    assert.equal(m.parent, scene);
    assert.ok(m.matrixWorld.equals(new Matrix4()), name);
    assert.ok(m.material instanceof MeshStandardMaterial && m.material.vertexColors && !m.material.map);
    assert.equal(m.material, node('street').material);
    for (const key of ['normal', 'color', 'position']) assert.ok(m.geometry.hasAttribute(key), name);
  }
  const box = new Box3().setFromObject(scene, true);
  assert.deepEqual([box.min.x, box.min.z, box.max.x, box.max.z], [-12, -12, 12, 12]);
  assert.ok(box.max.y < 4.6 && box.min.y >= -.02);
  const floor = new Box3().setFromObject(node('floor'), true);
  assert.deepEqual([floor.min.x, floor.min.z, floor.max.x, floor.max.z], [-6, -5, 6, 5]);
  for (const name of ['floor', 'street']) assert.ok(new Box3().setFromObject(node(name), true).max.y < .01);
  near(above('floor', 0, 0).point.y, 0);
  near(above('bed', 4.35, -1.1).point.y, .7);
});

// Split actual indexed triangles at the centre of each opening; a panel across a gap must fail,
// even if the complete wall's bounding box still looks correct.
function footprint(name: string) {
  const mesh = node(name);
  if (!(name in openings)) return [new Box3().setFromObject(mesh, true)];
  const x = openings[name as keyof typeof openings];
  const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex()!;
  const halves = [new Box3(), new Box3()];
  for (let i = 0; i < index.count; i += 3) {
    const tri = [0, 1, 2].map(j => new Vector3().fromBufferAttribute(p, index.getX(i+j)));
    const side = tri[0].x < x ? 0 : 1;
    for (const v of tri) {
      assert.ok(side ? v.x > x : v.x < x, `${name} 横跨开口`);
      halves[side].expandByPoint(v);
    }
  }
  return halves;
}

// Merge float32 rounding of shared edges before sampling the interval between them.
// Probe either side as well so a 1 mm change to a wall or prop is observable.
function samples(boxes: Box3[], axis: 'x' | 'z') {
  const coords = boxes.flatMap(b => [b.min[axis], b.max[axis]]).map(x => Math.round(x * 1e5) / 1e5);
  const edges = [...new Set(coords)].sort((a, b) => a - b);
  return edges.flatMap((edge, i) => [edge - .0005, edge + .0005, ((edges[i - 1] ?? -12) + edge)/2]);
}

test('独立门扇、墙段、隔断、候诊凳、药柜、床与厢车：四种门态的实测投影匹配 clinicSight', () => {
  const solids = names.filter(n => !['roof', 'street', 'floor'].includes(n)).flatMap(name =>
    footprint(name).map(box => ({name, box})));
  assert.equal(solids.length, 14);
  const boxes = solids.map(s => s.box);
  for (const box of boxes) near(box.min.y, 0);
  const xs = samples(boxes, 'x'), zs = samples(boxes, 'z');
  for (const front of [false, true]) for (const rear of [false, true]) {
    const active = solids.filter(s => !(s.name === 'front' && front || s.name === 'rear' && rear));
    for (const x of xs) for (const z of zs) {
      const blocked = active.some(({box: b}) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z);
      assert.equal(!blocked, clinicSight({x, z}, {x, z}, {front, rear}), `(${x},${z}) front=${front} rear=${rear}`);
    }
  }
});

test('实穿门洞：抬枪高度不碰隐形横梁，开关只移走单扇，南北门和内隔断净宽独立', () => {
  for (const [wall, door, x, z, width] of [['wallSouth', 'front', 0, 4.9, 1.5],
    ['wallNorth', 'rear', 3, -4.9, 2], ['divider', null, -1.9, .8, 2.2]] as const) {
    const [west, east] = footprint(wall);
    near(east.min.x - west.max.x, width);
    near((west.max.x + east.min.x)/2, x);
    const frame = [node(wall), node('roof')];
    for (const dx of [0, width/2-.005, -width/2+.005]) {
      for (const y of [.25, 1.48, 2.2]) {
        const ray = new Raycaster(new Vector3(x+dx, y, z+.25), new Vector3(0, 0, -1), 0, .5);
        assert.equal(ray.intersectObjects(frame).length, 0, wall);
        if (door) assert.ok(ray.intersectObject(node(door)).length, door);
      }
    }
  }
  for (const name of ['wallSouth', 'divider', 'cabinet']) {
    const low = node(name).clone();
    low.scale.y = .18;
    const box = new Box3().setFromObject(low, true);
    near(box.min.y, 0);
    assert.ok(box.max.y < .6);
  }
});

test('单一屋顶网格的真实射线覆盖室内、前廊与后棚；檐外直晒，棚下保留低飞净空', () => {
  const roof = new Box3().setFromObject(node('roof'), true);
  near(roof.min.y, 2.35);
  for (const x of [-6.01, -5.99, -2.01, -1.99, 0, 1.99, 2.01, 5.99, 6.01]) {
    for (const z of [-7.51, -7.49, -5.01, -4.99, 0, 4.99, 5.01, 6.99, 7.01]) {
      const hit = above('roof', x, z);
      assert.equal(hit ? (hit.point.y > 3 ? 'inside' : 'shade') : 'sun', clinicLight({x, z}), `(${x},${z})`);
    }
  }
});
