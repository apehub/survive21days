import {clearLine,dist,inCourt,point,type Point,type Refuge} from './level';
import type {Person,Enemy} from './operation';
import {HZ} from './outcome';

// A door is a controlled crossing. It is never a waypoint in the outdoor nav graph.
export type Door={open:number;hold:number;next:number};
export type Resident={home?:Refuge;post?:Point;intent?:string;crossing?:'in'|'out';caution?:number;fallback?:Point;missedAt?:string};
export const indoors=(p:Resident & Point)=>!!p.home&&inCourt(p.home,p);
export function advanceDoors(doors:Map<string,Door>){
  for(const d of doors.values()){
    d.open=Math.max(0,Math.min(1,d.open+(d.hold?1:-1)/8));
    if(d.hold)d.hold--;
    if(d.next)d.next--;
  }
}

// Test the actual outside route, not every hostile in a radius around the building.
export function blockedRoute(enemies:Enemy[],from:Point,to:Point){
  const dx=to.x-from.x,dz=to.z-from.z;
  return enemies.find(e=>{
    if(!e.hp)return false;
    const u=Math.min(1,Math.max(0,((e.x-from.x)*dx+(e.z-from.z)*dz)/(dx*dx+dz*dz||1)));
    const foot=point(from.x+u*dx,from.z+u*dz);
    return dist(foot,e)<2.55&&clearLine(e,foot);
  });
}

// Prefer a reachable point on the safe side of a nearby threat. Never turn an
// avoidance manoeuvre into an order to follow the player across the map.
export function escapePoint(p:Person,enemy:Enemy,enemies:Enemy[]){
  const away=Math.atan2(p.z-enemy.z,p.x-enemy.x);
  let best=point(p.x,p.z),score=dist(p,enemy);
  for(const angle of [0,.7,-.7,1.4,-1.4]){
    const q=point(p.x+Math.cos(away+angle)*4,p.z+Math.sin(away+angle)*4);
    if(!clearLine(p,q))continue;
    const gap=Math.min(...enemies.filter(e=>e.hp>0).map(e=>dist(q,e)));
    if(gap>score){best=q;score=gap;}
  }
  return best;
}

function insideStep(p:Person,to:Point){
  const left=dist(p,to);
  if(left<.001)return true;
  const ratio=Math.min(1,4.2/HZ/left);
  p.yaw=Math.atan2(to.x-p.x,to.z-p.z);p.walking=true;
  p.x+=(to.x-p.x)*ratio;p.z+=(to.z-p.z)*ratio;
  return ratio===1;
}
export function crossGate(p:Person,door:Door,direction:'in'|'out'){
  const r=p.home!;
  if(!p.crossing){
    door.hold=12;
    if(door.open<1||door.next){p.intent=direction==='out'?'等门开启':'等候回院';return;}
    p.crossing=direction;p.route=[];p.goal='';p.stuck=0;
  }
  door.hold=10;door.next=2;
  p.intent=p.crossing==='out'?'正在出门':'正在回院';
  // Both ends are centred on the track. Finish the step before accepting a new direction.
  if(p.crossing==='out'){
    const atDoor=p.z>=r.inside.z-.001 && Math.abs(p.x-r.x)<.01;
    if(!atDoor){insideStep(p,r.inside);return;}
    if(insideStep(p,r.exit))p.crossing=undefined;
  }else if(insideStep(p,r.inside))p.crossing=undefined;
}
export function postDuty(p:Person,tick:number){
  const r=p.home!,post=p.post!;
  // Where the rear post has no front neighbour, check the timber or watch the flank.
  const round=(tick+Math.round(post.x*31))%(HZ*9);
  const inspecting=r.posts.length===3&&post.x<r.x&&round>HZ*5&&(p.role==='worker'||p.role==='guard');
  const position=inspecting?point(post.x,r.z+4.28):post;
  if(!insideStep(p,position)){
    p.intent=inspecting?'巡视围挡':'返回岗位';return;
  }
  p.intent=inspecting?'检查围挡':({worker:'看守院门',civilian:'院内待避',medic:'院内待诊',guard:'院内警戒'})[p.role];
  p.yaw=Math.atan2(r.x-p.x,r.gate.z-p.z)+Math.sin(tick/(p.role==='guard'?19:41)+p.post!.x)*(p.role==='guard'?.83:.23);
}
