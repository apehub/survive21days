import assert from 'node:assert/strict';
import test from 'node:test';
import {clinicLight,clinicPass,clinicSight,type Point} from '../src/chapter/clinic';
import {ClinicRun,type Input} from '../src/chapter/field';

type Mode=false|true|'air'|'district';
type Gate='front'|'rear';
const near=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)<1e-8;

// 只经 step 操作。独立记录战士实际经过的室外脚印，不能用无人机的回收缓存推导期望。
function approach(mode:Mode,gate:Gate){
  const g=new ClinicRun('foot',mode),d=g.drone,front=gate==='front',sign=front?1:-1;
  const outward=front?'north':'porch',other=front?'porch':'north';
  const prints:Point[]=[];
  let launches=0;
  if(g.air)g.step({skipDrop:true});
  assert.equal(g.tick,0);
  assert.deepEqual(g.at,g.air?{x:-8,z:19}:{x:0,z:10.5});
  assert.deepEqual([d.phase,d.height,d.left],['ready',0,2]);
  function step(input:Input={}){
    const before={...d.at},height=d.height,phase=d.phase,tick=g.tick;
    g.step(input);
    assert.equal(g.tick,tick+1);
    assert.equal(g.end,undefined);
    assert.equal(g.drone,d);
    assert.ok(clinicPass(g.at,g.at,g.doors));
    if(clinicLight(g.at,g.doors)!=='inside')prints.push({...g.at});
    if(phase==='ready' && d.phase==='out'){
      launches++;
      assert.ok(input.drone && near(g.at,d.at));
      assert.equal(d.target,input.drone);
      assert.equal(d.height,1.8);
    }else if(phase!=='ready'){
      const travel=Math.hypot(before.x-d.at.x,before.z-d.at.z);
      assert.ok(travel<=10/30+1e-8,`第 ${g.tick} 步机体瞬移`);
      if(height<=1.8 && d.height<=1.8){
        assert.ok(travel<=6/30+1e-8);
        assert.ok(clinicSight(before,d.at,g.doors),`第 ${g.tick} 步低空穿墙`);
      }
      if(d.phase==='ready')assert.equal(phase,'back');
    }
    assert.equal(d.left,2-launches);
    assert.equal(d.scanTicks,0);
    assert.equal(g.clue,'');
    assert.equal(g.clueAt,0);
    assert.equal(g.porchReport,undefined);
    assert.doesNotMatch(g.notice?.text??'',/正在观察|灯光晃动|暗影|疑似有人/);
  }
  function go(n:number,input:Input={}){for(let i=0;i<n;i++)step(input);}
  const enter=(n:number)=>go(n,{dz:-sign}),leave=(n:number)=>go(n,{dz:sign});
  function toggle(open:boolean){
    assert.equal(g.nearDoor,gate);
    assert.equal(g.doors[gate],!open);
    step({interact:true});
    assert.equal(g.doors[gate],open,`${gate} 未实际${open?'打开':'关闭'}`);
    assert.equal(g.doors[front?'rear':'front'],false);
  }
  function launch(target:NonNullable<Input['drone']>=outward){
    assert.equal(d.phase,'ready');
    const left=d.left;
    step({drone:target});
    assert.deepEqual([d.phase,d.target,d.left],['out',target,left-1]);
  }
  function recall(){
    assert.equal(d.phase,'out');
    const target=d.target;
    step({drone:outward});
    assert.equal(d.phase,'back');
    assert.equal(d.target,target);
  }
  function recover(expected:Point){
    assert.equal(d.phase,'back');
    const start=g.tick;
    while(d.height>0 && g.tick-start<120){
      assert.equal(d.phase,'back');
      step();
    }
    assert.deepEqual([d.phase,d.height],['ready',0]);
    // 对已走过的位置倒序重算，开门时不提前抛弃最靠门的脚印。
    const latest=[...prints].reverse().find(p=>clinicPass(p,p,g.doors));
    assert.deepEqual(latest,expected);
    assert.deepEqual(d.at,expected,`第 ${g.tick} 步没有回到最近可站室外脚印`);
    assert.ok(clinicPass(d.at,d.at,g.doors));
    assert.notEqual(clinicLight(d.at,g.doors),'inside');
  }
  if(g.air){go(80,{dx:1});go(85,{dz:-1});}
  if(front)go(45,{dz:-1});
  else{go(90,{dx:1});go(165,{dz:-1});go(60,{dx:-1});}
  assert.ok(near(g.at,{x:front?0:3,z:sign*6}));
  assert.equal(g.tick,(g.air?165:0)+(front?45:315));
  toggle(true);
  function cross(late=false){
    if(!late)launch();
    enter(6);
    const safe={...g.at};
    assert.ok(near(safe,{x:front?0:3,z:sign*5.4}));
    enter(3);
    if(late)launch(); // 直到 z≈±5.1 才起飞，安全脚印只可能来自待机期间。
    enter(7);
    const last=prints.at(-1)!;
    assert.ok(near(g.at,{x:front?0:3,z:sign*4.4}));
    assert.equal(clinicLight(g.at,g.doors),'inside');
    // 从地面出生点连续减 0.1 得到 5.0000000000000195，不把它四舍五入成室内。
    assert.ok(sign*last.z>5 && sign*last.z<5.11);
    assert.ok(clinicPass(last,last,g.doors));
    const closed={...g.doors,[gate]:false};
    assert.ok(clinicPass(safe,safe,closed));
    assert.ok(clinicSight(last,last,closed) && !clinicPass(last,last,closed));
    return {safe,last};
  }
  return {g,d,front,other,step,go,enter,leave,toggle,launch,recall,recover,cross} as const;
}

for(const mode of [false,true,'air','district'] as const)for(const gate of ['front','rear'] as const){
  const label=`${mode} · ${gate==='front'?'正门':'后门'}`;
  for(const closed of [false,true])test(`${label} · ${closed?'闭门回退到真实净空点':'敞门保留最后室外点'}，室内再按不扣费`,()=>{
    const {g,d,front,other,step,enter,toggle,recall,recover,cross}=approach(mode,gate);
    const {safe,last}=cross();
    if(closed)toggle(false);else step();
    if(front && g.air)assert.equal(g.tick,229);
    enter(front?16:6);
    recall();
    if(front && g.air)assert.equal(g.tick,246);
    assert.equal(g.doors[gate],!closed);
    recover(closed?safe:last);
    if(front && g.air){
      assert.equal(g.tick,closed?283:285); // recover 逐步断言前一拍仍返航。
      assert.match(g.notice?.text??'',/^俞平 · 前厅发现一名居民/);
    }
    const at={...d.at};
    step({drone:other});
    assert.deepEqual([d.phase,d.left,d.at],['ready',1,at]);
    assert.equal(g.notice?.text,'室内无法放飞 · 移至屋外');
  });

  test(`${label} · 留在门内，返航低空重开后恢复原末点`,()=>{
    const {g,d,go,toggle,recall,recover,cross}=approach(mode,gate);
    const {last}=cross(),inside={...g.at};
    toggle(false);go(16);recall();go(31);
    assert.deepEqual(g.at,inside);
    assert.equal(d.phase,'back');
    assert.equal(d.height,1.8);
    assert.ok(!clinicPass(last,last,g.doors));
    toggle(true);
    assert.equal(d.phase,'back');
    assert.ok(clinicPass(last,last,g.doors));
    recover(last);
    assert.equal(g.doors[gate],true);
    assert.deepEqual(g.at,inside);
    assert.equal(d.left,1);
  });

  test(`${label} · 门边才起飞，返航后再关门仍找得到待机脚印`,()=>{
    const {g,d,go,step,toggle,recall,recover,cross,other}=approach(mode,gate);
    const {safe}=cross(true);
    recall();go(12);
    toggle(false);
    assert.equal(d.phase,'back');
    const target=d.target;
    step({drone:other}); // 重复召回不能重新扣费、改目标或产生抵近记录。
    assert.deepEqual([d.phase,d.target,d.left],['back',target,1]);
    recover(safe);
    assert.equal(g.doors[gate],false);
  });

  test(`${label} · 返航出屋换点，第二架次在新位置起飞，用尽后禁止第三次`,()=>{
    const {g,d,go,step,leave,toggle,launch,recall,recover,cross,other}=approach(mode,gate);
    const {last}=cross(true);
    toggle(false);recall();go(18);toggle(true);
    leave(16);go(12,{dx:-1});
    assert.equal(d.phase,'back');
    const moved={...g.at};
    assert.ok(Math.abs(moved.x-last.x+1.2)<1e-8 && Math.abs(Math.abs(moved.z)-6)<1e-8);
    recover(moved);
    assert.equal(d.left,1);
    launch(other);
    assert.deepEqual(d.at,moved);
    step();recall();step({drone:other});
    assert.deepEqual([d.phase,d.target,d.left],['back',other,0]);
    recover(moved);
    go(100);step({drone:other});
    assert.deepEqual([d.phase,d.height,d.left,d.at],['ready',0,0,moved]);
    assert.equal(g.notice?.text,'蜂鸟架次已用尽。');
  });
}
