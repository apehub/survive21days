import './run.css';
import {stage} from './stage';
import {ClinicRun,relay,type Input} from './field';
import {clinicLight,thresholds,type Point} from './clinic';
import {daylight,operation,type Approach} from './mission';
import {reaction} from './rehearsal';
import {distance} from './pursuit';

const controls=`<dl><dt>WASD　/　Shift</dt><dd>移动 / 冲刺</dd><dt>E　/　F</dt><dd>门与接应 / 放下伤员</dd>
  <dt>鼠标左 / 右</dt><dd>射击 / 近战</dd><dt>Q　/　R</dt><dd>换枪 / 装填</dd>
  <dt>G　/　H</dt><dd>侦察北窗 / 门廊，飞行中召回</dd><dt>滚轮　/　Esc</dt><dd>缩放 / 暂停</dd></dl>`;
const hud=`<div id="c1-hud" hidden>
  <div class="field-top"><div class="field-job"><small>第七小队　/　北街诊所 · 转移演练</small><strong id="c1-mission"></strong><span id="c1-next"></span></div>
  <div class="field-clock"><b id="c1-time"></b><small id="c1-light"></small></div>
  <div class="field-tools"><button id="c1-pause" aria-label="暂停与操作说明">暂停　Esc</button><div id="c1-uav"></div><div id="c1-clue"></div></div></div>
  <div id="c1-tags"></div><div id="c1-aim"></div>
  <div class="field-bottom"><div id="c1-health"><small>七队　/　01</small><strong></strong><div><i></i></div></div>
  <div class="field-context"><div role="status" id="c1-notice"></div><div id="c1-action"></div></div>
  <div id="c1-gun"><strong></strong><small></small></div></div>
</div><div id="c1-overlay" hidden><div role="dialog" aria-modal="true" aria-labelledby="c1-result">
  <small>北街诊所　 /　 局部演练</small><h2 id="c1-result"></h2><div id="c1-details"></div>
  <div class="field-choices"><button id="c1-resume">继续行动</button><button id="c1-restart">重新演练</button><button id="c1-leave">返回行动单</button></div></div></div>`;
const hz=operation.hz;
const names={sun:'直晒',shade:'屋影',inside:'室内'};
const phases={ready:'待命',out:'飞往',scan:'观察',back:'返航'};
const maps:Record<string,Input>={KeyQ:{swap:true},KeyR:{reload:true},KeyE:{interact:true},KeyF:{lower:true},KeyG:{drone:'north'},KeyH:{drone:'porch'}};
const text=(element:HTMLElement,value:string)=>{if(element.textContent!==value) element.textContent=value;};

export async function exercise(mode:Approach,exit:()=>void) {
  const root=document.createElement('section');root.id='c1-fieldview';
  root.innerHTML=`<div id="c1-scene"></div><div id="c1-loading">正在载入北街诊所…</div>${hud}`;
  document.body.append(root);
  const el=(q:string)=>root.querySelector<HTMLElement>(q)!;
  const $=(id:string)=>el('#c1-'+id);
  const abort=new AbortController(),options={signal:abort.signal};
  let g=new ClinicRun(mode);
  let view:Awaited<ReturnType<typeof stage>>;
  try {view=await stage($('scene'),g.enemies.length);}
  catch(e) {
    $('loading').textContent='无法载入演练场：'+String(e);
    const button=document.createElement('button');button.textContent='返回行动单';
    $('loading').append(button);button.onclick=()=>{root.remove();exit();};return;
  }
  const canvas=view.canvas;
  let frame=0,paused=false,acc=0,last:number|undefined,shot=false,swing=false,lost=false;
  let cursor:{x:number;y:number}|undefined,tap:Input={};
  const keys=new Set<string>();
  const tagList=Array.from({length:g.enemies.length+1},()=>{
    const span=document.createElement('span'); $('tags').append(span);return span;
  });
  function tag(i:number,p:Point,label:string,kind:string,height:number,visible:boolean,guide=false) {
    const item=tagList[i];item.hidden=!visible;if(!visible)return;
    const {x,y}=view.project(p,height);
    const a=Math.max(72,Math.min(innerWidth-72,x)),b=Math.max(118,Math.min(innerHeight-125,y));
    if(!guide && (a!==x||b!==y)) {item.hidden=true;return;}
    item.style.left=a+'px';item.style.top=b+'px';item.className=kind;
    const arrow=Math.abs(a-x)>3?(x<a?'← ':'→ '):Math.abs(b-y)>3?(y<b?'↑ ':'↓ '):'';
    text(item,arrow+label);
  }
  function paint() {
    view.draw(g);
    const d=g.drone,light=clinicLight(g.at),c=g.combat,ammo=c[c.weapon];
    const clock=daylight(g.tick),hover=d.phase==='scan';
    text($('time'),clock.time);text($('light'),names[light]+'　/　18:00 日落');
    text($('mission'),g.end==='relay'?'张伯已在街角交接':g.carrying?'把张伯送到西南街角':g.seen?'接应行动不便的张伯':'查明诊所里还有谁');
    text($('next'),g.carrying || g.end==='relay'?'街角接力，不是最终撤离':g.seen?'先确认退路，背负后只能用手枪':light==='inside'?'隔墙会挡住视线 · 留意两侧通道':'昨日 17:26　邻组在后窗看见灯光');
    text($('uav'),d.phase==='ready'?`蜂鸟待命 · ${d.left} 架次　G 北窗 / H 门廊`:
      `蜂鸟 · ${phases[d.phase]}${d.phase==='back'?'':d.target==='north'?'北窗':'门廊'}${hover?' '+(d.scanTicks/hz).toFixed(1)+' 秒':''}${d.phase==='back'?'':'　G 召回'}`);
    text($('clue'),g.clue?daylight(g.clueAt).time+'　'+g.clue:'');
    text(el('#c1-health strong'),`${g.hp} / 120　${g.carrying?'背负':'单兵'}`);
    el('#c1-health i').style.width=(g.hp/1.2)+'%';
    text(el('#c1-gun strong'),`${c.weapon==='rifle'?'步枪':'手枪'}　${ammo.mag} / ${ammo.reserve}`);
    text(el('#c1-gun small'),c.reload?'装填 '+(c.reload/hz).toFixed(1)+' 秒':!ammo.mag?'空仓 · R 装填':g.carrying?'副武器锁定　R 装填':'Q 换枪　R 装填　右键近战');
    text($('notice'),g.notice?.text??'');text($('action'),g.action);
    $('hud').classList.toggle('hurt',g.hurt>0);$('health').classList.toggle('critical',g.hp<40);
    $('aim').hidden=!cursor; $('aim').classList.toggle('hit',!!g.flash?.hit && g.tick-g.flash.tick<5);
    if(cursor) { $('aim').style.left=cursor.x+'px';$('aim').style.top=cursor.y+'px'; }
    g.enemies.forEach((e,i)=>tag(i,e.at,e.alert.intent==='chase'?`${reaction[e.alert.level]} · 追击`:
      e.alert.intent==='investigate'?'循声调查':e.alert.intent==='search'?'搜索':reaction[e.alert.level],
      e.alert.level>=2?'warn':'quiet',e.alert.level===0?1.48:2.02,e.hp>0 && g.visible(e.at)));
    const focus=g.carrying?relay:g.seen?g.patient:g.at.z<0?thresholds.rear:thresholds.front;
    const label=g.carrying?'街角接力':g.seen?'张伯':focus===thresholds.rear?'后门':'正门';
    tag(g.enemies.length,focus,`${label}  ${Math.ceil(distance(focus,g.at))} m`,'waypoint',.5,
      g.carrying || (g.seen ? !g.canLift : !g.nearDoor && light!=='inside'),true);
  }
  function flush() {
    keys.clear();shot=swing=false;tap={};acc=0;last=undefined;cursor=undefined;
  }
  function pause(value:boolean) {
    paused=value;flush();$('overlay').hidden=!paused;$('hud').inert=paused;
    if(!paused) {canvas.focus({preventScroll:true});return;}
    const ended=g.end;
    const title=lost?'图形上下文中断':!ended?'行动暂停':ended==='relay'?'街角交接完成':ended==='recall'?'行动失败 · 单人回传':'日落 · 演练截止';
    text($('result'),title);
    const outcome=ended==='relay'?'张伯已送到街角。尚未登机，不计入撤离人数。':ended==='recall'?'你已倒下。回传仅带回本人，未带走伤员。':'行动窗口已关闭，不推断其他人员的下落。';
    const r=g.report;
    $('details').innerHTML=lost?'<p>恢复后可手动继续，也可返回行动单。</p>':ended?
      `<p>${outcome}</p><dl><dt>用时 / 背负</dt><dd>${(g.tick/hz).toFixed(1)} / ${(r.stepsCarried/hz).toFixed(1)} 秒</dd><dt>用弹 / 近战</dt><dd>${r.shots} 发 / ${r.swings} 次</dd><dt>生命损失</dt><dd>${r.damage}</dd></dl>`:
      `<p>核实北街诊所的灯光，把需要帮助的人送到西南街角。只演练这段路，不计军功。</p>${controls}`;
    $('resume').hidden=!!ended||lost;$('restart').hidden=lost;
    $(lost?'leave':ended?'restart':'resume').focus();
  }
  function loop(now:number) {
    if(!paused) {
      acc+=Math.max(0,Math.min(250,now-(last??now)))*hz/1000;last=now;
      const aim=cursor?view.aim(cursor.x,cursor.y):undefined;
      const down=(key:string)=>Number(keys.has(key));
      while(acc>=1-1e-8 && !g.end) {
        g.step({...tap,aim,dx:down('KeyD')-down('KeyA'),dz:down('KeyS')-down('KeyW'),
          sprint:!!(down('ShiftLeft')||down('ShiftRight')),shoot:shot||tap.shoot,melee:swing||tap.melee});
        tap={};acc--;
      }
      paint();if(g.end) pause(true);
    }
    frame=requestAnimationFrame(loop);
  }
  canvas.tabIndex=-1;
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),options);
  canvas.addEventListener('pointermove',e=>{if(!paused)cursor={x:e.clientX,y:e.clientY};},options);
  canvas.addEventListener('pointerdown',e=>{
    if(paused)return;
    cursor={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
    if(e.button===0)shot=tap.shoot=true;if(e.button===2)swing=tap.melee=true;
  },options);
  window.addEventListener('pointerup',e=>{if(e.button===0)shot=false;if(e.button===2)swing=false;},options);
  canvas.addEventListener('pointercancel',flush,options);
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(!paused)view.zoom(e.deltaY);},{...options,passive:false});
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'||e.code==='Space') {
      e.preventDefault();if(!e.repeat && !g.end && !lost)pause(!paused);return;
    }
    if(paused || e.repeat || e.ctrlKey || e.metaKey)return;
    keys.add(e.code);Object.assign(tap,maps[e.code]);
  },options);
  window.addEventListener('keyup',e=>keys.delete(e.code),options);
  window.addEventListener('resize',()=>{view.size(); if(!lost) paint();},options);
  window.addEventListener('blur',()=>{if(!paused)pause(true);},options);
  document.addEventListener('visibilitychange',()=>{if(document.hidden && !paused)pause(true);},options);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); lost=true;pause(true);},options);
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;paint();pause(true);},options);
  $('pause').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);
  $('restart').onclick=()=>{g=new ClinicRun(mode);pause(false);paint();};
  $('leave').onclick=()=>{abort.abort();cancelAnimationFrame(frame);view.dispose();root.remove();exit();};
  $('loading').remove();paint();$('hud').hidden=false;canvas.focus();
  if(document.hidden)pause(true);
  frame=requestAnimationFrame(loop);
}
