import {clinicPass,clinicPath,clinicSight,gateMask,hasShop,shopPoints,thresholds,type Doors,type Point} from './clinic';
import {operation} from './mission';
import {distance,heading} from './pursuit';

export type ResidentId='yu'|'shen'|'qi';
export type OrderKind='follow'|'hold'|'rally'|'move';
export type Directive={ids:ResidentId[];kind:OrderKind;to?:Point};
type Threat={at:Point;hp:number;alert:{level:number}};
export interface Resident {
  id:ResidentId; name:string; at:Point; seen:boolean; joined:boolean; arrived:boolean;
  hp:number; yaw:number; moving:boolean; status:string; evading:boolean;
  order:OrderKind; to?:Point; slot?:Point;
  route?:{gates:number;goal:Point;path:Point[]};
}
const labels={follow:'跟随',hold:'原地等候',rally:'靠拢后停',move:'前往指定点'};
const clinicGates=Object.values(thresholds),districtGates=[...clinicGates,shopPoints.side];
function gates(doors:Doors){return hasShop(doors)?districtGates:clinicGates;}
const stride=2.6/operation.hz, gap=.71;
export function occupies(at:Point,goal:Point){return distance(at,goal)<gap;}

function resident(id:ResidentId,name:string,at:Point):Resident {
  return {id,name,at,hp:80,seen:false,joined:false,arrived:false,yaw:0,moving:false,
    evading:false,order:'hold',status:'待接应'};
}
export function createResidents(district=false):Resident[] {
  const people=[resident('yu','俞平',{x:-2.65,z:3.35}),resident('shen','沈岚',{x:1.65,z:-.5})];
  if(district)people.push(resident('qi','齐越',{...shopPoints.qi}));
  return people;
}

export function orderError(group:readonly Resident[],input:Directive,hero:Point,doors:Doors):string {
  const {ids,kind,to}=input;
  if(!Object.hasOwn(labels,kind)) return '未知指令';
  if(!Array.isArray(ids) || !ids.length || new Set(ids).size!==ids.length) return '请重新选择同行者';
  const goal=kind==='move'?to:hero;
  if(kind!=='hold' && (!goal || !Number.isFinite(goal.x) || !Number.isFinite(goal.z) ||
      !clinicPass(goal,goal,doors))) return '落点不可通行';
  for(const id of ids) {
    const r=group.find(p=>p.id===id);
    if(!r?.joined || r.arrived || r.hp<=0) return '只能指挥已接应的步行者';
    if(kind!=='hold' && goal && !clinicPath(r.at,goal,doors).length) return '道路受阻 · 请先开门';
  }
  return '';
}

// A shared point is still one order; only spread the last few steps on open ground.
function flank(r:Resident,goal:Point,width:number,doors:Doors) {
  const p=r.id==='qi'?{x:goal.x,z:goal.z+width}:{x:goal.x+(r.id==='yu'?-width:width),z:goal.z};
  return clinicPass(goal,p,doors)?p:goal;
}
export function command(group:Resident[],input:Directive,hero:Point,doors:Doors):string {
  const error=orderError(group,input,hero,doors);
  if(error) return error;
  const selected=group.filter(r=>input.ids.includes(r.id));
  for(const r of selected) {
    r.order=input.kind; r.route=undefined;
    r.to=input.kind==='hold'?{...r.at}:input.kind==='move'?{...input.to!}:undefined;
    r.slot=r.order==='move' && selected.length>1?flank(r,r.to!,.55,doors):undefined;
    if(!r.evading) { r.moving=false; r.status=labels[r.order]; }
  }
  return `${selected.map(r=>r.name).join('、')} · ${labels[input.kind]}`;
}

// Cache an unreachable goal too. Any gate change invalidates it immediately.
function waypoint(r:Resident,goal:Point,doors:Doors) {
  if(clinicPass(r.at,goal,doors)) { r.route=undefined; return goal; }
  const mask=gateMask(doors);
  if(!r.route || mask!==r.route.gates || distance(r.route.goal,goal)>.55) {
    r.route={gates:mask,goal:{...goal},path:clinicPath(r.at,goal,doors)};
  }
  const {path}=r.route;
  // A sidestep may have taken us past an occupied corner of the static path.
  while(path.length>1 && clinicPass(r.at,path[1],doors)) path.shift();
  return path[0];
}

function danger(r:Resident,threats:readonly Threat[],doors:Doors) {
  let nearest:Point|undefined, range=r.evading?3:2.3;
  for(const t of threats) {
    if(t.hp<=0 || t.alert.level<2) continue;
    const d=distance(r.at,t.at);
    if(d<range && clinicSight(r.at,t.at,doors)) { nearest=t.at; range=d; }
  }
  return nearest;
}

// Probe only around the body blocking this step. A side is usable if there is a
// clear way off its arc, so a sealed door doesn't produce a left-right shuffle.
function bypass(r:Resident,body:Point,goal:Point,doors:Doors) {
  const start=heading(body,r.at);
  const targets=r.route?.path??[goal];
  for(const side of [1,-1]) {
    let from=r.at, first:Point|undefined;
    for(let i=1;i<=16;i++) {
      const yaw=start+side*i*Math.PI/12;
      const p={x:body.x+.77*Math.sin(yaw),z:body.z+.77*Math.cos(yaw)};
      if(!clinicPass(from,p,doors)) break;
      first??=p; from=p;
      // Tangent or outward from this point will never cut back through the body.
      if(targets.some(q=>(q.x-p.x)*(p.x-body.x)+(q.z-p.z)*(p.z-body.z)>=0 && clinicPass(p,q,doors)))
        return first;
    }
  }
}
function inGate(p:Point,gate:Point) { return Math.abs(p.x-gate.x)<.8 && Math.abs(p.z-gate.z)<.64; }
function move(r:Resident,goal:Point,doors:Doors,others:Resident[],hero:Point,threats:readonly Threat[]) {
  const d=distance(r.at,goal), step=Math.min(d,r.evading?3.2/operation.hz:stride);
  const yaw=heading(r.at,goal);
  const bodies=[hero,...others.map(p=>p.at),...threats.filter(t=>t.hp>0).map(t=>t.at)];
  // Allow separation if a directly controlled character stepped into the resident.
  const blocker=(p:Point)=>bodies.find(b=>distance(p,b)<Math.min(gap,distance(r.at,b)));
  const project=(a:number)=>({x:r.at.x+step*Math.sin(a),z:r.at.z+step*Math.cos(a)});
  let next=step===d?goal:project(yaw);
  const body=blocker(next);
  if(body || !clinicPass(r.at,next,doors)) {
    const around=body && !r.evading?bypass(r,body,goal,doors):undefined;
    const detour=r.evading?[1,-1,2,-2,3,-3].map(i=>project(yaw+i*Math.PI/6)).find(p=>
      !blocker(p) && clinicPass(r.at,p,doors)):around && project(heading(r.at,around));
    if(!detour || blocker(detour) || !clinicPass(r.at,detour,doors)) {
      r.status=r.evading?'暂避 · 退路受阻':'受阻 · 请让路'; return;
    }
    next=detour;
  }
  const gate=gates(doors).find(g=>inGate(next,g) && !inGate(r.at,g));
  if(gate && others.some(o=>inGate(o.at,gate))) {
    r.status=r.evading?'暂避 · 门口受阻':'排队过门'; return;
  }
  r.yaw=heading(r.at,next); r.at={...next}; r.moving=true;
  if(next===r.route?.path[0]) r.route.path.shift();
}

export function stepEscort(group:Resident[],hero:Point,doors:Doors,threats:readonly Threat[]):void {
  for(const r of group) {
    r.moving=false;
    if(!r.joined || r.arrived || r.hp<=0) { r.evading=false; continue; }
    if(r.order==='hold') r.to??={...r.at};
    const others=group.filter(o=>o!==r && !o.arrived && o.hp>0);
    const threat=danger(r,threats,doors);
    r.evading=!!threat;
    if(threat) {
      r.route=undefined; r.status='暂避 · 感染者靠近';
      const away=heading(threat,r.at);
      move(r,{x:r.at.x+Math.sin(away),z:r.at.z+Math.cos(away)},doors,others,hero,threats);
      continue;
    }
    const to=r.to??hero, near=distance(r.at,to), direct=clinicPass(r.at,to,doors);
    const approach=r.order==='follow' || r.order==='rally';
    const occupied=occupies(hero,to) || others.some(o=>occupies(o.at,to));
    const slot=r.slot && clinicPass(to,r.slot,doors)?r.slot:to;
    const clearGate=gates(doors).some(g=>inGate(r.at,g) && !inGate(to,g));
    const close=approach?near<=1.08 && !clearGate:distance(r.at,slot)<.05 || (occupied && near<.9);
    if(direct && close) {
      r.route=undefined;
      if(r.order!=='follow') { r.order='hold'; r.to={...r.at}; r.slot=undefined; }
      r.status=labels[r.order]; continue;
    }
    r.status=r.order==='hold'?'返回等候点':labels[r.order];
    if(r.order==='follow' && near>6) r.status='掉队 · 正在追赶';
    const spread=approach?flank(r,hero,.95,doors):slot;
    const canSpread=direct && clinicPass(r.at,spread,doors) && !others.some(o=>distance(o.at,spread)<gap);
    const wp=waypoint(r,canSpread?spread:to,doors);
    if(!wp) { r.status='受阻 · 请开门'; continue; }
    move(r,wp,doors,others,hero,threats);
  }
}
