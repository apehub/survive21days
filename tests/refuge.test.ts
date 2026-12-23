import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearLine,contact,dist,hatchAt,landing,open,pathTo,point,sites,type Point} from '../src/mission/level';
import {devices,doorsClose,flightTicks,Operation,setup,touchdown,type Person} from '../src/mission/operation';
import {HZ,LIMIT} from '../src/mission/outcome';
import {indoors} from '../src/mission/refuge';

function advance(g:Operation,n:number){for(let i=0;i<n;i++)g.step();}
function until(g:Operation,done:()=>boolean,why:string){
  for(let i=0;i<10*HZ&&!done()&&!g.report;i++)g.step();
  assert.ok(done(),why);
}
function walk(g:Operation,to:Point){
  const route=pathTo(g.hero,to);assert.ok(route.length);
  for(const p of route){
    for(let i=0;i<10*HZ&&dist(p,g.hero)>.16;i++)g.step({dx:p.x-g.hero.x,dz:p.z-g.hero.z});
    assert.ok(dist(p,g.hero)<=.16);
  }
}
// Isolate one threat at a time; residents, gates and aircraft always move on their own ticks.
function rescue(site=sites[1]){
  const g=new Operation();g.enemies=[];
  for(const p of [...setup,contact(site)]){walk(g,p);assert.ok(g.interact());}
  assert.ok(g.switchMode());return g;
}
function threaten(g:Operation,at:Point){
  assert.ok(open(at.x,at.z));
  const enemy=Object.assign(new Operation().enemies[0],at);
  g.enemies.push(enemy);return enemy;
}
function clear(g:Operation){
  assert.equal(g.enemies.length,1);
  g.step({aim:g.enemies[0],shoot:true});assert.equal(g.kills,1);
}
function interrupt(g:Operation,p:Person){
  const distance=dist(p,g.hero);
  const e=threaten(g,point(p.x+3*(g.hero.x-p.x)/distance,p.z+3*(g.hero.z-p.z)/distance));
  const gap=dist(e,p);advance(g,8);
  assert.equal(p.intent,'遇险暂避');assert.ok(dist(e,p)>gap);
}

test('静默过桥：东路目击不等于封锁，首班飞离后才自动推荐下一站',()=>{
  const g=new Operation();
  for(const p of [...setup,contact(sites[1])]){walk(g,p);assert.ok(g.interact());}
  assert.equal(g.target,'yard');assert.deepEqual(g.destination,landing(sites[1]));
  assert.equal(g.passage(sites[1]).label,'东路有感染者');assert.match(g.message,/东路/);
  assert.ok(g.call(g.eligible().map(p=>p.name)));assert.equal(g.obstruction,undefined);
  advance(g,flightTicks-1);assert.equal(g.target,'yard');assert.equal(g.flight!.passengers.size,3);
  g.step();assert.equal(g.kills,0);assert.equal(g.hero.hp,g.hero.max);assert.equal(g.stock,5);
  assert.equal(g.target,'village');assert.deepEqual(g.destination,contact(sites[2]));
});

test('手选别站不被路过联络覆盖，空运期间改目标只影响离场后；有意留守不是误机',()=>{
  const g=new Operation();g.enemies=[];
  for(const p of setup){walk(g,p);assert.ok(g.interact());}
  assert.ok(g.navigate('post'));assert.ok(!g.navigate('missing'));
  walk(g,contact(sites[1]));assert.ok(g.interact());assert.deepEqual(g.destination,contact(sites[5]));
  assert.ok(g.call(['林小满','邵叔']));assert.equal(g.nextWaypoint,'post');
  assert.ok(g.navigate('clinic'));assert.deepEqual(g.destination,landing(sites[1]));
  advance(g,flightTicks);assert.deepEqual(g.destination,contact(sites[3]));
  assert.doesNotMatch(g.message,/误机|阵亡/);assert.equal(g.eligible()[0].name,'任清');
  assert.equal(g.eligible()[0].missedAt,undefined);
  walk(g,contact(sites[3]));assert.ok(g.interact());assert.equal(g.nextWaypoint,undefined);
  assert.deepEqual(g.destination,landing(sites[3]));
});

test('异地航班执行中联络林场，保留新接应点；可手选在本班飞离后返回原 H',()=>{
  const g=rescue(sites[2]);assert.equal(g.target,'village');
  assert.ok(g.call(g.eligible().map(p=>p.name)));walk(g,contact(sites[1]));
  const blocker=threaten(g,contact(sites[2]));assert.equal(g.obstruction,blocker);
  assert.ok(g.interact());assert.doesNotMatch(g.message,/有感染者/,'异地航班受阻不能误报到林场');
  g.enemies=[];assert.deepEqual(g.destination,landing(sites[2]));advance(g,flightTicks-g.flight!.elapsed);
  assert.deepEqual(g.destination,landing(sites[1]));
  assert.ok(g.call(['林小满']));assert.ok(g.navigate('yard'));advance(g,flightTicks);
  assert.deepEqual(g.destination,landing(sites[1]));
});

test('同一航班区分舱门受阻、阵亡、误机和未报名；手选的下一站不被空返覆盖',()=>{
  const g=rescue(),[a,b,c]=g.eligible();assert.ok(g.call([a.name,b.name]));
  assert.ok(g.navigate('post'));advance(g,touchdown);
  const enemy=threaten(g,hatchAt(sites[1]));assert.equal(g.passage(sites[1]).label,'舱门受阻');
  // Pin this threat just for the casualty fixture. The gate has to remain blocked.
  a.hp=0;g.step();assert.equal(a.status,'dead');
  Object.assign(enemy,contact(sites[1]));assert.equal(g.passage(sites[1]).label,'院门受阻');
  advance(g,doorsClose-touchdown-1);assert.match(g.flightExceptions,/阵亡：林小满/);assert.match(g.flightExceptions,/误机：邵叔/);
  advance(g,flightTicks-doorsClose);assert.match(g.message,/阵亡：林小满/);assert.match(g.message,/误机：邵叔/);
  assert.ok(!g.message.includes(c.name));assert.equal(b.missedAt,'yard');assert.equal(c.missedAt,undefined);
  assert.deepEqual(g.destination,contact(sites[5]));
});

test('满载工人遇险先带货拉开距离，清路后自动交付，树、背包和库存守恒',()=>{
  const g=rescue(),[worker]=g.eligible(),tree=g.trees.find(t=>t.x===35&&t.z===9)!;
  const stock=g.stock,wood=tree.wood;
  assert.ok(g.order([worker.name],'harvest',tree));
  until(g,()=>worker.log===4,'未实际采满');
  interrupt(g,worker);
  assert.equal(worker.log,4);assert.equal(tree.wood,wood-4);assert.equal(g.stock,stock);
  clear(g);until(g,()=>worker.log===0,'清路后未交付');
  assert.ok(dist(worker,sites[1])<=1.5);assert.equal(g.stock,stock+4);assert.equal(tree.wood,wood-4);
});

test('施工中断不退款、不重复预扣，清路后原蓝图只完工一次',()=>{
  const g=rescue(),[worker]=g.eligible(),balance=g.stock-devices.pit.cost;
  assert.ok(g.build('pit',point(36,0),[worker.name]));
  const plan=g.forts.find(f=>f.builder===worker.name)!;
  until(g,()=>worker.work>=HZ/2,'未抵达施工点');
  const progress=worker.work;interrupt(g,worker);
  assert.equal(worker.work,progress);assert.equal(plan.ready,false);assert.equal(g.stock,balance);
  clear(g);until(g,()=>plan.ready,'未恢复施工');advance(g,HZ);
  assert.deepEqual(g.forts.filter(f=>f.builder===worker.name),[plan]);assert.equal(g.stock,balance);
});

test('诊所医生在院内、出院后隔围墙都不能治疗；同侧可见才恢复生命',()=>{
  const g=rescue(sites[3]),[medic]=g.eligible(),gate=medic.home!.gate;
  threaten(g,point(g.hero.x,g.hero.z+1));advance(g,HZ+1);
  const hurt=g.hero.hp;assert.ok(hurt<g.hero.max);clear(g);
  assert.ok(indoors(medic)&&dist(medic,g.hero)<6);advance(g,HZ);assert.equal(g.hero.hp,hurt);
  assert.ok(g.order([medic.name],'move',point(gate.x+2.8,gate.z-1)));
  until(g,()=>medic.order==='hold','医生未绕至围墙外');
  assert.ok(!indoors(medic)&&dist(medic,g.hero)<6&&!clearLine(medic,g.hero));
  // On the walk out, the doctor may have had an unobstructed view of the patient.
  const behindWall=g.hero.hp;assert.ok(behindWall<g.hero.max);
  advance(g,HZ);assert.equal(g.hero.hp,behindWall);
  walk(g,point(medic.x,g.hero.z));assert.ok(clearLine(medic,g.hero));
  until(g,()=>g.hero.hp>behindWall,'同侧未得到治疗');assert.equal(g.hero.hp,behindWall+6);
});

test('开门后敌人逼近，尚在院内者不得继续穿出；及时清路可赶上本班',()=>{
  const g=rescue(),[first,next]=g.eligible();assert.ok(g.call([first.name,next.name]));
  advance(g,touchdown-HZ);const e=threaten(g,point(24,contact(sites[1]).z));
  until(g,()=>first.crossing==='out','未开始出门');assert.ok(!g.obstruction);
  until(g,()=>g.obstruction===e,'追兵未到门前');assert.ok(indoors(first));
  for(let i=0;i<HZ;i++){
    g.step();assert.ok(indoors(first)&&indoors(next),'出口受阻仍走出院门');
  }
  assert.equal(g.flight!.passengers.size,0);clear(g);
  until(g,()=>g.aboard(first)&&g.aboard(next),'清路后未放行');
  assert.ok(g.flight!.elapsed<doorsClose);
});

test('全程堵门会空返，留场者仍可重新派遣并乘下一班离开',()=>{
  const g=rescue(),group=g.eligible(),names=group.map(p=>p.name);
  assert.ok(g.call(names));advance(g,touchdown);
  const e=threaten(g,point(g.hero.x+1,g.hero.z));g.step();
  assert.equal(g.obstruction,e);assert.ok(group.every(p=>p.intent==='出口受阻'));
  advance(g,flightTicks-touchdown-1);
  assert.equal(g.flight,undefined);assert.match(g.message,/撤出 0 \/ 3/);
  assert.equal(g.target,'yard');assert.deepEqual(g.destination,landing(sites[1]));
  assert.match(g.message,/误机.*盐湾林场院内/);
  assert.ok(group.every(p=>p.status==='field'&&indoors(p)&&g.message.includes(p.name)&&p.missedAt==='yard'));
  assert.equal(g.report,undefined);clear(g);assert.ok(g.call(names));advance(g,flightTicks);
  assert.ok(group.every(p=>p.status==='safe'&&!p.missedAt));assert.equal(g.target,'village');
});

test('末班迟清路：关舱时已出门的误机者逐步回院，截止步只结算真正离场者',()=>{
  const g=rescue(),group=g.eligible(),windowLeft=Math.round(2.3*HZ);g.tick=LIMIT-flightTicks;
  assert.ok(g.call(group.map(p=>p.name)));advance(g,touchdown);
  threaten(g,point(g.hero.x+1,g.hero.z));advance(g,doorsClose-touchdown-windowLeft);
  assert.ok(g.obstruction);clear(g);advance(g,windowLeft-1);
  assert.equal(g.flight!.elapsed,doorsClose);
  const aboard=group.filter(p=>g.aboard(p)),late=group.filter(p=>!g.aboard(p));
  assert.equal(aboard.length,1);assert.ok(late.some(p=>!indoors(p)&&!p.crossing));
  for(let i=doorsClose;i<flightTicks;i++){
    const before=late.map(p=>point(p.x,p.z));g.step();
    late.forEach((p,j)=>assert.ok(dist(p,before[j])<.3,'误机者瞬移回院'));
  }
  assert.ok(late.every(p=>p.status==='field'&&indoors(p)&&!p.crossing&&p.order==='hold'));
  assert.equal(g.tick,LIMIT);assert.equal(g.report?.reason,'handover');
  assert.deepEqual(g.report?.evacuated,aboard.map(p=>p.name));
  assert.ok(late.every(p=>g.report?.remaining.includes(p.name)));
});
