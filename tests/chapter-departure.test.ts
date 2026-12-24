import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun} from '../src/chapter/field';
import {duration} from '../src/chapter/airlift';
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
  assert.deepEqual(check,{boarded:0,outside:0,waiting:0,unverified:true,remainingTicks:dayLimit,canFinish:true});
  assert.deepEqual(g.ledger,['其余线索未核实']);
  g.step();assert.equal(check.remainingTicks,dayLimit);
});

test('仅目击不算接应，张伯放下后仍在外，全部目击即不再显示未核实',()=>{
  const g=start();g.at={x:3.2,z:-.8};g.step();
  assert.match(g.ledger.join(),/沈岚 · 目击.*张伯 · 目击/);
  assert.equal(g.departureCheck!.outside,0);assert.equal(g.departureCheck!.unverified,true);
  g.step(interact);assert.ok(g.carrying);assert.equal(g.departureCheck!.outside,1);
  g.step({lower:true});assert.ok(!g.carrying);assert.equal(g.departureCheck!.outside,1);
  assert.match(g.ledger.join(),/张伯 · 已接应，未登机/);
  g.at={x:-1.7,z:3.35};g.step();
  assert.equal(g.departureCheck!.unverified,false);assert.doesNotMatch(g.ledger.join(),/未核实/);
  assert.equal(g.departureCheck!.outside,1);
  g.step(interact);assert.equal(g.departureCheck!.outside,2);
});

test('排队者仍属在外；改令退出、同一步倒下时，计数和名单标记同步更新',()=>{
  const g=queue();checkQueue(g,2,['俞平','沈岚']);
  g.step({orders:[{kind:'hold',ids:['shen']}]});checkQueue(g,2,['俞平']);
  g.convoy.people[0].hp=1;
  g.enemies=[walker({x:4.1,z:19.5})];g.enemies[0].alert.arousal=90;
  g.step(interact);assert.ok(g.air!.review);
  assert.match(g.ledger.join(),/俞平 · 倒下/);checkQueue(g,1,[]);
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

test('关舱立即清空队列，保留张伯的实名票，队首与队尾都不能补登',()=>{
  const g=queue(true),air=g.air!;g.step(interact);
  const tickets=air.boarded.slice();assert.deepEqual(tickets.map(t=>t.id),['zhang']);
  checkQueue(g,2,['俞平','沈岚']);
  g.step({departure:'confirm'});
  assert.equal(air.lift,1);assert.equal(air.waiting,0);assert.equal(air.leader,undefined);
  assert.ok(g.convoy.people.every(p=>p.status==='未登机'));
  checkQueue(g,2,[]);
  for(let i=1;i<duration;i++)g.step({interact:true});
  assert.equal(g.end,'departed');assert.equal(air.evacuated,1);
  assert.deepEqual(air.boarded,tickets);checkQueue(g,2,[]);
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
