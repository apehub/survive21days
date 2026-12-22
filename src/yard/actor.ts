import * as T from 'three';
import { type Cell, type Worker } from '../rts/haul';
import { world, stain, type Kit } from './field';

export function halo(radius:number, color:number, width=.042) {
  const o=new T.Mesh(new T.RingGeometry(radius-width,radius,64),new T.MeshBasicMaterial({color,transparent:true,opacity:.92,depthWrite:false}));
  o.rotation.x=-Math.PI/2;o.position.y=.043;o.renderOrder=3;return o;
}
const ease=(v:number)=>v*v*(3-2*v);
const ramp=(value:number,start:number,end:number)=>ease(T.MathUtils.clamp((value-start)/(end-start),0,1));
export class Actor {
  readonly root=new T.Group();
  readonly model:T.Group;
  readonly ring=halo(.66,0x9dfbe0,.056);
  readonly beam=new T.PointLight(0xffcd77,0,3.6,1.65);
  private nodes:Record<string,T.Object3D>={};
  private from:T.Vector3;
  private to:T.Vector3;
  private facing=.54;
  private before=.54;
  private phase=0;
  private walk=false;
  private chop=false;
  private drop=false;
  private cargo=0;
  private baseLoad=0;
  private foot=0;
  constructor(kit:Kit,soft:T.Texture,readonly id:number,worker:Worker) {
    this.from=this.to=world(worker);
    this.model=kit.worker.clone();
    this.root.position.copy(this.to);
    this.root.add(this.ring,stain(soft,1.47,1.13,.75),this.model);
    for(const key of ['head','armL','armR','axe','hipL','hipR','spine','log1','log2','log3','log4']) {
      const ob=this.model.getObjectByName(key);if(!ob) throw Error(`缺少动作节点 ${key}`);
      this.nodes[key]=ob;
    }
    this.model.scale.setScalar(1.09);
    this.beam.position.set(.11,1.72,.85);this.model.add(this.beam);
  }
  advance(worker:Worker,target?:Cell) {
    this.from=this.to.clone();this.to=world(worker);
    this.before=this.facing;
    this.baseLoad=this.cargo;this.cargo=worker.load;
    this.chop=worker.state==='harvesting';this.drop=worker.state==='unloading';
    this.walk=this.from.distanceTo(this.to)>.01;
    const face=this.walk?this.to:target?world(target):null;
    if(face&&(this.walk||this.chop||this.drop)) this.facing=Math.atan2(face.x-this.from.x,face.z-this.from.z);
    if(this.walk) this.foot++;
    this.phase=0;
  }
  pose(t:number,time:number,night:number,selected:boolean) {
    this.phase=t;
    const bones=this.nodes;
    const swing=this.chop?Math.sin(Math.PI*ramp(t,0,.96)):0;
    const raise=this.chop?ramp(t,0,.36)-ramp(t,.36,.68):0;
    const impact=this.chop?ramp(t,.38,.67)-ramp(t,.7,.99):0;
    const unload=this.drop?Math.sin(t*Math.PI):0;
    const gait=this.walk?Math.sin((this.foot+t)*2*Math.PI):0;
    const tilt=this.cargo>0 && this.walk ? .21 : 0;
    const angle=this.facing-this.before;
    this.root.position.lerpVectors(this.from,this.to,t);
    this.model.rotation.y=this.before+Math.atan2(Math.sin(angle),Math.cos(angle))*ramp(t,0,.36);
    this.model.position.y=.03*Math.abs(gait)-.025*impact;
    // Lean towards the cut without moving the logical unit into the trunk.
    this.model.position.x=Math.sin(this.facing)*impact*.27;
    this.model.position.z=Math.cos(this.facing)*impact*.27;
    bones.spine.rotation.set(.02+.025*Math.sin(time*2.6+this.id)+tilt-.22*raise+.45*impact+.39*unload,.08*gait+.25*impact,.048*gait);
    bones.head.rotation.set(-tilt*.61-.16*impact,.11*Math.sin(time*1.7+this.id)*Number(!this.chop),0);
    bones.hipR.rotation.x=gait*.56;bones.hipL.rotation.x=-gait*.56;
    bones.armR.rotation.x=-.31*gait-.12-1.48*raise-.86*impact-.25*unload;
    bones.armL.rotation.x=.31*gait-.36*swing-.83*unload;
    bones.armR.rotation.z=-.075-.11*raise+.18*impact;
    bones.axe.rotation.x=.66+tilt*.65-1.04*raise-.41*impact;
    bones.axe.rotation.y=.058+impact*.097;
    for(let i=1;i<=4;i++) bones['log'+i].visible=i<=this.shownLoad;
    this.beam.intensity=night*2.4;this.ring.visible=selected;
  }
  get shownLoad() { return this.chop&&this.phase<.66?this.baseLoad:this.cargo; }
  get striking() { return this.chop && this.phase>=.64 && this.phase<.97; }
  get walking() { return this.walk; }
}
