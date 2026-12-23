import {contact,dist,key,roleName,sites,landing, type Point} from './level';
import {archiveBox,devices,flightTicks,flightPhase,touchdown,doorsClose,Operation,setup,specialties,weapons,type Device,type Person} from './operation';
import {HZ,clock,LIMIT} from './outcome';
import {intel} from './intel';
import './game.css';

const two=(n:number)=>String(n).padStart(2,'0');
const get=(id:string)=>document.getElementById(id)!;
const write=(id:string,value:string)=>{const el=get(id);if(el.textContent!==value)el.textContent=value;};
const fmt=(n:number)=>`${two(Math.floor(n/60))}:${two(n%60)}`;
const eta=(now:number,left:number)=>{
  const arrival=clock(now+left);
  return (arrival.minute<clock(now).minute?'次日 ':'')+fmt(arrival.minute);
};
const job=(p:Person)=>p.intent||(p.status==='boarding'?'候机':({build:'施工',harvest:p.log?'背运 '+p.log:'采集',follow:'跟随',move:'移动',hold:'守备',return:'回院'}[p.order]));
const button=(id:string,title:string,k='')=>`<button data-op="${id}" id="op-${id}">${title}${k?` <kbd>${k}</kbd>`:''}</button>`;
const isDevice=(id:string):id is Device=>Object.hasOwn(devices,id);
export function controls(g:Operation,screen:(p:Point,h?:number)=>{x:number;y:number},flush:()=>void,audio:{readonly enabled:boolean;toggle():boolean}){
  const root=get('watch'),modal=get('hangar');root.hidden=false;
  const selected=new Set<string>();let plan:Device|undefined,paused=false,tactical=false,speed=1,windowName='';
  let toast='',lastRoster='',until=0,previousSignal='';
  const notice=(s:string)=>{toast=s;until=performance.now()+2600;previousSignal=g.message;};
  root.innerHTML=`<div class="topline"><div class="strip"><div><small id="op-sun"></small><div class="code" id="op-day"></div></div><i class="pipe"></i><div><small>安全撤离</small><div class="code mint" id="op-saved"></div></div><i class="pipe compact-hide"></i><div class="compact-hide"><small>阵亡 / 待撤</small><div id="op-lost"></div></div></div>
    <div class="strip">${button('intel','情报','M')}${button('speed','1×')}${button('pause','暂停')}${button('audio','音效')}${button('help','?')}</div></div>
    <div class="objective pane" id="op-objective"><small id="op-sector"></small><strong id="op-task"></strong><em id="op-desc"></em><progress id="op-transit" aria-label="直升机飞抵进度" max="${touchdown}" value="0" hidden></progress></div>
    <div id="op-labels"></div><div class="target-dir" id="op-dir"></div><div class="boxselect" id="op-box" hidden></div>
    <div class="prompt" id="op-prompt" hidden></div><div class="pause-alt" id="op-paused" hidden>行动暂停　·　空格继续</div>
    <div class="msg" id="op-msg" role="status" hidden></div><div class="keys" id="op-keys"></div>
    <div class="squad pane" id="op-squad" hidden></div>
    <div class="bottomline"><div class="strip"><div><small>生命 <span id="op-hp"></span></small><div class="bar"><i id="op-health"></i></div></div><i class="pipe"></i><div><small id="op-mode"></small><div class="code" id="op-ammo"></div></div>
      <div class="compact-hide" id="op-pack"></div></div>
      <div class="strip">${button('heal','急救','F')}${button('command','指挥','Tab')}${button('build','工事','B')}${button('lift','撤离','X')}</div></div>`;
  const box=get('op-box'),squad=get('op-squad');
  function audioButton(){
    write('op-audio',audio.enabled?'音效开':'已静音');
    get('op-audio').setAttribute('aria-label','战场音效');
    get('op-audio').setAttribute('aria-pressed',String(audio.enabled));
  }
  audioButton();
  function close(){windowName='';modal.querySelector('dialog')?.close();modal.replaceChildren();root.inert=false;flush();}
  function sheet(title:string,content:string,action:string,accept:()=>void,cancel=true){
    modal.innerHTML=`<section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><small>临江联合救援指挥部　/　${g.highRisk?'OP–01H':'OP–01'}</small><h2>${title}</h2>${content}<footer>${cancel?'<button id="dismiss-op">返回行动</button>':'<small>泵站岛 · 空降完成</small>'}<button id="confirm-op" class="primary">${action}</button></footer></section>`;
    root.inert=true;get('confirm-op').onclick=accept;
    (modal.querySelector<HTMLInputElement>('input')??get('confirm-op')).focus({preventScroll:true});
    if(cancel)get('dismiss-op').onclick=close;
  }
  function intro(){
    flush();windowName='intro';
    sheet(g.highRisk?'高危演习 · 断潮':'作战情报 · 留盏灯',`<p><strong>任务目标</strong>　找回盐湾 ${g.people.length} 名登记人员，分批送离。进入 H 区不等于获救，运输机离场才计数。</p>${g.highRisk?'<p><strong>空勤支援</strong>　两名护卫随队空降，不占营救名额。每晚另有 3 个敌方信号。</p>':''}<p><strong>当地情报</strong>　泵站岛仅东侧一座桥通向林场。先领取身边的橙色空投箱，按提示依次部署设施。</p><p><strong>行动期限</strong>　最多 21 天。无人待撤则提前收队；到期由其他部队接手。阵亡只回传你一人，行动失败。</p><p><kbd>WASD</kbd> 移动　<kbd>E</kbd> 交互　<kbd>M</kbd> 情报　<kbd>?</kbd> 帮助</p>`,'开始行动',close,false);
  }
  function lift(){
    if(g.flight)return notice('运输机正在执行本次任务');
    if(!g.canFly)return notice('靠近已开通的 H 区再呼叫运输机');
    const list=g.eligible();if(!list.length)return notice('H 区 10 米内没有待撤居民 · 在门灯旁按 E 联络');
    flush();windowName='lift';const target=g.pad.name;
    function names(){return Array.from(modal.querySelectorAll<HTMLInputElement>('input:checked'),b=>b.value);}
    const consequences=(chosen:string[])=>{
      const lines:string[]=[];
      const stay=list.filter(p=>!chosen.includes(p.name));
      if(stay.length)lines.push('留下：'+stay.map(p=>`${p.name}（${job(p)}）`).join('、'));
      for(const f of g.forts)if(!f.ready&&chosen.includes(f.builder)){
        lines.push(`确认后，${f.builder}将停止施工，撤销${devices[f.type].label}并退回 ${f.cost} 木。`);
      }
      return lines.join('\n');
    };
    sheet('撤离名单 · '+target,`<p>每班最多 4 人，预计 ${eta(g.tick,touchdown)} 落地（约 2 游戏小时）。先清理通道，落地后有 5 秒接人。${g.tick+flightTicks>LIMIT?'<strong>剩余时间不足以在交接前飞离。</strong>':''}</p><div class="manifest">${list.map(p=>`<label><input type="checkbox" value="${p.name}">${p.name} · ${roleName[p.role]}<span>生命 ${p.hp}　${job(p)}</span></label>`).join('')}</div><p id="op-count"></p><p id="op-plan" aria-live="polite"></p>`,'确认呼叫',()=>{if(g.call(names())){close();tactical=false;plan=undefined;selected.clear();}});
    const refresh=()=>{
      const chosen=names(),count=chosen.length;
      write('op-count',`选定 ${count} / 4 席　·　附近留守 ${list.length-count} 人`);
      write('op-plan',consequences(chosen));
      (get('confirm-op') as HTMLButtonElement).disabled=!count;
      for(const c of modal.querySelectorAll<HTMLInputElement>('input'))c.disabled=!c.checked&&count>=4;
    };
    modal.querySelector('.manifest')!.addEventListener('change',refresh);refresh();
  }
  function roster(){
    const group=g.team.filter(p=>p.status==='field').sort((a,b)=>dist(a,g.hero)-dist(b,g.hero));
    const html=`<h3>战术指挥　<span class="amber">${selected.size} / ${group.length}</span></h3><div class="mi-flex">${button('all','附近')}${button('follow','跟随')}${button('hold','守备')}${button('return','回院')}${button('harvest','采木')}</div><p>点选或框选，右键移动或采木。「附近」选 14 米内人员，回院返回原避难所。Tab 继续。</p><div class="mi-flex">${(Object.keys(devices) as Device[]).map(id=>`<button data-op="${id}" title="${devices[id].description}" aria-pressed="${plan===id}" class="${plan===id?'active':''}">${devices[id].label} ${devices[id].cost}木</button>`).join('')}</div><p>${plan?`${devices[plan].description}<br>左键在 12 米内选址 · 右键取消`:`库存 ${g.stock} 木 · 选工人后可安排施工`}</p>${group.map(p=>`<button class="unitrow ${selected.has(p.name)?'active':''}" data-name="${p.name}"><span>${p.name} <span class="rank">${roleName[p.role]}</span></span><span>${job(p)} · ${p.hp}/${p.max}</span><small>${specialties[p.role].skill}${p.role==='guard'?` · 余弹 ${p.ammo}`:''}</small></button>`).join('')||'<p>过桥找到林场求救点，按 E 救援后即可指挥。</p>'}`;
    if(html!==lastRoster){squad.innerHTML=html;lastRoster=html;}
  }
  function select(names:string[],append=false){
    if(!append)selected.clear();
    for(const n of names)if(selected.has(n))selected.delete(n);else selected.add(n);
    roster();
  }
  function act(id:string){
    if(windowName){if(id===windowName||id==='escape')close();return;}
    if(id==='audio'){audio.toggle();audioButton();return;}
    if(tactical&&id==='pause'){tactical=false;plan=undefined;flush();return;}
    if(id==='pause'||(paused&&id==='escape')){paused=!paused;flush();return;}
    if(id==='help'){
      windowName='help';flush();sheet('行动手册',`<p><strong>行动</strong>　WASD 移动，Shift 加速，滚轮缩放。移动鼠标瞄准，按住左键射击，右键近战；R 装填，F 急救。Q 在自动步枪和精准点射之间切换。点射可贯穿两人，但开火间隔更长、枪声惊动范围更大。</p><p><strong>搜救</strong>　M 打开情报设定目标。沿金色指引靠近门灯，按 E 隔门联络。居民留在院内，选中后可单独派出或叫回。医生在同侧治疗，护卫在外警戒。</p><p><strong>指挥</strong>　Tab 暂停布置，点人或框选，右键移动或采木。B 选择工事，选工人后点空地。再按 Tab 恢复。工人运回才入库。</p><p><strong>撤离</strong>　靠近已开通的 H 区，按 X 选择最多 4 人。约 2 游戏小时后落地，清路并掩护 5 秒登机；离场才算获救。空格暂停。每个昼夜 90 秒，最后一天结束强制撤离。</p>`,'知道了',close,false);return;
    }
    if(id==='intel'){
      windowName='intel';flush();intel(modal,g,(id:string)=>{
        if(!g.navigate(id))return;
        close();notice(g.flight?'已设定航班后目标 · 本班停机位不变':'已更新导航目标');
      },close);return;
    }
    if(paused)return;
    if(id==='speed'){speed=speed===1?2:speed===2?4:1;return;}
    if(id==='command'||id==='build'||id==='escape'){
      tactical=id==='build'||(id==='command'&&!tactical);plan=undefined;flush();
      if(tactical)roster();return;
    }
    if(id==='lift'){lift();return;}
    if(isDevice(id)&&tactical){plan=plan===id?undefined:id;roster();return;}
    if(tactical){
      if(id==='all')select(g.team.filter(p=>p.status==='field'&&dist(g.hero,p)<=14).map(p=>p.name));
      if(id==='harvest'||id==='hold'||id==='follow'||id==='return'){g.order([...selected],id);roster();}
      return;
    }
    if(id==='interact'){if(g.ready&&g.prompt==='呼叫运输机')lift();else g.interact();}
    if(id==='mode')g.switchMode();
    if(id==='reload')g.reloadGun();
    if(id==='heal'&&!g.heal())notice(g.meds?'生命已满':'急救包已用完');
  }
  root.onclick=e=>{
    const b=(e.target as HTMLElement).closest('button');if(!b)return;b.blur();
    if(b.dataset.name)select([b.dataset.name],true);else if(b.dataset.op)act(b.dataset.op);
  };
  function click(button:number,p:Point,from:{x:number;y:number},to:{x:number;y:number},add:boolean){
    if(!tactical||paused||windowName)return;
    if(plan){if(button===2||g.build(plan,p,[...selected]))plan=undefined;roster();return;}
    if(button===2){
      const tree=g.trees.find(t=>t.wood>0&&g.seen.has(key(t))&&[0,1,2,3].some(h=>{const q=screen(t,h);return Math.hypot(to.x-q.x,to.y-q.y)<24;}));
      g.order([...selected],tree?'harvest':'move',tree??p);roster();return;
    }
    const rect=Math.hypot(to.x-from.x,to.y-from.y)>5;
    const group=g.team.filter(a=>a.status==='field').map(a=>({p:screen(a,1),a}));
    const distance=({p}:typeof group[number])=>Math.hypot(to.x-p.x,to.y-p.y);
    const hit=group.filter(item=>rect?(item.p.x-from.x)*(item.p.x-to.x)<=0&&(item.p.y-from.y)*(item.p.y-to.y)<=0:distance(item)<24);
    if(!rect)hit.sort((a,b)=>distance(a)-distance(b));
    select(hit.slice(0,rect?hit.length:1).map(h=>h.a.name),add);
  }
  function drag(a?:{x:number;y:number},b?:{x:number;y:number}){
    box.hidden=!a||!b||!tactical;if(a&&b)Object.assign(box.style,{left:Math.min(a.x,b.x)+'px',top:Math.min(a.y,b.y)+'px',width:Math.abs(a.x-b.x)+'px',height:Math.abs(a.y-b.y)+'px'});
  }
  const labels=get('op-labels');let used=0,sidebarLeft=Infinity;
  // Reserve screen space in priority order. Measure text off-DOM, not by forcing
  // a layout after every change. Never displace enemy bars used for aiming.
  const pen=document.createElement('canvas').getContext('2d')!;
  pen.font=`12px ${getComputedStyle(root).fontFamily}`;
  const widths=new Map<string,number>();
  const slots:{x:number;y:number;half:number;height:number}[]=[];
  function label(p:Point,h:number,str:string,style='',health?:number){
    const pos=screen(p,h);let x=Math.round(pos.x),y=Math.round(pos.y);
    if(x<10||x>innerWidth-10||y<38||y>innerHeight-40)return;
    if(health===undefined){
      if(!widths.has(str))widths.set(str,Math.ceil(pen.measureText(str).width/2)+10);
      const half=widths.get(str)!,right=Math.min(innerWidth,sidebarLeft)-half-5;
      if(x>sidebarLeft||right<half+5)return;
      // Try both shoulders of a crowded group before hiding the worksite behind it.
      // Slots are sorted bottom to top: moving up can never hit an earlier slot.
      const cx=x,cy=y;
      let best=Infinity;
      for(const offset of [0,half+15,-half-15,2*half+8,-2*half-8]){
        const u=Math.min(right,Math.max(half+5,cx+offset));let v=cy;
        for(const slot of slots){
          if(Math.abs(u-slot.x)<half+slot.half&&v>slot.y-slot.height-2&&v-26<slot.y+2)v=slot.y-slot.height-2;
        }
        const score=cy-v+.8*Math.abs(u-cx);
        if(v<83||cy-v>90||score>=best)continue;
        x=u;y=v;best=score;if(!best)break;
      }
      if(!Number.isFinite(best))return;
      const idx=slots.findIndex(a=>a.y<y);
      slots.splice(idx<0?slots.length:idx,0,{x,y,half,height:26});
    }else slots.push({x,y,half:15,height:4});
    let item=labels.children[used++] as HTMLElement;if(!item){item=document.createElement('div');labels.append(item);}
    item.style.left=x+'px';item.style.top=y+'px';item.className=health===undefined?'tag '+style:'hp';
    if(health!==undefined){if(!item.firstElementChild)item.innerHTML='<i></i>';(item.firstElementChild as HTMLElement).style.width=`${100*health}%`;}
    else if(item.textContent!==str||item.firstElementChild)item.textContent=str;
  }
  function paint(){
    const t=g.time,s=g.site,focus=g.destination,flight=g.flight;
    for(const name of selected)if(!g.team.some(p=>p.status==='field'&&p.name===name))selected.delete(name);
    const safe=g.people.filter(p=>p.status==='safe').length,dead=g.people.filter(p=>p.status==='dead').length;
    write('op-sun',`${t.night>.5?'夜间':'白天'} · ${fmt(t.minute)}`);write('op-day',`DAY ${two(t.day)} / 21`);
    write('op-saved',`${two(safe)} / ${g.people.length}`);write('op-lost',`${two(dead)} / ${two(g.people.length-safe-dead)}`);
    write('op-hp',`${g.hero.hp}/${g.hero.max}`);get('op-health').style.width=`${100*g.hero.hp/g.hero.max}%`;
    write('op-mode',g.phase?`${weapons[g.fireMode].name} · Q`:'待领装备');
    write('op-ammo',g.reload?'装填中':`${two(g.mag)} / ${g.ammo}`);write('op-pack',`急救 ${g.meds}　木材 ${g.stock}${g.archive?'　档案 ✓':''}`);
    write('op-speed',speed+'×');write('op-pause',paused?'继续':'暂停');get('op-paused').hidden=!paused;
    const dispatch=g.canDispatch;
    get('op-command').classList.toggle('active',tactical);get('op-lift').classList.toggle('active',dispatch);
    get('op-objective').classList.toggle('warn',t.day===21);
    write('op-sector',`${s.name}　/　${t.day===21?'强制撤离 '+fmt(t.remaining):g.highRisk?'OP–01H　断潮':'OP–01　留盏灯'}`);
    const target=sites.find(n=>n.id===g.target)!;
    const title=!g.ready?`${g.phase+1} / 4　${setup[g.phase].label}`:g.active.has(g.target)?`撤离 · ${target.name} H`:`联络 · ${target.name}院门`;
    const passage=flight&&flight.elapsed<doorsClose?g.passage(flight.site):dispatch?g.passage(g.pad):undefined;
    const transit=get('op-transit') as HTMLProgressElement;
    transit.hidden=!flight||flight.elapsed>=touchdown;
    if(flight){
      const {elapsed,site,names,passengers}=flight,phase=flightPhase(elapsed);
      const phaseName={inbound:'在途',approach:'进近',loading:'接人',leaving:'离场'}[phase];
      const seated=`已登机 ${passengers.size} / ${names.length}`;
      transit.value=Math.min(elapsed,touchdown);
      const end=phase==='loading'?doorsClose:flightTicks;
      const when=elapsed<touchdown?eta(g.tick,touchdown-elapsed):`${Math.ceil((end-elapsed)/HZ)} 秒`;
      write('op-task',`${site.name} · ${phaseName} ${when}`);
      const waiting=g.people.filter(p=>p.status==='boarding'&&!g.aboard(p)).length;
      const instruction=phase==='leaving'?g.flightExceptions||'飞离后计数':!waiting?g.flightExceptions||'等待关舱':passage?.label||'保护通道';
      write('op-desc',elapsed<touchdown?`预计落地 · ${waiting} 人候机 · ${instruction}`:`${seated} · ${instruction}`);
    }else{
      write('op-task',title+'　'+Math.round(dist(focus,g.hero))+' m');
      const local=dispatch?`${passage?.label?passage.label+' · ':''}X 选人撤离 · Tab 派出或回院`:'';
      write('op-desc',!g.ready?'金色标记附近按 E 交互':local||(g.active.has(g.target)?'H 区附近按 X 选人 · M 更换目标':'按 M 更换目标 · 在门灯旁按 E 联络'));
    }
    const prompt=g.ready?g.prompt:dist(focus,g.hero)<=3.5?g.prompt:'';
    get('op-prompt').hidden=!prompt||tactical||!!flight||paused;write('op-prompt',`[ E ]　${prompt}`);
    if(previousSignal!==g.message)until=0;
    const msg=performance.now()<until?toast:g.messageUntil>g.tick?g.message:'';
    get('op-msg').hidden=!msg;write('op-msg',msg);
    write('op-keys',tactical?'战术暂停　/　左键框选 · 右键移动或采木 · Tab 继续':g.phase?'WASD 移动　·　Shift 跑　·　左键射击　·　右键近战　·　R 换弹　·　E 交互':'WASD 移动　·　鼠标瞄准　·　E 交互　·　空格暂停');
    const dest=screen(focus,.2),dir=get('op-dir');
    dir.hidden=dest.x>80&&dest.x<innerWidth-80&&dest.y>95&&dest.y<innerHeight-95;
    const dx=dest.x-innerWidth/2,dy=dest.y-innerHeight/2;
    const ratio=Math.min((innerWidth/2-66)/Math.max(.1,Math.abs(dx)),(innerHeight/2-110)/Math.max(.1,Math.abs(dy)));
    dir.style.left=innerWidth/2+dx*ratio+'px';dir.style.top=innerHeight/2+dy*ratio+'px';
    const route=flight?.site??target;
    write('op-dir',`${['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]} ${g.ready?route.name+(g.active.has(route.id)?' H':'院门'):'目标'}`);
    squad.hidden=!tactical;if(tactical)roster();
    used=0;slots.length=0;sidebarLeft=tactical?squad.getBoundingClientRect().left:Infinity;
    for(const e of g.enemies)if(dist(e,g.hero)<=14)label(e,2.05,'','',e.hp/e.max);
    slots.sort((a,b)=>b.y-a.y);
    if(flight){
      if(flight.elapsed>=touchdown)label(landing(flight.site),4.2,`已登机 ${flight.passengers.size} / ${flight.names.length}`,'green');
    }
    if(!g.ready)label(focus,1.65,setup[g.phase].label,'gold');
    if(!g.archive&&g.active.has('shop')&&dist(g.hero,archiveBox)<=14)label(archiveBox,1.15,'支线 · 工程档案','gold');
    for(const s of sites)if(dist(contact(s),g.hero)<14){
      if(!g.active.has(s.id)&&g.ready)label(contact(s),3.85,`${s.name} · 院内 ${s.roster.length} 人`,'gold');
      else if(g.ready&&tactical)label(landing(s),.3,'H · '+s.name,'green');
    }
    if(passage?.threat&&dist(passage.threat,g.hero)<14)label(passage.threat,2.35,passage.label,'gold');
    for(const f of g.forts){
      if(dist(f,g.hero)>14)continue;
      const kind=devices[f.type].label;
      if(!f.ready)label(f,.75,`${kind} · 施工中`,'gold');
      else if(f.type==='pit'&&f.cool>0)label(f,1.35,`燃烧 ${Math.ceil(f.cool/HZ)} 秒`,'gold');
      else if(tactical)label(f,1,`${kind} · 已启用`);
    }
    for(const p of g.team)if(p.status==='field'||(p.status==='boarding'&&!g.aboard(p))){
      const detail=tactical||p.intent==='遇险暂避'||p.intent==='出口受阻';
      label(p,2.25,detail?`${p.name} · ${job(p)}`:p.name,'green');
    }
    if(tactical)for(const t of g.trees)if(t.wood&&g.seen.has(key(t)))label(t,3.5,`${t.wood} 木`);
    while(labels.children.length>used)labels.lastElementChild!.remove();
  }
  return {paint,act,click,drag,intro,selected,get blocked(){return paused||!!windowName||tactical;},get panel(){return !!windowName;},get tactical(){return tactical;},get speed(){return speed;},
    pause(){if(!paused&&!windowName&&!tactical)act('pause');},dispose(){root.onclick=null;root.replaceChildren();root.hidden=true;modal.replaceChildren();}};
}
