export type Cell = { x: number; y: number }
export type Tree = Cell & { wood: number }
export type Worker = Cell & { id: number; load: number; state: string }

type Job =
  | { kind: 'move'; target: Cell }
  | { kind: 'deliver'; target?: Cell }
  | { kind: 'haul'; tree: Cell; returning: boolean; target?: Cell }

type Goal<T extends Cell = Cell> = (cell: Cell) => T | undefined
type Waiting = { worker: Worker; job: Job; goal: Goal }

export const WIDTH = 12
export const HEIGHT = 10
export const CAPACITY = 4
const directions = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const

function inside({ x, y }: Cell) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT
}

function same(a: Cell, b: Cell) {
  return a.x === b.x && a.y === b.y
}

function beside<T extends Cell>(targets: T[]): Goal<T> {
  return cell => targets.find(t => Math.abs(cell.x - t.x) + Math.abs(cell.y - t.y) === 1)
}

export class Haul {
  workers: Worker[] = [{ id: 1, x: 3, y: 4, load: 0, state: 'idle' }]
  trees: Tree[] = [{ x: 9, y: 4, wood: 9 }]
  depots: Cell[] = [{ x: 1, y: 4 }]
  walls: Cell[] = [{ x: 5, y: 3 }, { x: 5, y: 4 }, { x: 5, y: 5 }]
  stock = 0
  private jobs = new Map<number, Job>()

  private get obstacles() {
    return [...this.walls, ...this.trees, ...this.depots]
  }

  // The object of this tick's action, not the next step or next phase.
  target(id: number): Cell | undefined {
    const target = this.jobs.get(id)?.target
    return target && { x: target.x, y: target.y }
  }

  move(id: number, x: number, y: number): boolean {
    const worker = this.workers.find(w => w.id === id)
    const target = { x, y }
    if (!worker || !inside(target) || this.obstacles.some(c => same(c, target))) return false
    if (same(worker, target)) {
      this.stop(id)
    } else {
      this.jobs.set(id, { kind: 'move', target })
      worker.state = 'moving'
    }
    return true
  }

  deliver(id: number): boolean {
    const worker = this.workers.find(w => w.id === id)
    if (!worker || !worker.load || !this.depots.length) return false
    const target = this.route(worker, beside(this.depots))?.target
    this.jobs.set(id, { kind: 'deliver', target })
    worker.state = 'returning'
    return true
  }

  order(id: number, x: number, y: number): boolean {
    const worker = this.workers.find(w => w.id === id)
    const tree = { x, y }
    if (!worker || !inside(tree) || !this.trees.some(t => same(t, tree) && t.wood > 0)) return false
    const returning = worker.load >= CAPACITY
    const target = returning ? this.route(worker, beside(this.depots))?.target : tree
    this.jobs.set(id, { kind: 'haul', tree, returning, target })
    worker.state = returning ? 'returning' : 'approaching'
    return true
  }

  stop(id: number) {
    this.jobs.delete(id)
    const worker = this.workers.find(w => w.id === id)
    if (worker) worker.state = 'idle'
  }

  step() {
    // Stable priority: later workers see both occupied and newly claimed cells.
    const waiting: Waiting[] = []
    for (const worker of [...this.workers].sort((a, b) => a.id - b.id)) {
      const job = this.jobs.get(worker.id)
      if (!job) continue
      const goal = this.advance(worker, job)
      if (goal) waiting.push({ worker, job, goal })
    }
    if (waiting.length) this.makeRoom(waiting)
  }

  // Only a worker that did not move or work can be asked to give way.
  private advance(worker: Worker, job: Job): Goal | undefined {
    if (job.kind === 'move') {
      const goal = (cell: Cell) => same(cell, job.target) ? job.target : undefined
      const route = this.route(worker, goal)
      if (!route) {
        worker.state = 'blocked-move'
        return goal
      }
      if (route.next) Object.assign(worker, route.next)
      if (same(worker, job.target)) this.stop(worker.id)
      else worker.state = 'moving'
      return
    }

    if (job.kind === 'deliver' && !worker.load) {
      this.stop(worker.id)
      return
    }
    const tree = job.kind === 'haul' ? this.trees.find(t => same(t, job.tree) && t.wood > 0) : undefined
    if (job.kind === 'haul' && !tree && worker.load > 0) job.returning = true
    if (job.kind === 'deliver' || job.returning) {
      const goal = beside(this.depots)
      const route = this.route(worker, goal)
      job.target = route?.target
      if (!route) {
        worker.state = this.depots.length ? 'blocked-depot' : 'no-depot'
        if (this.depots.length) return goal
      } else if (route.next) {
        Object.assign(worker, route.next)
        worker.state = 'returning'
      } else {
        this.stock += worker.load
        worker.load = 0
        if (job.kind === 'haul') job.returning = false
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
    const goal = beside(targets)
    const route = this.route(worker, goal)
    if (!route) {
      job.target = tree
      worker.state = 'blocked-tree'
      return goal
    }
    const target = route.target
    job.tree = job.target = { x: target.x, y: target.y }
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

  // Plan without the stalled workers to find who is blocking whom. Let one
  // blocker take a real, unoccupied step towards the nearest passing place.
  private makeRoom(waiting: Waiting[]) {
    // A finished harvester may still be standing in the only depot entrance.
    // Explicitly stopped, arrived or manually unloaded workers stay put.
    const finished = this.workers.filter(w => w.state === 'no-trees').sort((a, b) => a.id - b.id)
    const stalled = new Set([...waiting.map(w => w.worker), ...finished])
    if (stalled.size < 2) return
    const plans = waiting.map(w => ({ ...w, route: this.route(w.worker, w.goal, stalled) }))
    for (const { route } of plans) {
      if (!route) continue
      const onPath = (cell: Cell) => route.path.some(c => same(c, cell))
      for (const worker of stalled) {
        if (!onPath(worker)) continue
        const plan = plans.find(p => p.worker === worker)
        if (plan && !plan.route) continue
        const next = this.route(worker, cell => onPath(cell) ? undefined : cell)?.next
        if (!next) continue
        Object.assign(worker, next)
        if (plan?.route) {
          const { job } = plan
          job.target = plan.route.target
          if (job.kind === 'move') worker.state = 'moving'
          else worker.state = job.kind === 'deliver' || job.returning ? 'returning' : 'approaching'
        }
        return
      }
    }
  }

  // Replan every tick so removed depots, new walls and vacated cells take effect.
  private route<T extends Cell>(worker: Worker, goal: Goal<T>, ignore?: Set<Worker>) {
    const key = (cell: Cell) => cell.y * WIDTH + cell.x
    const seen = new Set([...this.obstacles, ...this.workers.filter(w => !ignore?.has(w))].map(key))
    const queue: { cell: Cell; parent: number }[] = [{ cell: worker, parent: -1 }]
    for (let i = 0; i < queue.length; i++) {
      const { cell } = queue[i]
      const target = goal(cell)
      if (target) {
        const path: Cell[] = []
        for (let j = i; j > 0; j = queue[j].parent) path.push(queue[j].cell)
        return { target, next: path.at(-1), path }
      }
      for (const [dx, dy] of directions) {
        const neighbor = { x: cell.x + dx, y: cell.y + dy }
        if (!inside(neighbor) || seen.has(key(neighbor))) continue
        seen.add(key(neighbor))
        queue.push({ cell: neighbor, parent: i })
      }
    }
  }
}
