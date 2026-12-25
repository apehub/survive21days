// node --import tsx tools/witness-trials.ts · 固定按键复跑；只用当步通知、接应日志与实际目击核对证据。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {clinicPass} from '../src/chapter/clinic';
import {inField,residentPlace} from '../src/chapter/convoy';
import {dayLimit} from '../src/chapter/mission';
import {distance} from '../src/chapter/pursuit';

type Plan='带俞早撤'|'等时机旁'|'回查车侧'|'回查直走'|'顺路内查'|'床边齐发'|
  '仅见俞'|'北窗仅见俞'|'先见张再接俞'|'回查只见张'|'后门未接俞';
const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};
const metres=(n:number)=>Number(n.toFixed(2));

function trial(plan:Plan) {
  const g=new ClinicRun('foot','air'),air=g.air!,group=g.convoy,team=group.people;
  const {yu,shen}=group.log,north=plan==='北窗仅见俞',seen={yu:0,shen:0,zhang:0};
  const supplies=()=>[g.combat.rifle.mag+g.combat.rifle.reserve,g.combat.pistol.mag+g.combat.pistol.reserve,g.drone.left,group.aid.packs];
  const health=()=>[g.hp,...team.map(p=>p.hp)],positions=()=>[g.at,...team.map(p=>p.at)].map(p=>({...p}));
  const initial=supplies(),hp=health(),orders:string[]=[];
  let talk=0,ward=0,chase=0,walked=0,carried=0;
  function step(input:Input={}) {
    assert.ok(!g.end,plan);
    const tick=g.tick,before=positions(),loaded=g.carrying,contact=g.pendingContact;
    g.step(input);
    assert.equal(g.tick,tick+Number(input.departure!=='cancel'));
    positions().forEach((p,i)=>assert.ok(clinicPass(before[i],p,g.doors) && distance(before[i],p)<.11,`${plan} ${g.tick} 通行异常`));
    if(input.dx || input.dz)assert.ok(g.moving,`${plan} ${g.tick} 受阻`);
    const moved=distance(before[0],g.at);
    walked+=moved;if(loaded)carried+=moved;
    if(g.explored.ward)ward ||=g.tick;
    for(const p of team) {
      assert.ok(p.id==='yu' || p.id==='shen','诊所空运不应出现其他步行者');
      if(p.seen && !seen[p.id]) {assert.ok(g.visible(p.at));seen[p.id]=g.tick;}
      if(p.arrived)assert.ok(onStep(p.at,g.doors));
    }
    if(g.seen && !seen.zhang){assert.ok(g.visible(g.patient));seen.zhang=g.tick;}
    if(yu.joined && !talk) {
      assert.ok(input.interact && contact?.id==='yu' && seen.yu && g.visible(contact.at));
      assert.equal(residentPlace(contact),'前厅');assert.equal(yu.joined,g.tick);
      assert.equal(g.notice?.text,'俞平：“我在门边等你。里面还有人。”');talk=g.tick;
    }
    if(!talk)assert.doesNotMatch(g.notice?.text??'',/里面还有人/);
    if(!chase && g.enemies.some(e=>e.hp>0 && g.visible(e.at) && e.alert.intent==='chase'))chase=g.tick;
    if(!air.clear){assert.equal(air.evacuated,0);assert.equal(group.lampRecord.reply,'');}
  }
  function walk(n:number,key:Input={}) {for(let i=0;i<n && !g.end;i++)step(key);}
  function send() { // T → Enter，包含已接应、仍在现场的所有步行者；指令占一步。
    const ids=team.filter(inField).map(p=>p.id),order={kind:'move' as const,ids,to:g.objective};
    assert.ok(air.ready && ids.length);assert.equal(group.preview(order,g),'');
    step({orders:[order]});orders.push(`${g.tick}:${ids.join('+')}`);
  }
  const tickets=()=>air.boarded.map(t=>({...t}));
  function review() {
    assert.ok(g.atHatch && !g.carrying);step(E);assert.ok(air.review);
    const check=g.departureCheck!,ledger=g.ledger;
    assert.equal(check.remainingTicks,dayLimit-g.tick);assert.equal(check.boarded,air.boarded.length);
    if(!seen.shen)assert.doesNotMatch(JSON.stringify({ledger,check}),/沈岚/);
    if(!seen.zhang)assert.doesNotMatch(JSON.stringify({ledger,check}),/张伯/);
    return {tick:g.tick,talk,seen:{...seen},at:positions(),m:metres(walked),hp:health(),stock:supplies(),tickets:tickets(),ledger,check};
  }
  const reviews:ReturnType<typeof review>[]=[];
  const fork=()=>({tick:g.tick,at:positions(),hp:health(),stock:supplies(),tickets:tickets(),load:g.carrying});
  let street:ReturnType<typeof fork>|undefined;
  function search() {
    walk(41,W);walk(35,D);assert.equal(g.pendingContact?.id,'shen');step(E);assert.equal(shen.joined,g.tick);
    walk(11,D);step(E);assert.ok(g.carrying);send();walk(69,A);walk(62,S);walk(28,D);walk(40,S);
    street=fork(); // 直走与车侧都走到这里，比较同一站位、同一步下的横移时机。
    if(plan==='回查直走'){walk(218,S);walk(75,D);}else carSide();
  }
  function carSide(){walk(15,D);walk(218,S);walk(60,D);}
  g.step({skipDrop:true});assert.ok(air.ready && !g.tick);
  if(plan==='后门未接俞') {
    walk(30,A);walk(248,W);walk(140,D);step(E);assert.ok(g.doors.rear);
    walk(21,S);walk(31,A);walk(24,S);walk(17,D);step(E);assert.equal(shen.joined,g.tick);
    walk(11,D);step(E);assert.ok(g.carrying);walk(69,A);walk(62,S);walk(28,D);
    walk(20,S);step(E);assert.ok(g.doors.front);send();walk(20,S);carSide();
  } else {
    if(north)step({...D,drone:'north'});
    walk(north?79:80,D);walk(130,W);step(E);assert.ok(g.doors.front);walk(32,W);walk(19,A);
    if(plan==='先见张再接俞'){walk(15,W);walk(15,S);}
    assert.equal(g.pendingContact?.id,'yu');
    if(plan==='仅见俞' || north)walk(2); // 用等长空输入替换 E 与 T，不向未接应者发令。
    else {step(E);assert.ok(talk);if(plan!=='床边齐发')send();}
    if(plan==='顺路内查' || plan==='床边齐发')search();
    else {
      walk(30);walk(19,D);walk(172,S);walk(50,D);reviews.push(review());
      if(plan==='等时机旁' || plan.startsWith('回查')) {
        step({departure:'cancel'});assert.ok(air.ready);assert.deepEqual(tickets(),reviews[0].tickets);
        if(plan==='等时机旁')walk(824); // 再核对本身占第 825 步。
        else {
          walk(50,A);walk(172,W);walk(19,A);
          if(plan==='回查只见张'){walk(15,W);walk(15,S);walk(19,D);walk(172,S);walk(50,D);}
          else search();
        }
      }
    }
  }
  if(!g.end) {
    if(g.carrying){assert.ok(g.canRelay);step(E);assert.equal(group.patientAt,g.tick);}
    if(!air.review)reviews.push(review());
    const locked=tickets(),tick=g.tick;
    step({departure:'confirm'});walk(duration-2);assert.ok(!air.clear && !g.end);step();
    assert.equal(g.tick,tick+duration);assert.equal(g.end,'departed');assert.deepEqual(tickets(),locked);
  } else assert.equal(g.end,'recall');
  assert.equal(g.report.met,seen.zhang);assert.equal(yu.joined,talk);
  const ids=air.boarded.map(t=>t.id),saved=air.clear?ids:[];
  const boarded=[yu.arrived,shen.arrived,group.patientAt];
  assert.deepEqual(boarded,['yu','shen','zhang'].map(id=>air.boarded.find(t=>t.id===id)?.tick??0));
  assert.equal(ids.length,new Set(ids).size);assert.equal(air.evacuated,saved.length);
  assert.equal(!!group.lampRecord.reply,saved.includes('shen') && saved.includes('zhang'));
  const loss=[g.report.damage,yu.lost,shen.lost],cost=supplies().map((n,i)=>initial[i]-n);
  assert.deepEqual(cost,[0,0,Number(north),0]);assert.equal(g.report.shots+g.report.swings+group.aid.treated,0);
  assert.deepEqual(health(),hp.map((n,i)=>n-loss[i]));assert.deepEqual(loss,[plan==='回查直走'?120:0,0,0]);
  const firstHit=group.incidents.find(e=>e.kind==='hit')?.tick,m=metres(walked),load=metres(carried);
  const after=metres(m-reviews[0].m);
  console.log(`${plan} | 窗讯${g.clueAt||'—'} 内间探索标记${ward||'—'} 首见俞/沈/张${Object.values(seen).map(n=>n||'—').join('/')}`+
    ` 接俞口述${talk||'—'} 接沈${shen.joined||'—'} 背张${g.report.firstLift||'—'} T ${orders.join('、')||'—'}`+
    ` | 核对${reviews.map(r=>r.tick).join('/')} 总/负重/首核后${m}/${load}/${after}m 登机俞/沈/张${boarded.map(n=>n||'—').join('/')}`+
    ` | 可见追击${chase||'—'} 首伤${firstHit||'—'} 累伤战/俞/沈${loss.join('/')} 余血${health().join('/')} 步/手/架次/包耗${cost.join('/')}`+
    ` | ${g.tick} ${g.end} 实撤${saved.join('/')||'无'} 两灯回执${group.lampRecord.reply?'有':'无'}`);
  return {reviews,street,seen,talk,ward,orders,m,load,after,boarded,saved,chase,firstHit,tick:g.tick,clue:g.clue,clueAt:g.clueAt};
}

const early=trial('带俞早撤'),wait=trial('等时机旁'),back=trial('回查车侧'),straight=trial('回查直走');
const first=early.reviews[0];
assert.deepEqual([first.tick,first.talk,first.m,first.seen],[536,263,50.2,{yu:227,shen:0,zhang:0}]);
assert.ok(first.check.unverified && !first.check.outside && !first.check.carry && !first.check.meet.length);
assert.deepEqual(first.tickets,[{id:'yu',tick:485}]);
for(const other of [wait,back,straight])assert.deepEqual(other.reviews[0],first);
assert.deepEqual([early.tick,early.saved],[626,['yu']]);assert.deepEqual(wait.saved,early.saved);
assert.deepEqual([wait.reviews[1].tick,back.reviews[1].tick,wait.tick,back.tick],[1361,1361,1451,1451]);
assert.deepEqual(wait.reviews[1].seen,first.seen);assert.deepEqual(wait.reviews[1].tickets,first.tickets);
assert.deepEqual([wait.after,back.after,back.load,back.m],[0,65.6,32.8,115.8]);
assert.deepEqual([back.seen.zhang,back.seen.shen,back.orders],[792,793,['264:yu','867:shen']]);
assert.deepEqual(back.boarded,[485,1136,1360]);assert.deepEqual(back.saved,['yu','shen','zhang']);
assert.equal(back.street?.tick,1066);assert.deepEqual(straight.street,back.street);
assert.deepEqual(straight.orders,back.orders);assert.deepEqual(straight.boarded,[485,1136,0]);
assert.deepEqual([straight.chase,straight.firstHit,straight.tick,straight.saved],[1120,1183,1349,[]]);
const onward=trial('顺路内查'),together=trial('床边齐发');
assert.deepEqual([onward.tick,together.tick,onward.m,together.m],[938,937,67.6,67.6]);
assert.deepEqual(onward.orders,['264:yu','354:yu+shen']);assert.deepEqual(together.orders,['353:yu+shen']);
for(const fast of [onward,together])assert.deepEqual(fast.saved,back.saved);
assert.deepEqual(onward.boarded,[488,622,847]);assert.deepEqual(together.boarded,[577,621,846]);

// 证据反例：目击不是口述，核对仍有未知项也不能抹掉已经见过张伯的事实。
const only=trial('仅见俞'),drone=trial('北窗仅见俞');
assert.equal(drone.clueAt,193);assert.match(drone.clue,/北窗.*疑似/);
for(const noTalk of [only,drone]) {
  assert.deepEqual([noTalk.talk,noTalk.seen,noTalk.reviews[0].tick,noTalk.tick,noTalk.saved],[0,first.seen,536,626,[]]);
  assert.deepEqual(noTalk.reviews[0].check.meet,[{name:'俞平',place:'前厅'}]);
}
const before=trial('先见张再接俞'),glimpse=trial('回查只见张'),rear=trial('后门未接俞');
assert.deepEqual(glimpse.reviews[0],first);
assert.deepEqual([before.seen.zhang,before.talk,glimpse.seen.zhang,glimpse.talk],[277,293,792,263]);
for(const partial of [before,glimpse]) {
  const {check}=partial.reviews.at(-1)!;
  assert.ok(check.carry && check.unverified && !partial.seen.shen);assert.deepEqual(partial.saved,early.saved);
}
assert.deepEqual([rear.ward,rear.seen,rear.talk,rear.saved],[420,{yu:463,shen:478,zhang:483},0,['shen','zhang']]);
assert.ok(!rear.reviews[0].check.unverified && rear.reviews[0].check.meet[0]?.name==='俞平');
