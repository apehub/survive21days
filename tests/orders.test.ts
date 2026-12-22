import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Haul, CAPACITY, HEIGHT, WIDTH, type Cell, type Tree, type Worker } from '../src/rts/haul'

const pos = ({ x, y }: Cell) => ({ x, y })
const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

function tick(h: Haul) {
  const before = h.workers.map(pos)
  h.step()
  const occupied = new Set<number>()
  for (const [i, w] of h.workers.entries()) {
    assert.ok(distance(before[i], w) <= 1, '每人每步至多走一格')
    assert.ok(w.x >= 0 && w.x < WIDTH && w.y >= 0 && w.y < HEIGHT)
    assert.ok(![...h.walls, ...h.trees, ...h.depots].some(c => !distance(w, c)))
    assert.ok(!occupied.has(w.y * WIDTH + w.x), '不能重叠')
    occupied.add(w.y * WIDTH + w.x)
    for (let j = 0; j < i; j++) {
      assert.ok(distance(before[i], h.workers[j]) || distance(before[j], w), '不能穿过彼此换位')
    }
  }
}

function until(h: Haul, done: () => boolean) {
  for (let i = 0; i < 150 && !done(); i++) tick(h)
  assert.ok(done(), JSON.stringify(h.workers))
}

test('移动精确到格，遇封路等待，恢复通行后绕墙抵达并停下', () => {
  const h = new Haul()
  const w = h.workers[0]
  const end = { x: 8, y: 4 }
  assert.equal(h.move(1, end.x, end.y), true)
  assert.equal(w.state, 'moving')
  assert.deepEqual(h.target(1), end)
  const start = pos(w)
  const barrier = Array.from({ length: HEIGHT }, (_, y) => ({ x: 6, y }))
  h.walls.push(...barrier)
  tick(h)
  assert.equal(w.state, 'blocked-move')
  assert.deepEqual(pos(w), start)
  assert.deepEqual(h.target(1), end)
  h.walls.pop()
  tick(h)
  assert.equal(w.state, 'moving')
  assert.deepEqual(h.target(1), end)
  until(h, () => !distance(w, end))
  assert.equal(w.state, 'idle')
  assert.equal(h.target(1), undefined)
  tick(h)
  assert.deepEqual(pos(w), end)
})

test('无效指令拒绝且不覆盖旧任务，目标坐标为只读快照', () => {
  const h = new Haul()
  const tree = pos(h.trees[0])
  h.trees.push({ x: 2, y: 2, wood: 0 })
  assert.equal(h.order(1, tree.x, tree.y), true)
  assert.equal(h.order(1, 2, 2), false)
  assert.equal(h.order(1, 2, 3), false)
  assert.equal(h.order(5, tree.x, tree.y), false)
  assert.equal(h.move(5, 3, 2), false)
  assert.equal(h.deliver(5), false)
  assert.equal(h.target(5), undefined)
  assert.equal(h.deliver(1), false)
  for (const { x, y } of [...h.walls, ...h.trees, ...h.depots]) assert.equal(h.move(1, x, y), false)
  for (const [x, y] of [[-1, 0], [WIDTH, 1], [0, -1], [1, HEIGHT], [0.5, 2], [1, 2.5], [NaN, 0]]) {
    assert.equal(h.move(1, x, y), false)
    assert.equal(h.order(1, x, y), false)
  }
  h.target(1)!.x = 0
  assert.deepEqual(h.target(1), tree)
  assert.equal(h.workers[0].state, 'approaching')
  until(h, () => h.workers[0].load === 1)
})

test('半载改令、停止和再出发都保货；手动送至就近可达仓库后不再采集', () => {
  const h = new Haul()
  const w = h.workers[0]
  h.order(1, 9, 4)
  until(h, () => w.load === 2)
  assert.equal(h.move(1, 10, 8), true)
  tick(h)
  h.stop(1)
  const stopped = pos(w)
  tick(h)
  assert.deepEqual(pos(w), stopped)
  assert.equal(h.target(1), undefined)
  assert.equal(w.load, 2)
  assert.equal(h.move(1, 10, 8), true)
  until(h, () => w.state === 'idle')
  assert.equal(w.load, 2)
  const near = { x: 10, y: 5 }
  h.depots.push(near)
  assert.equal(h.deliver(1), true)
  assert.deepEqual(h.target(1), near)
  tick(h)
  assert.equal(w.load, 2)
  assert.equal(h.stock, 0)
  until(h, () => h.stock === 2)
  assert.equal(distance(w, near), 1)
  assert.equal(w.state, 'unloading')
  assert.deepEqual(h.target(1), near)
  const arrival = pos(w)
  for (let i = 0; i < 50; i++) tick(h)
  assert.deepEqual(pos(w), arrival)
  assert.equal(w.state, 'idle')
  assert.equal(h.target(1), undefined)
  assert.equal(h.trees[0].wood, 7)
  assert.equal(h.stock, 2)
})

test('手动交货时断路和拆仓保货，恢复后改派；无仓时新送货指令不抢任务', () => {
  const h = new Haul()
  const w = h.workers[0]
  w.load = 3
  h.depots.length = 0
  h.move(1, 8, 4)
  assert.equal(h.deliver(1), false)
  assert.deepEqual(h.target(1), { x: 8, y: 4 })
  h.depots.push({ x: 1, y: 4 })
  assert.equal(h.deliver(1), true)
  h.walls.push({ x: 0, y: 4 }, { x: 2, y: 4 }, { x: 1, y: 3 }, { x: 1, y: 5 })
  tick(h)
  assert.equal(w.state, 'blocked-depot')
  h.depots.length = 0
  tick(h)
  assert.equal(w.state, 'no-depot')
  assert.equal(h.target(1), undefined)
  assert.equal(w.load, 3)
  h.depots.push({ x: 1, y: 4 }, { x: 9, y: 8 })
  tick(h)
  assert.deepEqual(h.target(1), h.depots[1])
  until(h, () => h.stock === 3)
  assert.equal(distance(w, h.depots[1]), 1)
})

for (const wood of [CAPACITY + 1, 1]) {
  test(`树存量 ${wood}：采下满载或末份时仍面向树，返程才切换到实际仓库`, () => {
    const h = new Haul()
    const tree: Tree = { x: 4, y: 4, wood }
    h.trees = [tree]
    h.depots = [{ x: 1, y: 9 }, { x: 3, y: 1 }]
    h.order(1, tree.x, tree.y)
    const w = h.workers[0]
    until(h, () => w.load === Math.min(wood, CAPACITY))
    assert.equal(w.state, 'harvesting')
    assert.deepEqual(h.target(1), pos(tree))
    tick(h)
    assert.equal(w.state, 'returning')
    assert.deepEqual(h.target(1), h.depots[1])
    h.depots.pop()
    tick(h)
    assert.deepEqual(h.target(1), h.depots[0])
    until(h, () => w.state === 'unloading')
    assert.deepEqual(h.target(1), h.depots[0])
  })
}

test('三人循环互换目标不穿插，打乱数组顺序仍得到相同轨迹', () => {
  function run(reverse: boolean) {
    const h = new Haul()
    const cells: Cell[] = [{ x: 3, y: 4 }, { x: 4, y: 4 }, { x: 6, y: 4 }]
    h.workers = cells.map((c, i): Worker => ({ ...c, id: i + 1, state: 'idle', load: i }))
    if (reverse) h.workers.reverse()
    for (const w of h.workers) {
      const end = cells[w.id % cells.length]
      assert.equal(h.move(w.id, end.x, end.y), true)
    }
    const trace: Cell[][] = []
    until(h, () => {
      trace.push([...h.workers].sort((a, b) => a.id - b.id).map(pos))
      return h.workers.every(w => w.state === 'idle')
    })
    for (const w of h.workers) {
      assert.deepEqual(pos(w), cells[w.id % cells.length])
      assert.equal(w.load, w.id - 1)
    }
    return trace
  }
  assert.deepEqual(run(false), run(true))
})

test('单格通道利用错车位避让，对向采运和最后一份木材均可交付', () => {
  const h = new Haul()
  h.walls = []
  for (let x = 0; x < WIDTH; x++) {
    h.walls.push({ x, y: 3 }, { x, y: 6 })
    if (x !== 5) h.walls.push({ x, y: 5 })
  }
  h.workers.push({ ...h.workers[0], id: 2, x: 7 })
  for (const w of h.workers) h.order(w.id, 9, 4)
  until(h, () => h.stock === 9)
  assert.ok(h.workers.every(w => w.load === 0))
})

test('同一目的地被占时等待，不推走已停止工人；腾出后自行继续', () => {
  const h = new Haul()
  const w = h.workers[0]
  h.workers.push({ ...w, id: 2, x: 4 })
  h.move(1, 4, 4)
  h.stop(2)
  for (let i = 0; i < 5; i++) tick(h)
  assert.equal(w.state, 'blocked-move')
  assert.deepEqual(pos(h.workers[1]), { x: 4, y: 4 })
  h.move(2, 4, 5)
  until(h, () => w.state === 'idle')
  assert.deepEqual(pos(w), { x: 4, y: 4 })
})
