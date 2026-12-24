import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {dayLimit} from '../src/chapter/mission';
import {walker} from '../src/chapter/pursuit';

const hatch={x:4.98,z:20};
const interact={interact:true};
function start() {
  const g=new ClinicRun('foot','air');
  g.step({skipDrop:true});g.enemies=[];
  return g;
}
function queue(withPatient=false) {
  const g=start();
  if(withPatient) {g.at={x:3.2,z:-.8};g.step(interact);}
  g.at={...hatch};
  const [yu,shen]=g.convoy.people;
  yu.at={x:4.1,z:20};shen.at={x:3.25,z:20};
  for(const p of [yu,shen])p.joined=p.seen=true;
  g.step({orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]});
  if(withPatient)g.step(interact);
  return g;
}
function checkQueue(g:ClinicRun,outside:number,names:string[]) {
  assert.equal(g.departureCheck!.outside,outside);
  assert.equal(g.departureCheck!.waiting,names.length);
  assert.deepEqual(g.ledger.filter(row=>row.includes('排队中')),names.map(name=>`${name} · 未登机 / 河堤 · 排队中`));
}

test('地面演练无登机核对；未探索时快照只报告线索是否核实，不透露人数或姓名',()=>{
  assert.equal(new ClinicRun().departureCheck,undefined);
  assert.equal(new ClinicRun('foot',true).departureCheck,undefined);
  const g=start(),check=g.departureCheck;
  assert.ok(Object.isFrozen(check));
  assert.deepEqual(check,{boarded:0,outside:0,waiting:0,unverified:true,remainingTicks:dayLimit,canFinish:true,
    meet:[],direct:[],carry:false});
  assert.deepEqual(g.ledger,['其余线索未核实']);
  g.step();assert.equal(check.remainingTicks,dayLimit);
});

test('仅目击不算接应，张伯放下后仍在外，全部目击即不再显示未核实',()=>{
  const g=start();g.at={x:3.2,z:-.8};g.step();
  assert.match(g.ledger.join(),/沈岚 · 目击.*张伯 · 目击/);
  const initial=g.departureCheck!;
  assert.equal(initial.outside,0);assert.equal(initial.unverified,true);assert.equal(initial.carry,true);
  assert.deepEqual(initial.meet,[{name:'沈岚',place:'内间'}]);assert.deepEqual(initial.direct,[]);
  g.step(interact);assert.ok(g.carrying);assert.equal(g.departureCheck!.outside,1);
  assert.equal(g.departureCheck!.carry,true);
  g.step({lower:true});assert.ok(!g.carrying);assert.equal(g.departureCheck!.outside,1);
  assert.equal(g.departureCheck!.carry,true);
  assert.match(g.ledger.join(),/张伯 · 已接应，未登机/);
  g.at={x:-1.7,z:3.35};g.step();
  assert.equal(g.departureCheck!.unverified,false);assert.doesNotMatch(g.ledger.join(),/未核实/);
  assert.equal(g.departureCheck!.outside,1);
  g.step(interact);assert.equal(g.departureCheck!.outside,2);
  const mixed=g.departureCheck!;
  assert.deepEqual(mixed.meet,[{name:'沈岚',place:'内间'}]);assert.deepEqual(mixed.direct,['俞平']);
  assert.ok(mixed.carry && !mixed.unverified);
  assert.ok([mixed,mixed.meet,mixed.meet[0],mixed.direct].every(Object.isFrozen));
  g.at={x:1.65,z:-1.35};g.step(interact);
  assert.deepEqual(g.departureCheck!.direct,['俞平','沈岚']);assert.deepEqual(g.departureCheck!.meet,[]);
  assert.deepEqual(mixed.direct,['俞平']);assert.deepEqual(mixed.meet,[{name:'沈岚',place:'内间'}]);
});

test('张伯先登机后，取消核对仍能找到目击者，近身操作优先于返程提示',()=>{
  const g=start();g.at={x:-1.7,z:3.35};g.step();
  g.at={x:3.2,z:-.8};g.step(interact);g.at={...hatch};g.step(interact);
  assert.equal(g.notice?.text,'张伯已登机 · 按 E 核对名单');
  g.step(interact);const check=g.departureCheck!;
  assert.deepEqual(check.meet,[{name:'俞平',place:'前厅'},{name:'沈岚',place:'内间'}]);
  for(const {name,place} of check.meet)assert.ok(g.ledger.includes(`${name} · 目击，未接应 / ${place}`));
  assert.deepEqual(check.direct,[]);assert.equal(check.carry,false);assert.equal(check.outside,0);
  g.step({departure:'cancel'});assert.match(g.action,/核对登机名单/);
  g.at={x:2,z:20};assert.match(g.action,/俞平.*接应/);
  g.at={x:0,z:6};assert.match(g.action,/E +开正门/);
  g.at={x:-1.7,z:3.35};assert.match(g.action,/E +接应俞平/);
  g.step(interact);assert.deepEqual(g.departureCheck!.direct,['俞平']);
  g.tick=dayLimit-1;g.step();assert.equal(g.end,'sunset');
  assert.deepEqual(g.departureCheck!.direct,[]);
  assert.deepEqual(g.departureCheck!.meet,[{name:'沈岚',place:'内间'}]);
});

for(const pair of [false,true])test(`${pair?'双人排队':'队尾改令'}：核对当步队首倒下，暂停与取消均不残留也不抢登`,()=>{
  const g=queue(true),air=g.air!,[yu,shen]=g.convoy.people;
  checkQueue(g,2,['俞平','沈岚']);assert.deepEqual(g.departureCheck!.direct,[]);
  if(!pair) {
    g.step({orders:[{kind:'hold',ids:['shen']}]});checkQueue(g,2,['俞平']);
    assert.deepEqual(g.departureCheck!.direct,['沈岚']);
  }
  const tickets=air.boarded.slice(),tick=tickets[0].tick+9;
  // Both can reach the step, and the nine-tick boarding interval expires on review.
  g.tick=tick-1;g.at={x:5.04,z:19.61};
  if(pair)shen.at={x:5.04,z:20.39};
  yu.hp=1;g.enemies=[walker({x:4.1,z:19.5})];g.enemies[0].alert.arousal=90;
  g.step(interact);assert.ok(air.review);
  if(pair)assert.ok(onStep(shen.at,g.doors));
  function verify() {
    assert.equal(g.tick,tick);assert.deepEqual(air.boarded,tickets);
    assert.equal(air.waiting,Number(pair));assert.equal(air.leader,pair?'shen':undefined);
    assert.equal(air.queued('yu'),false);assert.equal(air.queued('shen'),pair);
    assert.match(g.ledger.join(),/俞平 · 倒下.*张伯 · 已登机，待确认/);
    checkQueue(g,1,pair?['沈岚']:[]);
    assert.deepEqual(g.departureCheck!.meet,[]);assert.deepEqual(g.departureCheck!.direct,pair?[]:['沈岚']);
  }
  verify();g.step();verify();g.step({departure:'cancel'});verify();
  assert.ok(!air.review);g.enemies=[];g.step();
  assert.deepEqual(air.boarded,pair?[...tickets,{id:'shen',tick:tick+1}]:tickets);
});

test('截止当步队首倒下照常退队，主角阵亡仍优先于日落，不多发票',()=>{
  for(const lethal of [false,true]) {
    const g=queue(true),air=g.air!,tickets=air.boarded.slice();
    g.tick=dayLimit-1;g.convoy.people[0].hp=1;
    g.enemies=[walker({x:4.1,z:19.5})];
    if(lethal){g.hp=1;g.enemies.push(walker({x:4.98,z:19.4}));}
    for(const e of g.enemies)e.alert.arousal=90;
    g.step(interact);
    assert.equal(g.end,lethal?'recall':'sunset');assert.ok(!air.review);
    assert.equal(air.waiting,1);assert.equal(air.leader,'shen');assert.ok(!air.queued('yu'));
    assert.deepEqual(air.boarded,tickets);assert.equal(air.evacuated,0);
    assert.match(g.ledger.join(),/俞平 · 倒下/);checkQueue(g,1,['沈岚']);
  }
});

test('取消保留队列，让路后按票登机',()=>{
  const g=queue();g.step(interact);
  const snapshot=g.departureCheck;checkQueue(g,2,['俞平','沈岚']);
  g.step({departure:'cancel'});
  assert.deepEqual(g.departureCheck,snapshot);
  assert.equal(g.air!.leader,'yu');assert.equal(g.air!.waiting,2);
  for(let i=0;i<45;i++)g.step(i<15?{dz:-1}:{});
  assert.deepEqual(g.air!.boarded.map(t=>t.id),['yu','shen']);
  assert.equal(g.departureCheck!.boarded,2);checkQueue(g,0,[]);
});

test('全员登机后不再引导搜人或发令',()=>{
  const g=queue(true);
  for(let i=0;i<45;i++)g.step(i<25?{dz:-1}:{});
  const check=g.departureCheck!;
  assert.equal(check.boarded,3);assert.equal(check.carry,false);
  assert.deepEqual(check.meet,[]);assert.deepEqual(check.direct,[]);
  assert.equal(g.action,'返回侧门按 E 核对离场');
});

test('关舱立即清空队列，保留张伯的实名票，队首与队尾都不能补登',()=>{
  const g=queue(true),air=g.air!;g.step(interact);
  const tickets=air.boarded.slice();assert.deepEqual(tickets.map(t=>t.id),['zhang']);
  checkQueue(g,2,['俞平','沈岚']);
  g.step({departure:'confirm'});
  assert.equal(air.lift,1);assert.equal(air.waiting,0);assert.equal(air.leader,undefined);
  assert.ok(g.convoy.people.every(p=>p.status==='未登机'));
  assert.deepEqual(g.departureCheck!.direct,[]);checkQueue(g,2,[]);
  for(let i=1;i<duration;i++)g.step({interact:true});
  assert.equal(g.end,'departed');assert.equal(air.evacuated,1);
  assert.deepEqual(air.boarded,tickets);checkQueue(g,2,[]);
  assert.deepEqual(g.departureCheck!.direct,[]);
});

test('关舱当步倒下或暂避的排队者保留真实状态',()=>{
  const g=queue(),[yu,shen]=g.convoy.people;g.step(interact);
  yu.hp=1;g.enemies=[walker({x:4.1,z:19.5})];
  g.enemies[0].alert.arousal=90;g.enemies[0].alert.level=3;
  g.step({departure:'confirm'});
  assert.equal(g.air!.lift,1);assert.equal(g.air!.waiting,0);assert.equal(g.air!.leader,undefined);
  assert.equal(yu.status,'倒下');assert.ok(shen.evading);assert.match(shen.status,/暂避/);
  checkQueue(g,1,[]);
});

for(const remaining of [90,91])test(`确认时剩 ${remaining} 步：预警与实际飞离、逐人账目一致`,()=>{
  const g=start(),onTime=remaining===91;
  g.at={x:3.2,z:-.8};g.step(interact);
  g.at={...hatch};g.step(interact);assert.equal(g.departureCheck!.outside,0);
  g.tick=dayLimit-remaining-1;g.step(interact);assert.ok(g.air!.review);
  assert.equal(g.departureCheck!.boarded,1);
  assert.match(g.ledger.join(),/张伯 · 已登机，待确认/);
  for(let i=0;i<90;i++) {
    assert.equal(g.departureCheck!.remainingTicks,remaining-i);
    assert.equal(g.departureCheck!.canFinish,onTime);
    assert.equal(g.air!.lift,i);assert.equal(g.air!.evacuated,0);
    g.step(i===0?{departure:'confirm'}:{});
  }
  assert.equal(g.end,onTime?'departed':'sunset');
  assert.equal(g.departureCheck!.canFinish,onTime);
  assert.equal(g.departureCheck!.remainingTicks,remaining-90);
  assert.equal(g.air!.evacuated,onTime?1:0);
  assert.ok(g.ledger.includes(onTime?'张伯 · 已撤离':'张伯 · 已登机，待确认'));
});

test('确认当步阵亡，即使时窗充裕也不能飞离',()=>{
  const g=start();g.at={...hatch};g.step(interact);
  assert.equal(g.departureCheck!.canFinish,true);
  g.hp=1;g.enemies=[walker({x:4.2,z:20})];g.enemies[0].alert.arousal=90;
  g.step({departure:'confirm'});
  assert.equal(g.end,'recall');assert.equal(g.departureCheck!.canFinish,false);
});
