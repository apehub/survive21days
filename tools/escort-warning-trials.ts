// node --import tsx tools/escort-warning-trials.ts · 规则可见不等于标签在屏内，更不是玩家反应时间。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {clinicPass} from '../src/chapter/clinic';
import {inField} from '../src/chapter/convoy';
import type {ResidentId} from '../src/chapter/escort';
import {distance} from '../src/chapter/pursuit';

type Response='预清'|'不还击'|'看见追击开火'|'受击后开火'|'求援后开火'|'等候复令'|'同停不改令';
const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};

function trial(delay:number,response:Response,wait=0) {
  const g=new ClinicRun('foot','air'),air=g.air!,team=g.convoy.people;
  const label=`间隔${delay} · ${response}${wait?`（延后${wait}步）`:''}`;
  const initial={rifle:g.combat.rifle.mag,pistol:g.combat.pistol.mag};
  let seen=0,chase=0,warning=0,warningEnd=0,hit=0,heroHit=0,fire=0,hold=0,resume=0;
  let victim='',notice='',rearName='';
  // 与战场追击标签用同一可见性门槛。先过滤遮挡与视距，再取活体的公开动作和距离。
  function sight() {
    return g.enemies.filter(e=>g.visible(e.at) && e.hp>0)
      .map(e=>({at:{...e.at},chasing:e.alert.intent==='chase',range:distance(g.at,e.at)}))
      .sort((a,b)=>a.range-b.range);
  }
  function step(input:Input={}) {
    const before=[g.at,...team.map(p=>p.at)],hp=[g.hp,...team.map(p=>p.hp)];
    g.step(input);
    [g.at,...team.map(p=>p.at)].forEach((p,i)=>{
      assert.ok(clinicPass(before[i],p,g.doors) && distance(before[i],p)<.11,`${label} 第 ${g.tick} 步通行异常`);
    });
    for(const p of team)if(p.arrived)assert.ok(onStep(p.at,g.doors));
    if(!fire && g.report.shots)fire=g.tick;
    const now=[g.hp,...team.map(p=>p.hp)];
    const harmed=['战士',...team.map(p=>p.name)].filter((_,i)=>hp[i]>now[i]);
    if(!hit && harmed.length){hit=g.tick;victim=harmed.join('、');}
    if(g.hurt)heroHit ||= g.tick;
    if(!air.ready || g.end)return;
    const visible=sight();
    if(visible.length)seen ||= g.tick;
    if(visible.some(e=>e.chasing))chase ||= g.tick;
    // 名单的暂避状态不依赖敌人是否可见。另记即时通知，可能被更高优先级的受击消息盖住。
    const rear=team.find(p=>inField(p) && p.evading);
    if(rear && !warning){warning=g.tick;rearName=rear.name;notice=g.notice?.text??'无通知';}
    if(warning && !warningEnd && !team.some(p=>p.name===rearName && inField(p) && p.evading))warningEnd=g.tick;
  }
  function order(ids:ResidentId[],kind:'move'|'hold'='move') {
    const cmd={kind,ids,to:kind==='move'?g.objective:undefined};
    assert.ok(air.ready && !g.end && ids.every(id=>team.some(p=>p.id===id && inField(p))));
    assert.equal(g.convoy.preview(cmd,g),'');
    step({orders:[cmd]});
  }
  function walk(n:number,input:Input={},clearing=false) {
    for(let i=0;i<n && !g.end;i++) {
      // 两次指令各占一个静止步；同停组看同一信号，只停不下令。
      if(warning && (response==='等候复令' || response==='同停不改令')) {
        const shen=team.find(p=>p.id==='shen' && inField(p));
        if(shen && (!hold || (!resume && !shen.evading))) {
          if(response==='等候复令')order(['shen'],hold?'move':'hold');else step();
          if(!hold)hold=g.tick;else resume=g.tick;
          if(g.end)break;
        }
      }
      // 只用上一步结束后能观察到的信号，瞄当时最近的可见追击者；不查敌人目标、声源或记忆。
      const react=response==='看见追击开火'?chase:response==='求援后开火'?warning:response==='受击后开火'?heroHit:0;
      const target=clearing?sight()[0]:react && g.tick>=react+wait?sight().find(e=>e.chasing && e.range<=10):undefined;
      step(target?{...input,aim:target.at,shoot:true}:input);
    }
  }
  g.step({skipDrop:true});assert.ok(air.ready && !g.tick);
  walk(80,D);walk(85,W);
  if(response==='预清')walk(60,{},true);
  walk(45,W);step(E);walk(32,W);walk(19,A);step(E);
  walk(41,W);walk(35,D);step(E);walk(11,D);step(E);
  assert.ok(g.carrying && team.every(inField));
  order(delay?['yu']:['yu','shen']);
  const sent=g.tick;
  // 90 步以内用床旁停留；更晚发令要在返程额外停一步，其余移动输入不变。
  walk(89);if(delay===90)order(['shen']);else step();
  for(const [n,key] of [[69,A],[62,S],[28,D],[258,S],[75,D]] as const) {
    const gap=sent+delay-1-g.tick;
    if(delay>90 && gap>=0 && gap<n) {walk(gap,key);order(['shen']);walk(n-gap,key);}
    else walk(n,key);
  }
  if(!g.end) {
    assert.ok(g.canRelay,`${label} 未到踏板`);step(E);step(E);
    assert.ok(air.review && !air.evacuated);step({departure:'confirm'});walk(duration-1);
  }
  assert.ok(g.end);
  assert.equal(air.evacuated,g.end==='departed'?air.passengerCount:0);
  const {yu,shen}=g.convoy.log;
  const window=(t:number)=>t?`${t}→${t+1} (距首伤${hit?hit-t:'—'})`:'—';
  const signal=warning?`${rearName}暂避${window(warning)} 持续${warningEnd?warningEnd-warning:'未结束'}步 / ${notice}`:'无暂避';
  console.log(`${label} | 首见${seen||'—'} 追击${window(chase)} ${signal}`+
    ` | 首伤${hit?victim+hit:'—'} 首枪${fire||'—'} 停步${hold||'—'}/${resume||'—'} 步/手耗弹${initial.rifle-g.combat.rifle.mag}/${initial.pistol-g.combat.pistol.mag}`+
    ` | 战/俞/沈余血${g.hp}/${team[0].hp}/${team[1].hp} 登机(俞/沈/张)${yu.arrived||'—'}/${shen.arrived||'—'}/${g.convoy.patientAt||'—'}`+
    ` | ${g.tick} ${g.end} 撤${air.evacuated}`);
}

trial(0,'预清');
for(const delay of [0,90]) {
  trial(delay,'不还击');trial(delay,'看见追击开火');trial(delay,'受击后开火');
}
for(const delay of [200,250]) {
  trial(delay,'不还击');trial(delay,'求援后开火');
}
trial(200,'同停不改令');trial(200,'等候复令');
for(const wait of [15,30,60])trial(0,'看见追击开火',wait);
for(const wait of [15,30,60])trial(200,'求援后开火',wait);
