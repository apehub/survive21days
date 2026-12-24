// node --import tsx tools/escort-route-trials.ts · 同一落点与队伍，只用正常输入，数字是观测值而非平衡断言。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {clinicPass} from '../src/chapter/clinic';
import {inField} from '../src/chapter/convoy';
import {distance} from '../src/chapter/pursuit';
import {reaction} from '../src/chapter/rehearsal';

type Plan={
  drone?:Input['drone']; recall?:boolean; wait?:number;
  fire?:'不射'|'追击'|'等回报再反击'|'停步预清'|'停步不射'|'边走边清'|'只清眼前'|'清眼前再反击';
  east?:number; south?:number|'见追击'|'负重提示'; rear?:number; watch?:number;
};
const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};

function trial({drone,recall,wait=90,fire='不射',east=0,south=40,rear,watch=0}:Plan={}) {
  const g=new ClinicRun('foot','air'),air=g.air!,team=g.convoy.people;
  const route=rear?`后门停${watch}东${rear}`:`正门 S${south} ${watch?'停'+watch+' ':''}D${east}`;
  const label=`${route} 床等${wait} ${drone??'不飞'}${recall?'收讯即召回':''} ${fire}`;
  const initial={rifle:g.combat.rifle.mag,pistol:g.combat.pistol.mag,flights:g.drone.left};
  let chase=0,hit=0,back=0,blocked=0,metres=0,split='未抵分岔';
  const shots:number[]=[],labels:string[]=[];
  let lastLabel='';
  // 规则视野内的活体；远近和方位用于复核，距离值不是屏上读数。
  function sight() {
    return g.enemies.filter(e=>g.visible(e.at) && e.hp>0)
      .map(e=>({at:{...e.at},chasing:e.alert.intent==='chase',range:distance(g.at,e.at),
        tag:e.alert.intent==='investigate'?'循声调查':e.alert.intent==='search'?'搜索':reaction[e.alert.level]+(e.alert.intent==='chase'?'·追击':'')}))
      .sort((a,b)=>a.range-b.range);
  }
  function observe() {
    const seen=sight().map(e=>`${e.at.x<g.at.x?'西':'东'}${e.range.toFixed(1)}m${e.tag}`);
    split=`${g.tick} z=${g.at.z.toFixed(1)} ${seen.join('/')||'无可见活体'}`;
  }
  function step(input:Input={},clear=false) {
    assert.ok(!g.end);
    const before=[g.at,...team.map(p=>p.at)],tick=g.tick,count=g.report.shots;
    const cmd={...input};
    if(air.ready) {
      if(!tick && drone)cmd.drone=drone;
      if(recall && g.clue && g.clueAt===tick && g.drone.phase==='scan')cmd.drone='north'; // G
      const react=fire==='追击' || fire==='清眼前再反击' || (fire==='等回报再反击' && g.clue);
      const target=clear?sight()[0]:react?sight().find(e=>e.chasing && e.range<=10):undefined;
      if(target){cmd.aim=target.at;cmd.shoot=true;}
    }
    g.step(cmd);
    assert.equal(g.tick,tick+1);
    [g.at,...team.map(p=>p.at)].forEach((p,i)=>{
      assert.ok(clinicPass(before[i],p,g.doors) && distance(before[i],p)<.11,`${label} 第${g.tick}步位移异常`);
    });
    for(const p of team)if(p.arrived)assert.ok(onStep(p.at,g.doors));
    metres+=distance(before[0],g.at);
    if((input.dx || input.dz) && !g.moving)blocked++;
    if(g.drone.phase==='back')back ||=g.tick;
    if(g.report.shots!==count)shots.push(g.tick);
    if(g.hurt)hit ||=g.tick;
    if(air.ready && !g.end && !chase) {
      const seen=sight();
      if(seen.some(e=>e.chasing))chase=g.tick;
      if(g.carrying && !rear && !east && !drone && fire==='不射' && wait===90) {
        const text=seen.map(e=>e.tag).join('/');
        if(text!==lastLabel)labels.push(`${g.tick}:${text||'无'}`);
        lastLabel=text;
      }
    }
  }
  function walk(n:number,key:Input={},clear=false) {
    assert.ok(Number.isInteger(n) && n>=0);
    for(let i=0;i<n && !g.end;i++)step(key,clear);
  }
  g.step({skipDrop:true});assert.ok(air.ready && !g.tick);
  walk(80,D,fire==='边走边清');walk(85,W,fire==='边走边清');
  if(fire==='停步预清' || fire==='停步不射')walk(60,{},fire==='停步预清');
  walk(45,W,fire==='边走边清' || fire==='只清眼前' || fire==='清眼前再反击');
  step(E);assert.ok(g.doors.front);
  walk(32,W);walk(19,A);step(E);walk(41,W);walk(35,D);step(E);walk(11,D);step(E);
  assert.ok(g.carrying && team.every(inField),`${label} 接应失败`);
  const order={kind:'move' as const,ids:team.map(p=>p.id),to:g.objective};
  assert.equal(g.convoy.preview(order,g),'');step({orders:[order]});walk(wait);
  if(!g.end && rear) {
    // 两名步行者仍走原路。战士绕药柜开后门，沿东巷下行至机身以北再向西。
    walk(45,A);walk(39,W);walk(50,D);step(E);assert.ok(g.doors.rear);observe();
    walk(watch);walk(30,W);walk(rear,D);walk(300,S);walk(rear-30,A);walk(89,S);
  } else if(!g.end) {
    walk(69,A);walk(62,S);walk(28,D);
    // 总 S258、D75。沿用原地标：从关正门切回 F 放下伤员，西侧仍有可见睡眠者。
    // 门旁现在也会提醒负重，不能把门内首次出现提醒误当作已经走出门框。
    let n=0,gate=false,cue=false;
    while(!g.end && n<258) {
      gate ||= g.action.includes('关正门');
      cue=typeof south==='number'?n>=south:south==='见追击'?!!chase:
        gate && g.action.includes('放下伤员') && g.action.includes('负重') && sight().some(e=>e.at.x<g.at.x && e.tag==='睡眠');
      if(cue)break;
      step(S);n++;
    }
    if(!g.end)observe();
    const side=cue?east:0;
    walk(watch);walk(side,D);walk(258-n,S);walk(75-side,D);
  }
  if(!g.end && g.canRelay) {
    step(E);assert.ok(g.convoy.patientAt);step(E);assert.ok(air.review && !air.evacuated);
    const manifest=air.boarded.slice();step({departure:'confirm'});walk(duration-1);
    assert.deepEqual(air.boarded,manifest);assert.ok(g.end);
  }
  // 门框挡路导致输入耗尽不是阵亡；结局和名单只作回放后的诊断。
  if(labels.length)console.log('未清直走 · 背负后规则可见标签变化：'+labels.join(' '));
  const outcome=g.end??`未到踏板(${g.at.x.toFixed(2)},${g.at.z.toFixed(2)})`;
  const ids=['yu','shen','zhang'] as const;
  const boarding=ids.map(id=>air.boarded.find(p=>p.id===id)?.tick??'—');
  const saved=ids.map(id=>Number(air.clear && air.boarded.some(p=>p.id===id)));
  assert.equal(saved.reduce<number>((n,v)=>n+v,0),air.evacuated);
  const {yu,shen}=g.convoy.log;
  console.log(`${label} | 架次${initial.flights-g.drone.left} 回报${g.clueAt||'—'} 转返${back||'—'} 可见追击${chase||'—'} 分岔${split}`+
    ` | 步/手耗弹${initial.rifle-g.combat.rifle.mag}/${initial.pistol-g.combat.pistol.mag} 开火${shots.join(',')||'—'}`+
    ` | 战/俞/沈首伤${hit||'—'}/${yu.wounded||'—'}/${shen.wounded||'—'} 余血${[g.hp,...team.map(p=>p.hp)].join('/')} 治疗${g.convoy.aid.treated}`+
    ` | ${metres.toFixed(1)}m 受阻${blocked}步 ${g.tick} ${outcome} 俞/沈/张登机${boarding.join('/')} 实撤${saved.join('/')}`);
}

// 同路、同射击策略下只改放飞/召回。门廊另对照收到回报才反击。
for(const fire of ['不射','追击'] as const) {
  trial({fire});
  for(const drone of ['north','porch'] as const){trial({drone,fire});trial({drone,fire,recall:true});}
}
trial({drone:'porch',fire:'等回报再反击'});
for(const fire of ['停步预清','停步不射','边走边清','只清眼前','清眼前再反击'] as const)trial({fire});
// 以半米和半秒为单位抽查位置/时刻，不扫描逐步最优解。
for(const east of [8,15,22])trial({east});
for(const south of [25,55,70,'见追击'] as const)trial({south,east:15});
for(const wait of [75,105])trial({wait,east:15});
for(const watch of [0,15,30])trial({south:'负重提示',watch,east:15});
for(const east of [0,15,22])trial({wait:0,east});
trial({east:15,drone:'north'});
// 后门：更靠东和更靠内各一条。另用固定停一秒控制开门后受阻的影响。
for(const rear of [100,120])trial({rear});
trial({rear:100,fire:'追击'});
for(const fire of ['不射','追击'] as const) {
  trial({rear:120,drone:'north',fire});
  trial({rear:120,drone:'north',fire,recall:true});
  trial({rear:120,watch:30,fire});
  trial({rear:120,watch:30,drone:'north',fire});
}
