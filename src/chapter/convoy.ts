import {Aid,type Care} from './aid';
import {Airlift} from './airlift';
import {operation} from './mission';
import {command,createResidents,orderError,stepEscort,type Directive,type Resident,type ResidentId} from './escort';
import {clinicLight,clinicSight,inShop,type Doors,type Point} from './clinic';
import {distance,type Walker} from './pursuit';

export const streetRelay:Point={x:-7,z:10};
export const inField=(p:Resident)=>p.joined && p.hp>0 && !p.arrived;
export const needsContact=(p:Resident)=>p.seen && !p.joined && p.hp>0 && !p.arrived;
function eastPlace(at:Point) {
  // Only the expanded field has walkable positions east of the old boundary.
  if(at.x>12)return inShop(at)?'汽修店':'东街';
}
export function residentPlace({at}:Resident) {
  return eastPlace(at) ?? (at.z>12?'河堤':clinicLight(at)==='inside'?(at.z>.8?'前厅':'内间'):at.z>5?'南街':'外巷');
}
type Operator={at:Point;hp:number;moving:boolean;doors:Doors;tick:number;enemies:Walker[]};
type Sound={at:Point;power:number;radius:number};
type Incident=Readonly<{tick:number;who:string;kind:'hit'|'evade';damage:number}>;
function events() {return {joined:0,steps:0,exit:0,wounded:0,lost:0,arrived:0};}
type ResidentEvents=ReturnType<typeof events>;
const lampWitness='沈岚：“昨晚我举了两盏灯，怕你们只来接一个。”';

export class Convoy {
  readonly people:Resident[];
  readonly aid=new Aid();
  private treatments:readonly Readonly<Care & {tick:number}>[]=Object.freeze([]);
  get careLog(){return this.treatments;}
  readonly log:Record<'yu'|'shen',ResidentEvents> & {qi?:ResidentEvents}={yu:events(),shen:events()};
  private record(id:ResidentId) {
    const entry=this.log[id];
    if(!entry)throw new Error('本次出勤无此步行者');
    return entry;
  }
  patientAt=0;
  readonly air?:Airlift;
  private history:readonly Incident[]=Object.freeze([]);
  private readonly recorded=new Set<string>();
  get incidents(){return this.history;}
  private remember(tick:number,kind:Incident['kind'],damage:number,p?:Resident) {
    if(!this.air || (p && !inField(p)))return;
    const key=`${p?.id??'hero'}:${kind}`;
    if(this.recorded.has(key))return;
    this.recorded.add(key);
    // Only first occurrences allocate a snapshot. Same-tick events keep simulation order.
    const event=Object.freeze({tick,who:p?.name??'战士',kind,damage});
    this.history=Object.freeze([...this.history,event]);
  }
  recordHit(tick:number,damage:number,p?:Resident) {
    if(damage>0)this.remember(tick,'hit',damage,p);
  }
  constructor(readonly enabled:boolean,airborne:boolean|'district'=false) {
    const district=airborne==='district';
    this.people=enabled?createResidents(district):[];
    if(district)this.log.qi=events();
    if(airborne)this.air=new Airlift();
  }
  get count(){return Number(!!this.patientAt)+this.people.filter(p=>p.arrived).length;}
  get resolved(){return !!this.patientAt && this.people.every(p=>p.arrived || !p.hp);}
  near(at:Point,doors:Doors) {
    return this.people.filter(p=>needsContact(p) && distance(at,p.at)<=1.35 && clinicSight(at,p.at,doors))
      .sort((a,b)=>distance(at,a.at)-distance(at,b.at))[0];
  }
  private yuStatement?:Readonly<{tick:number;place:string;line:string}>;
  get yuWitness(){return this.yuStatement;}
  contact(p:Resident,tick:number) {
    p.joined=true;this.record(p.id).joined=tick;
    if(p.id==='shen')return lampWitness;
    if(p.id==='qi')return '齐越：“卷帘门卡住了。我从侧门走，你先过。”';
    const line='俞平：“我在门边等你。里面还有人。”';
    if(this.air)this.yuStatement??=Object.freeze({tick,place:residentPlace(p),line});
    return line;
  }
  get lampRecord():Readonly<{witness:string;reply:string}> {
    const witness=this.air && this.log.shen.joined?lampWitness:'';
    const tickets=this.air?.clear?this.air.boarded:[];
    const both=tickets.some(t=>t.id==='shen') && tickets.some(t=>t.id==='zhang');
    return Object.freeze({witness,reply:witness && both?'邻组侦察员：“收到。昨天只看清了第一盏。”':''});
  }
  preview(d:Directive,g:Operator) {return orderError(this.people,d,g.at,g.doors);}
  advance(g:Operator,orders:readonly Directive[],sounds:Sound[]) {
    let feedback='';
    for(const order of orders) {
      if(this.air && !this.preview(order,g)) this.air.release(order.ids);
      feedback=command(this.people,order,g.at,g.doors);
    }
    this.air?.lineUp(this.people,g.at);
    const avoiding=this.people.map(p=>p.evading);
    stepEscort(this.people,g.at,g.doors,g.enemies);
    this.air?.describe(this.people,g.at);
    for(const [i,p] of this.people.entries()) {
      if(inField(p) && avoiding[i]!==p.evading) {
        if(p.evading)this.remember(g.tick,'evade',0,p);
        feedback=p.evading?`${p.name}：有感染者，先躲一下！`:`${p.name}已脱险 · ${p.status}`;
      }
      if(!inField(p) || !p.moving) continue;
      const record=this.record(p.id);
      if(clinicLight(p.at,g.doors)!=='inside')record.exit ||= g.tick;
      // Ordinary footfalls are intermittent, not an invisible threat trigger at the door.
      if(record.steps++%13===0) sounds.push({at:{...p.at},power:14,radius:4.5});
    }
    return feedback;
  }
  wound(p:Resident,amount:number,tick:number) {
    const record=this.record(p.id),lost=Math.min(amount,p.hp);
    this.recordHit(tick,lost,p);
    record.wounded ||= tick;record.lost+=lost;
    p.hp=Math.max(0,p.hp-amount);
    if(!p.hp){p.moving=false;p.status='倒下';}
    return `${p.name} · ${p.hp?'遇袭 −'+amount:'倒下，未能交接'}`;
  }
  finishStep(g:Operator,interrupted:boolean) {
    let info='';
    for(const p of this.people) {
      if(inField(p) && (this.air?this.air.board(p.id,p.at,g.doors,g.tick):distance(p.at,streetRelay)<1.4)) {
        p.arrived=true;p.moving=false;p.status=this.air?'已登机':'街角已交接';this.record(p.id).arrived=g.tick;
        info=p.name+(this.air?'已登机 · 直升机仍在待命':'已到街角');
      }
    }
    // A fallen leader loses their place only after this step's boarding checks.
    if(interrupted)this.air?.pruneQueue(this.people);
    const shen=this.people.find(p=>p.id==='shen')!,yu=this.people.find(p=>p.id==='yu')!;
    const result=this.aid.step(shen,yu,g,g.doors,interrupted);
    if(!this.air && this.aid.target) shen.status=`照护${this.aid.target==='yu'?'俞平':'战士'} · 剩 ${this.aid.packs} 包`;
    if(result) {
      if(this.air) this.treatments=Object.freeze([...this.treatments,Object.freeze({tick:g.tick,...result})]);
      info=`沈岚已为${result.candidate==='yu'?'俞平':'你'}处理伤情 +${result.amount} · 剩 ${this.aid.packs} 包`;
    }
    return info;
  }
  debrief() {
    const result=this.people.filter(p=>p.joined).map(p=>{
      const log=this.record(p.id);
      const crossing=log.exit?`出门 ${(log.exit/operation.hz).toFixed(1)} 秒`:'未出门';
      const action=this.air?'登机':'到达';
      return `${p.name}　${crossing} · 受伤 ${log.lost} · ${log.arrived?`${action} ${(log.arrived/operation.hz).toFixed(1)} 秒`:p.hp?'未'+action:'倒下'}`;
    });
    if(this.air && this.patientAt)result.push(`张伯　背负登机 ${(this.patientAt/operation.hz).toFixed(1)} 秒`);
    if(!this.air && this.aid.treated)result.push(`沈岚处理伤情 +${this.aid.treated} · 剩余 ${this.aid.packs} 包`);
    return result;
  }
  unverified(patientSeen:boolean){return !patientSeen || this.people.some(p=>!p.seen);}
  // A lethal hit can follow lineUp on the same step that opens the review.
  waiting(p:Resident){return inField(p) && !!this.air?.queued(p.id);}
  ledger(patientSeen:boolean,lifted:boolean,patient?:Point) {
    if(this.air) {
      const status=this.air.clear?'已撤离':'已登机，待确认';
      const entries=this.people.filter(p=>p.seen).map(p=>{
        const state=p.arrived?status:!p.hp?'倒下':p.joined?'未登机':'目击，未接应';
        return `${p.name} · ${state}${p.arrived?'':' / '+residentPlace(p)}${this.waiting(p)?' · 排队中':''}`;
      });
      if(patientSeen) {
        const site=patient && !this.patientAt?` / ${eastPlace(patient) ?? (patient.z>12?'河堤':clinicLight(patient)==='inside'?'诊所':'街道')}`:'';
        entries.push(`张伯 · ${this.patientAt?status:lifted?'已接应，未登机':'目击，未接应'}${site}`);
      }
      if(this.unverified(patientSeen))entries.push('其余线索未核实');
      return entries;
    }
    const entries=this.people.map(p=>!p.seen?'':`${p.name} · ${p.arrived?'街角已交接':!p.hp?'倒下':p.joined?'已接应，未到街角':'目击，未接应'}`);
    if(patientSeen) entries.push(`张伯 · ${this.patientAt?'街角已交接':lifted?'已接应，尚未交接':'目击，未接应'}`);
    if(entries.includes('') || !patientSeen) entries.push('其余线索未核实');
    return entries.filter(Boolean);
  }
}
