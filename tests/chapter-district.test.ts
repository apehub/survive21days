import assert from 'node:assert/strict';
import test from 'node:test';
import {clinicLight,clinicPass,clinicPath,clinicSight,gateMask,inShop,shopPoints,thresholds,type Doors,type Point} from '../src/chapter/clinic';
import {createCombat,stepCombat} from '../src/chapter/combat';
import {command,createResidents,stepEscort,type Directive,type ResidentId} from '../src/chapter/escort';
import {ClinicRun,type Input} from '../src/chapter/field';
import {dayLimit} from '../src/chapter/mission';
import {distance,pursueGroup,walker} from '../src/chapter/pursuit';

const closed:Doors={front:false,rear:false,apron:true,shop:false},open={...closed,shop:true};
const outside={x:16,z:13},side={x:16,z:11.9},waiting={x:19.6,z:7.5};
const qiLine='齐越：“卷帘门卡住了。我从侧门走，你先过。”';
const shenLine='沈岚：“昨晚我举了两盏灯，怕你们只来接一个。”';
const reply='邻组侦察员：“收到。昨天只看清了第一盏。”';

// 实走用同一局的固定输入。每批都校验实际行动钟；空投、核对暂停及取消另算。
function sortie(){
  const g=new ClinicRun('foot','district'),air=g.air!;
  assert.deepEqual(g.doors,closed);
  assert.deepEqual(g.at,{x:-8,z:19});
  g.step({skipDrop:true});
  assert.equal(g.tick,0);
  assert.ok(air.ready);
  const qi=g.convoy.people[2];
  function go(n:number,input:Input={}){
    const tick=g.tick;
    for(let i=0;i<n;i++){
      const from={...g.at},before={...qi.at},speed=g.carrying?2:input.sprint?5:3;
      g.step(input);
      assert.equal(g.air,air);
      assert.equal(g.convoy.people[2],qi);
      assert.ok(distance(from,g.at)<=speed/30+1e-8 && clinicPass(from,g.at,g.doors));
      if(qi.joined)assert.ok(distance(before,qi.at)<=3.2/30+1e-8 && clinicPass(before,qi.at,g.doors));
    }
    assert.equal(g.tick,tick+n);
  }
  const order=(...ids:ResidentId[]):Directive=>({ids,kind:'move',to:g.objective});
  return {g,air,go,order,send:(...ids:ResidentId[])=>go(1,{orders:[order(...ids)]}),
    D:(n:number)=>go(n,{dx:1}),A:(n:number)=>go(n,{dx:-1}),
    S:(n:number)=>go(n,{dz:1}),W:(n:number)=>go(n,{dz:-1}),E:()=>go(1,{interact:true})};
}

test('旧三入口仍限东界 12，没有侧门、安保、额外队员或实名记录',()=>{
  for(const mode of [false,true,'air'] as const){
    const g=new ClinicRun('foot',mode);
    assert.equal(!!g.air,mode==='air');
    assert.equal(g.doors.shop,undefined);
    assert.equal(g.convoy.log.qi,undefined);
    assert.deepEqual(g.convoy.people.map(p=>p.id),mode?['yu','shen']:[]);
    if(g.air){
      g.step({skipDrop:true});
      for(let i=0;i<60;i++)g.step({dz:-1});
    }
    for(let i=0;i<240;i++)g.step({dx:1});
    assert.ok(g.at.x>11.5 && g.at.x<=11.65);
    assert.equal(g.nearDoor,undefined);
    assert.equal(clinicPass(g.at,outside,g.doors),false);
    assert.equal(clinicLight(waiting,g.doors),'sun');
    assert.doesNotMatch(g.ledger.join('')+g.action,/齐越|汽修店|安保/);
  }
});

test('接街无隐墙，只有扩展东界移动；门框区分身体半径与视线',()=>{
  assert.deepEqual(shopPoints.side,side);
  assert.deepEqual(shopPoints.outside,outside);
  assert.deepEqual(shopPoints.qi,waiting);
  assert.deepEqual(Object.keys(thresholds).sort(),['front','rear']);
  assert.ok(inShop(waiting) && !inShop(outside));
  assert.equal(clinicLight(waiting),'sun');
  for(const doors of [closed,open]){
    assert.ok(clinicPass({x:11,z:13},{x:27.64,z:13},doors));
    for(const at of [{x:27.66,z:13},{x:-11.66,z:13},{x:13,z:-11.66},{x:13,z:27.66}])
      assert.equal(clinicPass(at,at,doors),false);
    assert.equal(clinicLight(waiting,doors),'inside');
    assert.equal(clinicLight(outside,doors),'shade');
    assert.equal(clinicLight({x:16,z:13.51},doors),'sun');
    assert.equal(clinicLight({x:18.01,z:13},doors),'sun');
  }
  for(const sign of [-1,1])for(const offset of [.54,.56,.89,.91]){
    const x=16+sign*offset,a={x,z:13},b={x,z:11};
    assert.equal(clinicPass(a,b,open),offset<.55);
    assert.equal(clinicSight(a,b,open),offset<.9);
  }
});

test('几何夹具：卷帘门、三面外墙、货架与侧门同挡身体、视线、实际枪线',()=>{
  function segment(a:Point,b:Point,doors:Doors,clear:boolean){
    assert.ok(clinicPass(a,a,doors) && clinicPass(b,b,doors));
    assert.equal(clinicPass(a,b,doors),clear);
    assert.equal(clinicSight(a,b,doors),clear);
    const shot=stepCombat(createCombat(),{at:a,aim:b,doors,targets:[{at:b,hp:100}],carrying:false,shoot:true});
    assert.equal(shot.action,'rifle');
    assert.equal(shot.hit,clear?0:undefined);
    assert.equal(shot.damage,clear?40:0);
  }
  for(const doors of [closed,open]){
    segment({x:13,z:7.5},{x:15,z:7.5},doors,false);
    segment({x:25,z:7.5},{x:23,z:7.5},doors,false);
    segment({x:16,z:1},{x:16,z:3},doors,false);
    segment({x:18,z:13},{x:18,z:11},doors,false);
    segment({x:19.6,z:10},waiting,doors,false);
    segment(outside,waiting,doors,false);
    segment({x:16,z:7.5},waiting,doors,true);
    segment(outside,{x:16,z:11},doors,!!doors.shop);
  }
  assert.deepEqual(clinicPath(outside,waiting,closed),[]);
  const path=clinicPath(outside,waiting,open);
  assert.ok(path.length>1);
  assert.deepEqual(path.at(-1),waiting);
  path.forEach((p,i)=>assert.ok(clinicPass(i?path[i-1]:outside,p,open)));
});

test('寻路夹具：侧门开关使同行者绕货架的旧路和不可达缓存同时失效',()=>{
  const masks=new Set<number>();
  for(const front of [false,true])for(const rear of [false,true])for(const shop of [undefined,false,true])
    masks.add(gateMask({front,rear,apron:true,shop}));
  assert.equal(masks.size,12);
  const qi=createResidents(true)[2],hero={x:22,z:6};
  qi.seen=qi.joined=true;
  assert.equal(command([qi],{kind:'move',ids:['qi'],to:outside},hero,open),'齐越 · 前往指定点');
  for(const doors of [open,closed,open,closed,open]){
    const at={...qi.at};
    stepEscort([qi],hero,doors,[]);
    assert.deepEqual(qi.to,outside);
    assert.equal(qi.moving,doors.shop);
    assert.equal(distance(qi.at,at)>0,doors.shop);
    assert.equal(qi.route?.gates,gateMask(doors));
    assert.equal(!!qi.route?.path.length,doors.shop);
    if(!doors.shop)assert.equal(qi.status,'受阻 · 请开门');
  }
});

test('寻路夹具：感染者仅凭一次声源记忆，不等重试、不见目标也随侧门立即改路',()=>{
  const w=walker(outside);
  for(const [i,doors] of [closed,open,closed,open].entries()){
    const at={...w.at};
    if(i)assert.ok(w.retry>1);
    assert.equal(clinicSight(at,waiting,doors),false);
    pursueGroup(w,[waiting],doors,i?[]:[{at:waiting,power:100,radius:16}]);
    assert.equal(w.alert.lastSeen,undefined);
    assert.deepEqual(w.alert.target,waiting);
    assert.equal(w.alert.lastHeard?.remaining,120-i);
    assert.equal(w.moving,doors.shop);
    assert.equal(distance(w.at,at)>0,doors.shop);
    assert.equal(w.gates,gateMask(doors));
    assert.equal(!!w.path.length,doors.shop);
  }
});

test('感知夹具：同样的静默目标，直晒沉睡、檐下追击、店内全速，关门阻断目击',()=>{
  for(const [at,goal,doors,speed] of [
    [{x:16,z:14},{x:16,z:16},open,0],
    [outside,{x:16,z:11},closed,0],
    [outside,{x:16,z:11},open,3],
    [{x:16,z:11},outside,open,4],
    [{x:16,z:11},outside,closed,0],
  ] as const){
    const w=walker(at);
    pursueGroup(w,[goal],doors,[]);
    assert.equal(w.alert.intent,speed?'chase':'idle');
    assert.deepEqual(w.alert.lastSeen?.at,speed?goal:undefined);
    assert.ok(Math.abs(distance(at,w.at)*30-speed)<1e-8);
  }
});

function shopFirst(){
  const run=sortie();
  run.D(100);run.W(45);run.D(140);run.W(15);
  assert.ok(distance(run.g.at,outside)<.01);
  assert.equal(run.g.tick,300);
  return run;
}

test('实走先查汽修店：不透视、不远派、不代勘诊所，闭门后不接受穿墙指令',()=>{
  const {g,air,W,S,D,A,E,go,send,order}=shopFirst(),team=g.convoy,qi=team.people[2];
  assert.deepEqual([qi.id,qi.name,qi.hp,qi.at],['qi','齐越',80,waiting]);
  assert.equal(g.nearDoor,'shop');
  assert.equal(g.action,'E  开侧门');
  function hidden(){
    assert.ok(!qi.seen && !qi.joined && !g.visible(qi.at));
    assert.deepEqual(g.ledger,['其余线索未核实']);
    assert.deepEqual(team.debrief(),[]);
    assert.deepEqual(g.departureCheck,{boarded:0,outside:0,waiting:0,meet:[],direct:[],carry:false,
      unverified:true,remainingTicks:21600-g.tick,canFinish:true});
    assert.doesNotMatch(g.action+(g.notice?.text??'')+g.clue,/齐越|安保|汽修店|货架|\d人/);
  }
  hidden();E();hidden();
  assert.equal(g.action,'E  关侧门');
  W(40);hidden(); // (16,9) 至齐越的视线在货架西端擦入 2.5 厘米。
  W(1);
  assert.equal(g.tick,342);
  assert.equal(g.action,'靠近齐越 · E 接应');
  assert.equal(g.notice?.text,'齐越 · 货架后发现一名安保，靠近按 E 接应');
  W(14);
  assert.deepEqual(g.departureCheck?.meet,[{name:'齐越',place:'汽修店'}]);
  assert.deepEqual(g.ledger,['齐越 · 目击，未接应 / 汽修店','其余线索未核实']);
  assert.equal(team.preview(order('qi'),g),'只能指挥已接应的步行者');
  send('qi');E();go(30);
  assert.ok(qi.seen && !qi.joined && !qi.moving);
  assert.equal(team.log.qi?.joined,0);
  assert.deepEqual(qi.at,waiting);
  D(26);
  assert.equal(g.action,'E  接应齐越 · 先原地等候');
  E();
  assert.equal(g.notice?.text,qiLine);
  assert.equal(team.log.qi?.joined,g.tick);
  assert.deepEqual(g.departureCheck?.direct,['齐越']);
  A(26);S(55);E();
  assert.equal(g.doors.shop,false);
  assert.equal(team.preview(order('qi'),g),'道路受阻 · 请先开门');
  send('qi');go(30);
  assert.equal(qi.order,'hold');
  assert.deepEqual(qi.at,waiting);
  assert.equal(team.log.qi?.steps,0);
  E();
  assert.equal(team.preview(order('qi'),g),'');
  go(1,{orders:[{ids:['qi'],kind:'follow'}]});
  assert.ok(qi.moving);
  assert.equal(qi.order,'follow');
  assert.equal(team.log.qi?.exit,0);
  assert.deepEqual(g.explored,{lobby:false,ward:false});
  assert.ok(!g.seen && !g.report.met && !g.yuReport && !air.passengerCount);
  assert.deepEqual(team.lampRecord,{witness:'',reply:''});
});

test('实走只撤齐越：出店关门后原指令仍能抵机，未勘诊所不显示姓名、双灯或分母',()=>{
  const run=shopFirst(),{g,air,E,W,D,A,S,send,go}=run;
  E();W(55);D(26);E();W(10);send('qi');go(100);A(26);S(65);E();
  assert.equal(g.doors.shop,false);
  assert.equal(g.convoy.log.qi?.exit,474);
  A(110);go(120);S(70);E();
  assert.equal(g.tick,887);
  assert.deepEqual(air.boarded,[{id:'qi',tick:645}]);
  assert.deepEqual(g.ledger,['齐越 · 已登机，待确认','其余线索未核实']);
  assert.ok(g.departureCheck?.unverified);
  fly(run);
  assert.equal(g.tick,977);
  assert.deepEqual(g.ledger,['齐越 · 已撤离','其余线索未核实']);
  assert.deepEqual(g.explored,{lobby:false,ward:false});
  assert.deepEqual(g.convoy.lampRecord,{witness:'',reply:''});
  assert.ok(!g.seen && !g.yuReport && !g.canFileYuReport);
});

test('实走先查汽修店：檐下放飞、进店后召回到实际室外，屋内不能再耗架次',()=>{
  const {g,E,go,W,D}=shopFirst(),d=g.drone;
  E();go(1,{drone:'north'});
  assert.equal(d.left,1);
  assert.equal(d.target,'north');
  assert.equal(d.phase,'out');
  W(9);
  const lastOutdoor={...g.at};
  assert.ok(!inShop(lastOutdoor) && distance(lastOutdoor,{x:16,z:12.1})<.01);
  W(1);
  assert.ok(inShop(g.at));
  W(45);D(26);
  assert.deepEqual(d.home,lastOutdoor);
  assert.ok(inShop(g.at));
  go(1,{drone:'north'});
  assert.equal(d.phase,'back');
  assert.equal(g.tick,384);
  for(let i=0;i<300 && d.height>0;i++){
    const at={...d.at},height=d.height;
    go(1);
    if(height<=1.8 && d.height<=1.8)assert.ok(clinicSight(at,d.at,g.doors));
  }
  assert.equal(g.tick,470);
  assert.equal(d.phase,'ready');
  assert.equal(d.height,0);
  assert.deepEqual(d.at,lastOutdoor);
  assert.deepEqual(d.at,d.home);
  assert.ok(!inShop(d.home) && clinicPass(d.home,d.home,g.doors));
  assert.ok(distance(d.home,outside)<1.1);
  go(1,{drone:'porch'});
  assert.equal(g.notice?.text,'室内无法放飞 · 移至屋外');
  assert.equal(d.phase,'ready');
  assert.equal(d.left,1);
});

test('实走放飞后进店关门：不能回收到门扇脚印内，应回退刚才站过的最近安全点',()=>{
  for(const late of [false,true])for(const sprint of [false,true]){
    const {g,E,go,W,D}=shopFirst(),d=g.drone;
    E();
    if(!late)go(1,{drone:'north'});
    // 起飞前已站到门槛时，该架次没有更早的安全室外点。
    const dash=sprint && !late;
    go(dash?3:6,{dz:-1,sprint:dash});
    const safe={...g.at};
    assert.ok(distance(safe,{x:16,z:dash?12.5:12.4})<.01);
    go(dash?2:3,{dz:-1,sprint:dash});
    const lastOutdoor={...g.at};
    assert.ok(!inShop(lastOutdoor) && clinicPass(lastOutdoor,lastOutdoor,g.doors));
    if(late)go(1,{drone:'north'});
    go(sprint?5:8,{dz:-1,sprint});E();
    assert.equal(g.doors.shop,false);
    assert.ok(clinicSight(lastOutdoor,lastOutdoor,g.doors));
    assert.ok(!clinicPass(lastOutdoor,lastOutdoor,g.doors));
    W(38);D(26);go(1,{drone:'north'});
    assert.equal(d.phase,'back');
    for(let i=0;i<300 && d.height>0;i++)go(1);
    assert.equal(d.phase,'ready');
    assert.equal(d.height,0);
    assert.equal(d.left,1);
    assert.deepEqual(d.at,safe);
    assert.ok(clinicPass(d.at,d.at,g.doors) && !inShop(d.at));
    assert.ok(distance(d.at,outside)<1.1);
  }
});

function boardClinic(){
  const run=sortie(),{g,air,D,W,A,S,E,go,send}=run;
  D(80);W(85);
  go(11,{shoot:true,aim:{x:-2.5,z:8.75}});go(84);
  assert.equal(g.hp,100);
  go(11,{shoot:true,aim:{x:1,z:10.35}});
  go(1,{drone:'porch'});go(1,{drone:'porch'});
  W(45);E();W(32);A(19);E();W(41);D(35);E();go(44);
  assert.equal(g.tick,492);
  assert.equal(g.hp,120);
  D(11);E();send('yu','shen');
  A(69);S(62);D(28);S(181);
  assert.equal(g.tick,845);
  assert.ok(g.carrying && !g.doors.shop && g.doors.front);
  assert.deepEqual(air.boarded,[{id:'yu',tick:729},{id:'shen',tick:773}]);
  assert.deepEqual(g.ledger,['俞平 · 已登机，待确认','沈岚 · 已登机，待确认','张伯 · 已接应，未登机 / 河堤','其余线索未核实']);
  assert.ok(g.departureCheck?.unverified);
  assert.deepEqual(g.departureCheck?.meet,[]);
  return run;
}

function fly(run:ReturnType<typeof sortie>){
  const {g,air,go}=run,tickets=structuredClone(air.boarded),at={...g.at},shots=g.report.shots;
  assert.ok(air.review);
  assert.equal(air.evacuated,0);
  go(1,{departure:'confirm'});
  assert.equal(air.lift,1);
  go(88,{interact:true,dx:1,shoot:true});
  assert.equal(air.lift,89);
  assert.deepEqual(g.at,at);
  assert.equal(g.report.shots,shots);
  assert.deepEqual(air.boarded,tickets);
  assert.equal(g.end,undefined);
  assert.equal(air.evacuated,0);
  assert.equal(g.convoy.lampRecord.reply,'');
  assert.equal(g.canFileYuReport,false);
  go(1);
  assert.equal(g.end,'departed');
  assert.deepEqual(air.boarded,tickets);
  assert.equal(air.evacuated,tickets.length);
}

test('实走诊所到汽修店再返机：同钟、同机，负重开门接齐，伤耗与原两票跨站不重置',()=>{
  const run=boardClinic(),{g,air,D,W,A,S,E,go,send}=run;
  const {convoy,combat,drone,report}=g,{aid,yuWitness,careLog}=convoy;
  const enemies=[...g.enemies],people=[...convoy.people],tickets=[...air.boarded];
  function continuity(){
    assert.equal(g.air,air);assert.equal(g.convoy,convoy);assert.equal(g.report,report);
    assert.equal(g.combat,combat);assert.equal(g.drone,drone);assert.equal(g.convoy.aid,aid);
    assert.equal(g.convoy.yuWitness,yuWitness);assert.equal(g.convoy.careLog,careLog);
    assert.equal(g.enemies.length,4);assert.equal(g.convoy.people.length,3);
    enemies.forEach((e,i)=>assert.equal(g.enemies[i],e));
    people.forEach((p,i)=>assert.equal(g.convoy.people[i],p));
    tickets.forEach((t,i)=>assert.equal(air.boarded[i],t));
    assert.deepEqual(air.boarded.slice(0,2),[{id:'yu',tick:729},{id:'shen',tick:773}]);
    assert.deepEqual(g.enemies.map(e=>e.hp),[0,0,100,100]);
    assert.deepEqual([g.hp,report.damage,report.shots,report.hits,report.firstLift],[120,20,6,6,504]);
    assert.deepEqual(combat.rifle,{mag:18,reserve:48});
    assert.deepEqual(combat.pistol,{mag:10,reserve:20});
    assert.deepEqual([drone.left,drone.phase,aid.packs,aid.treated],[1,'ready',1,20]);
    assert.deepEqual(convoy.incidents,[{tick:260,who:'战士',kind:'hit',damage:20}]);
    assert.deepEqual(careLog,[{tick:492,candidate:'hero',amount:20}]);
    assert.deepEqual(yuWitness,{tick:371,place:'前厅',line:'俞平：“我在门边等你。里面还有人。”'});
    assert.equal(g.departureCheck?.remainingTicks,21600-g.tick);
  }
  continuity();D(240);W(28);
  assert.ok(distance(g.at,outside)<.05);
  assert.equal(g.action,'E  开侧门 · 负重脚步可能惊醒感染者');
  E();
  assert.equal(g.action,'E  关侧门 · 负重脚步可能惊醒感染者');
  assert.deepEqual(g.doors,{...open,front:true});
  W(83);D(39);
  assert.equal(g.action,'E  接应齐越 · 先原地等候');
  E();
  assert.equal(g.tick,1237);
  assert.equal(g.notice?.text,qiLine);
  assert.ok(g.carrying && inShop(g.at));
  assert.deepEqual(g.patient,g.at);
  assert.deepEqual(g.departureCheck?.direct,['齐越']);
  assert.equal(g.departureCheck?.outside,2);
  assert.equal(g.departureCheck?.unverified,false);
  assert.deepEqual(convoy.lampRecord,{witness:shenLine,reply:''});
  continuity();
  W(12);send('qi');go(79);
  assert.ok(inShop(people[2].at));
  assert.equal(convoy.log.qi?.exit,0);
  go(1);
  assert.ok(!inShop(people[2].at));
  assert.equal(convoy.log.qi?.exit,1330);
  A(39);S(95);A(165);S(105);
  assert.ok(g.carrying && g.canRelay && !convoy.patientAt);
  assert.ok(people[2].arrived);
  assert.equal(convoy.log.qi?.arrived,1501);
  assert.deepEqual(air.boarded[2],{id:'qi',tick:1501});
  E();E();
  assert.equal(g.tick,1736);
  assert.ok(air.review && !g.carrying);
  assert.equal(convoy.patientAt,1735);
  assert.deepEqual(air.boarded,[{id:'yu',tick:729},{id:'shen',tick:773},{id:'qi',tick:1501},{id:'zhang',tick:1735}]);
  assert.equal(report.stepsCarried,1232);
  assert.equal(g.departureCheck?.outside,0);
  assert.equal(g.departureCheck?.boarded,4);
  assert.deepEqual(convoy.lampRecord,{witness:shenLine,reply:''});
  continuity();fly(run);continuity();
  assert.equal(g.tick,1826);
  assert.deepEqual(convoy.lampRecord,{witness:shenLine,reply});
  assert.equal(g.canFileYuReport,false);
  assert.deepEqual(g.ledger,['俞平','沈岚','齐越','张伯'].map(name=>`${name} · 已撤离`));
});

// 首次核对后实走折返，不接沈岚、不见张伯；齐越仍在店里等候。
function revisit(){
  const run=sortie(),{g,air,A,D,W,S,E,go,send}=run;
  D(80);W(130);E();W(32);A(19);E();send('yu');go(30);
  D(19);S(172);D(50);E();
  assert.equal(g.tick,536);
  assert.ok(air.review);
  assert.deepEqual(air.boarded,[{id:'yu',tick:485}]);
  const ticket=air.boarded[0],source=g.convoy.yuWitness;
  assert.deepEqual(g.ledger,['俞平 · 已登机，待确认','其余线索未核实']);
  g.step({departure:'cancel'});
  assert.equal(g.tick,536);
  W(70);D(110);E();W(55);D(26);E();
  assert.equal(g.tick,799);
  assert.equal(g.notice?.text,qiLine);
  assert.deepEqual(g.yuReport,{tick:263,place:'前厅',line:'俞平：“我在门边等你。里面还有人。”',corroborated:false});
  assert.deepEqual(g.explored,{lobby:true,ward:false});
  A(26);S(55);A(110);S(70);
  assert.ok(g.atHatch && air.ready);
  assert.equal(air.boarded[0],ticket);
  assert.equal(g.convoy.yuWitness,source);
  assert.deepEqual(g.convoy.people[2].at,waiting);
  assert.deepEqual(g.departureCheck?.direct,['齐越']);
  send('qi');go(350); // 战士挡住踏板；第三名步行者必须从店内穿门排到队首。
  assert.equal(g.tick,1411);
  assert.equal(air.leader,'qi');
  assert.equal(air.waiting,1);
  assert.equal(g.convoy.people[2].status,'受阻 · 请让出踏板');
  E();
  assert.ok(air.review);
  assert.equal(g.departureCheck?.waiting,1);
  assert.equal(g.departureCheck?.outside,1);
  assert.deepEqual(g.departureCheck?.direct,[]);
  assert.deepEqual(g.convoy.lampRecord,{witness:'',reply:''});
  return run;
}

test('实走折返：核对取消保留一票一队首，让位后实撤俞齐两人仍可留报，不回两灯',()=>{
  const run=revisit(),{g,air,W,S,E,go}=run,tick=g.tick;
  const ticket=air.boarded[0],check=g.departureCheck;
  g.step({interact:true,dx:-1,orders:[{kind:'hold',ids:['qi']}]});
  assert.deepEqual(g.departureCheck,check);
  g.step({departure:'cancel'});
  assert.equal(g.tick,tick);
  assert.equal(air.leader,'qi');
  assert.equal(air.waiting,1);
  assert.equal(air.boarded[0],ticket);
  S(15);go(30);W(15);E();
  assert.equal(air.waiting,0);
  assert.equal(air.boarded[0],ticket);
  assert.deepEqual(air.boarded,[{id:'yu',tick:485},{id:'qi',tick:1425}]);
  assert.equal(g.convoy.log.qi?.arrived,air.boarded[1].tick);
  fly(run);
  assert.equal(g.tick,1563);
  assert.deepEqual(g.ledger,['俞平 · 已撤离','齐越 · 已撤离','其余线索未核实']);
  assert.equal(g.yuReport?.corroborated,false);
  assert.equal(g.canFileYuReport,true);
  assert.deepEqual(g.convoy.lampRecord,{witness:'',reply:''});
});

test('实走让位反例：迎着队首北移被挡；反向走同样步数接人后已不在踏板',()=>{
  const {g,air,W,S,go,E}=revisit();
  g.step({departure:'cancel'});
  W(15);
  assert.ok(distance(g.at,{x:5,z:19.9})<.01);
  assert.equal(g.notice?.text,'同行者挡路 · 请绕行或指挥让路');
  go(30);
  assert.ok(g.atHatch && air.leader==='qi');
  S(15);E();
  assert.deepEqual(air.boarded,[{id:'yu',tick:485},{id:'qi',tick:1471}]);
  assert.ok(distance(g.at,{x:5,z:21.4})<.01);
  assert.ok(!g.atHatch && !air.review);
  W(14);E();
  assert.ok(air.review);
});

test('实走折返反例：不让踏板直接确认，关舱和飞离不补登排队的齐越',()=>{
  const run=revisit(),{g,air}=run;
  fly(run);
  assert.equal(air.waiting,0);
  assert.equal(air.leader,undefined);
  assert.deepEqual(air.boarded,[{id:'yu',tick:485}]);
  assert.equal(g.convoy.log.qi?.arrived,0);
  assert.equal(g.convoy.people[2].status,'未登机');
  assert.equal(g.departureCheck?.outside,1);
  assert.equal(g.canFileYuReport,true);
});

test('实走两站同令：先交张伯，三名步行者从不同房间排队，按抵机顺序而非名册顺序登机',()=>{
  const run=shopFirst(),{g,air,W,D,A,S,E,go,send,order}=run;
  E();W(55);D(26);E();A(26);S(55);A(160);W(70);
  E();W(32);A(19);E();W(41);D(35);E();D(11);E();
  assert.ok(g.carrying);
  A(69);S(62);D(28);S(40);D(15);S(218);D(60);E();
  const ticket=air.boarded[0];
  assert.deepEqual(ticket,{id:'zhang',tick:1329});
  assert.deepEqual(g.ledger,['俞平 · 未登机 / 前厅','沈岚 · 未登机 / 内间',
    '齐越 · 未登机 / 汽修店','张伯 · 已登机，待确认']);
  assert.equal(g.convoy.preview(order('yu','shen','qi'),g),'');
  send('yu','shen','qi');go(350);E();
  assert.ok(air.review && air.leader==='yu');
  assert.equal(g.tick,1681);
  assert.deepEqual(air.boarded,[ticket]);
  assert.equal(g.departureCheck?.waiting,3);
  assert.deepEqual(g.departureCheck?.direct,[]);
  g.step({departure:'cancel'});
  assert.equal(air.waiting,3);
  assert.equal(air.boarded[0],ticket);
  S(20);go(100);W(20);E();
  assert.deepEqual(air.boarded,[ticket,{id:'yu',tick:1694},{id:'qi',tick:1703},{id:'shen',tick:1714}]);
  assert.equal(g.tick,1822);
  fly(run);
  assert.equal(g.tick,1912);
  assert.deepEqual(g.convoy.lampRecord,{witness:shenLine,reply});
});

test('末刻夹具：实走俞齐两张票，确认致命伤、日落或第 90 步正逢日落均零撤离',()=>{
  assert.equal(dayLimit,21600);
  for(const [remaining,lethal,end] of [[1,false,'sunset'],[1,true,'recall'],[91,true,'recall'],
    [45,false,'sunset'],[90,false,'sunset'],[91,false,'departed']] as const){
    const {g,air,W,S,E,go}=revisit();
    g.step({departure:'cancel'});
    S(15);go(30);W(15);E();
    const tickets=structuredClone(air.boarded);
    assert.ok(air.review);
    assert.deepEqual(tickets.map(t=>t.id),['yu','qi']);
    // 仅此处平移到日落边界；致命样例用真实攻击走回传路径。
    g.tick=dayLimit-remaining;
    if(lethal){
      g.hp=1;
      const attacker=walker({x:4.1,z:20});
      attacker.alert.arousal=100;attacker.alert.level=3;
      g.enemies.push(attacker);
    }
    assert.equal(g.departureCheck?.canFinish,remaining>90);
    go(1,{departure:'confirm'});
    if(!g.end)go(Math.min(89,remaining-1));
    assert.equal(g.end,end);
    assert.equal(g.tick,lethal?dayLimit-remaining+1:Math.min(dayLimit,dayLimit-remaining+90));
    assert.equal(air.lift,lethal?0:Math.min(90,remaining-1));
    assert.equal(air.evacuated,end==='departed'?2:0);
    assert.equal(g.canFileYuReport,end==='departed');
    assert.deepEqual(air.boarded,tickets);
    assert.equal(g.ledger.filter(row=>row.includes('已撤离')).length,air.evacuated);
  }
});

test('门槛夹具：本人、伤员、感染者或任一步行者占门都拒关，让开才可关',()=>{
  for(const occupant of ['战士','张伯','感染者','yu','shen','qi']){
    const {g,E}=sortie();
    g.at={x:16,z:13.3}; // 能操作侧门，但不会先接应门槛上的人。
    E();
    assert.ok(g.doors.shop);
    const body=()=>occupant==='战士'?g.at:occupant==='张伯'?g.patient:
      occupant==='感染者'?g.enemies[0].at:g.convoy.people.find(p=>p.id===occupant)!.at;
    if(occupant==='张伯')g.onBed=false;
    const saved={...body()};
    Object.assign(body(),side);
    E();
    assert.ok(g.doors.shop,occupant);
    assert.equal(g.notice?.text,'门口有人 · 让出门槛后再关门',occupant);
    Object.assign(body(),saved);
    E();
    assert.equal(g.doors.shop,false,occupant);
    assert.deepEqual(g.doors,closed);
    assert.equal(g.action,'E  开侧门');
  }
});

test('放人夹具：侧门内外和货架旁不可把张伯投到阻挡后或门槛中',()=>{
  for(const [at,yaw,shop] of [[outside,Math.PI,true],[{x:16,z:12.4},Math.PI,false],
    [{x:19.6,z:8.15},0,true]] as const){
    const {g,go}=sortie();
    g.at={...at};g.yaw=yaw;g.doors.shop=shop;
    g.carrying=g.seen=true;g.onBed=false;g.patient={...at};
    go(1,{lower:true});
    assert.ok(!g.carrying && g.canLift);
    assert.ok(clinicPass(at,g.patient,g.doors));
    assert.ok(distance(g.patient,side)>=.78);
    assert.ok(Math.abs(g.patient.x-at.x)>.8);
  }
});

test('队列夹具：三人同令入列，冻结与取消保留队序，让出踏板后逐个实名登机',()=>{
  const run=sortie(),{g,air,E,send,order,W,S,go}=run;
  g.at={x:5,z:20};
  const group=g.convoy.people;
  const line=[{x:4.2,z:20},{x:3.3,z:20},{x:3.45,z:20.9}];
  group.forEach((p,i)=>{p.at=line[i];p.seen=true;g.convoy.contact(p,g.tick+1);});
  send('yu','shen','qi');
  E();
  assert.ok(air.review);
  assert.equal(air.leader,'yu');
  assert.equal(air.waiting,3);
  assert.equal(g.departureCheck?.waiting,3);
  assert.deepEqual(g.departureCheck?.direct,[]);
  assert.ok(group.every(p=>air.queued(p.id)));
  const frozen=structuredClone(group);
  g.step({orders:[{kind:'hold',ids:['qi']}],dx:-1});
  g.step({departure:'cancel'});
  assert.deepEqual(group,frozen);
  assert.equal(g.tick,2);
  assert.ok(air.ready && air.waiting===3 && air.leader==='yu');
  W(15);go(80);
  assert.equal(air.waiting,0);
  assert.deepEqual(air.boarded.map(t=>t.id),['yu','shen','qi']);
  air.boarded.forEach(({tick},i)=>{
    if(i)assert.ok(tick-air.boarded[i-1].tick>=9);
    assert.equal(g.convoy.log[group[i].id]?.arrived,tick);
  });
  assert.equal(g.convoy.preview(order('qi'),g),'只能指挥已接应的步行者');
  send('qi');go(30);
  assert.equal(air.passengerCount,3);
  assert.equal(air.evacuated,0);
  S(15);E();fly(run);
  assert.deepEqual(g.convoy.lampRecord,{witness:shenLine,reply:''}); // 齐越不能代替张伯
});

test('锁票夹具：齐越已到踏板，第九拍机组刚能接第二人，取消续走可登、确认同拍不补登',()=>{
  for(const confirm of [false,true]){
    const run=sortie(),{g,air,E,send,go}=run,qi=g.convoy.people[2];
    // 先取得沈岚证言但不派她登机；不能用齐越的票代替沈岚。
    g.at={x:1.6,z:-1.3};E();
    assert.equal(g.notice?.text,shenLine);
    // 两人各占踏板一侧；前一张必须由战士真实交给机组，不直接向票据写数据。
    g.at={x:5.04,z:19.64};g.carrying=g.seen=true;g.onBed=false;
    E();
    assert.deepEqual(air.boarded,[{id:'zhang',tick:2}]);
    qi.seen=qi.joined=true;qi.at={x:5.04,z:20.36};
    send('qi');go(6);E();
    assert.equal(g.tick,10);
    assert.ok(air.review && air.leader==='qi');
    assert.equal(air.passengerCount,1);
    if(confirm){
      fly(run);
      assert.deepEqual(air.boarded,[{id:'zhang',tick:2}]);
      assert.equal(qi.arrived,false);
    }else{
      g.step({departure:'cancel'});go(1);
      assert.deepEqual(air.boarded,[{id:'zhang',tick:2},{id:'qi',tick:11}]);
      E();fly(run);
      assert.deepEqual(g.convoy.lampRecord,{witness:shenLine,reply:''});
    }
  }
});

test('险情夹具：接应后齐越独立暂避、失血、倒下，不冒用其他两人身份也不反击',()=>{
  const {g,W,D,E,go,order}=shopFirst(),team=g.convoy,qi=team.people[2];
  E();W(55);D(26);E();
  assert.equal(g.notice?.text,qiLine);
  const threat=walker({x:20.4,z:7.5});
  threat.alert.level=3;threat.alert.arousal=100;
  g.enemies.push(threat);
  go(1);
  assert.ok(qi.evading && qi.moving);
  assert.equal(qi.hp,60);
  assert.deepEqual(team.incidents,[{tick:g.tick,who:'齐越',kind:'evade',damage:0},
    {tick:g.tick,who:'齐越',kind:'hit',damage:20}]);
  const wounded=g.tick;
  for(let i=0;i<3;i++){
    // 紧邻的同一威胁重新具备攻击条件，固定极端伤情，不当作整局路线。
    threat.at={x:qi.at.x+.8,z:qi.at.z};threat.cooldown=0;
    go(1);
  }
  assert.equal(qi.hp,0);
  assert.equal(qi.status,'倒下');
  assert.equal(team.log.qi?.wounded,wounded);
  assert.equal(team.log.qi?.lost,80);
  assert.equal(team.log.shen.lost+team.log.yu.lost,0);
  assert.equal(threat.hp,100);
  assert.equal(team.preview(order('qi'),g),'只能指挥已接应的步行者');
  assert.deepEqual(g.departureCheck?.direct,[]);
  assert.deepEqual(g.ledger,['齐越 · 倒下 / 汽修店','其余线索未核实']);
});

test('医护夹具：静止受伤的齐越不占药包，旁边的俞平仍可被照护',()=>{
  const {g,go}=sortie();
  const [yu,shen,qi]=g.convoy.people;
  g.convoy.people.forEach(p=>{p.joined=p.seen=true;});
  yu.at={x:17.5,z:7};shen.at={x:18.5,z:7};qi.hp=50;
  go(50);
  assert.equal(g.convoy.aid.packs,2);
  assert.equal(qi.hp,50);
  assert.deepEqual(g.convoy.careLog,[]);
  yu.hp=70;go(45);
  assert.equal(qi.hp,50);
  assert.equal(yu.hp,80);
  assert.deepEqual(g.convoy.careLog,[{candidate:'yu',tick:95,amount:10}]);
  assert.equal(g.convoy.aid.packs,1);
});
