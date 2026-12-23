// Salt Bay is a fictional playfield. One grid unit is one metre in the scene.
export type Point = {x:number; z:number};
export const point = (x:number,z:number):Point=>({x,z});
export const dist = (a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const key = (p:Point)=>`${Math.round(p.x)},${Math.round(p.z)}`;
export type Role = 'worker'|'guard'|'medic'|'civilian';
export type Site = Point & {id:string;name:string;story:string;danger:number;roster:[string,Role][]};
export const sites: Site[] = [
  {id:'base', name:'泵站岛',x:0,z:0,danger:0,story:'沿旧公路向东，过桥寻找林场班组。',roster:[]},
  {id:'yard', name:'盐湾林场',x:32,z:0,danger:2,story:'小满：夜班没来交接。老许去了东边的河湾村。',roster:[['林小满','worker'],['邵叔','civilian'],['任清','worker']]},
  {id:'village', name:'河湾村',x:53,z:2,danger:3,story:'老许：地上有我们班的粉笔箭头。怎么都指向泵站？',roster:[['许长顺','worker'],['方婶','civilian'],['小何','civilian'],['梁冬','civilian']]},
  {id:'clinic', name:'乡镇诊所',x:47,z:-26,danger:3,story:'沈岚：夜班的人把伤员送来，又转回镇里找人了。',roster:[['沈岚','medic'],['俞平','medic'],['张伯','civilian']]},
  {id:'shop', name:'汽修厂',x:49,z:28,danger:4,story:'杜斌：修车棚前有个橙箱，值班档案就放在里面。',roster:[['杜斌','worker'],['钱鑫','worker'],['赵兰','civilian']]},
  {id:'post', name:'公路检查站',x:78,z:25,danger:6,story:'护卫队：中继站还有微弱呼叫。我们能掩护你。',roster:[['周远','guard'],['陈枫','guard'],['穆青','guard']]},
  {id:'town', name:'盐湾镇中心',x:78,z:-1,danger:7,story:'居民：是陶姐让我们看着那盏灯走。她还在北边等人。',roster:[['梁安','civilian'],['朱绮','medic'],['邱阳','civilian'],['孙秀','civilian'],['陈遥','civilian']]},
  {id:'relay', name:'北侧中继站',x:88,z:-32,danger:8,story:'陶姨：最后一个班，还差人守。  /  行动员：这班岗，我来接。',roster:[['陶桂兰','worker'],['简宁','guard'],['章玉','civilian']]}
];
// The front yard is a controlled passage, not an open road. Only residents moving
// to/from their posts cross its sliding gate; outside pathfinding stops at the sill.
export const refuges=sites.slice(1).map(s=>{
  const x=s.x-3,z=s.z-8;
  const slots=[[0,4.26],[1.03,3.06],[-1.06,3.06],[-1.03,4.32],[1.03,4.32]];
  return {x,z,site:s.id,inside:point(x,z+4.8),gate:point(x,z+5.4),exit:point(x,z+6.2),
    posts:slots.slice(0,s.roster.length).map(([dx,dz])=>point(x+dx,z+dz))};
});
export type Refuge=typeof refuges[number];
export const refugeAt=(id:string)=>refuges.find(r=>r.site===id);
export const contact=(s:Site)=>refugeAt(s.id)?.exit??s;
export const inCourt=(r:Refuge,p:Point)=>Math.abs(r.x-p.x)<2.45&&p.z>r.z+2.25&&p.z<r.z+5.9;
export const buildings = sites.flatMap((s,i)=>{
  const offsets = i===0 ? [[-5,-3]] : [...[2,4,6].includes(i)?[[6,5]]:[],...i===6?[[7,-7],[-7,6]]:[]];
  const extras=offsets.map(([x,z])=>({x:s.x+x,z:s.z+z,site:s.id}));
  return i?[refuges[i-1],...extras]:extras;
});
// Share the same bends between the field, briefing and navigation display.
const bends:Record<string,Point[]>={
  'village-clinic':[point(54,-5)],'yard-shop':[point(41,16),point(41,25)],
  'clinic-town':[point(69,-8),point(70,-2)]
};
export const lanes = [[0,1],[1,2],[1,3],[2,3],[1,4],[2,4],[4,5],[5,6],[2,6],[6,7],[3,7],[3,6]]
  .map(([a,b])=>[sites[a],...(bends[`${sites[a].id}-${sites[b].id}`]??[]),sites[b]]);
export const roads:[Point,Point][] = lanes.flatMap(line=>line.slice(1).map((p,i):[Point,Point]=>[line[i],p]));
export const woods:Point[] = [[-7,3],[-5,6],[6,-6],[9,5],[26,-8],[26,6],[30,10],[35,9],[38,-5],[39,9],[44,5],[53,12],[40,-24],[52,-21],[58,-14],[39,24],[55,22],[71,26],[72,-8],[88,-23],[82,-37],[96,-29]].map(([x,z])=>point(x,z));
export function ground(x:number,z:number) {
  if(x>=10 && x<=27 && Math.abs(z)<=2.5) return true;
  if(x<20) return Math.hypot(x,z)<13.8+Math.sin(x*.8)*.61+Math.sin(z*.52)*.77;
  const coast=22.6+Math.sin(z*.36)*1.6+Math.cos(z*.21);
  return x>coast && x<106+2*Math.sin(.38*z) && Math.abs(z)<46+1.8*Math.sin(x*.37)-Math.max(0,Math.abs(x-66)-26)*.54;
}
export function open(x:number,z:number) {
  return ground(x,z) && !buildings.some(b=>Math.abs(b.x-x)<2.25&&Math.abs(b.z-z)<2.25)
    && !refuges.some(r=>Math.abs(r.x-x)<2.45&&z>=r.z+1.1&&z<r.z+5.9);
}
export const total = sites.reduce((n,s)=>n+s.roster.length,0);
export const roleName:Record<Role,string>={worker:'工人',civilian:'居民',guard:'护卫',medic:'医生'};
export const landing = (s:Point)=>point(s.x,s.z+3);
// The GLB's working door is on local +X. Park that side towards the yard,
// and use the step outside it as the single boarding target, not the H circle.
export function liftHeading(s:Site){
  const gate=contact(s),pad=landing(s);
  return Math.atan2(pad.z-gate.z,gate.x-pad.x);
}
export function hatchAt(s:Site){
  const pad=landing(s),angle=liftHeading(s);
  return point(pad.x+1.32*Math.cos(angle),pad.z-1.32*Math.sin(angle));
}
// Keep the approach to every gate and the path to the pad free of blueprints.
export function evacuationLane(p:Point){
  return refuges.some((r,i)=>{
    const a=r.exit,b=landing(sites[i+1]),dx=b.x-a.x,dz=b.z-a.z;
    const u=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
    return dist(p,point(a.x+dx*u,a.z+dz*u))<1.5;
  });
}
export function nearest<T extends Point>(list:readonly T[],p:Point):T {
  return list.reduce((a,b)=>dist(a,p)<=dist(b,p)?a:b);
}
export function clearLine(a:Point,b:Point,free=open) {
  const steps=Math.ceil(dist(a,b)*3);
  for(let i=1;i<=steps;i++) if(!free(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps))return false;
  return true;
}
// Deterministic A* with four-connected neighbours; callers cache the route until the goal changes.
export function pathTo(a:Point,b:Point,free=open):Point[] {
  if(!free(b.x,b.z))return [];
  if(clearLine(a,b,free))return [point(b.x,b.z)];
  const start=point(Math.round(a.x),Math.round(a.z));
  type Node=Point & {cost:number; estimate:number;parent?:Node};
  const next:Node[]=[{...start,cost:0,estimate:0}];
  const best=new Map<string,number>([[key(start),0]]);
  while(next.length) {
    const node=next.pop()!;
    if(node.cost!==best.get(key(node))) continue;
    if(dist(node,b)<1.05 && clearLine(node,b,free)){
      const path=[point(b.x,b.z)];
      for(let n:Node|undefined=node;n;n=n.parent)path.push(point(n.x,n.z));
      return path.reverse();
    }
    for(const [dx,dz] of [[1,0],[0,-1],[-1,0],[0,1]]) {
      const x=node.x+dx,z=node.z+dz,cost=node.cost+1,id=`${x},${z}`;
      if((best.get(id)??Infinity)<=cost || !free(x,z) || !clearLine(node,{x,z},free))continue;
      best.set(id,cost);
      const estimate=cost+Math.abs(b.x-x)+Math.abs(b.z-z);
      let i=next.length;
      while(i && next[i-1].estimate<estimate)i--;
      next.splice(i,0,{x,z,cost,estimate,parent:node});
    }
  }
  return [];
}
