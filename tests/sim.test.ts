import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/sim';

function building(game: Game, type: string) {
  const target = game.s.buildings.find(b => b.type === type);
  assert.ok(target, `缺少 ${type}`);
  return target;
}

function vacant(game: Game): [number, number] {
  for (let y = 5; y <= 7; y++) {
    for (let x = 5; x <= 11; x++) {
      if (!game.s.buildings.some(b => b.x === x && b.y === y)) return [x, y];
    }
  }
  assert.fail('核心周边没有空地');
}

// 拒绝指令时允许追加反馈日志，但不能改变玩法状态。
function unchanged(game: Game, command: string, x?: number, y?: number) {
  const before = structuredClone(game.s);
  const feedback = game.act(command, x, y);
  assert.match(feedback, /\p{Script=Han}/u);
  assert.deepEqual({ ...game.s, log: before.log }, before, `${command} (${x}, ${y})`);
}

function advanceUntil(game: Game, done: () => boolean) {
  for (let i = 0; i < 6000; i++) {
    if (done()) return;
    game.step();
  }
  assert.fail(`推进超时：第 ${game.s.day} 天，${game.s.phase}，剩余 ${game.s.time} 秒`);
}

test('越界、核心和已占用的格子不能建造', () => {
  const game = new Game(1);
  game.s.wood = 100;
  for (const [x, y] of [[-1, 6], [17, 6], [8, -1], [8, 13], [8, 6]]) {
    unchanged(game, 'wall', x, y);
  }
  const tile = vacant(game);
  game.act('wall', ...tile);
  assert.equal(game.s.wood, 90);
  unchanged(game, 'tower', ...tile);
});

for (const [type, cost] of [['wall', 10], ['tower', 25], ['lure', 15]] as const) {
  test(`${type} 少一木不能建，刚好够时只扣一次`, () => {
    const game = new Game(2);
    const [x, y] = vacant(game);
    const count = game.s.buildings.length;
    game.s.wood = cost - 1;
    unchanged(game, type, x, y);
    game.s.wood = cost;
    assert.match(game.act(type, x, y), /\p{Script=Han}/u);
    assert.equal(game.s.wood, 0);
    assert.equal(game.s.buildings.length, count + 1);
    assert.ok(game.s.buildings.some(b => b.type === type && b.x === x && b.y === y && b.hp > 0));
  });
}

test('修理不能透支木材、超出血量上限或重复收费', () => {
  const game = new Game(3);
  game.s.wood = 14;
  game.act('wall', ...vacant(game));
  const wall = building(game, 'wall');
  wall.hp = wall.max - 1;
  assert.equal(game.s.wood, 4);
  unchanged(game, 'repair', wall.x, wall.y);
  game.s.wood = 10;
  game.act('repair', wall.x, wall.y);
  assert.equal(game.s.wood, 5);
  assert.equal(building(game, 'wall').hp, wall.max);
  unchanged(game, 'repair', wall.x, wall.y);
});

for (const type of ['rescue', 'supply']) {
  test(`${type} 搜索需要三食物，同一地点不能重复领取`, () => {
    const game = new Game(4);
    const { x, y } = building(game, type);
    game.s.food = 2;
    unchanged(game, 'search', x, y);
    game.s.food = 3;
    const before = structuredClone(game.s);
    game.act('search', x, y);
    assert.notDeepEqual({ ...game.s, log: before.log, food: before.food }, before);
    assert.ok(game.s.food >= 0);
    // 补足下一次费用，排除余额不足导致的假阳性。
    game.s.food = 10;
    unchanged(game, 'search', x, y);
  });
}

test('伐木人数始终在零与工人总数之间', () => {
  const game = new Game(5);
  const workers = game.s.workers;
  assert.ok(workers > 0);
  for (const cmd of ['less', 'more', 'less']) {
    for (let i = 0; i < workers + 2; i++) {
      game.act(cmd);
      assert.ok(game.s.loggers >= 0 && game.s.loggers <= workers);
    }
    assert.equal(game.s.loggers, cmd === 'more' ? workers : 0);
  }
});

test('单步推进 0.1 秒，白天倒计时结束自动入夜', () => {
  const game = new Game(6);
  assert.equal(game.s.day, 1);
  assert.equal(game.s.phase, 'day');
  const initial = game.s.time;
  game.step();
  assert.ok(Math.abs(initial - game.s.time - 0.1) < 1e-8);
  advanceUntil(game, () => game.s.phase === 'night');
  assert.equal(game.s.day, 1);
});

function replay(a: Game, b: Game, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    a.step();
    b.step();
    if (i % 10 === 0) assert.deepEqual(a.s, b.s, `第 ${i + 1} 步`);
  }
  assert.deepEqual(a.s, b.s);
}

test('相同种子、步序及指令产生相同反馈和战局', () => {
  const a = new Game(12345);
  const b = new Game(12345);
  const { x, y } = building(a, 'rescue');
  const tile = vacant(a);
  assert.equal(a.act('search', x, y), b.act('search', x, y));
  assert.equal(a.act('wall', ...tile), b.act('wall', ...tile));
  replay(a, b, 20);
  assert.equal(a.act('night'), b.act('night'));
  assert.equal(a.s.phase, 'night');
  replay(a, b, 500);
});

test('夜战中途 JSON 恢复后，后续战局不依赖新实例的种子', () => {
  const game = new Game(77);
  game.act('night');
  advanceUntil(game, () => game.s.enemies.length > 0);
  const restored = new Game(999);
  restored.s = JSON.parse(JSON.stringify(game.s));
  assert.deepEqual(restored.s, game.s);
  replay(game, restored, 500);
});

function assertStopped(game: Game, outcome: 'won' | 'lost') {
  assert.equal(game.s.phase, outcome);
  const final = structuredClone(game.s);
  for (let i = 0; i < 100; i++) game.step();
  assert.deepEqual(game.s, final);
  unchanged(game, 'night');
  unchanged(game, 'wall', ...vacant(game));
  unchanged(game, 'more');
}

test('核心被摧毁后失败，模拟和指令均不能继续', () => {
  const game = new Game(8);
  game.act('night');
  building(game, 'core').hp = 0;
  game.step();
  assertStopped(game, 'lost');
});

test('前三夜逐夜结算，只有守住第三夜才胜利', () => {
  const game = new Game(9);
  // 隔离战斗平衡调整，只验证昼夜和结局转换，不依赖波次数或刷怪时间。
  const core = building(game, 'core');
  core.hp = core.max = 1_000_000;
  game.s.guards = 100;
  game.s.ammo = 100_000;
  game.s.food = 100_000;
  for (let day = 1; day <= 3; day++) {
    assert.equal(game.s.day, day);
    assert.equal(game.s.phase, 'day');
    game.act('night');
    assert.equal(game.s.phase, 'night');
    advanceUntil(game, () => game.s.phase !== 'night');
  }
  assert.equal(game.s.day, 3);
  assertStopped(game, 'won');
});
