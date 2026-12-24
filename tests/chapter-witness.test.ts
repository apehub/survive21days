import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration} from '../src/chapter/airlift';
import {dayLimit} from '../src/chapter/mission';
import {walker} from '../src/chapter/pursuit';

const E={interact:true},D={dx:1},A={dx:-1},W={dz:-1},S={dz:1};
const line='俞平：“我在门边等你。里面还有人。”';
const lobby={x:-1.7,z:3.35},hatch={x:4.98,z:20};
function start(){
  const g=new ClinicRun('foot','air');g.step({skipDrop:true});return g;
}
function walk(g:ClinicRun,n:number,key:Input={}){for(let i=0;i<n;i++)g.step(key);}
function contact(g:ClinicRun){g.at={...lobby};g.step(E);assert.ok(g.convoy.log.yu.joined);}
function attack(g:ClinicRun,x:number,z:number){
  const foe=walker({x,z});foe.alert.arousal=90;g.enemies=[foe];
}
function actions(g:ClinicRun,base:string,clinic=base,heli=base){
  const before=structuredClone(g);
  assert.equal(g.actionFor('clinic'),clinic);assert.equal(g.actionFor('heli'),heli);
  assert.equal(g.actionFor(),base);assert.equal(g.action,base);
  assert.deepEqual(structuredClone(g),before);
}
const entrance='WASD 移动　靠近入口按 E',back='返回诊所 · 靠近入口',out='前往河堤 · 西侧踏板';
const inside='前厅 · 从左侧缺口深入',review='E  核对登机名单 · 决定是否离场';

test('未接应就没有证词：北窗疑点、开后门、进入内间、目击俞平及远程指令都不等于谈话',()=>{
  const g=start();g.enemies=[];assert.equal(g.yuReport,undefined);
  g.step({drone:'north'});walk(g,192);assert.match(g.clue,/北窗/);assert.equal(g.yuReport,undefined);
  g.at={x:3,z:-6};g.step(E);assert.ok(g.doors.rear);walk(g,20,S);
  assert.ok(g.explored.ward && !g.seen && !g.convoy.people[1].seen);
  g.at={...lobby};g.step();assert.equal(g.pendingContact?.id,'yu');
  g.step({orders:[{kind:'move',ids:['yu'],to:g.objective}]});
  assert.equal(g.convoy.log.yu.joined,0);assert.equal(g.yuReport,undefined);
  g.step(E);assert.deepEqual(g.yuReport,{tick:g.tick,place:'前厅',line,corroborated:false});
});

test('实走 263 步接应，536 核对只登俞平；折返 792 步只目击张伯即有印证，旧快照不回写',()=>{
  const g=start(),[yu,shen]=g.convoy.people;
  walk(g,80,D);walk(g,130,W);g.step(E);walk(g,32,W);walk(g,19,A);
  assert.ok(yu.seen && !yu.joined);assert.equal(g.yuReport,undefined);g.step(E);
  const original=g.yuReport,expected={tick:263,place:'前厅',line,corroborated:false};
  assert.equal(g.notice?.text,line);assert.deepEqual(original,expected);assert.ok(Object.isFrozen(original));
  actions(g,inside,inside,out);
  g.step({orders:[{kind:'move',ids:['yu'],to:g.objective}]});walk(g,30);
  walk(g,19,D);walk(g,22,S);actions(g,'E  关正门');
  walk(g,50,S);actions(g,entrance,back,out);
  walk(g,100,S);walk(g,50,D);actions(g,review);g.step(E);
  assert.ok(g.air!.review && yu.arrived);assert.deepEqual(g.air!.boarded.map(p=>p.id),['yu']);
  walk(g,60,W);assert.equal(g.tick,536);assert.deepEqual(g.yuReport,expected);
  assert.equal(g.departureCheck!.unverified,true);assert.equal(g.air!.evacuated,0);
  actions(g,review);g.step({departure:'cancel'});actions(g,review);
  walk(g,10,A);assert.equal(g.tick,546);actions(g,'靠近西侧踏板',back);
  walk(g,40,A);walk(g,172,W);walk(g,19,A);walk(g,14,W);
  assert.ok(!g.seen && !shen.seen);assert.deepEqual(g.yuReport,expected);g.step(W);
  assert.equal(g.tick,792);assert.ok(g.seen && !shen.seen && g.departureCheck!.unverified);
  actions(g,'靠近伤员 · E 背起');
  const seen=g.yuReport;assert.deepEqual(seen,{...expected,corroborated:true});
  assert.ok(Object.isFrozen(seen));assert.deepEqual(original,expected);
  g.step(W);assert.ok(shen.seen && !shen.joined && !g.departureCheck!.unverified);
  assert.deepEqual(g.yuReport,seen);assert.equal(g.convoy.lampRecord.witness,'');
});

test('单独目击沈岚或张伯可先于接应；不需另一个人的姓名、接应、存活或票据',()=>{
  for(const shenOnly of [true,false]){
    const g=start();g.enemies=[];const [,shen]=g.convoy.people;
    g.at={x:-5.2,z:shenOnly?1.6:2.9};g.step();
    assert.deepEqual([shen.seen,g.seen],[shenOnly,!shenOnly]);assert.equal(g.yuReport,undefined);
    contact(g);assert.ok(g.departureCheck!.unverified && !shen.joined && !g.air!.passengerCount);
    const expected={tick:2,place:'前厅',line,corroborated:true};assert.deepEqual(g.yuReport,expected);
    if(shenOnly){
      shen.at={x:-.7,z:3.35};shen.hp=1;attack(g,.05,3.35);g.step(E);
      assert.equal(shen.hp,0);assert.ok(!g.seen && g.convoy.lampRecord.witness);
      assert.deepEqual(g.yuReport,expected);
    }
  }
});

test('记录居民所在区域而非战士位置；同拍通知被受击或倒下覆盖仍能回看原话',()=>{
  const place=start();place.enemies=[];place.at={x:0,z:12.5};place.convoy.people[0].at={x:0,z:11.6};
  place.step(E);assert.deepEqual(place.yuReport,{tick:1,place:'南街',line,corroborated:false});
  for(const lethal of [false,true]){
    const g=start(),[yu]=g.convoy.people;
    if(lethal)yu.hp=1;
    attack(g,lethal?-3.4:-1,3.35);contact(g);
    assert.match(g.notice!.text,lethal?/俞平.*倒下/:/遭到攻击/);
    assert.equal(g.departureCheck!.outside,lethal?0:1);
    assert.deepEqual(g.yuReport,{tick:1,place:'前厅',line,corroborated:false});
  }
});

test('接应、登机、飞离是不同事实；日落与确认同拍回传保留待查原话，不伪造其他目击',()=>{
  for(const end of ['departed','sunset','recall']){
    const g=start();g.enemies=[];contact(g);const expected={tick:1,place:'前厅',line,corroborated:false};
    g.at={x:2,z:18};g.convoy.people[0].at={x:4.1,z:20};
    g.step({orders:[{kind:'move',ids:['yu'],to:g.objective}]});walk(g,20);
    g.at={...hatch};g.step(E);assert.ok(g.air!.review);assert.deepEqual(g.air!.boarded.map(p=>p.id),['yu']);
    assert.deepEqual(g.yuReport,expected);assert.equal(g.air!.evacuated,0);assert.equal(g.canFileYuReport,false);
    if(end==='sunset')g.tick=dayLimit-duration;
    if(end==='recall'){g.hp=1;attack(g,4.2,20);}
    g.step({departure:'confirm'});
    for(let i=1;i<duration;i++){
      assert.equal(g.air!.evacuated,0);assert.equal(g.canFileYuReport,false);g.step();
    }
    assert.equal(g.end,end);assert.equal(g.air!.evacuated,end==='departed'?1:0);
    assert.equal(g.canFileYuReport,end==='departed');
    assert.deepEqual(g.yuReport,expected);assert.equal(g.convoy.lampRecord.reply,'');
  }
  const retry=start();assert.equal(retry.yuReport,undefined);assert.equal(retry.canFileYuReport,false);
});

test('同为空载真实飞离：仅目击或已经印证不可留报，接应后未登机或俞平倒下仍可留待查原话',()=>{
  for(const mode of ['seen','waiting','down','shen','zhang']){
    const g=start();g.enemies=[];g.at={...lobby};g.step();
    if(mode!=='seen')g.step(E);
    if(mode==='down'){
      g.convoy.people[0].hp=1;attack(g,-3.4,3.35);g.step();g.enemies=[];
      assert.equal(g.convoy.people[0].hp,0);
    }
    if(mode==='shen' || mode==='zhang'){
      g.at={x:-5.2,z:mode==='shen'?1.6:2.9};g.step();
      assert.ok(g.yuReport?.corroborated && g.departureCheck!.unverified);
    }
    assert.equal(g.canFileYuReport,false);
    g.at={...hatch};g.step(E);g.step({departure:'confirm'});walk(g,duration-1);
    assert.equal(g.end,'departed');assert.equal(g.air!.passengerCount,0);
    assert.equal(g.canFileYuReport,mode==='waiting' || mode==='down',mode);
  }
});

test('手选只覆盖待查口述的空闲方向，正后门、接应、搬运和交机仍按实际按键提示',()=>{
  const g=start();g.enemies=[];actions(g,entrance);
  g.at={...lobby};g.step();actions(g,'E  接应俞平 · 先原地等候');g.step(E);
  for(const [name,at] of [['正门',{x:0,z:6}],['后门',{x:3,z:-6}]] as const){
    g.at={...at};g.step();
    for(const verb of ['开','关']){
      assert.equal(g.yuReport?.corroborated,false);actions(g,`E  ${verb}${name}`);g.step(E);
    }
  }
  g.at={x:1.6,z:-1.3};g.step();actions(g,'E  接应沈岚 · 先原地等候');g.step(E);
  g.at={x:3.2,z:-.8};g.step();actions(g,'E  背起张伯 · 切换手枪');g.step(E);
  actions(g,'F  放下伤员 · 负重步伐会惊动近处');
  g.at={...hatch};g.step();actions(g,'E  将张伯交给机组');
});

test('仅目击俞平、已有任一印证或不在行动时，传入方向也保持默认提示',()=>{
  actions(new ClinicRun('foot','air'),'空格  跳过空投 · 落地后开始计时');
  for(const mode of ['seen','shen','zhang','sunset','flight']){
    const g=start();g.enemies=[];g.at={...lobby};g.step();
    if(mode!=='seen')g.step(E);
    if(mode==='shen' || mode==='zhang'){
      g.at={x:-5.2,z:mode==='shen'?1.6:2.9};g.step();
      assert.ok(g.yuReport?.corroborated && g.departureCheck!.unverified);
    }
    if(mode==='flight'){
      g.at={...hatch};g.step(E);g.step({departure:'confirm'});
      actions(g,'舱门已锁 · 正在飞离');continue;
    }
    if(mode==='sunset')g.tick=dayLimit-1;
    g.at={x:0,z:10};g.step();actions(g,mode==='zhang'?'靠近伤员 · E 背起':entrance);
    if(mode!=='sunset'){g.at={x:4,z:20};g.step();actions(g,'靠近西侧踏板');}
  }
});

test('地面模式保留原台词但无空运证词，空运核对字段不扩充',()=>{
  const ground=new ClinicRun('foot',true);ground.enemies=[];contact(ground);
  assert.equal(ground.notice?.text,line);assert.equal(ground.yuReport,undefined);
  assert.equal(ground.canFileYuReport,false);actions(ground,inside);
  const g=start();contact(g);
  assert.deepEqual(Object.keys(g.departureCheck!).sort(),
    ['boarded','canFinish','carry','direct','meet','outside','remainingTicks','unverified','waiting']);
});
