import {apronPoints as pad,clinicPass,clinicSight,type Doors,type Point} from './clinic';
import {operation} from './mission';
import {distance} from './pursuit';
import {occupies,type Resident,type ResidentId} from './escort';

export const duration=3*operation.hz;
// The step centre is closer to the hull than one body radius. Approach it from the west.
const approach={x:pad.step.x-.2,z:pad.step.z};
export function onStep(at:Point,doors:Doors) {
  return !!doors.apron && distance(at,pad.step)<=.43 && clinicPass(at,at,doors) && clinicSight(at,pad.step,doors);
}

type Passenger=ResidentId|'zhang';
type Ticket=Readonly<{id:Passenger;tick:number}>;
export class Airlift {
  drop=duration;
  review=false;
  lift=0;
  private readonly tickets:Ticket[]=[];
  private queue:ResidentId[]=[];
  get boarded():readonly Ticket[]{return this.tickets;}
  get clear(){return this.lift===duration;}
  get evacuated(){return this.clear?this.tickets.length:0;}
  get passengerCount(){return this.tickets.length;}
  get ready(){return !this.lift && !this.drop && !this.review;}
  get waiting(){return this.queue.length;}
  queued(id:ResidentId){return !this.lift && this.queue.includes(id);}
  get leader(){return this.queue[0];}
  get seats(){return 6;}
  descend(skip:boolean){this.drop=skip?0:Math.max(0,this.drop-1);}
  canBoard(tick:number) {
    const last=this.tickets.at(-1);
    return this.ready && this.tickets.length<this.seats && (!last || tick-last.tick>=9);
  }
  board(id:Passenger,at:Point,doors:Doors,tick:number) {
    if(!this.canBoard(tick) || !onStep(at,doors) || this.tickets.some(t=>t.id===id))return false;
    if(id!=='zhang' && this.leader!==id)return false;
    this.tickets.push({id,tick});this.queue=this.queue.filter(p=>p!==id);
    return true;
  }
  // Reissuing a valid order can recall somebody who is still outside the cabin.
  release(ids:readonly ResidentId[]) {this.queue=this.queue.filter(id=>!ids.includes(id));}
  pruneQueue(people:readonly Resident[]) {
    const active=people.filter(r=>r.hp>0 && r.joined && !r.arrived);
    this.queue=this.queue.filter(id=>active.some(p=>p.id===id));
    return active;
  }
  lineUp(people:Resident[],hero:Point) {
    const active=this.pruneQueue(people);
    for(const p of active) {
      if(this.queue.includes(p.id) || distance(p.at,pad.rally)>1.34)continue;
      const requested=p.order==='move' && p.to && distance(p.to,pad.rally)<1.1;
      if(requested || (p.order==='follow' && distance(hero,pad.step)<1.1))this.queue.push(p.id);
    }
    this.queue.forEach((id,i)=>{
      const p=active.find(p=>p.id===id)!;
      const to=i?{x:approach.x-.96*i,z:approach.z}:approach;
      if(p.order!=='move' || !p.to || distance(p.to,to)>.001) {
        p.route=undefined;p.slot=undefined;p.to={...to};p.order='move';
      }
    });
  }
  describe(people:Resident[],hero:Point) {
    for(const p of people) {
      const index=this.queue.indexOf(p.id);
      if(index<0 || p.evading || p.hp<=0 || p.arrived)continue;
      if(index)p.status='等候登机';
      else if(!p.moving && occupies(hero,approach))p.status='受阻 · 请让出踏板';
      else if(!p.status.includes('受阻'))p.status='走向侧门';
    }
  }
  // Only the field simulation calls this after handling lethal hits and the daylight cutoff.
  takeOff(people:readonly Resident[]=[]) {
    if(this.queue.length) {
      for(const p of people) {
        if(this.queued(p.id) && p.hp>0 && !p.arrived && !p.evading)p.status='未登机';
      }
      this.queue.length=0;
    }
    this.review=false;this.lift=Math.min(duration,this.lift+1);
  }
}
