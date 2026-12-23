import css from './style.css?inline';
import { Vector3 } from 'three';
import { CAPACITY, type Cell } from '../rts/haul';
import { loadKit, world } from './field';
import { Shift, states, equal, TICK, inGrid, atDepot } from './session';
import { Stage } from './stage';

const el=(id:string)=>document.getElementById(id)!;
const text=(id:string,s:string)=>{const node=el(id);if(node.textContent!==s)node.textContent=s;};
const button=(id:string)=>el(id) as HTMLButtonElement;
async function start() {
  const kit=await loadKit();
  const stage=new Stage(kit,el('world'));
  const canvas=stage.renderer.domElement;
  canvas.setAttribute('aria-label','盐湾林场：左键选择或框选，右键采木、移动或卸货');
  let shift:Shift,paused=false,speed=1,acc=0,clock=0,stamp=performance.now(),noteUntil=0;
  let lastCargo='', pins:HTMLElement[]=[];
  const notify=(msg:string,duration=2100)=>{
    text('note',msg);el('note').classList.add('visible');noteUntil=performance.now()+duration;
  };
  function reset(crew:boolean) {
    shift=new Shift(crew);stage.reset(shift);paused=false;acc=clock=0;stamp=performance.now();
    el('markers').replaceChildren();pins=[];
    for(const cls of ['house',...stage.trees.map(()=> 'tree'),...stage.actors.map(()=>'unit')]){
      const node=document.createElement('span');node.className='pin '+cls;pins.push(node);el('markers').append(node);
    }
    text('total',`/ ${shift.total}`);text('crew',crew?'单人值班':'三人班组');
    text('road','封路');button('road').classList.remove('on');
    notify(crew?'三人分头开工 · 拖框可重新分配':'已派工 · 按 S 停下，右键树木重新派工',3200);
  }
  function place(node:HTMLElement,position:Vector3,title:string) {
    const {x,y}=stage.project(position);
    if(node.textContent!==title) node.textContent=title;
    node.hidden=y<57||x<15||x>innerWidth-15||y>innerHeight-56;
    node.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
  }
  function hud() {
    const {sim,selected}=shift;
    if(performance.now()>noteUntil) el('note').classList.remove('visible');
    const workers=sim.workers.filter(w=>selected.has(w.id)),first=workers[0];
    const loads=workers.reduce((n,w)=>n+stage.actors[w.id-1].shownLoad,0);
    text('stock',String(sim.stock));el('bar').style.width=(sim.stock/shift.total*100)+'%';
    text('unit',!first?'未选择单位':workers.length>1?`${workers.length} 名检修工`:`检修工 0${first.id}`);
    const mix=new Set(workers.map(w=>w.state));
    const state=workers.find(w=>w.state.startsWith('blocked'))?.state??first?.state;
    const label=state?.startsWith('blocked')?states[state]:mix.size>1?'分头作业':states[state];
    text('action',!first?'左键选择工人':sim.stock===shift.total&&workers.every(w=>['idle','no-trees'].includes(w.state))?'本班木料已入库':label);
    const cap=workers.length*CAPACITY, signature=loads+'/'+cap;
    if(signature!==lastCargo){
      lastCargo=signature;
      el('cargo').innerHTML=first?`负重 ${signature}　`+(workers.length===1?Array.from({length:cap},(_,i)=>`<i class="${i<loads?'full':''}"></i>`).join(''):''):'拖框可选多人';
    }
    for(const id of ['work','stop','closeup']) button(id).disabled=!first;
    button('work').disabled||=!sim.trees.some(t=>t.wood>0);
    text('pause',paused?'继续':'暂停');button('pause').classList.toggle('on',paused);
    text('light',stage.dark?'切到白天':'切到夜间');text('speed',speed+'×');
    button('closeup').classList.toggle('on',!!stage.following);
    place(pins[0],new Vector3(-7.6,3.5,0),`泵站仓库 · ${sim.stock}`);
    stage.trees.forEach((t,i)=>{
      const pending=stage.actors.filter((a,j)=>a.shownLoad<sim.workers[j].load&&equal(sim.target(a.id)??{x:-1,y:-1},t.tree)).length;
      const n=t.tree.wood+pending;
      place(pins[i+1],world(t.tree).setY(n?4.05:.89),n?`赤杨 · ${n} 木`:'已采尽');
    });
    stage.actors.forEach((a,i)=>{
      const pin=pins[1+stage.trees.length+i];
      if(!selected.has(a.id)||stage.following){pin.hidden=true;return;}
      place(pin,a.root.position.clone().setY(2.33),`0${a.id}  |  ${a.shownLoad}/${CAPACITY}`);
    });
  }
  function command(c:Cell) {
    const msg=shift.command(c);notify(msg);
    if(/^\d/.test(msg))stage.mark(c);
  }
  function action(id:string) {
    const first=shift.selected.values().next().value;
    switch(id) {
      case 'reset':reset(shift.crew);break;
      case 'crew':reset(!shift.crew);break;
      case 'light':stage.dark=!stage.dark;break;
      case 'home':stage.home();break;
      case 'pause':paused=!paused;break;
      case 'speed':speed=speed===1?2:speed===2?4:1;break;
      case 'closeup':if(first) stage.follow(first);break;
      case 'work':{
        const target=shift.sim.trees.find(t=>t.wood>0);if(target)command(target);break;
      }
      case 'road':{
        if(!shift.closed&&stage.actors.some(a=>Math.abs(a.root.position.x)<.94)) {notify('检修工正在穿过路口，暂不能封路');break;}
        if(!shift.toggleRoad()) {notify('路口被占用，暂不能封路');break;}
        text('road',shift.closed?'恢复通行':'封路');button('road').classList.toggle('on',shift.closed);
        notify(shift.closed?'路已封闭 · 在途木料留在背架上':'恢复通行 · 工人自行重算路线');break;
      }
      case 'stop':for(const n of shift.selected) shift.sim.stop(n);if(first)notify('停止作业 · 保留负重');break;
    }
  }
  document.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{action(b.id);b.blur();}));
  const box=el('box');
  let drag:{x:number;y:number;button:number;anchor:Vector3;pointer:number}|undefined;
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
    if(drag)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,pointer:e.pointerId,button:e.button,anchor:stage.anchor(e.clientX,e.clientY)};
  });
  canvas.addEventListener('pointermove',e=>{
    const x=e.clientX,y=e.clientY;
    if(!drag) {
      const pick=stage.pick(x,y);
      canvas.style.cursor=pick.id?'pointer':!inGrid(pick.cell)?'default':atDepot(pick.cell)||shift.sim.trees.some(t=>equal(t,pick.cell))?'crosshair':'default';
      return;
    }
    if(drag.pointer!==e.pointerId)return;
    if(drag.button===1)stage.pan(x,y,drag.anchor);
    if(drag.button!==0||Math.hypot(x-drag.x,y-drag.y)<5)return;
    box.hidden=false;
    Object.assign(box.style,{left:Math.min(x,drag.x)+'px',top:Math.min(y,drag.y)+'px',width:Math.abs(x-drag.x)+'px',height:Math.abs(y-drag.y)+'px'});
  });
  canvas.addEventListener('pointerup',e=>{
    if(!drag||drag.pointer!==e.pointerId)return;
    const {x,y,button}=drag;drag=undefined;box.hidden=true;
    if(button===1)return;
    const hit=stage.pick(e.clientX,e.clientY);
    if(button===2){
      const target=stage.trees.find((_t,index)=>{
        const rect=pins[index+1].getBoundingClientRect();
        return e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
      });
      const r=pins[0].getBoundingClientRect();
      const depot=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
      command(target?.tree??(depot?shift.sim.depots[0]:hit.cell));return;
    }
    if(button!==0)return;
    const rectangle=Math.hypot(x-e.clientX,y-e.clientY)>=5;
    if(!rectangle&&!hit.id&&e.pointerType==='touch'&&shift.selected.size){command(hit.cell);return;}
    if(!e.shiftKey)shift.selected.clear();
    if(rectangle) {
      for(const actor of stage.actors){
        const p=stage.project(actor.root.position.clone().setY(.96));
        if((p.x-x)*(p.x-e.clientX)<=0&&(p.y-y)*(p.y-e.clientY)<=0)shift.selected.add(actor.id);
      }
    } else if(hit.id){
      if(shift.selected.has(hit.id))shift.selected.delete(hit.id);else shift.selected.add(hit.id);
    }
    if(!shift.selected.size) notify('左键选择检修工，右键下令');
  });
  canvas.addEventListener('pointercancel',()=>{drag=undefined;box.hidden=true;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();stage.scale(e.clientX,e.clientY,e.deltaY);},{passive:false});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='KeyQ'||e.code==='KeyE'){ stage.rotate(e.code==='KeyQ'?-.16:.16);return; }
    if(e.repeat)return;
    if(e.code==='Space'){e.preventDefault();action('pause');}
    if(e.code==='KeyF')action('closeup');
    if(e.code==='KeyS')action('stop');
    if(e.code==='Escape')action('home');
    if(e.code==='KeyN')action('light');
    const id=Number(e.key);if(shift.sim.workers.some(w=>w.id===id)){shift.selected.clear();shift.selected.add(id);}
  });
  window.addEventListener('resize',()=>stage.resize());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)paused=true;stamp=performance.now();});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;notify('显卡上下文中断 · 恢复后点击继续',10000);});
  function frame(now:number) {
    const dt=Math.max(0,Math.min(.22,(now-stamp)/1000));stamp=now;
    if(!paused) {
      clock+=dt*speed;acc+=dt*speed;
      while(acc>=TICK) {
        const old=shift.sim.stock;
        shift.step();stage.tick(shift);acc-=TICK;
        if(old!==shift.sim.stock) notify(`入库 +${shift.sim.stock-old}　·　${shift.deliveries.join(' + ')}${shift.sim.stock===shift.total?'　全部送达':''}`,2600);
      }
    }
    stage.draw(shift,acc/TICK,clock,dt);hud();requestAnimationFrame(frame);
  }
  reset(false);el('hud').hidden=false;
  requestAnimationFrame(frame);
}
export function yard(){
  const style=document.createElement('style');style.textContent=css;document.head.append(style);
  start().catch(e=>{console.error(e);el('hud').hidden=true;text('world',`无法打开三维林场：${e.message}。请用支持 WebGL 2 的桌面浏览器并开启硬件加速。`);});
}
