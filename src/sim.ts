type Point = { x: number; y: number };
type Unit = Point & { id: number; type: string; hp: number; max: number };

export interface State {
  day: number;
  phase: 'day' | 'night' | 'won' | 'lost';
  time: number;
  wood: number;
  food: number;
  ammo: number;
  workers: number;
  guards: number;
  loggers: number;
  wave: number;
  kills: number;
  noise: number;
  log: string[];
  buildings: Unit[];
  enemies: Unit[];
  shots: (Point & { tx: number; ty: number; life: number })[];
  seed: number;
  nextId: number;
  focusId: number | null;
}

const DAY = 40;
const NIGHT = 36;
const plans = {
  wall: { cost: 10, hp: 120, name: '木墙' },
  tower: { cost: 25, hp: 75, name: '枪塔' },
  lure: { cost: 15, hp: 60, name: '诱饵' },
};

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isSite(b: Unit): boolean {
  return b.type === 'rescue' || b.type === 'supply';
}

function nearest(origin: Point, units: Unit[], range: number): Unit | undefined {
  let result: Unit | undefined;
  for (const unit of units) {
    if (unit.hp <= 0) continue;
    const d = distance(origin, unit);
    if (d <= range) {
      result = unit;
      range = d;
    }
  }
  return result;
}

export class Game {
  s: State;

  constructor(seed = 1) {
    this.s = {
      day: 1, phase: 'day', time: DAY, wood: 40, food: 12, ammo: 42,
      workers: 4, guards: 2, loggers: 2, wave: 0, kills: 0, noise: 0,
      buildings: [], enemies: [], shots: [], log: [],
      seed: seed >>> 0, nextId: 1, focusId: null,
    };
    this.build('core', 8, 6, 200);
    this.build('rescue', 3, 3, 1);
    this.build('rescue', 13, 9, 1);
    this.build('supply', 2, 9, 1);
    this.build('supply', 12, 2, 1);
    this.build('supply', 15, 5, 1);
    this.note('守住三夜。白天搜救幸存者、补充弹药，入夜前建好枪塔。');
  }

  private build(type: string, x: number, y: number, hp: number): void {
    this.s.buildings.push({ id: this.s.nextId++, type, x, y, hp, max: hp });
  }

  private note(message: string): string {
    this.s.log.unshift(message);
    if (this.s.log.length > 50) this.s.log.pop();
    return message;
  }

  act(cmd: string, x = NaN, y = NaN): string {
    const s = this.s;
    if (s.phase === 'won' || s.phase === 'lost') return '战局已结束。';
    if (cmd === 'night' || cmd === 'more' || cmd === 'less' || cmd === 'search') {
      if (s.phase !== 'day') return '只能在白天执行。';
      if (cmd === 'night') return this.nightfall();
      if (cmd === 'more' || cmd === 'less') {
        const count = s.loggers + (cmd === 'more' ? 1 : -1);
        if (count < 0 || count > s.workers) return '已达派工上限。';
        s.loggers = count;
        return `伐木 ${count} 人，采食 ${s.workers - count} 人。`;
      }
    }
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 16 || y < 0 || y > 12) {
      return '请选择地图内的格子。';
    }
    const tile = { x, y };
    const b = s.buildings.find(unit => unit.x === x && unit.y === y);
    if (cmd === 'wall' || cmd === 'tower' || cmd === 'lure') {
      if (b || nearest(tile, s.enemies, 0.8)) return '格子已被占用。';
      const plan = plans[cmd];
      if (s.wood < plan.cost) return `木材不足，需要 ${plan.cost} 木材。`;
      s.wood -= plan.cost;
      this.build(cmd, x, y, plan.hp);
      return this.note(`${plan.name}已建成，消耗 ${plan.cost} 木材。`);
    }
    if (cmd === 'repair') {
      if (!b || isSite(b) || b.hp <= 0) return '这里没有可修理的建筑。';
      if (b.hp >= b.max) return '建筑完好，无需修理。';
      if (s.wood < 5) return '修理需要 5 木材。';
      const restored = Math.min(50, b.max - b.hp);
      b.hp += restored;
      s.wood -= 5;
      return this.note(`修理完成，恢复 ${restored} 点耐久。`);
    }
    if (cmd === 'search') {
      if (!b || !isSite(b)) return '请选择尚未探索的救援点或补给点。';
      if (s.food < 3) return '探索需要 3 食物。';
      s.food -= 3;
      s.noise += 2;
      s.buildings = s.buildings.filter(unit => unit !== b);
      if (b.type === 'rescue') {
        s.workers++;
        s.guards++;
        return this.note('救出 1 名工人和 1 名守军，噪音 +2。');
      }
      s.wood += 10;
      s.ammo += 32;
      return this.note('找到 10 木材、32 发弹药，噪音 +2。');
    }
    if (cmd === 'focus') {
      const target = nearest(tile, s.enemies, 1.5);
      if (!target) return '附近没有敌人。';
      s.focusId = target.id;
      return '射程内的守军与枪塔将优先集火该敌人。';
    }
    return '未知指令。';
  }

  private nightfall(): string {
    const s = this.s;
    s.phase = 'night';
    s.time = NIGHT;
    const shortage = Math.max(0, s.workers + s.guards - s.food);
    s.food = Math.max(0, s.food - s.workers - s.guards);
    s.noise += shortage;
    if (shortage) this.note(`缺少 ${shortage} 份口粮，饥饿引起骚动。`);
    return this.note(`第 ${s.day} 夜来临，${s.noise >= 4 ? '噪音引来了更多敌人！' : '准备迎战三波敌人！'}`);
  }

  private dawn(): void {
    const s = this.s;
    s.enemies = [];
    s.shots = [];
    s.focusId = null;
    if (s.day === 3) {
      s.phase = 'won';
      this.note('天亮了！营地守住了三夜。');
      return;
    }
    s.day++;
    s.phase = 'day';
    s.time = DAY;
    s.noise = 0;
    s.wave = 0;
    s.ammo += 30;
    this.note(`第 ${s.day} 天，残敌退散。回收 30 发弹药。`);
  }

  // The generator and all combat clocks are part of the save, not the instance.
  private roll(limit: number): number {
    this.s.seed = (Math.imul(1664525, this.s.seed) + 1013904223) >>> 0;
    return Math.floor(this.s.seed / 4294967296 * limit);
  }

  private spawn(): void {
    const s = this.s;
    s.wave++;
    const count = 1 + 2 * s.day + s.wave + Math.floor(s.noise / 4);
    const brutes = s.day > 1 ? s.day - 2 + Number(s.wave === 3) : 0;
    for (let i = 0; i < count; i++) {
      const side = this.roll(4);
      const x = side < 2 ? this.roll(17) : side === 2 ? 0 : 16;
      const y = side >= 2 ? this.roll(13) : side === 0 ? 0 : 12;
      const type = i < brutes ? 'brute' : this.roll(6) < s.day ? 'runner' : 'walker';
      const hp = type === 'brute' ? 72 : type === 'runner' ? 18 : 24;
      s.enemies.push({ id: s.nextId++, type, x, y, hp, max: hp });
    }
    this.note(`第 ${s.wave} 波：${count} 名敌人逼近${brutes ? '，有重型敌人！' : '。'}`);
  }

  private fire(source: Unit): void {
    const s = this.s;
    const armed = s.ammo > 0;
    const tower = source.type === 'tower';
    const range = !armed ? 1.5 : tower ? 5.6 : 4.5;
    const focus = s.enemies.find(e => e.id === s.focusId && e.hp > 0);
    const target = focus && distance(source, focus) <= range ? focus : nearest(source, s.enemies, range);
    if (!target) return;
    if (armed) {
      if (--s.ammo === 0) this.note('弹药耗尽，防守者改用近战！');
      s.shots.push({ x: source.x, y: source.y, tx: target.x, ty: target.y, life: 0.2 });
    }
    target.hp -= armed ? (tower ? 16 : 10) : (tower ? 8 : 6);
    if (target.hp <= 0) {
      s.kills++;
      if (s.focusId === target.id) s.focusId = null;
    }
  }

  private fight(core: Unit, tick: number): void {
    const s = this.s;
    if (tick % 10 === 0) {
      for (const b of s.buildings) if (b.type === 'tower') this.fire(b);
      for (let i = 0; i < s.guards; i++) this.fire(core);
      s.enemies = s.enemies.filter(e => e.hp > 0);
    }
    const defenses = s.buildings.filter(b => !isSite(b));
    const lures = defenses.filter(b => b.type === 'lure');
    for (const enemy of s.enemies) {
      const blocker = nearest(enemy, defenses, 0.85);
      if (blocker) {
        if (tick % 10 === 9) {
          blocker.hp = Math.max(0, blocker.hp - (enemy.type === 'brute' ? 24 : 9));
          if (blocker.hp === 0 && blocker !== core) this.note(`防线被突破：(${blocker.x}, ${blocker.y}) 建筑损毁。`);
        }
        continue;
      }
      const goal = nearest(enemy, lures, 6) ?? core;
      const speed = enemy.type === 'runner' ? 0.16 : enemy.type === 'brute' ? 0.075 : 0.1;
      const factor = speed / distance(enemy, goal);
      enemy.x += (goal.x - enemy.x) * factor;
      enemy.y += (goal.y - enemy.y) * factor;
    }
    s.buildings = s.buildings.filter(b => b === core || b.hp > 0);
  }

  step(): void {
    const s = this.s;
    if (s.phase === 'won' || s.phase === 'lost') return;
    const core = s.buildings.find(b => b.type === 'core');
    if (core && core.hp > 0) {
      const remaining = Math.round(s.time * 10) - 1;
      s.time = remaining / 10;
      if (s.phase === 'day') {
        if (remaining % 50 === 0) {
          s.wood += s.loggers * 2;
          s.food += s.workers - s.loggers;
        }
        if (remaining === 0) this.nightfall();
        return;
      }
      const tick = NIGHT * 10 - remaining - 1;
      s.shots = s.shots.filter(shot => (shot.life -= 0.1) > 0);
      if (tick % 120 === 0) this.spawn();
      this.fight(core, tick);
      if (core.hp > 0) {
        if (remaining === 0) this.dawn();
        return;
      }
    }
    s.phase = 'lost';
    this.note('核心被摧毁，营地失守。');
  }
}
