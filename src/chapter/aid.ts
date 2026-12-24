import {clinicPass,type Doors,type Point} from './clinic';
import {distance} from './pursuit';
import {operation} from './mission';

export const careTicks=operation.hz*1.5;
export type Care={candidate:'yu'|'hero';amount:number};

// One kit is consumed only after uninterrupted bedside contact. Being within the
// same radius across a wall, aboard the frame, down or at the relay is not contact.
type Body={at:Point;hp:number;moving:boolean};
type Helper=Body & {joined:boolean;arrived:boolean;evading:boolean};
export class Aid {
  packs=2;
  ticks=0;
  treated=0;
  target?:Care['candidate'];
  reset() {this.ticks=0;this.target=undefined;}
  step(medic:Helper,other:Helper,hero:Body,doors:Doors,interrupted:boolean):Care|undefined {
    const ready=(p:Helper)=>p.joined && p.hp>0 && !p.arrived && !p.evading;
    const inReach=(p:Body,max:number)=>p.hp>0 && p.hp<max && !p.moving &&
      distance(medic.at,p.at)<=1.6 && clinicPass(medic.at,p.at,doors,.15);
    if(interrupted || !this.packs || !ready(medic) || medic.moving) {this.reset();return;}
    const candidate=ready(other) && inReach(other,80)?'yu':inReach(hero,120)?'hero':undefined;
    if(candidate!==this.target) this.reset();
    this.target=candidate;
    if(!candidate || ++this.ticks<careTicks) return;
    const body=candidate==='yu'?other:hero;
    const amount=Math.min(24,(candidate==='yu'?80:120)-body.hp);
    body.hp+=amount;this.treated+=amount;this.packs--;this.reset();
    return {candidate,amount};
  }
}
