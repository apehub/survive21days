import { Game } from './sim';
import { Hud } from './hud';
import { View } from './view';
import { GridView } from './fallback';

const slot = 'saltbay.campaign.1';
let game = new Game(21), tool = 'search', speed = 0, preferred = 1;
let message = '选择救援或补给点，搜索后再部署防线。';
let previous = performance.now(), debt = 0;
const terminal = () => ['won','lost'].includes(game.s.phase);
function timing(n: number){ speed = n; previous = performance.now(); debt = 0; }
function storage(mode: 'save'|'load') {
  try {
    const raw = localStorage.getItem(slot);
    if(mode === 'save') {
      if(raw && JSON.parse(raw).version !== 1) return '存档版本不兼容，未覆盖。';
      localStorage.setItem(slot, JSON.stringify({version:1, state:game.s}));
      return '已保存到本浏览器。';
    }
    if(!raw) return '本浏览器尚无存档。';
    const {version,state} = JSON.parse(raw);
    const candidate = new Game(21);
    if(version !== 1 || !state || Object.entries(candidate.s).some(([k,v]) => !(k in state) || typeof state[k] !== typeof v || Array.isArray(v)!==Array.isArray(state[k])) ||
      !['day','night','won','lost'].includes(state.phase) || ![1,2,3].includes(state.day) ||
      !state.buildings.some((b:{type:string})=>b.type==='core')) return '进度格式不兼容，保留当前局。';
    candidate.s = state; game = candidate; timing(0); tool = 'search';
    return '读档完成，已暂停。';
  } catch { return '无法访问或解析本地存档。请检查浏览器存储权限。'; }
}
function command(cmd:string) {
  if(cmd==='restart'){
    game=new Game(21); preferred=1; timing(0); tool='search'; message='新局已就绪，点击继续。'; return;
  }
  if(cmd==='load' || cmd==='save'){message=storage(cmd);return;}
  if(terminal()) return;
  if(cmd==='pause'){ timing(speed?0:preferred); message=speed?'指挥恢复':'暂停中，仍可部署。';return; }
  if(cmd==='speed'){preferred=preferred===1?2:1;timing(preferred);message=`当前 ${speed} 倍速`;return;}
  const tips:Record<string,string>={wall:'选择空地修墙，阻挡进攻。',tower:'选择空地部署哨塔。',lure:'在防线外放置诱饵。',search:'点击救援点或物资点。',repair:'选择受损的防御设施。',focus:'点击敌群指定集火目标。'};
  if(tips[cmd]){tool=cmd;message=tips[cmd];return;}
  message=game.act(cmd);
  if(cmd==='night' && game.s.phase==='night'){tool='focus';if(!speed)timing(preferred);}
}
const hud = new Hud(document.getElementById('hud')!,command);
const host = document.getElementById('world')!;
const onCell=(x:number,y:number)=>{if(!terminal())message=game.act(tool,x,y);};
let view:View|GridView;
try { view=location.hash==='#grid'?new GridView(host,onCell):new View(host,onCell); }
catch(error){console.warn('切换战术平面图',error);view=new GridView(host,onCell);}
host.addEventListener('webglcontextlost',()=>{timing(0);view.dispose();view=new GridView(host,onCell);message='图形上下文中断，已暂停并切换平面图。';},{capture:true,once:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!terminal()){timing(0);message='切换窗口，已自动暂停。';}});
window.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')) return;
  if(e.code==='Space'){e.preventDefault();command('pause');}
});
function frame(now:number){
  debt+=Math.max(0,Math.min(250,now-previous))*speed; previous=now;
  while(debt>=100){
    const phase=game.s.phase; game.step(); debt-=100;
    if(phase!==game.s.phase){
      if(terminal()){timing(0);message=game.s.phase==='won'?'撤离成功':'泵站失守';break;}
      tool=game.s.phase==='night'?'focus':'search';message=game.s.log[0]||'';
    }
  }
  hud.update(game.s,tool,speed,message); view.draw(game.s,tool); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
