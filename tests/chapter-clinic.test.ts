import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clinicLight, clinicPath, clinicPoints, clinicSight, type Doors, type Point} from '../src/chapter/clinic';

const {south, north, bedside, porch, street} = clinicPoints;
const shut = {front: false, rear: false}, open = {front: true, rear: true};
const front = {front: true, rear: false}, rear = {front: false, rear: true};
const lobby = {x: 0, z: 3.5}, backHall = {x: 3, z: -3.8};

// 每一段都必须能原半径直走，不能靠到达折点后瞬移进屋。
function walk(a: Point, b: Point, doors: Doors, radius = 0.35) {
  const path = clinicPath(a, b, doors, radius);
  assert.deepEqual(path.at(-1), b);
  let previous = a, metres = 0;
  for (const point of path) {
    assert.notDeepEqual(previous, point);
    assert.ok(clinicSight(previous, point, doors));
    assert.deepEqual(clinicPath(previous, point, doors, radius), [point]);
    metres += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  return {path, metres};
}

// 计算在门墙厚度中线的真实交点，不要求寻路器恰好把折点放在门上。
function crossing(points: Point[], z: number) {
  const i = points.findIndex(p => p.z < z);
  assert.ok(i > 0);
  const a = points[i - 1], b = points[i];
  return a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z);
}

test('南街到病床：近路进前厅，远路绕到北门；两条路都能原路撤出', () => {
  const short = walk(south, bedside, front), long = walk(south, bedside, rear);
  assert.ok(short.metres > 12 && short.metres < 15);
  assert.ok(long.metres > 27 && long.metres < 32);
  assert.ok(Math.abs(crossing([south, ...short.path], 4.9)) < 0.75 - 0.35);
  assert.ok(Math.abs(crossing([south, ...long.path].reverse(), -4.9) - 3) < 1 - 0.35);
  assert.deepEqual(clinicPath(south, bedside, open), short.path);
  assert.deepEqual(clinicPath(south, bedside, rear), long.path);
  assert.ok(Math.abs(walk(bedside, south, front).metres - short.metres) < 1e-8);
  assert.ok(Math.abs(walk(bedside, south, rear).metres - long.metres) < 1e-8);
  assert.deepEqual(clinicPath(south, bedside, shut), []);
  assert.deepEqual(clinicPath(bedside, north, shut), []);
  assert.ok(walk(south, north, shut).metres > 17, '锁门不能阻断室外绕行');
});

test('每扇门各自阻断目视和直射；关闭近门必须走另一侧，不能隔门抄近路', () => {
  for (const [a, b, near, far] of [[porch, lobby, front, rear], [north, backHall, rear, front]] as const) {
    assert.ok(clinicSight(a, b, near));
    assert.deepEqual(clinicPath(a, b, near), [b]);
    assert.equal(clinicSight(a, b, far), false);
    assert.equal(clinicSight(b, a, far), false);
    assert.ok(walk(a, b, far).metres > 25);
    assert.deepEqual(clinicPath(a, b, shut), []);
  }
});

test('两门全开也看不到床旁：前厅有隔墙，后门内有药柜，须实走到柜后', () => {
  for (const p of [south, porch, lobby, north, backHall]) assert.equal(clinicSight(p, bedside, open), false);
  const route = walk(north, bedside, rear);
  assert.ok(route.metres > 9 && route.metres < 12);
  assert.ok(route.path.some(p => p.x < 0.4 - 0.35), '绕过药柜的西端');
  assert.ok(clinicSight({x: 0, z: -1.5}, bedside, open));
  assert.equal(clinicSight(bedside, {x: 5.4, z: -1.35}, open), false, '不能穿床');
  assert.equal(clinicSight({x: -4, z: 4.4}, {x: 0, z: 4.4}, open), false, '候诊凳');
  assert.equal(clinicSight({x: -4, z: 4}, {x: -4, z: 6}, open), false, '门外墙体');
  assert.equal(clinicSight(south, {x: 8, z: 9}, open), false, '厢车截断长射线');
});

test('视线贴门框可过，带半径须让开；宽体走北门，门洞等宽也不能挤过', () => {
  const a = {x: 0.65, z: 6}, b = {x: 0.65, z: 3.5};
  assert.ok(clinicSight(a, b, front));
  assert.deepEqual(clinicPath(a, b, front, 0), [b]);
  assert.ok(walk(a, b, front).path.length > 1);
  assert.ok(clinicPath(south, bedside, front, 0.74).length);
  assert.deepEqual(clinicPath(south, bedside, front, 0.75), []);
  assert.ok(walk(south, bedside, open, 0.8).metres > 27);
  assert.deepEqual(clinicPath(south, bedside, open, 1), []);
});

test('端点安全但斜穿厢车西北角：圆心线距角约 0.247m，0.2m 可直走，0.35m 须绕', () => {
  const a = {x: 1.4, z: 7.4}, b = {x: 2.25, z: 6.55};
  assert.ok(clinicSight(a, b, shut));
  assert.deepEqual(clinicPath(a, b, shut, 0.2), [b]);
  assert.ok(walk(a, b, shut).path.length > 1);
  assert.equal(clinicSight({x: 1, z: 7.15}, {x: 7, z: 7.15}, shut), false, '擦边射线不可穿透');
});

test('拒绝墙内、床上、关门门槛、界外及无效端点；角色边缘也不能越界', () => {
  for (const p of [{x: -5.9, z: 0}, {x: 4, z: -1}, {x: 0, z: 4.9}, {x: 12.01, z: 8}, {x: NaN, z: 0}]) {
    assert.deepEqual(clinicPath(south, p, shut), []);
    assert.deepEqual(clinicPath(p, south, shut), []);
    assert.equal(clinicSight(p, p, shut), false);
  }
  assert.ok(clinicSight(street, {x: 0, z: 12}, shut));
  assert.deepEqual(clinicPath(street, {x: 0, z: 12}, shut), []);
  for (const radius of [-1, NaN, Infinity]) assert.deepEqual(clinicPath(south, street, open, radius), []);
  assert.deepEqual(clinicPath(bedside, bedside, shut), [bedside]);
});

test('门前与后檐为阴影，门槛起算室内；檐外日照不按距建筑远近猜测', () => {
  for (const p of [south, street, north, {x: 2.01, z: 6}, {x: 0, z: 7.01}]) assert.equal(clinicLight(p), 'sun');
  for (const p of [porch, {x: 2, z: 7}, {x: 3, z: -7.5}]) assert.equal(clinicLight(p), 'shade');
  for (const p of [bedside, lobby, {x: 0, z: 5}, {x: 3, z: -5}]) assert.equal(clinicLight(p), 'inside');
});
