// node --import tsx tools/porch-trials.ts · 只用游戏的门廊快照；不从机位自行搜索或补填目标。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {clinicPass,clinicPoints} from '../src/chapter/clinic';
import {inField} from '../src/chapter/convoy';
import {duration,onStep} from '../src/chapter/airlift';
import {distance} from '../src/chapter/pursuit';

type Recall='不飞'|'途中'|'窗讯'|'自动'|1|15|30;
type Policy='不射'|'打眼前'|'快照判断'|'反击';
// 与现场显示条件一致。未辨认仍是一条记录；没有记录和过期都不能作为停火依据。
function streetReport(g:ClinicRun) {
  const report=g.porchReport;
  if(!report || !g.air || g.end)return '无记录';
  const age=g.tick-report.tick;
  if(age<0 || age>=180)return '超出时限';
  return report.sight==='none'?'未辨认':report.sight;
}
const W={dz:-1},A={dx:-1},S={dz:1},D={dx:1},E={interact:true};
const side=(x:number)=>x<clinicPoints.porch.x?'西':x>clinicPoints.porch.x?'东':'正中';

function trial(recall:Recall,policy:Policy,hold=0,east=15,launch=1) {
  const g=new ClinicRun('foot','air'),air=g.air!,team=g.convoy.people,d=g.drone;
  const initial={flights:d.left,rifle:g.combat.rifle.mag,pistol:g.combat.pistol.mag};
  const label=`落地等${hold} D${east} ${recall==='不飞'?recall:`H${launch} 返${recall}`} ${policy}`;
  let arrival=0,back=0,chase=0,hit=0,firstEast=0,firstWest=0;
  const shots:number[]=[];
  let atArrival='—',reportText='—',eastReport='无记录';
  // 东、西都以正门中心线为界，不是相对镜头的左右。先过滤战士的真实视线，再读取动作。
  function sight() {
    return g.enemies.filter(e=>g.visible(e.at) && e.hp>0)
      .map(e=>({at:{...e.at},side:side(e.at.x),chasing:e.alert.intent==='chase',range:distance(g.at,e.at)}))
      .sort((a,b)=>a.range-b.range);
  }
  function step(input:Input={},clear=false) {
    const tick=g.tick,before=[g.at,...team.map(p=>p.at)],cmd={...input};
    assert.ok(!g.end);
    if(air.ready) {
      if(recall!=='不飞' && tick+1===launch)cmd.drone='porch';
      else if((recall==='途中' && d.phase==='out' && tick===launch+29) ||
        (d.phase==='scan' && (typeof recall==='number'?tick+1-arrival===recall:recall==='窗讯' && !!g.clue)))cmd.drone='north'; // G
      const target=clear?sight()[0]:policy==='反击'?sight().find(p=>p.chasing && p.range<=10):undefined;
      if(target){cmd.aim=target.at;cmd.shoot=true;}
    }
    g.step(cmd);
    assert.equal(g.tick,tick+1);
    [g.at,...team.map(p=>p.at)].forEach((p,i)=>{
      assert.ok(clinicPass(before[i],p,g.doors) && distance(before[i],p)<.11,`${label} 第${g.tick}步位移异常`);
    });
    for(const p of team)if(p.arrived)assert.ok(onStep(p.at,g.doors));
    if(g.hurt)hit ||=g.tick;
    if(g.report.shots>shots.length)shots.push(g.tick);
    if(d.phase==='back')back ||=g.tick;
    if(!air.ready || g.end)return;
    const seen=sight();
    if(seen.some(p=>p.chasing))chase ||=g.tick;
    if(seen.some(p=>p.side==='西'))firstWest ||=g.tick;
    if(seen.some(p=>p.side==='东'))firstEast ||=g.tick;
    if(d.phase==='scan' && !arrival) {
      arrival=g.tick;
      assert.equal(d.scanTicks,0);
      assert.equal(g.porchReport?.tick,arrival,`${label} 到位未收到当步快照`);
      reportText=JSON.stringify(g.porchReport);
      eastReport=streetReport(g);
      atArrival=seen.map(p=>p.side).join('/')||'无';
    }
    if(!arrival)assert.equal(g.porchReport,undefined);
    if(g.porchReport)assert.equal(JSON.stringify(g.porchReport),reportText);
  }
  function walk(n:number,key:Input={},clear=false) {
    for(let i=0;i<n && !g.end;i++)step(key,clear);
  }
  g.step({skipDrop:true});assert.ok(air.ready && !g.tick);
  walk(hold);walk(80,D);walk(85,W);
  // 同一街口，只差是否因东侧另有观察记录而放弃这次射击；未见不能解读为安全。
  const seen=sight(),evidence=streetReport(g),age=arrival?g.tick-arrival:undefined;
  const westOnly=seen.length===1 && seen[0].side==='西';
  const withhold=policy==='快照判断' && westOnly && (evidence==='still' || evidence==='moving');
  const clear=westOnly && (policy==='打眼前' || (policy==='快照判断' && !withhold));
  const action=withhold?'据报停火':clear?'打眼前':policy==='反击'?'只反击':'不射';
  const crossing=`${g.tick} 地面${seen.map(p=>p.side).join('/')||'无'} 东报${evidence}${age===undefined?'':`（已过${age}步）`} ${action}`;
  walk(45,W,clear);step(E);assert.ok(g.doors.front);
  walk(32,W);walk(19,A);step(E);walk(41,W);walk(35,D);step(E);walk(11,D);step(E);
  assert.ok(g.carrying && team.every(inField),`${label} 未完成接应`);
  const order={kind:'move' as const,ids:team.map(p=>p.id),to:g.objective};
  assert.equal(g.convoy.preview(order,g),'');step({orders:[order]});walk(90);
  walk(69,A);walk(62,S);walk(28,D);walk(40,S);walk(east,D);walk(218,S);walk(75-east,D);
  if(!g.end) {
    assert.ok(g.canRelay,`${label} 未到踏板`);step(E);step(E);
    assert.ok(air.review && !air.evacuated);
    const manifest=air.boarded.slice();step({departure:'confirm'});walk(duration-1);
    assert.deepEqual(air.boarded,manifest);
  }
  assert.ok(g.end);
  assert.equal(air.evacuated,air.clear?air.boarded.length:0);
  const returned=air.clear?air.boarded.map(p=>p.id).join('/'):'无';
  const {yu,shen}=g.convoy.log;
  console.log(`${label} | 架次${initial.flights-d.left} 到位${arrival||'—'} 机报${reportText} 同步地面${atArrival}`+
    ` 转返${back||'—'} 窗讯${g.clueAt||'—'} 地面首见西/东${firstWest||'—'}/${firstEast||'—'} | ${crossing}`+
    ` | 可见追击${chase||'—'} 开火${shots.join('/')||'—'} 步/手耗弹${initial.rifle-g.combat.rifle.mag}/${initial.pistol-g.combat.pistol.mag}`+
    ` 战/俞/沈首伤${hit||'—'}/${yu.wounded||'—'}/${shen.wounded||'—'} 余血${[g.hp,...team.map(p=>p.hp)].join('/')}`+
    ` | ${g.tick} ${g.end} 俞/沈/张登机${yu.arrived||'—'}/${shen.arrived||'—'}/${g.convoy.patientAt||'—'} 实撤${returned}`);
  return {arrival,back,eastReport,evidence,age,westOnly,action,shots,flights:initial.flights-d.left,
    outcome:{returned,hp:[g.hp,...team.map(p=>p.hp)],tick:g.tick,boarded:air.boarded}};
}

// 固定真实快照、战士视野和召回步；没有东侧记录时，条件策略退回原先的打眼前，不能算据报停火。
for(const hold of [0,95]) {
  const fire=trial(1,'打眼前',hold),read=trial(1,'快照判断',hold),quiet=trial('不飞','不射',hold);
  for(const r of [fire,read]) {
    assert.ok(r.westOnly && r.evidence==='still' && r.back===r.arrival+1 && r.flights===1);
    assert.equal(r.age,hold?165:71);
  }
  assert.deepEqual(fire.shots,[166,171,176].map(n=>n+hold));
  assert.equal(fire.outcome.returned,'zhang');assert.deepEqual(fire.outcome.hp,[120,0,0]);
  assert.equal(read.action,'据报停火');assert.equal(read.shots.length,0);
  assert.equal(read.outcome.returned,'yu/shen/zhang');assert.deepEqual(read.outcome.hp,[120,80,80]);
  assert.equal(read.outcome.tick,fire.outcome.tick);
  assert.ok(quiet.westOnly && !quiet.flights && !quiet.shots.length && quiet.evidence==='无记录');
  assert.deepEqual(quiet.outcome,read.outcome);
  const missing=trial('不飞','快照判断',hold);
  assert.equal(missing.action,'打眼前');assert.deepEqual(missing.outcome,fire.outcome);
}
// 仅相差一个落地等待步：真实记录年龄 179 和 180，后一组不能读取过期快报。
const fresh=trial(1,'快照判断',109),old=trial(1,'快照判断',110);
assert.ok(fresh.age===179 && fresh.action==='据报停火');
assert.ok(old.age===180 && old.evidence==='超出时限' && old.action==='打眼前');
// 起飞后仍在途中便到街口。其后收到的“未辨认”不得倒推为当时已有情报。
const late=trial(1,'快照判断',0,15,105);
assert.ok(late.evidence==='无记录' && late.action==='打眼前' && late.eastReport==='未辨认');
for(const recall of ['途中',15,30,'窗讯','自动'] as const)trial(recall,'不射');
for(const recall of ['不飞',1,'窗讯'] as const) {
  trial(recall,'不射',0,0);trial(recall,'反击',0,0);
}
trial('窗讯','不射',95);
trial('窗讯','不射',155);trial('不飞','不射',155);
trial(1,'不射',0,15,198); // 晚放飞：战士已能从地面看到东侧。
