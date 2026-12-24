import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCombat, stepCombat, type Combat, type CombatInput} from '../src/chapter/combat';
import {clinicSight, type Point} from '../src/chapter/clinic';
import {createAlert} from '../src/chapter/alert';
import {senseClinic} from '../src/chapter/clinic-sense';

const open = {front: true, rear: true}, shut = {front: false, rear: false};
const at = {x: 0, z: 10}, aim = {x: 1, z: 10};
const idle: CombatInput = {at, aim, doors: open, targets: [], carrying: false};
const fire = {...idle, shoot: true};
function enemy(x: number, z = 10, hp = 100) { return {at: {x, z}, hp}; }
function wait(c: Combat, ticks: number, input = idle) {
  for (let i = 0; i < ticks; i++) assert.deepEqual(stepCombat(c, input), {damage: 0});
}

test('30 Hz 按住左键：步枪第 0/5 步开火，切枪第 6 步可射，手枪每 9 步一发', () => {
  const c = createCombat();
  assert.equal(stepCombat(c, fire).action, 'rifle');
  wait(c, 4, fire);
  assert.equal(stepCombat(c, fire).action, 'rifle');
  assert.deepEqual(c.rifle, {mag: 22, reserve: 48});
  assert.equal(stepCombat(c, {...fire, swap: true}).action, undefined);
  assert.equal(c.weapon, 'pistol');
  wait(c, 5, fire);
  assert.equal(stepCombat(c, fire).action, 'pistol');
  wait(c, 8, fire);
  assert.equal(stepCombat(c, fire).action, 'pistol');
  assert.deepEqual(c.pistol, {mag: 8, reserve: 20});
  assert.deepEqual(c.rifle, {mag: 22, reserve: 48});
  assert.deepEqual(createCombat().rifle, {mag: 24, reserve: 48});
});

test('装填满匣、空仓或备弹不足：按实际缺口结转，主副武器不借弹，不自动换弹', () => {
  const c = createCombat();
  const reload = {...idle, reload: true};
  assert.match(stepCombat(c, reload).message!, /已满/);
  c.rifle.mag = 19;
  stepCombat(c, reload);
  assert.equal(c.reload, 45);
  wait(c, 44, fire);
  assert.deepEqual(c.rifle, {mag: 19, reserve: 48});
  wait(c, 1);
  assert.deepEqual(c.rifle, {mag: 24, reserve: 43});
  stepCombat(c, {...idle, swap: true});
  wait(c, 6);
  c.pistol = {mag: 0, reserve: 1};
  const dry = stepCombat(c, fire);
  assert.equal(dry.sound, undefined);
  assert.match(dry.message!, /装填/);
  assert.equal(c.reload, 0);
  stepCombat(c, reload);
  assert.equal(c.reload, 33);
  wait(c, 32, {...idle, melee: true});
  assert.deepEqual(c.pistol, {mag: 0, reserve: 1});
  assert.equal(stepCombat(c, fire).action, 'pistol');
  assert.deepEqual(c.pistol, {mag: 0, reserve: 0});
  assert.match(stepCombat(c, reload).message!, /备弹耗尽/);
  assert.deepEqual(c.rifle, {mag: 24, reserve: 43});
});

test('装填最后一步受击、换枪或背起伤员，都不能结转步枪备弹', () => {
  for (const interrupt of [{hurt: true}, {swap: true}, {carrying: true}]) {
    const c = createCombat();
    stepCombat(c, fire);
    stepCombat(c, {...idle, reload: true});
    wait(c, 44);
    const result = stepCombat(c, {...idle, ...interrupt});
    if (interrupt.hurt) assert.match(result.message!, /中断/);
    assert.equal(c.weapon, interrupt.hurt ? 'rifle' : 'pistol');
    assert.equal(c.reload, 0);
    wait(c, 45);
    assert.deepEqual(c.rifle, {mag: 23, reserve: 48});
    assert.deepEqual(c.pistol, {mag: 10, reserve: 20});
  }
});

test('背人硬锁手枪，不能换枪或近战；手枪可装填，放下后可主动切回', () => {
  const c = createCombat();
  const carrying = {...idle, carrying: true, targets: [enemy(1)]};
  const shot = stepCombat(c, {...carrying, shoot: true});
  assert.equal(c.weapon, 'pistol');
  assert.equal(shot.hit, 0);
  assert.equal(shot.damage, 30);
  wait(c, 9, carrying);
  for (const command of [{swap: true}, {melee: true}]) {
    const denied = stepCombat(c, {...carrying, ...command});
    assert.match(denied.message!, /背负/);
    assert.equal(denied.action, undefined);
    assert.equal(denied.sound, undefined);
    assert.equal(c.weapon, 'pistol');
  }
  stepCombat(c, {...carrying, reload: true});
  wait(c, 32, {...carrying, swap: true});
  wait(c, 1, carrying);
  assert.deepEqual(c.pistol, {mag: 10, reserve: 19});
  assert.deepEqual(c.rifle, {mag: 24, reserve: 48});
  wait(c, 1);
  assert.equal(c.weapon, 'pistol');
  stepCombat(c, {...idle, swap: true});
  assert.equal(c.weapon, 'rifle');
});

test('按瞄准方向延伸，不打身后、偏离或死亡目标；只取第一处身体交点并返回原索引，不代扣血', () => {
  const targets = [enemy(-1), enemy(1, 10, 0), enemy(2, 10.4), enemy(7), enemy(3, 10.34), enemy(3.1)];
  const shot = stepCombat(createCombat(), {...fire, targets});
  assert.equal(shot.hit, 5, '偏离中心的近目标边缘，比正中目标的前缘更远');
  assert.equal(shot.damage, 40);
  assert.equal(targets[5].hp, 100);
  const line = {...fire, at: {x: -8, z: 10}, aim: at, targets: [enemy(8)]};
  assert.equal(stepCombat(createCombat(), line).hit, 0);
  assert.equal(stepCombat(createCombat(), {...line, targets: [enemy(8.01)]}).hit, undefined);
  assert.equal(stepCombat(createCombat(), {...line, carrying: true}).hit, undefined);
});

test('关门、隔墙或厢车既挡枪线也挡近战；打空仍消耗动作并发声', () => {
  function attack(from: Point, to: Point, melee: boolean, doors = shut) {
    return stepCombat(createCombat(), {at: from, aim: to, doors, carrying: false,
      targets: [{at: to, hp: 100}], shoot: !melee, melee});
  }
  for (const melee of [false, true]) {
    for (const x of [0, -4]) {
      const from = {x, z: 5.5}, to = {x, z: 4.2};
      const miss = attack(from, to, melee);
      assert.equal(miss.hit, undefined);
      assert.equal(miss.damage, 0);
      assert.ok(miss.sound);
      assert.equal(attack(from, to, melee, open).hit, x === 0 ? 0 : undefined);
    }
    assert.equal(attack({x: 2, z: 1.4}, {x: 2, z: 0.2}, melee, open).hit, undefined);
  }
  assert.equal(attack({x: 0, z: 8}, {x: 7, z: 8}, false, open).hit, undefined);
});

test('斜射门框：中心可见但准星射线被挡时不能拐弯命中', () => {
  const from = {x: 0.85, z: 6}, to = {x: 0.55, z: 4};
  assert.ok(clinicSight(from, to, open));
  const aligned = {...fire, at: from, aim: to, targets: [{at: to, hp: 100}]};
  assert.equal(stepCombat(createCombat(), aligned).hit, 0);
  assert.equal(stepCombat(createCombat(), {...aligned, aim: {x: from.x, z: 4}}).hit, undefined);
});

test('近战只取正前扇区最近活体，同距取首个；挥空或命中均恢复 24 步，切枪不能缩短', () => {
  const c = createCombat();
  const swing = {...idle, melee: true, targets: [enemy(-0.7), enemy(0.1, 9.2), enemy(1.4), enemy(1, 10.5), enemy(1, 9.5)]};
  const hit = stepCombat(c, swing);
  assert.equal(hit.action, 'melee');
  assert.equal(hit.hit, 3);
  assert.equal(hit.damage, 55);
  assert.deepEqual(c.rifle, {mag: 24, reserve: 48});
  stepCombat(c, {...idle, swap: true});
  wait(c, 22, fire);
  const miss = stepCombat(c, {...swing, targets: [enemy(1.51)]});
  assert.equal(miss.action, 'melee');
  assert.equal(miss.hit, undefined);
  assert.ok(miss.sound);
  wait(c, 23, swing);
  assert.equal(stepCombat(c, swing).hit, 3);
});

test('各动作只发一次独立坐标脉冲：1 米外依次狂躁、活动和觉醒，4 米外听不见挥击', () => {
  for (const [command, level] of [[fire, 3], [{...fire, carrying: true}, 2], [{...idle, melee: true}, 1]] as const) {
    const c = createCombat();
    const source = {...at};
    const {sound} = stepCombat(c, {...command, at: source});
    assert.ok(sound);
    source.x = -6;
    assert.deepEqual(sound.at, at);
    assert.equal(senseClinic(createAlert('sun'), aim, open, [], [sound]).level, level);
    if (level === 1) assert.deepEqual(senseClinic(createAlert('sun'), {x: 4, z: 10}, open, [], [sound]), createAlert('sun'));
    assert.equal(stepCombat(c, command).sound, undefined);
  }
});

test('零方向与非有限准星拒绝攻击，不扣弹也不发声', () => {
  const c = createCombat();
  for (const point of [at, {x: NaN, z: 0}, {x: Infinity, z: 10}]) {
    const result = stepCombat(c, {...fire, aim: point, targets: [enemy(1)]});
    assert.equal(result.action, undefined);
    assert.equal(result.sound, undefined);
  }
  assert.deepEqual(c, createCombat());
});
