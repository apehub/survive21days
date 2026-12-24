import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun} from '../src/chapter/field';
import {walker} from '../src/chapter/pursuit';
import {duration} from '../src/chapter/airlift';
import {dayLimit} from '../src/chapter/mission';

const interact={interact:true},ward={x:1.65,z:-1.35},street={x:-8,z:19};
function start() {
  const g=new ClinicRun('foot','air');g.step({skipDrop:true});g.enemies=[];return g;
}
function threat(x:number,z:number) {
  const e=walker({x,z});e.alert.arousal=90;e.alert.level=3;return e;
}

test('受击覆盖短暂避险提示：按发生顺序记录首次事件，恢复和再次遇险不覆盖旧快照',()=>{
  const g=start(),shen=g.convoy.people[1],empty=g.convoy.incidents;
  g.at={...ward};g.step(interact);g.at={...street};
  g.enemies=[threat(-8.6,19)];g.step();const hurt=g.convoy.incidents;
  assert.match(g.notice!.text,/遭到攻击/);
  g.enemies=[threat(0,-.5)];g.step();
  assert.ok(shen.evading);assert.match(g.notice!.text,/遭到攻击/);
  const covered=g.convoy.incidents;
  assert.deepEqual(covered,[{tick:2,who:'战士',kind:'hit',damage:20},{tick:3,who:'沈岚',kind:'evade',damage:0}]);
  assert.ok(Object.isFrozen(covered) && covered.every(Object.isFrozen));
  g.enemies=[];g.step();assert.ok(!shen.evading);
  for(let i=0;i<2;i++) {
    g.enemies=[threat(1.2,-.5),threat(-8.6,19)];g.step();
    g.enemies=[];g.step();
  }
  assert.equal(g.report.damage,60);assert.equal(g.convoy.log.shen.lost,40);
  assert.deepEqual(empty,[]);assert.deepEqual(hurt,[covered[0]]);assert.equal(covered.length,2);
  assert.deepEqual(g.convoy.incidents,[...covered,{tick:5,who:'沈岚',kind:'hit',damage:20}]);
});

test('同拍两人暂避、三人受伤按实际顺序保存，致命伤只记实际扣血，回传不清空，重开不继承',()=>{
  const g=start(),[yu,shen]=g.convoy.people;
  g.at={x:-1.7,z:3.35};g.step(interact);g.at={...ward};g.step(interact);
  g.at={...street};yu.hp=6;shen.hp=5;g.hp=4;
  g.enemies=[threat(1.2,-.5),threat(-2.2,3.35),threat(-8.6,19)];g.step();
  assert.equal(g.end,'recall');assert.deepEqual([yu.hp,shen.hp,g.hp],[0,0,0]);
  const events=g.convoy.incidents;
  assert.deepEqual(events,[
    {tick:3,who:'俞平',kind:'evade',damage:0},{tick:3,who:'沈岚',kind:'evade',damage:0},
    {tick:3,who:'沈岚',kind:'hit',damage:5},{tick:3,who:'俞平',kind:'hit',damage:6},
    {tick:3,who:'战士',kind:'hit',damage:4},
  ]);
  g.step();assert.deepEqual(g.convoy.incidents,events);assert.deepEqual(start().convoy.incidents,[]);
});

test('仅目击和已登机人员不报险；核对、取消、关舱、日落或飞离均保留此前事实',()=>{
  for(const late of [false,true]) {
    const g=start(),shen=g.convoy.people[1];
    g.at={...street};g.enemies=[threat(1.2,-.5)];g.step();
    assert.ok(!shen.seen);assert.deepEqual(g.convoy.incidents,[]);
    g.at={x:3.2,z:-.8};g.step();assert.ok(shen.seen && !shen.joined);assert.deepEqual(g.convoy.incidents,[]);
    g.at={...ward};g.enemies=[];g.step(interact);g.at={...street};g.enemies=[threat(-8.6,19)];g.step();
    const prior=g.convoy.incidents;assert.deepEqual(prior,[{tick:4,who:'战士',kind:'hit',damage:20}]);
    g.enemies=[];shen.at={x:4.1,z:20};g.step({orders:[{kind:'move',ids:['shen'],to:g.objective}]});
    for(let i=0;i<15;i++)g.step();
    assert.ok(shen.arrived);g.enemies=[threat(4.1,20)];g.step();g.enemies=[];
    g.at={x:4.98,z:20};g.step(interact);assert.ok(g.air!.review);g.step();g.step({departure:'cancel'});
    assert.deepEqual(g.convoy.incidents,prior);g.step(interact);
    if(late)g.tick=dayLimit-duration;
    g.step({departure:'confirm'});assert.deepEqual(g.convoy.incidents,prior);
    for(let i=1;i<duration;i++)g.step();
    assert.equal(g.end,late?'sunset':'departed');assert.equal(g.air!.evacuated,late?0:1);
    assert.deepEqual(g.convoy.incidents,prior);
  }
});

test('零扣血和地面演练不产生空运险情记录',()=>{
  const air=start();air.at={...ward};air.step(interact);
  air.convoy.wound(air.convoy.people[1],0,air.tick);assert.deepEqual(air.convoy.incidents,[]);
  for(const crew of [false,true]) {
    const g=new ClinicRun('foot',crew);g.at={...ward};g.enemies=[];g.step(interact);
    g.at={x:0,z:10.5};g.enemies=[threat(0,10),threat(1.2,-.5)];g.step();
    assert.ok(g.report.damage>0);if(crew)assert.ok(g.convoy.log.shen.lost>0);
    assert.deepEqual(g.convoy.incidents,[]);
  }
});
