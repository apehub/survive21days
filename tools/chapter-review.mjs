// npm run build && node tools/chapter-review.mjs [absolute path to local Chromium]
// Use Chromium's private debugging pipe: real keyboard/mouse input and viewport PNGs,
// no server, third-party driver, copied bundle, or connection to a user's browser.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const bin=process.argv[2]||['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
assert.ok(bin,'Specify a local Chromium executable');
const file=resolve('dist/index.html'),url=pathToFileURL(file).href+'?chapter=1';
assert.doesNotMatch(readFileSync(file,'utf8'),/<script[^>]+src=|<link[^>]+stylesheet/i,'Expected an offline bundle');
const out=resolve('art/source/checks/chapter');mkdirSync(out,{recursive:true});
const browser=spawn(bin,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--remote-debugging-pipe',`--user-data-dir=${resolve(out,'profile')}`,'about:blank'],
  {stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:true});

// DevTools messages are NUL-delimited UTF-8, and can span many reads for a screenshot.
const input=browser.stdio[3],output=browser.stdio[4],pending=new Map(),errors=[];
let sequence=0,buffer='',stderr='',session,loaded;
browser.stderr?.on('data',chunk=>{stderr=(stderr+chunk).slice(-1000);});
function fail(error){
  for(const {reject} of pending.values())reject(error);
  pending.clear();loaded?.reject(error);
}
browser.on('error',fail);input?.on('error',fail);output?.on('error',fail);
browser.on('exit',code=>fail(Error(`Chromium exited (${code}) ${stderr}`)));
function send(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,{resolve,reject});
    input.write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
const page=(method,params)=>send(method,params,session);
output?.setEncoding('utf8').on('data',chunk=>{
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
  assert.ok(!exceptionDetails,exceptionDetails?.exception?.description||exceptionDetails?.text);
  return result.value;
}
const saves={'survive21days:rescue:career:1':'{"version":1,"merit":137}','saltbay.campaign.1':'{"version":1,"state":{"sentinel":"D1"}}'};

// Run inside the page. Never use a chapter module, game state, or test-only UI hook.
async function inspect(stage,site,mode,saves,width,height){
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
  const root=document.querySelector('#c1-desk');
  const check=(ok,label)=>{if(!ok)throw Error(`${width}x${height} ${stage}/${site}/${mode}: ${label}`);};
  check(root?.getClientRects().length,'missing chapter desk: '+document.body.innerText.slice(0,150));
  check(innerWidth===width&&innerHeight===height,`unexpected viewport ${innerWidth}x${innerHeight}`);
  for(const [key,value] of Object.entries(saves))check(localStorage.getItem(key)===value,'old save changed: '+key);
  const visible=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const all=selector=>[...root.querySelectorAll(selector)].filter(visible);
  const text=selector=>all(selector)[0]?.innerText.replace(/\s/g,'')||'';
  const exposed=[document.body.innerText,...all('[aria-label],[title],[alt]').map(el=>[el.ariaLabel,el.title,el.alt].join(' '))].join(' ').replace(/\s/g,'');
  const leak=exposed.match(/老周|林禾|沈岚|张伯|俞平|齐越|第二盏灯|两盏灯|药柜后|已获救|已撤离|已出击|已侦察|空投完成|已空投/);
  check(!leak,'premature disclosure: '+leak?.[0]);
  check(![...document.querySelectorAll('#accept-op,#launch-op,#op-task,#world canvas')].some(visible),'legacy mission active');
  check(!all('button,a,[role="button"]').some(el=>/^(立即|开始|确认)?(空投|出击|执行任务|进入战场)$/.test(el.innerText?.trim())),'premature launch action');
  for(const el of [document.documentElement,document.body,root,...all('*').filter(el=>/auto|scroll/.test(getComputedStyle(el).overflowX))]){
    check(el.scrollWidth<=el.clientWidth+1,`horizontal overflow on ${el.id||el.className||el.tagName} (${el.scrollWidth}/${el.clientWidth})`);
  }
  function selection(key,choices,current){
    for(const value of choices){
      const controls=all(`[data-${key}="${value}"]`);
      check(controls.length&&controls.every(el=>el.getAttribute('aria-pressed')===String(value===current)),`out of sync: ${key}=${value}`);
    }
  }
  const exercises=all('#c1-field,#c1-convoy,#c1-air');
  check(exercises.length===(stage==='order'&&site==='clinic'?3:0),'exercise entries must match a signed clinic order');
  const place={clinic:'诊所',shop:'汽修店',house:'民居'}[site];
  if(stage==='desk'){
    selection('site',['clinic','shop','house'],site);
    check(text('.c1-evidence time')&&text('.c1-evidence blockquote'),'missing dated evidence');
    return text('.c1-evidence');
  }
  if(stage==='brief'){
    selection('mode',['foot','drone'],mode);
    check(text('#c1-title').includes(place),'wrong briefing site');
    const estimate=text('#c1-estimate');check(estimate,'missing estimate');return estimate;
  }
  if(stage==='order'){
    const order=text('#c1-order'),approach=mode==='foot'?'地面':'无人机';
    check(order.includes('第七小队')&&order.includes('尚未出发'),'missing unit or dispatch status: '+order);
    // A drone is always in the kit; its name alone cannot distinguish the selected approach.
    check(all('#c1-order strong').some(el=>el.innerText.includes(place)&&el.innerText.includes(approach)),`wrong first stop or approach: ${order}`);
    return order;
  }
}

// Only scroll vertically through user-scrollable ancestors. A clipped or covered
// control must not pass just because HTMLElement.click() could activate it.
function aim(selector,last){
  const nodes=[...document.querySelectorAll('#c1-desk '+selector)].filter(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true}));
  const el=nodes.at(last?-1:0);
  if(!el||el.matches(':disabled,[aria-disabled=true]')||el.closest('[inert]'))throw Error('Unavailable: '+selector);
  for(let p=el.parentElement;p;p=p.parentElement){
    const viewport=p===document.scrollingElement,overflow=getComputedStyle(p).overflowY;
    if(!/auto|scroll/.test(overflow)&&!(viewport&&overflow==='visible'&&getComputedStyle(document.body).overflowY!=='hidden'))continue;
    const top=viewport?0:p.getBoundingClientRect().top+p.clientTop,r=el.getBoundingClientRect();
    if(r.top<top||r.bottom>top+p.clientHeight)p.scrollBy({top:r.top-top+(r.height-p.clientHeight)/2,behavior:'instant'});
  }
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||!el.contains(document.elementFromPoint(x,y)))
    throw Error(`Clipped or obstructed ${selector}: ${JSON.stringify(r)}`);
  return {x,y};
}
async function click(selector,last=false){
  const point=await evaluate(aim,selector,last);
  for(const type of ['mousePressed','mouseReleased'])await page('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
}
async function key(code){
  const windowsVirtualKeyCode={Escape:27,Tab:9}[code];
  for(const type of ['rawKeyDown','keyUp'])await page('Input.dispatchKeyEvent',{type,key:code,code,windowsVirtualKeyCode});
}
async function review(width,height){
  const size=`${width}x${height}`,shots=[];
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId:session}=await send('Target.attachToTarget',{targetId,flatten:true}));
  for(const domain of ['Page','Runtime','Log','Network'])await page(domain+'.enable');
  await page('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await page('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await page('Page.bringToFront');
  await page('Page.addScriptToEvaluateOnNewDocument',{source:expression(values=>{
    for(const [key,value] of Object.entries(values))localStorage.setItem(key,value);
  },[saves])});
  const ready=new Promise((resolve,reject)=>{loaded={resolve,reject};});
  await Promise.all([ready,page('Page.navigate',{url}).then(({errorText})=>assert.ok(!errorText,errorText))]);
  loaded=undefined;
  const screen=async(stage,site,mode)=>{
    assert.deepEqual(errors,[],`${size} browser errors: ${errors.join('\n')}`);
    const value=await evaluate(inspect,stage,site,mode,saves,width,height);
    await evaluate(aim,{desk:'#c1-accept',brief:'#c1-confirm',order:'#c1-edit'}[stage]);
    if(stage==='order'&&site==='clinic'){
      for(const entry of ['#c1-field','#c1-convoy','#c1-air'])await evaluate(aim,entry);
    }
    return value;
  };
  async function shot(stage){
    const {data}=await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    const png=Buffer.from(data,'base64'),name=`${stage}-${size}.png`;
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[width,height],name);
    writeFileSync(resolve(out,name),png);shots.push(name);
  }
  const clinic=await screen('desk','clinic');await shot('desk');
  await key('Tab');
  assert.ok(await evaluate(()=>document.activeElement.matches('#c1-desk button:focus-visible')),'Tab enters a visible control');
  await click('[data-site="shop"]');const shop=await screen('desk','shop');
  await click('[data-site="house"]',true);const house=await screen('desk','house');
  assert.equal(new Set([clinic,shop,house]).size,3,'selecting a new lead updates the evidence');
  await click('#c1-accept');const ground=await screen('brief','house','foot');
  await click('[data-mode="drone"]');const drone=await screen('brief','house','drone');
  assert.notEqual(ground,drone,'switching approach must change the estimate');
  await click('[data-seconds="1"]');const short=await screen('brief','house','drone');
  await click('[data-seconds="5"]');assert.notEqual(await screen('brief','house','drone'),short,'exposure changes response');
  await click('[data-seconds="3"]');assert.equal(await screen('brief','house','drone'),drone,'no accumulated exposure');
  await click('[data-mode="foot"]');assert.equal(await screen('brief','house','foot'),ground,'reversible estimate');
  await click('#c1-confirm');const original=await screen('order','house','foot');
  await click('#c1-edit');await screen('brief','house','foot');
  await click('[data-mode="drone"]');assert.equal(await screen('brief','house','drone'),drone);
  await click('#c1-revert');assert.equal(await screen('order','house','foot'),original,'discard restores original order');
  await key('Escape');await screen('brief','house','foot');
  await click('#c1-back');await screen('desk','house');
  await click('[data-site="shop"]',true);await screen('desk','shop');
  await click('#c1-accept');await screen('brief','shop','foot');
  await click('[data-mode="drone"]');await screen('brief','shop','drone');await shot('brief');
  await click('#c1-back');await screen('desk','shop');
  await click('#c1-accept');await screen('brief','shop','drone');
  await click('#c1-confirm');await screen('order','shop','drone');await shot('order');
  await key('Escape');await screen('brief','shop','drone');
  await key('Escape');await screen('desk','shop');
  await click('[data-site="clinic"]');await screen('desk','clinic');
  await click('#c1-accept');await screen('brief','clinic','drone');
  await click('#c1-confirm');const before=await screen('order','clinic','drone');
  await click('#c1-edit');await screen('brief','clinic','drone');
  await click('[data-mode="foot"]');await screen('brief','clinic','foot');
  await click('#c1-confirm');assert.notEqual(await screen('order','clinic','foot'),before,'reconfirmation replaces order');
  assert.deepEqual(errors,[]);
  await send('Target.closeTarget',{targetId});
  console.log(size,'chapter planning, edit/discard, Esc, save isolation, layout:',shots);
}
const timeout=setTimeout(()=>{fail(Error('Chromium timeout: '+stderr));browser.kill();},90000);
try{
  await review(1280,720);await review(960,650);
}finally{
  if(browser.exitCode===null&&!browser.killed)await send('Browser.close').catch(()=>browser.kill());
  clearTimeout(timeout);
}
