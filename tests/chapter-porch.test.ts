import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clinicLight,clinicPass,clinicPoints,clinicSight,type Point} from '../src/chapter/clinic';
import {porchSight} from '../src/chapter/drone';
import {ClinicRun,type Input} from '../src/chapter/field';
import {walker} from '../src/chapter/pursuit';

const H={drone:'porch'} as const,G={drone:'north'} as const;
const {porch}=clinicPoints;
function start(){
  const g=new ClinicRun('foot','air');
  g.step({skipDrop:true});
  return g;
}
function advance(g:ClinicRun,n:number,key:Input={}){
  for(let i=0;i<n;i++)g.step(key);
}
function beforeArrival(){
  const g=start();g.enemies=[];g.step(H);advance(g,93);
  assert.equal(g.drone.phase,'out');assert.equal(g.porchReport,undefined);
  return g;
}

test('首步 H+D，D80 W14：94 步看见东侧未动，154 步才有侧窗疑点，不追踪、不影响弹药',()=>{
  const g=start();
  for(let tick=1;tick<=93;tick++){
    g.step(tick===1?{...H,dx:1}:tick<=80?{dx:1}:{dz:-1});
    assert.equal(g.porchReport,undefined);
  }
  assert.equal(g.drone.phase,'out');g.step({dz:-1});
  const photo=g.porchReport;
  assert.deepEqual(photo,{tick:94,sight:'still'});assert.ok(Object.isFrozen(photo));
  assert.deepEqual(g.drone.at,porch);assert.equal(g.drone.yaw,Math.atan2(3.3,-1));
  assert.equal(g.visible(g.enemies[1].at),false);
  assert.deepEqual([g.drone.phase,g.drone.scanTicks,g.drone.left],['scan',0,1]);
  advance(g,59,{dz:-1});assert.equal(g.drone.scanTicks,59);assert.equal(g.clue,'');
  g.step({dz:-1});assert.equal(g.clueAt,154);assert.match(g.clue,/门廊侧窗.*无法确认/);
  assert.deepEqual([g.report.shots,g.combat.rifle.mag],[0,24]);assert.equal(g.porchReport,photo);
});

test('飞越、途中或到位当步召回不拍照；到位后召回留照片，不退架次、不补窗讯',()=>{
  for(const recallAt of [20,95,96,155]){
    const g=start();g.step(H);advance(g,recallAt-2);
    const prior=g.porchReport;
    assert.deepEqual(prior,recallAt>95?{tick:95,sight:'still'}:undefined);
    g.step(G);assert.equal(g.tick,recallAt);assert.equal(g.drone.phase,'back');
    advance(g,200);assert.equal(g.drone.phase,'ready');assert.equal(g.drone.left,1);
    assert.equal(g.porchReport,prior);assert.equal(g.clue,'');assert.equal(g.clueAt,0);
  }
});

test('两次门廊放飞只在真正抵近时替换；无目标也有快照，重试不继承',()=>{
  const g=beforeArrival();g.step();const first=g.porchReport;
  assert.deepEqual(first,{tick:95,sight:'none'});
  g.step(H);advance(g,110);assert.equal(g.drone.phase,'ready');
  g.step(H);assert.equal(g.drone.left,0);
  g.enemies=[walker({x:7.5,z:7})];
  for(let i=0;i<93;i++){g.step();assert.equal(g.porchReport,first);}
  g.step();const second=g.porchReport;
  assert.deepEqual(second,{tick:g.tick,sight:'still'});assert.notEqual(second,first);
  assert.deepEqual(first,{tick:95,sight:'none'});
  g.enemies=[];advance(g,250);assert.equal(g.drone.phase,'ready');
  g.step(H);assert.equal(g.drone.phase,'ready');assert.equal(g.porchReport,second);
  assert.equal(start().porchReport,undefined);
});

test('北窗与地面门廊只留原窗讯，第二次改飞北窗不覆盖门廊记录',()=>{
  for(const g of [start(),new ClinicRun('foot'),new ClinicRun('foot',true)]){
    g.enemies=[];g.step(g.air?G:H);advance(g,200);
    assert.equal(g.porchReport,undefined);
    assert.match(g.clue,g.air?/北窗/:/门廊侧窗/);
  }
  const g=beforeArrival();g.step();const photo=g.porchReport;
  g.step(G);advance(g,110);g.step(G);advance(g,200);
  assert.match(g.clue,/北窗/);assert.equal(g.porchReport,photo);
});

test('机头前方左右各 45°、水平 8 米包含边界，镜头跟随真实 yaw 而不是沿固定世界轴',()=>{
  const yaw=Math.atan2(3.3,-1);
  function sight(at:Point){
    const g=beforeArrival();assert.ok(clinicPass(at,at,g.doors) && clinicSight(porch,at,g.doors));
    g.enemies=[walker(at)];g.step();assert.deepEqual(g.enemies[0].at,at);
    return g.porchReport!.sight;
  }
  for(const side of [-1,1]){
    for(const delta of [-1e-6,0,1e-6]){
      const angle=yaw+side*(Math.PI/4+delta);
      const at={x:.7*Math.sin(angle),z:6+.7*Math.cos(angle)};
      assert.equal(sight(at),delta<=0?'still':'none');
    }
  }
  assert.equal(sight({x:8,z:6}),'still');assert.equal(sight({x:8.000001,z:6}),'none');
  const g=beforeArrival();g.step();const east=walker({x:1,z:6});
  assert.equal(porchSight({...g.drone,yaw:-Math.PI/2},g.doors,[east],[east.at]),'none');
});

test('厢车、外墙、打开正门可见的室内、西侧、机下及视锥外均不算；被遮挡者不影响可见目标',()=>{
  const van={x:7,z:8},wall={x:7.1,z:3.5},inside={x:.88,z:4.4};
  for(const at of [van,wall,inside,{x:-2.5,z:8.75},porch,{x:1,z:7}]){
    const g=beforeArrival();g.doors.front=true;
    assert.ok(clinicPass(at,at,g.doors));assert.equal(clinicSight(porch,at,g.doors),at!==wall && at!==van);
    if(at===inside)assert.equal(clinicLight(at),'inside');
    g.enemies=[walker(at)];g.step();assert.deepEqual(g.porchReport,{tick:95,sight:'none'});
  }
  const g=beforeArrival();g.at={x:7,z:10};
  const hidden=walker(van);hidden.alert.arousal=90;g.enemies=[hidden,walker({x:7.5,z:7})];
  g.step();assert.ok(hidden.moving);assert.equal(g.porchReport?.sight,'still');
});

test('只读本拍移动：动静并存报移动，开火当拍击杀不入镜，原地攻击不是移动',()=>{
  for(const reverse of [false,true]){
    const g=beforeArrival();g.at={x:1.5,z:7.5};
    const still=walker({x:7.5,z:7}),moving=walker({x:1,z:6});moving.alert.arousal=90;
    g.enemies=reverse?[moving,still]:[still,moving];const before=moving.at;
    g.step();assert.ok(!still.moving && moving.moving);assert.notDeepEqual(moving.at,before);
    assert.deepEqual(g.porchReport,{tick:95,sight:'moving'});
  }
  for(const shoot of [false,true]){
    const g=beforeArrival();g.at={x:1,z:6.8};const foe=walker({x:1,z:6});
    foe.alert.arousal=90;foe.hp=1;g.enemies=[foe];g.step({shoot,aim:foe.at});
    assert.ok(!foe.moving);assert.equal(foe.hp,shoot?0:1);assert.equal(g.hp,shoot?120:100);
    assert.equal(g.porchReport?.sight,shoot?'none':'still');
  }
});

test('西侧先致命攻击截断追击，东侧上一拍移动的目标本拍未动，不沿用旧标志',()=>{
  const g=start();g.enemies=[];g.step(H);advance(g,92);g.at={x:.1,z:6.2};g.hp=1;
  const west=walker({x:-.97,z:6.2}),east=walker({x:3,z:6.2});
  west.alert.arousal=east.alert.arousal=90;g.enemies=[west,east];
  g.step();assert.ok(east.moving);assert.equal(g.tick,94);const at={...east.at};
  g.step();assert.equal(g.end,'recall');assert.deepEqual(east.at,at);
  assert.deepEqual(g.porchReport,{tick:95,sight:'still'});
});
