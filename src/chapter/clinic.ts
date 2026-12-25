// 盐湾诊所局部坐标，单位米；原点在屋内，+X 向东，+Z 向南。true 表示门已打开。
export type Point = {x: number; z: number};
type Gates = {front: boolean; rear: boolean};
export type Doors = Gates & {apron?: boolean; shop?: boolean}; // 缺省 shop 不扩展空运场地。
export function hasShop(doors?: Doors) { return !!doors?.apron && doors.shop !== undefined; }
export function gateMask(doors: Doors) {
  return Number(doors.front) + 2 * Number(doors.rear) + (hasShop(doors) ? (doors.shop ? 8 : 4) : 0);
}
export const clinicPoints = {
  south: {x: 0, z: 9}, north: {x: 3, z: -8}, bedside: {x: 2.75, z: -1.35},
  porch: {x: 0, z: 6}, street: {x: 0, z: 11},
} satisfies Record<string, Point>;
export const apronPoints = {
  landing: {x: -8, z: 19}, crate: {x: -10, z: 21}, aircraft: {x: 6.5, z: 20},
  step: {x: 5.18, z: 20}, rally: {x: 4.35, z: 20},
} satisfies Record<string, Point>;

export const shopPoints = {
  side: {x: 16, z: 11.9}, outside: {x: 16, z: 13}, qi: {x: 19.6, z: 7.5},
} satisfies Record<string, Point>;

type Box = readonly [west: number, north: number, east: number, south: number];
const patch: Box = [-12, -12, 12, 12];
const extended: Box = [-12, -12, 12, 28];
const district: Box = [-12, -12, 28, 28];
const shop: Box = [14, 2, 24, 12];
const shopAwning: Box = [14, 12, 18, 13.5];
const side: Box = [15.1, 11.8, 16.9, 12];
const roof: Box = [-6, -5, 6, 5];
const porch: Box = [-2, 5, 2, 7];
const awning: Box = [-6, -7.5, 6, -5];
const front: Box = [-0.75, 4.8, 0.75, 5];
const rear: Box = [2, -5, 4, -4.8];
const fixed: Box[] = [
  [-6, -5, -5.8, 5], [5.8, -5, 6, 5],
  [-5.8, 4.8, front[0], 5], [front[2], 4.8, 5.8, 5],
  [-5.8, -5, rear[0], -4.8], [rear[2], -5, 5.8, -4.8],
  [-5.8, 0.7, -3, 0.9], [-0.8, 0.7, 5.8, 0.9], // 前厅隔墙，偏西留口
  [-3.15, 4.15, -0.75, 4.8], // 抵在左侧门框的候诊凳
  [0.4, -2.95, 5.8, -2.3], // 后门内的高药柜，须绕过西端才能见到病床
  [3.8, -2.2, 4.9, 0], // 临时病床
  [2, 7.15, 6, 9.2], // 街口停驶的厢车
];
const withApron: Box[] = [
  ...fixed,
  [-10.5, 20.6, -9.5, 21.4], // 空投箱
  [5.45, 16.7, 7.55, 26.25], // 机身；踏板在西侧，须从外面靠近
];

const withShop: Box[] = [
  ...withApron,
  [14, 2, 14.2, 12], [23.8, 2, 24, 12], // 西侧卷帘门半落，整面阻挡
  [14.2, 2, 23.8, 2.2],
  [14.2, 11.8, side[0], 12], [side[2], 11.8, 23.8, 12],
  [16.9, 8.6, 21.6, 9.2], // 高货架
];

function obstacles(doors: Doors) {
  return hasShop(doors) ? withShop : doors.apron ? withApron : fixed;
}

function contains(p: Point, [w, n, e, s]: Box, margin = 0) {
  return p.x >= w + margin && p.x <= e - margin && p.z >= n + margin && p.z <= s - margin;
}

export function inShop(p: Point) { return contains(p, shop); }

export function clinicLight(p: Point, doors?: Doors): 'sun' | 'shade' | 'inside' {
  if (hasShop(doors)) {
    if (inShop(p)) return 'inside';
    if (contains(p, shopAwning)) return 'shade';
  }
  if (contains(p, roof)) return 'inside';
  return contains(p, porch) || contains(p, awning) ? 'shade' : 'sun';
}

// 两轴上进入矩形的参数区间必须重叠；擦边也算命中。先判投影，兼容平行线和零长度段。
function intersects(a: Point, b: Point, w: number, n: number, e: number, s: number) {
  if (Math.max(a.x, b.x) < w || Math.min(a.x, b.x) > e ||
      Math.max(a.z, b.z) < n || Math.min(a.z, b.z) > s) return false;
  const dx = b.x - a.x, dz = b.z - a.z;
  if (dx === 0 || dz === 0) return true;
  const xIn = ((dx > 0 ? w : e) - a.x) / dx, xOut = ((dx > 0 ? e : w) - a.x) / dx;
  const zIn = ((dz > 0 ? n : s) - a.z) / dz, zOut = ((dz > 0 ? s : n) - a.z) / dz;
  return xIn <= zOut && zIn <= xOut;
}

// 圆形脚印连续扫过整段：膨胀后的障碍由两条矩形带和四个圆角组成，不按步长采样。
function hits(a: Point, b: Point, [w, n, e, s]: Box, r: number) {
  if (!intersects(a, b, w - r, n - r, e + r, s + r)) return false;
  if (r === 0 || intersects(a, b, w - r, n, e + r, s) || intersects(a, b, w, n - r, e, s + r)) return true;
  const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
  function near(x: number, z: number) {
    const t = length2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length2)) : 0;
    return (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2 <= r * r;
  }
  return near(w, n) || near(w, s) || near(e, n) || near(e, s);
}

function clear(a: Point, b: Point, doors: Doors, r: number) {
  const bounds = hasShop(doors) ? district : doors.apron ? extended : patch;
  if (!contains(a, bounds, r) || !contains(b, bounds, r)) return false;
  if ((!doors.front && hits(a, b, front, r)) || (!doors.rear && hits(a, b, rear, r)) ||
      (hasShop(doors) && !doors.shop && hits(a, b, side, r))) return false;
  return !obstacles(doors).some(box => hits(a, b, box, r));
}

// Direct controls and path followers must test the same swept footprint as the route planner.
export function clinicPass(a: Point, b: Point, doors: Doors, radius = 0.35) {
  return radius >= 0 && clear(a, b, doors, radius);
}

export const thresholds = {
  front: {x: (front[0] + front[2]) / 2, z: (front[1] + front[3]) / 2},
  rear: {x: (rear[0] + rear[2]) / 2, z: (rear[1] + rear[3]) / 2},
} satisfies Record<keyof Gates, Point>;

// 目视与直射共用零半径射线；看得见不代表身体能直穿。
export function clinicSight(a: Point, b: Point, doors: Doors): boolean {
  return clear(a, b, doors, 0);
}

// 静态矩形的外扩角组成小型可见图。门扇与外墙齐平，关门只需封边，不新增转角。
// 用固定点序解同长路径；每个静态障碍至多贡献四个顶点。
export function clinicPath(a: Point, b: Point, doors: Doors, radius = 0.35): Point[] {
  if (!(radius >= 0) || !clear(a, a, doors, radius) || !clear(b, b, doors, radius)) return [];
  const goal = {x: b.x, z: b.z};
  if (clear(a, goal, doors, radius)) return [goal];

  const nodes = [a, goal];
  const offset = radius + 1e-6; // 避免转折线恰好贴在封闭边界上
  for (const [w, n, e, s] of obstacles(doors)) {
    for (const x of [w - offset, e + offset]) for (const z of [n - offset, s + offset]) {
      const p = {x, z};
      if (clear(p, p, doors, radius)) nodes.push(p);
    }
  }

  const cost = new Array<number>(nodes.length).fill(Infinity);
  const previous: number[] = [];
  const visited = new Set<number>();
  cost[0] = 0;
  while (visited.size < nodes.length) {
    let best = -1;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited.has(i) && cost[i] < (best < 0 ? Infinity : cost[best])) best = i;
    }
    if (best < 0) return [];
    if (best === 1) {
      const path: Point[] = [];
      for (let i = best; i !== 0; i = previous[i]) path.push(nodes[i]);
      return path.reverse();
    }
    visited.add(best);
    const p = nodes[best];
    for (let i = 1; i < nodes.length; i++) {
      if (visited.has(i)) continue;
      const q = nodes[i], distance = cost[best] + Math.hypot(q.x - p.x, q.z - p.z);
      if (distance < cost[i] && clear(p, q, doors, radius)) {
        cost[i] = distance;
        previous[i] = best;
      }
    }
  }
  return [];
}
