import assert from 'node:assert/strict';
import {test} from 'node:test';
import {careTicks} from '../src/chapter/aid';
import {ClinicRun} from '../src/chapter/field';
import {dayLimit} from '../src/chapter/mission';
import {walker} from '../src/chapter/pursuit';

const E={interact:true};
function wait(g:ClinicRun,n:number){for(let i=0;i<n;i++)g.step();}
function bedside(air=true){
  const g=new ClinicRun('foot',air?'air':true);
  if(air)g.step({skipDrop:true});
  g.enemies=[];g.at={x:0,z:10};g.hp=100;
  g.convoy.people[1].at={x:1,z:10};
  return g;
}
function hatch(){
  const g=bedside();g.at={x:4.98,z:20};
  const shen=g.convoy.people[1];shen.at={x:4.1,z:20};shen.joined=shen.seen=true;
  return g;
}
function attack(g:ClinicRun,x:number,z:number){
  const foe=walker({x,z});foe.alert.arousal=90;g.enemies=[foe];
  return foe;
}

test('目击未接应不处置；近身接应当步起计，44 步不扣包，45 步按缺口结算，满血不再耗包',()=>{
  const g=bedside(),c=g.convoy,{aid}=c,empty=c.careLog;
  assert.equal(careTicks,45);assert.ok(Object.isFrozen(empty));
  wait(g,50);assert.ok(c.people[1].seen && !c.people[1].joined);
  assert.equal(aid.ticks,0);assert.equal(c.careLog,empty);assert.deepEqual(empty,[]);
  g.step(E);assert.equal(aid.ticks,1);wait(g,43);
  assert.deepEqual([aid.target,aid.ticks,aid.packs,g.hp],['hero',44,2,100]);
  assert.equal(c.careLog,empty);g.step();
  assert.deepEqual(c.careLog,[{tick:95,candidate:'hero',amount:20}]);
  assert.deepEqual([aid.target,aid.ticks,aid.packs,aid.treated,g.hp],[undefined,0,1,20,120]);
  const first=c.careLog;assert.ok(Object.isFrozen(first) && Object.isFrozen(first[0]));
  wait(g,90);assert.equal(c.careLog,first);assert.equal(aid.packs,1);assert.deepEqual(empty,[]);
  assert.doesNotMatch(c.debrief().join(),/处理伤情/);assert.ok(c.lampRecord.witness);
  assert.deepEqual(bedside().convoy.careLog,[]);
});

test('俞平接应后优先，从 1 重计；分人按完成顺序记录两包，旧快照不回写',()=>{
  const g=bedside(),c=g.convoy,{aid}=c,[yu]=c.people;
  g.hp=88;yu.hp=75;yu.at={x:1,z:10.8};
  g.step(E);wait(g,43);assert.ok(!yu.joined && aid.target==='hero' && aid.ticks===44);
  g.step(E);assert.ok(yu.joined);assert.deepEqual([aid.target,aid.ticks,aid.packs],['yu',1,2]);
  wait(g,43);assert.deepEqual(c.careLog,[]);assert.equal(g.hp,88);
  g.step();const first=c.careLog;
  assert.deepEqual(first,[{tick:89,candidate:'yu',amount:5}]);assert.equal(yu.hp,80);
  wait(g,44);assert.equal(c.careLog,first);g.step();
  const both=c.careLog;assert.deepEqual(both,[...first,{tick:134,candidate:'hero',amount:24}]);
  assert.equal(first.length,1);assert.equal(first[0],both[0]);
  assert.ok(Object.isFrozen(both) && both.every(Object.isFrozen));
  wait(g,90);assert.equal(c.careLog,both);assert.deepEqual([g.hp,aid.treated,aid.packs],[112,29,0]);
});

test('第 45 步移动或受击中断，重新站定后才结算；两次处理同一人不覆盖受伤史',()=>{
  for(const hit of [false,true]){
    const g=hatch(),c=g.convoy,{aid}=c;wait(g,44);
    if(hit)attack(g,4.98,19.2);
    g.step(hit?{}:{dz:-1});g.enemies=[];
    assert.deepEqual([aid.ticks,aid.target,aid.packs],[0,undefined,2]);assert.deepEqual(c.careLog,[]);
    const injuries=c.incidents;
    wait(g,44);assert.deepEqual(c.careLog,[]);g.step();
    assert.deepEqual(c.careLog,[{tick:90,candidate:'hero',amount:hit?24:20}]);
    if(hit){
      wait(g,45);assert.deepEqual(c.careLog[1],{tick:135,candidate:'hero',amount:16});
      assert.deepEqual([c.careLog.length,g.hp,g.report.damage,aid.treated,aid.packs],[2,120,20,40,0]);
      assert.equal(c.incidents,injuries);assert.equal(injuries[0].damage,20);
    }
  }
});

test('空运照护进度不覆盖队首受阻、队尾等候；仍能按原规则站定完成',()=>{
  for(const tail of [false,true]){
    const g=hatch(),c=g.convoy,[yu,shen]=c.people;
    if(tail){yu.seen=yu.joined=true;yu.at={x:4.98,z:20.8};shen.at={x:4.02,z:20};}
    g.step({orders:[{kind:'move',ids:tail?['yu','shen']:['shen'],to:g.objective}]});
    wait(g,43);assert.ok(c.waiting(shen));assert.equal(c.aid.ticks,44);
    assert.equal(shen.status,tail?'等候登机':'受阻 · 请让出踏板');
    g.step();assert.deepEqual(c.careLog,[{tick:45,candidate:'hero',amount:20}]);
    assert.ok(c.waiting(shen));assert.equal(g.air!.passengerCount,0);
  }
});

test('最后一步沈岚登机、倒下或暂避均不处置，真实状态优先',()=>{
  for(const cause of ['board','down','evade']){
    const g=hatch(),c=g.convoy,shen=c.people[1];
    if(cause==='board'){g.at={x:4.15,z:20};shen.at={x:4.98,z:20};}
    wait(g,44);assert.equal(c.aid.ticks,44);
    if(cause==='board'){
      g.step({orders:[{kind:'move',ids:['shen'],to:g.objective}]});
      assert.deepEqual(g.air!.boarded,[{id:'shen',tick:45}]);assert.equal(shen.status,'已登机');wait(g,50);
    } else {
      const foe=attack(g,3.3,20);
      if(cause==='evade')foe.alert.level=3;else shen.hp=1;
      g.step();assert.match(shen.status,cause==='evade'?/暂避/:/倒下/);
    }
    assert.deepEqual([g.hp,c.aid.packs,c.aid.ticks,c.careLog],[100,2,0,[]]);
  }
});

function reviewAt44(){
  const g=hatch(),c=g.convoy;g.hp=90;wait(g,45);
  const first=c.careLog;assert.deepEqual(first,[{tick:45,candidate:'hero',amount:24}]);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first[0]));
  wait(g,43);g.step(E);assert.ok(g.air!.review);wait(g,50);
  assert.deepEqual([g.tick,c.aid.target,c.aid.ticks,g.hp],[89,'hero',44,114]);
  assert.equal(c.careLog,first);
  function stopped(){
    assert.deepEqual([c.aid.target,c.aid.ticks,c.aid.packs,c.aid.treated],[undefined,0,1,24]);
    assert.equal(c.careLog,first);
  }
  return {g,c,first,stopped};
}

test('核对只停表，取消或无效确认不清零；仍在近处则下一步完成第二包',()=>{
  for(const invalid of [false,true]){
    const {g,c,first}=reviewAt44();
    if(invalid){g.at={x:4.98,z:20.6};assert.ok(!g.atHatch);}
    g.step({departure:invalid?'confirm':'cancel'});
    assert.deepEqual([g.tick,g.air!.lift,c.aid.target,c.aid.ticks],[89,0,'hero',44]);
    g.step();assert.deepEqual(c.careLog,[...first,{tick:90,candidate:'hero',amount:6}]);
    assert.deepEqual([g.hp,c.aid.packs,c.aid.treated],[120,0,30]);
  }
});

test('关舱第一步立即中止照护，飞完后也不补扣第二包',()=>{
  const {g,stopped}=reviewAt44();g.step({departure:'confirm'});
  assert.equal(g.air!.lift,1);assert.equal(g.hp,114);stopped();
  wait(g,89);assert.equal(g.end,'departed');assert.equal(g.hp,114);stopped();
});

test('日落或回传当步中止照护，确认同拍也不关舱，致命伤仍优先于日落',()=>{
  for(const confirm of [false,true])for(const cause of ['sunset','recall','both']){
    const {g,stopped}=reviewAt44();
    if(!confirm)g.step({departure:'cancel'});
    if(cause!=='recall')g.tick=dayLimit-1;
    if(cause!=='sunset'){g.hp=1;attack(g,4.98,19.2);}
    g.step(confirm?{departure:'confirm'}:{});
    assert.equal(g.end,cause==='sunset'?'sunset':'recall');assert.equal(g.air!.lift,0);
    assert.equal(g.hp,cause==='sunset'?114:0);stopped();
  }
});

test('照护俞平的第二包在关舱即中止，飞行中日落仍保留张伯实名票与首包记录',()=>{
  const g=hatch(),c=g.convoy,[yu]=c.people;g.hp=120;
  g.carrying=g.seen=true;g.step(E);assert.deepEqual(g.air!.boarded,[{id:'zhang',tick:1}]);
  yu.at={x:3.1,z:20};yu.joined=yu.seen=true;c.wound(yu,39,g.tick);
  wait(g,88);g.step(E);assert.ok(g.air!.review);
  const first=c.careLog;assert.deepEqual(first,[{tick:46,candidate:'yu',amount:24}]);
  assert.deepEqual([c.aid.target,c.aid.ticks,yu.hp],['yu',44,65]);
  g.tick=dayLimit-3;g.step({departure:'confirm'});
  assert.deepEqual([g.air!.lift,c.aid.target,c.aid.ticks],[1,undefined,0]);
  wait(g,2);assert.equal(g.end,'sunset');
  assert.deepEqual([c.aid.target,c.aid.ticks,c.aid.packs,yu.hp],[undefined,0,1,65]);
  assert.equal(c.careLog,first);assert.deepEqual(g.air!.boarded,[{id:'zhang',tick:1}]);
});

test('地面模式仍显示原照护状态和总量，空运明细不串入',()=>{
  const g=bedside(false),c=g.convoy;g.step(E);
  assert.equal(c.people[1].status,'照护战士 · 剩 2 包');wait(g,44);
  assert.deepEqual([g.hp,c.aid.treated,c.aid.packs],[120,20,1]);
  assert.match(c.debrief().join(),/沈岚处理伤情 \+20 · 剩余 1 包/);assert.deepEqual(c.careLog,[]);
});
