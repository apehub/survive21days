import {clearLine,contact,dist,evacuationLane,hatchAt,key,landing,nearest,open,pathTo,point,refuges,refugeAt,sites,woods,type Point,type Role,type Site} from './level';
import {advanceDoors,blockedRoute,crossGate,escapePoint,indoors,postDuty,type Resident} from './refuge';
import {clock,DAY,finish,HZ,type Ledger} from './outcome';

export type Action='idle'|'shoot'|'melee'|'chop'|'carry';
export type Input={dx?:number;dz?:number;aim?:Point;shoot?:boolean;melee?:boolean;sprint?:boolean};
export type Order='follow'|'hold'|'move'|'harvest'|'build'|'return';
export const devices={
  fence:{label:'路障',cost:3,description:'吸引并阻挡近处的感染者'},
  mine:{label:'感应雷',cost:2,description:'触发一次，爆破周围 4 米'},
  coil:{label:'电网',cost:4,description:'反复放电，每次消耗耐久'},
  pit:{label:'火坑',cost:3,description:'触发后持续燃烧 6 秒，覆盖 3 米'}
} as const;
export type Device=keyof typeof devices;
export const fireTicks=HZ*6, fireRadius=3;
export const supply=point(3,.6), panel=point(1,-4),radio=point(5,-3),barricade=point(9,0);
export const setup=[{...supply,label:'领取空投装备'},{...panel,label:'展开太阳能组件'},{...radio,label:'激活通信终端'},{...barricade,label:'布设桥头路障'}];
// The radio confirms touchdown in world hours. Boarding and departure have their own windows.
export const touchdown=Math.round(DAY*2/24),approach=touchdown-Math.round(2.5*HZ);
export const doorsClose=touchdown+5*HZ,flightTicks=doorsClose+3*HZ;
export function flightPhase(t:number){
  return t<approach?'inbound':t<touchdown?'approach':t<doorsClose?'loading':'leaving';
}
export function aircraftProgress(t:number){
  // Map the simulation clock to the three authored segments of the aircraft animation.
  if(t<approach)return null;
  if(t<touchdown)return .35*(t-approach)/(touchdown-approach);
  if(t<doorsClose)return .35+.35*(t-touchdown)/(doorsClose-touchdown);
  return .7+.3*(t-doorsClose)/(flightTicks-doorsClose);
}
// Rates and durations are in simulation ticks. Only the simulation can spend ammunition.
export const weapons={
  rifle:{name:'自动步枪',damage:37,range:15,interval:6,noise:18,targets:1},
  focus:{name:'精准点射',damage:74,range:18,interval:18,noise:22,targets:2},
  escort:{name:'护卫卡宾枪',damage:37,range:11,interval:16,noise:14,targets:1},
  melee:{name:'近战横扫',damage:50,range:2.55,interval:13,noise:0,targets:Infinity}
} as const;
export const specialties:Record<Role,{hp:number;capacity:number;ammo:number;skill:string}>={
  civilian:{hp:70,capacity:2,ammo:0,skill:'采运 2 木'},worker:{hp:85,capacity:4,ammo:0,skill:'施工 · 采运 4 木'},
  medic:{hp:75,capacity:0,ammo:0,skill:'6 米内每秒治疗 6 点'},guard:{hp:105,capacity:0,ammo:90,skill:'卡宾枪 · 11 米'}
};
// At the garage door, away from the call point and the landing circle.
export const archiveBox=point(51,25);
const actor=(p:Point,hp:number)=>({...point(p.x,p.z),hp,max:hp,yaw:0,walking:false,action:'idle' as Action,cool:0,hit:0,route:[] as Point[],goal:'',stuck:0});
export type Actor=ReturnType<typeof actor>;
export type Person=Actor & Ledger & Resident & {role:Role;site:string;order:Order;dest?:Point;log:number;work:number;ammo:number;stock:string};
export type Fort=Point & {type:Device;hp:number;ready:boolean;cost:number;builder:string;cool:number};
export type Enemy=Actor & {alert:number;fast:boolean};
export type Trace=Point & {end:Point;age:number;type:'shot'|'slash'|'shock'|'burst'};
const yaw=(a:Point,b:Point)=>Math.atan2(b.x-a.x,b.z-a.z);
export const facing=(v:Actor,d:number)=>point(v.x+Math.sin(v.yaw)*d,v.z+Math.cos(v.yaw)*d);
const circle=(p:Point,i:number,r:number)=>point(p.x+Math.cos(i)*r,p.z+Math.sin(i)*r);
const present=(s:Person)=>s.status==='field'||s.status==='boarding';
function vacant(p:Point,r=2,skip=0){
  for(let i=0;i<28;i++){
    const n=circle(p,skip+i*2.4,r);
    if(open(n.x,n.z))return n;
  }
  return point(p.x,p.z);
}
function face(a:Actor,p:Point) {if(dist(a,p)>.001)a.yaw=yaw(a,p);}
function stepActor(a:Actor){
  a.walking=false;if(a.stuck>0)a.stuck--;
  if(a.hit>0)a.hit--;if(a.cool>0)a.cool--;
  if(!a.cool)a.action='idle';
}
function stride(a:Actor,p:Point,speed:number) {
  const d=dist(a,p);if(d<.001)return;
  const m=Math.min(1,speed/HZ/d),x=a.x+(p.x-a.x)*m,z=a.z+(p.z-a.z)*m;
  if(open(x,a.z)){a.walking||=Math.abs(x-a.x)>.001;a.x=x;}
  if(open(a.x,z)){a.walking||=Math.abs(z-a.z)>.001;a.z=z;}
}
// Cache waypoints. A moving goal only invalidates a route after crossing a metre boundary.
function go(a:Actor,p:Point,speed:number,reach=.25) {
  if(dist(a,p)<=reach)return true;
  const id=key(p);
  if(!a.stuck && (a.goal!==id||!a.route.length)){
    a.route=pathTo(a,p);a.goal=id;a.stuck=a.route.length?5:30;
  }
  const next=a.route[0];if(!next)return false;
  face(a,next);stride(a,next,speed);
  if(dist(a,next)<.06)a.route.shift();
  if(!a.walking){a.goal='';a.stuck=0;}
  return false;
}
export class Operation {
  tick=0;phase=0;kills=0;stock=5;archive=false;reload=0;mag=24;ammo=72;meds=2;
  fireMode:'rifle'|'focus'='rifle';
  get canSearch(){return !this.archive&&this.active.has('shop')&&dist(this.hero,archiveBox)<=2;}
  switchMode(){
    if(this.report||!this.phase)return false;
    this.fireMode=this.fireMode==='rifle'?'focus':'rifle';
    const w=weapons[this.fireMode];this.say(`${w.name} · 伤害 ${w.damage} · ${w.range} 米 · ${w.targets===2?'可贯穿两名目标':'持续压制'}`);return true;
  }
  hero=actor(sites[0],120);seen=new Set<string>();active=new Set<string>();
  readonly contacts=new Map<string,string>();
  readonly doors=new Map(refuges.map(r=>[r.site,{open:0,hold:0,next:0}]));
  people:Person[]=[];enemies:Enemy[]=[];forts:Fort[]=[];effects:Trace[]=[];
  readonly highRisk:boolean;
  readonly support:Person[]=[];
  // Support follows orders and takes damage but never enters the rescue manifest or score.
  readonly team:Person[];
  trees=woods.map(p=>({...p,wood:12}));
  report?:ReturnType<typeof finish>;
  flight?:{site:Site;elapsed:number;names:string[];passengers:Set<string>;nextBoard:number};
  // A flight temporarily owns the marker, never the player's next waypoint.
  private suggested='yard';
  private waypoint?:string;
  get target(){return this.waypoint??this.suggested;}
  get nextWaypoint(){return this.waypoint;}
  navigate(id:string){
    if(this.report||!sites.some(s=>s.id===id))return false;
    this.waypoint=id;return true;
  }
  message='';messageUntil=0;events:string[]=[];
  private lastCell='';
  constructor(loadout:'ammo'|'medical'='ammo',rank=0,private seed=1729,exercise=false){
    this.highRisk=exercise&&rank>=1;
    this.ammo+=Math.min(5,Math.max(0,Math.floor(rank)))*12;
    if(this.highRisk){
      for(const [i,pos] of [point(-3.8,2.8),point(2.1,5.8)].entries()){
        this.support.push({...actor(pos,120),role:'guard',name:`空勤 ${i+1} 号`,site:'base',status:'field',order:'follow',work:0,log:0,ammo:150,stock:'base'});
      }
    }
    if(loadout==='ammo')this.ammo+=36;else this.meds+=2;
    for(const s of sites){
      const home=refugeAt(s.id);
      s.roster.forEach(([name,role],i)=>{
        const post=home!.posts[i];
        this.people.push({...actor(post,specialties[role].hp),home,post,role,name,site:s.id,status:'lost',order:'hold',work:0,log:0,ammo:specialties[role].ammo,stock:s.id});
      });
      for(let i=0;i<s.danger;i++)this.spawn(s,4+this.rand()*5,s.danger>=4&&i%3===1);
    }
    this.team=[...this.people,...this.support];
    if(this.highRisk)for(const s of sites.slice(1)){
      this.spawn(s,8,true);this.spawn(s,10,false);
    }
    this.explore();
  }
  private rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
  get time(){return clock(this.tick);}
  get site(){return nearest(sites,this.hero);}
  get pad(){const list=sites.filter(s=>this.active.has(s.id));return list.length?nearest(list,this.hero):sites[0];}
  get destination():Point {
    if(this.flight)return landing(this.flight.site);
    const s=sites.find(s=>s.id===this.target)??this.pad;
    return setup[this.phase]??(this.active.has(s.id)?landing(s):contact(s));
  }
  private get signal(){
    return sites.find(s=>s.roster.length&&!this.active.has(s.id)&&dist(this.hero,contact(s))<=2.4&&clearLine(this.hero,contact(s)));
  }
  get obstruction(){
    const f=this.flight;
    if(!f||f.elapsed>=doorsClose)return;
    for(const p of this.people){
      if(p.status!=='boarding'||this.aboard(p))continue;
      const threat=blockedRoute(this.enemies,indoors(p)?p.home!.exit:p,p.dest!);
      if(threat)return threat;
    }
  }
  // A sighting is not a blockade. Only the crew can report a blocked lane off screen.
  passage(site:Site){
    const gate=contact(site),step=hatchAt(site);
    const threat=this.flight?.site.id===site.id?this.obstruction:blockedRoute(this.enemies,gate,step);
    if(threat){
      const label=dist(threat,gate)<2.55?'院门受阻':dist(threat,step)<2.55?'舱门受阻':'通道受阻';
      return {label,threat};
    }
    const east=site.id==='yard'&&this.enemies.some(e=>e.hp>0&&e.x>site.x&&Math.abs(e.z-site.z)<=6&&dist(this.hero,e)<14&&clearLine(this.hero,e));
    return {label:east?'东路有感染者':'',threat:undefined};
  }
  get ready(){return this.phase===setup.length;}
  get canFly(){return this.ready&&this.active.has(this.pad.id)&&dist(this.hero,landing(this.pad))<=9;}
  eligible(s=this.pad){return this.people.filter(p=>p.status==='field'&&dist(p,landing(s))<=10);}
  get canDispatch(){return !this.report&&!this.flight&&this.canFly&&this.eligible().length>0;}
  atHatch(p:Person){
    const f=this.flight;
    return p.status==='boarding'&&!!f&&flightPhase(f.elapsed)==='loading'&&
      !p.crossing&&!indoors(p)&&dist(p,hatchAt(f.site))<=.43;
  }
  say(text:string){this.message=text;this.messageUntil=this.tick+HZ*5;this.events.unshift(text);this.events.length=Math.min(this.events.length,8);return false;}
  private explore(){
    const k=key(this.hero);if(k===this.lastCell)return;this.lastCell=k;
    const cx=Math.round(this.hero.x),cz=Math.round(this.hero.z);
    for(let x=cx-14;x<=cx+14;x++)for(let z=cz-14;z<=cz+14;z++)if((x-cx)**2+(z-cz)**2<=196)this.seen.add(`${x},${z}`);
  }
  private spawn(p:Point,r:number,fast:boolean){
    const pos=vacant(p,r,this.rand()*Math.PI*2);
    this.enemies.push({...actor(pos,fast?48:68),alert:0,fast});
  }
  get prompt(){
    if(!this.ready)return setup[this.phase].label;
    if(this.canSearch)return '搜索检修箱 · 回收档案';
    const s=this.signal;
    if(s)return '接应人员 · '+s.name+'院门';
    return this.canDispatch?'呼叫运输机':'';
  }
  interact(){
    if(this.report)return false;
    if(!this.ready){
      const task=setup[this.phase];if(dist(this.hero,task)>3.5)return this.say('靠近目标再按 E · '+task.label);
      this.phase++;
      if(this.ready){this.active.add('base');this.forts.push({...barricade,type:'fence',hp:170,ready:true,cost:0,builder:'',cool:0});}
      this.say(this.ready?'通信建立 · 向东过桥，在林场门灯旁联络夜班':`已完成：${task.label}`);return true;
    }
    if(this.canSearch){
      this.archive=true;
      this.say('已收好工程档案 · 夜班全员在岗，分守各处岔路。');return true;
    }
    const s=this.signal;
    if(!s)return this.say('靠近门灯按 E 联络；已联络的人员可按 X 选人撤离，或按 Tab 派出');
    this.active.add(s.id);
    for(const p of this.people)if(p.site===s.id&&p.status==='lost'){
      p.status='field';postDuty(p,this.tick);
    }
    this.ammo+=s.id==='post'?96:36;this.meds+=s.id==='clinic'?4:1;
    if(s.id==='shop')this.stock+=6;
    let line=s.story;
    if(s.id==='yard'){
      const {label,threat}=this.passage(s);
      line=threat?'小满：撤离路上有感染者！我们先不出去。':label?'小满：东路有动静。我们三个都在院里等。':'小满：我们三个都在。等飞机落地，我们再开门。';
    }else if(this.active.has('relay')&&(s.id==='town'||s.id==='post')){
      line=s.id==='post'?'周远：中继站的信号收到了。需要人掩护就叫我们。':'居民：多亏陶姐沿路留的灯，我们才找到了这里。';
    }else if(s.id==='relay'&&this.active.size<sites.length)line='陶姨：那些门灯是给搜救队留的，别漏了还在等的人。';
    this.contacts.set(s.id,line);this.say(line);
    this.suggested=s.id;
    // Reaching the chosen contact fulfils it. A different pinned station survives a detour.
    if(this.waypoint===s.id)this.waypoint=undefined;
    return true;
  }
  call(names:string[]){
    if(this.report||this.flight)return false;
    const site=this.pad,available=this.eligible(site);
    if(!this.canFly||!names.length||names.length>4||new Set(names).size!==names.length||!names.every(n=>available.some(p=>p.name===n)))return this.say('名单无效 · 每班最多 4 人，仅可接走停机区附近的队员');
    if(this.waypoint===site.id)this.waypoint=undefined;
    this.flight={site,elapsed:0,names:[...names],passengers:new Set(),nextBoard:touchdown};
    for(const p of available)if(names.includes(p.name)){
      this.release(p);p.missedAt=undefined;p.status='boarding';p.order='hold';p.dest=hatchAt(site);
    }
    this.say(`收到，${site.name} ${names.length} 人 · 请先清理通往 H 区的路`);return true;
  }
  get flightExceptions(){
    const f=this.flight;if(!f)return '';
    const roster=this.people.filter(p=>f.names.includes(p.name));
    const dead=roster.filter(p=>p.status==='dead').map(p=>p.name);
    const missed=roster.filter(p=>p.status==='field'&&p.missedAt===f.site.id).map(p=>{
      const place=indoors(p)&&!p.crossing?'院内':p.order==='return'?'回院途中':'附近';
      return `${p.name}（${nearest(sites,p).name}${place}）`;
    });
    return [missed.length?'误机：'+missed.join('、'):'',dead.length?'阵亡：'+dead.join('、'):''].filter(Boolean).join(' · ');
  }
  private depart(){
    const f=this.flight;if(!f)return;
    f.elapsed++;
    if(f.elapsed===touchdown)this.say('机舱已开 · 掩护人员登机');
    if(f.elapsed>=f.nextBoard&&f.elapsed<doorsClose){
      const next=this.people.find(p=>!this.aboard(p)&&this.atHatch(p));
      if(next){
        f.passengers.add(next.name);next.intent='已登机';next.walking=false;
        f.nextBoard=f.elapsed+Math.round(HZ*.3);
      }
    }
    if(f.elapsed===doorsClose){
      for(const p of this.people)if(p.status==='boarding'&&!this.aboard(p)){
        this.release(p);p.status='field';p.missedAt=f.site.id;
        // A late passenger who has started crossing should return through the gate,
        // not remain stranded on the threshold or be moved back by teleportation.
        p.order=p.home?.site===f.site.id&&(!indoors(p)||p.crossing)?'return':'hold';
      }
    }
    if(f.elapsed>=flightTicks){
      const exceptions=this.flightExceptions;
      for(const p of this.people)if(this.aboard(p)){
        p.status='safe';p.intent=undefined;p.dest=undefined;
      }
      this.flight=undefined;
      // Don't advance past a missed passenger or a new contact made while away.
      // An explicit waypoint still takes precedence over this default suggestion.
      if(this.people.some(p=>p.status==='field'&&p.missedAt===f.site.id&&f.names.includes(p.name)))this.suggested=f.site.id;
      else if(this.suggested===f.site.id){
        const pending=sites.filter(s=>s.roster.length&&!this.active.has(s.id));
        const available=pending.length?pending:sites.filter(s=>this.active.has(s.id)&&this.eligible(s).length);
        if(available.length)this.suggested=nearest(available,this.hero).id;
      }
      this.say(`运输机已离场 · 撤出 ${f.passengers.size} / ${f.names.length} 人${exceptions?' · '+exceptions:''}`);
    }
  }
  aboard(p:Person){return p.status==='boarding'&&!!this.flight?.passengers.has(p.name);}
  private release(p:Person){
    const f=this.forts.find(f=>!f.ready&&f.builder===p.name);
    if(f){this.forts.splice(this.forts.indexOf(f),1);this.stock+=f.cost;}
    p.dest=undefined;p.route=[];p.goal='';p.work=0;p.stuck=0;
    p.intent=undefined;p.caution=0;p.fallback=undefined; // Never teleport someone halfway through a door.
  }
  order(names:string[],order:Exclude<Order,'build'>,dest?:Point){
    if(this.report||!this.ready)return false;
    if(order==='move'&&(!dest||!open(dest.x,dest.z)||!this.seen.has(key(dest))))return this.say('目的地未探索或不能通行');
    let n=0;
    for(const p of this.team){
      if(!names.includes(p.name)||p.status!=='field'||(order==='return'&&!p.home))continue;
      if(order==='harvest'&&p.role!=='worker'&&p.role!=='civilian')continue;
      if(order==='harvest'&&!p.log&&!this.trees.some(t=>t.wood&&this.seen.has(key(t))))continue;
      this.release(p);p.order=order;p.dest=dest?point(dest.x,dest.z):undefined;
      if(order==='harvest'&&dest){const t=nearest(this.trees,dest);p.dest=t.wood&&this.seen.has(key(t))?t:undefined;}
      n++;
    }
    if(!n)return this.say(!names.length?'请先选人':order==='return'?'只有获救居民可以回原院':'没有符合条件的人员或可用树木');
    this.say(`${n} 人已接令 · `+({follow:'跟随',move:'前往指定位置',harvest:'采木并运到最近站点',hold:'原地守备',return:'返回原避难所'}[order]));return true;
  }
  build(type:Device,p:Point,names:string[]){
    if(this.report||!this.ready||!Object.hasOwn(devices,type))return false;
    const worker=this.people.find(a=>a.status==='field'&&a.role==='worker'&&a.order!=='build'&&names.includes(a.name)&&dist(a,this.hero)<=14);
    if(!worker)return this.say('请先选中 14 米内未施工的工人');
    if(evacuationLane(p))return this.say('请留出院门到 H 区的撤离通道');
    if(!open(p.x,p.z)||!this.seen.has(key(p))||dist(p,this.hero)>12||sites.some(s=>dist(p,landing(s))<2.7)||this.forts.some(f=>dist(f,p)<1.8))return this.say('选址无效 · 请选择身边已探索的空地，避开停机位');
    const cost=devices[type].cost;if(this.stock<cost)return this.say(`木材不足 · 需要 ${cost} 木`);
    this.release(worker);this.stock-=cost;worker.order='build';worker.dest=point(p.x,p.z);
    this.forts.push({...worker.dest,type,hp:type==='fence'?170:90,cost,builder:worker.name,ready:false,cool:0});
    this.say(`${worker.name} 前往施工 · ${devices[type].label}`);return true;
  }
  private job(p:Person,i:number){
    if(p.order==='build'&&p.dest){
      if(go(p,p.dest,3.9,1.2)){
        face(p,p.dest);p.action='chop';
        if(++p.work>=HZ*2){
          const f=this.forts.find(f=>f.builder===p.name&&!f.ready);if(f){f.ready=true;this.say(`${devices[f.type].label} 已启用`);}
          p.order='hold';p.work=0;
        }
      }return;
    }
    if(p.order==='harvest'){
      const size=specialties[p.role].capacity;
      const available=this.trees.filter(t=>t.wood>0&&this.seen.has(key(t)));
      if(p.log>=size||(!available.length&&p.log)){
        p.action='carry';const site=nearest(sites.filter(s=>this.active.has(s.id)),p);
        if(go(p,site,3,1.5)){this.stock+=p.log;this.say(`${p.name} 运回 ${p.log} 木 · ${site.name}`);p.log=0;p.work=0;}
      }else if(available.length){
        const t=available.find(t=>t===p.dest)??nearest(available,p);p.dest=t;
        if(go(p,t,4,1.1)){
          face(p,t);p.action='chop';
          if(++p.work>=HZ*.6){t.wood--;p.log++;p.work=0;}
        }
      }else p.order='hold';
      return;
    }
    if(p.order==='move'&&p.dest){if(go(p,p.dest,4.6,.45))p.order='hold';}
    else if(p.order==='follow'){
      const dest=vacant(this.hero,1.45+(i%3)*.66,i*2.4);
      go(p,dest,5.8,.56);
    }
  }
  heal(){
    if(this.report||!this.meds||this.hero.hp>=this.hero.max)return false;
    this.meds--;this.hero.hp=Math.min(this.hero.max,this.hero.hp+55);this.say('使用急救包 · 恢复生命');return true;
  }
  reloadGun(){if(!this.report&&this.phase&&this.ammo&&this.mag<24&&!this.reload)this.reload=HZ;}
  private hit(a:Actor,damage:number){a.hit=5;a.hp=Math.max(0,a.hp-damage);}
  private trace(a:Point,end:Point,type:Trace['type']){this.effects.push({...point(a.x,a.z),end:point(end.x,end.z),age:0,type});}
  private fire(a:Actor,melee:boolean){
    const mode=melee?'melee':a===this.hero?this.fireMode:'escort';
    const w=weapons[mode],dx=Math.sin(a.yaw),dz=Math.cos(a.yaw);
    let end=facing(a,w.range);
    const hits:{enemy:Enemy;depth:number}[]=[];
    for(const e of this.enemies){
      if(e.hp<=0)continue;
      const d=dist(a,e);
      if(d<w.noise)e.alert=Math.max(e.alert,HZ*5);
      if(d>w.range)continue;
      const f=(e.x-a.x)*dx+(e.z-a.z)*dz;
      if(f<0||!clearLine(a,e))continue;
      if(melee){if(f>=d*.25)this.hit(e,w.damage);}
      else if(Math.abs((e.x-a.x)*dz-(e.z-a.z)*dx)<(mode==='focus'?.56:.66+d*.035))hits.push({enemy:e,depth:f});
    }
    for(const {enemy} of hits.sort((u,v)=>u.depth-v.depth).slice(0,w.targets)){
      this.hit(enemy,w.damage);end=enemy;
    }
    if(!hits.length&&!melee){for(let i=.25;i<w.range;i+=.25){const p=facing(a,i);if(!open(p.x,p.z)){end=p;break;}}}
    this.trace(a,end,melee?'slash':'shot');a.action=melee?'melee':'shoot';a.cool=w.interval;
  }
  private control(input:Input){
    const h=this.hero;stepActor(h);
    const dx=input.dx??0,dz=input.dz??0,len=Math.max(1,Math.hypot(dx,dz));
    if(dx||dz){const target=point(h.x+dx/len,h.z+dz/len);face(h,target);stride(h,target,input.sprint?8:5.6);this.explore();}
    if(input.aim)face(h,input.aim);
    if(this.reload&&!--this.reload){const n=Math.min(24-this.mag,this.ammo);this.ammo-=n;this.mag+=n;}
    if(!this.phase||h.cool)return;
    if(input.melee)this.fire(h,true);
    else if(input.shoot&&!this.reload&&this.mag){this.mag--;this.fire(h,false);if(!this.mag)this.reloadGun();}
  }
  private tend(p:Person){
    if(p.role!=='medic'||this.tick%HZ)return;
    const inside=indoors(p);
    const patients:Actor[]=this.team.filter(a=>present(a)&&!this.aboard(a)&&
      (inside?indoors(a)&&p.home===a.home:!indoors(a)));
    if(!inside)patients.unshift(this.hero);
    const hurt=patients.find(a=>a.hp>0&&a.hp<a.max&&dist(p,a)<6&&(inside||clearLine(p,a)));
    if(hurt){hurt.hp=Math.min(hurt.max,hurt.hp+6);face(p,hurt);p.intent='正在救护';}
  }
  private crew(){
    advanceDoors(this.doors);
    this.team.forEach((p,i)=>{
      if(p.status==='lost'){
        if(dist(p,this.hero)<16){stepActor(p);postDuty(p,this.tick);}
        return;
      }
      if(!present(p)||this.aboard(p))return;
      stepActor(p);p.intent=undefined;
      const gate=p.home,door=this.doors.get(p.site),waiting=p.status==='boarding';
      const loading=waiting&&this.flight&&flightPhase(this.flight.elapsed)==='loading';
      if(p.crossing){
        // A threat can reach the sill while someone is already stepping out. Until
        // they clear the gate, let them turn back without ever jumping the wall.
        if(gate&&p.crossing==='out'&&indoors(p)){
          const danger=blockedRoute(this.enemies,gate.exit,loading?p.dest!:gate.exit);
          if(danger||(!waiting&&(p.order==='hold'||p.order==='return'))||(waiting&&!loading)){
            p.crossing='in';
            if(danger)p.caution=10;
          }
        }
        crossGate(p,door!,p.crossing);
        if(p.caution)p.intent='出口受阻';
        return;
      }
      if(gate&&indoors(p)){
        if(waiting&&!loading){p.intent='院内候机';return;}
        if(!waiting&&(p.order==='hold'||p.order==='return')){
          p.order='hold';postDuty(p,this.tick);this.tend(p);return;
        }
        // An evacuation checks the entire lane; an explicit work order checks the sill.
        const danger=blockedRoute(this.enemies,gate.exit,loading?p.dest!:gate.exit);
        if(danger)p.caution=10;
        if(p.caution){p.caution--;p.intent=danger?'出口受阻':'观察出口';return;}
        crossGate(p,door!,'out');return;
      }
      const canShoot=p.role==='guard'&&p.ammo>0;
      const visible=this.enemies.filter(e=>e.hp>0&&dist(p,e)<(canShoot?weapons.escort.range:5)&&clearLine(p,e));
      const e=visible.length?nearest(visible,p):undefined;
      const distance=e?dist(p,e):Infinity;
      if(e&&canShoot&&(!loading||distance<2)){
        face(p,e);p.intent='掩护射击';if(!p.cool){this.fire(p,false);p.ammo--;}return;
      }
      const working=p.order==='harvest'||p.order==='build';
      if(e&&distance<(working&&!waiting?4:2.55)){
        if(!p.caution||!p.fallback||dist(p,p.fallback)<.4){
          p.fallback=escapePoint(p,e,this.enemies);p.route=[];p.stuck=0;
        }
        p.caution=12;
      }
      if(p.caution){
        p.caution--;p.intent='遇险暂避';if(p.log)p.action='carry';
        if(p.fallback)go(p,p.fallback,5,.3);
        if(e&&distance<1.8&&!p.cool){face(p,e);this.fire(p,true);p.cool=25;}
        if(!p.caution){p.fallback=undefined;p.route=[];p.stuck=0;}
        return;
      }
      if(waiting){
        p.intent=loading?'赶往机舱':'原地候机';
        if(loading)go(p,p.dest!,5.5,.27);
        return;
      }
      if(p.order==='return'&&gate){
        p.intent='返回院门';
        if(go(p,gate.exit,4.6,.09))crossGate(p,door!,'in');
        return;
      }
      this.job(p,i);this.tend(p);
    });
  }
  private hostile(){
    const targets=[this.hero,...this.team.filter(p=>present(p)&&!indoors(p)&&!this.aboard(p))];
    for(const f of this.forts){
      if(!f.ready||f.hp<=0||f.type==='fence')continue;
      if(f.type==='pit'){
        // Burn once on contact, including late arrivals. The field clock owns expiry.
        if(!f.cool){
          if(!this.enemies.some(e=>e.hp>0&&dist(e,f)<1.75&&clearLine(f,e)))continue;
          f.cool=fireTicks;this.trace(f,f,'burst');
        }
        if(f.cool%(HZ/2)===0)for(const e of this.enemies){
          if(e.hp>0&&dist(e,f)<fireRadius&&clearLine(f,e))this.hit(e,15);
        }
        if(!--f.cool)f.hp=0;
        continue;
      }
      if(f.cool&&--f.cool)continue;
      if(!this.enemies.some(e=>e.hp>0&&dist(e,f)<2&&clearLine(f,e)))continue;
      for(const e of this.enemies)if(dist(e,f)<(f.type==='mine'?4:2.5)&&clearLine(f,e))this.hit(e,f.type==='mine'?120:24);
      if(f.type==='mine')f.hp=0;else{f.cool=HZ;f.hp-=5;}
      this.trace(f,f,f.type==='mine'?'burst':'shock');
    }
    const dark=this.time.night;
    for(const e of this.enemies){
      if(e.hp<=0)continue;stepActor(e);if(e.alert)e.alert--;
      const tgt=nearest(targets,e),d=dist(e,tgt);
      if(!e.alert&&d>7+dark*5)continue;
      if(d<7)e.alert=HZ*4;
      const wall=this.forts.find(f=>f.type==='fence'&&f.ready&&f.hp>0&&dist(f,e)<1.65&&clearLine(e,f));
      if(wall||(d<=1.45&&clearLine(e,tgt))){
        face(e,wall??tgt);
        if(e.cool===0){
          if(wall)wall.hp-=9;else this.hit(tgt,e.fast?7:10);
          e.cool=HZ;e.action='melee';
        }
      }else go(e,tgt,(e.fast?3.3:1.8)+dark*.65,.75);
    }
    for(const p of this.team)if(present(p)&&p.hp<=0){this.release(p);p.status='dead';this.say(`${p.name} 阵亡 · 已更新人员状态`);}
    this.forts=this.forts.filter(f=>f.hp>0);
    const living=this.enemies.filter(e=>e.hp>0);this.kills+=this.enemies.length-living.length;this.enemies=living;
  }
  private raid(){
    if(!this.ready||this.tick%DAY!==DAY*.5)return;
    const s=this.site;
    const n=Math.min(12,2+this.time.day)+(this.highRisk?3:0);
    for(let i=0;i<n;i++){
      const center=s.id==='base'?point(25,0):this.hero;
      this.spawn(center,s.id==='base'?1.8:13,i%4===3);this.enemies.at(-1)!.alert=HZ*30;
    }
    this.say(`夜袭 · ${s.name} 附近有 ${n} 个移动信号`);
  }
  step(input:Input={}){
    if(this.report)return;
    this.tick++;
    this.effects=this.effects.filter(e=>++e.age<(e.type==='shot'?4:10));
    this.control(input);this.raid();this.crew();this.hostile();this.depart();
    this.report=finish(this.tick,this.hero.hp,this.people,this.kills,this.archive,this.highRisk);
  }
}
