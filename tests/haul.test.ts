import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Haul } from '../src/rts/haul';

type Cell = { x: number; y: number };
const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const total = (h: Haul) => h.stock + h.trees.reduce((n, t) => n + t.wood, 0)
  + h.workers.reduce((n, w) => n + w.load, 0);

// 只核对可观察到的每步转移，不依赖状态名称、寻路平局顺序或作业间隔。
function tick(h: Haul) {
  const before = h.workers.map(w => ({ ...w }));
  const trees = h.trees.map(t => ({ ...t }));
  const wood = total(h);
  const stock = h.stock;
  h.step();
  assert.equal(total(h), wood, '树、背包与库存之和必须守恒');
  assert.equal(h.workers.length, before.length);
  for (const t of h.trees) assert.ok(Number.isInteger(t.wood) && t.wood >= 0);
  let delivered = 0;
  for (const w of h.workers) {
    const prev = before.find(p => p.id === w.id)!;
    assert.ok(Number.isInteger(w.x) && w.x >= 0 && w.x < 12);
    assert.ok(Number.isInteger(w.y) && w.y >= 0 && w.y < 10);
    assert.ok(distance(prev, w) <= 1, '不能斜走或瞬移');
    assert.ok(![...h.walls, ...h.trees, ...h.depots].some(c => distance(w, c) === 0), '不可进入障碍格');
    assert.ok(Number.isInteger(w.load) && w.load >= 0 && w.load <= 4);
    const adjacent = (c: Cell) => distance(prev, c) === 1 || distance(w, c) === 1;
    if (w.load > prev.load) {
      assert.equal(w.load - prev.load, 1, '每人每步最多采一木');
      assert.ok(trees.some(t => {
        const remaining = h.trees.find(c => distance(t, c) === 0)?.wood ?? 0;
        return adjacent(t) && t.wood > remaining;
      }), '只能采邻树');
    } else if (w.load < prev.load) {
      assert.ok(h.depots.some(adjacent), '不能远程卸货');
      delivered += prev.load - w.load;
    }
  }
  assert.equal(h.stock - stock, delivered, '库存只能来自实际卸货');
}

function until(h: Haul, done: () => boolean) {
  for (let i = 0; i < 1000 && !done(); i++) tick(h);
  assert.ok(done(), `物流超时：${JSON.stringify(h)}`);
}

function openField() {
  const h = new Haul();
  h.walls.length = 0;
  Object.assign(h.workers[0], { x: 2, y: 4 });
  Object.assign(h.trees[0], { x: 9, y: 4 });
  h.depots.splice(0, h.depots.length, { x: 1, y: 4 });
  return h;
}

test('一次指令绕墙往返，满载两趟后送尾货，耗尽不重复结算', () => {
  const h = new Haul();
  assert.deepEqual(h.workers.map(w => [w.id, w.load]), [[1, 0]]);
  assert.deepEqual(h.trees.map(t => t.wood), [9]);
  assert.ok(h.walls.length && h.depots.length);
  assert.equal(h.stock, 0);
  const { x, y } = h.trees[0];
  const start = { ...h.workers[0] };
  h.order(1, x, y);
  assert.equal(distance(start, h.workers[0]), 0);
  assert.equal(h.stock, 0);
  assert.equal(h.workers[0].load, 0);
  assert.equal(h.trees[0].wood, 9);
  for (const [load, stock] of [[4, 4], [4, 8], [1, 9]]) {
    until(h, () => h.workers[0].load === load);
    assert.equal(h.stock, stock - load);
    until(h, () => h.workers[0].load === 0);
    assert.equal(h.stock, stock);
  }
  for (let i = 0; i < 50; i++) tick(h);
  assert.equal(h.stock, 9);
});

for (const reason of ['仓库消失', '道路封死']) {
  test(`${reason}时保留在途木材，恢复后不用重发命令`, () => {
    const h = openField();
    h.order(1, 9, 4);
    until(h, () => h.workers[0].load === 4);
    if (reason === '仓库消失') h.depots.length = 0;
    else for (let y = 0; y < 10; y++) h.walls.push({ x: 5, y });
    for (let i = 0; i < 100; i++) {
      tick(h);
      assert.equal(h.workers[0].load, 4);
      assert.equal(h.stock, 0);
    }
    if (reason === '仓库消失') h.depots.push({ x: 1, y: 4 });
    else h.walls.pop(); // 只开放最下方一格，原来的直线路径仍不通。
    until(h, () => h.stock === 9);
  });
}

test('原仓库被封时自动改派到更远的可达仓库', () => {
  const h = openField();
  h.order(1, 9, 4);
  until(h, () => h.workers[0].load === 4);
  h.walls.push({ x: 0, y: 4 }, { x: 2, y: 4 }, { x: 1, y: 3 }, { x: 1, y: 5 });
  h.depots.push({ x: 0, y: 9 });
  until(h, () => h.stock === 9);
});

test('半载停止保留位置和负重，再下令继续采运', () => {
  const h = openField();
  h.order(1, 9, 4);
  until(h, () => h.workers[0].load === 2);
  const pos = { ...h.workers[0] };
  h.stop(1);
  for (let i = 0; i <= 100; i++) {
    if (i) tick(h);
    assert.equal(distance(pos, h.workers[0]), 0);
    assert.equal(h.workers[0].load, 2);
    assert.equal(h.trees[0].wood, 7);
    assert.equal(h.stock, 0);
  }
  h.order(1, 9, 4);
  until(h, () => h.stock === 9);
});

test('先采指定远树，耗尽后自动转采另一棵树', () => {
  const h = openField();
  h.trees.push({ x: 2, y: 2, wood: 3 });
  h.order(1, 9, 4);
  until(h, () => h.workers[0].load === 1);
  assert.equal(h.trees[0].wood, 8);
  until(h, () => h.stock === 12);
});

test('两名工人同时采同一棵树，末份木料不能重复领取', () => {
  const h = openField();
  h.workers[0].x = 8;
  h.workers.push({ ...h.workers[0], id: 2, x: 9, y: 3 });
  h.order(1, 9, 4);
  h.order(2, 9, 4);
  const collectors = new Set<number>();
  until(h, () => {
    for (const w of h.workers) if (w.load > 0) collectors.add(w.id);
    return h.stock === 9;
  });
  assert.equal(collectors.size, 2);
  assert.ok(h.workers.every(w => w.load === 0));
});
