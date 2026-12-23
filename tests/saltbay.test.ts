import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sites,roads,woods,dist,point,landing,ground,open,pathTo,total,clearLine,refuges,contact,inCourt} from '../src/mission/level';
import {archiveBox,Operation,devices,type Device,flightTicks,touchdown} from '../src/mission/operation';
import {clock,DAY,finish,LIMIT,type Ledger} from '../src/mission/outcome';

test('8 个站点、24 人均唯一，所有撤离点、资源和入口从泵站可达，岛上仅一座桥',()=>{
  assert.equal(new Set(sites.map(s=>s.id)).size,8);
  assert.equal(total,24);
  assert.equal(new Set(sites.flatMap(s=>s.roster.map(r=>r[0]))).size,total);
  for(const x of [16,18,19])for(let z=-60;z<=60;z++) assert.equal(ground(x,z),Math.abs(z)<=2.5);
  for(const p of [...sites,...sites.map(landing),...woods]){
    assert.ok(open(p.x,p.z),JSON.stringify(p));
    const path=pathTo(sites[0],p);assert.ok(path.length,JSON.stringify(p));
    assert.ok(dist(path.at(-1)!,p)<.001);
    for(let i=1;i<path.length;i++)assert.ok(clearLine(path[i-1],path[i]));
  }
  assert.deepEqual(pathTo(sites[0],point(18,4)),[]);
});
test('七处围院各有独立室内岗位；外部不可穿墙，门口、H 和档案点均可达',()=>{
  assert.equal(refuges.length,7);
  for(const r of refuges){
    const s=sites.find(s=>s.id===r.site)!;
    assert.deepEqual(contact(s),r.exit);assert.equal(r.posts.length,s.roster.length);
    assert.equal(new Set(r.posts.map(p=>`${p.x}/${p.z}`)).size,r.posts.length);
    assert.ok(pathTo(sites[0],r.exit).length&&clearLine(r.exit,landing(s)),r.site);
    for(const post of r.posts){
      assert.ok(inCourt(r,post)&&dist(post,landing(s))<=10);
      assert.ok(!open(post.x,post.z)&&!clearLine(r.exit,post)&&!pathTo(s,post).length);
    }
  }
  assert.ok(dist(contact(sites[4]),archiveBox)>4.4&&pathTo(sites[0],archiveBox).length);
});
test('七站清路后能按门序登机，关舱后院门复位；留守者不跟随离开的主角',()=>{
  for(const s of sites.slice(1)){
    const g=new Operation();g.phase=4;g.enemies=[];Object.assign(g.hero,contact(s));g.step();
    assert.ok(g.interact());const door=g.doors.get(s.id)!;
    const crew=g.eligible(),names=crew.slice(0,4).map(p=>p.name);
    assert.ok(g.call(names));let previous=0;
    for(let t=1;t<flightTicks;t++){
      g.step(t<100?{dx:1}:{});
      const count=g.flight!.passengers.size;
      assert.ok(count-previous<=1,s.id);previous=count;
      if(t<=touchdown){assert.equal(door.open,0);assert.equal(count,0);}
      for(const p of crew)if(p.crossing&&p.z>=p.home!.gate.z-.1)assert.equal(door.open,1);
      for(const p of crew.slice(4))assert.ok(p.order==='hold'&&inCourt(p.home!,p));
    }
    assert.ok(dist(g.hero,landing(s))>9);assert.equal(previous,names.length,s.id);
    g.step();assert.equal(door.open,0);assert.ok(crew.slice(0,4).every(p=>p.status==='safe'));
  }
});

test('各站初始与夜袭感染者不落院内，四种工事都不能占住疏散带',()=>{
  for(const s of sites.slice(1)){
    const g=new Operation('ammo',1,1729,true);g.phase=4;Object.assign(g.hero,contact(s));
    g.tick=DAY/2-1;const count=g.enemies.length;g.step();assert.ok(g.enemies.length>count);
    for(const e of g.enemies)assert.ok(open(e.x,e.z),s.id);
  }
  const g=new Operation();g.phase=4;g.enemies=[];Object.assign(g.hero,contact(sites[1]));g.step();g.interact();
  for(const kind of Object.keys(devices) as Device[]){
    assert.ok(!g.build(kind,point(30,0),['任清']));assert.match(g.message,/撤离通道/);
    assert.equal(g.stock,5);assert.equal(g.forts.length,0);
  }
});

test('战术图与地表共用的公路全程避开海面和建筑',()=>{
  assert.equal(roads.length,17);
  for(const [a,b] of roads)assert.ok(clearLine(a,b),`${a.x},${a.z} -> ${b.x},${b.z}`);
});
test('满21天为第21夜结束；尚未发现、在营地及登机途中均不可提前算获救',()=>{
  assert.equal(clock(0).day,1);assert.equal(clock(DAY*.6).night,1);assert.equal(clock(DAY).night,0);
  assert.equal(clock(LIMIT-1).day,21);assert.equal(clock(LIMIT).remaining,0);
  const people:Ledger[]=[{name:'甲',status:'safe'},{name:'乙',status:'dead'},{name:'丙',status:'boarding'},{name:'丁',status:'lost'},{name:'戊',status:'field'}];
  assert.equal(finish(LIMIT-1,1,people,0,false),undefined);
  const r=finish(LIMIT,1,people,0,false)!;
  assert.equal(r.reason,'handover');assert.deepEqual(r.remaining,['丙','丁','戊']);assert.deepEqual(r.evacuated,['甲']);
  assert.equal(finish(1,1,people.slice(0,2),0,false)?.reason,'cleared');
  assert.equal(finish(1,1,[people[1]],0,true)?.score,0);
  assert.equal(finish(LIMIT,1,[people[0]],0,true)?.score,100);
  const failure=finish(LIMIT,0,[people[0]],0,false)!;assert.equal(failure.reason,'recall');assert.equal(failure.merit,0);
});
