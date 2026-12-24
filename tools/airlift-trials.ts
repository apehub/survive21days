// node --import tsx tools/airlift-trials.ts  ·  确定性输入对照，不是平衡门槛或真人样本。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {clinicLight,clinicPass} from '../src/chapter/clinic';
import {distance} from '../src/chapter/pursuit';
import {inField} from '../src/chapter/convoy';
import type {ResidentId} from '../src/chapter/escort';

type Last={joined:boolean;route:'leave'|'remote'|'return'|'fast'};
type Trial={early?:boolean;skipWait?:boolean;skipClear?:boolean;afterCancel?:'near'|'clinic'|'original'|number;last?:Last};
const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};

function trial(label:string,{early,skipWait,skipClear,afterCancel,last}:Trial={}) {
  const g=new ClinicRun('foot','air'),air=g.air!,team=g.convoy.people;
  const warnings=new Map<string,number>(),sent:number[]=[];
  let afterReview=0,metres=0;
  const positions=()=>[g.at,...team.map(p=>p.at)];
  function run(n:number,input:Input={}) {
    assert.ok(Number.isInteger(n) && n>=0);
    for(let i=0;i<n && !g.end;i++) {
      const before=positions();
      g.step(input);
      positions().forEach((p,j)=>{
        assert.ok(clinicPass(before[j],p,g.doors) && distance(before[j],p)<.11,`${label} 第 ${g.tick} 步通行异常`);
      });
      if(afterReview)metres+=distance(before[0],g.at);
      for(const p of team) {
        if(p.arrived)assert.ok(onStep(p.at,g.doors));
        if(air.ready && p.id===air.leader && /受阻|让出/.test(p.status) && !warnings.has(p.status))
          warnings.set(p.status,g.tick);
      }
    }
  }
  function send(id?:ResidentId) { // T → Enter，单选或全部在场的已接应步行者。
    const ids=team.filter(p=>inField(p) && (!id || p.id===id)).map(p=>p.id);
    const order={kind:'move' as const,ids,to:g.objective};
    assert.ok(ids.length && air.ready && !g.end);
    assert.equal(g.convoy.preview(order,g),'');
    run(1,{orders:[order]});sent.push(g.tick);
  }
  function moveAfterCancel(route:NonNullable<Trial['afterCancel']>) {
    if(route==='original')run(23,A);
    send();
    if(route==='clinic') {
      run(50,A);run(172,W);assert.equal(clinicLight(g.at),'inside');
      run(172,S);run(50,D);
    } else if(route==='original') {
      run(410);run(23,D);
    } else {
      // 等时组把南移和复位都算进 280 步，近机组保留原观测窗口。
      const n=route==='near'?10:route;
      run(n,S);run(route==='near'?258:280-2*n);run(n,W);
    }
  }
  function backForYu({joined,route}:Last) {
    // 等时组把去程和接应留出相同的 242 步，第 243 步才给俞平下令。
    if(route==='return') {
      run(50,A);run(172,W);run(19,A);assert.equal(clinicLight(g.at),'inside');
      if(!joined)assert.equal(g.pendingContact?.id,'yu');
      run(1,joined?{}:E);send('yu');
      run(10);run(19,D);run(172,S);run(50,D);
    } else {
      if(route==='remote')run(242);
      if(team.some(inField))send('yu');else run(1); // 无合法对象时只等，不伪造远令。
      run(10,S);run(route==='fast'?211:231);run(10,W);
    }
  }
  // 同 tests/chapter-airlift.test.ts 的 extract：地面落地、普通步行、正门进出。
  g.step({skipDrop:true});assert.ok(air.ready && g.tick===0);
  run(80,D);run(85,W);
  if(!skipClear) {
    run(11,{aim:{x:-2.5,z:8.75},shoot:true});run(10);
    run(11,{aim:{x:6.4,z:9.46},shoot:true});run(28);
  }
  const contactYu=last?.joined??true;
  run(45,W);run(1,E);run(32,W);run(19,A);run(1,contactYu?E:{});
  run(41,W);run(35,D);run(1,E);run(11,D);run(1,E);
  assert.ok(g.carrying && team.every(p=>p.seen && p.joined===(p.id==='shen' || contactYu)),`${label} 接应状态不符`);
  if(last)send('shen');else if(early)send();else run(1);
  if(!skipWait)run(90);
  run(69,A);run(62,S);run(28,D);run(258,S);run(75,D);
  if(!g.end) {
    assert.ok(g.canRelay,`${label} 未到踏板`);
    run(1,E);run(1,E);
    assert.ok(air.review && g.convoy.patientAt && !air.evacuated);
    afterReview=g.tick;
    if(last) {
      const check=g.departureCheck!;
      assert.ok(g.convoy.log.shen.arrived && !g.convoy.log.yu.arrived && !check.unverified && !check.waiting);
      assert.equal(check.outside,Number(last.joined));
      console.log(`首核 ${label} | ${g.ledger.join('；')} | ${JSON.stringify(check)}`);
    }
    if(afterCancel!==undefined || (last && last.route!=='leave')) {
      run(1,{departure:'cancel'});assert.ok(air.ready && g.tick===afterReview);
      if(last)backForYu(last);
      else if(afterCancel!==undefined)moveAfterCancel(afterCancel);
      run(1,E);assert.ok(air.review,`${label} 未重新核对`);
    }
    const manifest=air.boarded.slice();
    run(1,{departure:'confirm'});run(duration-1);
    assert.deepEqual(air.boarded,manifest);
  }
  assert.ok(g.end,`${label} 未到终局`);
  assert.equal(air.evacuated,g.end==='departed'?air.passengerCount:0);
  const {yu,shen}=g.convoy.log,r=g.report;
  const hints=Array.from(warnings,([s,t])=>`${s}@${t}`).join('；');
  const contact=last?` | 俞平接应${yu.joined||'-'} 出门${yu.exit||'-'}`:'';
  console.log(`${label} | ${g.tick} ${g.end} 撤${air.evacuated} | 下令${sent.join('/')||'-'} 首核${afterReview||'-'} 核后${metres.toFixed(1)}m${contact}`+
    ` | 登机(俞/沈/张) ${yu.arrived||'-'}/${shen.arrived||'-'}/${g.convoy.patientAt||'-'}`+
    ` | 受伤(战/俞/沈) ${r.damage}/${yu.lost}/${shen.lost} 战士余${g.hp} 治疗${g.convoy.aid.treated} 耗弹${r.shots}`+
    ` | ${g.ledger.join('；')}${hints?' | '+hints:''}`);
}

trial('直接关舱');
trial('原测试侧移',{afterCancel:'original'});
trial('近机让路',{afterCancel:'near'});
trial('折返前厅',{afterCancel:'clinic'});
for(const n of [0,6,7,10])trial(`等时南移${n}步`,{afterCancel:n});
trial('床旁下令',{early:true});
trial('床旁下令不等',{early:true,skipWait:true});
trial('不预清床旁下令',{early:true,skipClear:true});

// 先单派沈岚、背张伯登机。仅改变俞平首次接应及核对后的行动。
for(const joined of [false,true]) {
  const state=joined?'已接应':'只目击';
  trial(`${state}·等时机旁`,{last:{joined,route:'remote'}});
  trial(`${state}·等时折返`,{last:{joined,route:'return'}});
}
trial('只目击·直接关舱',{last:{joined:false,route:'leave'}});
trial('已接应·立刻远令',{last:{joined:true,route:'fast'}});
