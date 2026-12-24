export type Exposure = 'sun' | 'shade' | 'inside';
type Point = {x: number; z: number};
type Level = 0 | 1 | 2 | 3;
type Memory = {at: Point; remaining: number};
export type Alert = {
  level: Level;
  arousal: number;
  intent: 'idle' | 'orient' | 'investigate' | 'chase' | 'search';
  target?: Point;
  lastHeard?: Memory;
  lastSeen?: Memory;
};
export type AlertInput = {
  at: Point;
  light: Exposure;
  // Single-tick impulses. For sustained sounds the caller supplies power per second / 30.
  sounds?: readonly {at: Point; power: number; radius: number}[];
  // Only a confirmed sighting this tick, after range and line-of-sight checks.
  visible?: Point;
};

const HZ = 30;
const memoryTicks = 4 * HZ;
const exposure = {
  sun:    {floor: 0,  decay: 10, active: 0.5,  frantic: 0.8},
  shade:  {floor: 20, decay: 5,  active: 0.75, frantic: 0.9},
  inside: {floor: 45, decay: 2,  active: 1,    frantic: 1},
} as const;

function nextLevel(previous: Level, arousal: number): Level {
  if (arousal >= 80 || (previous === 3 && arousal >= 60)) return 3;
  if (arousal >= 45 || (previous >= 2 && arousal >= 35)) return 2;
  if (arousal >= 20 || (previous >= 1 && arousal >= 10)) return 1;
  return 0;
}

export function createAlert(light: Exposure): Alert {
  const arousal = exposure[light].floor;
  return {level: nextLevel(0, arousal), arousal, intent: 'idle'};
}

export function alertStats(level: Level, light: Exposure) {
  const {active, frantic} = exposure[light];
  switch (level) {
    case 0: return {walk: 0, run: 0, damage: 0, attackTicks: null};
    case 1: return {walk: 0.25, run: 0.25, damage: 5, attackTicks: 2 * HZ};
    case 2: return {walk: 1.125, run: 4 * active, damage: 12, attackTicks: 1.3 * HZ};
    case 3: return {walk: 1.125, run: 5 * frantic, damage: 20, attackTicks: 0.9 * HZ};
  }
}

// Never keep a reference to a moving entity or copy unrelated entity data into memory.
function point({x, z}: Point): Point { return {x, z}; }
function remember(previous?: Memory, current?: Point): Memory | undefined {
  if (current) return {at: point(current), remaining: memoryTicks};
  if (previous && previous.remaining > 1) return {at: point(previous.at), remaining: previous.remaining - 1};
}

export function advanceAlert(state: Alert, input: AlertInput): Alert {
  const {floor, decay} = exposure[input.light];
  // Recover once, before all arrivals: a single 20-point sound wakes a resting sleeper.
  let arousal = Math.max(floor, state.arousal - decay / HZ);
  let heard: Point | undefined;
  let strongest = 0;
  for (const {at, power, radius} of input.sounds ?? []) {
    if (!(radius > 0 && power > 0) || !Number.isFinite(radius)) continue;
    const distance = Math.hypot(at.x - input.at.x, at.z - input.at.z);
    const strength = power * Math.max(0, 1 - distance / radius);
    if (!Number.isFinite(strength) || strength <= 0) continue;
    arousal += strength;
    // All sounds contribute; investigate the strongest received one (first on ties).
    if (strength > strongest) { strongest = strength; heard = at; }
  }
  arousal = Math.min(100, arousal);
  // A third of a point per tick must not trip a strict threshold one tick early.
  const nearest = Math.round(arousal);
  if (Math.abs(nearest - arousal) < 1e-9) arousal = nearest;

  const seen = state.level > 0 || arousal >= 20 ? input.visible : undefined;
  if (seen) arousal = Math.max(45, arousal);
  const level = nextLevel(state.level, arousal);
  if (level === 0) return {level, arousal, intent: 'idle'};

  const lastSeen = remember(state.lastSeen, seen);
  const lastHeard = remember(state.lastHeard, heard);
  const clue = lastSeen ?? lastHeard;
  if (!clue) return {level, arousal, intent: 'idle'};
  const intent = seen ? 'chase' : level === 1 ? 'orient' : lastSeen ? 'search' : 'investigate';
  return {level, arousal, intent, target: point(clue.at), lastSeen, lastHeard};
}
