import assert from 'node:assert/strict';
import {test} from 'node:test';
import {apronPoints, clinicLight, clinicPass, clinicPoints, clinicSight, shopPoints, type Doors, type Point} from '../src/chapter/clinic';
import {createDrone, stepDrone} from '../src/chapter/drone';
import {ClinicRun, type Input} from '../src/chapter/field';

const W={dz:-1}, S={dz:1}, D={dx:1}, A={dx:-1}, E={interact:true};
const G={drone:'north'} as const, H={drone:'porch'} as const;

function sortie(mode:boolean|'air'|'district') {
  const g=new ClinicRun('foot',mode), d=g.drone;
  if(g.air)g.step({skipDrop:true});
  function go(n:number,input:Input={}) {
    for(let i=0;i<n;i++) {
      const at=d.at, height=d.height, tick=g.tick;
      g.step(input);
      assert.equal(g.tick,tick+1);
      if(input.dx || input.dz)assert.ok(g.moving);
      if(height>0 && height<=1.8 && d.height<=1.8)assert.ok(clinicSight(at,d.at,g.doors));
      if(height && d.height && height!==d.height)assert.equal(clinicLight(d.at,g.doors),'sun');
    }
    return {...g.at};
  }
  function finish(expected:Point) {
    for(let i=0;i<180 && d.phase==='back';i++)go(1);
    assert.equal(d.phase,'ready');
    assert.equal(d.height,0);
    assert.deepEqual(d.at,expected);
    assert.deepEqual(d.home,d.at);
    assert.ok(clinicPass(d.at,d.at,g.doors) && clinicLight(d.at,g.doors)!=='inside');
    assert.equal(d.left,1);
    assert.equal(g.clueAt,0);
    assert.equal(g.porchReport,undefined);
  }
  return {g,d,go,finish};
}

// 4a99d80 原空运两路都在 285 到 z≈5.1；关门后该脚印半径 0.35 米不可站。
for(const close of [true,false])test(`实走空运：229 ${close?'关正门':'敞门'}，246 召回，${close?283:285} 才待命`,()=>{
  const {g,d,go,finish}=sortie('air');
  go(80,D); go(130,W); go(1,E); go(1,G);
  const safe=go(6,W), last=go(3,W);
  go(7,W); go(1,close?E:{});
  assert.equal(g.tick,229);
  assert.equal(g.doors.front,!close);
  assert.equal(clinicPass(last,last,g.doors),!close);
  assert.ok(Math.abs(safe.z-5.4)<1e-8 && Math.abs(last.z-5.1)<1e-8);
  go(16,W); go(1,G);
  assert.equal(g.tick,246);
  go(close?36:38);
  assert.equal(d.phase,'back');
  finish(close?safe:last);
  assert.equal(g.tick,close?283:285);
  go(1,H);
  assert.equal(d.left,1);
  assert.equal(d.phase,'ready');
  assert.equal(g.clueAt,0);
});

test('实走各入口：贴门才起飞，关闭正门、后门或店门后能回到待机时走过的脚印',()=>{
  for(const mode of [false,true,'air','district'] as const)for(const gate of ['front','rear','shop'] as const) {
    if(gate==='shop' && mode!=='district')continue;
    const {g,go,finish}=sortie(mode);
    if(gate==='shop') {
      go(100,D); go(45,W); go(140,D); go(15,W);
    } else if(gate==='rear') {
      if(g.air){go(80,D); go(85,W);}
      go(90,D); go(165,W); go(60,A);
    } else {
      if(g.air)go(80,D);
      go(g.air?130:45,W);
    }
    const enter=gate==='rear'?S:W;
    go(1,E);
    assert.ok(g.doors[gate]);
    const safe=go(6,enter), launch=go(3,enter);
    go(1,gate==='rear'?H:G); go(7,enter); go(1,E);
    assert.equal(g.doors[gate],false);
    assert.ok(!clinicPass(launch,launch,g.doors));
    go(1,G);
    finish(safe);
  }
});

test('实走地面队尾：最后一拍切换门态仍改用当步合法点，出门则改追新脚印',()=>{
  for(const change of ['open','close','move']) {
    const {g,d,go,finish}=sortie(true);
    go(45,W); go(1,E);
    const safe=go(6,W);
    go(3,W); go(1,G);
    // 地面与空运起点不同，逐步保留真实末点，不把 z≈5 的浮点值取整。
    let last={...g.at};
    for(let i=0;i<7;i++) {
      const at=go(1,W);
      if(clinicLight(at,g.doors)!=='inside')last=at;
    }
    go(1,change==='close'?{}:E); go(1,G);
    if(change==='move') {
      go(1,E); go(16,S);
      finish(go(10,A));
    } else {
      go(57);
      assert.equal(d.phase,'back');
      assert.ok(Math.abs(d.at.z-5.5)<1e-8);
      go(1,E);
      assert.equal(g.doors.front,change==='open');
      finish(change==='open'?last:safe);
    }
  }
});

test('独立试算无门态仍按旧射线；有门态按脚印与当时场地边界，不误扩东街或河堤',()=>{
  const ground={front:false,rear:false}, air={...ground,apron:true}, district={...air,shop:false};
  const pilot={x:0,z:5.25};
  const d=createDrone();
  stepDrone(d,{pilot,send:clinicPoints.north});
  stepDrone(d,{pilot:clinicPoints.bedside,recall:true});
  for(let i=0;i<160 && d.phase==='back';i++)stepDrone(d,{pilot:clinicPoints.bedside});
  assert.equal(d.phase,'ready');
  assert.deepEqual(d.at,pilot);
  for(const [doors,at,allowed] of [[ground,pilot,false], [ground,apronPoints.landing,false],
    [air,apronPoints.landing,true], [air,shopPoints.outside,false], [district,shopPoints.outside,true]] as const) {
    const drone=createDrone();
    stepDrone(drone,{pilot:at,send:clinicPoints.north,doors});
    assert.equal(drone.left,allowed?1:2);
  }
});

test('独立飞行对照：关门不改变出航、悬停声音、窗讯与自动返航时刻，只改最后落点',()=>{
  for(const send of [clinicPoints.north,clinicPoints.porch]) {
    const d=createDrone(), baseline=createDrone();
    const doors:Doors={front:true,rear:false};
    const arrived=send===clinicPoints.north?99:59;
    for(let i=0;i<=arrived+150;i++) {
      if(i===16)doors.front=false;
      const input={pilot:{x:0,z:6-Math.min(i,16)/10},send:i===0?send:undefined};
      const event=stepDrone(d,{...input,doors});
      assert.deepEqual(event,stepDrone(baseline,input));
      assert.equal(!!event.arrived,i===arrived);
      assert.equal(!!event.clue,i===arrived+60);
      assert.equal(d.phase==='back',i===arrived+150);
    }
    for(let i=0;i<180 && d.phase==='back';i++) {
      const event=stepDrone(d,{pilot:clinicPoints.bedside,doors});
      assert.equal(event.sound,undefined);
      assert.equal(event.clue,undefined);
    }
    assert.equal(d.phase,'ready');
    assert.deepEqual(d.at,{x:0,z:5.4});
    assert.equal(d.left,1);
  }
});
