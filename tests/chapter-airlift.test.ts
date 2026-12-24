import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun,type Input} from '../src/chapter/field';
import {apronPoints as pad,clinicPass,type Point} from '../src/chapter/clinic';
import {duration,onStep} from '../src/chapter/airlift';
import {dayLimit} from '../src/chapter/mission';
import {distance,walker} from '../src/chapter/pursuit';

function advance(g:ClinicRun,n:number,input:Input={}) {
  for(let i=0;i<n;i++) {
    const a=g.at;
    const residents=g.convoy.people.map(p=>p.at);
    g.step(input);
    assert.ok(clinicPass(a,g.at,g.doors));
    for(const [j,p] of g.convoy.people.entries()) {
      assert.ok(clinicPass(residents[j],p.at,g.doors));
      assert.ok(distance(residents[j],p.at)<.11);
      if(p.arrived)assert.ok(onStep(p.at,g.doors));
    }
  }
}
const interact=(g:ClinicRun)=>g.step({interact:true});
function start(){const g=new ClinicRun('foot','air');g.step({skipDrop:true});return g;}
function extract(clear:boolean,send=true) {
  const g=start();
  const walk=(n:number,dx=0,dz=0,aim?:Point)=>advance(g,n,{dx,dz,shoot:!!aim,aim});
  walk(80,1);walk(85,0,-1);
  if(clear){walk(11,0,0,{x:-2.5,z:8.75});walk(10);walk(11,0,0,{x:6.4,z:9.46});walk(28);}
  walk(45,0,-1);interact(g);walk(32,0,-1);walk(19,-1);interact(g);
  walk(41,0,-1);walk(35,1);interact(g);walk(11,1);interact(g);
  assert.ok(g.carrying && g.convoy.people.every(p=>p.joined));
  g.step(send?{orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]}:{});
  walk(90);walk(69,-1);walk(62,0,1);walk(28,1);walk(258,0,1);walk(75,1);
  return g;
}

test('空投不走行动钟、不会预先射击放飞，跳过与自然落地首步相同，能在河堤回收无人机',()=>{
  const a=new ClinicRun('drone','air'),b=new ClinicRun('drone','air');
  advance(a,duration,{interact:true,dx:1,shoot:true,drone:'porch'});
  b.step({skipDrop:true,shoot:true,dx:1});assert.deepEqual(a,b);
  assert.deepEqual([a.tick,a.report.shots,a.drone.left],[0,0,2]);assert.deepEqual(a.at,pad.landing);
  a.step();assert.equal(a.drone.left,1);assert.equal(a.drone.target,'north');
  advance(a,400);assert.ok(a.clue);assert.equal(a.drone.phase,'back');
  assert.deepEqual(a.drone.at,pad.landing);assert.ok(a.drone.height>1.8);
  advance(a,14);assert.equal(a.drone.phase,'ready');assert.equal(a.drone.height,0);
  assert.deepEqual(a.drone.home,pad.landing);assert.equal(a.drone.left,1);
});

test('同一诊所往返：清街后三人经过踏板；确认前可反悔，飞离前无撤离，结束幂等',()=>{
  const g=extract(true),air=g.air!;
  assert.deepEqual([g.hp,g.report.shots,g.report.hits],[120,6,6]);
  assert.deepEqual(air.boarded.map(t=>t.id),['yu','shen']);assert.equal(air.evacuated,0);
  assert.ok(g.canRelay);interact(g);assert.ok(!g.carrying && !g.canLift && !g.end);
  assert.equal(air.passengerCount,3);assert.equal(air.evacuated,0);
  interact(g);assert.ok(air.review);const frozen=JSON.stringify(g);
  advance(g,20,{shoot:true,dx:1,standDown:true});assert.equal(JSON.stringify(g),frozen);
  g.step({departure:'cancel'});assert.ok(!air.review && !air.lift);
  interact(g);g.step({departure:'confirm'});advance(g,duration-2,{departure:'confirm',shoot:true});
  assert.equal(air.evacuated,0);assert.equal(g.end,undefined);
  g.step();assert.equal(g.end,'departed');assert.equal(air.evacuated,3);
  assert.ok(g.ledger.every(row=>row.includes('已撤离')));
  const snapshot=JSON.stringify(g);g.step({standDown:true,shoot:true});assert.equal(JSON.stringify(g),snapshot);
});

test('两人已登机，战士背人倒在踏板前，单人回传不替机上乘客记撤离',()=>{
  const g=extract(false);
  assert.equal(g.end,'recall');assert.ok(distance(g.at,pad.step)>.43 && distance(g.at,pad.step)<1);
  assert.deepEqual([g.air!.passengerCount,g.air!.evacuated,g.convoy.patientAt],[2,0,0]);
  assert.match(g.ledger.join(),/俞平 · 已登机，待确认.*沈岚 · 已登机，待确认.*张伯 · 已接应，未登机/);
});

test('拒绝远程、机身另一侧和旧街角交接；零乘客可在踏板确认，不泄露姓名',()=>{
  const g=start();g.step({departure:'confirm',standDown:true});assert.equal(g.end,undefined);
  for(const p of [{x:8,z:20},{x:-7,z:10},pad.rally]) {
    g.at={...p};interact(g);assert.ok(!g.air!.review);
    // Do not use the carrying fixture for the undiscovered-roster check below.
    const loaded=start();loaded.at={...p};loaded.carrying=loaded.seen=true;
    interact(loaded);assert.ok(loaded.carrying);assert.equal(loaded.air!.passengerCount,0);
  }
  g.at={x:4.98,z:20};interact(g);assert.ok(g.air!.review);
  assert.deepEqual(g.ledger,['其余线索未核实']);const n=g.enemies.length;
  g.step({departure:'confirm'});assert.equal(g.enemies.length,n);
  assert.ok(g.enemies.some(e=>e.alert.arousal>0 && e.alert.lastHeard));
  advance(g,duration-1);assert.equal(g.end,'departed');assert.equal(g.air!.evacuated,0);
});

test('先送伤员可取消起飞再接人，直接关舱则绝不补登',()=>{
  for(const turnBack of [false,true]) {
    const g=extract(true,false);interact(g);interact(g);
    assert.equal(g.air!.passengerCount,1);assert.ok(g.air!.review);
    if(turnBack) {
      g.step({departure:'cancel'});advance(g,23,{dx:-1});
      g.step({orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]});
      advance(g,410);assert.equal(g.air!.passengerCount,3);
      advance(g,23,{dx:1});interact(g);
    }
    g.step({departure:'confirm'});advance(g,duration-1,{orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]});
    assert.equal(g.end,'departed');assert.equal(g.air!.evacuated,turnBack?3:1);
  }
});

test('排队尊重先到、改令与步距，战士挡门提示让开，不能在集结处直接记登机',()=>{
  const g=start(),air=g.air!;g.enemies=[];g.at={x:4.98,z:20};
  const [yu,shen]=g.convoy.people;
  for(const p of [yu,shen])p.joined=p.seen=true;
  shen.at={...pad.rally,x:4.1};yu.at={x:2.9,z:20};
  g.step({orders:[{kind:'move',ids:['yu','shen'],to:pad.rally}]});advance(g,14);
  assert.equal(air.leader,'shen');assert.equal(air.passengerCount,0);assert.match(shen.status,/让出/);
  g.step({orders:[{kind:'hold',ids:['yu']}]});assert.equal(air.waiting,1);
  advance(g,13,{dz:-1});assert.equal(air.passengerCount,0);assert.equal(air.leader,'shen');
  // Clearing the threshold does not teleport the passenger the rest of the way.
  advance(g,2);assert.equal(air.boarded[0]?.id,'shen');assert.equal(air.boarded[0].tick,31);
  g.step({orders:[{kind:'move',ids:['yu'],to:pad.rally}]});advance(g,45);
  assert.equal(air.passengerCount,2);assert.ok(air.boarded[1].tick-air.boarded[0].tick>=9);
  assert.equal(air.evacuated,0);
});

test('侧门仅在战士占住接近点且队首停住时提示让路，南移六步和七步有别',()=>{
  for(const steps of [6,7]) {
    const g=start();g.enemies=[];g.at={x:4.98,z:20.04};
    advance(g,steps,{dz:1});
    const yu=g.convoy.people[0];yu.at={x:3.4,z:20};yu.seen=yu.joined=true;
    g.step({orders:[{kind:'move',ids:['yu'],to:pad.rally}]});
    assert.ok(yu.moving);assert.equal(yu.status,'走向侧门');
    assert.equal(g.action,'靠近西侧踏板');
    for(let i=0;i<24 && !yu.arrived;i++) {
      g.step();
      if(yu.moving || steps===7)assert.doesNotMatch(yu.status,/受阻|让出/);
    }
    assert.equal(yu.arrived,steps===7);
    if(steps===6) {
      assert.ok(!yu.moving);assert.equal(yu.status,'受阻 · 请让出踏板');
      g.step({dz:1});assert.ok(yu.moving);assert.equal(yu.status,'走向侧门');
      advance(g,12);assert.ok(yu.arrived);
    }
  }
});

test('日落不得抢登或压线算飞离，死亡先于确认与截止',()=>{
  for(const lethal of [true,false]) {
    const g=start();g.at={x:4.98,z:20};g.tick=dayLimit-2;
    interact(g);assert.ok(g.air!.review);
    if(lethal){g.hp=1;g.enemies=[walker({x:4.2,z:20})];g.enemies[0].alert.arousal=90;}
    g.step({departure:'confirm'});assert.equal(g.end,lethal?'recall':'sunset');assert.equal(g.air!.lift,0);
  }
  const a=start();a.at={x:4.98,z:20};a.carrying=a.seen=true;a.tick=dayLimit-1;
  interact(a);assert.equal(a.end,'sunset');assert.equal(a.air!.passengerCount,0);
  const g=extract(true);interact(g);interact(g);g.tick=dayLimit-duration;
  g.step({departure:'confirm'});advance(g,duration-1);assert.equal(g.end,'sunset');
  assert.ok(g.ledger.every(row=>row.includes('已登机，待确认')));assert.equal(g.air!.evacuated,0);
});
