// Exercise the bundled file via production DOM handlers. Only the animation clock is stepped externally.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const bin=process.argv[2]||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert.ok(bin,'Pass a local Chromium path');
const html=readFileSync('dist/index.html','utf8');
assert.equal(html.match(/;base64,Z2xURg/g)?.length,20,'seven yard + six Salt Bay + seven clinic and apron review GLBs');
assert.ok(!/<script[^>]+src=|<link[^>]+stylesheet/.test(html));
const out=resolve('art/source/checks/mission');mkdirSync(out,{recursive:true});
function review(veteran,withUI){
  const $=id=>document.getElementById(id),samples={},steps=[],layers={};
  // Snapshot the real controls at the same instant as each WebGL frame. The optional
  // review sheet is assembled offline, without executing the game or touching saves.
  function overlay(id,scene){
    if(!withUI||veteran)return;
    const root=document.getElementById('mission-ui').cloneNode(true);
    const canvas=root.querySelector('canvas');
    if(canvas){const image=document.createElement('img');image.src=scene+'.png';canvas.replaceWith(image);}
    for(const input of root.querySelectorAll('input'))input.toggleAttribute('checked',input.checked);
    layers[id]={scene,body:root.outerHTML,width:innerWidth,height:innerHeight};
  }
  // This context belongs to the review fixture only. Never touch the live file's profile.
  const career='survive21days:rescue:career:1';
  localStorage.setItem(career,JSON.stringify({version:1,merit:veteran?100:0}));
  const check=(x,label)=>{if(!x)throw Error(label);steps.push(label);};
  let now,callback,done=false;
  function finish(error){
    if(done)return;done=true;const p=document.createElement('pre');p.id='report';
    p.textContent=JSON.stringify({steps,error:error?String(error.stack??error):undefined,ui:error?document.body.innerText.slice(0,700):undefined,samples,layers});document.body.replaceChildren(p);
  }
  window.addEventListener('error',e=>finish(e.error||e.message));
  window.addEventListener('unhandledrejection',e=>finish(e.reason));
  const logError=console.error.bind(console);console.error=(...args)=>{logError(...args);finish(new Error(args.join(' ').slice(0,2500)));};
  window.requestAnimationFrame=fn=>{callback=fn;return 1;};
  const frame=(n=1,dt=200)=>{for(let i=0;i<n;i++){now+=dt;const fn=callback;callback=undefined;fn(now);}};
  const click=id=>{const el=$(id);if(!el||el.disabled)throw Error('unavailable: '+id);el.click();};
  const key=(code,up=false)=>window.dispatchEvent(new KeyboardEvent(up?'keyup':'keydown',{code,bubbles:true,cancelable:true}));
  const tap=code=>{key(code);key(code,true);};
  function run(){
    if(done)return;
    if($('world')?.textContent.includes('未能加载'))return finish($('world').textContent);
    if(!callback||!$('accept-op'))return setTimeout(run,20);
    const c=$('world').querySelector('canvas');c.setPointerCapture=()=>{};
    const pointer=(type,button,x,y)=>c.dispatchEvent(new PointerEvent(type,{button,clientX:x,clientY:y,bubbles:true,pointerId:1}));
    const sample=id=>{
      samples[id]=c.toDataURL('image/png').split(',')[1];
      if(['room','orders','day','refuge','yard','pit-plan','gate-open','pit-ready','pit-burn','approach','lift','night'].includes(id))overlay(id,id);
    };
    try{
      now=performance.now()+400;frame();
      check($('op-high-risk').disabled===!veteran,'rank controls mission availability');
      if(veteran){
        click('op-high-risk');click('accept-op');frame();check($('brief').textContent.includes('断潮'),'exercise orders');
        document.querySelector('input[value="medical"]').click();click('launch-op');frame(6);sample('squad-drop');
        frame(11);check($('hangar').textContent.includes('空勤支援'),'land with support');click('confirm-op');frame();
        check($('op-pack').textContent.includes('急救 4')&&$('op-ammo').textContent.includes('/ 84'),'medical kit and rank reserves');
        tap('Tab');frame();check($('op-squad').querySelectorAll('.unitrow').length===2&&$('op-saved').textContent==='00 / 24','two escorts outside manifest');
        finish();return;
      }
      sample('room');click('accept-op');frame();check(!!$('launch-op'),'briefing');
      check(document.querySelector('.sb-stage canvas')===c,'briefing renders in the monitor');
      frame(5);sample('orders');click('sb-back');frame();
      check($('world').contains(c)&&!!$('accept-op'),'return from briefing restores live feed');
      click('accept-op');frame();
      click('launch-op');frame(6);check($('world').contains(c)&&c.clientWidth===innerWidth,'full width landing camera');sample('drop');
      tap('Space');frame();check($('watch').inert&&document.activeElement===$('confirm-op'),'briefing input isolated');
      click('confirm-op');frame();check(!$('watch').inert,'controls restored');sample('day');
      click('op-audio');check($('op-audio').getAttribute('aria-pressed')==='false','mute audio');
      click('op-audio');frame();check($('op-audio').getAttribute('aria-pressed')==='true','restore audio');
      click('op-intel');const map=$('hangar').querySelector('dialog[open]');check(!!map,'intel');
      map.querySelector('.sb-row[data-site="post"]').click();check(map.querySelector('.sb-file').innerText.includes('失联小队')&&!map.innerText.includes('周远'),'no identity leak');
      map.querySelector('.sb-go').click();check(!$('hangar').firstElementChild,'confirm navigation');tap('KeyM');
      check($('hangar').querySelector('.sb-nav').textContent.includes('公路检查站'),'navigation persisted');
      $('hangar').querySelector('.sb-row[data-site="yard"]').click();$('hangar').querySelector('.sb-go').click();
      tap('Space');const t=$('op-sun').textContent;frame(2);check($('op-sun').textContent===t,'pause');tap('Space');
      tap('KeyE');key('KeyW');frame(3);key('KeyW',true);tap('KeyE');key('KeyD');frame(4);key('KeyD',true);tap('KeyE');
      key('KeyD');key('KeyS');frame(4);key('KeyS',true);key('KeyD',true);tap('KeyE');frame();
      check($('op-task').textContent.includes('林场'),'all four field devices');sample('bridge');
      check($('op-msg').textContent.includes('通信建立'),'new field order supersedes navigation toast');
      tap('KeyQ');frame();check($('op-mode').textContent.includes('精准点射'),'precision fire selector');tap('KeyQ');
      key('KeyD');frame(21);key('KeyD',true);
      for(let n=0;n<10;n++){
        const bar=document.querySelector('#op-labels .hp');if(!bar)break;
        const r=bar.getBoundingClientRect();pointer(n?'pointermove':'pointerdown',0,r.x+r.width/2,r.bottom+24);frame();
      }
      pointer('pointerup',0,innerWidth*.76,innerHeight*.5);
      check(!$('op-ammo').textContent.startsWith('24')&&!document.querySelector('#op-labels .hp'),'shoot');
      check($('op-prompt').hidden&&$('op-labels').textContent.includes('院内 3 人')&&!$('op-labels').textContent.includes('任清'),'road is not the contact point');
      sample('refuge');key('KeyW');key('KeyA');frame(2);key('KeyW',true);key('KeyA',true);
      check($('op-prompt').textContent.includes('院门'),'signal at the locked gate');tap('KeyE');frame();sample('yard');
      check($('op-task').textContent.includes('盐湾林场 H')&&$('op-desc').textContent.includes('X 选人撤离')&&$('op-desc').textContent.includes('Tab'),'contact keeps local pad and dispatch options');
      key('KeyS');key('KeyD');frame(2);key('KeyS',true);key('KeyD',true);
      tap('Tab');frame();check($('op-squad').innerText.includes('院内待避')&&$('op-squad').innerText.includes('看守院门'),'crew shelter instead of following');
      click('op-all');click('op-harvest');frame();check($('op-squad').innerText.includes('采集'),'direct gathering orders');
      click('op-hold');for(const name of ['林小满','邵叔'])$('op-squad').querySelector(`[data-name="${name}"]`).click();
      check($('op-squad').querySelector('.unitrow.active')?.dataset.name==='任清','dispatch one named worker');
      $('op-squad').querySelector('[data-op="pit"]').click();frame();
      check($('op-squad').textContent.includes('持续燃烧'),'pit placement instructions');
      // East shoulder of the road, outside both the gate lane and the H exclusion zone.
      const x=innerWidth/2+innerHeight*.078,y=innerHeight*.518;
      pointer('pointerdown',0,x,y);pointer('pointerup',0,x,y);frame();
      check($('op-pack').textContent.includes('木材 2')&&$('op-labels').textContent.includes('火坑 · 施工中'),'pit materials reserved before construction');
      const tags=[...$('op-labels').querySelectorAll('.tag')].map(tag=>tag.getBoundingClientRect());
      check($('op-labels').textContent.includes('林小满')&&tags.every((a,i)=>tags.slice(i+1).every(b=>a.top>=b.bottom||a.bottom<=b.top||a.left>=b.right||a.right<=b.left)),'crew and construction labels do not overlap');
      sample('pit-plan');tap('KeyX');
      const toggle=name=>$('hangar').querySelector(`input[value="${name}"]`).click();
      check($('confirm-op').disabled&&$('op-plan').textContent.includes('任清（施工）'),'empty manifest shows current work without committing');
      toggle('林小满');toggle('邵叔');
      check($('op-plan').textContent==='留下：任清（施工）'&&$('op-count').textContent.includes('2 / 4'),'preview exactly who stays');
      if(withUI)overlay('stay','pit-plan');
      toggle('任清');toggle('邵叔');
      check($('op-plan').textContent.includes('留下：邵叔（守备）')&&$('op-plan').textContent.includes('任清将停止施工，撤销火坑并退回 3 木'),'preview construction refund for selected builder only');
      const footer=$('confirm-op').parentElement.getBoundingClientRect();
      check(footer.top>=$('op-plan').getBoundingClientRect().bottom&&footer.bottom<=innerHeight,'manifest actions remain visible below refund');
      if(withUI)overlay('refund','pit-plan');
      toggle('任清');check(!$('op-plan').textContent.includes('退回'),'deselecting builder clears refund');
      toggle('任清');click('dismiss-op');frame();
      check(!$('hangar').firstElementChild&&$('op-pack').textContent.includes('木材 2')&&$('op-labels').textContent.includes('火坑 · 施工中'),'dismiss keeps materials reserved and construction active');
      tap('Tab');frame(4);sample('gate-open');frame(18);
      tap('Tab');frame();check($('op-labels').textContent.includes('火坑 · 已启用'),'crew completed pit');sample('pit-ready');tap('Tab');frame();
      tap('KeyX');check($('hangar').querySelectorAll('input').length===3,'three survivors in manifest');
      for(const input of $('hangar').querySelectorAll('input'))input.click();
      check(!$('op-plan').textContent&&!$('confirm-op').disabled,'boarding after completion does not cancel a finished fort');
      if(withUI){sample('manifest');overlay('manifest','manifest');}
      click('confirm-op');click('op-speed');click('op-speed');
      frame(4);check($('op-labels').textContent.includes('燃烧'),'pit ignited during flight');sample('pit-burn');
      const bar=$('op-transit'),before=bar.value;
      check(!bar.hidden&&before>0&&before<bar.max&&$('op-task').textContent.includes('在途'),'radio and ETA before aircraft');
      tap('Space');frame(2);check(bar.value===before,'pause freezes ETA');tap('Space');
      tap('KeyM');$('hangar').querySelector('.sb-row[data-site="clinic"]').click();$('hangar').querySelector('.sb-go').click();
      tap('KeyM');const nav=$('hangar').querySelector('.sb-nav');
      check(nav.querySelector('b').textContent.includes('盐湾林场 H')&&nav.textContent.includes('航班后：乡镇诊所')&&
        $('hangar').querySelector('.sb-row[aria-current="true"]').dataset.site==='yard'&&$('hangar').querySelector('.sb-pin[aria-current="true"]').dataset.site==='yard','map distinguishes flight from queued waypoint');
      tap('KeyM');check(bar.value===before&&$('op-task').textContent.includes('盐湾林场'),'map choice preserves flight and ETA');
      frame(4);check($('op-task').textContent.includes('进近')&&!bar.hidden,'final approach');sample('approach');
      frame(3);sample('lift');
      check(bar.hidden&&/已登机 [12] \/ 3/.test($('op-labels').textContent)&&$('op-saved').textContent.startsWith('00'),'individual boarding before credit');
      frame(3);check($('op-labels').textContent.includes('已登机 3 / 3')&&$('op-saved').textContent.startsWith('00'),'last resident has boarded');
      frame(3);check($('op-task').textContent.includes('离场')&&$('op-saved').textContent.startsWith('00'),'no credit before departure');
      frame(3);check($('op-saved').textContent.startsWith('03'),'airlift departure credits three');
      check($('op-prompt').hidden&&!$('op-lift').classList.contains('active'),'empty landing zone has no call prompt');
      check($('op-task').textContent.includes('乡镇诊所院门')&&$('op-dir').textContent.includes('乡镇诊所'),'departure restores manual follow-up route');
      check(!$('op-labels').textContent.includes('燃烧'),'pit expired after damage window');
      const noon=$('op-sun').textContent;sample('afternoon');
      for(let i=0;i<60&&$('op-sun')&&!$('op-sun').textContent.includes('夜间');i++){
        if(parseInt($('op-hp').textContent)<75)tap('KeyF');
        const enemy=document.querySelector('#op-labels .hp')?.getBoundingClientRect();
        if(enemy)pointer('pointerdown',2,enemy.x+enemy.width/2,enemy.bottom+22);
        frame();if(enemy)pointer('pointerup',2,enemy.x,enemy.y);
      }
      check($('op-sun')?.textContent.includes('夜间')&&noon!==$('op-sun').textContent,'nightfall');frame(4);sample('night');
      for(let i=0;i<100&&!$('return-room');i++)frame();
      check(!!$('return-room')&&$('brief').textContent.includes('行动失败'),'death recall');
      check(JSON.parse(localStorage.getItem(career)).merit===0,'failed mission earns no merit');
      if(withUI){frame();sample('report');overlay('report','report');}
      click('return-room');check(!!$('accept-op'),'back in operations room');
      click('accept-op');frame();click('launch-op');tap('Space');click('confirm-op');frame();
      check($('op-saved').textContent==='00 / 24'&&$('op-hp').textContent==='120/120'&&$('op-speed').textContent==='1×'&&$('op-task').textContent.includes('领取'),'next operation starts clean');
      finish();
    }catch(e){finish(e);}
  }
  window.addEventListener('load',run);
}
const withUI=process.env.MISSION_UI==='1';
function reviewSheet(layers){
  const css=html.slice(html.lastIndexOf('<style rel='),html.lastIndexOf('</style>')+8);
  assert.ok(css.includes('.sb-room')&&css.includes('#watch'),'bundled mission and room CSS');
  const frames=Object.entries(layers).map(([id,{scene,body,width,height}])=>{
    const backdrop=id==='orders'?'':`<main id="world"><img style="display:block;width:100vw;height:100vh" src="${scene}.png"></main>`;
    const source=`<!doctype html><meta charset="utf-8">${css}<body class="mission">${backdrop}${body}`;
    writeFileSync(resolve(out,`ui-${id}.html`),source);
    return `<iframe title="${id}" width="${width}" height="${height}" src="ui-${id}.html"></iframe>`;
  });
  assert.equal(frames.length,16);
  const {width,height}=layers.room;
  for(let i=0;i<frames.length;i+=2){
    const pair=`ui-${i/2+1}`,sheet=resolve(out,pair+'.html');
    writeFileSync(sheet,'<!doctype html><meta charset="utf-8"><style>body{margin:0;display:grid;background:#081419;gap:4px}iframe{border:0;display:block}</style>'+frames.slice(i,i+2).join(''));
    const result=spawnSync(bin,['--headless=new','--no-first-run','--disable-background-networking','--hide-scrollbars',
      `--user-data-dir=${resolve(out,'profile')}`,'--force-device-scale-factor=1',`--window-size=${width},${height*2+4}`,
      '--virtual-time-budget=2000',`--screenshot=${resolve(out,pair+'.png')}`,pathToFileURL(sheet).href],{encoding:'utf8',timeout:60000});
    if(result.error)throw result.error;
    assert.equal(result.status,0,result.stderr.slice(-500));
  }
  console.log('UI composites:',Object.keys(layers));
}
for(const veteran of [false,true]){
const source=resolve(out,veteran?'veteran.html':'fixture.html');writeFileSync(source,html.replace('<head>',()=>`<head><script>(${review.toString()})(${veteran},${withUI})</script>`));
const flags=['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader','--window-size=960,650','--force-device-scale-factor=1',`--user-data-dir=${resolve(out,'profile')}`,'--virtual-time-budget=16000'];
const result=spawnSync(bin,[...flags,'--dump-dom',pathToFileURL(source).href],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:230000});
if(result.error)throw result.error;
const data=result.stdout.match(/<pre id="report">(.*?)<\/pre>/s);
assert.ok(data,result.stderr.slice(-600)+' '+result.stdout.slice(-500));
const {samples,layers,...state}=JSON.parse(data[1].replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'));
for(const [k,v] of Object.entries(samples))writeFileSync(resolve(out,k+'.png'),Buffer.from(v,'base64'));
console.log(state,Object.keys(samples));assert.ok(!state.error,state.error);
if(withUI&&!veteran)reviewSheet(layers);
}
