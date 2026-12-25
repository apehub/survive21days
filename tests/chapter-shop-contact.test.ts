import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun,type Input} from '../src/chapter/field';
import {clinicPass,gateMask,inShop,shopPoints} from '../src/chapter/clinic';
import {duration,onStep} from '../src/chapter/airlift';
import {distance,walker} from '../src/chapter/pursuit';
import {dayLimit} from '../src/chapter/mission';
import type {Directive} from '../src/chapter/escort';

const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};
const line='齐越：“卷帘门卡住了。我从侧门走，你先过。”';
function start(){
  const g=new ClinicRun('foot','district');g.step({skipDrop:true});return g;
}
function send(g:ClinicRun):Directive {return {kind:'move',ids:['qi'],to:g.objective};}
function walk(g:ClinicRun,n:number,key:Input={}){
  for(let i=0;i<n;i++){
    const before=g.at;
    g.step(key);
    if(key.dx || key.dz)assert.ok(g.moving && clinicPass(before,g.at,g.doors),`战士第 ${g.tick} 步受阻`);
  }
}
function contact(g:ClinicRun){
  g.at={x:18.5,z:7.5};g.step(E);
  assert.equal(g.notice?.text,line);assert.ok(g.convoy.log.qi?.joined);
}

test('店面只在同局空运中启用，旧模式不生成第三人、侧门或日志',()=>{
  for(const crew of [false,true,'air'] as const){
    const g=new ClinicRun('foot',crew);
    assert.deepEqual(g.convoy.people.map(p=>p.id),crew?['yu','shen']:[]);
    assert.equal(g.air!==undefined,crew==='air');assert.equal(g.doors.shop,undefined);
    assert.equal(g.convoy.log.qi,undefined);assert.equal(clinicPass(shopPoints.outside,shopPoints.outside,g.doors),false);
  }
  const g=start(),qi=g.convoy.people[2];
  assert.deepEqual(g.doors,{front:false,rear:false,apron:true,shop:false});
  assert.ok(g.air!.ready && !g.tick && g.enemies.length===4);
  assert.deepEqual([qi.id,qi.name,qi.hp,qi.at],['qi','齐越',80,shopPoints.qi]);
  assert.notEqual(qi.at,shopPoints.qi);assert.notEqual(qi.at,start().convoy.people[2].at);
  assert.deepEqual(g.ledger,['其余线索未核实']);assert.deepEqual(g.convoy.debrief(),[]);
});

test('实走货架西端，仅目击不能下令；接应后等候，单派从侧门步行到真实踏板',()=>{
  const g=start(),c=g.convoy,qi=c.people[2],air=g.air!,order=send(g);
  walk(g,80,D);walk(g,60,W);walk(g,160,D);
  assert.ok(distance(g.at,shopPoints.outside)<1e-8);assert.equal(g.action,'E  开侧门');
  g.step(E);assert.equal(g.action,'E  关侧门');assert.ok(!qi.seen && !g.visible(qi.at));
  assert.doesNotMatch(JSON.stringify([g.ledger,g.departureCheck,g.notice,c.debrief()]),/齐越|汽修店|安保/);
  walk(g,55,W);assert.ok(qi.seen && !qi.joined && !g.pendingContact);
  assert.deepEqual(g.departureCheck!.meet,[{name:'齐越',place:'汽修店'}]);
  assert.match(g.ledger.join(),/齐越 · 目击，未接应 \/ 汽修店/);
  assert.match(c.preview(order,g),/只能指挥/);g.step({orders:[order]});
  assert.equal(qi.order,'hold');assert.equal(g.departureCheck!.outside,0);
  walk(g,24,D);assert.equal(g.action,'E  接应齐越 · 先原地等候');g.step(E);
  assert.equal(g.notice?.text,line);assert.equal(c.log.qi!.joined,g.tick);
  walk(g,10);assert.deepEqual(qi.at,shopPoints.qi);assert.equal(qi.order,'hold');
  assert.deepEqual(g.explored,{lobby:false,ward:false});assert.equal(g.yuReport,undefined);
  assert.deepEqual(c.lampRecord,{witness:'',reply:''});assert.deepEqual(g.departureCheck!.direct,['齐越']);
  assert.equal(c.preview(order,g),'');
  let side=false,queued=false;
  for(let i=0;i<450 && !qi.arrived;i++){
    const before=qi.at;g.step(i?{}:{orders:[order]});
    assert.ok(clinicPass(before,qi.at,g.doors) && distance(before,qi.at)<=2.6/30+1e-8);
    if(inShop(qi.at))assert.equal(c.log.qi!.exit,0);
    else if(!side){side=true;assert.ok(Math.abs(qi.at.x-16)<.55);assert.equal(c.log.qi!.exit,g.tick);}
    if(air.queued('qi')){queued=true;assert.equal(g.departureCheck!.waiting,1);}
  }
  assert.ok(side && queued && qi.arrived && onStep(qi.at,g.doors));
  assert.deepEqual(air.boarded,[{id:'qi',tick:g.tick}]);assert.equal(c.log.qi!.arrived,g.tick);
  assert.equal(air.evacuated,0);assert.equal(g.departureCheck!.outside,0);
  assert.match(g.ledger.join(),/齐越 · 已登机，待确认/);
});

test('侧门变化使通路和无路缓存同时失效，原指令保留；门槛有人不能关门',()=>{
  const g=start(),qi=g.convoy.people[2],order=send(g);
  g.enemies=[];contact(g);g.at={...shopPoints.outside};
  assert.match(g.convoy.preview(order,g),/开门/);g.step(E);g.step({orders:[order]});
  assert.ok(qi.moving && qi.route?.path.length);assert.equal(qi.route.gates,gateMask(g.doors));
  const at={...qi.at};g.step(E);assert.equal(g.doors.shop,false);
  const blocked=qi.route;assert.equal(blocked.gates,gateMask(g.doors));assert.deepEqual(blocked.path,[]);
  walk(g,10);assert.equal(qi.route,blocked);assert.deepEqual(qi.at,at);
  assert.match(qi.status,/受阻.*开门/);assert.equal(qi.order,'move');
  g.step(E);assert.ok(g.doors.shop && qi.moving);assert.notEqual(qi.route,blocked);
  for(let i=0;i<160 && Math.abs(qi.at.z-shopPoints.side.z)>.4;i++)g.step();
  assert.ok(Math.abs(qi.at.z-shopPoints.side.z)<=.4);g.step(E);
  assert.ok(g.doors.shop);assert.match(g.notice!.text,/让出门槛/);
  g.at={x:20,z:14};walk(g,260);assert.ok(qi.arrived);
});

test('侧门闭合检查所有在场脚印：自己、放下的伤员、感染者都不能被门挤穿',()=>{
  for(const body of ['hero','patient','enemy']){
    const g=start();g.enemies=[];g.at={...shopPoints.outside};g.step(E);
    if(body==='hero')walk(g,11,W);
    else if(body==='patient'){g.patient={...shopPoints.side};g.onBed=false;g.seen=true;g.at.z=13.2;}
    else g.enemies=[walker(shopPoints.side)];
    assert.equal(g.action,'E  关侧门');g.step(E);
    assert.equal(g.doors.shop,true);assert.match(g.notice!.text,/让出门槛/);
  }
});

test('侧门只有一人通过，三人共用目标时各走各的落点',()=>{
  const g=start(),[yu,shen,qi]=g.convoy.people;g.enemies=[];g.doors.shop=true;g.at={x:19,z:14};
  yu.at={x:15.58,z:11.2};qi.at={x:16.42,z:11.2};shen.at={x:16,z:10};
  for(const p of g.convoy.people)p.seen=p.joined=true;
  const to={x:16,z:16},order:Directive={kind:'move',ids:['yu','shen','qi'],to};
  assert.equal(g.convoy.preview(order,g),'');g.step({orders:[order]});
  assert.equal(qi.status,'排队过门');
  const slots=g.convoy.people.map(p=>p.slot!);
  for(let i=0;i<120;i++){
    const atDoor=g.convoy.people.filter(p=>Math.abs(p.at.z-shopPoints.side.z)<.64);
    assert.ok(atDoor.length<=1);
    g.step();
  }
  assert.equal(new Set(slots.map(p=>`${p.x},${p.z}`)).size,3);
  for(const p of g.convoy.people)assert.ok(p.at.z>12 && p.order==='hold' && distance(p.at,to)<1);
});

test('负重开侧门、店内接应与放下：无店内放飞、不放门槛、不串诊所证据',()=>{
  const g=start();g.enemies=[];
  g.at={x:3.2,z:-.8};g.step(E);assert.ok(g.carrying);
  g.at={...shopPoints.outside};g.step();assert.match(g.action,/开侧门 · 负重/);
  g.step(E);assert.ok(g.doors.shop && g.carrying);assert.match(g.action,/关侧门 · 负重/);
  walk(g,82,W);walk(g,38,D);assert.equal(g.action,'E  接应齐越 · 先原地等候');
  g.step(E);assert.equal(g.notice?.text,line);assert.ok(g.carrying && g.convoy.log.qi?.joined);
  assert.match(g.ledger.join(),/张伯 · 已接应，未登机 \/ 汽修店/);
  assert.equal(g.yuReport,undefined);assert.equal(g.convoy.lampRecord.witness,'');
  g.step({drone:'porch'});assert.equal(g.drone.phase,'ready');assert.equal(g.drone.left,2);
  g.step({lower:true});assert.ok(!g.carrying && inShop(g.patient));
  assert.match(g.ledger.join(),/张伯 · 已接应，未登机 \/ 汽修店/);g.step(E);assert.ok(g.carrying);
  g.at={...shopPoints.outside};g.step({lower:true,aim:shopPoints.side});
  assert.ok(!g.carrying && distance(g.patient,shopPoints.side)>=.78);
  assert.match(g.ledger.join(),/张伯 · 已接应，未登机 \/ 东街/);
});

test('在东街放飞仍只查诊所，战士入店后召回保留室外回收点和剩余架次',()=>{
  const g=start();g.enemies=[];g.at={...shopPoints.outside};g.step(E);
  g.step({drone:'north'});assert.equal(g.drone.target,'north');assert.equal(g.drone.left,1);
  walk(g,55,W);const home={...g.drone.home};assert.ok(!inShop(home) && home.x===16 && home.z>12);
  g.step({drone:'porch'});walk(g,220);assert.equal(g.drone.phase,'ready');
  assert.deepEqual(g.drone.at,home);assert.equal(g.drone.left,1);assert.equal(g.clueAt,0);
  assert.deepEqual(g.explored,{lobby:false,ward:false});
});

test('接俞平后目击并接应齐越，原口述仍待查，诊所内间和两灯均无新证据',()=>{
  const g=start();g.enemies=[];g.at={x:-1.7,z:3.35};g.step(E);
  const report=g.yuReport;assert.equal(report?.corroborated,false);
  contact(g);assert.deepEqual(g.yuReport,report);assert.equal(g.explored.ward,false);
  assert.deepEqual(g.convoy.lampRecord,{witness:'',reply:''});assert.equal(g.convoy.log.shen.joined,0);
  assert.deepEqual(g.departureCheck!.direct,['俞平','齐越']);assert.equal(g.departureCheck!.outside,2);
  assert.deepEqual(g.convoy.debrief().map(x=>x.slice(0,2)),['俞平','齐越']);
});

function firstReview(){
  const g=start();walk(g,80,D);walk(g,130,W);g.step(E);walk(g,32,W);walk(g,19,A);g.step(E);
  walk(g,41,W);walk(g,35,D);g.step(E);walk(g,11,D);g.step(E);
  g.step({orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]});
  walk(g,69,A);walk(g,62,S);walk(g,28,D);walk(g,40,S);walk(g,15,D);walk(g,218,S);walk(g,60,D);
  g.step(E);g.step(E);assert.ok(g.air!.review && g.tick===847);
  assert.deepEqual(g.air!.boarded,[{id:'yu',tick:577},{id:'shen',tick:621},{id:'zhang',tick:846}]);
  assert.ok(g.departureCheck!.unverified);assert.doesNotMatch(g.ledger.join(),/齐越/);
  return g;
}

test('同局实走：847 首核直接撤三，或保留原机三票折返接齐，关舱未飞离不计获救',()=>{
  for(const visit of [false,true]){
    const g=firstReview(),air=g.air!,tickets=air.boarded.slice(),{combat,drone,enemies,convoy}=g;
    const {aid,people}=convoy;
    if(visit){
      g.step({departure:'cancel'});walk(g,70,W);walk(g,110,D);g.step(E);
      walk(g,55,W);walk(g,24,D);g.step(E);assert.equal(g.notice?.text,line);
      assert.equal(g.departureCheck!.unverified,false);assert.deepEqual(g.departureCheck!.direct,['齐越']);
      walk(g,24,A);walk(g,55,S);walk(g,20,A);g.step({orders:[send(g)]});walk(g,90,A);walk(g,220);
      walk(g,70,S);g.step(E);assert.ok(air.review && people[2].arrived);
      assert.ok(g.air===air && g.combat===combat && g.drone===drone && g.enemies===enemies);
      assert.ok(g.convoy===convoy && convoy.people===people && convoy.aid===aid);
      tickets.forEach((ticket,i)=>assert.equal(air.boarded[i],ticket));
      assert.deepEqual(air.boarded[3],{id:'qi',tick:convoy.log.qi!.arrived});
    }
    const review=g.tick;assert.equal(g.departureCheck!.boarded,visit?4:3);
    g.step({departure:'confirm'});walk(g,duration-2);assert.equal(air.evacuated,0);
    assert.equal(convoy.lampRecord.reply,'');g.step();assert.equal(g.end,'departed');
    assert.equal(g.tick,review+duration);assert.equal(air.evacuated,visit?4:3);
    assert.ok(convoy.lampRecord.reply);if(visit)assert.match(g.ledger.join(),/齐越 · 已撤离/);
  }
});

test('踏板三人一起排队：关舱清空原队不补票；让路后依次登机，齐越不能替代张伯触发两灯',()=>{
  for(const leave of [true,false]){
    const g=start(),air=g.air!,c=g.convoy;g.enemies=[];
    g.at={x:-1.7,z:3.35};g.step(E);g.at={x:1.6,z:-1.3};g.step(E);contact(g);
    g.at={x:4.98,z:20};
    const [yu,shen,qi]=c.people;
    yu.at={x:4.15,z:20};shen.at={x:3.35,z:20};qi.at={x:3.35,z:20.8};
    g.step({orders:[{kind:'move',ids:['yu','shen','qi'],to:g.objective}]});walk(g,60);g.step(E);
    assert.ok(air.review && air.queued('qi'));assert.equal(g.departureCheck!.waiting,3);
    if(!leave){
      g.step({departure:'cancel'});walk(g,10,S);walk(g,80);walk(g,10,W);g.step(E);
      assert.deepEqual(air.boarded.map(t=>t.id),['yu','shen','qi']);
      for(let i=1;i<3;i++)assert.ok(air.boarded[i].tick-air.boarded[i-1].tick>=9);
    }
    g.step({departure:'confirm'});assert.equal(air.waiting,0);assert.equal(air.leader,undefined);
    assert.equal(g.departureCheck!.waiting,0);assert.doesNotMatch(g.ledger.join(),/排队中/);
    walk(g,duration-1);assert.equal(g.end,'departed');assert.equal(air.evacuated,leave?0:3);
    assert.ok(c.lampRecord.witness);assert.equal(c.lampRecord.reply,'');
  }
});

test('齐越排队中核对与取消保留原队，改令撤队，重新登机后升空压线不获救',()=>{
  const g=start(),air=g.air!,qi=g.convoy.people[2];g.enemies=[];contact(g);
  g.at={x:4.98,z:20};qi.at={x:4.15,z:20};g.step({orders:[send(g)]});g.step(E);
  assert.ok(air.review && air.queued('qi'));assert.equal(air.leader,'qi');
  assert.equal(g.departureCheck!.waiting,1);assert.match(g.ledger.join(),/齐越.*排队中/);
  g.step({departure:'cancel'});assert.ok(air.queued('qi'));
  g.step({orders:[{kind:'hold',ids:['qi']}]});assert.ok(!air.waiting && !qi.arrived);
  g.step({orders:[send(g)]});walk(g,10,S);walk(g,20);assert.ok(qi.arrived);
  walk(g,10,W);g.step(E);assert.ok(air.review);g.tick=dayLimit-duration;
  g.step({departure:'confirm'});walk(g,duration-1);
  assert.equal(g.end,'sunset');assert.equal(air.evacuated,0);assert.equal(air.boarded[0].id,'qi');
  assert.doesNotMatch(g.ledger.join(),/已撤离/);
});

test('第三位步行者能跟随和暂避，真实受击留险情；不成为医护新目标，倒下不再接令',()=>{
  const g=start(),c=g.convoy,[,shen,qi]=c.people;g.enemies=[];contact(g);
  g.at={x:16,z:7.5};g.step({orders:[{kind:'follow',ids:['qi']}]});assert.ok(qi.moving);
  walk(g,40);assert.ok(distance(qi.at,g.at)<=1.08 && qi.order==='follow');
  const enemy=walker({x:qi.at.x+.8,z:qi.at.z});enemy.alert.arousal=90;enemy.alert.level=3;
  g.enemies=[enemy];g.step();assert.ok(qi.evading && qi.hp<80 && g.hp===120);
  const hp=qi.hp;assert.deepEqual(c.incidents.map(p=>[p.who,p.kind,p.damage]),[['齐越','evade',0],['齐越','hit',80-hp]]);
  g.enemies=[];g.step({orders:[{kind:'hold',ids:['qi']}]});
  shen.at={x:qi.at.x,z:qi.at.z-.8};g.step(E);assert.ok(shen.joined);
  walk(g,60);assert.equal(qi.hp,hp);assert.deepEqual(c.careLog,[]);assert.equal(c.aid.packs,2);
  qi.hp=1;enemy.at={x:qi.at.x+.8,z:qi.at.z};enemy.cooldown=0;g.enemies=[enemy];g.step();
  assert.equal(qi.hp,0);assert.match(c.preview(send(g),g),/只能指挥/);
  assert.ok(!g.departureCheck!.direct.includes('齐越'));assert.match(g.ledger.join(),/齐越 · 倒下/);
  assert.equal(c.incidents.filter(e=>e.who==='齐越').length,2);
});
