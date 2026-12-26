import {clinicLight, clinicPass, clinicPoints, clinicSight, hasShop, type Doors, type Point} from './clinic';
import {operation} from './mission';

const hz = operation.hz;
const cruise = 6, hover = 1.8;
const shut = {front:false, rear:false};
const extended = {...shut,apron:true};
const closedDistrict = {...extended,shop:false};
// Only exterior observations. Even with both doors open the camera has no roster or indoor sight feed.
const views = {
  north: {name:'北窗', window:{x:.45,z:-5}, clue:'蜂鸟 · 北窗有灯光晃动，疑似有人回应，需进屋核实。'},
  porch: {name:'门廊', window:{x:3.3,z:5}, clue:'蜂鸟 · 门廊侧窗有晃动的暗影，无法确认是否有人。'},
};
export interface Drone {
  at:Point; height:number; yaw:number; phase:'ready'|'out'|'scan'|'back'; left:number;
  target:keyof typeof views; scanTicks:number; home:Point; safeHome?:Point;
  leg:'exit'|'rise'|'cross'|'drop'|'approach';
}
type Command = {pilot:Point; send?:Point; recall?:boolean; apron?:boolean; doors?:Doors};
type Report = {sound?:{at:Point; power:number; radius:number}; message?:string; clue?:string; arrived?:Drone['target']};

// The nose faces local +Z. The camera can pitch, but cannot pan past the 90° field of view.
export function porchSight(d:Drone, doors:Doors, targets:readonly {at:Point; hp:number; moving:boolean}[],
  before:readonly Point[]):'still'|'moving'|'none' {
  const fx=Math.sin(d.yaw), fz=Math.cos(d.yaw);
  let still=false;
  for(const [i,{at,hp,moving}] of targets.entries()) {
    if(hp<=0 || at.x<=d.at.x || clinicLight(at,doors)==='inside') continue;
    const dx=at.x-d.at.x, dz=at.z-d.at.z, range=Math.hypot(dx,dz);
    if(range>8 || dx*fx+dz*fz < range*(Math.SQRT1_2-1e-12) || !clinicSight(d.at,at,doors)) continue;
    // A lethal hit may end pursuit before later walkers have refreshed their moving flags.
    if(moving && !same(at,before[i])) return 'moving';
    still=true;
  }
  return still?'still':'none';
}

export function createDrone():Drone {
  return {at:{...clinicPoints.street}, height:0, yaw:0, phase:'ready', left:2,
    target:'north', scanTicks:0, home:{...clinicPoints.street}, leg:'exit'};
}

function same(a:Point, b:Point) { return a.x === b.x && a.z === b.z; }

// Clear each awning by half a metre before changing altitude, including on recovery.
function clearing(p:Point, doors:Doors):Point {
  if (Math.abs(p.x) <= 2.4 && p.z > 5 && p.z < 7.5) return {x:0,z:7.5};
  if (Math.abs(p.x) <= 6.4 && p.z < -5 && p.z > -8) return {x:p.x,z:-8};
  if (hasShop(doors) && p.x >= 13.6 && p.x <= 18.4 && p.z > 12 && p.z < 14) return {x:p.x,z:14};
  return p;
}

function move(d:Drone, to:Point, height:number) {
  const dx = to.x - d.at.x, dz = to.z - d.at.z, dy = height - d.height;
  const distance = Math.hypot(dx, dz, dy), step = (dy || height === hover ? 6 : 10) / hz;
  if (dx || dz) d.yaw = Math.atan2(dx, dz);
  if (distance <= step) {
    d.at = {...to};
    d.height = height;
    return true;
  }
  d.at = {x:d.at.x + dx * step / distance, z:d.at.z + dz * step / distance};
  d.height += dy * step / distance;
  return false;
}

function fly(d:Drone, goal:Point, doors:Doors) {
  switch (d.leg) {
    case 'exit': if (move(d, clearing(d.at, doors), hover)) d.leg = 'rise'; break;
    case 'rise': if (move(d, d.at, cruise)) d.leg = 'cross'; break;
    case 'cross': if (move(d, clearing(goal, doors), cruise)) d.leg = 'drop'; break;
    case 'drop': if (move(d, d.at, hover)) d.leg = 'approach'; break;
    case 'approach':
      // If the pilot rounded a corner during descent, go over the obstruction, not through it.
      if (clinicSight(d.at, goal, doors)) return move(d, goal, hover);
      d.leg = 'exit';
  }
  return false;
}

function returnHome(d:Drone) {
  d.phase = 'back';
  d.leg = d.height === hover ? 'exit' : 'rise';
}

// One simulation step. send/recall are one-shot commands; ignored repeat sends never replace a flight.
export function stepDrone(d:Drone, {pilot,send,recall,apron,doors:live}:Command):Report {
  // 现场用实际门态和战士脚印；无门态的独立侦察试算仍只约束机体射线。
  const doors = live ?? (apron ? extended : shut);
  const outside = clinicLight(pilot, doors) !== 'inside' &&
    (live ? clinicPass(pilot, pilot, doors) : clinicSight(pilot, pilot, doors));
  // 允许在开着的门槛边放飞；待机时也记住同一场地关门后仍有净空的室外点。
  if (live && outside) {
    const closed = hasShop(live) ? closedDistrict : live.apron ? extended : shut;
    if (clinicPass(pilot, pilot, closed)) d.safeHome = {x:pilot.x, z:pilot.z};
  }
  if (d.phase === 'ready') {
    if (!send || recall) return {};
    if (!d.left) return {message:'蜂鸟架次已用尽。'};
    if (!outside) return {message:'蜂鸟只能在室外放飞。'};
    const target = same(send, clinicPoints.north) ? 'north' : same(send, clinicPoints.porch) ? 'porch' : undefined;
    if (!target) return {message:'蜂鸟只能观察诊所北窗或门廊。'};
    d.target = target;
    d.left--;
    d.home = {x:pilot.x, z:pilot.z};
    d.at = {...d.home};
    d.height = hover;
    d.phase = 'out';
    d.leg = 'exit';
    d.scanTicks = 0;
    return {message:`蜂鸟起飞，前往${views[target].name}。`};
  }

  // The last outdoor position is the recovery point while the pilot is inside.
  if (outside) d.home = {x:pilot.x, z:pilot.z};
  if (recall && d.phase !== 'back') {
    returnHome(d);
    return {message:'蜂鸟已收到召回指令。'};
  }
  if (d.phase === 'back') {
    // Below the hearing threshold on return: do not drag the last heard position to the pilot.
    // 返航中可能再开门，逐步复核末点；没有历史脚印时才退至同一门檐外。
    const home = live && !outside && !clinicPass(d.home, d.home, doors)
      ? d.safeHome ?? clearing(d.home, doors) : d.home;
    if (!fly(d, home, doors)) return {};
    d.home = home;
    d.phase = 'ready';
    d.height = 0;
    d.scanTicks = 0;
    return {message:outside ? '蜂鸟已回收。' : '蜂鸟已在入屋前的室外位置回收。'};
  }

  const view = views[d.target];
  if (d.phase === 'out') {
    if (!fly(d, clinicPoints[d.target], doors)) {
      if (clinicLight(d.at, doors) === 'inside') return {}; // roof screens the sound from the floor below
      return {sound:{at:{...d.at}, power:8/hz, radius:4}};
    }
    d.phase = 'scan';
    d.yaw = Math.atan2(view.window.x - d.at.x, view.window.z - d.at.z);
    return {message:`蜂鸟抵近${view.name}，正在观察。`, arrived:d.target};
  }

  // Match the D1 rehearsal: 40 per second, not a 40-point impulse per frame.
  const report:Report = {sound:{at:{...d.at}, power:40/hz, radius:10}};
  d.scanTicks++;
  if (d.scanTicks === 2*hz) report.clue = view.clue;
  if (d.scanTicks === 5*hz) {
    returnHome(d);
    report.message = '蜂鸟观察结束，自动返航。';
  }
  return report;
}
