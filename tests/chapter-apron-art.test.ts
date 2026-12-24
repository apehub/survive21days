import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Color, Matrix4, Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

async function load(name: string) {
  const bytes = readFileSync(new URL(`../art/review/chapter/${name}.glb`, import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  gltf.scene.updateMatrixWorld(true);
  return gltf;
}
const { scene, parser, animations } = await load('apron');
const root = scene.children[0];
const near = (n: number, expected: number) => assert.ok(Math.abs(n - expected) < 1e-5, `${n} ≠ ${expected}`);

function surface(x: number, z: number, model: Object3D = scene) {
  const hit = new Raycaster(new Vector3(x, 8, z), new Vector3(0, -1, 0)).intersectObject(model)[0];
  assert.ok(hit?.face && hit.object instanceof Mesh, `地面缺口 (${x}, ${z})`);
  const color = new Color().fromBufferAttribute(hit.object.geometry.getAttribute('color'), hit.face.a);
  return { name: hit.object.name, y: hit.point.y, color: color.getHex() };
}

test('河堤单件离线导入：同原点的铺地和三组细节，共享粗糙顶点色，不带空运物件', () => {
  assert.deepEqual(scene.children.map(n => n.name), ['apron']);
  assert.deepEqual(root.children.map(n => n.name).sort(), ['approach', 'bank', 'stencil']);
  assert.equal(parser.json.nodes.length, 4);
  assert.equal(parser.json.images?.length ?? 0, 0);
  assert.equal(animations.length, 0);
  assert.ok(root instanceof Mesh && root.material instanceof MeshStandardMaterial);
  assert.ok(root.material.vertexColors && !root.material.map);
  near(root.material.roughness, .85);
  near(root.material.metalness, 0);
  root.traverse(node => {
    assert.ok(node instanceof Mesh && node.matrixWorld.equals(new Matrix4()), node.name);
    assert.equal(node.material, root.material);
    const { position, normal, color } = node.geometry.attributes;
    assert.ok(position.count > 0 && normal.count === position.count && color.count === position.count, node.name);
    for (let i = 0; i < normal.count; i++) near(normal.getY(i), 1);
  });
});

test('诊所南街和堤面 z=12 无缝同色，斑马线按原有间距延续到降坡', async () => {
  const street = (await load('clinic')).scene.getObjectByName('street');
  assert.ok(street instanceof Mesh);
  const a = new Box3().setFromObject(street, true), b = new Box3().setFromObject(scene, true);
  assert.deepEqual([b.min.x, b.min.z, b.max.x, b.max.z], [-12, 12, 12, 28]);
  near(a.max.z, b.min.z);
  for (let x = -12; x <= 12; x += .25) {
    const north = surface(x, 11.999, street), south = surface(x, 12.001);
    near(north.y, south.y);
    assert.equal(north.color, south.color);
  }
  for (const z of [11.42, 12.26, 13.10]) {
    const model = z < 12 ? street : scene;
    // Old and new bars have chipped paint; sample a strip, not an individual scratch.
    const across = [-.12, 0, .12].flatMap(dz =>
      Array.from({ length: 25 }, (_, i) => surface(-3.1 + i * .1, z + dz, model)));
    assert.ok(across.filter(p => p.color === 0xc3c3ab).length >= 60, `横道缺损过多 z=${z}`);
  }
});

test('河堤全域贴地，伞降、物资、集结和西舱门脚下留白，不添碰撞或遮挡', () => {
  const box = new Box3().setFromObject(scene, true);
  assert.ok(box.min.y >= -.02 && box.max.y <= .016, `y: ${box.min.y}..${box.max.y}`);
  for (const [x, z] of [[-8, 19], [-10, 21], [4.35, 20], [5.18, 20]]) {
    const p = surface(x, z);
    assert.equal(p.name, 'apron', `${x}, ${z}`);
    assert.ok(Math.abs(p.y) < .005);
  }
  for (let x = -11.5; x < 12; x++) {
    for (let z = 12.5; z < 28; z++) surface(x, z);
  }
});

test('机位 H 居中、北端机头楔、西端断环，双引导线折向集结点而非尾梁', () => {
  const cream = 0xebdfbb, amber = 0xefb556;
  assert.equal(surface(6.5, 20).color, cream);
  for (const side of [-1, 1]) {
    const x = 6.5 + side * 1.55;
    assert.equal(surface(6.5 + side * .33, 14.98).color, amber);
    for (const z of [18.6, 21.4]) {
      const stem = Array.from({ length: 9 }, (_, i) => surface(x - .2 + i * .05, z));
      assert.ok(stem.filter(p => p.color === cream).length >= 7, `H 漆带过窄 (${x}, ${z})`);
    }
    assert.equal(surface(6.5, 20 + side * 1.4).name, 'apron');
    const south = Array.from({ length: 9 }, (_, i) => surface(-1.9 + side * .81, 15.6 + i * .1));
    const east = Array.from({ length: 9 }, (_, i) => surface(1.6 + i * .1, 20 + side * .81));
    for (const rail of [south, east]) assert.ok(rail.filter(p => p.color === amber).length >= 7);
  }
  assert.equal(surface(11.4, 20).name, 'stencil');
  assert.equal(surface(1.6, 20).name, 'approach');
  assert.equal(surface(3.46, 20).color, amber);
  assert.notEqual(surface(3.46, 20.4).color, amber);
});

test('12 米垂直视野：H 和门前双箭头在近景内，主标线有足够投影宽度和本色灰度差', () => {
  // Reference view only. This measures the geometry, not the final lit frame or HUD occlusion.
  const camera = new OrthographicCamera(-6 * 960 / 650, 6 * 960 / 650, 6, -6, .1, 120);
  camera.position.set(4.35, 28, 38);
  camera.lookAt(4.35, 0, 20);
  camera.updateMatrixWorld();
  const luminance = (hex: number) => {
    const c = new Color(hex);
    return .2126 * c.r + .7152 * c.g + .0722 * c.b;
  };
  for (const [x, z, floorZ, minPixels] of [[6.5, 20, 20.6, 18], [3.46, 20, 20.4, 12]]) {
    const paint = surface(x, z).color, bg = surface(x, floorZ).color;
    assert.ok((luminance(paint) + .05) / (luminance(bg) + .05) > 4);
    const project = (v: number) => new Vector3(x, .009, v).project(camera);
    for (const side of [-1, 1]) {
      let v = z;
      while (Math.abs(v - z) < .5 && surface(x, v).color === paint) v += .01 * side;
      const p = project(v);
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1);
      assert.ok(Math.abs(p.y - project(z).y) * 325 >= minPixels / 2);
    }
  }
});
