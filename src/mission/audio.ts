import {dist} from './level';
import {approach,touchdown,doorsClose,type Operation,type Trace,type Fort} from './operation';
import {DAY} from './outcome';

type Mode='room'|'drop'|'play'|'paused';
type Cue=Trace['type']|'focus'|'escort'|'switch'|'eject'|'loaded'|'hurt'|'aid'|'loss'|'stock'|'built'|
  'check'|'contact'|'archive'|'call'|'approach'|'land'|'lift'|'safe'|'raid'|'chute'|'crate';

// Layer short envelopes into a mono sample once per cue. No oscillators, loops or timers survive playback.
function synth(ctx:AudioContext,cue:Cue){
  const rate=ctx.sampleRate,pcm=new Float32Array(rate);
  let end=0,seed=421;
  function layer(delay:number,duration:number,from:number,to:number,level:number,wave:'sine'|'noise'|'rotor'='sine',attack=.002){
    const start=Math.round(rate*delay),size=Math.round(rate*duration);
    let phase=0,smooth=0;
    for(let i=0;i<size;i++){
      const t=i/rate,u=i/size,f=from+(to-from)*u;
      const envelope=Math.min(1,t/attack)*(1-u)**2;
      let v:number;
      if(wave==='sine'){
        phase+=2*Math.PI*f/rate;v=Math.sin(phase);
      }else{
        // Deterministic filtered noise; never consume the operation's random stream.
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        smooth+=Math.min(1,2*Math.PI*f/rate)*(seed/2147483648-1-smooth);
        v=wave==='rotor'?(smooth+.17*Math.sin(t*530))*(.15+.85*Math.cos(t*47)**4):smooth;
      }
      pcm[start+i]+=level*envelope*v;
    }
    end=Math.max(end,start+size);
  }
  function note(at:number,hz:number,volume=.058,duration=.16){layer(at,duration,hz,hz,volume,'sine',.008);}
  function knock(at:number,hz:number){layer(at,.09,hz,hz*.6,.09);layer(at,.055,2600,450,.12,'noise');}
  switch(cue){
    case 'shot':case 'focus':case 'escort':{
      const heavy=cue==='focus',side=cue==='escort';
      layer(0,heavy ? .21 : .118,side?2200:4600,390,.22,'noise');
      layer(0,heavy ? .23 : .124,side?230:164,heavy?39:58,.116);
      layer(.027,heavy ? .34 : .18,930,180,.16,'noise');
      break;
    }
    case 'slash':layer(0,.23,370,4900,.23,'noise',.064);layer(.071,.135,1070,330,.038);break;
    case 'burst':layer(0,.49,131,32,.14);layer(0,.57,2500,100,.31,'noise');break;
    case 'shock':
      for(const t of [0,.038,.085]){layer(t,.062,1780,245,.055);layer(t,.05,3800,500,.13,'noise');}break;
    case 'switch':knock(0,970);break;
    case 'eject':knock(0,470);knock(.085,270);break;
    case 'loaded':knock(0,325);knock(.058,740);layer(.061,.077,3250,950,.08,'noise');break;
    case 'hurt':layer(0,.25,151,46,.15);layer(0,.16,840,230,.16,'noise');break;
    case 'aid':note(0,523);note(.095,784,.056,.23);break;
    case 'loss':note(0,294,.063,.26);note(.15,196,.068,.38);break;
    case 'stock':knock(0,185);knock(.087,250);break;
    case 'built':knock(0,340);knock(.115,690);note(.115,1230,.038,.24);break;
    case 'check':note(0,550,.05,.12);note(.061,660,.042,.12);break;
    case 'contact':note(0,392);note(.089,494);note(.17,587,.058,.31);break;
    case 'archive':note(0,659);note(.08,784);note(.16,988,.045,.24);break;
    case 'call':layer(0,.32,3600,1800,.053,'noise');note(.024,880);note(.139,660);break;
    case 'approach':layer(0,.96,190,660,.26,'rotor',.31);layer(.32,.67,430,820,.32,'rotor',.22);break;
    case 'land':layer(0,.65,670,330,.34,'rotor',.09);knock(.12,118);break;
    case 'lift':knock(0,136);layer(.04,.82,330,1150,.35,'rotor',.18);break;
    case 'safe':note(0,392);note(.12,587);note(.22,784,.055,.35);break;
    case 'raid':for(const t of [0,.31])layer(t,.29,275,490,.073,'sine',.055);break;
    case 'chute':layer(0,.92,1950,270,.18,'noise',.19);break;
    case 'crate':knock(0,142);layer(.03,.27,480,100,.19,'noise');break;
  }
  const buffer=ctx.createBuffer(1,end,rate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<end;i++)samples[i]=Math.max(-.2,Math.min(.2,pcm[i]));
  return buffer;
}

function snapshot(g:Operation){
  let cargo=0,safe=0,dead=0;
  for(const p of g.people){cargo+=p.log;if(p.status==='safe')safe++;if(p.status==='dead')dead++;}
  return {tick:g.tick,phase:g.phase,ready:g.ready,active:g.active.size,archive:g.archive,stock:g.stock,
    mag:g.mag,reload:g.reload,weapon:g.fireMode,hp:g.hero.hp,meds:g.meds,flight:g.flight,
    elapsed:g.flight?.elapsed??0,cargo,safe,dead};
}

export function soundscape(){
  let ctx:AudioContext|undefined,enabled=true;
  let game:Operation|undefined,prev:ReturnType<typeof snapshot>|undefined,descent=0;
  const traces=new WeakSet<Trace>(),finished=new WeakSet<Fort>();
  const cache=new Map<Cue,AudioBuffer>(),last=new Map<Cue,number>();
  const playing=new Set<AudioBufferSourceNode>();

  function unlock(){
    if(!enabled)return;
    try{
      if(!ctx&&typeof AudioContext!=='undefined')ctx=new AudioContext({latencyHint:'interactive'});
      if(ctx&&ctx.state!=='running')void ctx.resume().catch(()=>{});
    }catch{/* An unavailable output device is not a gameplay error. */}
  }
  function release(source:AudioBufferSourceNode){
    source.onended=null;playing.delete(source);
    try{source.disconnect();}catch{/* Output device gone. */}
  }
  function quiet(){
    for(const source of playing){
      release(source);
      try{source.stop();}catch{/* Already ended. */}
    }
    last.clear();
  }
  function play(cue:Cue){
    if(!enabled||ctx?.state!=='running'||playing.size>=8)return;
    const now=ctx.currentTime;
    if(now-(last.get(cue)??-1)<(cue==='shot' ? .062 : .11))return;
    let source:AudioBufferSourceNode|undefined;
    try{
      let buffer=cache.get(cue);
      if(!buffer){buffer=synth(ctx,cue);cache.set(cue,buffer);}
      source=ctx.createBufferSource();source.buffer=buffer;
      source.onended=release.bind(null,source);
      source.connect(ctx.destination);source.start();playing.add(source);last.set(cue,now);
    }catch{if(source)release(source);}
  }
  function toggle(){
    enabled=!enabled;
    if(enabled)unlock();else quiet();
    return enabled;
  }
  function update(g:Operation,mode:Mode,drop:number){
    if(game!==g){game=g;prev=undefined;descent=0;quiet();}
    if(mode==='room'||mode==='paused')quiet();
    if(mode==='drop'){
      if(descent<.03&&drop>=.03)play('chute');
      if(descent<.88&&drop>=.88)play('crate');
      descent=drop;return;
    }
    // Consume visible events even while muted or paused. The same Trace object spans several ticks.
    const live=mode==='play';
    for(const e of g.effects){
      if(traces.has(e))continue;
      traces.add(e);
      if(!live)continue;
      const range=dist(e,g.hero);
      if(range>18)continue;
      play(e.type==='shot'?(range<1.25?g.fireMode==='focus'?'focus':'shot':'escort'):e.type);
    }
    for(const f of g.forts){
      if(!f.ready||finished.has(f))continue;
      finished.add(f);
      if(live&&prev&&f.builder)play('built');
    }
    const before=prev,now=prev=snapshot(g);
    if(!live||!before)return;
    if(now.hp<before.hp)play('hurt');
    if(now.meds<before.meds)play('aid');
    if(now.dead>before.dead)play('loss');
    if(now.weapon!==before.weapon)play('switch');
    if(now.reload&&!before.reload)play('eject');
    if(before.reload&&!now.reload&&now.mag>=before.mag)play('loaded');
    if(now.phase>before.phase)play('check');
    else if(now.active>before.active)play('contact');
    if(now.archive&&!before.archive)play('archive');
    if(now.stock>before.stock&&now.cargo<before.cargo)play('stock');
    if(now.safe>before.safe)play('safe');
    if(now.flight){
      if(now.flight!==before.flight)play('call');
      if(before.elapsed<approach&&now.elapsed>=approach)play('approach');
      if(before.elapsed<touchdown&&now.elapsed>=touchdown)play('land');
      if(before.elapsed<doorsClose&&now.elapsed>=doorsClose)play('lift');
    }
    // Match Operation.raid, including frames that advanced several simulation ticks.
    if(before.ready&&Math.floor(now.tick/DAY+.5)>Math.floor(before.tick/DAY+.5))play('raid');
  }
  return {unlock,toggle,get enabled(){return enabled;},update};
}
