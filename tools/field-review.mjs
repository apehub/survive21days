// npm run build && node tools/field-review.mjs [absolute path to local Chromium]
// Exercise dist directly. No server, game imports, state hooks or synthetic DOM events.
// FIELD_RELAY=1 also follows the exposed route back out to the street handoff.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const bin=process.argv[2]||['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
assert.ok(bin&&existsSync(bin),'Specify a local Chromium executable');
const file=resolve('dist/index.html'),url=pathToFileURL(file).href+'?chapter=1';
assert.doesNotMatch(readFileSync(file,'utf8'),/<script[^>]+src=|<link[^>]+stylesheet/i,'Expected an offline bundle');
const out=resolve('art/source/checks/field');mkdirSync(out,{recursive:true});
const browser=spawn(bin,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--force-device-scale-factor=1',
  '--remote-debugging-pipe',`--user-data-dir=${resolve(out,'profile')}`,'about:blank'],
  {stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:true});

// Private CDP pipe, with an isolated browsing context for each size.
const input=browser.stdio[3],output=browser.stdio[4],pending=new Map(),errors=[];
let sequence=0,buffer='',stderr='',session,loaded;
browser.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-1000);});
function fail(error){
  for(const {reject} of pending.values())reject(error);
  pending.clear();loaded?.reject(error);
}
browser.on('error',fail);input.on('error',fail);output.on('error',fail);
browser.on('exit',code=>fail(Error(`Chromium exited (${code}) ${stderr}`)));
function send(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,{resolve,reject});
    input.write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
const page=(method,params)=>send(method,params,session);
output.setEncoding('utf8').on('data',chunk=>{
  const messages=(buffer+chunk).split('\0');buffer=messages.pop();
  for(const message of messages){
    const {id,result,error,method,params,sessionId}=JSON.parse(message);
    if(id){
      const call=pending.get(id);pending.delete(id);
      if(error)call?.reject(Error(error.message));else call?.resolve(result);
    }else if(sessionId===session){
      if(method==='Page.loadEventFired')loaded?.resolve();
      if(method==='Runtime.exceptionThrown')errors.push(params.exceptionDetails.exception?.description||params.exceptionDetails.text);
      if(method==='Runtime.consoleAPICalled'&&params.type==='error')errors.push(params.args.map(a=>a.description??a.value).join(' '));
      if(method==='Log.entryAdded'&&params.entry.level==='error')errors.push(params.entry.text);
      if(method==='Network.requestWillBeSent'&&/^https?:/.test(params.request.url))errors.push('External request: '+params.request.url);
    }
  }
});
const expression=(fn,args)=>`(${fn})(...${JSON.stringify(args)})`;
async function evaluate(fn,...args){
  const {result,exceptionDetails}=await page('Runtime.evaluate',{expression:expression(fn,args),awaitPromise:true,returnByValue:true});
  assert.deepEqual(errors,[]);
  assert.ok(!exceptionDetails,exceptionDetails?.exception?.description||exceptionDetails?.text);
  return result.value;
}
const saves={'survive21days:rescue:career:1':'{"version":1,"merit":137}','saltbay.campaign.1':'{"version":1,"state":{"sentinel":"D2"}}'};

// Installed before the entry module. Native frames are reserved for the compositor;
// the simulated clock advances only at input boundaries, including a zero-delta
// first frame after loading, resuming or restarting. Six ticks stay below the dt cap.
function install(values){
  for(const [key,value] of Object.entries(values))localStorage.setItem(key,value);
  const paint=requestAnimationFrame.bind(window),queue=new Map();
  let now=performance.now(),serial=0;
  Object.defineProperty(performance,'now',{value:()=>now});
  window.requestAnimationFrame=fn=>{queue.set(++serial,fn);return serial;};
  window.cancelAnimationFrame=id=>queue.delete(id);
  window.fieldReview={
    painted:()=>new Promise(resolve=>paint(()=>paint(()=>resolve()))),
    advance(ticks){
      do{
        if(!queue.size)throw Error('No pending animation frame');
        const n=Math.min(6,ticks);ticks-=n;now+=n*1000/30;
        for(const id of [...queue.keys()]){
          const callback=queue.get(id);
          if(queue.delete(id))callback(now);
        }
      }while(ticks>0);
    },
  };
}
async function waitForScene(){
  // A loaded document does not imply that all GLBs and the first draw succeeded.
  await new Promise((resolve,reject)=>{
    const observer=new MutationObserver(check);
    const deadline=setTimeout(()=>finish('Scene timeout: '+document.body.innerText.slice(0,300)),60000);
    function finish(error){
      observer.disconnect();clearTimeout(deadline);
      if(error)reject(Error(error));else resolve();
    }
    function check(){
      const loading=document.querySelector('#c1-loading')?.innerText;
      if(loading?.includes('无法'))return finish(loading);
      if(document.querySelector('#c1-hud')?.checkVisibility()&&document.querySelector('#c1-scene canvas')?.checkVisibility())finish();
    }
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});check();
  });
  await document.fonts.ready;
}

// Only player-facing controls, layout and the two legacy save sentinels are read.
function inspect(stage,width,height,values){
  const visible=el=>el?.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const check=(ok,label)=>{if(!ok)throw Error(`${width}x${height} ${stage}: ${label}`);};
  const get=id=>document.querySelector('#c1-'+id);
  const text=id=>visible(get(id))?get(id).innerText.replace(/\s/g,''):'';
  check(innerWidth===width&&innerHeight===height,'unexpected viewport');
  check(document.documentElement.scrollWidth<=width+1,'horizontal page overflow');
  check(!document.querySelector('#accept-op,#launch-op,#op-task,#world canvas,#mission-ui'),'legacy mission mounted');
  check(localStorage.length===Object.keys(values).length,'unexpected save keys');
  for(const [key,value] of Object.entries(values))check(localStorage.getItem(key)===value,'modified save: '+key);
  if(stage==='order'){
    check(!get('fieldview')&&visible(get('field'))&&text('order'),'expected the clinic order without a field');
    return text('order');
  }
  const scene=document.querySelectorAll('#c1-scene canvas');
  check(!visible(get('desk'))&&visible(get('hud'))&&scene.length===1,'desk/scene/HUD isolation');
  check(get('hud').inert===(stage==='paused'),'pause must prevent underlying field interactions');
  if(stage==='paused')check(!visible(get('action')),'paused overlay must hide stale actions');
  check(visible(scene[0])&&scene[0].clientWidth===width&&scene[0].clientHeight===height,'full viewport canvas');
  check(visible(get('overlay'))===(stage==='paused'),'unexpected pause state: '+text('result'));
  const status={};
  for(const id of ['time','light','gun','health','uav','action','mission','pause','notice','result']){
    status[id]=text(id);
    if(!status[id]&&(id==='notice'||id==='result'||(id==='action'&&stage==='paused')))continue;
    const r=get(id)?.getBoundingClientRect();
    check(status[id]&&r.width>0&&r.height>0&&r.left>=-.5&&r.top>=-.5&&r.right<=width+.5&&r.bottom<=height+.5,'missing or clipped '+id);
  }
  return status;
}
function point(selector,fx,fy){
  const el=document.querySelector(selector);
  if(!el?.checkVisibility()||el.matches(':disabled,[aria-disabled=true]')||el.closest('[inert]'))throw Error('Unavailable: '+selector);
  const r=el.getBoundingClientRect(),x=r.left+r.width*fx,y=r.top+r.height*fy;
  if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||!el.contains(document.elementFromPoint(x,y)))
    throw Error(`Clipped or obstructed ${selector}: ${JSON.stringify(r)}`);
  return {x,y};
}
const mouse=(type,at)=>page('Input.dispatchMouseEvent',{type,...at,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
async function click(selector){
  const at=await evaluate(point,selector,.5,.5);
  await mouse('mousePressed',at);await mouse('mouseReleased',at);
}
const advance=ticks=>evaluate(n=>window.fieldReview.advance(n),ticks);
async function key(code,ticks=0){
  const key=code==='Space'?' ':code==='Escape'?'Escape':code.slice(-1).toLowerCase();
  const windowsVirtualKeyCode=code==='Escape'?27:key.toUpperCase().charCodeAt(0);
  await page('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode});
  if(ticks)await advance(ticks);
  await page('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode});
}

async function review(width,height){
  const size=`${width}x${height}`,shots=[];
  const {browserContextId}=await send('Target.createBrowserContext');
  const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
  ({sessionId:session}=await send('Target.attachToTarget',{targetId,flatten:true}));
  for(const domain of ['Page','Runtime','Log','Network'])await page(domain+'.enable');
  await page('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await page('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await page('Page.bringToFront');
  await page('Page.addScriptToEvaluateOnNewDocument',{source:expression(install,[saves])});
  const ready=new Promise((resolve,reject)=>{loaded={resolve,reject};});
  await Promise.all([ready,page('Page.navigate',{url}).then(({errorText})=>assert.ok(!errorText,errorText))]);
  loaded=undefined;
  await evaluate(async()=>{await document.fonts.ready;});
  const read=stage=>evaluate(inspect,stage,width,height,saves);
  async function hud(expected){
    const actual=await read(expected.result?'paused':'running');
    for(const [id,value] of Object.entries(expected))assert.match(actual[id],value,`${size} ${id} should match ${value}: ${JSON.stringify(actual)}`);
    return actual;
  }
  async function shot(stage){
    await evaluate(()=>window.fieldReview.painted());
    const {data}=await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    const png=Buffer.from(data,'base64'),name=`${stage}-${size}.png`;
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[width,height],name);
    writeFileSync(resolve(out,name),png);shots.push(name);console.log('verified',name);
  }
  await click('#c1-accept');await click('#c1-confirm');
  const order=await read('order');assert.match(order,/北街诊所.*地面接近/);
  await click('#c1-field');await evaluate(waitForScene);await advance(0);
  const initial={time:/^06:00$/,gun:/步枪24\/48/,uav:/待命.*2架次/,health:/120\/120单兵/,light:/直晒/};
  await hud(initial);await shot('initial');
  async function zoom(deltaY){
    await page('Input.dispatchMouseEvent',{type:'mouseWheel',x:width/2,y:height/2,deltaX:0,deltaY});
    await evaluate(()=>window.fieldReview.painted());await advance(0);
  }
  if(width===1280){
    await zoom(120);await shot('far');await zoom(-120);
    await evaluate(()=>{document.querySelector('#c1-scene').style.filter='grayscale(1)';});
    await shot('gray');await evaluate(()=>{document.querySelector('#c1-scene').style.filter='';});
  }

  await key('KeyQ',15);await hud({gun:/手枪10\/20/});
  const aim=await evaluate(point,'#c1-scene canvas',.61,.42);
  await page('Input.dispatchMouseEvent',{type:'mouseMoved',...aim});
  await mouse('mousePressed',aim);await advance(1);
  const fired=await hud({gun:/手枪9\/20/});await shot('shot');
  // Leave the physical button down across a pause and longer than the fire cooldown.
  await key('Space');await key('KeyQ');await advance(60);
  const paused=await hud({result:/行动暂停/});
  assert.equal(paused.time,fired.time,'paused clock');assert.equal(paused.gun,fired.gun,'paused input');
  await shot('pause');await key('Space');await advance(0);await advance(30);
  await hud({gun:/手枪9\/20/,time:/^06:01$/});await mouse('mouseReleased',aim);
  // Pause between pointerdown and its first simulation tick. Releasing while paused
  // must discard even a queued single shot, not just continuous fire.
  await mouse('mousePressed',aim);await key('Escape');await mouse('mouseReleased',aim);
  await hud({result:/行动暂停/});await click('#c1-resume');await advance(0);
  await key('KeyG',12);await hud({gun:/手枪9\/20/,uav:/飞往北窗/});await shot('uav');
  await click('#c1-pause');await hud({result:/行动暂停/});
  await click('#c1-restart');await advance(0);await hud(initial);

  // Fresh ground run: 3 m/s at 30 Hz, south street z=10.5 -> porch 6 -> lobby 2.8.
  await key('KeyW',45);await hud({time:/^06:01$/,action:/开正门/,light:/屋影/});await shot('porch');
  await key('KeyE',1);await hud({action:/关正门/});
  await key('KeyW',32);await hud({action:/前厅/,light:/室内/,time:/^06:02$/});
  await key('KeyG',1);await hud({uav:initial.uav,notice:/室内/});await shot('inside');
  await key('KeyA',19);await key('KeyW',41);await key('KeyD',46);
  await hud({action:/背起张伯/,gun:initial.gun});await shot('bedside');
  await key('KeyE',1);const carrying={health:/背负/,gun:/手枪10\/20/};
  await hud(carrying);await key('KeyQ',15);await hud(carrying);await shot('carry');

  if(width===1280){await zoom(-650);await shot('carry-close');await zoom(650);}
  if(process.env.FIELD_RELAY==='1'){
    // Slower loaded walk (2 m/s), no pre-clearing the street or steering via game state.
    await key('KeyA',69);await key('KeyS',62);await key('KeyD',28);await key('KeyS',115);
    await hud({...carrying,light:/直晒/});await shot('street');
    await key('KeyA',88);await hud({...carrying,action:/交接/});
    await key('KeyE',1);await hud({result:/街角交接/});await shot('relay');
  }else{
    await key('Escape');await hud({result:/行动暂停/});
  }
  await click('#c1-leave');
  assert.equal(await read('order'),order,'return to original action order');
  assert.deepEqual(errors,[]);
  await send('Target.disposeBrowserContext',{browserContextId});
  console.log(size,'clinic, fire/pause, UAV, restart, door, carrying, return and save isolation:',shots);
}
const timeout=setTimeout(()=>{fail(Error('Chromium timeout: '+stderr));browser.kill();},240000);
try{
  await review(1280,720);await review(960,650);
}finally{
  if(browser.exitCode===null&&!browser.killed)await send('Browser.close').catch(()=>browser.kill());
  clearTimeout(timeout);
}
