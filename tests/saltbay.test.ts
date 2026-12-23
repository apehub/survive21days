import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sites,roads,woods,dist,point,landing,ground,open,pathTo,total,clearLine} from '../src/mission/level';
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
