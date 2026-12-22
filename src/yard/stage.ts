import * as T from 'three';
import { type Cell, type Tree, HEIGHT } from '../rts/haul';
import { Actor, halo } from './actor';
import { cellAt, landscape, shadeTexture, stain, world, type Kit, GRID } from './field';
import { Shift, equal, wallColumn } from './session';

const { lerp,clamp }=T.MathUtils;
const up=new T.Vector3(0,1,0);
const floor=new T.Plane(up,0);
const day=new T.Color(0xffe3b2),moon=new T.Color(0x99c6ff);
const sky=new T.Color(0xfff1d9),nightSky=new T.Color(0x89b3ec);
const dusk=new T.Color(0x615140),dark=new T.Color(0x293355);
const warm=new T.Color(0xffcf79);

export class Stage {
  scene=new T.Scene();
  camera=new T.OrthographicCamera(-10,10,6,-6,.1,100);
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
  actors:Actor[]=[];
  trees:{base:T.Group,leaf:T.Group,cut:T.Group,tree:Tree,ring:T.Mesh}[]=[];
  private soft=shadeTexture();
  private live=new T.Group();
  private sun=new T.DirectionalLight();
  private hemi=new T.HemisphereLight();
  private lamp=new T.PointLight(warm,0,7.9,1.65);
  private glow:T.Sprite;
  private extras=new T.Group();
  private depot:T.Group;
  private ray=new T.Raycaster();
  private ping=halo(.57,0xffcb6a,.068);
  private pingAge=10;
  private w=1;
  private h=1;
  private origin=new T.Vector3(-.32,.72,0);
  private pitch=.715;
  private yaw=.36;
  private zoom=1;
  private palette=-1;
  private focus=0;
  night=0;
  dark=false;
  constructor(private kit:Kit, host:HTMLElement) {
    const r=this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio,1.75));
    r.shadowMap.enabled=true;
    r.shadowMap.type=T.PCFSoftShadowMap;
    host.replaceChildren(r.domElement);
    this.scene.background=new T.Color(0x222e31);
    this.depot=landscape(this.scene,kit,this.soft);
    this.sun.position.set(-7,12,6);
    this.sun.castShadow=true;
    Object.assign(this.sun.shadow.camera,{left:-15,right:15,top:14,bottom:-14,far:46,near:.1});
    this.sun.shadow.mapSize.set(2048,2048);
    this.sun.shadow.bias=-.00022;this.sun.shadow.normalBias=.024;this.sun.shadow.radius=2;
    this.lamp.position.set(-5.79,2.04,.02);
    this.glow=new T.Sprite(new T.SpriteMaterial({map:this.soft,color:0xffac46,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    this.glow.position.set(-6.25,2.094,.01);this.glow.scale.setScalar(1.48);
    for(let y=0;y<HEIGHT;y++) if(y<3||y>5) {
      const extra=kit.barrier.clone();extra.rotation.y=Math.PI/2;
      extra.position.copy(world(wallColumn(y)));extra.position.z+=y<3?.21:-.21;
      extra.scale.x=GRID/1.8;this.extras.add(extra);
    }
    this.scene.add(this.hemi,this.sun,this.lamp,this.glow,this.extras,this.live,this.ping);
    this.ping.visible=false;
    this.resize();
  }
  reset(shift:Shift) {
    // Geometry and materials in loaded models are shared between all instances.
    this.live.traverse(child=>{
      if(!(child instanceof T.Mesh)||child.material.name==='Yard_canvas') return;
      if(child.geometry instanceof T.RingGeometry) child.geometry.dispose();
      if(child.material instanceof T.MeshBasicMaterial) child.material.dispose();
    });
    this.live.clear();this.ping.visible=false;this.extras.visible=false;
    this.actors=shift.sim.workers.map(w=>{
      const actor=new Actor(this.kit,this.soft,w.id,w);
      this.live.add(actor.root);return actor;
    });
    this.trees=shift.sim.trees.map((tree,i)=>{
      const base=new T.Group(), leaf=this.kit.alder.clone(),cut=this.kit.stump.clone();
      const ring=halo(.88,0xffcc69,.035);base.position.copy(world(tree));
      base.rotation.y=i*1.58;
      base.add(leaf,cut,stain(this.soft,2.6,2,.72),ring);this.live.add(base);
      return {base,leaf,cut,tree,ring};
    });
    this.home();
  }
  resize() {
    this.w=innerWidth;this.h=innerHeight;this.renderer.setSize(this.w,this.h);
    this.look();
  }
  private look() {
    const a=this.w/this.h;
    const extent=Math.max(6.38,11.3/a)/this.zoom;
    Object.assign(this.camera,{left:-extent*a,right:extent*a,top:extent,bottom:-extent});
    const p=this.camera.position;
    p.set(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch));
    p.multiplyScalar(32).add(this.origin);
    this.camera.lookAt(this.origin);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
  }
  home() {
    this.focus=0;this.zoom=1;this.pitch=.715;this.yaw=.36;
    this.origin.set(-.32,.69,0);this.look();
  }
  follow(id:number) {
    if(this.focus===id){ this.home();return; }
    this.focus=id;this.zoom=Math.max(2.72,5.85/(this.w/this.h));this.pitch=.39;
    this.yaw=.63;this.look();
  }
  get following(){return this.focus;}
  rotate(x:number,y=0) {
    this.yaw+=x;this.pitch=clamp(this.pitch+y,.25,1.32);this.look();
  }
  private floorPoint(x:number,y:number) {
    this.ray.setFromCamera(new T.Vector2(x/this.w*2-1,1-y/this.h*2),this.camera);
    return this.ray.ray.intersectPlane(floor,new T.Vector3())??this.origin.clone();
  }
  scale(x:number,y:number,delta:number) {
    const pt=this.floorPoint(x,y);
    this.zoom=clamp(this.zoom*Math.exp(-delta*.0013),.8,Math.max(6,9*this.h/this.w));
    this.look(); if(!this.focus) this.pan(x,y,pt);
  }
  pan(x:number,y:number,pt:T.Vector3) {
    this.focus=0;this.origin.add(pt.clone().sub(this.floorPoint(x,y)));
    this.origin.x=clamp(this.origin.x,-8,9);this.origin.z=clamp(this.origin.z,-8,6.7);this.look();
  }
  anchor(x:number,y:number){return this.floorPoint(x,y);}
  project(v:T.Vector3) {
    const p=v.clone().project(this.camera);return {x:(p.x+1)*this.w/2,y:(1-p.y)*this.h/2};
  }
  pick(x:number,y:number) {
    const cell=cellAt(this.floorPoint(x,y));
    const worker=this.actors.map(a=>{
      const bottom=this.project(a.root.position),top=this.project(a.root.position.clone().setY(2.01));
      const delta=Math.hypot(x-bottom.x,y-clamp(y,top.y,bottom.y));
      return {id:a.id,dist:delta};
    }).sort((a,b)=>a.dist-b.dist)[0];
    const id=worker && worker.dist<Math.max(14,.49*this.w/(this.camera.right-this.camera.left))?worker.id:0;
    for(const t of this.trees) if(this.ray.intersectObject(t.leaf.visible?t.leaf:t.cut,true).length) return {cell:t.tree,id};
    if(this.ray.intersectObject(this.depot,true).length) return {cell:{x:1,y:4},id};
    return {cell,id};
  }
  mark(c:Cell) {
    this.ping.position.copy(world(c)).setY(.057);this.ping.visible=true;this.pingAge=0;
  }
  tick(shift:Shift) {
    shift.sim.workers.forEach((worker,i)=>this.actors[i].advance(worker,shift.sim.target(worker.id)));
  }
  private light() {
    const k=this.night;if(this.palette===k)return;this.palette=k;
    this.sun.intensity=lerp(2.3,1.16,k);this.sun.color.copy(day).lerp(moon,k);
    this.hemi.intensity=lerp(1.84,1.17,k);this.hemi.color.copy(sky).lerp(nightSky,k);
    this.hemi.groundColor.copy(dusk).lerp(dark,k);
    this.lamp.intensity=lerp(1.8,24,k);this.glow.material.opacity=.15+k*.65;
  }
  draw(shift:Shift,alpha:number,time:number,dt:number) {
    this.night=clamp(this.night+(this.dark?1:-1)*dt*1.8,0,1);this.light();
    this.extras.visible=shift.closed;
    for(const actor of this.actors) {
      actor.pose(alpha,time,this.night,shift.selected.has(actor.id));
      if(this.focus===actor.id) {
        this.origin.copy(actor.root.position).setY(1.02);this.look();
      }
    }
    for(const t of this.trees) {
      const assigned=this.actors.filter(a=>equal(shift.sim.target(a.id)??{x:-1,y:-1},t.tree));
      const falling=assigned.some(a=>a.shownLoad<shift.sim.workers[a.id-1].load);
      t.leaf.visible=t.tree.wood>0||falling;t.cut.visible=!t.leaf.visible;
      t.ring.visible=t.leaf.visible&&assigned.some(a=>shift.selected.has(a.id));
      t.leaf.rotation.z=assigned.some(a=>a.striking)?Math.sin(alpha*42)*.028:0;
    }
    if(this.ping.visible){this.pingAge+=dt;this.ping.scale.setScalar(1+this.pingAge*.45);this.ping.material.opacity=1-this.pingAge;this.ping.visible=this.pingAge<1;}
    this.renderer.render(this.scene,this.camera);
  }
}
