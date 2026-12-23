import { Operation } from './operation';
import { HZ } from './outcome';
import { controls } from './interface';
import { room,type Loadout,type Report } from './briefing';
import { world } from './world';
import { soundscape } from './audio';

// A local, single-player career. Never overwrite an unreadable or newer profile.
const profile='survive21days:rescue:career:1';
function career(){
  let merit=0,enabled=true;
  try{
    const raw=localStorage.getItem(profile);
    if(raw!==null){const value=JSON.parse(raw);
      if(value?.version!==1||!Number.isSafeInteger(value.merit)||value.merit<0)enabled=false;
      else merit=value.merit;
    }
  }catch{enabled=false;}
  return {get merit(){return merit;},get enabled(){return enabled;},award(n:number){
    merit+=n;if(!enabled)return;
    try{localStorage.setItem(profile,JSON.stringify({version:1,merit}));}catch{enabled=false;}
  }};
}
const actions:Record<string,string>={Tab:'command',KeyE:'interact',KeyM:'intel',KeyX:'lift',KeyB:'build',KeyQ:'mode',KeyR:'reload',KeyF:'heal',Space:'pause',Escape:'escape',Slash:'help'};
const get=(id:string)=>document.getElementById(id)!;
async function start(){
  document.body.className='mission';get('hud').remove();
  const host=get('world'),brief=get('brief'),watch=get('watch');host.className='busy';
  const view=await world(host);host.className='';const canvas=view.canvas;
  let g=new Operation(),ui:ReturnType<typeof controls>|undefined;
  const record=career(),keys=new Set<string>(),audio=soundscape();
  // Capture initial gestures before the briefing overlay consumes them.
  window.addEventListener('pointerdown',audio.unlock,true);
  window.addEventListener('keydown',audio.unlock,true);
  let stage:'room'|'drop'|'play'='room',stamp=performance.now(),acc=0,drop=0,dirty=true;
  let cursor:{x:number;y:number}|undefined,drag:{x:number;y:number}|undefined;
  let shot=false,swing=false,tap=false,bash=false;
  function flush(){keys.clear();shot=swing=tap=bash=false;drag=undefined;ui?.drag();acc=0;}
  function launch(kit:Loadout,highRisk:boolean){
    flush();g=new Operation(kit,Math.min(5,Math.floor(record.merit/100)),1729,highRisk);
    stage='drop';drop=0;cursor=undefined;watch.hidden=true;view.reset();view.field();stamp=performance.now();
    brief.replaceChildren();get('local-warning').hidden=true;
  }
  function lounge(report?:Report){
    flush();ui?.dispose();ui=undefined;stage='room';view.reset();
    if(report)record.award(report.merit);
    g=new Operation();dirty=true;audio.update(g,'room',0);
    room(brief,record.merit,launch,report);
    get('local-warning').hidden=record.enabled;
  }
  function land(){stage='play';drop=1;ui=controls(g,view.project,flush,audio);ui.intro();dirty=true;audio.update(g,'paused',drop);}
  function keydown(e:KeyboardEvent){
    if(e.ctrlKey||e.metaKey||e.altKey||stage==='room')return;
    if(stage==='drop'){if(e.code==='Space'||e.code==='Escape'){e.preventDefault();land();}return;}
    if(!ui)return;
    if(ui.panel&&!['Escape','KeyX','KeyM','Slash'].includes(e.code))return;
    const action=actions[e.code];
    if(action){e.preventDefault();if(!e.repeat)ui.act(action);return;}
    if(!ui.blocked)keys.add(e.code);
  }
  window.addEventListener('keydown',keydown);
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('resize',()=>{view.resize();dirty=true;});
  function interrupt(){flush();ui?.pause();audio.update(g,'paused',drop);}
  window.addEventListener('blur',interrupt);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();stamp=performance.now();});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();interrupt();get('gpu-warning').hidden=false;});
  canvas.addEventListener('webglcontextrestored',()=>{dirty=true;get('gpu-warning').hidden=true;});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  const pos=(e:PointerEvent)=>({x:e.clientX,y:e.clientY});
  canvas.addEventListener('pointermove',e=>{cursor=pos(e);if(drag)ui?.drag(drag,cursor);});
  canvas.addEventListener('pointerdown',e=>{
    if(!ui||ui.panel)return;
    cursor=pos(e);canvas.setPointerCapture(e.pointerId);
    if(ui.tactical){drag=cursor;return;}
    if(ui.blocked)return;
    if(e.button===0)shot=tap=true;
    if(e.button===2)swing=bash=true;
  });
  canvas.addEventListener('pointerup',e=>{
    if(e.button===0)shot=false;if(e.button===2)swing=false;
    if(ui?.tactical&&drag){ui.click(e.button,view.unproject(e.clientX,e.clientY),drag,pos(e),e.shiftKey);drag=undefined;ui.drag();}
  });
  canvas.addEventListener('pointercancel',flush);
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(ui&&!ui.panel)view.scale(e.deltaY);},{passive:false});
  const down=(code:string)=>Number(keys.has(code));
  function frame(now:number){
    const dt=Math.max(0,Math.min((now-stamp)/1000,.2));stamp=now;
    if(stage==='room'){
      const screen=brief.querySelector<HTMLElement>('.sb-stage');
      if(screen){view.briefing(screen,now);dirty=true;}
      else if(dirty){view.field();view.draw(g,'room',new Set(),0);dirty=false;}
    }else if(stage==='drop'){
      drop=Math.min(1,drop+dt/3);view.draw(g,'drop',new Set(),drop);
      audio.update(g,'drop',drop);if(drop>=1)land();
    }else if(ui){
      const aim=cursor?view.aim(cursor.x,cursor.y,g):undefined;
      if(!ui.blocked){
        acc+=dt*ui.speed*HZ;
        while(acc>=1&&!g.report){
          g.step({dx:down('KeyD')-down('KeyA'),dz:down('KeyS')-down('KeyW'),sprint:!!(down('ShiftLeft')||down('ShiftRight')),aim,shoot:shot||tap,melee:swing||bash});
          acc--;tap=bash=false;
          // A 4-tick shot can start and expire within one accelerated frame.
          if(acc>=1&&g.tick%3===0)audio.update(g,'play',drop);
        }
      }
      audio.update(g,ui.blocked?'paused':'play',drop);
      if(g.report)lounge(g.report);
      else{
        const floor=cursor?view.unproject(cursor.x,cursor.y):undefined;
        view.draw(g,ui.tactical?'command':'play',ui.selected,1,ui.tactical?floor:aim);ui.paint();
      }
    }
    requestAnimationFrame(frame);
  }
  lounge();requestAnimationFrame(frame);
}
export function boot(){
  start().catch(e=>{console.error(e);get('world').textContent=`盐湾行动未能加载：${e.message}。请使用开启 WebGL 2 的桌面浏览器。`;});
}
