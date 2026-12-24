import {alertStats, createAlert, type Alert, type AlertInput} from './alert';
import {clinicLight, clinicPass, clinicPath, type Doors, type Point} from './clinic';
import {senseClinicGroup} from './clinic-sense';
import {operation} from './mission';

export function distance(a:Point,b:Point) { return Math.hypot(b.x-a.x,b.z-a.z); }
export function heading(a:Point,b:Point) { return Math.atan2(b.x-a.x,b.z-a.z); }
const hz=operation.hz;
export interface Walker {
  at:Point; hp:number; yaw:number; alert:Alert; cooldown:number; hit:number;
  path:Point[]; checked?:Point; retry:number; gates:number; moving:boolean;
  burst:number; winded:number; swing:number;
}
export function walker(at:Point):Walker {
  return {at:{...at},hp:100,yaw:0,alert:createAlert(clinicLight(at)),cooldown:0,hit:0,
    path:[],retry:0,gates:-1,moving:false,burst:0,winded:0,swing:0};
}

// Navigation receives only a sensed position. A shut door may make a remembered
// goal unreachable; do not use the player's current location to repair the route.
function steer(w:Walker,goal:Point,doors:Doors,speed:number) {
  const gates=Number(doors.front)+2*Number(doors.rear);
  if(clinicPass(w.at,goal,doors)) {
    w.path=[]; w.checked=undefined; w.retry=0;
  } else {
    if(gates!==w.gates || !w.checked || (w.retry<=0 && distance(w.checked,goal)>.15)) {
      w.gates=gates; w.checked={...goal}; w.retry=9;
      w.path=clinicPath(w.at,goal,doors);
    }
    if(!w.path.length) return;
    goal=w.path[0];
  }
  const d=distance(w.at,goal);
  if(d<1e-6) { w.path.shift(); return; }
  const portion=Math.min(1,speed/hz/d);
  const next=portion===1?{...goal}:{x:w.at.x+(goal.x-w.at.x)*portion,z:w.at.z+(goal.z-w.at.z)*portion};
  if(!clinicPass(w.at,next,doors)) { w.checked=undefined; return; }
  w.yaw=heading(w.at,goal); w.at=next; w.moving=true;
  if(portion===1) w.path.shift();
}

export function pursue(w:Walker,hero:Point,doors:Doors,sounds:AlertInput['sounds']):number {
  return pursueGroup(w,[hero],doors,sounds).damage;
}

// Only a successful strike reports an index into this step's candidate list.
export function pursueGroup(w:Walker,people:readonly Point[],doors:Doors,sounds:AlertInput['sounds']):{damage:number;index?:number} {
  w.moving=false;
  if(w.hp<=0) return {damage:0};
  w.cooldown=Math.max(0,w.cooldown-1); w.hit=Math.max(0,w.hit-1);
  w.swing=Math.max(0,w.swing-1); w.retry=Math.max(0,w.retry-1); w.winded=Math.max(0,w.winded-1);
  const {alert,index}=senseClinicGroup(w.alert,w.at,doors,people,sounds);
  w.alert=alert;
  const {level,intent,target}=alert;
  if(level!==3) w.burst=0;
  if(!target) { w.checked=undefined; w.path=[]; return {damage:0}; }
  const d=distance(w.at,target);
  if(d>.001) w.yaw=heading(w.at,target);
  const stats=alertStats(level,clinicLight(w.at));
  if(index!==undefined && d<=1.03) {
    if(w.cooldown || w.winded || !stats.attackTicks) return {damage:0};
    w.cooldown=stats.attackTicks; w.swing=9;
    return {damage:stats.damage,index};
  }
  if(d<.1 || w.swing>0) return {damage:0};
  const run=intent==='chase' || level===3;
  steer(w,target,doors,run && !w.winded?stats.run:stats.walk);
  if(w.moving && level===3 && !w.winded && ++w.burst>=hz*2) {
    w.burst=0; w.winded=hz;
  }
  return {damage:0};
}
