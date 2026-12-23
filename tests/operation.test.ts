import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Operation,flightTicks,fireTicks,setup,archiveBox,weapons,approach,touchdown,doorsClose,aircraftProgress,flightPhase} from '../src/mission/operation';
import {dist,point,sites,pathTo,nearest,clearLine,contact,landing,hatchAt,type Point} from '../src/mission/level';
import {DAY,HZ,LIMIT} from '../src/mission/outcome';

function defend(g:Operation,move:Partial<{dx:number,dz:number}>={}){
  const e=g.enemies.length?nearest(g.enemies,g.hero):null;
  const shoot=!!e&&dist(e,g.hero)<12&&clearLine(e,g.hero);
  if(g.hero.hp<75)g.heal();
  g.step({...move,aim:e??undefined,shoot,melee:!!e&&dist(e,g.hero)<2});
}
function walk(g:Operation,to:Point){
  const route=pathTo(g.hero,to);assert.ok(route.length);
  for(const p of route){
    for(let i=0;i<HZ*25&&!g.report&&dist(g.hero,p)>.16;i++)defend(g,{dx:p.x-g.hero.x,dz:p.z-g.hero.z});
    assert.ok(dist(g.hero,p)<.2,`${g.hero.x},${g.hero.z} -> ${p.x},${p.z}`);
  }
}
function start(g=new Operation()){for(const goal of setup){walk(g,goal);assert.ok(g.interact());}return g;}
test('军衔解锁高危演习，空勤参战不占营救名额；夜袭增加三人且结算仅奖励生还者',()=>{
  const recruit=new Operation('ammo',0,1729,true);assert.equal(recruit.highRisk,false);assert.equal(recruit.support.length,0);
  const normal=start(new Operation('medical',1)),g=start(new Operation('medical',1,1729,true));
  assert.equal(normal.support.length,0);assert.equal(g.support.length,2);assert.equal(g.people.length,24);
  assert.equal(g.enemies.length,normal.enemies.length+14);assert.equal(g.ammo,84);assert.equal(g.meds,4);
  assert.ok(g.order([g.support[0].name],'hold'));assert.equal(g.support[0].order,'hold');
  assert.equal(g.call([g.support[0].name]),false);assert.equal(g.eligible().length,0);
  const before=g.enemies.length;g.tick=DAY/2-1;g.step();assert.equal(g.enemies.length,before+6);
  g.people.forEach(p=>p.status='safe');g.step();assert.equal(g.report?.evacuated.length,24);
  assert.equal(g.report?.reason,'cleared');assert.equal(g.report?.merit,142);assert.equal(g.report?.highRisk,true);
  const failure=new Operation('ammo',5,1729,true);failure.people[0].status='safe';failure.hero.hp=0;failure.step();
  assert.equal(failure.report?.reason,'recall');assert.equal(failure.report?.merit,0);
});
test('从装备箱至林场，近身接应、自动伐木、背负交付、施工预留、分批空运',()=>{
  const g=start();assert.ok(g.ready);assert.equal(g.call(['林小满']),false);
  walk(g,contact(sites[1]));assert.ok(g.interact());assert.equal(g.interact(),false);
  const p=g.people[0];assert.equal(p.status,'field');assert.equal(g.order([p.name],'harvest',g.trees[5]),true);
  for(let i=0;i<HZ*12&&!p.log;i++)defend(g);
  assert.ok(p.log>0);assert.equal(g.stock,5);
  for(let i=0;i<HZ*12&&g.stock===5;i++)defend(g);
  assert.equal(g.stock,9);
  assert.ok(g.build('mine',point(35,0),[p.name]));assert.equal(g.stock,7);
  assert.ok(!g.build('mine',point(35,0),[p.name]));assert.equal(g.stock,7);
  g.order([p.name],'hold');assert.equal(g.stock,9);
  assert.ok(g.build('coil',point(35,0),[p.name]));
  for(let i=0;i<HZ*6;i++)defend(g);assert.ok(g.forts.some(f=>f.type==='coil'&&f.ready));
  assert.equal(g.call([p.name,p.name]),false);assert.ok(g.call([p.name]));assert.ok(!g.call([p.name]));
  for(let i=0;i<flightTicks-1;i++)defend(g);
  assert.equal(p.status,'boarding');defend(g);assert.equal(p.status,'safe');assert.equal(g.people[1].status,'field');
});
test('停机位只在有可登机居民且运输机空闲时提示呼叫，到位和安全离场分开判定',()=>{
  const g=start();walk(g,sites[0]);assert.ok(g.canFly);assert.equal(g.prompt,'');
  walk(g,contact(sites[1]));assert.match(g.prompt,/接应人员/);assert.ok(g.interact());
  assert.equal(g.prompt,'呼叫运输机');const group=g.eligible();assert.equal(group.length,3);
  assert.ok(g.call(group.map(p=>p.name)));assert.equal(g.prompt,'');
  const positions=group.map(p=>point(p.x,p.z));
  assert.equal(touchdown,DAY/12);assert.equal(aircraftProgress(approach-1),null);
  assert.equal(aircraftProgress(approach),0);assert.equal(aircraftProgress(touchdown),.35);
  assert.equal(aircraftProgress(doorsClose),.7);assert.equal(flightPhase(touchdown-1),'approach');
  for(let i=0;i<touchdown-1;i++)defend(g);
  assert.deepEqual(group.map(p=>point(p.x,p.z)),positions);assert.equal(g.flight?.passengers.size,0);
  defend(g);assert.equal(flightPhase(g.flight!.elapsed),'loading');
  for(let i=touchdown;i<doorsClose;i++)defend(g);
  assert.equal(g.flight?.passengers.size,3);assert.ok(group.every(p=>g.aboard(p)&&p.status==='boarding'));
  for(let i=doorsClose;i<flightTicks;i++)defend(g);
  assert.ok(group.every(p=>p.status==='safe'&&!g.atHatch(p)));
  assert.equal(g.canFly,true);assert.equal(g.canDispatch,false);assert.equal(g.prompt,'');
});
test('同时等在侧门的人也要逐个登机；落地前、关舱后都不能补登',()=>{
  const g=start();walk(g,contact(sites[1]));g.interact();g.enemies=[];
  const crew=g.eligible();assert.ok(g.call(crew.map(p=>p.name)));
  const f=g.flight!,step=hatchAt(f.site);
  for(const [i,p] of crew.entries())Object.assign(p,point(step.x+(i-1)*.32,step.z));
  for(let i=1;i<touchdown;i++)g.step();
  assert.equal(f.passengers.size,0);assert.ok(crew.every(p=>!g.atHatch(p)));
  g.step();assert.equal(f.passengers.size,1);
  while(f.elapsed<doorsClose){const n=f.passengers.size;g.step();assert.ok(f.passengers.size<=n+1);}
  assert.equal(f.passengers.size,3);assert.ok(crew.every(p=>g.aboard(p)&&!g.atHatch(p)));
});

test('错过窗口者不能被吸入机舱；离场报告保留名字，原地可重新呼机',()=>{
  const g=start();walk(g,contact(sites[1]));g.interact();g.enemies=[];
  const [a,b]=g.eligible();assert.ok(g.call([a.name,b.name]));
  const f=g.flight!;f.elapsed=doorsClose-2;
  const step=hatchAt(f.site);
  Object.assign(a,step);Object.assign(b,landing(f.site));g.step();
  assert.ok(g.aboard(a));assert.ok(!g.aboard(b),'站在 H 中心不等于到了侧门');g.step();assert.equal(b.status,'field');
  Object.assign(b,step);while(g.flight)g.step();
  assert.ok(g.message.includes(b.name));assert.equal(a.status,'safe');assert.equal(b.status,'field');
  assert.ok(g.call([b.name]));assert.ok(!g.call([b.name]));
});
test('火坑由工人落成，触发后烧伤后续进入者，六秒熄灭；取消仅退还一次',()=>{
  const g=start();walk(g,contact(sites[1]));assert.ok(g.interact());
  const worker=g.people[0],names=[worker.name],p=point(36,0);
  // The approach to the new gate may already have alerted an enemy. Use fresh
  // unalerted actors here so this test isolates damage over time, not pursuit.
  const [first,late,far]=new Operation().enemies,priorKills=g.kills;g.enemies=[];
  assert.ok(g.build('pit',p,names));assert.equal(g.stock,2);
  assert.ok(g.order(names,'hold'));assert.ok(g.order(names,'hold'));assert.equal(g.stock,5);
  assert.ok(g.build('pit',p,names));const trap=g.forts.at(-1)!;
  assert.equal(trap.ready,false);assert.equal(trap.cool,0);
  for(let i=0;i<6*HZ&&!trap.ready;i++)g.step();
  assert.equal(trap.ready,true);assert.equal(trap.cool,0);assert.equal(g.stock,2);
  // Isolate the damage field from allied melee: no moving targets within striking distance.
  g.order(g.people.slice(0,3).map(a=>a.name),'hold');
  for(const person of g.people.slice(0,3))Object.assign(person,point(27,0));
  Object.assign(g.hero,point(27,0));
  Object.assign(first,p);Object.assign(late,point(40,0));Object.assign(far,point(41,0));
  g.enemies=[first,late,far];g.step();assert.equal(first.hp,first.max-15);
  assert.equal(trap.cool,fireTicks-1);assert.equal(late.hp,late.max);
  Object.assign(late,point(38,0));for(let i=0;i<HZ/2;i++)g.step();
  assert.equal(late.hp,late.max-15);assert.equal(first.hp,first.max-30);
  for(let i=HZ/2+1;i<fireTicks-1;i++)g.step();
  assert.ok(g.forts.includes(trap));g.step();assert.ok(!g.forts.includes(trap));
  assert.equal(far.hp,far.max);assert.equal(g.kills,priorKills+2);
});
test('同种子同输入重放、暂停不推进、夜袭生成与主角死亡后规则冻结',()=>{
  const a=start(),b=start();const n=a.enemies.length;
  for(let i=0;i<DAY/2;i++){a.step();b.step();}
  assert.ok(a.enemies.length>n);assert.deepEqual(a,b);
  for(let i=0;i<DAY*2&&!a.report;i++)a.step();
  assert.equal(a.report?.reason,'recall');const t=a.tick;a.step({dx:1});assert.equal(a.tick,t);assert.equal(a.report?.merit,0);
});
test('从清晨开始运行 21 个完整昼夜，未发现居民也要移交而非清理',()=>{
  const g=new Operation();for(let i=0;i<LIMIT-1;i++)g.step();
  assert.equal(g.report,undefined);g.step();
  const result=()=>g.report;assert.equal(result()?.reason,'handover');assert.equal(result()?.remaining.length,24);
});
test('未接应者也计入21天最终移交；登机尚未离场不计入',()=>{
  const g=start();walk(g,contact(sites[1]));g.interact();assert.ok(g.call(['林小满']));
  g.tick=LIMIT-1;g.step();assert.equal(g.report?.reason,'handover');assert.equal(g.report?.remaining.length,24);
});
test('同一班次截止时已飞离才计数，最后一刻阵亡仍是单人回传',()=>{
  for(const [delta,reason,total] of [[0,'handover',1],[1,'handover',0],[0,'recall',1]] as const){
    const g=start();walk(g,contact(sites[1]));g.interact();g.enemies=[];
    g.tick=LIMIT-flightTicks+delta;assert.ok(g.call(['林小满']));
    while(g.tick<LIMIT-1)g.step();assert.ok(g.aboard(g.people[0]));
    if(reason==='recall')g.hero.hp=0;
    g.step();assert.equal(g.report?.reason,reason);assert.equal(g.report?.evacuated.length,total);
    if(reason==='recall')assert.equal(g.report?.merit,0);
  }
});
test('精确点射可穿过两个目标，单发只扣一弹并遵守间隔；未领装备不能切换',()=>{
  const g=new Operation();assert.equal(g.switchMode(),false);assert.ok(g.interact());
  assert.ok(g.switchMode());assert.equal(g.fireMode,'focus');
  g.enemies=g.enemies.slice(0,3);g.enemies.forEach((e,i)=>Object.assign(e,point(4+i*2,0)));
  const aim=point(12,0);g.step({shoot:true,aim});assert.equal(g.kills,2);assert.equal(g.mag,23);
  for(let i=1;i<weapons.focus.interval;i++)g.step({shoot:true,aim});
  assert.equal(g.mag,23);g.step({shoot:true,aim});assert.equal(g.mag,22);assert.equal(g.kills,3);
  g.reloadGun();for(let i=0;i<HZ;i++)g.step();assert.equal(g.mag,24);assert.equal(g.ammo,106);
});
test('只用行动输入走遍八个区域，收回档案并把全部人员送离，不必守满21天',()=>{
  const g=start();
  for(const i of [1,2,3,4,5,6,7]){
    const site=sites[i];walk(g,contact(site));assert.ok(g.interact(),site.name);
    if(site.id==='shop'){
      assert.equal(g.archive,false);assert.equal(g.interact(),false);
      walk(g,archiveBox);assert.equal(g.canSearch,true);assert.ok(g.interact());
      assert.equal(g.archive,true);assert.equal(g.interact(),false);assert.equal(g.stock,11);
      walk(g,site);
    }
    while(g.eligible().length&&!g.report){
      assert.ok(g.call(g.eligible().slice(0,4).map(p=>p.name)));
      for(let i=0;i<flightTicks&&!g.report;i++)defend(g);
    }
  }
  assert.equal(g.report?.reason,'cleared');assert.equal(g.report?.evacuated.length,24);assert.equal(g.report?.score,100);assert.ok(g.tick<LIMIT);
});
test('五人四座：无效舱单不扰施工，确认只退离场工人的未完蓝图，留守者可完工',()=>{
  const g=start();g.enemies=[];
  // 带两名汽修厂队员回林场，确保超额名单中的五人都在呼机范围内。
  walk(g,contact(sites[4]));assert.ok(g.interact());
  assert.ok(g.order(g.eligible().slice(0,2).map(p=>p.name),'follow'));
  walk(g,contact(sites[1]));assert.ok(g.interact());
  const [stay,leave]=g.eligible().filter(p=>p.site==='yard'&&p.role==='worker');
  assert.ok(g.build('coil',point(35,0),[leave.name]));const coil=g.forts.at(-1)!;
  for(let i=0;i<6*HZ&&!coil.ready;i++)g.step();
  assert.ok(coil.ready);assert.equal(g.stock,7);
  assert.ok(g.build('mine',point(37,0),[stay.name]));const retained=structuredClone(g.forts);
  assert.ok(g.build('pit',point(33,0),[leave.name]));assert.equal(g.stock,2);
  for(let i=0;i<3*HZ&&!leave.work;i++)g.step();
  assert.ok(leave.work>0);assert.equal(stay.order,'build');
  const crew=g.eligible().map(p=>p.name);assert.equal(crew.length,5);
  const state=()=>({flight:g.flight,stock:g.stock,forts:g.forts,people:g.people}),before=structuredClone(state());
  for(const names of [[],[leave.name,leave.name],[stay.name,'未登记人员'],crew]){
    assert.equal(g.call(names),false);assert.deepEqual(state(),before);
  }
  const building=structuredClone(stay);
  assert.ok(g.call([leave.name]));assert.equal(leave.status,'boarding');assert.equal(leave.work,0);
  assert.equal(g.stock,5);assert.deepEqual(g.forts,retained);assert.deepEqual(stay,building);
  assert.equal(g.call([leave.name]),false);assert.equal(g.call([stay.name]),false);assert.equal(g.stock,5);
  for(let i=0;i<flightTicks;i++)g.step();
  assert.equal(leave.status,'safe');assert.equal(stay.status,'field');assert.equal(g.stock,5);
  assert.deepEqual(g.forts,retained.map(f=>({...f,ready:true})));
});
