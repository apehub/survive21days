import {buildings,contact,dist,ground,key,landing,refuges,roads,roleName,sites,woods,type Point,type Site} from './level';

type IntelState = {
  hero:Point; seen:ReadonlySet<string>; active:ReadonlySet<string>;
  people:readonly (Point & {name:string;status:string;intent?:string;missedAt?:string})[];
  target:string; nextWaypoint?:string; archive:boolean; highRisk?:boolean;
  flight?:{site:Site;passengers:ReadonlySet<string>}; contacts?:ReadonlyMap<string,string>;
};

// One metre per cell, north up. Keep the terrain and HTML hit targets on the same projection.
const width=140,height=104,west=-24,north=-52;
const at=(p:Point)=>`left:${100*(p.x-west)/width}%;top:${100*(p.z-north)/height}%`;
const number=(n:number)=>String(n).padStart(2,'0');
function bearing(a:Point,b:Point){
  const d=dist(a,b);
  const direction=['东','东南','南','西南','西','西北','北','东北'][Math.round(Math.atan2(b.z-a.z,b.x-a.x)*4/Math.PI+8)%8];
  return d<1?'已抵达':`${direction} · ${Math.round(d)} m`;
}

function draw(canvas:HTMLCanvasElement,{hero,seen}:IntelState,target:Point){
  const scale=12;
  canvas.width=width*scale;canvas.height=height*scale;
  const c=canvas.getContext('2d')!;
  c.setTransform(scale,0,0,scale,-west*scale,-north*scale);
  // Clip every layer, including thick road strokes and building edges, to runs of explored cells.
  const known=new Path2D();
  for(let z=north;z<north+height;z++){
    let start=west;
    for(let x=west;x<=west+width;x++){
      if(x<west+width&&seen.has(key({x,z})))continue;
      if(x>start)known.rect(start-.5,z-.5,x-start,1);
      start=x+1;
    }
  }
  c.save();c.clip(known);
  c.fillStyle='#134454';c.fillRect(west,north,width,height);
  for(let z=north;z<north+height;z++)for(let x=west;x<west+width;x++){
    if(!seen.has(key({x,z})))continue;
    const n=Math.sin(x*.33+z*.19)+Math.sin(z*.86-x*.4);
    if(ground(x,z)){
      const shore=!ground(x-1,z)||!ground(x+1,z)||!ground(x,z-1)||!ground(x,z+1);
      c.fillStyle=shore?'#759f93':n>.6?'#456c58':n<-.6?'#345948':'#3d6453';
      c.fillRect(x-.5,z-.5,1,1);
    }else if(n>1.5){c.fillStyle='#32717a';c.fillRect(x-.5,z,1,.16);}
  }
  c.beginPath();
  for(const [a,b] of roads){c.moveTo(a.x,a.z);c.lineTo(b.x,b.z);}
  c.lineWidth=2.1;c.strokeStyle='#74837a';c.stroke();
  c.lineWidth=1.35;c.strokeStyle='#324746';c.stroke();
  c.setLineDash([1.1,.9]);c.lineWidth=.17;c.strokeStyle='#f1d7a1';c.stroke();c.setLineDash([]);
  for(const b of buildings){
    c.fillStyle='#1a3538';c.fillRect(b.x-2.25,b.z-2.25,4.5,4.5);
    c.fillStyle='#7da69b';c.fillRect(b.x-1.9,b.z-1.9,3.8,3.8);
    c.fillStyle='#447a75';c.fillRect(b.x-1.9,b.z,3.8,1.9);
  }
  for(const r of refuges){
    c.fillStyle='#694d37';c.fillRect(r.x-2.35,r.z+2.2,4.7,3.3);
    c.fillStyle='#ffcd73';c.fillRect(r.x-1,r.gate.z-.2,2,.5);
  }
  for(const tree of woods){
    c.fillStyle='#1d483a';c.beginPath();c.arc(tree.x,tree.z,1.35,0,Math.PI*2);c.fill();
    c.fillStyle='#89ac79';c.beginPath();c.arc(tree.x-.2,tree.z-.3,.87,0,Math.PI*2);c.fill();
  }
  const light=c.createRadialGradient(hero.x,hero.z,0,hero.x,hero.z,14);
  light.addColorStop(0,'#a1f8bf33');light.addColorStop(.88,'#90e1c317');light.addColorStop(1,'#03171e45');
  c.fillStyle=light;c.fillRect(west,north,width,height);
  c.restore();

  c.lineWidth=.14;c.strokeStyle='#99d5d931';c.beginPath();
  for(let x=-20;x<=110;x+=10){c.moveTo(x,north);c.lineTo(x,north+height);}
  for(let z=-50;z<=50;z+=10){c.moveTo(west,z);c.lineTo(west+width,z);}
  c.stroke();c.fillStyle='#8ed3d476';
  for(let x=-20;x<=110;x+=10)for(let z=-50;z<=50;z+=10){
    c.fillRect(x-.55,z-.09,1.1,.18);c.fillRect(x-.09,z-.55,.18,1.1);
  }
  // A straight bearing, not a prediction of paths through the fog.
  c.beginPath();c.moveTo(hero.x,hero.z);c.lineTo(target.x,target.z);
  c.setLineDash([1.4,1]);c.strokeStyle='#ffc36d';c.lineWidth=.36;c.stroke();
}

const css=`
.sb-intel{--ice:#8de4cf;--amber:#ffc36d;--dim:#a2bfb9;--rule:1px solid #bbebd532;--num:Consolas,monospace;
  box-sizing:border-box;position:fixed;inset:0;width:min(1160px,96vw);height:min(752px,94vh);max-width:none;max-height:none;margin:auto;padding:0;
  background:#0d2427;color:#f4f1df;border:1px solid #93bbad75;border-radius:6px;box-shadow:0 18px 70px #0009;overflow:hidden;
  font:14px/1.45 'Microsoft YaHei UI','PingFang SC',sans-serif;pointer-events:auto;text-align:left}
.sb-intel::backdrop{background:#020e1573}
.sb-intel[open]{display:grid;grid-template-rows:auto minmax(0,1fr)}
.sb-intel *{box-sizing:border-box}
.sb-intel button{font:inherit;cursor:pointer;color:inherit;white-space:nowrap;border:0;background:none;margin:0;padding:0}
.sb-intel button:focus-visible{outline:2px solid #ffda89;outline-offset:-2px}
.sb-intel .sb-top,.sb-intel .sb-key,.sb-intel .sb-line,.sb-intel .sb-title,.sb-intel .sb-person{display:flex;align-items:center;gap:10px}
.sb-intel .sb-top{padding:0 20px;height:clamp(50px,8vh,68px);border-bottom:var(--rule);background:linear-gradient(105deg,#193537,#0e2426)}
.sb-intel .sb-top:before{content:'';width:7px;height:26px;background:repeating-linear-gradient(-45deg,var(--amber) 0 5px,transparent 5px 8px)}
.sb-intel .sb-top strong{font-size:19px;letter-spacing:.1em}
.sb-intel .sb-caption{color:var(--dim);font-size:12px;letter-spacing:.08em}
.sb-intel .sb-away{margin-left:auto}
.sb-intel .sb-stat{font:700 18px var(--num);color:var(--ice);margin-right:10px}
.sb-intel button.sb-return{font-size:13px;background:#234142;border:1px solid #b6e6d449;padding:6px 12px;border-radius:3px}
.sb-intel button.sb-return:hover{background:#385752;border-color:var(--amber)}
.sb-intel .sb-main{display:grid;grid-template-columns:minmax(0,1fr) clamp(298px,30vw,362px);min-height:0}
.sb-intel .sb-left{display:grid;grid-template-rows:minmax(0,1fr) auto;min-height:0}
.sb-intel .sb-board{position:relative;container-type:size;display:grid;place-items:center;overflow:hidden;background:
  repeating-linear-gradient(135deg,#78adac08 0 1px,transparent 1px 6px),radial-gradient(ellipse at 58% 50%,#143941 0%,#0b262e 52%,#071b20 90%)}
.sb-intel .sb-chart{position:relative;width:min(100cqw,${width/height*100}cqh);aspect-ratio:${width}/${height};container-type:inline-size}
.sb-intel canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.sb-intel .sb-nav{position:absolute;left:20px;top:16px;font-size:12px;color:var(--dim);pointer-events:none}
.sb-intel .sb-nav b{display:block;font-size:16px;color:var(--amber);letter-spacing:.05em;margin-top:3px}
.sb-intel .sb-nav span{font-size:13px;font-weight:400}
.sb-intel .sb-north{position:absolute;left:20px;bottom:15px;width:24px;color:var(--dim);font:700 14px var(--num);text-align:center}
.sb-intel .sb-north:after{display:block;content:'';width:16px;height:22px;margin:3px auto 0;background:linear-gradient(90deg,#cbdfd8 50%,#70948c 50%);clip-path:polygon(50% 0,100% 100%,50% 73%,0 100%)}
.sb-intel .sb-scale{position:absolute;bottom:5%;right:4%;width:${1000/width}%;font:12px var(--num);color:#c1d6cb;text-align:center;white-space:nowrap}
.sb-intel .sb-scale:after{content:'';display:block;height:4px;border:1px solid currentColor;border-top:none;margin-top:2px}
.sb-intel button.sb-pin{position:absolute;translate:-50% -50%;display:grid;place-items:center;width:36px;height:36px;color:#ccded9;font-size:clamp(12px,2cqw,14px)}
.sb-intel .sb-pin:before,.sb-intel .sb-pending{content:'';border:1.5px dashed currentColor;width:20px;height:20px;border-radius:50%;background:#06191f9e;box-sizing:border-box}
.sb-intel .sb-pin:after{content:'';position:absolute;width:4px;height:4px;border-radius:50%;background:currentColor}
.sb-intel .sb-pin.sb-open{color:var(--ice)}
.sb-intel .sb-pin.sb-open:before{border-style:solid}
.sb-intel .sb-label{position:absolute;bottom:calc(100% - 3px);padding:2px 6px;background:#071b20e8;line-height:1.5;border-radius:2px;text-align:center}
.sb-intel .sb-label span{display:block;font-size:11px;color:#ffdba1}
.sb-intel .sb-pin[aria-current=true]{color:var(--amber)}
.sb-intel .sb-pin[aria-current=true]:before,.sb-intel .sb-diamond{width:16px;height:16px;rotate:45deg;border-radius:0;border:2px solid var(--amber)}
.sb-intel .sb-pin:hover,.sb-intel .sb-pin[aria-pressed=true]{z-index:1}
.sb-intel .sb-pin:hover .sb-label,.sb-intel .sb-pin[aria-pressed=true] .sb-label{background:#24484b;box-shadow:0 0 0 1px currentColor}
.sb-intel .sb-you,.sb-intel .sb-h{display:inline-grid;place-items:center;pointer-events:none;flex-shrink:0}
.sb-intel .sb-you{width:10px;height:10px;border-radius:50%;background:#fffef4;box-shadow:0 0 0 2px #093641,0 0 0 4px #74dfff,0 0 18px 5px #66eeff66}
.sb-intel .sb-h{background:var(--ice);color:#133b3c;font:700 12px/1 var(--num);width:15px;height:15px;border-radius:2px;box-shadow:0 0 0 1px #07383b}
.sb-intel .sb-chart>.sb-you,.sb-intel .sb-chart>.sb-h{position:absolute;translate:-50% -50%;z-index:2}
.sb-intel .sb-chart>.sb-you{z-index:3}
.sb-intel .sb-key{justify-content:center;gap:clamp(11px,2vw,28px);border-top:var(--rule);padding:13px 4px;color:#c5dbd3;font-size:12px;flex-wrap:wrap}
.sb-intel .sb-key>span{display:flex;align-items:center;gap:7px;white-space:nowrap}
.sb-intel .sb-key i{display:inline-block;width:12px;height:12px}
.sb-intel .sb-key .sb-you{width:7px;height:7px;margin:0 3px}
.sb-intel .sb-key .sb-diamond{width:10px;height:10px;margin:0 2px}
.sb-intel .sb-fog{background:repeating-linear-gradient(-45deg,#769391 0 1px,transparent 1px 3px);border:1px solid #769391}
.sb-intel .sb-side{min-height:0;border-left:var(--rule);display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;--pad:clamp(12px,1.5vw,20px)}
.sb-intel .sb-line{padding:0 var(--pad);height:clamp(30px,5vh,42px);color:var(--dim);font-size:12px;letter-spacing:.06em}
.sb-intel .sb-line b{font-weight:500;color:var(--ice)}
.sb-intel button.sb-row{width:100%;display:grid;align-items:center;grid-template-columns:25px 1fr 20px 68px 48px;text-align:left;padding:0 var(--pad);
  height:clamp(27px,4.6vh,39px);font-size:13px;border-top:1px solid #caebda14;color:#e1ebe4}
.sb-intel .sb-row:hover{background:#1c3a3a}
.sb-intel .sb-row[aria-pressed=true]{background:#284241;box-shadow:inset 3px 0 var(--ice)}
.sb-intel .sb-row[aria-current=true]{color:var(--amber)}
.sb-intel .sb-row[aria-current=true][aria-pressed=true]{box-shadow:inset 3px 0 var(--amber)}
.sb-intel .sb-row b{font:12px var(--num);opacity:.7}
.sb-intel .sb-row em{font:13px var(--num);text-align:right}
.sb-intel .sb-brief{color:var(--dim);font-size:12px;text-align:right}
.sb-intel .sb-file{border-top:var(--rule);padding:clamp(9px,2vh,18px) var(--pad) 5px;overflow:auto;background:#0a1e21;scrollbar-color:#345b59 transparent}
.sb-intel .sb-title{justify-content:space-between;font-size:17px;letter-spacing:.04em;font-weight:700}
.sb-intel .sb-title span{font-size:13px;letter-spacing:0;color:var(--amber);font-weight:400}
.sb-intel .sb-text{line-height:1.65;color:#c4d9d0;margin:7px 0;font-size:13px}
.sb-intel .sb-mission{font-size:12px;color:var(--amber);margin-top:5px}
.sb-intel .sb-roster{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}
.sb-intel .sb-person{gap:4px;border-top:1px solid #d9e9df21;padding:4px 0;font-size:12px}
.sb-intel .sb-person span{color:var(--dim);font-size:11px}
.sb-intel .sb-person b{font-weight:400;margin-left:auto;color:var(--amber)}
.sb-intel b[data-state=safe]{color:var(--ice)}.sb-intel b[data-state=dead]{color:#ff9c85}
.sb-intel .sb-action{padding:9px var(--pad) 14px;background:#0a1e21}
.sb-intel button.sb-go{width:100%;padding:10px 6px;text-align:center;font-weight:700;color:#172b29;background:var(--amber);border-radius:3px;letter-spacing:.05em}
.sb-intel .sb-go:hover{background:#ffda91}
@container (max-width:490px){
  .sb-intel .sb-label{padding:1px 3px}
  .sb-intel .sb-pin[data-site=yard] .sb-label{right:6px}
  .sb-intel .sb-pin[data-site=shop] .sb-label{right:0}
  .sb-intel .sb-pin[data-site=post] .sb-label{left:0}
  .sb-intel .sb-chart>.sb-h{font-size:10px;width:12px;height:12px}
  .sb-intel .sb-chart>.sb-you{width:7px;height:7px}
}
@media(max-height:630px){
  .sb-intel{height:97vh}.sb-intel .sb-top{height:46px}.sb-intel .sb-action{padding:6px var(--pad) 9px}.sb-intel button.sb-go{padding:7px}
  .sb-intel .sb-key{padding:8px 4px}.sb-intel .sb-text{margin:4px 0;line-height:1.5}.sb-intel .sb-person{padding:2px 0}
}
@media(max-height:545px){
  .sb-intel button.sb-row{height:25px}.sb-intel .sb-file{padding-top:6px}
  .sb-intel .sb-title{font-size:15px}.sb-intel .sb-roster{row-gap:2px}
}
@media(max-width:830px){.sb-intel .sb-hide{display:none}.sb-intel .sb-top{padding:0 11px;gap:6px}.sb-intel .sb-nav{top:8px;left:10px}.sb-intel .sb-nav b{font-size:14px}}
@media(max-width:690px),(max-height:455px){
  .sb-intel .sb-main{overflow:auto;display:block}.sb-intel .sb-board{height:clamp(250px,70vw,380px)}.sb-intel .sb-side{border-left:0;border-top:var(--rule)}
  .sb-intel .sb-key{padding:7px;gap:10px}.sb-intel .sb-key>span:last-child{display:none}.sb-intel .sb-stat{font-size:14px;margin-right:2px}
  .sb-intel .sb-top strong{font-size:16px}.sb-intel .sb-top{height:46px}.sb-intel .sb-file{min-height:110px}.sb-intel .sb-return kbd{display:none}
}`;

const statuses:Record<string,string>={lost:'待救',field:'待撤',boarding:'候机',dead:'阵亡',safe:'已撤离'};
function mission(s:Site,state:IntelState){
  if(s.id==='post')return state.active.has(s.id)?'失联小队 · 已联络':'失联小队';
  if(s.id==='shop')return state.archive?'工程档案 · 已取得':state.active.has(s.id)?'工程档案 · 到修车棚前按 E 搜索':'工程档案';
  return '';
}

export function intel(host:HTMLElement,state:IntelState,choose:(id:string)=>void,close:()=>void):void {
  const {active,hero,people}=state;
  const target=sites.find(s=>s.id===state.target)??sites[0];
  const objective=(s:Site)=>active.has(s.id)?landing(s):contact(s);
  const route=state.flight?.site??target;
  const ledger=new Map(people.map(p=>[p.name,p]));
  const saved=people.filter(p=>p.status==='safe').length;
  const modal=document.createElement('dialog');
  modal.className='sb-intel';modal.setAttribute('aria-label','盐湾战场情报');
  const pads=sites.filter(s=>active.has(s.id));
  function pin(s:Site){
    const note=mission(s,state);
    return `<button class="sb-pin ${active.has(s.id)?'sb-open':''}" tabindex="-1" data-site="${s.id}" aria-current="${route===s}" style="${at(objective(s))}">
      <span class="sb-label">${s.name}${note?`<span>${note}</span>`:''}</span></button>`;
  }
  function row(s:Site,i:number){
    const n=s.roster.length,open=active.has(s.id);
    const count=s.roster.filter(([name])=>ledger.get(name)?.status==='safe').length;
    const summary=n?(open?`已撤 ${count}/${n}`:`待救 ${n}`):(open?'已部署':'待部署');
    return `<button class="sb-row" data-site="${s.id}" aria-current="${route===s}"><b>${number(i+1)}</b>${s.name}
      <span>${open?'<span class="sb-h" aria-label="撤离区已开通">H</span>':''}</span><span class="sb-brief">${summary}</span><em>${Math.round(dist(hero,objective(s)))} m</em></button>`;
  }
  modal.innerHTML=`<style>${css}</style>
    <div class="sb-top"><strong>战场情报</strong><span class="sb-caption sb-hide">${state.highRisk?'OP–01H　/　断潮':'OP–01　/　盐湾行动'}　·　已暂停</span>
      <span class="sb-caption sb-away">已撤离</span><span class="sb-stat">${number(saved)} / ${number(people.length)}</span><button class="sb-return">返回行动 <kbd>M</kbd></button></div>
    <div class="sb-main">
      <div class="sb-left">
        <div class="sb-board">
          <div class="sb-chart"><canvas aria-hidden="true"></canvas>${sites.map(pin).join('')}
            ${pads.map(s=>`<span class="sb-h" style="${at(landing(s))}">H</span>`).join('')}
            <span class="sb-you" aria-label="你的位置" style="${at(hero)}"></span><span class="sb-scale">10 m</span></div>
          <div class="sb-nav">${state.flight?`本班撤离 · ${state.nextWaypoint?'航班后：'+target.name:'离场后自动导航'}`:'当前导航 · 直线距离'}<b>${route.name} ${active.has(route.id)?'H':'院门'}　<span>${bearing(hero,objective(route))}</span></b></div><span class="sb-north">N</span>
        </div>
        <div class="sb-key"><span><i class="sb-you"></i>你的位置</span><span><i class="sb-diamond"></i>导航目标</span><span><i class="sb-pending"></i>待接应</span><span><b class="sb-h">H</b>可撤离</span><span><i class="sb-fog"></i>未探索</span></div>
      </div>
      <div class="sb-side">
        <div class="sb-line">选择站点查看情报<b class="sb-away">H 区开通　${pads.length} / ${sites.length}</b></div>
        <div>${sites.map(row).join('')}</div><div class="sb-file" aria-live="polite"></div>
        <div class="sb-action"><button class="sb-go"></button></div>
      </div>
    </div>`;
  const file=modal.querySelector<HTMLElement>('.sb-file')!,go=modal.querySelector<HTMLButtonElement>('.sb-go')!;
  const buttons=modal.querySelectorAll<HTMLButtonElement>('[data-site]');
  function select(s:Site){
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.site===s.id));
    // Seeing the signal in the fog (or walking past it) never unlocks names or dialogue.
    const open=active.has(s.id),note=mission(s,state);
    const report=open?(state.contacts?.get(s.id)?'联络记录 · '+state.contacts.get(s.id):s.story):s.id==='base'?'按行动提示完成岛上部署，开通撤离区。':
      `登记待救 ${s.roster.length} 人，身份待核实。在院门灯下按 E 联络。居民会在院内等候。`;
    const roster=open?s.roster.map(([name,role])=>{
      const person=ledger.get(name),value=person?.status??'lost';
      const status=Object.hasOwn(statuses,value)?value:'lost';
      const detail=state.flight?.passengers.has(name)?'已登机':(status==='field'||status==='boarding')&&person?.intent||statuses[status];
      return `<div class="sb-person">${name}<span>${roleName[role]}</span><b data-state="${status}">${detail}</b></div>`;
    }).join(''):'';
    const missed=people.filter(p=>p.status==='field'&&p.missedAt===s.id)
      .map(p=>`${p.name}（${bearing(hero,p)}）`).join('、');
    file.innerHTML=`<div class="sb-title">${s.name}<span>${bearing(hero,objective(s))}</span></div>
      ${missed?`<div class="sb-mission">本站误机 · ${missed}</div>`:''}
      ${note?`<div class="sb-mission">${note}</div>`:''}<div class="sb-text">${report}</div>
      ${open?`<div class="sb-roster">${roster}</div>`:''}`;
    file.scrollTop=0;
    go.textContent=`${state.flight?'设为航班后目标':s===target?'继续导航':'设为导航目标'}　·　${s.name}`;
    // Even a repeated click can pin the current H as the next stop after this flight.
    go.onclick=()=>choose(s.id);
  }
  for(const b of buttons)b.onclick=()=>select(sites.find(s=>s.id===b.dataset.site)!);
  modal.querySelector<HTMLButtonElement>('.sb-return')!.onclick=close;
  modal.oncancel=e=>{e.preventDefault();close();};
  draw(modal.querySelector('canvas')!,state,objective(route));
  select(route);
  host.replaceChildren(modal);modal.showModal();
}
