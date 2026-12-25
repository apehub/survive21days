import {apronPoints,clinicLight,clinicPass,clinicPoints,clinicSight,hasShop,shopPoints,thresholds,type Doors,type Point} from './clinic';
import {duration,onStep} from './airlift';
import {operation,dayLimit,type Approach} from './mission';
import {distance,heading,pursueGroup,walker} from './pursuit';
import {Convoy,inField,needsContact,residentPlace,streetRelay} from './convoy';
import type {Directive} from './escort';
import {createCombat,stepCombat} from './combat';
import {createDrone,porchSight,stepDrone} from './drone';

const hz=operation.hz;
export const relay=streetRelay;
const doors=['front','rear','shop'] as const;
const gatePoints={...thresholds,shop:shopPoints.side};
const names={front:'正门',rear:'后门',shop:'侧门'};
const positions=[{x:-2.5,z:8.75},{x:7.5,z:7},{x:3.6,z:-9.4},{x:-8,z:-2.8}];
export type Input={dx?:number;dz?:number;aim?:Point;sprint?:boolean;interact?:boolean;lower?:boolean;
  shoot?:boolean;melee?:boolean;reload?:boolean;swap?:boolean;drone?:'north'|'porch';orders?:readonly Directive[];standDown?:boolean;
  skipDrop?:boolean;departure?:'cancel'|'confirm'};
type Sound={at:Point;power:number;radius:number};
type End='recall'|'sunset'|'relay'|'standDown'|'departed';
type Notice={text:string;until:number;priority:number};
export class ClinicRun {
  tick=0;
  at={x:0,z:10.5}; yaw=Math.PI; hp=120; moving=false; hurt=0;
  doors:Doors={front:false,rear:false}; enemies=positions.map(walker);
  combat=createCombat(); drone=createDrone();
  patient={...clinicPoints.bedside}; onBed=true; seen=false; carrying=false;
  explored={lobby:false,ward:false};
  notice?:Notice; clue=''; clueAt=0;
  end?:End;
  report={stepsCarried:0,shots:0,swings:0,hits:0,damage:0,firstPursuit:0,met:0,firstLift:0};
  flash?:{action:'rifle'|'pistol'|'melee';at:Point;to:Point;tick:number;hit:boolean};
  private pace=0;
  private lastFootfall?:Readonly<{tick:number;at:Readonly<Point>}>;
  get footfall(){return this.carrying && !this.end?this.lastFootfall:undefined;}
  private lastPorch?:Readonly<{tick:number;sight:ReturnType<typeof porchSight>}>;
  get porchReport(){return this.lastPorch;}
  readonly convoy:Convoy;
  constructor(readonly approach:Approach='foot',crew:boolean|'air'|'district'=false) {
    this.convoy=new Convoy(!!crew,crew==='district'?crew:crew==='air');
    if(this.air){this.doors.apron=true;this.at={...apronPoints.landing};}
    if(crew==='district')this.doors.shop=false;
  }
  get air(){return this.convoy.air;}
  get atHatch(){return !!this.air && onStep(this.at,this.doors);}
  get objective(){return this.air?apronPoints.rally:relay;}
  get contact() {return this.convoy.near(this.at,this.doors);}
  get pendingContact() {
    const p=this.contact;
    return p && (!this.canLift || distance(this.at,p.at)<distance(this.at,this.patient))?p:undefined;
  }
  get ledger() {return this.convoy.ledger(this.seen,!!this.report.firstLift,this.patient);}
  get yuReport() {
    const source=this.convoy.yuWitness;
    if(!source)return undefined;
    const corroborated=this.seen || this.convoy.people.some(p=>p.id==='shen' && p.seen);
    return Object.freeze({...source,corroborated});
  }
  get canFileYuReport() {
    return this.end==='departed' && this.air?.clear===true && this.yuReport?.corroborated===false;
  }
  get departureCheck() {
    const {air,convoy}=this;
    if(!air)return undefined;
    const remainingTicks=Math.max(0,dayLimit-this.tick);
    const active=convoy.people.filter(inField);
    const meet=convoy.people.filter(needsContact).map(p=>Object.freeze({name:p.name,place:residentPlace(p)}));
    const direct=air.lift || this.end?[]:active.filter(p=>p.seen && !convoy.waiting(p)).map(p=>p.name);
    return Object.freeze({
      boarded:air.passengerCount,
      outside:active.length+Number(!!this.report.firstLift && !convoy.patientAt),
      waiting:active.filter(p=>convoy.waiting(p)).length,
      meet:Object.freeze(meet),direct:Object.freeze(direct),carry:this.seen && !convoy.patientAt,
      unverified:convoy.unverified(this.seen),
      remainingTicks,
      // Confirmation counts as the first lift step. Sunset takes priority over the last.
      canFinish:this.end?this.end==='departed':remainingTicks>duration-air.lift,
    });
  }

  visible(p:Point) { return distance(this.at,p)<=11 && clinicSight(this.at,p,this.doors); }
  get nearDoor() {
    return doors.find(k=>this.doors[k]!==undefined && distance(this.at,gatePoints[k])<=1.42 &&
      clinicSight(this.at,gatePoints[k],{...this.doors,[k]:true}));
  }
  get canLift() { return !this.convoy.patientAt && !this.carrying && this.seen && distance(this.at,this.patient)<=1.12 && this.visible(this.patient); }
  get canRelay() { return this.carrying && (this.air?this.atHatch:distance(this.at,relay)<1.4); }
  get action(){return this.actionFor();}
  actionFor(track?:'clinic'|'heli') {
    const route=track && this.air?.ready && !this.end && this.yuReport?.corroborated===false?track:undefined;
    if(this.air) {
      if(this.air.drop)return '空格  跳过空投 · 落地后开始计时';
      if(this.air.lift)return '舱门已锁 · 正在飞离';
      if(this.atHatch)return this.carrying?'E  将张伯交给机组':'E  核对登机名单 · 决定是否离场';
      if(route!=='clinic' && distance(this.at,apronPoints.step)<2)return '靠近西侧踏板';
    }
    if(this.canRelay) return 'E  在街角交接';
    const contact=this.pendingContact;
    if(contact) return `E  接应${contact.name} · 先原地等候`;
    if(this.canLift) return 'E  背起张伯 · 切换手枪';
    const gate=this.nearDoor;
    if(gate) return `E  ${this.doors[gate]?'关':'开'}${names[gate]}${this.carrying?' · 负重脚步可能惊醒感染者':''}`;
    if(this.carrying) return 'F  放下伤员 · 负重步伐会惊动近处';
    if(!this.air && this.convoy.patientAt) return '查找队尾 · Esc 核对交接并收队';
    const lead=this.convoy.people.find(p=>needsContact(p) && this.visible(p.at)) ??
      (this.air && this.convoy.patientAt?this.convoy.people.find(needsContact):undefined);
    if(lead)return `靠近${lead.name} · E 接应`;
    if(this.air && this.convoy.patientAt)return '返回侧门按 E 核对离场';
    if(this.seen) return '靠近伤员 · E 背起';
    if(route==='heli')return '前往河堤 · 西侧踏板';
    if(clinicLight(this.at)==='inside') return this.at.z>.8?'前厅 · 从左侧缺口深入':'查找呼救者 · 注意药柜背面';
    return route==='clinic'?'返回诊所 · 靠近入口':'WASD 移动　靠近入口按 E';
  }
  private tell(text:string,priority=1,ticks=74) {
    if(!this.notice || this.notice.until<=this.tick || this.notice.priority<=priority)
      this.notice={text,until:this.tick+ticks,priority};
  }
  private operate(gate:typeof doors[number],sounds:Sound[]) {
    const next={...this.doors,[gate]:!this.doors[gate]};
    const footprints=[this.at,...this.enemies.filter(e=>e.hp>0).map(e=>e.at)];
    if(!this.carrying && !this.convoy.patientAt) footprints.push(this.patient);
    footprints.push(...this.convoy.people.filter(p=>p.hp && !p.arrived).map(p=>p.at));
    if(footprints.some(p=>!clinicPass(p,p,next))) {
      this.tell('门口有人 · 让出门槛后再关门',3); return;
    }
    this.doors=next;
    sounds.push({at:gatePoints[gate],power:21,radius:6});
    this.tell(`${names[gate]}已${next[gate]?'打开':'关闭'}`);
  }
  private lower() {
    // A blocked drop is rejected, not projected through a wall to the nearest room.
    for(const angle of [0,Math.PI/2,-Math.PI/2,Math.PI]) {
      const a=this.yaw+angle;
      const p={x:this.at.x+.88*Math.sin(a),z:this.at.z+.88*Math.cos(a)};
      if(!clinicPass(this.at,p,this.doors) || doors.some(k=>this.doors[k]!==undefined && distance(p,gatePoints[k])<.78) ||
          this.enemies.some(e=>e.hp>0 && distance(p,e.at)<1.6) ||
          this.convoy.people.some(r=>!r.arrived && distance(p,r.at)<.72)) continue;
      this.patient=p; this.carrying=false; this.tell('已放下张伯 · 仍需转移',3); return;
    }
    this.tell('附近没有安全落脚点 · 仍在背负',3);
  }
  private move(input:Input,sounds:Sound[]) {
    this.moving=false;
    const x=input.dx??0,z=input.dz??0,len=Math.hypot(x,z);
    const sprint=!!input.sprint && !this.carrying;
    if(!len) return;
    const speed=(this.carrying?2:sprint?5:3)/hz;
    const dx=x*speed/len,dz=z*speed/len;
    for(const [i,j] of [[dx,dz],[dx,0],[0,dz]]) {
      if(!i && !j) continue;
      const p={x:this.at.x+i,z:this.at.z+j};
      if(!clinicPass(this.at,p,this.doors)) continue;
      const blocked=this.enemies.some(e=>e.hp>0 && distance(p,e.at)<.63 && distance(p,e.at)<distance(this.at,e.at));
      if(blocked) { sounds.push({at:{...this.at},power:28,radius:2}); continue; }
      // Civilians share the same lane. Never push a waiting resident through a wall.
      if(this.convoy.people.some(r=>r.hp && !r.arrived && distance(p,r.at)<Math.min(.68,distance(this.at,r.at)))) {
        this.tell('同行者挡路 · 请绕行或指挥让路',1,24);continue;
      }
      this.at=p; this.moving=true;
      if(!input.aim) this.yaw=Math.atan2(i,j);
      sounds.push({at:p,power:(sprint?25:5)/hz,radius:sprint?9:6});
      // The brace lands on footfall, not once per key press. Repeated tapping cannot silence it.
      if(this.carrying && ++this.pace%14===1) {
        sounds.push({at:p,power:18,radius:5});
        this.lastFootfall=Object.freeze({tick:this.tick,at:Object.freeze({...p})});
      }
      break;
    }
  }
  step(input:Input={}) {
    if(this.end) return;
    const air=this.air;
    if(air) {
      if(air.drop){air.descend(!!input.skipDrop);return;}
      if(air.review) {
        if(input.departure==='cancel'){air.review=false;return;}
        if(input.departure!=='confirm')return;
        air.review=false;
        if(this.carrying || !this.atHatch)return;
      } else if(input.departure)input={};
      if(air.lift) {
        // The cabin is sealed. Neither the rear guard nor a queued passenger can board now.
        this.tick++;
        if(this.tick>=dayLimit){this.convoy.aid.reset();this.end='sunset';return;}
        air.takeOff();
        if(air.clear)this.end='departed';
        return;
      }
      if(input.departure==='confirm')input={departure:'confirm'};
    } else if(input.standDown && this.convoy.enabled) {this.end='standDown';return;}
    this.tick++;
    const sounds:Sound[]=[];
    if(this.notice && this.tick>=this.notice.until) this.notice=undefined;
    if(this.hurt>0) this.hurt--;
    this.move(input,sounds);
    const aim=input.aim??{x:this.at.x+Math.sin(this.yaw)*10,z:this.at.z+Math.cos(this.yaw)*10};
    if(distance(this.at,aim)>.01) this.yaw=heading(this.at,aim);
    // Exploration refers only to the clinic, even when the shop is another indoor space.
    if(clinicLight(this.at)==='inside') this.explored[this.at.z>.8?'lobby':'ward']=true;
    if(this.doors.front && this.visible({x:0,z:4.5})) this.explored.lobby=true;
    if(this.doors.rear && this.visible({x:3,z:-4.5})) this.explored.ward=true;
    if(!this.seen && this.visible(this.patient)) {
      this.explored.ward=true;
      this.seen=true; this.report.met=this.tick;
      this.tell('张伯：“我走不了。你背得动我吗？”',2,108);
    }
    for(const p of this.convoy.people) {
      if(!p.seen && this.visible(p.at)) {
        p.seen=true;
        if(p.id!=='qi')this.explored[p.at.z>.8?'lobby':'ward']=true;
        const detail=p.id==='qi'?'货架后发现一名安保':p.id==='yu'?'前厅发现一名居民':'灯旁有一名医护';
        this.tell(`${p.name} · ${detail}，靠近按 E 接应`,2);
      }
    }
    let handoff=false,review=false;
    if(input.lower && this.carrying) this.lower();
    else if(input.interact) {
      const gate=this.nearDoor;
      const person=this.pendingContact;
      if(this.canRelay) handoff=true;
      else if(this.atHatch)review=true;
      else if(person) this.tell(this.convoy.contact(person,this.tick),3,110);
      else if(this.canLift) {
        this.carrying=true; this.onBed=false; this.report.firstLift||=this.tick;
        this.lastFootfall=undefined;
        this.tell(air?'外骨骼承重 · 仅能用手枪，送到河堤侧门':'外骨骼承重 · 仅能用手枪，往西南街角走',3,96);
      } else if(gate) this.operate(gate,sounds);
      else this.tell(air?'请靠近门、居民或直升机西侧踏板':'请靠近门、伤员或街角接力点');
    }
    if(this.carrying) { this.patient={...this.at}; this.report.stepsCarried++; }
    const send=input.drone??(this.tick===1 && this.approach==='drone'?'north':undefined);
    const recall=!!send && this.drone.phase!=='ready';
    const indoor=clinicLight(this.at,this.doors)==='inside';
    const flight=stepDrone(this.drone,{pilot:this.at,send:send && !recall && !indoor?clinicPoints[send]:undefined,
      recall,apron:!!air,doors:hasShop(this.doors)?this.doors:undefined});
    if(input.departure==='confirm')sounds.push({at:{...apronPoints.step},power:130,radius:25});
    if(flight.sound) sounds.push(flight.sound);
    if(send && indoor && !recall) this.tell('室内无法放飞 · 移至屋外',3);
    else if(flight.message) this.tell(flight.message);
    if(flight.clue) { this.clue=flight.clue; this.clueAt=this.tick; this.tell(flight.clue,2,122); }
    const shot=stepCombat(this.combat,{at:this.at,aim,doors:this.doors,targets:this.enemies,carrying:this.carrying,
      shoot:input.shoot,melee:input.melee,reload:input.reload,swap:input.swap,hurt:this.hurt===8});
    if(shot.message) this.tell(shot.message);
    if(shot.sound) sounds.push(shot.sound);
    if(shot.action) {
      if(shot.action==='melee') this.report.swings++; else this.report.shots++;
      const target=shot.hit===undefined?undefined:this.enemies[shot.hit];
      if(target) { target.hp=Math.max(0,target.hp-shot.damage); target.hit=6; this.report.hits++; }
      let to=target?.at;
      if(!to) {
        to={...this.at};
        for(let t=.25;t<=Math.min(distance(this.at,aim),shot.action==='pistol'?10:16);t+=.25) {
          const p={x:this.at.x+t*Math.sin(this.yaw),z:this.at.z+t*Math.cos(this.yaw)};
          if(!clinicSight(this.at,p,this.doors)) break;
          to=p;
        }
      }
      this.flash={action:shot.action,at:{...this.at},to:{...to},tick:this.tick,hit:!!target};
    }
    const group=this.convoy;
    if(group.enabled) {
      const message=group.advance(this,input.orders??[],sounds);
      if(message)this.tell(message,3);
    }
    const beforePhoto=air && flight.arrived==='porch'?this.enemies.map(e=>({...e.at})):undefined;
    let hurt=false;
    for(const e of this.enemies) {
      const active=group.people.filter(inField);
      const {damage,index}=pursueGroup(e,[this.at,...active.map(p=>p.at)],this.doors,sounds);
      if(e.alert.intent==='chase' && e.hp>0) this.report.firstPursuit||=this.tick;
      if(!damage || index===undefined) continue;
      hurt=true;
      if(index>0) {this.tell(group.wound(active[index-1],damage,this.tick),4,48);continue;}
      const lost=Math.min(this.hp,damage);
      group.recordHit(this.tick,lost);
      this.report.damage+=lost; this.hp=Math.max(0,this.hp-damage);
      this.hurt=9; this.tell(`遭到攻击 · 生命 −${damage}`,4,30);
      if(!this.hp)break;
    }
    if(beforePhoto) {
      this.lastPorch=Object.freeze({tick:this.tick,sight:porchSight(this.drone,this.doors,this.enemies,beforePhoto)});
    }
    if(this.hp===0 || this.tick>=dayLimit) {
      if(air){air.pruneQueue(group.people);group.aid.reset();}
      this.end=this.hp===0?'recall':'sunset';
      if(this.end==='recall')this.carrying=false;
      return;
    }
    if(air && input.departure==='confirm') {
      // Confirmation freezes the manifest that was just reviewed. Nobody can slip in this step.
      group.aid.reset();
      air.takeOff(group.people);this.moving=false;this.notice=undefined;return;
    }
    if(handoff) {
      if(!air || air.board('zhang',this.at,this.doors,this.tick)) {
        group.patientAt=this.tick;this.carrying=false;
        this.tell(air?'张伯已登机 · 按 E 核对名单':'张伯已在街角交接 · 还可折返接应',3);
      } else this.tell('机组正在接人 · 稍后再按 E',3);
    }
    if(group.enabled) {
      const message=group.finishStep(this,hurt);
      if(message)this.tell(message,3);
    }
    if(air) air.review=review;
    else if(group.resolved)this.end='relay';
  }
}
