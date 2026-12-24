import './orders.css';
import {clinicLight,type Point} from './clinic';
import {careTicks,type Aid} from './aid';
import {operation} from './mission';
import type {Resident,ResidentId,Directive,OrderKind} from './escort';

type Hooks={
  freeze:(active:boolean)=>void; issue:(d:Directive)=>void;
  ground:(x:number,y:number)=>Point; project:(p:Point,h:number)=>{x:number;y:number};
  visible:(p:Point)=>boolean; relay:Point; air?:boolean; valid:(d:Directive)=>string;
  aid:()=>Readonly<Pick<Aid,'target'|'ticks'|'packs'>>|undefined;
};
type Draft={person?:ResidentId;kind?:OrderKind;to?:Point};
const commands=[['Z','follow','跟随'],['X','hold','等候'],['C','rally','靠拢后停'],['V','move','点地']] as const;
const able=(r:Resident)=>r.joined && !r.arrived && r.hp>0;
const text=(el:HTMLElement,s:string)=>{if(el.textContent!==s)el.textContent=s;};
const pressed=(el:HTMLElement,on:boolean)=>{
  if(el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on));
};

export function orderPanel(host:HTMLElement,hooks:Hooks) {
  const root=document.createElement('div');root.id='c1-orders';root.hidden=true;
  root.innerHTML=`<div id="c1-destination" hidden></div>
    <section class="order-roster" aria-label="已接应人员">
      <div class="order-heading"><strong></strong><button id="c1-tactics"><kbd>Tab</kbd> 指挥</button>
        <button id="c1-all"><kbd>0</kbd> 全选</button></div>
      <div class="order-members"></div>
      <div class="order-plan" hidden>
        <div>点人单选 · 点地前往</div>
        <div role="status"><strong id="c1-preview"></strong><span id="c1-validation"></span></div>
        <div class="order-confirm"><button id="c1-cancel"><kbd>Esc</kbd> 取消</button>
          <button id="c1-execute" aria-keyshortcuts="Enter" title="Enter 确认执行">确认执行</button></div>
      </div>
    </section>
    <div class="order-bar" role="group" aria-label="同行人员命令"><strong></strong>
      ${commands.map(([key,kind,label])=>`<button data-command="${kind}"><kbd>${key}</kbd> ${label}</button>`).join('')}
      <button id="c1-send-relay"><kbd>T</kbd> ${hooks.air?'登机':'街角'}</button>
    </div>`;
  host.append(root);
  const el=(q:string)=>root.querySelector<HTMLElement>(q)!;
  const button=(id:string)=>root.querySelector<HTMLButtonElement>('#c1-'+id)!;
  const plan=el('.order-plan'),bar=el('.order-bar'),heading=el('.order-heading strong'),scope=el('.order-bar strong');
  const preview=el('#c1-preview'),validation=el('#c1-validation'),target=el('#c1-destination');
  const tactics=button('tactics'),all=button('all'),relay=button('send-relay'),execute=button('execute');
  let team:Resident[]=[],draft:Draft|undefined;

  const rows=(['yu','shen'] as const).map(id=>{
    const row=document.createElement('button'),ring=document.createElement('i');
    row.id='c1-member-'+id;
    row.innerHTML=`<span><kbd></kbd><b></b><em></em><span></span></span><i></i><span class="order-state"></span>`;
    const aid=hooks.air && id==='shen'?document.createElement('small'):undefined;
    if(aid){aid.id='c1-aid';row.append(aid);}
    row.onclick=()=>edit({...draft,person:id});
    ring.className='order-ring';ring.dataset.member=id;
    el('.order-members').append(row);root.prepend(ring);
    return {id,row,ring,key:row.querySelector('kbd')!,name:row.querySelector('b')!,role:row.querySelector('em')!,
      hp:row.querySelector('span span') as HTMLElement,meter:row.querySelector('i')!,status:row.querySelector<HTMLElement>('.order-state')!,aid};
  });
  const buttons=commands.map(([key,kind,label])=>{
    const node=el(`[data-command="${kind}"]`);
    node.onclick=()=>command(kind);
    return {code:'Key'+key,kind,label,node};
  });
  tactics.onclick=()=>edit({});all.onclick=()=>edit({...draft,person:undefined});
  relay.onclick=()=>command('move',hooks.relay);
  execute.onclick=confirm;button('cancel').onclick=cancel;

  function recipients(person?:ResidentId) {
    return team.filter(r=>able(r) && (!person || person===r.id));
  }
  function directive():Directive|undefined {
    if(!draft?.kind || (draft.kind==='move' && !draft.to))return;
    const ids=recipients(draft.person).map(r=>r.id);
    if(ids.length)return draft.to?{ids,kind:draft.kind,to:{...draft.to}}:{ids,kind:draft.kind};
  }
  function edit(next:Draft) {
    if(!recipients(next.person).length)return;
    const entering=!draft;draft=next;
    if(entering)hooks.freeze(true);
    paint(team);
  }
  function command(kind:OrderKind,to?:Point) {
    if(draft || kind==='move')edit({person:draft?.person,kind,to});
    else {
      const ids=recipients().map(r=>r.id);
      if(ids.length)hooks.issue({ids,kind});
    }
  }
  function cancel() {
    if(!draft)return;
    draft=undefined;hooks.freeze(false);paint(team);
  }
  function confirm() {
    const order=directive();
    if(!order || hooks.valid(order)) {paint(team);return;}
    // Leaving tactics flushes held inputs; enqueue only after that flush.
    cancel();hooks.issue(order);
  }
  function key(code:string) {
    if(code==='Tab' && (draft || recipients().length)) {
      if(draft)cancel();else edit({});
    } else if(draft && code==='Escape')cancel();
    else if(draft && code==='Enter')confirm();
    else if(draft && code==='Digit0')edit({...draft,person:undefined});
    else if(draft && (code==='Digit1' || code==='Digit2')) {
      const row=rows.find(r=>!r.row.hidden && !r.row.disabled && 'Digit'+r.key.textContent===code);
      if(row)edit({...draft,person:row.id});
    } else if(code==='KeyT' && recipients().length)command('move',hooks.relay);
    else {
      const action=buttons.find(b=>b.code===code);
      if(!action || !recipients().length)return false;
      command(action.kind);
    }
    return true;
  }

  function footprint(p:Point) {
    const foot=hooks.project(p,0);
    return {...foot,radius:Math.max(13,Math.abs(hooks.project({x:p.x+.35,z:p.z},0).x-foot.x))};
  }
  function click(x:number,y:number,button:number) {
    if(!draft || (button!==0 && button!==2))return;
    // Pick the closest projected body, not the closest floor point. Right click always targets ground.
    let hit:ResidentId|undefined,best=Infinity;
    if(button===0)for(const r of recipients()) {
      if(!hooks.visible(r.at))continue;
      const foot=footprint(r.at),head=hooks.project(r.at,1.75);
      if(Math.abs(x-foot.x)>foot.radius || y<head.y-7 || y>foot.y+9)continue;
      const d=Math.hypot(x-foot.x,y-(head.y+foot.y)/2);
      if(d<best){hit=r.id;best=d;}
    }
    if(hit)edit({...draft,person:hit});
    else command('move',hooks.ground(x,y));
  }
  function aidLine(medic?:Resident) {
    if(!medic || !able(medic))return '';
    const aid=hooks.aid();
    if(!aid)return '';
    const packs=`余 ${aid.packs} 包`;
    if(medic.evading)return packs;
    if(!aid.packs)return `药包用尽 · ${packs}`;
    if(!aid.target)return `靠近停步 ${careTicks/operation.hz} 秒 · ${packs}`;
    const who=aid.target==='hero'?'战士':'俞平';
    return `照护${who} ${Math.floor(100*aid.ticks/careTicks)}% · ${packs}`;
  }
  function paint(next:Resident[]) {
    team=next;
    const active=recipients(),selected=draft?recipients(draft.person):[];
    if(draft && !selected.length){cancel();return;}
    const joined=team.filter(r=>r.joined);
    root.hidden=!joined.length;
    bar.hidden=!active.length;tactics.hidden=!!draft || !active.length;
    plan.hidden=all.hidden=!draft;
    root.classList.toggle('planning',!!draft);
    text(heading,draft?'战术暂停':`步行者 ${joined.length}`);
    text(scope,draft?`已选 ${selected.length}`:`全员 ${active.length}`);
    pressed(all,!!draft && !draft.person);
    let index=0;
    for(const item of rows) {
      const {row,ring}=item,r=joined.find(r=>r.id===item.id);
      row.hidden=!r;ring.hidden=true;
      if(item.aid)text(item.aid,aidLine(r));
      if(!r){
        text(item.name,'');text(item.status,'');text(item.role,'');text(item.hp,'');
        pressed(row,false);continue;
      }
      const chosen=selected.includes(r),critical=!r.arrived && r.hp<=24;
      row.disabled=!able(r);pressed(row,chosen);
      row.classList.toggle('critical',critical);
      row.classList.toggle('warning',/受阻|暂避|掉队/.test(r.status));
      item.key.hidden=!draft || row.disabled;
      if(!item.key.hidden)text(item.key,String(++index));
      text(item.name,r.name);text(item.role,r.id==='shen'?'医护':'居民');
      text(item.hp,`${Math.max(0,Math.ceil(r.hp))}/80`);
      item.meter.style.width=Math.max(0,Math.min(100,r.hp/80*100))+'%';
      const place=r.at.z>12?'河堤':clinicLight(r.at)!=='inside'?(r.at.z>=5?'南街':r.at.z<=-5?'后巷':'侧巷'):r.at.z>.8?'前厅':'内间';
      const state=r.evading?(r.moving?'暂避':'退路受阻'):r.status;
      text(item.status,r.hp<=0?'倒下':r.arrived?(hooks.air?'已登机':'已到街角'):`${critical?'危急':place} · ${state}`);
      if(draft && able(r) && hooks.visible(r.at)) {
        const {x,y,radius}=footprint(r.at);
        ring.style.left=x+'px';ring.style.top=y+'px';ring.style.width=(radius*2.5)+'px';
        ring.classList.toggle('chosen',chosen);ring.hidden=false;
      }
    }
    const street=!!draft?.to && draft.to===hooks.relay;
    for(const b of buttons)pressed(b.node,!street && b.kind===draft?.kind);
    pressed(relay,street);target.hidden=!draft?.to;
    if(!draft){text(preview,'');text(validation,'');execute.disabled=true;return;}
    const order=directive(),error=order?hooks.valid(order):'';
    const action=street?(hooks.air?'前往河堤登机':'前往街角'):draft.to?'前往标记':buttons.find(b=>b.kind===draft?.kind)?.label;
    text(preview,selected.map(r=>r.name).join('、')+(action?' · '+action:''));
    text(validation,error || (order?'可执行 · Enter 确认':draft.kind==='move'?'请点地面选择落点':'请在下方选择命令'));
    validation.classList.toggle('blocked',!!error);execute.disabled=!order || !!error;
    if(draft.to) {
      const {x,y}=hooks.project(draft.to,0);
      target.style.left=x+'px';target.style.top=y+'px';target.classList.toggle('blocked',!!error);
    }
  }
  return {paint,key,click,cancel,get active(){return !!draft;}};
}
