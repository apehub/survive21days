// Run the bundled local game in an isolated offscreen renderer. No server or browser profile required.
// Usage: npm run build && node tools/yard-review.mjs [absolute path to local Chromium]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const exe=process.argv[2] || ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>existsSync(p));
assert.ok(exe,'Specify a local Chromium executable');
const html=readFileSync('dist/index.html','utf8');
assert.equal(html.match(/;base64,Z2xURg/g)?.length,7,'seven embedded GLBs');
const out=resolve('dist/review');mkdirSync(out,{recursive:true});
// Supply a deterministic frame clock, but run the unmodified production module, renderer and input handlers.
function bench() {
  const $=id=>document.getElementById(id);
  let callback, now;
  window.requestAnimationFrame=fn=>{callback=fn;return 1;};
  function frame(ms=170){now+=ms;const fn=callback;callback=undefined;fn(now);}
  const check=(cond,msg)=>{if(!cond)throw Error(msg);};
  const samples={};
  function sample(name){
    samples[name]=document.querySelector('canvas').toDataURL('image/png').split(',')[1];
  }
  function pointer(button,x,y,x2=x,y2=y){
    const canvas=document.querySelector('canvas');
    // Synthetic pointer events have no system pointer to capture.
    canvas.setPointerCapture=()=>{};
    for(const type of ['pointerdown','pointermove','pointerup'])canvas.dispatchEvent(new PointerEvent(type,{button,pointerId:1,clientX:type==='pointerdown'?x:x2,clientY:type==='pointerdown'?y:y2,bubbles:true}));
  }
  function center(selector,dy){const r=document.querySelector(selector).getBoundingClientRect();return [r.x+r.width/2,r.bottom+dy];}
  function done(report){const p=document.createElement('pre');p.id='report';p.textContent=JSON.stringify(report);document.body.replaceChildren(p);}
  async function run(){
    const c=document.querySelector('canvas');
    if(!callback||!c||$('hud').hidden){
      if($('world')?.textContent.includes('无法打开'))return done({error:$('world').textContent});
      return setTimeout(run,20);
    }
    try {
      now=performance.now()+300;frame();
      $('stop').click();$('closeup').click();frame();sample('fitter');$('home').click();frame();
      pointer(0,120,220);frame();check($('unit').textContent==='未选择单位','empty click');
      pointer(0,innerWidth*.376,innerHeight*.449);frame();
      check($('unit').textContent.includes('01'),'worker hit test');
      const [x,y]=center('.tree',76);pointer(2,x,y);frame();
      check($('action').textContent==='前往赤杨树','tree command: '+$('action').textContent);
      for(let i=0;i<10;i++)frame();
      $('pause').click();frame();sample('day');
      $('light').click();for(let i=0;i<4;i++)frame();sample('night');
      $('light').click();$('pause').click();
      const stock=[];let blocked=false;
      for(let i=0;i<240;i++) {
        frame();const action=$('action').textContent, value=Number($('stock').textContent);
        if(action==='挥斧采木'&&!samples['chop']&&$('cargo').textContent.includes('2/4'))sample('chop');
        if(action==='负重返仓'&&!blocked) {
          check(!value,'early credit');$('road').click();for(let j=0;j<5;j++)frame();
          check($('action').textContent==='返仓道路不通'&&$('cargo').textContent.includes('4/4'),'blocked state');
          sample('blocked');$('road').click();blocked=true;
        }
        if(value&&value!==stock.at(-1))stock.push(value);
        if(value===9)break;
      }
      check(blocked&&stock.join(',')==='4,8,9','stock '+stock);
      check(document.querySelector('.tree').textContent==='已采尽','no stump');
      sample('delivery');
      $('crew').click();$('stop').click();frame();
      pointer(0,innerWidth*.17,innerHeight*.12,innerWidth*.56,innerHeight*.81);frame();
      check($('unit').textContent.startsWith('3 '),'box select: '+$('unit').textContent);
      pointer(2,innerWidth*.59,innerHeight*.69);frame();
      check($('action').textContent==='前往指定地点','ground order: '+$('action').textContent);
      $('work').click();$('speed').click();$('speed').click();
      for(let i=0;i<125&&$('stock').textContent!=='24';i++)frame();
      check($('stock').textContent==='24','crew delivery');
      done({stock,crew:24,blocked,samples});
    } catch(e){done({error:String(e),trace:e.stack,samples});}
  }
  window.addEventListener('load',run);
}
const source=resolve(out,'fixture.html');
writeFileSync(source,html.replace('<head>',()=>`<head><script>(${bench.toString()})()</script>`));
const result=spawnSync(exe,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader','--window-size=1280,800','--force-device-scale-factor=1',`--user-data-dir=${resolve(out,'isolated-profile')}`,'--virtual-time-budget=5000','--dump-dom',pathToFileURL(source).href],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:180000});
if(result.error)throw result.error;
const match=result.stdout.match(/<pre id="report">(.*?)<\/pre>/s);
if(!match)throw Error(`No verification result: ${result.stderr.slice(-900)} ${result.stdout.slice(-460)}`);
const {samples,...report}=JSON.parse(match[1].replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&'));
for(const [name,data] of Object.entries(samples??{}))writeFileSync(resolve(out,name+'.png'),Buffer.from(data,'base64'));
console.log(report,Object.keys(samples??{}));
assert.ok(!report.error,report.error);
