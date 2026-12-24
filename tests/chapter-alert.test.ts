import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advanceAlert, alertStats, createAlert, type Alert, type AlertInput, type Exposure} from '../src/chapter/alert';

const origin = {x: 0, z: 0};
const sun: AlertInput = {at: origin, light: 'sun'};
function sound(power: number, at = origin, radius = 10) { return {at, power, radius}; }
function repeat(state: Alert, ticks: number, input = sun) {
  for (let i = 0; i < ticks; i++) state = advanceAlert(state, input);
  return state;
}
function impulse(power: number) {
  return advanceAlert(createAlert('sun'), {...sun, sounds: [sound(power)]});
}

test('升档含等号、降档严格低于下界；强声可从睡眠直达狂躁，刺激不超过 100', () => {
  assert.equal(impulse(500).arousal, 100);
  for (const [up, down, level] of [[20, 10, 1], [45, 35, 2], [80, 60, 3]]) {
    assert.equal(impulse(up - 0.01).level, level - 1);
    const start = impulse(up);
    assert.equal(start.level, level);
    const boundary = repeat(start, (up - down) * 3);
    assert.equal(boundary.arousal, down);
    assert.equal(boundary.level, level);
    const below = advanceAlert(boundary, sun);
    assert.equal(below.level, level - 1);
    assert.equal(advanceAlert(below, {...sun, sounds: [sound(1)]}).level, level - 1);
  }
});

test('光照决定自然下限与每秒恢复，狂躁无声回落；进屋不自动锁人，回到直晒可睡去', () => {
  for (const light of ['sun', 'shade', 'inside'] as const) {
    const input = {at: origin, light};
    const rest = createAlert(light);
    assert.equal(rest.level, {sun: 0, shade: 1, inside: 2}[light]);
    assert.equal(rest.arousal, {sun: 0, shade: 20, inside: 45}[light]);
    assert.equal(repeat(impulse(100), 30, input).arousal, {sun: 90, shade: 95, inside: 98}[light]);
    assert.deepEqual(repeat(impulse(100), 900, input), rest);
  }
  const inside = advanceAlert(createAlert('sun'), {at: origin, light: 'inside'});
  assert.deepEqual(inside, createAlert('inside'));
  assert.equal(repeat(inside, 30).level, 2);
  assert.equal(repeat(inside, 31).level, 1);
  assert.deepEqual(repeat(inside, 135), createAlert('sun'));
});

test('声音按 XZ 距离线性衰减，半径边界、越界、无效声源都不生成记忆', () => {
  const drone = sound(100, {x: 3, z: 4});
  const heard = advanceAlert(createAlert('sun'), {...sun, sounds: [drone]});
  assert.equal(heard.arousal, 50);
  assert.equal(heard.level, 2);
  assert.deepEqual(heard.target, drone.at);
  assert.equal(heard.intent, 'investigate');
  assert.equal(heard.lastSeen, undefined);
  const outside = advanceAlert(createAlert('inside'), {at: {x: -3, z: -4}, light: 'inside',
    sounds: [drone, sound(100, origin, 4), sound(100, origin, 0), sound(-50), sound(NaN)]});
  assert.deepEqual(outside, createAlert('inside'));
});

test('同一步多声只恢复一次，调查实收最强声源而非最大标称声源，同强取先到者', () => {
  const first = sound(30, {x: 0, z: 5});
  const second = sound(30, {x: 0, z: -5});
  const far = sound(100, {x: 9, z: 0});
  const result = advanceAlert(impulse(21), {...sun, sounds: [far, first, second]});
  assert.ok(Math.abs(result.arousal - (21 - 10 / 30 + 10 + 15 + 15)) < 1e-9);
  assert.deepEqual(result.target, first.at);
  assert.equal(result.intent, 'investigate');
});

test('直晒：短时抵近尚可停手，悬停两秒觉醒、三秒活动，远处不醒；撤走后不重复施加', () => {
  function hover(distance: number): AlertInput {
    return {...sun, sounds: [sound(40 / 30, {x: distance, z: 0})]};
  }
  const one = repeat(createAlert('sun'), 30, hover(3));
  assert.equal(one.level, 0);
  assert.ok(Math.abs(one.arousal - (28 - 29 * 10 / 30)) < 1e-9);
  assert.deepEqual(repeat(one, 60), createAlert('sun'));
  const two = repeat(one, 30, hover(3));
  assert.equal(two.level, 1);
  assert.equal(two.intent, 'orient');
  const three = repeat(two, 30, hover(3));
  assert.equal(three.level, 2);
  assert.ok(Math.abs(three.arousal - (84 - 89 * 10 / 30)) < 1e-9);
  const after = repeat(three, 30);
  assert.equal(after.intent, 'investigate');
  assert.deepEqual(after.target, {x: 3, z: 0});
  assert.ok(Math.abs(three.arousal - after.arousal - 10) < 1e-9);
  assert.equal(repeat(createAlert('sun'), 300, hover(9)).level, 0);
});

test('睡眠不目视；真正看见才追，遮挡后只能查最后目视点，到期不再锁人', () => {
  const human = {x: -2, z: 1, name: 'target'};
  const visible = {...sun, visible: human};
  assert.deepEqual(advanceAlert(createAlert('sun'), visible), createAlert('sun'));
  const drone = sound(30, {x: 1, z: 0});
  const chase = advanceAlert(impulse(20), {...visible, sounds: [drone]});
  assert.equal(chase.intent, 'chase');
  assert.equal(chase.level, 2);
  assert.deepEqual(chase.lastHeard?.at, drone.at);
  assert.deepEqual(chase.target, {x: -2, z: 1});
  human.x = 4;
  const tracked = advanceAlert(chase, visible);
  assert.deepEqual(tracked.target, {x: 4, z: 1});
  human.x = 9;
  const blocked = advanceAlert(tracked, {at: origin, light: 'inside'});
  assert.equal(blocked.intent, 'search');
  assert.deepEqual(blocked.target, {x: 4, z: 1});
  assert.deepEqual(chase.target, {x: -2, z: 1});
  const nearExpiry = repeat(blocked, 118, {at: origin, light: 'inside'});
  assert.equal(nearExpiry.lastSeen?.remaining, 1);
  assert.deepEqual(advanceAlert(nearExpiry, {at: origin, light: 'inside'}), createAlert('inside'));
});

test('声音与目视记忆独立计时，不共享坐标；听到新声不能续期失去的目视', () => {
  const inside: AlertInput = {at: origin, light: 'inside'};
  const seen = advanceAlert(createAlert('inside'), {...inside, visible: {x: -1, z: 0}});
  const drone = sound(10, {x: 2, z: 0});
  const heard = advanceAlert(repeat(seen, 89, inside), {...inside, sounds: [drone]});
  assert.equal(heard.intent, 'search');
  assert.deepEqual(heard.target, {x: -1, z: 0});
  drone.at.x = 8;
  const search = repeat(heard, 30, inside);
  assert.equal(search.intent, 'investigate');
  assert.equal(search.lastSeen, undefined);
  assert.deepEqual(search.target, {x: 2, z: 0});
  assert.notEqual(search.target, search.lastHeard?.at);
  assert.notEqual(search.lastHeard?.at, heard.lastHeard?.at);
  search.target!.x = 20;
  assert.deepEqual(advanceAlert(search, inside).target, {x: 2, z: 0});
  assert.deepEqual(repeat(search, 90, inside), createAlert('inside'));
  assert.equal(repeat(impulse(20), 31).target, undefined, '重新睡去立即放弃查证');
});

test('四档走跑、伤害、攻击间隔随活性改变，日照只压制活动和狂躁跑速', () => {
  assert.deepEqual(alertStats(0, 'sun'), {walk: 0, run: 0, damage: 0, attackTicks: null});
  assert.deepEqual(alertStats(1, 'shade'), {walk: 0.25, run: 0.25, damage: 5, attackTicks: 60});
  const lights: Exposure[] = ['sun', 'shade', 'inside'];
  assert.deepEqual(lights.map(light => alertStats(2, light).run), [2, 3, 4]);
  assert.deepEqual(lights.map(light => alertStats(3, light).run), [4, 4.5, 5]);
  assert.deepEqual(alertStats(2, 'inside'), {walk: 1.125, run: 4, damage: 12, attackTicks: 39});
  assert.deepEqual(alertStats(3, 'inside'), {walk: 1.125, run: 5, damage: 20, attackTicks: 27});
});

test('步行 → 抵近 → 步行共用同一初态与坐标，重试不继承上一轮刺激', () => {
  const initial = Object.freeze(createAlert('sun'));
  const at = Object.freeze({x: 0, z: 3});
  const trial = (perSecond: number) => repeat(initial, 90, {...sun, sounds: [sound(perSecond / 30, at)]});
  const foot = trial(12);
  assert.equal(foot.level, 0);
  assert.equal(trial(40).level, 2);
  assert.deepEqual(trial(12), foot);
  assert.deepEqual(initial, createAlert('sun'));
});
