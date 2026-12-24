import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun} from '../src/chapter/field';
import {dayLimit} from '../src/chapter/mission';
import {walker} from '../src/chapter/pursuit';

const hatch={x:4.98,z:20};
const interact={interact:true};
function start() {
  const g=new ClinicRun('foot','air');
  g.step({skipDrop:true});g.enemies=[];
  return g;
}
function queue() {
  const g=start();g.at={...hatch};
  const [yu,shen]=g.convoy.people;
  yu.at={x:4.1,z:20};shen.at={x:3.25,z:20};
  for(const p of [yu,shen])p.joined=p.seen=true;
  g.step({orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]});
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

test('取消保留队列，让路后按票登机；直接关舱则在外人员不再排队也不补登',()=>{
  for(const cancel of [false,true]) {
    const g=queue();g.step(interact);
    const snapshot=g.departureCheck;checkQueue(g,2,['俞平','沈岚']);
    g.step({departure:cancel?'cancel':'confirm'});
    if(cancel) {
      assert.deepEqual(g.departureCheck,snapshot);
      for(let i=0;i<45;i++)g.step(i<15?{dz:-1}:{});
      assert.deepEqual(g.air!.boarded.map(t=>t.id),['yu','shen']);
      assert.equal(g.departureCheck!.boarded,2);checkQueue(g,0,[]);
    } else {
      assert.equal(g.air!.lift,1);assert.equal(g.departureCheck!.boarded,0);checkQueue(g,2,[]);
    }
  }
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
