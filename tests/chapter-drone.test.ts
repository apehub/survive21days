import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Box3, Mesh, MeshStandardMaterial, Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createAlert} from '../src/chapter/alert';
import {clinicLight, clinicPoints, type Point} from '../src/chapter/clinic';
import {senseClinic} from '../src/chapter/clinic-sense';
import {createDrone, stepDrone, type Drone} from '../src/chapter/drone';
import {operation} from '../src/chapter/mission';
import {rehearse} from '../src/chapter/rehearsal';

const {street, north, south, porch, bedside} = clinicPoints;
const hz = operation.hz;
const doors = {front:false, rear:false};
const pilot = {x:-7,z:10};

function arrive(d:Drone, send:Point, from = pilot) {
  const before = d.left;
  assert.ok(stepDrone(d, {pilot:from,send}).message);
  assert.equal(d.left, before-1);
  assert.deepEqual(d.at, from);
  let overRoof = false, quietFlight = false;
  for (let i=0; i<6*hz && d.phase==='out'; i++) {
    const event = stepDrone(d, {pilot:from});
    assert.equal(event.clue, undefined);
    if (event.sound) {
      assert.deepEqual(event.sound.at, d.at);
      assert.ok(event.sound.power < 40/hz && event.sound.radius < 10);
      quietFlight = true;
    }
    const light = clinicLight(d.at);
    if (light==='inside') {
      assert.ok(d.height > 4.6);
      assert.equal(event.sound, undefined);
      overRoof = true;
    }
    if (light==='shade') assert.ok(d.height > 4.6 || d.height < 2.25, '不能穿过雨棚');
  }
  assert.ok(quietFlight);
  assert.equal(d.phase, 'scan');
  assert.equal(d.scanTicks, 0);
  assert.deepEqual(d.at, send);
  assert.ok(d.height < 2.25);
  return overRoof;
}

function recover(d:Drone, at:Point) {
  for (let i=0; i<6*hz && d.phase==='back'; i++) {
    const event = stepDrone(d, {pilot:at});
    assert.equal(event.sound, undefined, '返航不把感染者引到操作者');
    assert.equal(event.clue, undefined);
    if (clinicLight(d.at)==='inside') assert.ok(d.height > 4.6);
  }
  assert.equal(d.phase, 'ready');
  assert.equal(d.height, 0);
}

test('单件 GLB 离线解析：中心原点、四轴独立不相交、前置云台和识别灯', async () => {
  const file = new URL('../art/review/chapter/drone.glb', import.meta.url);
  const {scene} = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
  const box = new Box3().setFromObject(scene, true);
  const size = box.getSize(new Vector3());
  assert.ok(size.z > .64 && size.z < .76 && size.y < .22 && size.x > .55);
  assert.ok(box.getCenter(new Vector3()).length() < .005);
  function node(name:string) {
    const objects = scene.getObjectsByProperty('name', name);
    assert.equal(objects.length, 1);
    const mesh = objects[0];
    assert.ok(mesh instanceof Mesh && mesh.geometry.hasAttribute('color'));
    return mesh;
  }
  const body = node('drone');
  assert.equal(body.position.length(), 0);
  const pod = node('cameraPod'), light = node('lamp');
  assert.ok(pod.position.z > .1 && pod.position.y < 0 && light.position.z > .1);
  assert.ok(light.material instanceof MeshStandardMaterial && light.material.emissive.g > 0);
  const hubs = ['FL','FR','RL','RR'].map(id => node('rotor'+id));
  for (const rotor of hubs) {
    assert.equal(rotor.parent, body);
    assert.ok(rotor.position.y > .05);
    const points = rotor.geometry.getAttribute('position');
    let radius = 0;
    for (let i=0; i<points.count; i++) radius = Math.max(radius, Math.hypot(points.getX(i), points.getZ(i)));
    assert.ok(radius > .14 && radius < .16);
    for (const other of hubs) if (other!==rotor) assert.ok(other.position.distanceTo(rotor.position) > .32);
  }
});

test('北窗飞越屋顶、门廊低空进棚；观察满两秒才有一次外窗疑点，五秒自动返航', () => {
  const d = createDrone();
  const clues:string[] = [];
  for (const send of [north, porch]) {
    assert.equal(arrive(d, send), send===north);
    assert.equal(d.target, send===north ? 'north' : 'porch');
    for (let i=1; i<=5*hz; i++) {
      const event = stepDrone(d, {pilot});
      assert.deepEqual(event.sound, {at:send,power:40/hz,radius:10});
      assert.equal(d.phase, i===5*hz ? 'back' : 'scan');
      if (i===2*hz) {
        assert.ok(event.clue);
        assert.match(event.clue, send===north ? /北窗.*疑似/ : /门廊侧窗.*无法确认/);
        assert.doesNotMatch(event.clue, /沈岚|张伯|俞平|受伤|病床|伤员|[一二两三四五六\d](名|人|个)/);
        clues.push(event.clue);
      } else assert.equal(event.clue, undefined);
    }
    recover(d, pilot);
    assert.deepEqual(d.at, pilot);
  }
  assert.equal(new Set(clues).size, 2);
  assert.equal(d.left, 0);
  assert.match(stepDrone(d, {pilot, send:north}).message!, /用尽/);
  assert.equal(d.phase, 'ready');
});

test('门廊实飞与 D1 的三米直晒反应相同，召回后调查最后声源而非控制员', () => {
  const d = createDrone();
  arrive(d, porch);
  let alert = createAlert('sun');
  for (let i=1; i<=3*hz; i++) {
    const {sound} = stepDrone(d, {pilot});
    assert.ok(sound);
    alert = senseClinic(alert, south, doors, [], [sound]);
    if (i%hz===0) assert.equal(alert.level, rehearse('drone', i/hz as 1|2|3).level);
  }
  assert.equal(alert.intent, 'investigate');
  assert.deepEqual(alert.target, porch);
  for (let i=0; i<hz; i++) {
    const {sound} = stepDrone(d, {pilot, recall:i===0});
    alert = senseClinic(alert, south, doors, [], sound ? [sound] : []);
  }
  assert.deepEqual(alert.target, porch);
  assert.equal(alert.lastSeen, undefined);
  recover(d, pilot);
});

test('室内、非指定点或无效坐标不能起飞；重复放飞不覆盖航线、不重复扣费', () => {
  const d = createDrone();
  for (const input of [{pilot:bedside,send:porch}, {pilot,send:bedside}, {pilot,send:street},
    {pilot,send:{x:NaN,z:1}}, {pilot:{x:-19,z:0},send:north}]) {
    assert.ok(stepDrone(d, input).message);
    assert.deepEqual(d, createDrone());
  }
  const from = {...pilot}, send = {...north};
  stepDrone(d, {pilot:from,send});
  from.x = 1;
  send.z = 7;
  assert.deepEqual(d.at, pilot);
  stepDrone(d, {pilot,send:porch});
  assert.equal(d.target, 'north');
  assert.equal(d.left, 1);
  assert.match(stepDrone(d, {pilot, recall:true}).message!, /召回/);
  recover(d, street);
  assert.deepEqual(d.at, street);
  assert.equal(d.left, 1);
});

test('控制员进屋后回收到最后室外点；第 60 步召回优先，不泄露结果', () => {
  const d = createDrone();
  assert.ok(arrive(d, north, porch));
  const last = {x:0,z:5.25};
  stepDrone(d, {pilot:last});
  for (let i=1; i<2*hz-1; i++) stepDrone(d, {pilot:bedside});
  assert.equal(d.scanTicks, 59);
  assert.equal(stepDrone(d, {pilot:bedside,recall:true}).clue, undefined);
  recover(d, bedside);
  assert.deepEqual(d.at, last);
  assert.match(stepDrone(d, {pilot:bedside,send:porch}).message!, /室外/);
  assert.equal(d.left, 1);
});
