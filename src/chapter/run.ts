import './run.css';
import {stage} from './stage';
import {ClinicRun,relay,type Input} from './field';
import {apronPoints,clinicLight,thresholds,type Point} from './clinic';
import {duration} from './airlift';
import {daylight,dayLimit,operation,type Approach} from './mission';
import {reaction} from './rehearsal';
import {distance} from './pursuit';
import {orderPanel} from './orders';
import {fitTag,tagLead,type Rect} from './tag-layout';
import type {Directive} from './escort';

const controls=`<dl><dt>WASD　/　Shift</dt><dd>移动 / 冲刺</dd><dt>E　/　F</dt><dd>门与接应 / 放下伤员</dd>
  <dt>鼠标左 / 右</dt><dd>射击 / 近战</dd><dt>Q　/　R</dt><dd>换枪 / 装填</dd>
  <dt>G　/　H</dt><dd>侦察北窗 / 门廊，飞行中召回</dd><dt>滚轮　/　Esc</dt><dd>缩放 / 暂停</dd></dl>`;
const hud=`<div id="c1-hud" hidden>
  <div class="field-top"><div class="field-job"><small>第七小队　/　北街诊所 · 转移演练</small><strong id="c1-mission"></strong><span id="c1-next"></span></div>
  <div class="field-clock"><b id="c1-time"></b><small id="c1-light"></small><small id="c1-window"></small></div>
  <div class="field-tools"><button id="c1-pause" aria-label="暂停与操作说明">暂停　Esc</button><div id="c1-uav"></div><div id="c1-porch"></div><div id="c1-clue"></div></div></div>
  <div id="c1-tags"></div><div id="c1-aim"></div>
  <div class="field-bottom"><div id="c1-health"><small>七队　/　01</small><strong></strong><div><i></i></div></div>
  <div class="field-context"><div role="status" id="c1-notice"></div><div id="c1-action"></div></div>
  <div id="c1-gun"><strong></strong><small></small></div></div>
</div><div id="c1-overlay" hidden><div role="dialog" aria-modal="true" aria-labelledby="c1-result">
  <small>北街诊所　 /　 局部演练</small><h2 id="c1-result"></h2><div id="c1-details"></div>
  <div class="field-choices"><button id="c1-resume">继续行动</button><button id="c1-restart">重新演练</button><button id="c1-leave">返回行动单</button></div></div></div>`;
const hz=operation.hz,sunset=daylight(dayLimit).time;
// The world clock shows minutes. Keep adjacent ticks distinct at the flight cutoff, without rounding time up.
const seconds=(ticks:number)=>Math.floor(ticks*100/hz)/100;
const names={sun:'直晒',shade:'屋影',inside:'室内'};
const phases={ready:'待命',out:'飞往',scan:'观察',back:'返航'};
const maps:Record<string,Input>={KeyQ:{swap:true},KeyR:{reload:true},KeyE:{interact:true},KeyF:{lower:true},KeyG:{drone:'north'},KeyH:{drone:'porch'}};
const text=(element:HTMLElement,value:string)=>{if(element.textContent!==value) element.textContent=value;};

function departureAdvice(check:NonNullable<ClinicRun['departureCheck']>) {
  const advice=check.meet.map(p=>`${p.name}在${p.place}，需靠近按 E 接应。`);
  if(check.direct.length)advice.push(`${check.direct.join('、')}可用 T 指挥登机。`);
  if(check.carry)advice.push('张伯需亲自搬运。');
  if(check.waiting)advice.push('请让出踏板，等队尾登机。');
  if(check.unverified)advice.push('可返回诊所核实其余线索。');
  return advice.join('\n');
}

export type FiledReport=NonNullable<ClinicRun['yuReport']>;
type Route='clinic'|'heli';

export async function exercise(mode:Approach,exit:(report?:FiledReport)=>void,crew:boolean|'air'=false) {
  const root=document.createElement('section');root.id='c1-fieldview';
  root.innerHTML=`<div id="c1-scene"></div><div id="c1-loading">正在载入北街诊所…</div>${hud}`;
  document.body.append(root);
  const el=(q:string)=>root.querySelector<HTMLElement>(q)!;
  const $=(id:string)=>el('#c1-'+id);
  const abort=new AbortController(),options={signal:abort.signal};
  let g=new ClinicRun(mode,crew),route:Route|undefined;
  if(crew) text(el('.field-job small'),g.air?'第七小队　/　诊所 → 河堤':'第七小队　/　北街诊所 · 队尾过街');
  let view:Awaited<ReturnType<typeof stage>>;
  try {view=await stage($('scene'),g.enemies.length,!!g.air);}
  catch(e) {
    $('loading').textContent='无法载入演练场：'+String(e);
    const button=document.createElement('button');button.textContent='返回行动单';
    $('loading').append(button);button.onclick=()=>{root.remove();exit();};return;
  }
  const canvas=view.canvas;
  let frame=0,paused=false,acc=0,last:number|undefined,shot=false,swing=false,lost=false;
  let cursor:{x:number;y:number}|undefined,tap:Input={};
  const keys=new Set<string>();
  const pending:Directive[]=[];
  const orders=crew?orderPanel($('hud'),{
    freeze(active){flush();root.classList.toggle('tactical',active);if(!active)canvas.focus({preventScroll:true});},
    issue(d){pending.push(d);},ground:(x,y)=>view.aim(x,y,true),project:view.project,
    visible:p=>g.visible(p),relay:g.objective,air:!!g.air,valid:d=>g.convoy.preview(d,g),
    aid:()=>g.air?.ready && !g.end?g.convoy.aid:undefined,
  }):undefined;
  type Tag={item:HTMLElement;line?:HTMLElement;anchor?:{x:number;y:number;kind:string;label:string};box?:ReturnType<typeof fitTag>};
  const tags=$('tags'),enemyCount=g.enemies.length;
  const tagList=Array.from({length:enemyCount+2+g.convoy.people.length},(_,i):Tag=>{
    const item=document.createElement('span');tags.append(item);
    const line=g.air && i>=enemyCount?document.createElement('i'):undefined;
    if(line){line.hidden=true;tags.prepend(line);}
    return {item,line};
  });
  // Preserve enemy projections. Place residents and the rear warning before the waypoint.
  const fixed=[...$('hud').querySelectorAll('.field-job,.field-clock,.field-tools>*,.order-roster,.order-bar,#c1-health,.field-context>*,#c1-gun'),
    ...tagList.slice(0,enemyCount).map(t=>t.item)];
  const movable=[...tagList.slice(enemyCount+1),tagList[enemyCount]];
  function tag(i:number,p:Point,label:string,kind:string,height:number,visible:boolean,guide=false) {
    tagList[i].anchor=undefined;
    if(!visible)return;
    const {x,y}=view.project(p,height);
    const a=Math.max(72,Math.min(innerWidth-72,x)),b=Math.max(118,Math.min(innerHeight-125,y));
    if(!guide && (a!==x||b!==y))return;
    const arrow=Math.abs(a-x)>3?(x<a?'← ':'→ '):Math.abs(b-y)>3?(y<b?'↑ ':'↓ '):'';
    tagList[i].anchor={x:a,y:b,kind,label:arrow+label};
  }
  function placeTags() {
    const arrange=g.air?.ready && !g.end && !paused && !orders?.active;
    for(const slot of tagList) {
      const {item,line,anchor}=slot,hidden=!anchor;
      if(item.hidden!==hidden)item.hidden=hidden;
      if(hidden || !arrange) {
        slot.box=undefined;
        if(line && !line.hidden)line.hidden=true;
      }
      if(hidden)continue;
      if(item.className!==anchor.kind)item.className=anchor.kind;
      text(item,anchor.label);
      if(!line || !arrange){item.style.left=anchor.x+'px';item.style.top=anchor.y+'px';}
    }
    if(!arrange || !movable.some(t=>t.anchor))return;
    // One batch of geometry reads after all text changes; no layout reads during placement.
    const screen={width:innerWidth,height:innerHeight};
    const blocked:Rect[]=fixed.map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
    const sizes=movable.map(t=>t.anchor && t.item.getBoundingClientRect());
    movable.forEach((slot,i)=>{
      const {item,line,anchor}=slot,size=sizes[i];
      if(!anchor || !size || !line)return;
      const box=fitTag({x:anchor.x,y:anchor.y,width:size.width,height:size.height},screen,blocked,slot.box);
      blocked.push(box);slot.box=box;
      item.style.left=anchor.x+box.dx+'px';item.style.top=box.bottom+'px';
      const lead=tagLead(anchor,box),hideLine=!lead;
      if(line.hidden!==hideLine)line.hidden=hideLine;
      if(lead) {
        line.style.left=lead.x+'px';line.style.top=lead.y+'px';line.style.width=lead.length+'px';
        line.style.transform=`rotate(${lead.angle}rad)`;
      }
    });
  }
  function paint() {
    view.draw(g);
    const d=g.drone,light=clinicLight(g.at),c=g.combat,ammo=c[c.weapon];
    const clock=daylight(g.tick),hover=d.phase==='scan',air=g.air;
    if(route && (air?.lift || g.end || g.yuReport?.corroborated!==false))route=undefined;
    const track=air?.ready?route:undefined;
    const showTime=air && !g.end && !air.drop && (g.atHatch || clock.remaining<=2*duration/hz);
    const afterHandoff=air && !air.lift && !g.end && !!g.convoy.patientAt;
    const check=showTime || afterHandoff?g.departureCheck:undefined;
    const revisit=afterHandoff && !!(check?.meet.length || check?.unverified);
    text($('time'),clock.time);text($('light'),`${names[light]}　/　${sunset} 日落`);
    if(air) {
      // Opening the review itself costs a step. Before then show time, not a promise to make the flight.
      const late=!air.ready && check?.canFinish===false;
      text($('window'),showTime && check?`${late?'来不及飞离 · 剩':'距日落'} ${seconds(check.remainingTicks)} 实秒`:'');
      $('window').classList.toggle('late',late);
    }
    text($('mission'),g.end==='relay'?'张伯已在街角交接':g.carrying?'把张伯送到西南街角':g.seen?'接应行动不便的张伯':'查明诊所里还有谁');
    text($('next'),g.carrying || g.end==='relay'?'街角接力，不是最终撤离':g.seen?'先确认退路，背负后只能用手枪':light==='inside'?'隔墙会挡住视线 · 留意两侧通道':'昨日 17:26　邻组在后窗看见灯光');
    if(orders) {
      const team=g.convoy.people,met=team.some(p=>p.joined),active=team.filter(p=>p.joined && p.hp && !p.arrived);
      const rear=active.find(p=>p.evading || /受阻|掉队/.test(p.status));
      root.classList.toggle('commanding',met);
      orders.paint(team);
      const lead=team.find(p=>p.seen && !p.joined && g.visible(p.at));
      let task=g.carrying?(air?'背张伯到河堤西侧舱门':'把张伯送到街角'):lead?`接应${lead.name}`:g.convoy.patientAt?'核对仍在现场的人':g.seen?'安排过街，再转移张伯':met?'查找内间的灯光':'核实诊所求救信号';
      let hint=active.length?'T 登机 / Tab 指挥':'西侧踏板按 E';
      if(track) {
        task=track==='heli'?'先去河堤 · 西侧舱门':light==='inside'?'追查内间 · 俞平口述':'返回诊所 · 追查内间';
        hint=rear?task:'Esc 可改指引';
      } else if(afterHandoff && check) {
        const visible=(g.pendingContact ?? lead)?.name;
        const missing=check.meet.find(p=>p.name===visible) ?? check.meet[0];
        if(missing) {
          task=`${missing.name} · ${missing.place}待接应`;
          hint=rear?task:'靠近按 E 接应';
        } else if(check.waiting) {
          task='等待队尾登机';hint='请让出踏板';
        } else if(check.direct.length) {
          task=`${check.direct.join('、')} · 未登机`;
        } else if(check.unverified) {
          task='诊所仍有线索未核实';hint='可返回诊所';
        } else task='核对名单，确认起飞';
      }
      const heading=rear?`${rear.name} · ${rear.evading?'需要掩护':rear.status.split(' · ')[0]}`:task;
      const phase=air?.drop?'空投中 · 西南降落点':air?.lift?'关舱离场 · '+Math.floor(100*air.lift/duration)+'%':undefined;
      text($('mission'),g.end?'本次演练已结束':phase??heading);
      text($('next'),air?(air.drop?'北街诊所 · 昨日 17:26 有人举灯':`已登机 ${air.passengerCount} 人 · ${air.lift?'飞离后核算':hint}`):`街角已交接 ${g.convoy.count} 人 · ${active.length?'Tab 指挥 / T 去街角':met?'Esc 核对名单':'靠近当事人按 E'}`);
      root.classList.toggle('in-flight',!!phase);
      if(rear)tag(tagList.length-1,rear.at,`${rear.name} · ${Math.ceil(distance(g.at,rear.at))} m`,'warn',1.92,!g.visible(rear.at),true);
      else tagList[tagList.length-1].anchor=undefined;
      team.forEach((p,i)=>tag(g.enemies.length+1+i,p.at,`${p.name} · ${!p.hp?'倒下':p.joined?p.id==='shen'?'医护':'居民':'待接应'}`,'friend',2.03,p.seen && !p.arrived && g.visible(p.at)));
    }
    const porchHover=air && hover && d.target==='porch';
    const scanSeconds=porchHover?Math.floor(d.scanTicks*10/hz)/10:d.scanTicks/hz;
    const recall=d.phase!=='back' && !(air && (air.lift || g.end));
    text($('uav'),d.phase==='ready'?`蜂鸟待命 · ${d.left} 架次　G 北窗 / H 门廊`:
      `蜂鸟 · ${phases[d.phase]}${d.phase==='back'?'':d.target==='north'?'北窗':'门廊'}${hover?' '+scanSeconds.toFixed(1)+' 秒':''}`+
      (recall?'　G 召回':'')+(porchHover && recall?'\n悬停噪声可能惊动感染者':''));
    // A dated observation survives recall, not a live view or the later window clue.
    const report=air && !g.end?g.porchReport:undefined;
    let snapshot='';
    if(report && g.tick>=report.tick && g.tick-report.tick<6*hz) {
      const sight=report.sight==='moving'?'曾见感染者移动':report.sight==='still'?'曾见感染者，未见移动':'当时未辨出感染者，未必无人';
      snapshot=`${daylight(report.tick).time}　蜂鸟 · 门廊快照\n东侧街面${sight}\n厢车后方、西侧及室内未核实`;
    }
    text($('porch'),snapshot);
    text($('clue'),g.clue?daylight(g.clueAt).time+'　'+g.clue:'');
    text(el('#c1-health strong'),`${g.hp} / 120　${g.carrying?'背负':'单兵'}`);
    el('#c1-health i').style.width=(g.hp/1.2)+'%';
    text(el('#c1-gun strong'),`${c.weapon==='rifle'?'步枪':'手枪'}　${ammo.mag} / ${ammo.reserve}`);
    text(el('#c1-gun small'),c.reload?'装填 '+(c.reload/hz).toFixed(1)+' 秒':!ammo.mag?'空仓 · R 装填':g.carrying?'副武器锁定　R 装填':'Q 换枪　R 装填　右键近战');
    text($('notice'),g.notice?.text??'');text($('action'),g.actionFor(track));
    $('hud').classList.toggle('hurt',g.hurt>0);$('health').classList.toggle('critical',g.hp<40);
    $('aim').hidden=!cursor; $('aim').classList.toggle('hit',!!g.flash?.hit && g.tick-g.flash.tick<5);
    if(cursor) { $('aim').style.left=cursor.x+'px';$('aim').style.top=cursor.y+'px'; }
    g.enemies.forEach((e,i)=>tag(i,e.at,e.alert.intent==='chase'?`${reaction[e.alert.level]} · 追击`:
      e.alert.intent==='investigate'?'循声调查':e.alert.intent==='search'?'搜索':reaction[e.alert.level],
      e.alert.level>=2?'warn':'quiet',e.alert.level===0?1.48:2.02,e.hp>0 && g.visible(e.at)));
    // On a return trip, guide to a public entrance, not a person's coordinates behind a wall.
    const toHeli=track ? track==='heli' : air && !revisit && (g.carrying || !!g.convoy.patientAt || distance(g.at,apronPoints.step)<5);
    const toPatient=g.seen && !g.convoy.patientAt;
    const focus=toHeli?apronPoints.step:g.carrying?relay:toPatient?g.patient:g.at.z<0?thresholds.rear:thresholds.front;
    const label=toHeli?'西侧舱门':g.carrying?'街角接力':toPatient?'张伯':focus===thresholds.rear?'后门':'正门';
    tag(g.enemies.length,focus,`${label}  ${Math.ceil(distance(focus,g.at))} m`,'waypoint',.5,
      toHeli?!g.atHatch:g.carrying || (toPatient?!g.canLift:(revisit || !g.convoy.patientAt) && !g.nearDoor && light!=='inside'),true);
    placeTags();
  }
  function flush() {
    keys.clear();shot=swing=false;tap={};acc=0;last=undefined;cursor=undefined;
  }
  function leave(report?:FiledReport) {
    abort.abort();cancelAnimationFrame(frame);view.dispose();root.remove();exit(report);
  }
  function canChoose(button:HTMLElement) {
    return paused && !lost && !document.hidden && document.hasFocus() && button.isConnected;
  }
  function showReport(list:HTMLElement,review:boolean) {
    const report=g.yuReport;
    if(!report)return;
    const record=document.createElement('div'),source=document.createElement('b'),status=document.createElement('span');
    record.id='c1-yu-report';
    source.textContent=`${daylight(report.tick).time} · ${report.place}`;
    status.textContent=report.corroborated?'已有目击':'内间待查';
    record.append(source,report.line,status);list.after(record);
    if(!report.corroborated && !g.end && (review || g.air?.ready)) {
      const choice=(id:string,label:string,target:Route)=>{
        const button=document.createElement('button');button.id='c1-'+id;button.textContent=label;
        button.setAttribute('aria-describedby',record.id);
        if(!review)button.setAttribute('aria-pressed',String(route===target));
        button.onclick=()=>{
          if(!canChoose(button))return;
          route=target;pause(false);paint();
        };
        $('restart').before(button);
      };
      if(review)choice('backtrack','返回诊所追查','clinic');
      else {
        choice('track-clinic','追查内间','clinic');choice('track-heli','先去河堤','heli');
      }
    } else if(g.canFileYuReport && !document.hidden && document.hasFocus()) {
      const file=document.createElement('button');file.id='c1-file-report';file.textContent='留报并返回行动单';
      file.setAttribute('aria-describedby',record.id);
      file.onclick=()=>{if(canChoose(file) && g.canFileYuReport)leave(report);};
      $('leave').after(file);
    }
  }
  function pause(value:boolean) {
    orders?.cancel();pending.length=0;paused=value;flush();$('overlay').hidden=!paused;$('hud').inert=paused;
    for(const id of ['stop','depart','track-clinic','track-heli','backtrack','file-report'])$(id)?.remove();
    if(!paused) {
      if(g.air?.review)g.step({departure:'cancel'});
      $('details').replaceChildren();
      canvas.focus({preventScroll:true});return;
    }
    const ended=g.end,air=g.air,check=air?.review && !lost?g.departureCheck:undefined;
    text($('resume'),check?'取消 · 返回现场':'继续行动');
    if(check) {
      const {boarded,outside,waiting,remainingTicks,canFinish}=check;
      text($('result'),'离场前核对 · 河堤待命机');
      $('details').innerHTML=`<div id="c1-scope">全镇登记失联 ${operation.registered} 人（非存活数） · 本次仅核对北街诊所</div>
        <div class="flight-summary"><b>已登机 ${boarded} 人</b>
        <span class="${outside?'pending':''}">已接应未登机 ${outside} 人 · 其中排队 ${waiting} 人</span></div>
        <div class="roster"></div>
        <div id="c1-deadline" class="${canFinish?'':'late'}">
          <b>距日落 ${seconds(remainingTicks)} 实秒　/　飞离需 ${seconds(duration)} 实秒</b>
          <div>${canFinish?`须在 ${sunset} 前飞离，压线不计撤离。`:`来不及在 ${sunset} 前飞离，即使起飞也不计撤离。`}</div>
        </div>
        <p>确认后立即关舱，不再接人。</p><p id="c1-advice"></p>
        <small>Esc / 空格 取消　·　Tab 切换　·　Enter 选择</small>`;
      const list=el('.roster');list.innerText=g.ledger.join('\n');
      showReport(list,true);
      text($('advice'),departureAdvice(check));
      const depart=document.createElement('button');depart.id='c1-depart';
      depart.textContent=boarded?`确认起飞 · ${boarded} 人`:'确认空载离场';
      depart.setAttribute('aria-describedby','c1-deadline');
      el('.field-choices').append(depart);
      depart.onclick=()=>{
        if(!g.air?.review || !canChoose(depart))return;
        g.step({departure:'confirm'});pause(false);paint();if(g.end)pause(true);
      };
      $('resume').hidden=false;$('restart').hidden=$('leave').hidden=true;$('resume').focus();return;
    }
    $('leave').hidden=false;
    const title=lost?'图形上下文中断':!ended?'行动暂停':ended==='standDown'?'已收队 · 演练结束':ended==='relay'?(crew && g.convoy.count<3?'交接结束 · 有人倒下':'街角交接完成'):ended==='recall'?'行动失败 · 单人回传':'日落 · 演练截止';
    text($('result'),!lost && ended==='departed'?(air?.evacuated?'已飞离 · 诊所撤离记录':'已飞离 · 无居民撤离'):title);
    const outcome=ended==='recall'?'你已倒下。回传仅带回本人，未带走伤员。':ended==='sunset'?'行动窗口已关闭，不推断其他人员的下落。':air?'仅记录诊所本段，不代表整镇获救；不计军功。':crew?`街角交接 ${g.convoy.count} 人。尚未登机，不计入撤离人数。`:'张伯已送到街角。尚未登机，不计入撤离人数。';
    const r=g.report;
    $('details').innerHTML=lost?'<p>恢复后可手动继续，也可返回行动单。</p>':ended?
      `<p>${outcome}</p><dl><dt>用时 / 背负</dt><dd>${(g.tick/hz).toFixed(1)} / ${(r.stepsCarried/hz).toFixed(1)} 秒</dd><dt>用弹 / 近战</dt><dd>${r.shots} 发 / ${r.swings} 次</dd><dt>生命损失</dt><dd>${r.damage}</dd></dl>`:
      `<p>核实北街诊所的灯光，把需要帮助的人送到西南街角。只演练这段路，不计军功。</p>${controls}`;
    if(crew && !lost) {
      const list=document.createElement('div');list.className='roster';
      list.innerText=g.ledger.join('\n');$('details').prepend(list);
      if(ended && g.convoy.debrief().length) {
        const record=document.createElement('p');record.id='c1-crossing';
        record.innerText=g.convoy.debrief().join('\n');$('details').append(record);
      }
      if(air) {
        const tally=document.createElement('div');tally.className='flight-summary';
        tally.innerHTML=`<b>已登机 ${air.passengerCount} 人</b><span>已撤离 ${air.evacuated} 人</span>`;
        $('details').prepend(tally);
        if(!ended)el('#c1-details p').textContent=air.lift?'已关舱，继续飞离后再核算。':'靠近按 E 接应，T 指挥已接应的步行者登机，Tab 单独指挥。背伤员到西侧踏板按 E，空手按 E 核对名单。确认起飞后不再接人。';
        const {incidents,careLog,lampRecord:{witness,reply}}=g.convoy;
        if(careLog.length) {
          const care=document.createElement('div'),entries=document.createElement('ol'),packs=document.createElement('span');
          care.id='c1-care';care.innerHTML='<b>沈岚照护</b>';
          for(const {tick,candidate,amount} of careLog) {
            const entry=document.createElement('li');
            entry.textContent=`${(tick/hz).toFixed(1)} 秒　${candidate==='hero'?'战士':'俞平'} +${amount}`;
            entries.append(entry);
          }
          packs.textContent=`余 ${g.convoy.aid.packs} 包`;
          care.append(entries,packs);list.after(care);
        }
        if(incidents.length) {
          const history=document.createElement('div'),events=document.createElement('ol');
          history.id='c1-incidents';history.innerHTML='<b>首次险情</b>';
          for(const {tick,who,kind,damage} of incidents) {
            const item=document.createElement('li');
            item.textContent=`${(tick/hz).toFixed(1)} 秒　${who}${kind==='hit'?`受击 −${damage}`:'暂避'}`;
            events.append(item);
          }
          history.append(events);list.after(history);
        }
        if(witness) {
          const log=document.createElement('div');log.className='flight-log';
          for(const [id,label,line] of [['testimony','现场原话',witness],['receipt','飞离回执',reply]]) {
            if(!line)continue;
            const entry=document.createElement('p'),source=document.createElement('b');
            entry.id='c1-'+id;source.textContent=label;entry.append(source,line);log.append(entry);
          }
          list.after(log);
        }
        showReport(list,false);
      } else if(!ended) {
        const help=el('#c1-details p');
        help.textContent='E 接应后原地等候。Z 跟随，X 等候，C 靠拢，V 点地，T 前往街角。Tab 单独指挥；让出门洞，掩护队尾。';
        const stop=document.createElement('button');stop.id='c1-stop';stop.textContent='提前收队…';
        $('details').append(stop);
        stop.onclick=()=>{
          stop.textContent=`确认收队 · 仅交接 ${g.convoy.count} 人`;
          stop.onclick=()=>{g.step({standDown:true});paint();pause(true);};
        };
      }
    }
    $('resume').hidden=!!ended||lost;$('restart').hidden=lost;
    $(lost?'leave':ended?'restart':'resume').focus();
  }
  function loop(now:number) {
    if(!paused && !orders?.active) {
      acc+=Math.max(0,Math.min(250,now-(last??now)))*hz/1000;last=now;
      const aim=cursor?view.aim(cursor.x,cursor.y):undefined;
      const down=(key:string)=>Number(keys.has(key));
      while(acc>=1-1e-8 && !g.end && !g.air?.review) {
        const falling=!!g.air?.drop;
        g.step({...tap,aim,orders:pending.splice(0),dx:down('KeyD')-down('KeyA'),dz:down('KeyS')-down('KeyW'),
          sprint:!!(down('ShiftLeft')||down('ShiftRight')),shoot:shot||tap.shoot,melee:swing||tap.melee});
        tap={};acc--;
        if(falling && !g.air?.drop){flush();last=now;break;}
      }
      paint();if(g.end || g.air?.review) pause(true);
    }
    frame=requestAnimationFrame(loop);
  }
  canvas.tabIndex=-1;
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),options);
  canvas.addEventListener('pointermove',e=>{if(!paused && !orders?.active && (!g.air || g.air.ready))cursor={x:e.clientX,y:e.clientY};},options);
  canvas.addEventListener('pointerdown',e=>{
    if(paused || (g.air && !g.air.ready))return;
    if(orders?.active){e.preventDefault();orders.click(e.clientX,e.clientY,e.button);return;}
    cursor={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
    if(e.button===0)shot=tap.shoot=true;if(e.button===2)swing=tap.melee=true;
  },options);
  window.addEventListener('pointerup',e=>{if(e.button===0)shot=false;if(e.button===2)swing=false;},options);
  canvas.addEventListener('pointercancel',flush,options);
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(!paused){view.zoom(e.deltaY);if(orders?.active)paint();}},{...options,passive:false});
  window.addEventListener('keydown',e=>{
    // A held Enter must never activate a button that appeared after the original keydown.
    const enter=e.code==='Enter' || e.code==='NumpadEnter';
    if(enter && e.repeat){e.preventDefault();return;}
    if(paused && !lost && (enter || e.code==='Tab') && (g.air?.review || $('yu-report'))) {
      if(e.ctrlKey || e.metaKey || e.altKey || e.isComposing){if(enter)e.preventDefault();return;}
      e.preventDefault();
      if(e.repeat || document.hidden || !document.hasFocus())return;
      const buttons=[...el('.field-choices').querySelectorAll<HTMLButtonElement>('button:not([hidden])')];
      const index=buttons.findIndex(b=>b===document.activeElement);
      if(enter)buttons[index]?.click();
      else buttons[index<0?0:(index+buttons.length+(e.shiftKey?-1:1))%buttons.length].focus();
      return;
    }
    if(!paused && g.air && !g.air.ready) {
      if(e.code==='Space' && g.air.drop) {
        e.preventDefault();if(!e.repeat)tap.skipDrop=true;return;
      }
      if(e.code!=='Escape' && e.code!=='Space'){if(e.code==='Tab')e.preventDefault();return;}
    }
    if(!paused && orders && (!g.air || g.air.ready) && !e.ctrlKey && !e.metaKey) {
      if(!e.repeat && orders.key(e.code)){e.preventDefault();return;}
      if(orders.active || (e.repeat && e.code==='Tab')) {e.preventDefault();return;}
    }
    if(e.code==='Escape'||e.code==='Space') {
      e.preventDefault();if(!e.repeat && !g.end && !lost)pause(!paused);return;
    }
    if(paused || e.repeat || e.ctrlKey || e.metaKey)return;
    keys.add(e.code);Object.assign(tap,maps[e.code]);
  },options);
  window.addEventListener('keyup',e=>keys.delete(e.code),options);
  window.addEventListener('resize',()=>{view.size(); if(!lost) paint();},options);
  function suspend() {
    // A partially pressed route, departure or filing button must not survive a focus change.
    if(!paused || (!lost && (g.air?.review || $('yu-report'))))pause(true);
  }
  function refocus() {
    if(paused && !lost && g.canFileYuReport && !$('file-report'))pause(true);
  }
  window.addEventListener('blur',suspend,options);
  window.addEventListener('focus',refocus,options);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else refocus();},options);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); lost=true;pause(true);},options);
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;paint();pause(true);},options);
  $('pause').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);
  $('restart').onclick=()=>{route=undefined;g=new ClinicRun(mode,crew);pause(false);paint();};
  $('leave').onclick=()=>leave();
  $('loading').remove();paint();$('hud').hidden=false;canvas.focus();
  if(document.hidden)pause(true);
  frame=requestAnimationFrame(loop);
}
