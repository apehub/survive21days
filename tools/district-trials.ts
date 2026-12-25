// node --import tsx tools/district-trials.ts · 无画面，一条路线一次出勤。坐标只做事后核查。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {apronPoints,clinicLight,clinicPass,shopPoints,type Point} from '../src/chapter/clinic';
import {inField} from '../src/chapter/convoy';
import {dayLimit} from '../src/chapter/mission';
import {distance} from '../src/chapter/pursuit';

const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};
const metres=(n:number)=>Number(n.toFixed(2));
// 这里只走四向；空手一步 3 格，负重 2 格，每格 1/30 米。相反方向重复走同一小段也算。
class Trail {
  private edges=new Set<string>();
  length=0;load=0;repeat=0;
  record(a:Point,b:Point,loaded:boolean) {
    const d=distance(a,b);if(!d)return;
    assert.ok((a.x===b.x || a.z===b.z) && Math.abs(d-(loaded?2:3)/30)<1e-8);
    this.length+=d;if(loaded)this.load+=d;
    const axis=a.x===b.x?'z':'x',line=axis==='x'?a.z:a.x;
    const key=`${axis}:${Math.round(line*30)}:`;
    for(let i=Math.round(30*Math.min(a[axis],b[axis]));i<Math.round(30*Math.max(a[axis],b[axis]));i++) {
      if(this.edges.has(key+i))this.repeat+=1/30;
      else this.edges.add(key+i);
    }
  }
  summary(){return [this.length,this.load,this.repeat].map(metres);}
}

type Plan='交人即撤'|'机旁等时'|'折返晚派'|'交人折返'|'折返让行'|'背张顺访'|'街边放张'|
  '先齐单派'|'先齐随行'|'背张贴车'|'背张迟转'|'先齐贴车'|'随行贴车'|'单派直走'|'随行直走'|
  '同程背张'|'同程放张'|'车尾放张'|'晚派即撤'|'晚派等时'|'晚派让行';
function trial(plan:Plan,wait=0) {
  const g=new ClinicRun('foot','district'),air=g.air!,group=g.convoy,team=group.people;
  const {yu,shen,qi}=group.log,guard=team.find(p=>p.id==='qi')!;
  assert.ok(qi && guard);assert.deepEqual(team.map(p=>p.id),['yu','shen','qi']);
  g.step({skipDrop:true});assert.ok(air.ready && g.tick===0 && g.doors.shop===false);
  assert.deepEqual(g.at,apronPoints.landing);
  const stock=()=>[g.combat.rifle.mag+g.combat.rifle.reserve,g.combat.pistol.mag+g.combat.pistol.reserve,g.drone.left,group.aid.packs];
  const health=()=>[g.hp,...team.map(p=>p.hp)],positions=()=>[g.at,...team.map(p=>p.at)].map(p=>({...p}));
  const trail=new Trail(),initial=stock(),hp=health(),orders:string[]=[],seen={yu:0,shen:0,qi:0,zhang:0};
  assert.deepEqual(hp,[120,80,80,80]);assert.deepEqual(initial,[72,30,2,2]);
  const tickets=()=>air.boarded.map(t=>({...t}));
  const snapshot=()=>({tick:g.tick,at:positions(),doors:{...g.doors},seen:{...seen},hp:health(),stock:stock(),
    tickets:tickets(),m:trail.summary(),load:g.carrying,ledger:g.ledger,check:g.departureCheck});
  const reviews:ReturnType<typeof snapshot>[]=[];
  let blocked=0,firstBlock=0,chase=0,door=0,entered=0,stuck=0;
  const lifts:number[]=[];
  function step(input:Input={}) {
    assert.ok(!g.end,plan);
    const tick=g.tick,before=positions(),loaded=g.carrying,count=air.passengerCount;
    g.step(input);
    assert.equal(g.tick,tick+Number(input.departure!=='cancel'));
    assert.equal(g.air,air);assert.equal(g.convoy,group);
    if(count!==air.passengerCount) {
      assert.equal(air.passengerCount,count+1);
      const t=air.boarded[count];assert.equal(t.tick,g.tick);
      if(t.id==='zhang')assert.ok(input.interact && loaded && g.atHatch);
      else assert.ok(group.log[t.id]?.joined && seen[t.id]);
    }
    positions().forEach((p,i)=>assert.ok(clinicPass(before[i],p,g.doors) && distance(before[i],p)<.11,`${plan} ${g.tick} 通行异常`));
    trail.record(before[0],g.at,loaded);
    if((input.dx || input.dz) && !g.moving){firstBlock ||=g.tick;blocked++;}
    if(!loaded && g.carrying)lifts.push(g.tick);
    if(inField(guard)) {
      if(clinicLight(guard.at)==='inside')entered ||=g.tick;
      if(guard.status.includes('受阻'))stuck ||=g.tick;
    }
    for(const p of team) {
      if(p.seen && !seen[p.id]){assert.ok(g.visible(p.at));seen[p.id]=g.tick;}
      if(p.arrived)assert.ok(onStep(p.at,g.doors));
    }
    if(g.seen && !seen.zhang){assert.ok(g.visible(g.patient));seen.zhang=g.tick;}
    if(!chase && g.enemies.some(e=>e.hp>0 && g.visible(e.at) && e.alert.intent==='chase'))chase=g.tick;
    if(!air.clear)assert.equal(air.evacuated,0);
  }
  function walk(n:number,key:Input={}) {for(let i=0;i<n && !g.end;i++)step(key);}
  function command(follow=false) {
    const ids=team.filter(inField).map(p=>p.id);
    const order=follow?{kind:'follow' as const,ids}:{kind:'move' as const,ids,to:g.objective};
    assert.ok(ids.length && air.ready);assert.equal(group.preview(order,g),'');
    step({orders:[order]});orders.push(`${g.tick}:${follow?'Z':'T'} ${ids.join('+')}`);
  }
  function review() {
    assert.ok(g.atHatch && !g.carrying);step(E);assert.ok(air.review);
    const check=g.departureCheck!;
    assert.equal(check.boarded,air.boarded.length);assert.equal(check.remainingTicks,dayLimit-g.tick);
    if(!seen.qi)assert.doesNotMatch(JSON.stringify([check,g.ledger]),/齐越/);
    reviews.push(snapshot());
  }
  function clinic(north:number) {
    walk(north,W);step(E);assert.ok(g.doors.front);
    walk(32,W);walk(19,A);assert.equal(g.pendingContact?.id,'yu');step(E);assert.equal(yu.joined,g.tick);
    walk(41,W);walk(35,D);assert.equal(g.pendingContact?.id,'shen');step(E);assert.equal(shen.joined,g.tick);
    walk(11,D);step(E);assert.ok(g.carrying);command();
    walk(69,A);walk(62,S);walk(28,D);walk(40,S);
  }
  let contact:ReturnType<typeof snapshot>|undefined,drop:ReturnType<typeof snapshot>|undefined;
  const defer=plan.startsWith('晚派'),samePath=plan.startsWith('同程'),outside=defer || plan==='折返晚派';
  function shop(follow=false) {
    const loaded=g.carrying,n=samePath?(loaded?81:54):(loaded?83:55),east=loaded?39:26;
    assert.ok(distance(g.at,shopPoints.outside)<.06);assert.equal(g.nearDoor,'shop');
    step(E);door=g.tick;assert.ok(g.doors.shop && !guard.seen);
    walk(n,W);if(g.end)return;
    assert.ok(guard.seen && g.visible(guard.at)); // 过货架才向东靠近，不读取隐藏落点。
    walk(east,D);if(g.end)return;
    assert.equal(g.pendingContact?.id,'qi');step(E);
    assert.ok(guard.joined && guard.order==='hold' && g.carrying===loaded);
    assert.match(g.notice?.text??'',/卷帘门卡住了/);
    contact=snapshot();if(!outside)command(follow);
    walk(east,A);walk(n,S);if(outside)command();
  }
  function setDown(atVan=false) {
    step({lower:true});assert.ok(!g.carrying && !group.patientAt);
    const left={...g.patient};walk(110,D);
    if(atVan){walk(33,S);walk(40,D);}
    shop();
    if(atVan){walk(40,A);walk(33,W);}
    walk(110,A);assert.deepEqual(g.patient,left);assert.ok(g.canLift);step(E);assert.ok(g.carrying);
  }
  walk(80,D);walk(60,W);
  const fork=snapshot(),shopFirst=plan.startsWith('先齐') || plan.startsWith('随行') || plan==='单派直走';
  const nearVan=shopFirst && plan.endsWith('贴车');
  if(shopFirst) {
    walk(160,D);shop(plan.includes('随行'));assert.ok(!g.explored.lobby && !g.explored.ward && !g.yuReport);
    walk(40,A);if(nearVan)walk(33,W);walk(120,A);
  }
  clinic(nearVan?37:70);const gate=snapshot();
  if(!plan.endsWith('直走'))walk(15,D);
  walk(63,S);const van=snapshot(); // 车尾能向东通过；再往南 50 步是店外横街。
  const cross=plan==='背张贴车' || plan==='背张迟转';
  if(plan==='车尾放张')setDown(true);
  if(cross){const delay=plan==='背张迟转'?15:0;walk(delay,S);walk(165,D);walk(50-delay,S);}
  else walk(50,S);
  const street=snapshot();
  const putDown=plan==='街边放张' || plan==='同程放张' || defer;
  if(plan==='背张顺访' || plan==='同程背张' || putDown || cross) {
    walk(60,D);drop=snapshot();
    if(putDown)setDown();
    else {
      if(!cross)walk(165,D);
      shop();walk(165,A);
    }
    walk(105,S);
  } else {walk(105,S);walk(plan.endsWith('直走')?75:60,D);}
  if(!g.end && g.canRelay) {
    step(E);assert.equal(group.patientAt,g.tick);review();
    if(plan.includes('折返') || plan==='机旁等时' || plan==='晚派等时' || plan==='晚派让行') {
      step({departure:'cancel'});assert.ok(air.ready);assert.deepEqual(snapshot(),reviews[0]);
      if(plan==='机旁等时')walk(wait);
      else if(plan==='晚派等时')walk(100);
      else if(plan==='晚派让行'){walk(10,S);walk(80);walk(10,W);}
      else {
        walk(70,W);walk(110,D);shop();walk(110,A);
        if(plan==='折返让行')walk(30);
        walk(70,S);
        if(plan==='交人折返') {
          // 不掩盖按原步数返回却没站上踏板的失败。记录此时四张票，再继续走完。
          assert.deepEqual([g.tick,g.atHatch,air.evacuated,air.passengerCount,blocked],[1372,false,0,4,9]);
          assert.equal(metres(g.at.z),19.13);walk(9,S);
        }
      }
      if(!g.end && g.atHatch)review();
    }
  }
  if(air.review) {
    const locked=tickets(),tick=g.tick;
    step({departure:'confirm'});walk(duration-2);assert.ok(!air.clear && !g.end);step();
    assert.equal(g.tick,tick+duration);assert.equal(g.end,'departed');assert.deepEqual(tickets(),locked);
  }
  const ids=air.boarded.map(t=>t.id),saved=air.clear?ids:[];
  const boarded=[yu.arrived,shen.arrived,group.patientAt,qi.arrived];
  assert.deepEqual(boarded,['yu','shen','zhang','qi'].map(id=>air.boarded.find(t=>t.id===id)?.tick??0));
  assert.equal(ids.length,new Set(ids).size);assert.equal(air.evacuated,saved.length);
  for(const [i,t] of air.boarded.entries())if(i)assert.ok(t.tick-air.boarded[i-1].tick>=9);
  const loss=[g.report.damage,yu.lost,shen.lost,qi.lost],cost=stock().map((n,i)=>initial[i]-n);
  assert.deepEqual(cost,[0,0,0,0]);assert.equal(g.report.shots+g.report.swings+group.aid.treated,0);
  assert.deepEqual(health(),hp.map((n,i)=>n-loss[i]));
  const firstHit=group.incidents.find(e=>e.kind==='hit')?.tick,m=trail.summary();
  console.log(`${plan} | B 接俞/沈/背张 ${yu.joined}/${shen.joined}/${lifts.join('+')||'—'} C 开门/见/接齐 ${door}/${seen.qi}/${qi.joined} ${orders.join('、')}`+
    ` 齐出店/入诊所/首报受阻 ${qi.exit||'—'}/${entered||'—'}/${stuck||'—'}`+
    ` | 核对${reviews.map(r=>r.tick).join('/')||'—'} 总/负重/重走${m.join('/')}m 受阻${blocked}步 首阻${firstBlock||'—'}`+
    ` | 可见追击${chase||'—'} 首伤${firstHit||'—'} 累伤战/俞/沈/齐${loss.join('/')} 步/手/架次/包耗${cost.join('/')}`+
    ` | 登机俞/沈/张/齐${boarded.map(n=>n||'—').join('/')} ${g.tick} ${g.end??'未结算'} 实撤${saved.join('/')||'无'}`);
  return {fork,gate,van,street,drop,contact,reviews,blocked,firstBlock,orders,boarded,saved,m,loss,entered,stuck,lifts,chase,firstHit,tick:g.tick,end:g.end};
}

const early=trial('交人即撤'),back=trial('交人折返');
assert.deepEqual([early.reviews[0].tick,early.tick,early.boarded],[847,937,[577,621,846,0]]);
assert.equal(back.reviews.length,2);
const wait=trial('机旁等时',back.reviews[1].tick-early.reviews[0].tick-1);
const outside=trial('折返晚派'),yielding=trial('折返让行');
const loaded=trial('背张顺访'),put=trial('街边放张'),close=trial('背张贴车'),late=trial('背张迟转');
const sent=trial('先齐单派'),follow=trial('先齐随行'),sentNear=trial('先齐贴车'),followNear=trial('随行贴车');
const sentBad=trial('单派直走'),followBad=trial('随行直走');
const sameLoad=trial('同程背张'),samePut=trial('同程放张'),vanPut=trial('车尾放张');
const defer=trial('晚派即撤'),hold=trial('晚派等时'),aside=trial('晚派让行');
const four=[back,yielding,loaded,put,late,sent,follow,sentNear,followNear,sameLoad,samePut,vanPut,aside];
const three=[early,wait,outside,defer,hold],failed=[close,sentBad,followBad];
for(const r of [...four,...three,...failed]) {
  assert.deepEqual(r.fork,early.fork);assert.equal(r.fork.tick,140);
  if(failed.includes(r)) {
    assert.equal(r.end,'recall');assert.deepEqual(r.loss,[120,0,0,0]);assert.deepEqual(r.saved,[]);
  } else {
    assert.equal(r.end,'departed');assert.deepEqual(r.loss,[0,0,0,0]);
    assert.deepEqual([...r.saved].sort(),four.includes(r)?['qi','shen','yu','zhang']:['shen','yu','zhang']);
  }
}
// 核对后是同一架飞机，保持前三票；等到同一刻不能凭空增加第四票。
for(const r of [wait,back,outside,yielding]) {
  assert.deepEqual(r.reviews[0],early.reviews[0]);assert.deepEqual(r.reviews[1].tickets.slice(0,3),early.reviews[0].tickets);
}
assert.deepEqual([wait.tick,back.tick,back.firstBlock,back.boarded[3],outside.blocked,yielding.blocked],[1472,1472,1329,1370,0,0]);
assert.deepEqual(wait.m,early.m);assert.deepEqual(back.m,[119.8,32.8,34.8]);
assert.deepEqual(outside.contact,back.contact);assert.deepEqual(yielding.contact,back.contact);
assert.deepEqual(back.orders,['353:T yu+shen','1111:T qi']);
// 同一车尾、同一条街、同一暂放点分别作对照；同程组店内南北各走 5.4 米。
for(const r of [close,late,vanPut])assert.deepEqual(r.van,loaded.van);
assert.deepEqual([close.van.tick,close.chase,close.firstHit,close.tick,close.boarded],[630,746,824,993,[577,621,0,0]]);
assert.deepEqual(late.boarded,loaded.boarded);assert.equal(late.tick,loaded.tick);
for(const r of [put,loaded])assert.deepEqual(r.street,early.street);
for(const r of [put,samePut,sameLoad])assert.deepEqual(r.drop,loaded.drop);
assert.deepEqual([samePut.m,sameLoad.m,sameLoad.tick-samePut.tick],[[105.6,32.8,27.7],[105.6,70.8,27.7],188]);
assert.deepEqual(put.lifts,[352,1127]);assert.deepEqual(put.boarded,[577,621,1233,1194]);
// 只改变 T 在离店前还是离店后；若晚派再核，比较原地等与让出踏板。
for(const r of [defer,hold,aside])assert.deepEqual(r.contact,put.contact);
assert.deepEqual([put.tick,defer.tick,put.m],[1324,1324,defer.m]);
assert.deepEqual(defer.orders,['353:T yu+shen','1016:T qi']);
for(const r of [hold,aside])assert.deepEqual(r.reviews[0],defer.reviews[0]);
assert.deepEqual([hold.tick,aside.tick,hold.reviews[1].check?.waiting,aside.boarded[3]],[1425,1425,1,1267]);
// 先 C：先派和随行不改变战士路线，核查跟随者真进诊所；不能凭登机早推断能飞离。
for(const r of [follow,sentNear,followNear,sentBad,followBad])assert.deepEqual(r.contact,sent.contact);
assert.deepEqual([sent.contact?.tick,sent.entered,follow.entered,sent.tick,follow.tick],[383,0,746,1422,1422]);
assert.deepEqual(sent.boarded,[1062,1106,1331,643]);assert.deepEqual(follow.boarded,[1062,1114,1331,1100]);
assert.deepEqual(sentNear.boarded,sent.boarded);assert.deepEqual(followNear.boarded,follow.boarded);
assert.deepEqual(sentBad.gate,sent.gate);assert.deepEqual(followBad.gate,follow.gate);
for(const r of [sentBad,followBad])assert.deepEqual([r.chase,r.firstHit,r.tick,r.boarded.filter(Boolean).length],[1091,1154,1320,3]);
