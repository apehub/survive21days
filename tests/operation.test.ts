import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Operation,flightTicks,setup} from '../src/mission/operation';
import {dist,point,sites,pathTo,nearest,clearLine,type Point} from '../src/mission/level';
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
function start(){const g=new Operation();for(const goal of setup){walk(g,goal);assert.ok(g.interact());}return g;}
test('从装备箱至林场，近身接应、自动伐木、背负交付、施工预留、分批空运',()=>{
  const g=start();assert.ok(g.ready);assert.equal(g.call(['林小满']),false);
  walk(g,sites[1]);assert.ok(g.interact());assert.equal(g.interact(),false);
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
  const g=start();walk(g,sites[1]);g.interact();assert.ok(g.call(['林小满']));
  g.tick=LIMIT-1;g.step();assert.equal(g.report?.reason,'handover');assert.equal(g.report?.remaining.length,24);
});
test('只用行动输入走遍八个区域，收回档案并把全部人员送离，不必守满21天',()=>{
  const g=start();
  for(const i of [1,2,3,4,5,6,7]){
    const site=sites[i];walk(g,site);assert.ok(g.interact());
    while(g.eligible().length&&!g.report){
      assert.ok(g.call(g.eligible().slice(0,4).map(p=>p.name)));
      for(let i=0;i<flightTicks&&!g.report;i++)defend(g);
    }
  }
  assert.equal(g.report?.reason,'cleared');assert.equal(g.report?.evacuated.length,24);assert.equal(g.report?.score,100);assert.ok(g.tick<LIMIT);
});
