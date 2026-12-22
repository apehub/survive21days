type Cell = { x: number; y: number }
type Tree = Cell & { wood: number }
type Worker = Cell & { id: number; load: number; state: string }
type Job = { tree: Cell; returning: boolean }

const WIDTH = 12
const HEIGHT = 10
const CAPACITY = 4
const directions = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const

function same(a: Cell, b: Cell) {
  return a.x === b.x && a.y === b.y
}

function adjacent(a: Cell, b: Cell) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
}

export class Haul {
  workers: Worker[] = [{ id: 1, x: 3, y: 4, load: 0, state: 'idle' }]
  trees: Tree[] = [{ x: 9, y: 4, wood: 9 }]
  depots: Cell[] = [{ x: 1, y: 4 }]
  walls: Cell[] = [{ x: 5, y: 3 }, { x: 5, y: 4 }, { x: 5, y: 5 }]
  stock = 0
  private jobs = new Map<number, Job>()

  order(id: number, x: number, y: number) {
    const worker = this.workers.find(w => w.id === id)
    if (!worker || !this.trees.some(t => same(t, { x, y }) && t.wood > 0)) return
    const returning = worker.load >= CAPACITY
    this.jobs.set(id, { tree: { x, y }, returning })
    worker.state = returning ? 'returning' : 'approaching'
  }

  stop(id: number) {
    this.jobs.delete(id)
    const worker = this.workers.find(w => w.id === id)
    if (worker) worker.state = 'idle'
  }

  step() {
    // Stable priority: later workers see both occupied and newly claimed cells.
    for (const worker of [...this.workers].sort((a, b) => a.id - b.id)) {
      const job = this.jobs.get(worker.id)
      if (job) this.advance(worker, job)
    }
  }

  private advance(worker: Worker, job: Job) {
    const tree = this.trees.find(t => same(t, job.tree) && t.wood > 0)
    if (!tree && worker.load > 0) job.returning = true

    if (job.returning) {
      const route = this.route(worker, this.depots)
      if (!route) {
        worker.state = this.depots.length ? 'blocked-depot' : 'no-depot'
      } else if (route.next) {
        Object.assign(worker, route.next)
        worker.state = 'returning'
      } else {
        this.stock += worker.load
        worker.load = 0
        job.returning = false
        worker.state = 'unloading'
      }
      return
    }

    const targets = tree ? [tree] : this.trees.filter(t => t.wood > 0)
    if (!targets.length) {
      this.jobs.delete(worker.id)
      worker.state = 'no-trees'
      return
    }
    const route = this.route(worker, targets)
    if (!route) {
      worker.state = 'blocked-tree'
      return
    }
    const target = route.target
    job.tree = { x: target.x, y: target.y }
    if (route.next) {
      Object.assign(worker, route.next)
      worker.state = 'approaching'
      return
    }
    target.wood--
    worker.load++
    worker.state = 'harvesting'
    job.returning = worker.load === CAPACITY || target.wood === 0
  }

  // BFS ends on a work cell, never on the object. Replan each tick so a
  // removed depot, a new wall or a vacated cell takes effect immediately.
  private route<T extends Cell>(worker: Worker, targets: T[]) {
    const key = (cell: Cell) => cell.y * WIDTH + cell.x
    const seen = new Set([...this.walls, ...this.trees, ...this.depots, ...this.workers].map(key))
    const queue: { cell: Cell; next?: Cell }[] = [{ cell: worker }]
    for (let i = 0; i < queue.length; i++) {
      const { cell, next } = queue[i]
      const target = targets.find(t => adjacent(cell, t))
      if (target) return { target, next }
      for (const [dx, dy] of directions) {
        const x = cell.x + dx
        const y = cell.y + dy
        if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) continue
        const neighbor = { x, y }
        if (seen.has(key(neighbor))) continue
        seen.add(key(neighbor))
        queue.push({ cell: neighbor, next: next ?? neighbor })
      }
    }
  }
}
