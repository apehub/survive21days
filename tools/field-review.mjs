// npm run build && node tools/field-review.mjs [absolute path to local Chromium]
// Exercise dist directly. No server, game imports, state hooks or synthetic DOM events.
// FIELD_RELAY=1 also follows the exposed route back out to the street handoff.
// FIELD_RETURN=1 replays both choices after seeing but not contacting the lobby resident.
// FIELD_LIGHTS=1 flies both two-person manifests that must NOT trigger the scout's reply.
// FIELD_WITNESS=1 checks Yu's report, an unordered control, ordinary return and filing on the signed order.
// FIELD_WITNESS_RETURN=1 takes the same first manifest back to the clinic and evacuates all three.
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
function keyEvent(code,type,autoRepeat=false,modifiers=0){
  const key=code==='Space'?' ':['Escape','Tab','Enter'].includes(code)?code:code.slice(-1).toLowerCase();
  const windowsVirtualKeyCode=code==='Escape'?27:code==='Tab'?9:code==='Enter'?13:key.toUpperCase().charCodeAt(0);
  // Include the character for native button activation, not just a raw keydown handler.
  const text=type==='keyDown'&&code==='Enter'?'\r':undefined;
  return page('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,autoRepeat,text,modifiers});
}
async function key(code,ticks=0){
  await keyEvent(code,'rawKeyDown');
  if(ticks)await advance(ticks);
  await keyEvent(code,'keyUp');
}
async function switchTabs(){
  const {targetInfo}=await page('Target.getTargetInfo');
  const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId:targetInfo.browserContextId});
  await send('Target.activateTarget',{targetId});
  await evaluate(()=>new Promise((resolve,reject)=>{
    // The overlay can already be open. Require real focus loss as well as a paused field.
    const overlay=document.querySelector('#c1-overlay');
    const watcher=new MutationObserver(check);
    const timer=setTimeout(()=>reject(Error('Switching tabs did not blur and pause the field')),5000);
    function check(){
      if(overlay.hidden || (!document.hidden&&document.hasFocus()))return;
      watcher.disconnect();clearTimeout(timer);
      window.removeEventListener('blur',check);document.removeEventListener('visibilitychange',check);resolve();
    }
    window.addEventListener('blur',check);document.addEventListener('visibilitychange',check);
    watcher.observe(overlay,{attributes:true});check();
  }));
  await send('Target.closeTarget',{targetId});await page('Page.bringToFront');
  await evaluate(()=>window.fieldReview.painted());
}

// FIELD_CONVOY=1: check the other signed-order entry without sim hooks.
async function convoy(width,height,hud,shot){
  const state=()=>evaluate(()=>{
    const get=id=>document.querySelector('#c1-'+id);
    const shown=el=>!!el?.checkVisibility({visibilityProperty:true});
    const txt=id=>shown(get(id))?get(id).innerText.replace(/\s/g,''):'';
    return {planning:get('orders').classList.contains('planning'),roster:shown(get('orders')),
      names:['member-yu','member-shen'].map(txt),selected:['member-yu','member-shen'].map(id=>get(id).ariaPressed),
      preview:txt('preview'),reason:txt('validation'),details:txt('details'),disabled:get('execute').disabled,
      time:txt('time'),gun:txt('gun'),action:txt('action'),body:document.body.innerText};
  });
  await click('#c1-convoy');await evaluate(waitForScene);await advance(0);
  const initial=await state();assert.ok(!initial.roster);assert.doesNotMatch(initial.body,/张伯|沈岚|俞平/);
  await key('Escape');await click('#c1-stop');assert.match((await state()).details,/确认收队/);
  await click('#c1-stop');await hud({result:/已收队/});assert.match((await state()).details,/交接0人/);
  await click('#c1-restart');await advance(0);await hud({time:/06:00/,gun:/步枪24/});
  await key('KeyW',45);await key('KeyE',1);await key('KeyW',32);await key('KeyA',19);
  assert.match((await state()).action,/接应俞平/);assert.ok(!(await state()).roster);
  await key('KeyE',1);assert.match((await state()).names[0],/原地等候/);assert.equal((await state()).names[1],'');
  await key('KeyW',41);await key('KeyD',35);await hud({action:/接应沈岚/});await key('KeyE',1);
  await key('KeyD',11);await hud({action:/背起张伯/});await shot('team');
  const before=await state(),canvas=await evaluate(point,'#c1-scene canvas',.42,.44);
  await mouse('mousePressed',canvas);await key('Tab');await mouse('mouseReleased',canvas);
  await advance(90);const frozen=await state();assert.ok(frozen.planning);assert.equal(frozen.time,before.time);
  assert.equal(frozen.gun,before.gun);assert.deepEqual(frozen.selected,['true','true']);
  await click('#c1-member-yu');assert.deepEqual((await state()).selected,['true','false']);
  const ring=await evaluate(()=>{
    const el=document.querySelector('.order-ring[data-member=shen]');
    const b=el.getBoundingClientRect();if(!b.width)throw Error('missing visible medic ring');
    return {x:b.x+b.width/2,y:b.y+b.height/2-15};
  });
  await mouse('mousePressed',ring);await mouse('mouseReleased',ring);
  assert.deepEqual((await state()).selected,['false','true']);
  // With the camera centred on the operator the bed is 1.65 m east of the floor anchor.
  const bed={x:width/2+1.65*width/(2*Math.min(10.9,6.3*width/height)),y:height/2};
  await mouse('mousePressed',bed);await mouse('mouseReleased',bed);
  const invalid=await state();assert.match(invalid.reason,/不可通行/);assert.ok(invalid.disabled);
  await key('Enter');assert.ok((await state()).planning);await shot('blocked');
  await click('#c1-all');await key('KeyT');assert.match((await state()).preview,/俞平、沈岚.*街角/);
  await key('Escape');await advance(0);await advance(1);assert.ok((await state()).names.every(n=>n.includes('等候')));
  await key('KeyV');const target=await evaluate(point,'#c1-scene canvas',.40,.50);
  for(const type of ['mousePressed','mouseReleased'])await page('Input.dispatchMouseEvent',{type,...target,button:'right',buttons:type==='mousePressed'?2:0,clickCount:1});
  assert.match((await state()).reason,/可执行/);await click('#c1-cancel');await advance(0);
  await key('KeyZ',1);assert.ok((await state()).names.every(n=>/跟随|追赶/.test(n)));
  await key('KeyX',1);assert.ok((await state()).names.every(n=>n.includes('等候')));
  await key('KeyC',1);assert.ok((await state()).names.some(n=>n.includes('靠拢')));
  await key('Tab');await key('KeyT');
  await switchTabs();
  await hud({result:/行动暂停/,gun:/步枪24/});assert.ok(!(await state()).planning);
  await click('#c1-resume');await advance(0);await advance(10);await hud({gun:/步枪24/});
  await key('Escape');await click('#c1-restart');await advance(0);assert.ok(!(await state()).roster);
  // No gunfire. Stagger the two walkers by 90 ticks, then bring the patient out.
  await advance(1);await key('KeyW',45);await key('KeyE',1);await key('KeyW',32);await key('KeyA',19);
  await key('KeyE',1);await key('KeyW',41);await key('KeyD',35);await key('KeyE',1);
  await key('KeyD',11);await key('KeyE',1);await hud({health:/背负/,gun:/手枪10/});
  await click('#c1-member-yu');await click('#c1-send-relay');await shot('dispatch');
  assert.match((await state()).preview,/^俞平.*街角/);await click('#c1-execute');await advance(0);await advance(90);
  const first=await state();assert.match(first.names[0],/前往/);assert.match(first.names[1],/等候/);
  await click('#c1-member-shen');await key('KeyT');await key('Enter');await advance(0);await advance(1);
  await key('KeyA',69);await key('KeyS',62);await shot('crossing');await key('KeyD',28);
  await key('KeyS',115);await key('KeyA',88);await hud({action:/交接/});
  assert.ok((await state()).names.every(n=>n.includes('已到街角')));await key('KeyE',1);
  await hud({result:/街角交接完成/});const end=await state();assert.match(end.details,/交接3人.*尚未登机/);
  assert.match(end.details,/用弹.*0发.*0次/);assert.match(end.details,/俞平.*出门.*沈岚.*出门/);
  await shot('convoy-result');await click('#c1-leave');
}

const fieldText=id=>evaluate(id=>{
  const el=document.querySelector('#c1-'+id);
  if(!el)throw Error('Missing #c1-'+id);
  return el.innerText.replace(/\s/g,'');
},id);

const testimony='沈岚：“昨晚我举了两盏灯，怕你们只来接一个。”';
const receipt='邻组侦察员：“收到。昨天只看清了第一盏。”';
// Check the visible record separately from the roster. Seeing Shen is not hearing her.
async function lampLog(stage,expected='none',liveNotice=''){
  const controls={pause:['resume','restart','leave'],review:['resume','depart'],result:['restart','leave'],field:[]};
  for(const id of controls[stage])await evaluate(point,'#c1-'+id,.5,.5);
  const witness=expected!=='none',reply=expected==='receipt';
  const body=await evaluate(entries=>{
    if(!entries[0][1]&&document.querySelector('.flight-log'))throw Error('Unexpected flight log');
    for(const [id,line] of entries){
      const selector='#c1-'+id,nodes=document.querySelectorAll(selector);
      if(nodes.length!==Number(!!line))throw Error(`${selector}: expected ${line||'no entry'}, found ${nodes.length}`);
      if(!line)continue;
      const el=nodes[0],r=el.getBoundingClientRect();
      if(!el.closest('#c1-details')||!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||
        r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||
        !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))throw Error('Clipped or hidden '+selector);
      if(el.innerText.replace(/\s/g,'')!==line)throw Error(`Unexpected ${selector}: ${el.innerText}`);
    }
    return document.body.innerText.replace(/\s/g,'');
  },[['testimony',witness?'现场原话'+testimony:''],['receipt',reply?'飞离回执'+receipt:'']]);
  if(witness)assert.ok(body.includes(testimony),stage+' missing visible testimony');
  else {
    // The contact line can still be live on resuming. Only that exact occurrence is allowed.
    const live=stage==='field'&&liveNotice===testimony;
    if(live)assert.equal(await fieldText('notice'),testimony);
    assert.doesNotMatch(live?body.replace(testimony,''):body,/现场原话|两盏灯|怕你们只来接一个/);
  }
  if(reply)assert.ok(body.includes(receipt),stage+' missing visible reply');
  else assert.doesNotMatch(body,/飞离回执|昨天只看清了第一盏/);
}

// Walk from the drop to the hatch without ever reaching the clinic.
async function emptyFlight(hud,shot,text){
  const focus=async id=>assert.equal(await evaluate(()=>document.activeElement.id),'c1-'+id,'departure focus');
  const anonymous=async()=>{
    assert.doesNotMatch(await evaluate(()=>document.body.innerText),/俞平|沈岚|张伯/);
    assert.match(await text('details'),/未核实/);
  };
  const atStep={action:/核对登机名单/,gun:/步枪24\/48/},review={result:/离场前核对/};
  await key('KeyD',130);await key('KeyE',1); // One metre north: near the ramp is not on it.
  await hud({action:/靠近西侧踏板/});await key('KeyS',10);await hud(atStep);

  // Hold Enter before opening the review. Its native repeat must not activate a newly focused button.
  await keyEvent('Enter','keyDown');await keyEvent('KeyE','rawKeyDown');await advance(1);
  const first=await hud(review);await focus('resume');await anonymous();await lampLog('review');
  assert.match(await text('depart'),/空载/);assert.match(await text('details'),/已登机0人.*已接应未登机0人/);
  assert.match(await text('deadline'),/距日落.*实秒.*飞离需3实秒/);await shot('air-empty-review');
  await key('Tab');await focus('depart');await keyEvent('Enter','keyDown',true);await keyEvent('Enter','keyUp');
  await advance(90);assert.equal((await hud(review)).time,first.time,'held Enter must not take off');
  await key('Escape');await advance(0);await keyEvent('KeyE','rawKeyDown',true);await advance(30);
  await keyEvent('KeyE','keyUp');assert.notEqual((await hud(atStep)).time,first.time,'Esc resumes the field despite held E');

  // Lose focus before the first tick: neither a queued shot nor movement nor E has fired yet.
  const aim=await evaluate(point,'#c1-scene canvas',.42,.44);
  await mouse('mousePressed',aim);await mouse('mouseReleased',aim);
  await keyEvent('KeyA','rawKeyDown');await keyEvent('KeyE','rawKeyDown');await switchTabs();
  await hud({result:/行动暂停/,gun:atStep.gun});await lampLog('pause');await key('Escape');await advance(0);await advance(12);
  await keyEvent('KeyA','keyUp');await keyEvent('KeyE','keyUp');await hud(atStep);

  // Losing focus inside the modal keeps the manifest frozen but disarms the departure button.
  await key('KeyE',1);await key('Tab');await focus('depart');await switchTabs();
  await hud(review);await focus('resume');await key('Tab');await focus('depart');await key('Space');
  await advance(0);await advance(1);await hud(atStep);
  await key('KeyE',1);await hud(review);await anonymous();await key('Tab');await focus('depart');
  await keyEvent('Enter','keyDown');await keyEvent('Enter','keyUp');await advance(0);
  // Confirmation is flight tick 1. The last airborne tick is not yet a report, even with nobody aboard.
  await advance(88);await hud({mission:/离场.*98%/,gun:atStep.gun});await lampLog('field');
  await advance(1);await hud({result:/已飞离.*无居民撤离/});await anonymous();await lampLog('result');
  assert.match(await text('details'),/已登机0人.*已撤离0人.*用弹.*0发.*0次/);await shot('air-empty-result');
}

// At these firing positions the camera is centred. Aim relative to the operator, at torso height.
async function aimedBurst(width,height,dx,dz,ticks=11){
  const px=width/(2*Math.min(10.9,6.3*width/height));
  const at={x:width/2+dx*px,y:height/2+px*(dz*28-.9*18)/Math.hypot(28,18)};
  await mouse('mousePressed',at);await advance(ticks);await mouse('mouseReleased',at);
}
const streetBurst=(width,height,x,z)=>aimedBurst(width,height,x,z-10.5);

// Each omitted contact replaces exactly one E tick. Only leaving the patient changes walking speed.
async function clinicToHatch(width,height,hud,{shot,skip}){
  const skipYu=skip==='yu',skipShen=skip==='shen',skipZhang=skip==='zhang';
  await lampLog('field');await key('Space',1);
  await hud({time:/06:00/,mission:/求救信号/,gun:/步枪24/});
  assert.doesNotMatch(await evaluate(()=>document.body.innerText),/俞平|沈岚|张伯/);
  await key('KeyD',80);await key('KeyW',85);
  await streetBurst(width,height,-2.5,8.75);await advance(10);await streetBurst(width,height,6.4,9.46);await advance(28);
  await hud({gun:/步枪18\/48/,health:/120\/120/});
  await key('KeyW',45);await key('KeyE',1);await key('KeyW',32);await key('KeyA',19);
  await hud({action:/接应俞平/});
  if(skipYu)await advance(1);else await key('KeyE',1);
  await key('KeyW',41);await key('KeyD',35);
  await hud({action:/接应沈岚/});await lampLog('field');
  if(skipShen){await advance(1);await lampLog('field');}
  else {await key('KeyE',1);assert.equal((await hud({})).notice,testimony);}
  await key('KeyD',11);await hud({action:/背起张伯/});
  if(skipZhang){await advance(1);await hud({health:/单兵/,gun:/步枪18/});}
  else {await key('KeyE',1);await hud({health:/背负/,gun:/手枪10/});}
  await key('KeyT');
  const team=skipYu?'沈岚':skipShen?'俞平':'俞平、沈岚';
  assert.equal(await fieldText('preview'),team+'·前往河堤登机');
  if(!skip)await shot('air-orders');
  await key('Enter');await advance(0);await advance(91);
  if(skipShen||skipZhang){
    // The dispatch has displaced the transient notice. Pause must retain only an actual conversation.
    await lampLog('field');await key('Escape');await hud({result:/行动暂停/});
    await lampLog('pause',skipShen?'none':'witness');await shot(`lights-no-${skip}-pause`);
    await click('#c1-resume');await advance(0);await lampLog('field');
  }
  if(skipZhang){
    await key('KeyA',46);await key('KeyS',41);await key('KeyD',19);await key('KeyS',172);
    await advance(100);await key('KeyD',50);
  }else{
    await key('KeyA',69);await key('KeyS',62);await key('KeyD',28);await key('KeyS',258);
    await hud({health:/120\/120背负/});assert.match(await fieldText('next'),skip?/已登机1人/:/已登机2人/);
    if(!skip)await shot('air-approach');
    await key('KeyD',75);await hud({action:/交给机组/});if(!skip)await shot('air-step');
    await key('KeyE',1);
  }
  await hud({health:/单兵/,action:/核对登机名单/});await key('KeyE',1);await lampLog('review');
}

// FIELD_AIR=1: the same offline client and real controls, including both mouse bursts.
async function airlift(width,height,hud,shot){
  const text=fieldText;
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  await hud({mission:/空投中/,action:/跳过空投/,time:/06:00/});await shot('air-drop');
  await key('KeyG',36);await key('Escape');await advance(72);
  await hud({result:/行动暂停/,time:/06:00/,uav:/待命.*2架次/});
  await click('#c1-resume');await advance(0);
  const pointer={x:width*.5,y:height*.45};await mouse('mousePressed',pointer);
  await key('KeyD',54);await advance(1);await mouse('mouseReleased',pointer);
  await hud({time:/06:00/,gun:/步枪24/,mission:/求救信号/});await shot('air-landing');
  await emptyFlight(hud,shot,text);
  await click('#c1-restart');await advance(0);
  await clinicToHatch(width,height,hud,{shot});
  const review=await hud({result:/离场前核对/});await advance(90);
  assert.equal((await hud({result:/离场前核对/})).time,review.time);
  const manifest=await text('details');assert.match(manifest,/已登机3人.*未登机0人/);
  assert.equal(manifest.match(/已登机，待确认/g)?.length,3);await shot('air-review');
  await click('#c1-resume');await advance(0);await key('KeyA',10);await key('KeyE',1);
  await hud({action:/靠近西侧踏板/});assert.match(await text('next'),/已登机3人/);
  await key('KeyD',10);await key('KeyE',1);await hud({result:/离场前核对/});await lampLog('review');
  assert.equal((await text('details')).match(/已登机，待确认/g)?.length,3,'round trip preserves boarded passengers');
  await click('#c1-depart');await advance(0);
  await key('KeyT',44);await hud({mission:/离场.*50%/});await shot('air-lift');
  await key('Escape');await hud({result:/行动暂停/});assert.match(await text('details'),/已登机3人已撤离0人/);
  await lampLog('pause','witness');
  await click('#c1-resume');await advance(0);await advance(44);await hud({mission:/离场.*98%/});await lampLog('field');
  await advance(1);await hud({result:/已飞离.*诊所撤离记录/});await lampLog('result','receipt');
  const report=await text('details');
  assert.match(report,/已登机3人已撤离3人.*俞平·已撤离.*沈岚·已撤离.*张伯·已撤离/);
  assert.match(report,/6发.*生命损失0.*背负登机/);assert.doesNotMatch(report,/街角|已登机，待确认/);
  await shot('air-result');await click('#c1-leave');
}

// FIELD_RETURN=1: repeat the identical missed contact, then change only the decision at the hatch.
async function returnFlight(width,height,hud,shot){
  const review={result:/离场前核对/},unmet=/俞平·目击，未接应\/前厅/;
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  let firstManifest;
  for(const rescue of [false,true]){
    if(rescue){
      await click('#c1-restart');await advance(0);await lampLog('field');
      await key('Escape');await hud({result:/行动暂停/,mission:/空投中/});await lampLog('pause');
      assert.doesNotMatch(await fieldText('details'),/俞平|沈岚|张伯/);
      await click('#c1-resume');await advance(0);
    }
    await clinicToHatch(width,height,hud,{skip:'yu'});
    await hud({...review,time:/^06:33$/});
    const manifest=await fieldText('details');
    assert.match(manifest,/已登机2人.*已接应未登机0人/);assert.match(manifest,unmet);
    assert.match(manifest,/沈岚·已登机，待确认.*张伯·已登机，待确认/);
    assert.match(await fieldText('advice'),/俞平.*前厅.*E.*接应/);
    assert.match(await fieldText('depart'),/2人/);
    assert.equal(await evaluate(()=>document.activeElement.id),'c1-resume');
    if(!rescue){firstManifest=manifest;await shot('return-two-review');}
    else {
      assert.equal(manifest,firstManifest,'both flights must start with the same information and time');
      await key('Escape');await advance(0);await hud({action:/核对登机名单/});
      // No one can be commanded: Shen is aboard and Yu has not been contacted yet.
      await key('KeyT');
      assert.ok(await evaluate(()=>{
        const orders=document.querySelector('#c1-orders');
        return !orders.classList.contains('planning') && !document.querySelector('#c1-member-yu').checkVisibility()
          && document.querySelector('#c1-member-shen').disabled && !document.querySelector('#c1-send-relay').checkVisibility();
      }),'T at the helicopter cannot dispatch a sighting');
      await key('Enter');await key('KeyA',50);await key('KeyW',31);
      const clue=await hud({mission:/俞平.*前厅.*接应/,action:/E.*接应/});
      assert.doesNotMatch(clue.action,/侧门|核对离场/);assert.match(await fieldText('next'),/已登机2人/);
      assert.match(await evaluate(()=>document.querySelector('#c1-tags .waypoint:not([hidden])')?.innerText??''),/正门/);
      await shot('return-lobby-guide');
      await key('KeyW',141);await key('KeyA',19);await hud({action:/E接应俞平/,light:/室内/});
      await key('KeyE',1);assert.match(await fieldText('member-yu'),/俞平.*原地等候/);
      await key('KeyT');assert.match(await fieldText('preview'),/^俞平.*河堤登机/);
      assert.doesNotMatch(await fieldText('preview'),/沈岚|张伯/);await shot('return-dispatch');
      await key('Enter');await advance(0);await advance(11); // Dispatch, then let Yu clear the aisle for ten ticks.
      await key('KeyD',19);await key('KeyS',172);
      assert.match(await fieldText('next'),/已登机2人/);
      await key('KeyD',50);await hud({action:/核对登机名单/});assert.match(await fieldText('member-yu'),/已登机/);
      await key('KeyE',1);await hud({...review,time:/^06:49$/});
      const updated=await fieldText('details');assert.match(updated,/已登机3人/);
      assert.equal(updated.match(/已登机，待确认/g)?.length,3);assert.doesNotMatch(updated,/目击，未接应/);
      await lampLog('review');await shot('return-three-review');
    }
    await click('#c1-depart');await advance(0);await advance(88);await hud({mission:/离场.*98%/});
    await lampLog('field');
    if(!rescue){
      await key('Escape');await hud({result:/行动暂停/});await lampLog('pause','witness');
      assert.match(await fieldText('details'),/已登机2人已撤离0人/);
      await click('#c1-resume');await advance(0);await lampLog('field');
    }
    await advance(1);await hud({result:/已飞离.*诊所撤离记录/});await lampLog('result','receipt');
    const report=await fieldText('details'),crossing=await fieldText('crossing');
    assert.match(report,/沈岚·已撤离.*张伯·已撤离/);assert.match(report,/6发.*生命损失0/);
    assert.doesNotMatch(report,/已登机，待确认/);
    if(rescue){
      assert.match(report,/已登机3人.*已撤离3人.*俞平·已撤离/);assert.match(crossing,/俞平出门.*登机/);
      await shot('return-three-result');
    }else{
      assert.match(report,/已登机2人.*已撤离2人/);assert.match(report,unmet);
      assert.doesNotMatch(report,/俞平·已撤离/);assert.doesNotMatch(crossing,/俞平/);
      await shot('return-two-result');
    }
  }
  await click('#c1-leave');
}

// FIELD_LIGHTS=1: the same headcount as the direct return flight, but neither pair is Shen + Zhang.
async function lightsFlight(width,height,hud,shot){
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  for(const skip of ['zhang','shen']){
    const heard=skip==='zhang';
    if(!heard){await click('#c1-restart');await advance(0);}
    await clinicToHatch(width,height,hud,{skip,shot});
    await hud({result:/离场前核对/,time:heard?/^06:31$/:/^06:33$/});
    const unmet=heard?/张伯·目击，未接应\/诊所/:/沈岚·目击，未接应\/内间/;
    const manifest=await fieldText('details');
    assert.match(manifest,/已登机2人.*已接应未登机0人/);assert.match(manifest,unmet);
    assert.match(manifest,/俞平·已登机，待确认/);
    assert.match(manifest,heard?/沈岚·已登机，待确认/:/张伯·已登机，待确认/);
    assert.match(await fieldText('advice'),heard?/张伯需亲自搬运/:/沈岚.*内间.*E.*接应/);
    assert.match(await fieldText('depart'),/2人/);await shot(`lights-no-${skip}-review`);
    await click('#c1-depart');await advance(0);await advance(88);await hud({mission:/离场.*98%/});
    await lampLog('field');await advance(1);await hud({result:/已飞离.*诊所撤离记录/});
    await lampLog('result',heard?'witness':'none');
    const report=await fieldText('details');
    assert.match(report,/已登机2人已撤离2人.*俞平·已撤离/);assert.match(report,unmet);
    assert.match(report,heard?/沈岚·已撤离/:/张伯·已撤离/);
    assert.doesNotMatch(report,heard?/张伯·已撤离/:/沈岚·已撤离/);
    assert.match(report,/6发.*生命损失0/);await shot(`lights-no-${skip}-result`);
  }
  await click('#c1-leave');
}

// A clean drop without clearing the street first. Stop at tick 352 with the patient on the operator.
async function unclearedApproach(hud){
  await key('Space',1);await hud({time:/06:00/,mission:/求救信号/,gun:/步枪24/});
  await key('KeyD',80);await key('KeyW',130);await hud({action:/开正门/});await key('KeyE',1);
  await key('KeyW',32);await key('KeyA',19);await hud({action:/接应俞平/});await key('KeyE',1);
  await key('KeyW',41);await key('KeyD',35);await hud({action:/接应沈岚/});await key('KeyE',1);
  await key('KeyD',11);await hud({action:/背起张伯/});await key('KeyE',1);
  await hud({health:/120\/120背负/,gun:/手枪10/,time:/^06:11$/});
  assert.equal(await evaluate(()=>document.querySelector('#c1-orders .order-heading strong').innerText.replace(/\s/g,'')),'步行者2');
}

async function incidentLog(expected=[]){
  const rows=await evaluate(()=>{
    const panels=document.querySelectorAll('#c1-incidents');
    if(!panels.length)return [];
    const panel=panels[0],items=[...panel.querySelectorAll('li')];
    if(panels.length!==1||!panel.closest('#c1-details')||!items.length||!panel.innerText.includes('首次险情'))
      throw Error('Unexpected incident history');
    return items.map(el=>{
      const r=el.getBoundingClientRect();
      if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||r.top<0||r.bottom>innerHeight||
        r.left<0||r.right>innerWidth||!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
        throw Error('Clipped incident: '+el.innerText);
      return el.innerText.replace(/\s/g,'');
    });
  });
  assert.deepEqual(rows,expected,'first incidents in chronological order');
}

// FIELD_WARNING=1: stagger dispatches by 250 ticks and follow the exposed street without shooting.
async function warningFlight(hud,shot){
  const hit='24.9秒战士受击−20',history=[hit,'25.0秒沈岚暂避'];
  const injured={health:/100\/120背负/,notice:/^遭到攻击·生命−20$/};
  await click('#c1-air');await evaluate(waitForScene);await advance(0);await unclearedApproach(hud);
  await click('#c1-member-yu');await key('KeyT');assert.match(await fieldText('preview'),/^俞平·前往河堤登机$/);
  await key('Enter');await advance(0);await advance(91); // Yu sent at 353; wait another 90.
  await key('KeyA',69);await key('KeyS',62);await key('KeyD',28);
  await hud({time:/^06:20$/,health:/120\/120背负/});assert.match(await fieldText('member-yu'),/已登机/);
  assert.match(await fieldText('member-shen'),/原地等候/);
  await click('#c1-member-shen');await key('KeyT');assert.match(await fieldText('preview'),/^沈岚·前往河堤登机$/);
  await click('#c1-execute');await advance(0);await advance(1); // Shen sent at 603.
  assert.match(await fieldText('member-shen'),/前往指定点/);
  await key('KeyS',142);await hud({health:/120\/120背负/,gun:/手枪10/});
  await key('KeyS',1);await hud(injured);await shot('warning-hit'); // Tick 746.
  await key('KeyS',4);await hud({...injured,mission:/背张伯/});assert.match(await fieldText('member-shen'),/前往指定点/);
  await key('Escape');await hud({result:/行动暂停/});await incidentLog([hit]); // Tick 750: no foreknowledge.
  await click('#c1-resume');await advance(0);await incidentLog();
  // The centre notice reports the hit; both the mission and the live roster report Shen's evasion.
  await keyEvent('KeyS','rawKeyDown');
  for(let tick=751;tick<=757;tick++){
    await advance(1);await hud({...injured,mission:/^沈岚·需要掩护$/});
    await evaluate(point,'#c1-member-shen',.5,.8);
    assert.match(await fieldText('member-shen'),/沈岚.*80\/80.*暂避/,`evasion tick ${tick}`);
    if(tick===751){
      // The passive HUD ignores pointer events, so compare actual rectangles rather than hit-testing its labels.
      assert.ok(await evaluate(()=>{
        const boxes=['mission','member-shen','notice'].map(id=>document.querySelector('#c1-'+id).getBoundingClientRect());
        return boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));
      }),'mission, Shen and damage notice must all be legible');
      await shot('warning-overlap');
    }
  }
  await advance(1);await keyEvent('KeyS','keyUp');await hud({...injured,mission:/背张伯/}); // Tick 758.
  assert.match(await fieldText('member-shen'),/前往指定点/);
  await key('Escape');const paused=await hud({result:/行动暂停/});await lampLog('pause','witness');
  await incidentLog(history);await shot('warning-history');await switchTabs();await advance(60);
  assert.equal((await hud({result:/行动暂停/,health:injured.health})).time,paused.time);
  await incidentLog(history);await click('#c1-resume');await advance(0);await incidentLog();
  await key('KeyS',16);await hud({health:/80\/120背负/,notice:injured.notice}); // Tick 774, second hit.
  await click('#c1-pause');await hud({result:/行动暂停/});await incidentLog(history);
  await click('#c1-resume');await advance(0);await incidentLog();
  await key('KeyS',87);await key('KeyD',48);await hud({health:/20\/120背负/,gun:/手枪10/});
  assert.match(await fieldText('next'),/已登机2人/);await key('KeyD',1); // Tick 910.
  await hud({result:/行动失败.*单人回传/,health:/0\/120单兵/});await incidentLog(history);await lampLog('result','witness');
  const report=await fieldText('details');
  assert.match(report,/已登机2人已撤离0人.*俞平·已登机，待确认.*沈岚·已登机，待确认.*张伯·已接应，未登机/);
  assert.match(report,/用弹.*0发.*0次.*生命损失120/);assert.doesNotMatch(report,/·已撤离/);
  await shot('warning-recall');await click('#c1-restart');await advance(0);await incidentLog();
  await key('Escape');await hud({result:/行动暂停/,mission:/空投中/,time:/^06:00$/,health:/120\/120单兵/});
  await incidentLog();await lampLog('pause');assert.doesNotMatch(await fieldText('details'),/首次险情|战士受击|俞平|沈岚|张伯/);
  await shot('warning-reset');await click('#c1-leave');
}

// Observe the actual HUD, not the simulation's line-of-sight test. The passive HUD ignores pointer events,
// so test visible labels against the painted panels by geometry.
function routeView(porch=false,aid=false){
  const shown=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const panels=[...document.querySelectorAll('#c1-hud :is(.field-job,.field-clock,#c1-pause,#c1-uav,#c1-porch,#c1-clue,.order-roster,.order-bar,#c1-health,#c1-action,#c1-notice,#c1-gun)')].filter(shown);
  const tags=[...document.querySelectorAll('#c1-tags span')].filter(shown);
  const describe=el=>{
    const r=el.getBoundingClientRect();
    const overlaps=[...panels,...tags].filter(other=>{
      if(other===el)return false;
      const b=other.getBoundingClientRect();
      return r.left<b.right&&b.left<r.right&&r.top<b.bottom&&b.top<r.bottom;
    }).map(other=>other.id||other.className);
    return {id:el.id,text:el.innerText.replace(/\s/g,''),x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),
      clipped:!r.width||!r.height||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||
        el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1,overlaps};
  };
  if(aid)return tags.map(el=>{
    const {left,top,right,bottom}=el.getBoundingClientRect();
    return {...describe(el),bounds:[left,top,right,bottom]};
  });
  const enemies=tags.filter(el=>el.matches('.quiet,.warn')).map(describe);
  if(porch){
    const tools=['pause','uav','porch','clue'].map(id=>{
      const nodes=document.querySelectorAll('#c1-hud .field-tools #c1-'+id);
      if(nodes.length!==1)throw Error(`Expected one #c1-${id}, found ${nodes.length}`);
      const el=nodes[0];
      if(shown(el))return describe(el);
      if(el.textContent)throw Error(`Hidden stale #c1-${id}: ${el.textContent}`);
      return null;
    });
    return {enemies,tools,prompts:panels.filter(el=>el.matches('#c1-action,#c1-notice')).map(describe),
      body:document.querySelector('#c1-hud').innerText.replace(/\s/g,'')};
  }
  return {enemies,
    prompts:panels.filter(el=>el.matches('#c1-action,#c1-notice,.field-job')).map(describe),
    weightHint:/负重步伐|负重脚步|惊动|惊醒/.test(document.querySelector('#c1-hud').innerText)};
}

const dropAction=/^F放下伤员·负重步伐会惊动近处$/;
const doorAction=/^E关正门·负重脚步可能惊醒感染者$/;
function checkRouteView(view,enemies,action){
  assert.deepEqual(view.enemies.map(e=>e.text),enemies,'visible street labels');
  assert.ok(view.weightHint,'missing carrying risk');
  const prompt=view.prompts.find(p=>p.id==='c1-action');
  assert.match(prompt?.text??'',action);
  for(const item of [...view.enemies,prompt]){
    assert.ok(!item.clipped,`clipped ${item.text}`);
    assert.deepEqual(item.overlaps,[],`overlap on ${item.text}`);
  }
}

// FIELD_ROUTE=1: shift 15 eastward ticks from the final approach to the porch; also try waiting there.
async function routeFlight(hud,shot){
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  const full={health:/120\/120背负/,gun:/手枪10\/20/,uav:/待命.*2架次/};
  const noRisk=async()=>assert.ok(!(await evaluate(routeView)).weightHint,'stale carrying risk');
  const restart=async()=>{
    await click('#c1-restart');await advance(0);await lampLog('field');await incidentLog();await noRisk();
    await key('Escape');await hud({result:/行动暂停/,mission:/空投中/});await incidentLog();await lampLog('pause');
    await click('#c1-resume');await advance(0);
  };
  let fork;
  for(const route of ['straight','side','stop']){
    const side=route!=='straight',stop=route==='stop';
    if(side)await restart();
    await unclearedApproach(hud);
    await key('KeyT');assert.equal(await fieldText('preview'),'俞平、沈岚·前往河堤登机');
    await key('Enter');await advance(0);await advance(91); // Dispatch at 353, then wait 90 ticks.
    await key('KeyA',69);await key('KeyS',62);await key('KeyD',28);
    await hud({...full,time:/^06:20$/,action:dropAction,notice:/俞平已登机/});const inside=await evaluate(routeView);
    checkRouteView(inside,[],dropAction);
    await key('KeyS',40);const stance=await hud({...full,time:/^06:21$/,action:doorAction,notice:/沈岚已登机/});
    assert.match(await fieldText('next'),/已登机2人/);
    const view={inside,stance,porch:await evaluate(routeView)};
    checkRouteView(view.porch,['睡眠','睡眠'],doorAction);
    assert.ok(view.porch.enemies[0].x<view.porch.enemies[1].x,'two distinct sleepers');
    if(!side){
      fork=view;console.log('route before exit (602) and fork (642)',JSON.stringify(fork));await shot('route-fork');
    }else assert.deepEqual(view,fork,'all routes must start with identical visible labels, positions and prompts');
    if(stop){
      // Stand still in live play, not a frozen menu. Compare the fading footprint visually with route-fork.
      await advance(30);await hud({...full,time:/^06:22$/,action:doorAction,notice:/沈岚已登机/});
      const still=await evaluate(routeView);checkRouteView(still,['睡眠','睡眠'],doorAction);
      assert.deepEqual(still,view.porch,'same camera and readable prompts after 30 stationary ticks');
      await shot('route-still');
    }
    if(side)await key('KeyD',15);
    await key('KeyS',side?8:23);const outside=await evaluate(routeView); // Clear of the door interaction.
    checkRouteView(outside,['睡眠','睡眠'],dropAction);
    await key('KeyS',30);const before=await evaluate(routeView);
    checkRouteView(before,['睡眠'],dropAction);
    await key('KeyS',1);await hud({...full,time:stop?/^06:24$/:/^06:23$/});
    const street=await evaluate(routeView);
    checkRouteView(street,[side?'睡眠':'活动·追击'],dropAction);
    console.log(stop?'route at 695 / 725 / 726':'route at 665 / 695 / 696',route,JSON.stringify({outside,before,street}));
    if(!stop)await shot(side?'route-side':'route-straight');
    await key('KeyS',63); // Tick 759: first hit on the straight path only.
    if(!side){
      await hud({health:/100\/120背负/,notice:/遭到攻击.*−20/,action:dropAction});
      await key('KeyS',101);await key('KeyD',64);await hud({time:/^06:30$/});
      // Read the value without the squad number in #c1-health small. A substring could also match 120/120.
      assert.equal(await fieldText('health strong'),'20/120背负','tick 924');
      await keyEvent('KeyD','rawKeyDown');await advance(1); // Tick 925: the operator falls with ten ticks still planned.
      await hud({result:/行动失败.*单人回传/,time:/^06:30$/});
      assert.equal(await fieldText('health strong'),'0/120单兵','tick 925');
      await advance(10);await keyEvent('KeyD','keyUp');
      await incidentLog(['25.3秒战士受击−20']);await lampLog('result','witness');
      const report=await fieldText('details');
      assert.match(report,/已登机2人已撤离0人.*俞平·已登机，待确认.*沈岚·已登机，待确认.*张伯·已接应，未登机/);
      assert.match(report,/用弹.*0发.*0次.*生命损失120/);assert.doesNotMatch(report,/·已撤离/);
    }else{
      await hud(full);await key('KeyS',116);await key('KeyD',60);await hud({...full,action:/^E将张伯交给机组$/});await noRisk();
      await key('KeyE',1);await hud({health:/120\/120单兵/,action:/核对登机名单/,notice:/张伯已登机/});await noRisk();
      await key('KeyE',1);await hud({result:/离场前核对/,time:stop?/^06:32$/:/^06:31$/});await lampLog('review');await incidentLog();
      assert.equal((await fieldText('details')).match(/已登机，待确认/g)?.length,3);
      await click('#c1-depart');await advance(0);await advance(88);await hud({mission:/离场.*98%/});await lampLog('field');
      await advance(1);await hud({result:/已飞离.*诊所撤离记录/,time:stop?/^06:35$/:/^06:34$/});
      await incidentLog();await lampLog('result','receipt');
      const report=await fieldText('details');
      assert.match(report,/已登机3人已撤离3人.*俞平·已撤离.*沈岚·已撤离.*张伯·已撤离/);
      assert.match(report,/用弹.*0发.*0次.*生命损失0/);
      assert.match(await fieldText('crossing'),stop?/张伯背负登机32\.2秒/:/张伯背负登机31\.2秒/);
    }
    assert.match(await fieldText('crossing'),/俞平出门.*受伤0·登机19\.2秒.*沈岚出门.*受伤0·登机20\.7秒/);
    await shot(stop?'route-still-departed':side?'route-departed':'route-recall');
  }
  // Independent short run: release the patient one tick after the first loaded step, before the old notice expires.
  await restart();await unclearedApproach(hud);await key('KeyS',1);
  await hud({...full,action:dropAction,notice:/外骨骼承重/});await key('KeyF',1);
  const lowered=await hud({health:/120\/120单兵/,action:/E背起张伯/,notice:/已放下张伯/,gun:/Q换枪/});
  assert.doesNotMatch(lowered.notice,/仅能用手枪|承重/);assert.doesNotMatch(lowered.gun,/锁定/);await noRisk();
  await shot('route-lowered');await key('KeyQ',15);await hud({gun:/步枪24\/48/});
  await key('Escape');await click('#c1-leave');
}

// Positive presence checks prevent a hidden name or waypoint from passing as a resolved overlap.
async function aidTags(width,height,tick,phase){
  const tags=await evaluate(routeView,false,true);
  const required=tick===553?['沈岚·医护','张伯2m']:['俞平·倒下','沈岚·医护','张伯3m','狂躁·追击'];
  const label=`${width}x${height} tick ${tick} ${phase}: ${JSON.stringify(tags)}`;
  for(const text of required)assert.equal(tags.filter(t=>t.text===text).length,1,`expected one ${text}: ${label}`);
  for(const tag of tags)assert.ok(!tag.clipped&&!tag.overlaps.length,`obscured ${tag.text}: ${label}`);
}

// Check the live row independently of the completed treatments in the pause/result panel.
async function aidLine(expected='',state,planning=false){
  const line=await evaluate(()=>{
    const nodes=document.querySelectorAll('#c1-aid'),el=nodes[0],row=document.querySelector('#c1-member-shen');
    if(nodes.length!==1||!row.contains(el))throw Error('Expected one #c1-member-shen #c1-aid');
    if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})){
      if(el.textContent)throw Error('Hidden stale aid: '+el.textContent);
      return '';
    }
    const r=el.getBoundingClientRect(),b=row.getBoundingClientRect(),status=row.querySelector('.order-state').getBoundingClientRect();
    if(!r.width||!r.height||r.top<status.bottom||r.left<b.left||r.right>b.right||r.bottom>b.bottom||
      el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1||
      !row.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))throw Error('Clipped or obscured aid: '+el.innerText);
    return el.innerText.replace(/\s/g,'');
  });
  assert.equal(line,expected,'Shen: target, uninterrupted progress and kits');
  if(expected){
    for(const id of ['member-shen',planning?'all':'tactics','send-relay','pause'])await evaluate(point,'#c1-'+id,.5,.5);
    assert.match(await fieldText('member-shen .order-state'),state);
  }else assert.doesNotMatch(await fieldText('member-shen'),/照护|停步|药包|余\d包/);
}

async function careHistory(expected=[]){
  const record=await evaluate(()=>{
    const panels=document.querySelectorAll('#c1-care');
    if(!panels.length)return [];
    const panel=panels[0],dialog=panel.closest('[role=dialog]');
    if(panels.length!==1||!panel.closest('#c1-details')||!panel.querySelector('ol>li')||!dialog)
      throw Error('Duplicate, empty or misplaced care report');
    if(dialog.scrollTop||dialog.scrollLeft||dialog.scrollHeight>dialog.clientHeight+1||dialog.scrollWidth>dialog.clientWidth+1)
      throw Error(`Care report scrolls: ${dialog.scrollWidth}x${dialog.scrollHeight} in ${dialog.clientWidth}x${dialog.clientHeight}`);
    const readable=el=>{
      const r=el.getBoundingClientRect();
      if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||!r.width||!r.height||r.top<0||r.bottom>innerHeight||
        r.left<0||r.right>innerWidth||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1||
        !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))throw Error('Clipped report entry: '+el.innerText);
      return el.innerText.replace(/\s/g,'');
    };
    dialog.querySelectorAll('.roster,.flight-summary,#c1-crossing,#c1-incidents li').forEach(readable);
    return [...panel.querySelectorAll('b,ol>li,span')].map(readable);
  });
  assert.deepEqual(record,expected.length?['沈岚照护',...expected,`余${2-expected.length}包`]:[],'only completed treatments');
  const details=await fieldText('details');
  assert.doesNotMatch(details,/处理伤情/,'no duplicate treatment total');
  // The whitespace-stripped next timestamp can run directly into the previous amount.
  assert.equal(details.match(/(?:战士|俞平)\+/g)?.length??0,expected.length,'actual recovery counted once');
}

// FIELD_AID=1: both runs interrupt tick 45. Spend the same 90 ticks either with Shen or after sending her away.
async function aidFlight(width,height,hud,shot,stress=false){
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  const hit=['8.7秒战士受击−20'],treatments=['20.0秒战士+24','21.5秒战士+16'];
  const idle=n=>`靠近停步1.5秒·余${n}包`,empty='药包用尽·余0包';
  const progress=(percent,packs)=>`照护战士${percent}%·余${packs}包`;
  const health=async(hp,carrying=false)=>assert.equal(await fieldText('health strong'),`${hp}/120${carrying?'背负':'单兵'}`);
  const notice=()=>evaluate(()=>document.querySelector('#c1-notice').innerText);
  const reset=async()=>{
    await click('#c1-restart');await advance(0);await aidLine();await health(120);
    await key('Escape');await hud({result:/行动暂停/,mission:/空投中/,time:/^06:00$/});
    await lampLog('pause');await incidentLog();await careHistory();
    assert.doesNotMatch(await fieldText('details'),/沈岚|俞平|张伯|照护|受击/);
  };
  const pause=async(log,frame,history=hit)=>{
    const live=await notice();
    await click('#c1-pause');const before=await hud({result:/行动暂停/});
    await incidentLog(history);await lampLog('pause','witness');await careHistory(log);
    if(frame)await shot(frame);
    await advance(90);assert.deepEqual(await hud({result:/行动暂停/}),before,'frozen care pause');
    await incidentLog(history);await careHistory(log);await click('#c1-resume');await advance(0);
    assert.equal(await notice(),live,'pause changed the live notification');
    await incidentLog();await careHistory();await lampLog('field','none',live);
  };
  let fork;
  for(const stay of stress?[true]:[false,true]){
    const log=stay?treatments:[],hp=stay?120:80,remaining=stay?empty:idle(2);
    await key('Space',1);await hud({gun:/步枪24\/48/,uav:/待命.*2架次/});await health(120);await aidLine();
    // Same aim as the clear route. Wait 120 rather than ten ticks between bursts: two real hits, 260 and 287.
    await key('KeyD',80);await key('KeyW',85);await streetBurst(width,height,-2.5,8.75);
    await advance(83);await health(120);await advance(1);await health(100);
    await hud({notice:/遭到攻击.*−20/,gun:/步枪21\/48/});await advance(26);await health(100);
    await advance(1);await health(80);await hud({notice:/遭到攻击.*−20/});await aidLine();
    assert.doesNotMatch(await evaluate(()=>document.body.innerText),/沈岚|照护|药包/);
    if(!stay)await shot('aid-hurt');
    await advance(9);await streetBurst(width,height,6.4,9.46);await advance(28);await health(80);
    await hud({time:/^06:11$/,gun:/步枪18\/48/});
    await key('KeyW',45);await key('KeyE',1);await key('KeyW',32);await key('KeyA',19);await key('KeyE',1);
    await key('KeyW',41);await key('KeyD',35);await hud({action:/E接应沈岚/});await aidLine();
    await key('Escape');await hud({result:/行动暂停/});await careHistory();await incidentLog(hit);await lampLog('pause');
    assert.match(await fieldText('details'),/沈岚·目击，未接应/);await click('#c1-resume');await advance(0);
    await key('KeyE',1);await aidLine(progress(2,2),/原地等候/); // 510: contact itself is the first stationary tick.
    assert.equal((await hud({time:/^06:17$/})).notice,testimony);
    await advance(43);await health(80);await aidLine(progress(97,2),/原地等候/);
    await hud({action:/^靠近伤员·E背起$/}); // 553: 1.151 m from Zhang, beyond the 1.12 m lift radius.
    assert.equal(await notice(),testimony,'live contact at tick 553');
    if(!stay)await shot('aid-44');
    if(!stress)await aidTags(width,height,553,'before pause');
    await pause([]);await health(80);await aidLine(progress(97,2),/原地等候/);
    if(!stress)await aidTags(width,height,553,'after resume');
    await key('KeyD',1);await health(80);await aidLine(idle(2),/原地等候/);
    const interrupted=await hud({time:/^06:18$/,action:/^E背起张伯·切换手枪$/});
    if(!stay){fork=interrupted;await shot('aid-interrupted');}
    else if(!stress)assert.deepEqual(interrupted,fork,'same injury and interruption at 554');
    if(stay){
      await advance(1);await aidLine(progress(2,2),/原地等候/);await health(80);
      await advance(43);await aidLine(progress(97,2),/原地等候/);await health(80);
      await advance(1);await health(104);await aidLine(idle(1),/原地等候/);
      await hud({notice:/沈岚已为你处理伤情\+24.*剩1包/});await shot('aid-first');
      await advance(1);await aidLine(progress(2,1),/原地等候/);
      await advance(43);await health(104);await aidLine(progress(97,1),/原地等候/);
      await pause(treatments.slice(0,1));await health(104);await aidLine(progress(97,1),/原地等候/);
      await advance(1);await health(120);await aidLine(empty,/原地等候/);
      await hud({notice:/沈岚已为你处理伤情\+16.*剩0包/,time:/^06:21$/});await shot('aid-second');
      await pause(log,'aid-history');
      if(stress){
        await aidStress(width,height,hud,shot,{empty,hit,log,health,pause});
        await reset();break;
      }
    }
    await key('KeyD',10);await key('KeyE',1);await health(hp,true);
    await aidLine(stay?empty:progress(2,2),/原地等候/); // Lifting is stationary too, not another completed treatment.
    await click('#c1-send-relay');assert.equal(await fieldText('preview'),'俞平、沈岚·前往河堤登机');
    await evaluate(point,'#c1-cancel',.5,.5);await click('#c1-execute');await advance(0);await advance(1);
    await aidLine(remaining,/前往指定点/);await advance(stay?90:180);await health(hp,true);
    await hud({time:/^06:24$/,gun:/手枪10\/20/,action:dropAction});await aidLine(remaining,/前往指定点/);
    if(!stay)await pause(log,'aid-sent-away');
    await key('KeyA',69);
    // Last step outside, then the actual boarding tick (834 or 924) must remove even the idle aid hint.
    if(stay){await key('KeyS',62);await key('KeyD',28);}
    await key('KeyS',18);await aidLine(remaining,/走向侧门/);await key('KeyS',1);await aidLine();
    await hud({notice:/沈岚已登机/});assert.match(await fieldText('member-shen'),/已登机/);await health(hp,true);
    if(!stay){await shot('aid-boarded');await key('KeyS',43);await key('KeyD',28);}
    await key('KeyS',stay?239:258);await key('KeyD',75);await hud({action:/交给机组/});await aidLine();
    await key('KeyE',1);await key('KeyE',1);await hud({result:/离场前核对/,time:/^06:41$/});
    await lampLog('review');await incidentLog();await careHistory();await health(hp);
    assert.equal((await fieldText('details')).match(/已登机，待确认/g)?.length,3);
    await click('#c1-depart');await advance(0);await advance(88);await hud({mission:/离场.*98%/});await aidLine();
    await advance(1);await hud({result:/已飞离.*诊所撤离记录/,time:/^06:44$/});await health(hp);
    await lampLog('result','receipt');await incidentLog(hit);await careHistory(log);
    const result=await fieldText('details');
    assert.match(result,/已登机3人已撤离3人.*俞平·已撤离.*沈岚·已撤离.*张伯·已撤离/);
    assert.match(result,/用弹.*6发.*0次.*生命损失40/);
    assert.match(await fieldText('crossing'),/俞平出门.*受伤0.*沈岚出门.*受伤0.*张伯背负登机41\.3秒/);
    await shot(stay?'aid-treated-result':'aid-untreated-result');
    await reset();
    if(!stay){await click('#c1-resume');await advance(0);}
  }
  await shot('aid-reset');await click('#c1-leave');
}

// In tactical pause the field actions disappear and the roster grows a command panel.
async function checkAidPlan(){
  assert.equal(await fieldText('preview'),'俞平、沈岚·前往河堤登机');
  assert.equal(await fieldText('validation'),'可执行·Enter确认');
  assert.equal(await fieldText('member-yu'),'1俞平居民8/80危急·退路受阻');
  assert.equal(await fieldText('member-shen'),'2沈岚医护80/80内间·原地等候药包用尽·余0包');
  await aidLine('药包用尽·余0包',/^内间·原地等候$/,true);
  for(const id of ['member-yu','cancel','execute'])await evaluate(point,'#c1-'+id,.5,.5);
  for(const kind of ['follow','hold','rally','move'])await evaluate(point,`#c1-orders [data-command=${kind}]`,.5,.5);
  await evaluate(()=>{
    const get=s=>document.querySelector(s),rect=s=>get(s).getBoundingClientRect();
    if(!get('#c1-orders.planning')||!get('#c1-tactics').hidden||get('#c1-all').getAttribute('aria-pressed')!=='true')
      throw Error('Expected both walkers selected in tactical pause');
    const panel=rect('.order-roster');
    for(const selector of ['.field-job','#c1-health','.order-bar']){
      const b=rect(selector);
      if(panel.bottom>b.top&&panel.top<b.bottom&&panel.right>b.left&&panel.left<b.right)
        throw Error(`Roster overlaps ${selector}: ${JSON.stringify([panel,b])}`);
    }
    for(const el of document.querySelectorAll('.order-roster :is(.order-heading,.order-plan,.order-members button,.order-state,#c1-preview,#c1-validation)')){
      const b=el.getBoundingClientRect();
      if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||!b.width||!b.height||
        b.left<panel.left||b.right>panel.right||b.top<panel.top||b.bottom>panel.bottom||
        el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1||
        !el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))throw Error('Clipped order: '+el.innerText);
    }
  });
}

// FIELD_AID_STRESS=1: branch at 644 before lifting Zhang. Fill both histories and fly the actual two-ticket pair.
async function aidStress(width,height,hud,shot,{empty,hit,log,health,pause}){
  const history=[...hit,'30.9秒俞平暂避','32.3秒俞平受击−12','37.4秒沈岚暂避','38.9秒沈岚受击−20'];
  const yu=async(hp,state)=>assert.equal(await fieldText('member-yu'),`俞平居民${hp}/80${state}`);
  const shen=async hp=>assert.equal(await fieldText('member-shen span span'),`${hp}/80`);
  const fired=async(hit,ammo)=>{
    await hud({gun:new RegExp(`步枪${ammo}/48`)});
    assert.equal(await evaluate(()=>document.querySelector('#c1-aim:not([hidden])')?.classList.contains('hit')),hit);
  };
  const target=async()=>{
    const {enemies}=await evaluate(routeView);
    assert.deepEqual(enemies.map(e=>e.text),['狂躁·追击']);
    assert.ok(!enemies[0].clipped&&!enemies[0].overlaps.length,JSON.stringify(enemies));
  };
  await key('KeyA',30);await key('KeyW',26);await key('KeyD',44);await hud({action:/^E开后门$/});
  await key('KeyE',1);await hud({action:/^E关后门$/,notice:/后门已打开/});
  await key('Tab');await key('Digit1');await key('KeyC');assert.equal(await fieldText('preview'),'俞平·靠拢后停');
  await key('Enter');await advance(0);await advance(1);await hud({notice:/^俞平·靠拢后停$/});
  await advance(120);await key('KeyD',15);await aimedBurst(width,height,-3,0,1);await fired(false,17); // 882, west.
  await advance(45);await hud({mission:/俞平·需要掩护/});await yu(80,'内间·暂避');
  await advance(42);await hud({notice:/^俞平·遇袭−12$/});await yu(68,'内间·暂避');
  await advance(113);const critical=await hud({time:/^06:36$/,notice:/^俞平·遇袭−20$/}); // 1082
  await yu(8,'危急·退路受阻');await shen(80);await aidLine(empty,/^内间·原地等候$/);
  await key('KeyT');await checkAidPlan();await shot('aid-critical-plan');
  await advance(60);await checkAidPlan();await key('Escape');await advance(0);
  assert.deepEqual(await hud({}),critical,'cancel must not advance the attack or issue the order');
  await yu(8,'危急·退路受阻');await aidLine(empty,/原地等候/);
  await advance(7);await yu(0,'倒下');await hud({notice:/俞平·倒下，未能交接/});
  await advance(34);await hud({mission:/沈岚·需要掩护/});await aidLine('余0包',/^内间·暂避$/); // 1123
  await advance(4);await key('KeyA',39);await shen(60);await hud({notice:/^沈岚·遇袭−20$/});
  await key('KeyA',7);await key('KeyS',26);await health(120);await yu(0,'倒下');await shen(40);
  await hud({time:/^06:39$/,mission:/沈岚·需要掩护/});await aidLine('余0包',/^内间·退路受阻$/);
  await shot('aid-no-kits');await aidTags(width,height,1199,'before pause');
  await pause(log,'aid-five-pause',history); // 1199: first hit ≠ cumulative injury.
  await aidTags(width,height,1199,'after resume');
  // Both targets now approach the same stationary operator at (0,-1.3), but at different times.
  await target();await aimedBurst(width,height,2.6,-.06);await fired(true,14);
  await advance(120);await target();await aimedBurst(width,height,0,-1.5);await fired(true,11);
  await hud({notice:/遭到攻击·生命−20/});await health(100);await shen(40);await aidLine(empty,/原地等候/);
  await key('KeyD',27);await hud({action:/E背起张伯/});await key('KeyE',1);await health(100,true);
  await key('KeyT');assert.equal(await fieldText('preview'),'沈岚·前往河堤登机');
  assert.ok(await evaluate(()=>document.querySelector('#c1-member-yu').disabled));
  await key('Enter');await advance(0);await advance(1);await aidLine(empty,/前往指定点/);await advance(90);
  await key('KeyA',69);await key('KeyS',62);await key('KeyD',28);await key('KeyS',19);
  await aidLine(empty,/走向侧门/);await key('KeyS',1);await aidLine();await hud({notice:/沈岚已登机/}); // 1639
  await key('KeyS',238);await key('KeyD',75);await hud({action:/交给机组/});await key('KeyE',1);await key('KeyE',1);
  await hud({result:/离场前核对/,time:/^07:05$/});await lampLog('review');await incidentLog();await careHistory();
  assert.equal(await fieldText('details .roster'),'俞平·倒下/内间沈岚·已登机，待确认张伯·已登机，待确认');
  assert.match(await fieldText('depart'),/2人/);await shot('aid-two-review');
  await click('#c1-depart');await advance(0);await advance(88);await hud({mission:/离场.*98%/});await lampLog('field');
  await advance(1);await hud({result:/已飞离.*诊所撤离记录/,time:/^07:08$/});await health(100);
  await incidentLog(history);await careHistory(log);await lampLog('result','receipt');
  assert.equal(await fieldText('details .roster'),'俞平·倒下/内间沈岚·已撤离张伯·已撤离');
  assert.match(await fieldText('details'),/已登机2人已撤离2人.*用时.*68\.1\/19\.5秒.*13发\/0次生命损失60/);
  assert.deepEqual(await evaluate(()=>document.querySelector('#c1-crossing').innerText.split('\n').map(s=>s.replace(/\s/g,''))),
    ['俞平未出门·受伤80·倒下','沈岚出门48.6秒·受伤40·登机54.6秒','张伯背负登机65.1秒']);
  await shot('aid-five-result');
}

// FIELD_PORCH=1: the same street walk, changing only the tick that G interrupts the flight.
async function porchFlight(width,hud,shot){
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  const ready=n=>`蜂鸟待命·${n}架次G北窗/H门廊`,out='蜂鸟·飞往门廊G召回',back='蜂鸟·返航';
  const hover=seconds=>`蜂鸟·观察门廊${seconds}秒G召回悬停噪声可能惊动感染者`;
  const photo='06:03蜂鸟·门廊快照东侧街面曾见感染者，未见移动厢车后方、西侧及室内未核实';
  const clue='06:05蜂鸟·门廊侧窗有晃动的暗影，无法确认是否有人。';
  const readable=item=>!item.clipped&&!item.overlaps.length;
  const recallWalking=async()=>{
    await keyEvent('KeyW','rawKeyDown');await key('KeyG',1);await keyEvent('KeyW','keyUp');
  };
  const pause=async()=>{
    await click('#c1-pause');await hud({result:/行动暂停/});await lampLog('pause');
  };
  const freeze=async view=>{
    await pause();await advance(180);await hud({result:/行动暂停/});
    await click('#c1-resume');await advance(0);
    assert.deepEqual(await evaluate(routeView,true),view,'pause advanced the flight, dated reports or street');
  };
  let approach;
  for(const recall of [94,95,154,155]){
    async function look(tick,uav,{street,notice,frame}={}){
      const label=`${width} G${recall} tick ${tick}`;
      const status=await hud({gun:/步枪24\/48/,health:recall===155&&tick>=167?/108\/120单兵/:/120\/120单兵/});
      const view=await evaluate(routeView,true),{tools,enemies,prompts,body}=view;
      if(frame){
        console.log('porch',label,JSON.stringify({tools,enemies,prompts}));await shot('porch-'+frame);
      }
      assert.equal(status.time,`06:0${Math.floor(tick/30)}`,label);
      if(notice)assert.match(status.notice,notice,label);
      const dated=recall>94&&tick>=94&&tick<274,windowClue=recall>154&&tick>=154;
      assert.deepEqual(tools.slice(1).map(el=>el?el.text:null),[uav,dated?photo:null,windowClue?clue:null],label);
      if(!dated)assert.doesNotMatch(body,/门廊快照|东侧街面|厢车后方/,label);
      if(!windowClue)assert.doesNotMatch(body,/门廊侧窗|晃动的暗影/,label);
      if(!uav.includes('观察'))assert.doesNotMatch(body,/悬停噪声/,label);
      assert.doesNotMatch(body,/俞平|沈岚|张伯/,label);
      await evaluate(point,'#c1-pause',.5,.5);
      for(const item of [...tools.filter(Boolean),...prompts])assert.ok(readable(item),`${label}: ${JSON.stringify(item)}`);
      if(street){
        assert.deepEqual(enemies.map(e=>e.text),street,label);
        for(const [i,item] of enemies.entries()){
          assert.ok(readable(item),`${label}: ${JSON.stringify(item)}`);
          assert.ok(i===0?item.x<width/2:item.x>width/2,`${label}: expected ${i===0?'west':'east'} label`);
        }
      }
      return view;
    }
    await look(0,ready(2),{street:[]});await key('Space',1);
    // Do not spend the launch tick standing still: that moves arrival from 94 to 95.
    await keyEvent('KeyD','rawKeyDown');await key('KeyH',1);await advance(79);await keyEvent('KeyD','keyUp');
    await key('KeyW',13);
    const before=await look(93,out,{street:[],frame:recall===94?'approach':null});
    if(!approach)approach=before;else assert.deepEqual(before,approach,'different approach before recall');
    if(recall===94){
      await recallWalking();await look(94,back,{street:[],notice:/已收到召回指令/,frame:'interrupted'});
      await key('KeyW',88);await look(182,ready(1),{notice:/已回收/,street:['睡眠']});
    }else{
      await key('KeyW',1);await look(94,hover('0.0'),{street:[],notice:/抵近门廊/,frame:recall===95?'arrival':null});
      if(recall===95){
        await recallWalking();await look(95,back,{street:[],notice:/已收到召回指令/});
        await key('KeyW',70);await look(165,back,{street:['睡眠'],frame:'early-west'});
        // Check every frame up to the first east label, including recovery and its notice.
        for(let tick=166;tick<=197;tick++){
          await key('KeyW',1);await look(tick,tick<183?back:ready(1),{street:['睡眠']});
        }
        await key('KeyW',1);await look(198,ready(1),{street:['睡眠','睡眠'],notice:/已回收/,frame:'early-east'});
        await key('KeyW',12);await advance(63);
        await freeze(await look(273,ready(1),{street:['睡眠','睡眠'],frame:'age179'}));
        await advance(1);await look(274,ready(1),{street:['睡眠','睡眠'],frame:'age180'});
      }else if(recall===154){
        await key('KeyW',59);await look(153,hover('1.9'),{street:['活动·追击']});
        await recallWalking();await look(154,back,{street:['活动·追击'],notice:/已收到召回指令/,frame:'no-clue'});
        await key('KeyW',11);await look(165,back,{street:['活动·追击']});
      }else{
        await key('KeyW',39);
        // A pursuit at tick 133 in the rules is not evidence of a readable label on screen.
        const sample=await look(133,hover('1.3'),{frame:'tick133'});
        let first;
        for(let tick=133;tick<=153;tick++){
          if(tick>133)await key('KeyW',1);
          const {enemies}=tick===133?sample:await evaluate(routeView,true);
          if(!first&&enemies.some(e=>e.text==='活动·追击'&&readable(e))){
            first=tick;console.log(width,'first readable pursuit',first,JSON.stringify(enemies));await shot('porch-first-chase');
          }
        }
        assert.ok(first,'no readable pursuit by the last frame before the window clue');
        await freeze(await look(153,hover('1.9'),{street:['活动·追击'],frame:'scan59'}));
        await key('KeyW',1);await look(154,hover('2.0'),{street:['活动·追击'],frame:'scan60'});
        // The central clue can outlast recall. Verify the phase and vanished noise warning on the UAV itself.
        await recallWalking();await look(155,back,{street:['活动·追击']});
        await key('KeyW',10);await look(165,back,{street:['活动·追击'],frame:'late-west'});
        await key('KeyW',2);await look(167,back,{notice:/遭到攻击.*−12/});
        await key('KeyW',30);await look(197,back,{street:['活动·追击']});
        await key('KeyW',1);await look(198,back,{street:['活动·追击','睡眠'],frame:'late-east'});
      }
    }
    await pause();await click('#c1-restart');await advance(0);await incidentLog();
    await hud({mission:/空投中/});await look(0,ready(2),{street:[]});
  }
  await pause();await click('#c1-leave');
}

// FIELD_RECOVERY=1: only tick 229 differs; time the return on the UAV, not its lower-priority notice.
async function recoveryFlight(width,hud,shot){
  await click('#c1-air');await evaluate(waitForScene);await advance(0);
  const ready=n=>`蜂鸟待命·${n}架次G北窗/H门廊`,out='蜂鸟·飞往北窗G召回',back='蜂鸟·返航';
  const sighting=/^俞平·前厅发现一名居民，靠近按E接应$/,indoor=/^室内\//;
  const pause=async()=>{await click('#c1-pause');await hud({result:/行动暂停/});};
  for(const closed of [true,false]){
    const branch=closed?'closed':'open',returned=closed?283:285;
    async function look(tick,uav,expected={}){
      const label=`${width} recovery ${branch} tick ${tick}`,status=await hud(expected);
      const {tools,body}=await evaluate(routeView,true);
      assert.equal(status.time,`06:${String(Math.floor(tick/30)).padStart(2,'0')}`,label);
      assert.equal(status.uav,uav,`${label}: expected ${uav}, saw ${status.uav}`);
      assert.deepEqual(tools.slice(1).map(el=>el?el.text:null),[uav,null,null],label);
      assert.ok(!tools[1].clipped&&!tools[1].overlaps.length,`${label}: ${JSON.stringify(tools[1])}`);
      assert.doesNotMatch(body,/北窗有灯光晃动|门廊侧窗|晃动的暗影|门廊快照/,label);
      if(!tick)assert.doesNotMatch(body,/俞平|室内无法放飞/,label);
    }
    const drop=()=>look(0,ready(2),{mission:/空投中/,action:/跳过空投/});
    await drop();await key('Space',1);await key('KeyD',80);await key('KeyW',130);
    await look(210,ready(2),{action:/^E开正门$/});
    await key('KeyE',1);await look(211,ready(2),{action:/^E关正门$/});
    await key('KeyG',1);await look(212,out);
    await key('KeyW',16);await look(228,out,{action:/^E关正门$/,notice:sighting});
    if(closed)await key('KeyE',1);else await advance(1);
    await look(229,out,{action:closed?/^E开正门$/:/^E关正门$/,notice:sighting});
    await key('KeyW',16);await look(245,out,{light:indoor});
    await key('KeyG',1);await look(246,back,{light:indoor,notice:sighting});
    await advance(36);
    for(let tick=282;tick<=285;tick++){
      if(tick>282)await advance(1);
      await look(tick,tick<returned?back:ready(1),{light:indoor,notice:sighting});
      if(tick===returned-1||tick===returned)await shot(`recovery-${branch}-${tick}`);
    }
    const rejected={light:indoor,notice:/^室内无法放飞·移至屋外$/};
    await key('KeyG',1);await look(286,ready(1),rejected);
    await key('KeyH',1);await look(287,ready(1),rejected);
    // Wait beyond a normal flight to the north window plus the two-second scan.
    await advance(180);await look(467,ready(1),{light:indoor});
    await pause();await click('#c1-restart');await advance(0);await drop();
  }
  await pause();await click('#c1-leave');
}

const yuLine='俞平：“我在门边等你。里面还有人。”',yuSource='06:08·前厅';
const pendingYu='内间待查',seenYu='已有目击',unknown='其余线索未核实';
const waitingYu='俞平·未登机/前厅'+unknown,aboardYu='俞平·已登机，待确认';
const hatchAction=/^E核对登机名单·决定是否离场$/,insideAction=/^前厅·从左侧缺口深入$/;
const heliMission=/^先去河堤·西侧舱门$/,clinicMission=/^返回诊所·追查内间$/,insideMission=/^追查内间·俞平口述$/;
const witnessBody=()=>evaluate(()=>document.body.innerText.replace(/\s/g,''));
const unseen=/沈岚|张伯|医护|药包|余\d包|两盏灯|搜清|诊所(?:共|还有|剩余)\d人|(?:登机|撤离)\d(?:人)?\/[36]/;
const noStatement=/俞平|沈岚|张伯|我在门边|里面还有人|内间待查|已有目击|追查内间|先去河堤|此前演练留报/;

// Check the actual scroll box and hit testing. The signed order and its optional note are separate nodes.
function witnessSurface(stage){
  const get=q=>document.querySelector(q),shown=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const read=el=>{
    const r=el.getBoundingClientRect();
    if(!shown(el)||!r.width||!r.height||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||
      el.scrollTop||el.scrollLeft||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1||
      !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
      throw Error(`${stage}: obscured or scrolling ${el.id||el.className} ${JSON.stringify(r)} ${el.innerText}`);
    return el.innerText.replace(/\s/g,'');
  };
  const one=q=>{
    const nodes=document.querySelectorAll(q);
    if(nodes.length>1)throw Error(`Duplicate ${q}`);
    return nodes.length?read(nodes[0]):'';
  };
  const report=one('#c1-yu-report'),scope=one('#c1-scope'),filed=one('#c1-filed-report');
  if(report&&(!get('#c1-details #c1-yu-report')||get('.flight-log #c1-yu-report,#c1-yu-report .flight-log')))
    throw Error('Yu statement must be separate from the lamp log');
  if(scope&&!get('#c1-details #c1-scope + .flight-summary'))throw Error('Town registration must precede the local count');
  if(filed&&!get('#c1-desk #c1-order + #c1-filed-report'))throw Error('Filed report changed the order structure');
  if(stage==='order')read(get('#c1-order'));
  const dialog=get('#c1-overlay [role=dialog]');
  if(dialog&&shown(dialog)){
    read(dialog);
    dialog.querySelectorAll('.roster,.flight-summary,#c1-deadline,#c1-crossing').forEach(read);
  }
  const buttons=[...document.querySelectorAll('.field-choices button')].filter(shown).map(el=>el.id.slice(3));
  const actions={};
  for(const id of ['track-clinic','track-heli','backtrack','file-report']){
    const el=get('#c1-'+id);
    if(el)actions[id]=[one('#c1-'+id),el.getAttribute('aria-pressed')];
  }
  return {report,scope,filed,buttons,actions,intel:one('#c1-desk .c1-info .c1-scope')};
}
async function witnessDesk(stage,filed=false){
  const body=await witnessBody();
  assert.deepEqual(await evaluate(witnessSurface,stage),{report:'',scope:'',buttons:[],actions:{},
    filed:filed?'此前演练留报·内间待查'+yuSource+yuLine:'',
    intel:stage==='intel'?'仅北街诊所可演练，西侧民居、东侧汽修店仅供筹划。':''});
  if(filed){
    assert.doesNotMatch(body,/沈岚|张伯|搜清|已接单|已获救|已撤离|军功\+|邻组已/);
    assert.equal(body.split(yuLine).length,2,'one copy of the filed statement');
  }else assert.doesNotMatch(body,noStatement);
  if(stage==='order')for(const id of ['edit','field','convoy','air'])await evaluate(point,'#c1-'+id,.5,.5);
}
async function witnessFocus(id){
  const selector=id==='canvas'?'#c1-scene canvas':'#c1-'+id;
  assert.ok(await evaluate(q=>document.hasFocus()&&document.activeElement.matches(q),selector),'expected focus: '+selector);
}
async function witnessTabCycle(ids){
  await witnessFocus(ids[0]);
  for(const shift of [false,true])for(let i=1;i<=ids.length;i++){
    const id=ids[(shift?ids.length-i:i)%ids.length];
    await keyEvent('Tab','rawKeyDown',false,shift?8:0);await witnessFocus(id);
    await keyEvent('Tab','rawKeyDown',true,shift?8:0);await keyEvent('Tab','keyUp',false,shift?8:0);
    await witnessFocus(id);
    if(!shift){await keyEvent('Enter','keyDown',true);await keyEvent('Enter','keyUp');await witnessFocus(id);}
  }
}
// Interrupt a physical click, not just a DOM focus() call. Release over the replacement button.
async function witnessBlur(id,first){
  const at=await evaluate(point,'#c1-'+id,.5,.5);
  await mouse('mousePressed',at);await witnessFocus(id);await switchTabs();await mouse('mouseReleased',at);
  await witnessFocus(first);
}
async function witnessPanel(stage,status='',selected=''){
  const waiting=status===pendingYu,review=stage==='review',result=stage==='result';
  const actions={},buttons=stage==='field'?[]:result?['restart','leave']:review?['resume','depart']:['resume','restart','leave'];
  if(waiting&&stage==='pause'){
    actions['track-clinic']=['追查内间',String(selected==='clinic')];
    actions['track-heli']=['先去河堤',String(selected==='heli')];
    buttons.splice(1,0,'track-clinic','track-heli');
  }else if(waiting&&review){
    actions.backtrack=['返回诊所追查',null];buttons.splice(1,0,'backtrack');
  }else if(waiting&&result){
    actions['file-report']=['留报并返回行动单',null];buttons.push('file-report');
  }
  assert.deepEqual(await evaluate(witnessSurface,stage),{actions,buttons,filed:'',intel:'',
    report:status?yuSource+yuLine+status:'',scope:review?'全镇登记失联6人（非存活数）·本次仅核对北街诊所':''},stage);
  for(const id of buttons)await evaluate(point,'#c1-'+id,.5,.5);
  if(buttons.length)await witnessFocus(buttons[0]);
  const body=await witnessBody();
  if(status){
    assert.equal(body.split(yuLine).length,2,stage+' one visible quote');
    assert.doesNotMatch(body,waiting?unseen:/搜清|内间待查|留报并返回|追查内间|先去河堤/);
  }else if(stage!=='field')assert.doesNotMatch(body,/我在门边|里面还有人|内间待查|已有目击|留报|追查内间|先去河堤/);
  return buttons;
}

async function witnessGuide(expected='',stationary=false){
  const tags=await evaluate(routeView,false,true);
  const waypoints=await evaluate(()=>[...document.querySelectorAll('#c1-tags .waypoint')]
    .filter(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(el=>el.innerText.replace(/\s/g,'')));
  assert.deepEqual(waypoints.map(s=>s.replace(/^[←→↑↓]/,'')),expected?[expected]:[],'guide must target only the public entrance or ramp');
  for(const tag of tags.filter(t=>waypoints.includes(t.text)||t.text==='俞平·居民'))
    assert.ok(!tag.clipped&&!tag.overlaps.length,'obstructed guide or resident: '+JSON.stringify(tag));
  assert.doesNotMatch(await witnessBody(),unseen);
  if(stationary){
    assert.equal(await fieldText('member-yu .order-state'),'前厅·原地等候');
    const resident=tags.filter(t=>t.text==='俞平·居民');
    assert.equal(resident.length,1,'stationary Yu beside the player');
    return resident[0].bounds;
  }
}
async function witnessDispatch(id,name){
  await key('KeyT');
  assert.equal(await fieldText('preview'),name+'·前往河堤登机');
  assert.equal(await fieldText('validation'),'可执行·Enter确认');
  await evaluate(point,'#c1-execute',.5,.5);await advance(60);
  assert.equal(await fieldText('preview'),name+'·前往河堤登机');
  await key('Enter');await advance(0);await witnessFocus('canvas');
  assert.match(await fieldText('member-'+id+' .order-state'),/原地等候$/,'Enter queues but does not advance the clock');
  await advance(1);assert.equal(await fieldText('notice'),name+'·前往指定点');
  assert.match(await fieldText('member-'+id+' .order-state'),/前往指定点$/);
}
async function witnessManifest(hud,count){
  const three=count===3;
  await hud({result:/^离场前核对·河堤待命机$/,time:three?/^06:45$/:/^06:17$/});
  const buttons=await witnessPanel('review',three?seenYu:pendingYu);
  await lampLog('review');await incidentLog();
  assert.equal(await fieldText('details .flight-summary'),`已登机${count}人已接应未登机${count?0:1}人·其中排队0人`);
  assert.equal(await fieldText('details .roster'),three?aboardYu+'沈岚·已登机，待确认张伯·已登机，待确认':count?aboardYu+unknown:waitingYu);
  assert.equal(await fieldText('advice'),three?'':(count?'':'俞平可用T指挥登机。')+'可返回诊所核实其余线索。');
  assert.equal(await fieldText('depart'),count?`确认起飞·${count}人`:'确认空载离场');
  // Minutes alone cannot detect a stray tick. These two countdowns uniquely identify 536 and 1361.
  assert.equal(await fieldText('deadline b'),`距日落${three?'674.63':'702.13'}实秒/飞离需3实秒`);
  return buttons;
}
async function witnessStart(hud,restart=false){
  if(restart)await click('#c1-restart');
  else {await click('#c1-air');await evaluate(waitForScene);}
  await advance(0);await witnessFocus('canvas');await witnessPanel('field');await lampLog('field');
  await hud({mission:/空投中/,time:/^06:00$/,gun:/步枪24\/48/});assert.doesNotMatch(await witnessBody(),noStatement);
  await key('Escape');await hud({result:/行动暂停/});await witnessPanel('pause');await lampLog('pause');
  assert.equal(await fieldText('details .roster'),unknown);assert.doesNotMatch(await witnessBody(),noStatement);
}
async function witnessResume(selector='#c1-resume'){
  if(selector==='Escape')await key('Escape');else await click(selector);
  await advance(0);await witnessFocus('canvas');await witnessPanel('field');await lampLog('field');
}
// In the control, let both choices run for a live tick without T. In the dispatched runs, both
// the helicopter selection and Enter precede tick 264. All routes reach the same ramp on tick 535.
async function witnessApproach(hud,shot,control=false){
  await witnessResume();await key('Space',1);await hud({time:/^06:00$/,mission:/^核实诊所求救信号$/});
  await key('KeyD',80);await key('KeyW',130);await hud({action:/^E开正门$/});await key('KeyE',1);
  await key('KeyW',15);await hud({time:/^06:07$/,action:/^E关正门$/});assert.doesNotMatch(await witnessBody(),noStatement);
  await key('KeyW',1);await hud({notice:/^俞平·前厅发现一名居民，靠近按E接应$/});
  await key('KeyT');assert.ok(await evaluate(()=>document.querySelector('#c1-orders').hidden),'a sighting cannot be dispatched');
  await key('Escape');await hud({result:/行动暂停/});await witnessPanel('pause');await lampLog('pause');
  assert.equal(await fieldText('details .roster'),'俞平·目击，未接应/前厅'+unknown);
  assert.doesNotMatch(await witnessBody(),unseen);if(control)await shot('sighting');
  await witnessResume();await key('KeyW',16);await key('KeyA',19);
  await hud({time:/^06:08$/,action:/^E接应俞平·先原地等候$/});await witnessPanel('field');
  assert.doesNotMatch(await witnessBody(),/我在门边|里面还有人|内间待查|已有目击/);
  await key('KeyE',1);await hud({time:/^06:08$/,action:insideAction});assert.equal(await fieldText('notice'),yuLine);
  const atContact=await witnessGuide('',true);
  const choose=async(target,previous='')=>{
    await click('#c1-pause');const paused=await hud({result:/行动暂停/});
    const ids=await witnessPanel('pause',pendingYu,previous);await lampLog('pause');
    assert.equal(await fieldText('details .roster'),waitingYu);
    if(!previous&&control){
      await shot('contact');await witnessTabCycle(ids);await witnessBlur('track-heli','resume');
      await advance(90);assert.deepEqual(await hud({result:/行动暂停/}),paused);await witnessPanel('pause',pendingYu);
    }
    await witnessResume('#c1-track-'+target);
    const heli=target==='heli';
    const verify=async()=>{
      await hud({time:/^06:08$/,mission:heli?heliMission:insideMission,action:heli?/^前往河堤·西侧踏板$/:insideAction});
      assert.equal(await fieldText('notice'),yuLine);
      assert.deepEqual(await witnessGuide(heli?'西侧舱门19m':'',true),atContact,'choosing a guide moved the player or Yu');
    };
    await verify();
    if(control){await advance(1);await verify();await shot(target);}
  };
  await choose('heli');
  if(control){
    await choose('clinic','heli');await advance(29);
    assert.deepEqual(await witnessGuide('',true),atContact,'no auto-walk or implicit T through tick 294');
  }else {await witnessDispatch('yu','俞平');await advance(30);}
  await key('KeyD',19);await key('KeyS',32);await hud({mission:control?clinicMission:heliMission,action:/^E关正门$/});
  await key('KeyS',139);await hud({time:/^06:16$/});assert.match(await fieldText('next'),/^已登机0人/);
  assert.equal(await fieldText('member-yu .order-state'),control?'前厅·原地等候':'河堤·走向侧门');
  await key('KeyS',1);
  if(!control)await hud({notice:/^俞平已登机·直升机仍在待命$/});
  assert.equal(await fieldText('member-yu .order-state'),control?'前厅·原地等候':'已登机');
  assert.match(await fieldText('next'),control?/^已登机0人/:/^已登机1人/);
  await key('KeyD',40);await hud({action:control?/^返回诊所·靠近入口$/:/^靠近西侧踏板$/});
  await key('KeyD',10);await hud({mission:control?clinicMission:heliMission,action:hatchAction});
  await witnessGuide(control?'正门16m':'');assert.equal(await fieldText('window'),'距日落702.16实秒');
  await key('KeyE',1);const count=control?0:1,buttons=await witnessManifest(hud,count);
  await shot(control?'no-order':'review');
  const before=await fieldText('details');await witnessTabCycle(buttons);
  await witnessBlur('backtrack','resume');await advance(90);await witnessManifest(hud,count);
  assert.equal(await fieldText('details'),before,'blur, repeat or elapsed wall time changed the manifest');
}

async function witnessBacktrack(hud,shot,control=false){
  await witnessResume(control?'Escape':'#c1-backtrack');
  await hud({action:hatchAction,mission:clinicMission});assert.equal(await fieldText('window'),'距日落702.13实秒');
  await witnessGuide('正门16m');await shot(control?'cancel':'gate');
  await key('KeyA',10);await hud({mission:clinicMission,action:/^返回诊所·靠近入口$/});await witnessGuide('正门16m');
  if(!control)await shot('one-metre');
  await key('KeyA',40);await key('KeyW',140);await hud({mission:clinicMission,action:/^E关正门$/});
  if(control){
    // Use this disposable route to exercise both real door operations without shifting any flight clock.
    await key('KeyE',1);await hud({mission:clinicMission,notice:/^正门已关闭$/,action:/^E开正门$/});
    await key('KeyE',1);await hud({mission:clinicMission,notice:/^正门已打开$/,action:/^E关正门$/});
    await key('Escape');await hud({result:/行动暂停/});await witnessPanel('pause',pendingYu,'clinic');
    assert.equal(await fieldText('details .roster'),waitingYu);return;
  }
  await key('KeyW',32);await key('KeyA',19);await key('KeyW',14);
  await hud({time:/^06:26$/,mission:insideMission,action:insideAction});await witnessGuide();
  await key('Escape');await hud({result:/行动暂停/});await witnessPanel('pause',pendingYu,'clinic');
  assert.equal(await fieldText('details .roster'),aboardYu+unknown);await shot('pending-791');await witnessResume();
  // Only Zhang is visible on 792. Corroboration must already change while other leads remain unverified.
  const zhang='张伯·目击，未接应/诊所';
  for(const shen of [false,true]){
    await key('KeyW',1);await hud({time:/^06:26$/,mission:shen?/^接应沈岚$/:/^安排过街，再转移张伯$/,
      action:shen?/^靠近沈岚·E接应$/:/^靠近伤员·E背起$/,notice:shen?/沈岚·灯旁/:/张伯：“我走不了/});
    if(!shen)assert.doesNotMatch(await witnessBody(),/沈岚|医护/);
    await aidLine();await lampLog('field');await key('Escape');await hud({result:/行动暂停/});
    await witnessPanel('pause',seenYu);await lampLog('pause');
    assert.equal(await fieldText('details .roster'),aboardYu+(shen?'沈岚·目击，未接应/内间'+zhang:zhang+unknown));
    if(!shen)assert.doesNotMatch(await witnessBody(),/沈岚|医护/);
    await shot(shen?'both-793':'zhang-792');await witnessResume();
  }
  await key('KeyW',25);await key('KeyD',35);await hud({action:/^E接应沈岚·先原地等候$/});
  await key('KeyE',1);assert.equal(await fieldText('notice'),testimony);await lampLog('field','none',testimony);
  await key('KeyD',11);await hud({action:/^E背起张伯·切换手枪$/});await key('KeyE',1);
  await hud({health:/120\/120背负/,action:dropAction});await witnessDispatch('shen','沈岚');
  await key('KeyA',69);await key('KeyS',62);await key('KeyD',28);await key('KeyS',40);await hud({action:doorAction});
  await key('KeyD',15);await key('KeyS',54);assert.equal(await fieldText('member-shen .order-state'),'河堤·走向侧门');
  await key('KeyS',1);await hud({notice:/^沈岚已登机·直升机仍在待命$/});assert.match(await fieldText('next'),/^已登机2人/);
  await key('KeyS',163);await key('KeyD',60);await hud({action:/^E将张伯交给机组$/});
  await key('KeyE',1);await hud({action:hatchAction,notice:/张伯已登机/});assert.match(await fieldText('next'),/^已登机3人/);
  await key('KeyE',1);await witnessTabCycle(await witnessManifest(hud,3));await shot('three-review');
}
async function witnessDepart(hud,shot,three=false){
  const status=three?seenYu:pendingYu,count=three?3:1;
  await click('#c1-depart');await advance(0);await advance(88);await hud({mission:/离场.*98%/});
  await witnessPanel('field');await lampLog('field');await key('Escape');await hud({result:/行动暂停/});
  await witnessPanel('sealed',status);await lampLog('pause',three?'witness':'none');
  assert.equal(await fieldText('details .flight-summary'),`已登机${count}人已撤离0人`);
  assert.equal((await fieldText('details .roster')).match(/已登机，待确认/g)?.length,count);
  await witnessResume();await advance(1);await hud({result:/已飞离.*诊所撤离记录/,time:three?/^06:48$/:/^06:20$/});
  const buttons=await witnessPanel('result',status);await lampLog('result',three?'receipt':'none');await incidentLog();await careHistory();
  assert.equal(await fieldText('details .flight-summary'),`已登机${count}人已撤离${count}人`);
  assert.equal(await fieldText('details .roster'),'俞平·已撤离'+(three?'沈岚·已撤离张伯·已撤离':unknown));
  assert.equal(await fieldText('crossing'),'俞平出门10.1秒·受伤0·登机16.2秒'+(three?'沈岚出门31.9秒·受伤0·登机37.9秒张伯背负登机45.3秒':''));
  const details=await fieldText('details');assert.match(details,/用弹\/近战0发\/0次生命损失0/);
  assert.match(details,three?/用时\/背负48\.4\/16\.5秒/:/用时\/背负20\.9\/0\.0秒/);
  await shot(three?'three-result':'solo-result');await witnessTabCycle(buttons);
  if(!three){
    await witnessBlur('file-report','restart');await witnessPanel('result',pendingYu);
    assert.equal(await fieldText('details'),details,'focus loss must not file or alter the report');
  }
  return details;
}
async function witnessFlight(hud,shot,read,order,back){
  const signed=async(filed=false)=>{
    assert.equal(await read('order'),order,'unchanged original clinic order');await witnessDesk('order',filed);
  };
  await witnessStart(hud);
  if(back){
    await witnessApproach(hud,shot);await witnessBacktrack(hud,shot);await witnessDepart(hud,shot,true);
    await witnessStart(hud,true);await shot('restart');await click('#c1-leave');await signed();return;
  }
  await witnessApproach(hud,shot,true);await witnessBacktrack(hud,shot,true);
  await witnessStart(hud,true);await shot('restart');
  await witnessApproach(hud,shot);const ordinary=await witnessDepart(hud,shot);
  await click('#c1-leave');await witnessFocus('air');await signed();await shot('ordinary');
  await witnessStart(hud);const replay=name=>shot('file-'+name);
  await witnessApproach(hud,replay);assert.equal(await witnessDepart(hud,replay),ordinary,'identical flight before filing');
  await key('Tab');await witnessFocus('leave');await key('Tab');await witnessFocus('file-report');
  await keyEvent('Enter','keyDown');await witnessFocus('air');
  await keyEvent('Enter','keyDown',true);await keyEvent('Enter','keyUp');await witnessFocus('air');
  await signed(true);await shot('filed');
  // A note survives replaying the same order, but cannot become a fresh contact or report in that run.
  await witnessStart(hud);await shot('fresh');await click('#c1-leave');await signed(true);
  await click('#c1-edit');await click('[data-mode="drone"]');await click('#c1-back');await witnessDesk('intel');
  await click('#c1-revert');await signed(true);await shot('revert');
  await click('#c1-edit');await click('[data-mode="drone"]');await click('#c1-confirm');
  const replaced=await read('order');assert.notEqual(replaced,order);assert.match(replaced,/北街诊所.*无人机抵近/);
  await witnessDesk('order');await shot('replaced');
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
  const back=process.env.FIELD_WITNESS_RETURN==='1',witness=back||process.env.FIELD_WITNESS==='1';
  const capture=name=>shot((back?'witness-return-':'witness-')+name);
  if(witness){await witnessDesk('intel');await capture('scope');}
  await click('#c1-accept');await click('#c1-confirm');
  const order=await read('order');assert.match(order,/北街诊所.*地面接近/);
  if(witness){
    await witnessDesk('order');await witnessFlight(hud,capture,read,order,back);
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,back?'witness: backtrack 536, Zhang 792, Shen 793, three evacuated 1451, no filing':
      'witness: contact 263, ordered vs idle 536, solo 626, ordinary return vs filing, signed order isolation',shots.length);
    return;
  }
  const stress=process.env.FIELD_AID_STRESS==='1';
  if(stress||process.env.FIELD_AID==='1') {
    await aidFlight(width,height,hud,stress?name=>shot(name.replace(/^aid-/,'aid-stress-')):shot,stress);
    assert.equal(await read('order'),order,'same signed order after care replay');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,stress?'aid stress: two kits, critical plan, five incidents, two tickets, receipt, restart, isolation':
      'aid: two hits, interruption, dispatch vs two treatments, equal-time flights, restart, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_RECOVERY==='1') {
    await recoveryFlight(width,hud,shot);
    assert.equal(await read('order'),order,'same signed order after recovery sorties');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'recovery: closed 282/283, open 284/285, one sortie left, no indoor launch or clue, restart, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_PORCH==='1') {
    await porchFlight(width,hud,shot);
    assert.equal(await read('order'),order,'same signed order after porch sorties');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'porch: interrupted arrival, dated snapshot, first visible chase, window clue, recall, restart, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_ROUTE==='1') {
    await routeFlight(hud,shot);
    assert.equal(await read('order'),order,'same signed order after straight and side routes');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'route: shared fork, straight recall, immediate and delayed side flights, quick unload, no fire or drone, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_WARNING==='1') {
    await warningFlight(hud,shot);
    assert.equal(await read('order'),order,'same signed order after recall and restart');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'warning: hit, seven evasion ticks, frozen incident history, recall, restart, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_LIGHTS==='1') {
    await lightsFlight(width,height,hud,shot);
    assert.equal(await read('order'),order,'same signed order after both mismatched pairs');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'lights: same two tickets counted, different names, witness only on contact, no reply, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_RETURN==='1') {
    await returnFlight(width,height,hud,shot);
    assert.equal(await read('order'),order,'same signed order after both departure choices');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'return: sighting only, 2 evacuated, no remote dispatch, lobby contact, 3 evacuated, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_AIR==='1') {
    await airlift(width,height,hud,shot);
    assert.equal(await read('order'),order,'same signed order after flight');
    assert.deepEqual(errors,[]);await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'airlift: drop, skip, repeat, blur, empty flight, 6 rounds, 3 aboard, cancel, seal, flight, isolation',shots.length);
    return;
  }
  if(process.env.FIELD_CONVOY==='1') {
    await convoy(width,height,hud,shot);
    assert.equal(await read('order'),order,'same signed order after convoy');
    assert.deepEqual(errors,[]);
    await send('Target.disposeBrowserContext',{browserContextId});
    console.log(size,'convoy: keyboard, selection, boundaries, crossing, roster, exit, isolation',shots.length);
    return;
  }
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
try{
  for(const [width,height] of [[1280,720],[960,650]]){
    const timeout=setTimeout(()=>{
      fail(Error(`Chromium timeout (${width}x${height}, 240s): ${stderr}`));browser.kill();
    },240000);
    try{await review(width,height);}finally{clearTimeout(timeout);}
  }
}finally{
  if(browser.exitCode===null&&!browser.killed)await send('Browser.close').catch(()=>browser.kill());
}
