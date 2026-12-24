// node --import tsx tools/aid-trials.ts · 只用普通步行、实际受击和真实照护结算，不预扣血。
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {duration,onStep} from '../src/chapter/airlift';
import {clinicPass} from '../src/chapter/clinic';
import {inField} from '../src/chapter/convoy';
import {distance} from '../src/chapter/pursuit';

// 数字是两轮定点射击间的空步；夹击组先少射一枪，俞平组只对上一行动步可见的目标开火。
type Start=10|90|120|'夹击'|'俞平'|'静行';
type Plan='先派'|'留守'|'打断'|'直送'|'背起即派'|'背起等完'|'背起分批';
type Route={north?:boolean;rear?:boolean;watch?:number;delay?:number|'不还击'};
const W={dz:-1},S={dz:1},A={dx:-1},D={dx:1},E={interact:true};
const west={shoot:true,aim:{x:-2.5,z:8.75}},east={shoot:true,aim:{x:6.4,z:9.46}};

function trial(start:Start,plan:Plan,wait=0,{north=false,rear=false,watch=60,delay=30}:Route={}) {
  const g=new ClinicRun('foot','air'),air=g.air!,group=g.convoy,team=group.people,aid=group.aid;
  const initial={packs:aid.packs,rifle:g.combat.rifle.mag,pistol:g.combat.pistol.mag,flights:g.drone.left};
  const label=`${start} ${plan} ${wait?'等时'+wait+'步 ':''}${north?'北窗':'不飞'} `+
    (rear?`后门停${watch} ${typeof delay==='number'?'反击延迟'+delay:delay}`:'正门');
  const positions=()=>[g.at,...team.map(p=>p.at)].map(p=>({...p}));
  const health=()=>[g.hp,...team.map(p=>p.hp)];
  const loss=()=>[g.report.damage,group.log.yu.lost,group.log.shen.lost];
  const first=health(),shots:number[]=[],wounds:number[]=[];
  let chase=0,moveBreak=0;
  function step(input:Input={},aim?:'眼前'|'追击'|'后门') {
    assert.ok(!g.end);
    const before=positions(),hp=health(),tick=g.tick,cmd={...input},count=group.careLog.length;
    if(north && !tick)cmd.drone='north';
    if(input===west || input===east) {
      const sign=input===west?-1:1;
      assert.ok(g.enemies.some(e=>g.visible(e.at) && e.hp>0 && (e.at.x-g.at.x)*sign>0),`${label} 第${tick}步未见定点方向目标`);
    }
    if(aim) {
      const target=g.enemies.filter(e=>g.visible(e.at) && e.hp>0 &&
        (aim==='眼前' || (e.alert.intent==='chase' && distance(g.at,e.at)<=10)))
        .sort((a,b)=>distance(g.at,a.at)-distance(g.at,b.at))[0];
      if(target && aim==='后门')chase ||=tick;
      if(target && (aim!=='后门' || (delay!=='不还击' && tick>=chase+delay))) {
        cmd.shoot=true;cmd.aim={...target.at};
      }
    }
    g.step(cmd);
    assert.equal(g.tick,tick+1);
    positions().forEach((p,i)=>assert.ok(clinicPass(before[i],p,g.doors) && distance(before[i],p)<.11,label));
    if(input.dx || input.dz)assert.ok(g.moving,`${label} 第${g.tick}步受阻`);
    for(const p of team)if(p.arrived)assert.ok(onStep(p.at,g.doors));
    if(g.hp<hp[0])wounds.push(g.tick);
    if(g.report.shots>shots.length)shots.push(g.tick);
    const care=group.careLog[count];
    if(care) {
      assert.equal(care.tick,g.tick);
      const i=care.candidate==='hero'?0:1;
      assert.equal(health()[i]-hp[i],care.amount);
      assert.ok(care.amount>0 && care.amount<=24);
    }
    assert.equal(initial.packs-aid.packs,group.careLog.length);
  }
  function walk(n:number,key:Input={},aim?:Parameters<typeof step>[1]) {
    assert.ok(Number.isInteger(n) && n>=0);
    for(let j=0;j<n && !g.end;j++)step(key,aim);
  }
  function order(who:'shen'|'yu'|'all',rally=false) {
    const ids=team.filter(p=>inField(p) && (who==='all' || who===p.id)).map(p=>p.id);
    const d=rally?{kind:'rally' as const,ids}:{kind:'move' as const,ids,to:g.objective};
    assert.ok(ids.length && air.ready);assert.equal(group.preview(d,g),'');step({orders:[d]});
  }
  g.step({skipDrop:true});assert.ok(air.ready && !g.tick);
  walk(80,D);walk(85,W);
  if(typeof start==='number' || start==='夹击') {
    if(start==='夹击'){walk(6,west);walk(95);step(west);walk(4);}
    else {walk(11,west);walk(start);}
    walk(11,east);walk(28);assert.equal(g.report.hits,6);
  }
  const counter=start==='俞平'?'追击':undefined;
  walk(45,W,counter?'眼前':undefined);step(E,counter);assert.ok(g.doors.front);
  walk(32,W,counter);walk(19,A,counter);step(E,counter);walk(41,W,counter);walk(35,D,counter);step(E,counter);
  assert.ok(team.every(inField));
  const contact={tick:g.tick,at:positions(),hp:health(),loss:loss(),progress:aid.ticks};
  const lift=()=>{walk(11,D,counter);step(E,counter);assert.ok(g.carrying);};
  const afterLift=plan==='背起即派' || plan==='背起等完' || plan==='背起分批';
  if(afterLift || start==='俞平')lift();
  if(start==='俞平')walk(148,{},counter);
  const fork={tick:g.tick,at:positions(),hp:health(),loss:loss(),shots:[...shots]};
  if(start==='俞平') {
    if(plan==='先派')order('shen');else step();
    order('yu',true);walk(139);order('all'); // Tab → 1 → C → Enter；两组都把俞平叫到床边。
  } else if(afterLift) {
    // 把原床旁 90 步挪到派令前，或只留沈岚，张伯始终在背上。
    if(plan==='背起即派'){order('all');walk(90);}
    if(plan==='背起等完'){walk(90);order('all');}
    if(plan==='背起分批'){order('yu');walk(89);order('shen');}
  } else {
    if(plan==='打断') {
      // 把 D11 里的第一步挪到进度 44 后；总东移、总停步和后续齐发时刻均不变。
      walk(43);assert.equal(aid.ticks,44);step(D);moveBreak=g.tick;
      assert.equal(aid.ticks,0);assert.equal(group.careLog.length,0);
      walk(wait-43);walk(10,D);step(E);
    } else {
      if(plan==='先派')order('shen'); // T → 2 → Enter；计入一次静止步。
      walk(wait-Number(plan==='先派'));lift();
    }
    order('all');
  }
  assert.ok(g.carrying);
  const depart={tick:g.tick,at:{...g.at},hp:health()};
  if(rear) {
    walk(45,A);walk(39,W);walk(50,D);step(E);assert.ok(g.doors.rear);
    walk(watch,{},'后门');walk(30,W,'后门');walk(120,D,'后门');walk(300,S,'后门');walk(90,A,'后门');walk(89,S,'后门');
  } else {
    walk(69,A);walk(62,S);walk(28,D);walk(40,S);
    const side=start==='静行'?15:0;
    walk(side,D);walk(218,S);walk(75-side,D);
  }
  if(!g.end) {
    assert.ok(g.canRelay,label);step(E);assert.ok(group.patientAt);step(E);assert.ok(air.review && !air.evacuated);
    const manifest=air.boarded.slice();step({departure:'confirm'});walk(duration-1);
    assert.deepEqual(air.boarded,manifest);assert.equal(g.end,'departed');
  } else assert.equal(g.end,'recall');
  const restored=['hero','yu','shen'].map(id=>group.careLog.reduce((n,c)=>n+(c.candidate===id?c.amount:0),0));
  const damage=loss(),hp=health();
  assert.equal(aid.treated,restored[0]+restored[1]);
  assert.deepEqual(hp,first.map((v,i)=>v-damage[i]+restored[i]));
  const onboard=['yu','shen','zhang'].map(id=>air.boarded.find(p=>p.id===id)?.tick??0);
  const saved=air.clear?air.boarded.map(p=>p.id).sort():[];
  assert.equal(air.evacuated,saved.length);
  const care=group.careLog.map(c=>`${c.tick}:${c.candidate}+${c.amount}`);
  const cost=[initial.rifle-g.combat.rifle.mag,initial.pistol-g.combat.pistol.mag,initial.flights-g.drone.left];
  console.log(`${label} | 接沈${contact.tick} 分岔${fork.tick} 血${fork.hp.join('/')} 打断${moveBreak||'—'} 背人出发${depart.tick}`+
    ` | 战/俞/沈首伤${[wounds[0],group.log.yu.wounded,group.log.shen.wounded].map(t=>t||'—').join('/')} 战士受击步${wounds.join(',')||'—'}`+
    ` 累伤${damage.join('/')} 恢复${restored.join('/')} 余血${hp.join('/')} 照护${care.join(',')||'—'} 余${aid.packs}包`+
    ` | 后门可见追击${chase||'—'} 开枪${shots.join(',')||'—'} 步枪/手枪/架次${cost.join('/')}`+
    ` | 俞/沈/张登机${onboard.map(n=>n||'—').join('/')} ${g.tick} ${g.end} 实撤${saved.join('/')||'无'}`);
  return {contact,fork,depart,care,hp,damage,cost,chase,onboard,saved,tick:g.tick};
}

// 比较分岔前全组站位、累计受伤、已开枪步数；出发时只要求战士位置和时钟相同。
function paired(start:Start,wait:number,route:Route={},interrupt=false) {
  const early=trial(start,'先派',wait,route),stay=trial(start,'留守',wait,route);
  const broken=interrupt?trial(start,'打断',wait,route):undefined;
  for(const other of broken?[early,broken]:[early]) {
    assert.deepEqual(other.contact,stay.contact);assert.deepEqual(other.fork,stay.fork);
    assert.deepEqual(other.depart.at,stay.depart.at);assert.equal(other.depart.tick,stay.depart.tick);
  }
  assert.deepEqual(early.care,[]);
  return {early,stay,broken};
}
const one=paired(90,44,{},true),two=paired(120,89,{},true);
assert.deepEqual(one.stay.care,['524:hero+20']);assert.deepEqual(one.broken!.care,[]);
assert.deepEqual(two.stay.care,['554:hero+24','599:hero+16']);assert.deepEqual(two.broken!.care,['599:hero+24']);
for(const {early,stay,broken} of [one,two]) {
  assert.equal(stay.saved.length,3);assert.deepEqual(early.saved,stay.saved);assert.equal(early.tick,stay.tick);
  assert.deepEqual(broken!.onboard,stay.onboard);assert.equal(broken!.tick,stay.tick);
}
const now=trial(120,'背起即派');
for(const plan of ['背起等完','背起分批'] as const) {
  const later=trial(120,plan);assert.deepEqual(later.fork,now.fork);
  assert.equal(later.tick,now.tick);assert.deepEqual(later.saved,now.saved);
  assert.deepEqual(later.care,['566:hero+24','611:hero+16']);
}
assert.deepEqual(now.care,[]);
for(const start of [120,10,'静行'] as const) {
  const fast=trial(start,'直送');assert.equal(fast.saved.length,3);assert.deepEqual(fast.care,[]);
  assert.ok(fast.tick<two.stay.tick);
  if(start!==120)assert.deepEqual(fast.damage,[0,0,0]);
  if(start==='静行')assert.deepEqual(fast.cost,[0,0,0]);
}
const yu=paired('俞平',0);
assert.deepEqual(yu.stay.care,['622:yu+20']);assert.deepEqual(yu.early.damage,yu.stay.damage);
assert.equal(yu.stay.tick,yu.early.tick);assert.equal(yu.stay.saved.length,3);assert.deepEqual(yu.stay.saved,yu.early.saved);

// 压力样本：同样剩 20 血，后门外遇袭；另测不放飞或不走后门能否省掉这包。
for(const delay of [0,15,30,60]) {
  const {early,stay,broken}=paired('夹击',44,{north:true,rear:true,delay},delay===30);
  assert.equal(early.fork.hp[0],20);assert.equal(early.chase,stay.chase);assert.deepEqual(stay.care,['529:hero+24']);
  assert.equal(early.hp[0],0);assert.equal(early.saved.length,0);assert.equal(stay.saved.length,3);
  if(broken) {
    assert.deepEqual(broken.onboard.slice(0,2),stay.onboard.slice(0,2));assert.equal(broken.tick,early.tick);
    assert.equal(broken.saved.length,0);assert.equal(broken.hp[0],0);
  }
}
for(const route of [{north:true},{rear:true}]) {
  const alt=trial('夹击','先派',44,route);assert.equal(alt.hp[0],20);assert.equal(alt.saved.length,3);
}
for(const watch of [0,30]) {
  const {early,stay}=paired('夹击',44,{north:true,rear:true,watch});
  assert.equal(early.saved.length,watch?0:3);assert.equal(stay.saved.length,3);
}
const noFire=trial('夹击','留守',44,{north:true,rear:true,delay:'不还击'});
assert.equal(noFire.saved.length,0);assert.ok(noFire.care.length);
