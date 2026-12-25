import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAlert} from '../src/chapter/alert';
import {apronPoints, clinicLight, clinicPass, clinicPath, clinicPoints, clinicSight, gateMask,
  hasShop, inShop, shopPoints, thresholds, type Doors, type Point} from '../src/chapter/clinic';
import {senseClinic} from '../src/chapter/clinic-sense';
import {createCombat, stepCombat} from '../src/chapter/combat';
import {createDrone, stepDrone, type Drone} from '../src/chapter/drone';
import {distance, pursue, walker} from '../src/chapter/pursuit';

const ground = {front:true, rear:true}, apron = {...ground, apron:true};
const closed = {...apron, shop:false}, open = {...apron, shop:true};
const {outside, side, qi} = shopPoints;
const {north, porch, bedside} = clinicPoints;
const west = {x:16, z:7.5};

test('只在空运显式设置侧门时延伸东界，原两门和病床到机旁的路径不变', () => {
  assert.deepEqual(Object.keys(thresholds), ['front', 'rear']);
  assert.ok(inShop(qi) && inShop(side) && !inShop(outside));
  assert.equal(clinicLight(qi), 'sun');
  for (const doors of [ground, {...ground, shop:true}, {...ground, apron:false, shop:false}, apron]) {
    assert.ok(!hasShop(doors));
    assert.equal(gateMask(doors), 3);
    assert.equal(clinicLight(qi, doors), 'sun');
    assert.equal(clinicSight({x:11,z:1}, {x:12.01,z:1}, doors), false);
    assert.equal(clinicPass(apronPoints.rally, apronPoints.rally, doors), doors === apron);
  }
  assert.notEqual(gateMask(closed), gateMask(open));
  for (const doors of [open, closed]) {
    assert.ok(hasShop(doors));
    assert.ok(clinicPass({x:11,z:13}, {x:27.65,z:13}, doors));
    assert.ok(!clinicPass({x:11,z:13}, {x:27.66,z:13}, doors));
    assert.deepEqual(clinicPath(bedside, apronPoints.rally, doors), clinicPath(bedside, apronPoints.rally, apron));
  }
});

test('侧门净宽 1.8 米，等宽不能穿过；中心可见也可能被门框截断偏斜枪线', () => {
  const inside = {x:16,z:10.5};
  assert.ok(clinicPass(outside, inside, open, .89));
  assert.deepEqual(clinicPath(outside, inside, open, .9), []);
  assert.ok(!clinicSight(outside, inside, closed));
  assert.ok(!clinicSight({x:13,z:7.5}, west, open)); // 卷帘门
  assert.ok(!clinicSight(outside, qi, open) && clinicSight(west, qi, open));
  const target = {x:17.3,z:11};
  const shot = (aim:Point) => stepCombat(createCombat(), {at:outside, aim, doors:open,
    targets:[{at:target,hp:100}], carrying:false, shoot:true});
  assert.ok(clinicSight(outside, target, open) && !clinicPass(outside, target, open));
  assert.equal(shot(target).hit, 0);
  assert.equal(shot({x:17.65,z:11}).hit, undefined);
});

test('床边、机旁与货架后双向连通，逐段同半径可走；关闭唯一侧门后无绕墙捷径', () => {
  for (const p of [bedside, apronPoints.rally, outside]) {
    for (const [start, end] of [[p, qi], [qi, p]]) {
      assert.deepEqual(clinicPath(start, end, closed), []);
      const path = clinicPath(start, end, open);
      assert.deepEqual(path.at(-1), end);
      assert.ok(path.some(q => q.x > 14.55 && q.x < 16.55 && q.z < 8.25));
      let prev = start;
      for (const next of path) {
        assert.ok(clinicSight(prev, next, open) && clinicPass(prev, next, open));
        prev = next;
      }
    }
  }
});

test('店内、门槛、檐影与直晒分界决定警觉下限和追击速度', () => {
  for (const [p, light] of [[qi,'inside'], [side,'inside'], [{x:16,z:12},'inside'],
    [outside,'shade'], [{x:18,z:13.5},'shade'], [{x:18.01,z:13},'sun'], [{x:16,z:13.51},'sun']] as const) {
    assert.equal(clinicLight(p, open), light);
    assert.deepEqual(senseClinic(createAlert('sun'), p, open, []), createAlert(light));
  }
  for (const [at, target, speed] of [[west,qi,4], [outside,{x:16,z:11},3]] as const) {
    const w = walker(at);
    pursue(w, target, open, []);
    assert.equal(w.alert.intent, 'chase');
    assert.ok(Math.abs(distance(at, w.at) - speed / 30) < 1e-8);
  }
});

test('一次声音引路：关门立即停步，重开后绕过货架，只有重获目视才能攻击', () => {
  const w = walker(outside);
  const sound = {at:qi,power:100,radius:20};
  let damage = 0;
  for (let i=0; i<90 && !damage; i++) {
    const doors = i===1 ? closed : open, prev = w.at;
    damage = pursue(w, qi, doors, i ? [] : [sound]);
    assert.ok(clinicPass(prev, w.at, doors));
    if (i<3) {
      assert.equal(w.alert.lastSeen, undefined);
      assert.equal(w.gates, gateMask(doors));
      assert.equal(w.moving, doors.shop);
      assert.equal(!!w.path.length, doors.shop);
    }
    if (!clinicSight(prev, qi, doors)) assert.equal(damage, 0);
  }
  assert.equal(w.alert.intent, 'chase');
  assert.ok(damage>0 && inShop(w.at));
});

test('不从店内、门槛或旧界外起飞，扩展也不新增侦察点', () => {
  const d = createDrone();
  for (const pilot of [qi, side, west]) assert.match(stepDrone(d, {pilot, doors:open, send:north}).message!, /室外/);
  assert.match(stepDrone(d, {pilot:outside, apron:true, send:north}).message!, /室外/);
  for (const send of [outside, qi, side]) {
    assert.match(stepDrone(d, {pilot:outside, doors:open, send}).message!, /北窗或门廊/);
  }
  assert.equal(d.phase, 'ready');
  assert.equal(d.left, 2);
});

function recover(d:Drone, pilot:Point, doors:Doors) {
  for (let i=0; i<300 && d.phase==='back'; i++) {
    const at = d.at, height = d.height;
    const event = stepDrone(d, {pilot, doors});
    assert.equal(event.sound, undefined);
    if (d.height && d.height!==height) assert.equal(clinicLight(d.at, doors), 'sun');
    if (d.height<=1.8 && height<=1.8) assert.ok(clinicSight(at, d.at, doors));
  }
  assert.equal(d.phase, 'ready');
  assert.equal(d.height, 0);
  assert.deepEqual(d.at, d.home);
  assert.ok(clinicPass(d.at, d.at, doors) && clinicLight(d.at, doors)!=='inside');
}

test('檐下先平飞，飞越店顶时隔音；跨街抵近北窗后从檐外下降，回到入店前室外点', () => {
  const d = createDrone(), last = {x:16,z:12.1};
  stepDrone(d, {pilot:outside, doors:open, send:north});
  let overShop = false;
  for (let i=0; i<200 && d.phase==='out'; i++) {
    const event = stepDrone(d, {pilot:i ? qi : last, doors:open});
    if (!i) assert.ok(d.height===1.8 && d.at.z>outside.z);
    if (clinicLight(d.at, open)==='shade') assert.ok(d.height===1.8 || d.height===6);
    if (inShop(d.at)) {
      overShop = true;
      assert.equal(d.height, 6);
      assert.equal(event.sound, undefined);
    }
  }
  assert.ok(overShop);
  assert.equal(d.phase, 'scan');
  assert.deepEqual(d.at, north);
  stepDrone(d, {pilot:qi, doors:open, recall:true});
  recover(d, qi, open);
  assert.deepEqual(d.at, last);
});

test('三门外贴门放飞：关门回退到待机时站过的安全点，返航中重开则恢复末点', () => {
  for (const [safe, last, pilot] of [[{x:16,z:12.4},{x:16,z:12.1},qi],
    [{x:0,z:5.4},{x:0,z:5.1},bedside], [{x:3,z:-5.4},{x:3,z:-5.1},bedside]]) {
    const shut = {...closed,front:false,rear:false};
    assert.ok(clinicPass(safe, safe, shut) && !clinicPass(last, last, shut));
    for (const mode of ['closed','reopen','no-history']) {
      const d = createDrone();
      if (mode!=='no-history') stepDrone(d, {pilot:safe, doors:open});
      stepDrone(d, {pilot:last, doors:open, send:porch});
      stepDrone(d, {pilot, doors:shut, recall:true});
      for (let i=0; i<10; i++) stepDrone(d, {pilot, doors:shut});
      recover(d, pilot, mode==='reopen' ? open : shut);
      if (mode==='no-history') assert.ok(distance(d.at, last)<3);
      else assert.deepEqual(d.at, mode==='reopen' ? last : safe);
    }
  }
});

test('返航下降期间控制员绕过店面西北角，低空直线受阻须重新越障', () => {
  const d = createDrone(), start = {x:13.5,z:3};
  stepDrone(d, {pilot:start, doors:open, send:porch});
  stepDrone(d, {pilot:start, doors:open, recall:true});
  for (let i=0; i<100 && d.leg!=='drop'; i++) stepDrone(d, {pilot:start, doors:open});
  let pilot = start;
  for (let i=1; i<=30 && d.leg==='drop'; i++) {
    const next = {x:13.5+Math.max(0,Math.min(i,21)-9)/6, z:3-Math.min(i,9)/6};
    assert.ok(clinicPass(pilot,next,open));
    pilot = next;
    stepDrone(d, {pilot, doors:open});
  }
  assert.equal(d.leg, 'approach');
  assert.ok(!clinicSight(d.at, pilot, open));
  recover(d, pilot, open);
  assert.deepEqual(d.at, pilot);
});
