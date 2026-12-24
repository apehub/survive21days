import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clinicPass,thresholds,type Doors,type Point} from '../src/chapter/clinic';
import {command,createResidents,orderError,stepEscort,type Directive,type Resident} from '../src/chapter/escort';
import {distance} from '../src/chapter/pursuit';

const shut={front:false,rear:false}, front={front:true,rear:false}, rear={front:false,rear:true};
const hero={x:0,z:10.5}, street={x:-7,z:10};
const both:Directive={ids:['yu','shen'],kind:'move',to:street};
function joined() {
  const group=createResidents();
  for(const r of group) r.joined=r.seen=true;
  return group;
}
function walk(group:Resident[],steps:number,doors=front,at=hero) {
  for(let i=0;i<steps;i++) stepEscort(group,at,doors,[]);
}

test('居民须当面接应；未接应、已交接或倒下不能接令和自主走动',()=>{
  const group=createResidents(),[yu,shen]=group;
  assert.deepEqual(group.map(p=>[p.name,p.hp,p.at]),[['俞平',80,{x:-2.65,z:3.35}],['沈岚',80,{x:1.65,z:-1.3}]]);
  yu.seen=true;
  const initial=structuredClone(group);
  stepEscort(group,yu.at,front,[{hp:100,alert:{level:3},at:{x:-2,z:3}}]);
  assert.deepEqual(group,initial);
  yu.joined=true;
  walk(group,60);
  assert.deepEqual(yu.at,initial[0].at);
  assert.equal(yu.order,'hold');
  for(const patch of [{joined:false},{joined:true,hp:0},{joined:true,hp:80,arrived:true}]) {
    Object.assign(shen,patch);
    const before=structuredClone(group);
    assert.match(command(group,both,hero,front),/只能指挥/);
    walk(group,10);
    assert.deepEqual(group,before,'混合名单须整令拒绝');
  }
});

test('非法对象、无效落点、闭门隔断时预览与执行一致，均保留先前有效指令',()=>{
  const group=joined(),to={x:-4,z:2};
  command(group,{ids:['yu'],kind:'move',to},hero,shut);
  to.x=8;
  const before=structuredClone(group);
  const invalid:Directive[]=[both,{kind:'move',ids:['yu']},{...both,to:{x:NaN,z:3}},
    {...both,to:{x:4,z:-1}},{...both,to:{x:12,z:11}},{...both,ids:[]},
    {...both,ids:['yu','yu']},{...both,kind:'attack'} as unknown as Directive];
  for(const input of invalid) {
    const reason=orderError(group,input,hero,shut);
    assert.ok(reason);
    assert.equal(command(group,input,hero,shut),reason);
    assert.deepEqual(group,before);
  }
  assert.match(orderError(group,both,hero,shut),/开门/);
  assert.equal(orderError(group,both,hero,front),'');
  assert.deepEqual(group,before);
  walk(group,50,shut);
  assert.ok(distance(group[0].at,{x:-4,z:2})<.05);
  assert.deepEqual(group[1].at,before[1].at);
});

test('中途关门保留命令与无路结果；开原门或另开后门均可恢复',()=>{
  for(const doors of [front,rear]) {
    const group=joined();
    command(group,both,hero,front);
    walk(group,10);
    const before=group.map(r=>r.at);
    walk(group,1,shut);
    const blocked=group.map(r=>r.route);
    walk(group,90,shut);
    group.forEach((r,i)=>{
      assert.equal(r.route,blocked[i]);
      assert.match(r.status,/受阻.*开门/);
      assert.deepEqual(r.at,before[i]);
      assert.equal(r.moving,false);
      assert.equal(r.order,'move');
    });
    walk(group,90,doors);
    assert.ok(group.some(r=>doors.front?r.at.z>5:r.at.z<-4.8));
    walk(group,440,doors);
    assert.ok(group.every(r=>r.order==='hold' && distance(r.at,street)<1));
    assert.ok(distance(group[0].at,group[1].at)>1);
  }
});

// The caller, not locomotion, marks a handoff as soon as someone enters the circle.
function through(group:Resident[],doors:Doors,at:Point) {
  const crossing:string[]=[],arrival:string[]=[];
  let queued=false;
  for(let tick=0;tick<300 && arrival.length<2;tick++) {
    const before=group.map(r=>r.at);
    stepEscort(group,at,doors,[]);
    if(!arrival.length) assert.ok(distance(group[0].at,group[1].at)>=.7);
    assert.ok(group.filter(r=>Math.abs(r.at.z-thresholds.front.z)<.5).length<=1);
    group.forEach((r,i)=>{
      assert.ok(clinicPass(before[i],r.at,doors));
      assert.ok(distance(before[i],r.at)<=2.6/30+1e-8);
      assert.ok(distance(r.at,at)>=.7);
      if(r.status.includes('排队')) queued=true;
      if(r.arrived) { assert.deepEqual(r.at,before[i]); return; }
      if(before[i].z<4.9 && r.at.z>=4.9) {
        assert.ok(Math.abs(r.at.x)<.4);
        crossing.push(r.id);
      }
      if(distance(r.at,street)<1.4) { arrival.push(r.id); r.arrived=true; }
    });
  }
  assert.deepEqual(crossing,['yu','shen']);
  assert.deepEqual(arrival,crossing);
  return queued;
}

test('双人从候诊凳和病室发往同一街角；绕过隔墙口战士、依次过门入圈',()=>{
  for(const at of [hero,{x:-1.5,z:.5}]) {
    const group=joined();
    command(group,both,at,front);
    through(group,front,at);
  }
});

test('战士站在门洞时无法穿人，移开后依序恢复，队尾不抢门',()=>{
  const group=joined();
  command(group,both,thresholds.front,front);
  walk(group,160,front,thresholds.front);
  assert.match(group[0].status,/受阻/);
  assert.ok(group.every(r=>!r.moving && r.at.z<4.9 && distance(r.at,thresholds.front)>=.7));
  assert.ok(through(group,front,hero));
});

test('狭门同到：最近者先进，另一人等门洞清空后再走',()=>{
  const group=joined();
  group[0].at={x:-.36,z:4.06};
  group[1].at={x:.34,z:3.75};
  command(group,both,hero,front);
  assert.ok(through(group,front,hero));
});

test('跟随持续追赶、靠拢到位后停；单人等候不拖停队友',()=>{
  const group=joined(),[yu,shen]=group;
  command(group,{ids:['yu','shen'],kind:'follow'},hero,front);
  walk(group,1);
  assert.match(shen.status,/掉队/);
  walk(group,200);
  assert.ok(group.every(r=>distance(r.at,hero)<=1.1 && !r.moving));
  assert.ok(distance(yu.at,shen.at)>1);
  const stop=yu.at;
  command(group,{ids:['yu'],kind:'hold'},hero,front);
  walk(group,70,front,{x:-4,z:10});
  assert.deepEqual(yu.at,stop);
  assert.ok(distance(shen.at,{x:-4,z:10})<=1.1);
  command(group,{ids:['yu','shen'],kind:'rally'},hero,front);
  walk(group,100);
  assert.ok(group.every(r=>r.order==='hold' && distance(r.at,hero)<=1.1));
  const positions=group.map(r=>r.at);
  walk(group,80,front,street);
  assert.deepEqual(group.map(r=>r.at),positions);
});

test('只有近处活动且可见的感染者会触发暂避；威胁解除后恢复最后合法命令',()=>{
  const group=joined(),[yu]=group;
  yu.at={x:0,z:4};
  const threat={hp:100,at:{x:0,z:5.6},alert:{level:2}};
  stepEscort(group,hero,shut,[threat]);
  assert.equal(yu.evading,false);
  for(const fake of [{...threat,hp:0},{...threat,alert:{level:1}},{...threat,at:{x:0,z:8}}]) {
    stepEscort(group,hero,front,[fake]);
    assert.equal(yu.evading,false);
    assert.deepEqual(yu.at,{x:0,z:4});
  }
  command(group,{ids:['yu'],kind:'follow'},hero,front);
  stepEscort(group,hero,front,[threat]);
  assert.ok(yu.evading && yu.moving && yu.at.z<4);
  const to={x:2,z:2};
  command(group,{ids:['yu'],kind:'move',to},hero,front);
  assert.match(command(group,{ids:['yu'],kind:'move',to:{x:5,z:8}},hero,front),/不可通行/);
  stepEscort(group,hero,front,[threat]);
  assert.match(yu.status,/暂避/);
  assert.equal(yu.order,'move');
  assert.equal(threat.hp,100);
  walk(group,60);
  assert.ok(!yu.evading && !yu.moving && distance(yu.at,to)<.05);
});
