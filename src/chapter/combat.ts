import {clinicSight, type Doors, type Point} from './clinic';

type Weapon = 'rifle' | 'pistol';
type Action = Weapon | 'melee';
type Ammo = {mag: number; reserve: number};
export type Combat = {
  weapon: Weapon;
  rifle: Ammo;
  pistol: Ammo;
  reload: number;
  cooldown: number;
};
export type CombatInput = {
  at: Point;
  aim: Point;
  doors: Doors;
  targets: readonly {at: Point; hp: number}[];
  carrying: boolean;
  shoot?: boolean;
  melee?: boolean;
  reload?: boolean;
  swap?: boolean;
  hurt?: boolean;
};
export type CombatResult = {
  hit?: number;
  damage: number;
  sound?: {at: Point; power: number; radius: number};
  action?: Action;
  message?: string;
};

// 30 Hz 试制值。射程按目标中心计，声强为每次动作发出的一次脉冲。
const stats = {
  rifle:  {damage: 40, range: 16,  cooldown: 5,  power: 100, radius: 16, capacity: 24, reload: 45},
  pistol: {damage: 30, range: 10,  cooldown: 9,  power: 70,  radius: 12, capacity: 10, reload: 33},
  melee:  {damage: 55, range: 1.5, cooldown: 24, power: 40,  radius: 4},
} as const;
const swapTicks = 6;
const bodyRadius = 0.35;

export function createCombat(): Combat {
  return {
    weapon: 'rifle', reload: 0, cooldown: 0,
    rifle: {mag: stats.rifle.capacity, reserve: 48},
    pistol: {mag: stats.pistol.capacity, reserve: 20},
  };
}

// 不排序、不改目标；同距离按原数组先后。枪取射线先碰到的身体，近战取前方 ±60° 内最近的中心。
function firstHit({at, doors, targets}: CombatInput, action: Action, dx: number, dz: number) {
  let hit: number | undefined, nearest = Infinity;
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    if (!(target.hp > 0)) continue;
    const x = target.at.x - at.x, z = target.at.z - at.z;
    const distance = Math.hypot(x, z), forward = x * dx + z * dz;
    if (distance > stats[action].range || forward < 0) continue;
    let depth = distance;
    if (action === 'melee') {
      if (forward < distance * 0.5) continue;
    } else {
      const side = x * dz - z * dx;
      if (Math.abs(side) > bodyRadius) continue;
      depth = Math.max(0, forward - Math.sqrt(bodyRadius ** 2 - side ** 2));
      // 身体中心能看见，偏离中心的实际枪线仍可能先擦到门框。
      if (!clinicSight(at, {x: at.x + dx * depth, z: at.z + dz * depth}, doors)) continue;
    }
    if (depth >= nearest || !clinicSight(at, target.at, doors)) continue;
    nearest = depth;
    hit = i;
  }
  return hit;
}

// 每步仅调用一次；换枪、装填用按下沿，攻击可以按住。只改 c，命中由现场按原索引扣血。
export function stepCombat(c: Combat, input: CombatInput): CombatResult {
  c.cooldown = Math.max(0, c.cooldown - 1);
  if (input.carrying && c.weapon === 'rifle') {
    c.weapon = 'pistol';
    c.reload = 0;
  }
  if (input.swap && !input.carrying) {
    c.weapon = c.weapon === 'rifle' ? 'pistol' : 'rifle';
    c.reload = 0;
    c.cooldown = Math.max(c.cooldown, swapTicks);
    return {damage: 0, message: c.weapon === 'rifle' ? '切换步枪' : '切换手枪'};
  }

  const ammo = c[c.weapon], gun = stats[c.weapon];
  // 最后一步受击也先取消，只有装填完成才转移备弹。无效的背负操作不能卡住手枪装填。
  if (c.reload > 0) {
    if (input.hurt) {
      c.reload = 0;
      return {damage: 0, message: '受击，装填中断'};
    }
    if (--c.reload > 0) return {damage: 0};
    const rounds = Math.min(gun.capacity - ammo.mag, ammo.reserve);
    ammo.mag += rounds;
    ammo.reserve -= rounds;
  }
  if (input.carrying && (input.swap || input.melee)) return {damage: 0, message: '背负中，只能使用手枪'};
  if (input.reload) {
    if (input.hurt) return {damage: 0, message: '受击，无法装填'};
    if (ammo.mag === gun.capacity) return {damage: 0, message: '弹匣已满'};
    if (!ammo.reserve) return {damage: 0, message: '备弹耗尽'};
    c.reload = gun.reload;
    return {damage: 0, message: '装填中'};
  }
  if (c.cooldown || (!input.shoot && !input.melee)) return {damage: 0};

  const action = input.melee ? 'melee' : c.weapon;
  const x = input.aim.x - input.at.x, z = input.aim.z - input.at.z;
  const length = Math.hypot(x, z);
  if (!length || !Number.isFinite(length)) return {damage: 0, message: '请移开准星'};
  if (action !== 'melee') {
    if (!ammo.mag) return {damage: 0, message: ammo.reserve ? '空仓，按 R 装填' : '弹药耗尽'};
    ammo.mag--;
  }
  const {damage, cooldown, power, radius} = stats[action];
  c.cooldown = cooldown;
  const hit = firstHit(input, action, x / length, z / length);
  const sound = {at: {x: input.at.x, z: input.at.z}, power, radius};
  return {action, sound, hit, damage: hit === undefined ? 0 : damage};
}
