import './desk.css';
import {exercise,type FiledReport} from './run';
import { fieldSheet } from './field-sheet';
import { approaches, daylight, dayLimit, initialDesk, issue, leads, operation, sites, type Desk, type Request } from './mission';
import { durations, reaction, rehearse, type Duration } from './rehearsal';

const insignia = `<svg class="c1-insignia" aria-hidden="true" viewBox="0 0 54 60" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round">
  <path d="M4 6H50V33L27 54L4 33Z M9 11H45 M13 32L22 40H32L41 32 M22 35L25 22H29L32 35 M16 18L21 19 M33 19L38 18 M27 15V18"/>
</svg>`;
const arrow = `<svg aria-hidden="true" viewBox="0 0 28 18" width="26" height="18"><path d="M1 9h24l-8-7m8 7-8 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const start = daylight(0).time;
const end = daylight(dayLimit).time;
const stages = ['intel','brief','order'] as const;
const titles = {intel:'选定首查点',brief:'接近方式',order:'行动单'};
const modes = ['foot','drone'] as const;

function header({stage}:Desk) {
  return `<header class="c1-mast"><div class="c1-identity">${insignia}<div><b>${operation.unit}</b><small>临江市救援行动　/　单人出勤</small></div></div>
    <ol>${stages.map((key,i)=>`<li ${stage===key?'aria-current="step"':''}><span>0${i+1}</span>${titles[key]}</li>`).join('')}</ol>
    <div class="c1-time"><b>${start} <span>—</span> ${end}</b><small>行动窗口 · 日落前撤离</small></div></header>`;
}

function overview(state:Desk) {
  const {stage,site} = state;
  return `<section class="c1-overview" aria-label="行动区域">
    <div class="c1-name"><h1>${operation.title}</h1><div><small>${operation.id}　/　搜救</small><b>${operation.district}</b></div></div>
    <p class="c1-goal">${operation.registered} 人登记失联。找到尽可能多的人，护送他们到河堤后的直升机。</p>
    <div class="c1-mapframe">${fieldSheet(site,stage==='intel')}
      <div class="c1-mapkey"><span><i></i>首查方向 · 非实测路线</span><span>街区示意　/　非实时</span></div>
    </div>
  </section>`;
}

function intel({site}:Desk) {
  const lead=leads[site];
  return `<section class="c1-info" aria-labelledby="c1-title">
    <h2 id="c1-title" tabindex="-1">先查哪一处？</h2>
    <p class="c1-scope">仅${leads.clinic.name}可演练，${leads.house.name}、${leads.shop.name}仅供筹划。</p>
    <div class="c1-leads" role="group" aria-label="首查点">${sites.map(key=>{
      const item=leads[key];
      return `<button data-site="${key}" aria-pressed="${site===key}"><b>${item.code}</b><span>${item.name}</span><small>${item.tag}</small></button>`;
    }).join('')}</div>
    <div aria-live="polite" class="c1-evidence"><div class="c1-source">${lead.source}<time>${lead.stamp}</time></div>
      <blockquote>${lead.evidence}</blockquote><p>${lead.gap}</p></div>
  </section>`;
}

function brief({site,mode}: Desk, seconds: Duration) {
  const lead=leads[site];
  const response=rehearse(mode,seconds);
  const action=response.intent==='orient' ? '抬头辨向' : response.intent==='investigate' ? '调查声源，未锁定人' : '仍静止，保留听觉';
  return `<section class="c1-info" aria-labelledby="c1-title">
    <h2 id="c1-title" tabindex="-1">${lead.name} <span>/ 接近方式</span></h2>
    <p class="c1-quote">将军　“别把安静当成安全。日落前，带人回来。”</p>
    <div class="c1-options" role="group" aria-label="接近方式">${modes.map(key=>`<button data-mode="${key}" aria-pressed="${key===mode}">${approaches[key]}</button>`).join('')}</div>
    <p class="c1-action">${lead[mode]}</p>
    <div class="c1-sim"><div class="c1-source">声音试算<small>假设直晒下，距声源 3 米</small></div>
      <div class="c1-length" role="group" aria-label="持续时间，仅供试算"><span>持续</span>${durations.map(n=>`<button data-seconds="${n}" aria-pressed="${seconds===n}">${n} 秒</button>`).join('')}</div>
      <div id="c1-estimate" aria-live="polite"><div class="c1-scale">${reaction.map((text,i)=>`<span class="${i===response.level?'current':''}">${text}</span>`).join('')}</div>
      <p><b>${response.label}</b> · ${action}</p></div>
    </div>
    <p class="c1-kit">随行装备　轻型外骨骼 · 侦察无人机</p>
  </section>`;
}

function order({order:o}:Extract<Desk,{stage:'order'}>) {
  const lead=leads[o.site];
  return `<section id="c1-order" class="c1-info" aria-labelledby="c1-title">
    <h2 id="c1-title" tabindex="-1">行动单 <span>/ 尚未出发</span></h2>
    <div class="c1-source">${o.unit} · ${o.size} 人<time>${start} — ${end}</time></div>
    <ol class="c1-route">
      <li><small>01　投放</small><strong>${operation.landing}</strong><p>穿戴外骨骼，携带侦察无人机。</p></li>
      <li><small>02　首查</small><strong>${lead.name} · ${approaches[o.mode]}</strong><p>${o.objective}</p></li>
      <li><small>03　撤离</small><strong>${operation.exit} · 直升机待命</strong><p>核对队尾，确认登机后再离场。主角阵亡任务失败，仅本人回传。</p></li>
    </ol>
  </section>`;
}

function footer(state:Desk) {
  const editing=state.stage!=='order' && state.saved;
  const clinic=state.stage==='order' && state.site==='clinic';
  const hint=state.stage==='order' ? (clinic ? '诊所局部演练，不计军功。'+(state.mode==='drone'?'取得控制后放飞，G 可召回。':'自行决定是否放飞。') : '此处仅可筹划。局部演练请首查北街诊所。') :
    editing ? `原单：${leads[editing.site].name} · ${approaches[editing.mode]}` :
    state.stage==='intel' ? '登记不代表存活。先核实线索，再组织撤离。' : '试算不代表现场敌情；回传只能带走你。';
  const button=state.stage==='intel'?`<button id="c1-accept" class="c1-primary">${editing?'继续修改':'接收任务'}${arrow}</button>`:
    state.stage==='brief'?`<button id="c1-back" class="c1-secondary">返回选点</button><button id="c1-confirm" class="c1-primary">${editing?'替换行动单':'生成行动单'}${arrow}</button>`:
    `<button id="c1-edit" class="${clinic?'c1-secondary':'c1-primary'}">修改行动单</button>${clinic?`<button id="c1-field" class="c1-secondary">伤员转移</button><button id="c1-convoy" class="c1-secondary">队尾过街</button><button id="c1-air" class="c1-primary">空投与撤离${arrow}</button>`:''}`;
  return `<footer class="c1-foot"><p>${hint}</p><div>${editing?'<button class="c1-revert" id="c1-revert">放弃修改</button>':''}${button}</div></footer>`;
}

export function openDesk() {
  document.title='第一章 · 留盏灯｜第七小队出勤筹划';
  document.body.className='chapter-desk';
  const root=document.createElement('main');
  root.id='c1-desk';
  document.body.replaceChildren(root);
  let state: Desk=initialDesk;
  let seconds:Duration=3;
  // Only the current signed order keeps a note. Editing a draft does not replace it.
  let filed:FiledReport|undefined;
  function draw(focus?:string) {
    const sheet=state.stage==='order' ? order(state) : state.stage==='brief' ? brief(state,seconds) : intel(state);
    const note=state.stage==='order' && filed ? `<aside id="c1-filed-report">
      <div class="c1-source">此前演练留报 · 内间待查<time>${daylight(filed.tick).time} · ${filed.place}</time></div>
      <p>${filed.line}</p></aside>` : '';
    root.innerHTML=`${header(state)}<div class="c1-body">${overview(state)}${note?`<div class="c1-signed">${sheet}${note}</div>`:sheet}</div>${footer(state)}`;
    if(focus) root.querySelector<HTMLElement>(focus)?.focus({preventScroll:true});
  }
  function apply(request:Request,focus?:string) {
    const next=issue(state,request);
    if(next===state) return;
    if(request.type==='confirm')filed=undefined;
    state=next;
    draw(focus ?? '#c1-title');
  }
  root.addEventListener('click',event=>{
    const button=event.target instanceof Element ? event.target.closest('button') : null;
    if(!button) return;
    const {site,mode,seconds:duration}=button.dataset;
    if(site) {
      const scope=button.classList.contains('c1-pin') ? '.c1-sheet' : '.c1-leads';
      apply({type:'site',value:site},`${scope} [data-site="${site}"]`);
    } else if(mode) apply({type:'mode',value:mode},`[data-mode="${mode}"]`);
    else if(duration) {
      const selected=durations.find(n=>n===Number(duration));
      if(selected && state.stage==='brief') { seconds=selected; draw(`[data-seconds="${seconds}"]`); }
    } else {
      switch(button.id) {
        case 'c1-field': case 'c1-convoy': case 'c1-air':
          if(!root.hidden && state.stage==='order' && state.order.site==='clinic') {
            root.hidden=true;
            root.querySelector('#c1-filed-report')?.remove();
            const field=button.id;
            void exercise(state.order.mode,report=>{
              if(report)filed=report;
              root.hidden=false;draw('#'+field);
            },field==='c1-air'?'air':field==='c1-convoy');
          }
          break;
        case 'c1-accept': apply({type:'accept'});break;
        case 'c1-confirm': apply({type:'confirm'});break;
        case 'c1-edit': case 'c1-back': apply({type:'back'});break;
        case 'c1-revert': apply({type:'revert'});break;
      }
    }
  });
  window.addEventListener('keydown',event=>{
    if(root.hidden)return;
    // Holding Enter on a field exit must not activate the newly focused exercise again.
    if(event.repeat && (event.code==='Enter' || event.code==='NumpadEnter'))event.preventDefault();
    if(event.key==='Escape' && !event.repeat) { event.preventDefault(); apply({type:'back'}); }
  });
  draw();
}
