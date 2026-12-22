import * as T from 'three';
import type { State } from './sim';

type Unit = State['buildings'][number];
type Point = {x: number; y: number};
const ink = 0x213039, steel = 0x64808a, cream = 0xffdf99, rust = 0xbd5033;
const clamp = T.MathUtils.clamp;
const site = (b: Unit) => b.type === 'supply' || b.type === 'rescue';
const height: Record<string, number> = {core:1.52, tower:1.44, wall:.68, lure:1.04, supply:.52, rescue:.73, brute:1.04, runner:.54, walker:.72};

// Temporary playtest geometry. All dimensions are in cells; (x, y, up) maps to Three's (x, up, z).
class Blocks {
  private matrix = new T.Matrix4();
  private color = new T.Color();
  private mesh: T.InstancedMesh;
  private capacity: number;
  private n = 0;

  constructor(private scene: T.Scene, private geometry: T.BoxGeometry, private material: T.Material, capacity: number) {
    this.capacity = capacity;
    this.mesh = this.create();
  }
  private create() {
    const mesh = new T.InstancedMesh(this.geometry, this.material, this.capacity);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }
  box(x: number, y: number, up: number, w: number, d: number, h: number, color: number, yaw = 0) {
    if (this.n === this.capacity) {
      const old = this.mesh;
      this.capacity *= 2;
      this.mesh = this.create();
      this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      this.mesh.setColorAt(0, this.color);
      this.mesh.instanceColor!.array.set(old.instanceColor!.array);
      this.scene.remove(old);
      old.dispose();
    }
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.matrix.set(w*c,0,d*s,x, 0,h,0,up+h/2, -w*s,0,d*c,y, 0,0,0,1);
    this.mesh.setMatrixAt(this.n, this.matrix);
    this.mesh.setColorAt(this.n++, this.color.setHex(color));
  }
  flush() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.n = 0;
  }
  dispose() { this.mesh.dispose(); }
}

function saltBay(batch: Blocks) {
  const box = batch.box.bind(batch);
  let seed = 21;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const pick = (colors: number[]) => colors[Math.floor(rand()*colors.length)];
  // Low tide beyond the seawall, dark banks beyond the buildable rectangle.
  box(8,6,-1,90,90,.56,0x285562);
  box(-5,6,-.64,44.8,56,.52,0x364b40);
  for (let i=0;i<390;i++) {
    box(17.45+rand()*12,rand()*36-12,-.44,.1+rand()*.87,.04+rand()*.09,.01,pick([0x397781,0x508c8c,0x306576]));
  }
  for (let i=-7;i<21;i++) {
    box(17.13,i,-.5,.49,.98,.53,0x626c62);
    box(17.26,i,.03,.13,.97,.04,0x97a294);
    if (i%3===0) {
      box(17.08,i,.03,.23,.23,.24,ink);
      box(17.08,i,.27,.28,.28,.08,0xf0aa49);
    }
  }
  for (const y of [1,10]) {
    for (const dy of [-.25,.25]) {
      box(17.63,y+dy,-.19,1.45,.34,.35,0x556169);
      box(18.29,y+dy,-.43,.4,.39,.65,0x95472f);
      box(17.74,y+dy,-.23,.13,.4,.45,0xc5864a);
    }
  }
  // Mixed pine silhouettes, salt scrub and rock shelves. Keep foreground canopies off the grid.
  for (let i=0;i<920;i++) {
    const x=rand()*27-10.6, y=rand()*29-8;
    if ((x>-1.4 && y>-1.4 && y<14.4) || Math.abs(y-6)<1.28 || Math.abs(x-8)<1.2) continue;
    const r=.32+rand()*.69;
    if (rand()<.35) {
      box(x,y,-.12,.18,.18,r*.85,0x4f4336);
      const base=pick([0x194639,0x235447,0x304e34]);
      box(x,y,r*.42,r,r,r*.53,base,.15);
      box(x,y,r*.95,r*.73,r*.73,r*.47,pick([0x456843,0x337057,0x50815a]),.26);
      box(x,y,r*1.42,r*.41,r*.41,r*.39,0x789053,.15);
    } else box(x,y,-.12,r,r*.8,r*.41,pick([0x59664f,0x354f3a,0x626957,0x748046,0x415e3e]),rand());
  }
  for (const k of [-1,1]) {
    box(8,6+k*10,-.12,1.72,7,.075,0x585953);
    box(8+k*10,6,-.12,3,1.72,.075,0x585953);
  }
  // Containment curb, faded lane paint, cracked paving and sparse tussocks.
  box(8,6,-.26,17.26,13.26,.245,0x3c5045);
  for (let x=0;x<17;x++) for (let y=0;y<13;y++) {
    const road=x===8 || y===6, apron=Math.abs(x-8)<=1 && Math.abs(y-6)<=1;
    const verge=Math.abs(x-8)===1 || Math.abs(y-6)===1;
    const pavement = road || apron;
    const shade = pavement ? pick([0x7e7a69,0x78766b,0x737269]) : verge ? pick([0x858055,0x83825f,0x878255]) : pick([0x697954,0x728052,0x6e7b4f,0x758356,0x748055]);
    box(x,y,-.08,1,1,.08,shade);
    for (let i=0;i<6;i++) {
      const dx=x+rand()*.76-.38,dy=y+rand()*.8-.4;
      box(dx,dy,0,.06+rand()*.16,.04+rand()*.09,.003,pavement?pick([0x68695e,0x928c77]):pick([0x627147,0x879350,0x7a8655]));
    }
    if (!pavement && rand()<.39) {
      const tx=x+rand()*.55-.275, ty=y+rand()*.6-.3;
      for (let j=-1;j<=1;j++) box(tx+j*.056,ty+rand()*.09,0,.047,.055,.063+rand()*.11,j?0x4e673e:0xb3b551);
    }
    if (road && !apron) {
      const along=x===8;
      box(x,y,.004,along ? 0.05:.42,along ? 0.42:.05,.005,0xd3b773);
      for (const k of [-.46,.46]) box(x+(along?k:0),y+(along?0:k),.004,along ? 0.035:.93,along ? 0.93:.035,.005,0xb1aa87);
    }
    if (x===0 || x===16) box(x===0?-.54:16.54,y,0,.085,.89,.035,0xb29962);
    if (y===0 || y===12) box(x,y===0?-.54:12.54,0,.89,.085,.035,0xb29962);
  }
  for (let i=0;i<=17;i++) for (let j=0;j<=13;j++) {
    box(i-.5,j-.5,.012,.052,.052,.008,0xb1b98a);
  }
  // Wrecks on the access roads; these are outside the orderable cells.
  for (const [x,y] of [[-2,5.65],[7.83,-2],[8.8,14.72]]) {
    const side=x<0;
    box(x,y,-.04,side?1.64:.76,side ? 0.76:1.64,.27,ink);
    box(x,y,.19,side?1.75:.82,side ? 0.82:1.75,.25,0x93462f);
    box(x,y,.44,.7,.7,.29,0x283e40);
    box(x,y,.73,.71,.71,.06,0xc38b5e);
  }
  batch.flush();
}

function structure(batch: Blocks, b: Unit, all: Unit[]) {
  const part = (x:number,y:number,z:number,w:number,d:number,h:number,color:number,yaw=0) =>
    batch.box(b.x+x,b.y+y,z,w,d,h,color,yaw);
  const damaged = b.hp < b.max*.42;
  part(0,0,.016,.93,.93,.065,ink);
  switch (b.type) {
    case 'core':
      part(0,0,.08,.91,.86,.66,0xcca56c);
      part(-.13,.44,.08,.41,.045,.55,ink);
      part(-.13,.47,.09,.28,.03,.42,0x52636a);
      part(.24,.46,.41,.22,.05,.19,cream);
      part(0,0,.74,1.08,1,.09,ink);
      part(0,0,.83,1,.94,.15,damaged?0x773a36:rust);
      for (let j=-2;j<=2;j++) part(j*.2,0,.98,.034,.94,.045,0xe88147);
      part(-.22,-.16,1.02,.31,.35,.17,steel);
      for (const dx of [-.3,-.22,-.14]) part(dx,-.16,1.19,.04,.29,.014,ink);
      part(.31,-.3,.98,.17,.17,.53,ink);
      part(.31,-.3,1.31,.18,.18,.11,cream);
      part(.31,-.3,1.51,.22,.22,.05,rust);
      for (const y of [.08,.29]) {
        part(.49,y,.1,.14,.13,.48,steel);
        part(.49,y,.38,.16,.15,.09,cream);
      }
      break;
    case 'wall': {
      const neighbor = (dx:number,dy:number) => all.some(a=>a.type==='wall' && a.x===b.x+dx && a.y===b.y+dy);
      const vertical=neighbor(0,1)||neighbor(0,-1);
      const horizontal=neighbor(1,0)||neighbor(-1,0);
      for (const v of [false,true]) {
        if (v ? !vertical : vertical&&!horizontal) continue;
        for (let j=-2;j<=2;j++) {
          const h = damaged && !j ? .18 : .47+Math.abs(j)*.06;
          part(v?0:j*.2,v?j*.2:0,.08,v ? 0.37:.18,v ? 0.18:.37,h,j%2?0x996138:0xab7746);
          part(v?0:j*.2,v?j*.2:0,h+.08,v ? 0.37:.18,v ? 0.18:.37,.045,0xe2af68);
        }
        part(v ? 0.19:0,v?0:.19,.31,v ? 0.06:1,v?1:.06,.12,ink);
      }
      break;
    }
    case 'tower':
      for (const dx of [-.27,.27]) for (const dy of [-.27,.27]) part(dx,dy,.08,.14,.14,.71,steel);
      part(0,0,.49,.74,.74,.115,ink);
      part(0,0,.79,.89,.87,.14,0x407980);
      part(0,0,.93,.92,.9,.075,cream);
      part(0,0,1.005,.52,.55,.32,ink);
      part(0,0,1.325,.48,.5,.08,0x78baba);
      part(0,0,1.16,.14,1.14,.13,ink,Math.atan2(b.x-8,b.y-6));
      break;
    case 'lure':
      part(0,0,.08,.66,.66,.25,0x984462);
      part(0,0,.33,.17,.17,.58,ink);
      part(0,0,.66,.44,.39,.25,0xd46988);
      for (const k of [-1,1]) part(k*.29,0,.59,.16,.49,.39,0xffac9b);
      part(0,0,.91,.13,.13,.18,cream);
      break;
    case 'rescue':
      for (let j=0;j<4;j++) part(0,0,.08+j*.16,.88-j*.2,.79,.16,j%2?0x3d9888:0x68bea0);
      part(0,.405,.08,.29,.06,.33,ink);
      part(.31,.42,.4,.065,.065,.47,cream);
      part(.18,.42,.72,.25,.04,.15,0xff7a51);
      break;
    case 'supply':
      part(0,0,.08,.83,.67,.4,0xcd8838);
      part(0,0,.48,.87,.72,.08,cream);
      for (const dx of [-.25,.25]) part(dx,0,.08,.1,.74,.5,0x534c3e);
      part(0,.36,.32,.14,.04,.13,ink);
  }
}

function person(batch: Blocks, x: number, y: number, type: string, stride: number, yaw: number) {
  const brute=type==='brute', quick=type==='runner', worker=type==='worker', guard=type==='guard';
  const scale=brute?1.4:quick ? 0.82:1, c=Math.cos(yaw), s=Math.sin(yaw);
  const part=(dx:number,dy:number,z:number,w:number,d:number,h:number,color:number)=>
    batch.box(x+(dx*c+dy*s)*scale,y+(dy*c-dx*s)*scale,z*scale,w*scale,d*scale,h*scale,color,yaw);
  const coat=worker?0xe09538:guard?0x4699ac:quick?0xff822e:brute?0xbb3c3b:0xa44542;
  for (const k of [-1,1]) part(k*.083,k*stride,.015,.11,.16,.22,ink);
  part(0,0,.226,brute ? 0.43:.31,.21,.27,coat);
  part(0,0,.22,.33,.23,.065,ink);
  if (worker || guard) {
    part(0,-.14,.27,.25,.14,.26,0x584736);
    part(0,0,.49,.235,.23,.16,0xf6bf81);
    part(0,0,.65,.28,.27,.105,worker?0xffc036:ink);
    part(0,.04,.619,.32,.32,.06,worker?0xffde64:0x94dfd6);
    if (guard) part(.14,.23,.32,.09,.53,.11,ink);
    else {
      part(.17,.12,.19,.055,.06,.37,0x694025);
      part(.21,.12,.5,.17,.08,.13,steel);
    }
  } else {
    const neck=quick ? 0.41:.50;
    for (const k of [-1,1]) part(k*.2,.15+k*stride,.34,brute ? 0.18:.1,.32,.11,brute?0x897051:0x99a46c);
    part(0,quick ? 0.17:.075,neck,.26,.25,.23,brute?0xce9768:0xc3c988);
    part(0,quick ? 0.302:.207,neck+.08,.23,.035,.069,ink);
    if (quick) part(0,-.18,.41,.2,.26,.085,0xf16b28);
    if (brute) part(0,0,.47,.62,.22,.12,0x693d37);
  }
}

export class View {
  private renderer = new T.WebGLRenderer({antialias:false, alpha:false});
  private camera = new T.OrthographicCamera(-10,10,7,-7,.1,90);
  private scene = new T.Scene();
  private sky = new T.HemisphereLight();
  private sun = new T.DirectionalLight();
  private lamp = new T.PointLight(0xffaa48,0,4.3,1.3);
  private geometry = new T.BoxGeometry();
  private material = new T.MeshLambertMaterial();
  private land = new Blocks(this.scene,this.geometry,this.material,4096);
  private actors = new Blocks(this.scene,this.geometry,this.material,512);
  private overlay = document.createElement('canvas');
  private ctx = this.overlay.getContext('2d')!;
  private abort = new AbortController();
  private width = 0;
  private height = 0;
  private dpr = 0;
  private zoom = 1;
  private unit = 1;
  private panX = 0;
  private panY = 0;
  private pointer?: Point;
  private drag?: Point & {id:number; moved:boolean; px:number; py:number; button:number};
  private labels: (Point & {b:Unit; half:number})[] = [];
  private tool = '';
  private snapshot?: State;
  private dirty = true;
  private cameraChanged = true;
  private lastFrame = '';
  private right = new T.Vector3();
  private up = new T.Vector3();

  constructor(private host: HTMLElement, private onCell: (x:number,y:number)=>void) {
    const canvas = this.renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:crosshair;image-rendering:pixelated';
    canvas.setAttribute('aria-label','盐湾泵站战场，点击下令，拖动平移，滚轮缩放，Home 复位');
    this.overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    this.host.replaceChildren(canvas,this.overlay);
    this.camera.position.set(16,26.4,32);
    this.camera.lookAt(8,.4,6);
    this.camera.updateMatrixWorld();
    this.right.setFromMatrixColumn(this.camera.matrixWorld,0);
    this.up.setFromMatrixColumn(this.camera.matrixWorld,1);
    this.sun.position.set(1,13,11);
    this.sun.target.position.set(8,0,6);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.2,far:36});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(1024,1024);
    this.sun.shadow.normalBias=.022;
    this.sun.shadow.bias=-.00035;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.BasicShadowMap;
    this.lamp.position.set(8,1.42,6.92);
    this.scene.add(this.sun,this.sun.target,this.sky,this.lamp);
    this.scene.background=new T.Color(0x173641);
    saltBay(this.land);
    this.resize();
    this.controls(canvas);
  }

  private resize() {
    const w=this.host.clientWidth,h=this.host.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if (!w || !h) return false;
    if (this.width!==w || this.height!==h || this.dpr!==dpr) {
      this.width=w; this.height=h; this.dpr=dpr;
      this.renderer.setSize(w,h,false);
      this.overlay.width=Math.round(w*dpr); this.overlay.height=Math.round(h*dpr);
      this.ctx.setTransform(dpr,0,0,dpr,0,0);
      this.frameCamera();
    }
    return true;
  }

  private frameCamera() {
    const r=this.right,u=this.up;
    const width=17*Math.abs(r.x)+13*Math.abs(r.z)+.78;
    const height=17*Math.abs(u.x)+13*Math.abs(u.z)+1.64;
    const fit=Math.min(this.width/width,this.height/height);
    this.unit=fit*this.zoom;
    const dx=(this.zoom-1)*width*fit/2,dy=(this.zoom-1)*height*fit/2;
    this.panX=clamp(this.panX,-dx,dx); this.panY=clamp(this.panY,-dy,dy);
    const cam=this.camera;
    cam.left=(-this.width/2-this.panX)/this.unit;
    cam.right=cam.left+this.width/this.unit;
    cam.top=(this.height/2+this.panY)/this.unit;
    cam.bottom=cam.top-this.height/this.unit;
    cam.updateProjectionMatrix();
    this.dirty=this.cameraChanged=true;
  }

  // Screen annotation and picking use the same orthonormal camera basis as the mesh pass.
  private project(x:number,y:number,z=0): Point {
    const r=this.right,u=this.up;
    return {x:this.width/2+this.panX+this.unit*((x-8)*r.x+(y-6)*r.z),
      y:this.height/2+this.panY-this.unit*((x-8)*u.x+(y-6)*u.z+(z-.4)*u.y)};
  }
  private pick(p:Point): Point | undefined {
    const r=this.right,u=this.up, origin=this.project(8,6);
    const a=(p.x-origin.x)/this.unit, b=(origin.y-p.y)/this.unit;
    const det=r.x*u.z-r.z*u.x;
    const x=Math.round(8+(a*u.z-r.z*b)/det), y=Math.round(6+(r.x*b-a*u.x)/det);
    const s=this.snapshot;
    if (s && (this.tool==='search' || this.tool==='repair' || this.tool==='focus')) {
      for (const label of this.labels) {
        if (this.tool==='search' && site(label.b) && Math.abs(label.x-p.x)<=label.half && Math.abs(label.y-p.y)<=11) return label.b;
      }
      let best: Point | undefined, score=.53;
      for (const obj of this.tool==='focus'?s.enemies:s.buildings) {
        if (this.tool!=='focus' && (this.tool==='search')!==site(obj)) continue;
        if (obj.x===x && obj.y===y) return obj;
        const q=this.project(obj.x,obj.y,(height[obj.type] ?? 0.7)*.58);
        const d=Math.hypot(q.x-p.x,(q.y-p.y)*.8)/this.unit;
        if (d<score) { best={x:Math.round(obj.x),y:Math.round(obj.y)}; score=d; }
      }
      if (best) return best;
    }
    if (x>=0 && x<=16 && y>=0 && y<=12) return {x,y};
  }

  private controls(canvas: HTMLCanvasElement) {
    const signal=this.abort.signal;
    const point=(e:MouseEvent):Point=>({x:e.offsetX,y:e.offsetY});
    const reset=()=>{ this.zoom=1; this.frameCamera(); };
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      const p=this.pointer=point(e), old=this.zoom;
      this.zoom=clamp(old*Math.exp(-e.deltaY*(e.deltaMode===0 ? 0.0016:.045)),1,3.2);
      this.panX+=(p.x-this.width/2-this.panX)*(1-this.zoom/old);
      this.panY+=(p.y-this.height/2-this.panY)*(1-this.zoom/old);
      this.frameCamera();
    },{passive:false,signal});
    canvas.addEventListener('pointerdown',e=>{
      if (!e.isPrimary || this.drag) return;
      canvas.setPointerCapture(e.pointerId);
      this.pointer=point(e);
      this.drag={...this.pointer, id:e.pointerId, moved:false, px:this.panX,py:this.panY,button:e.button};
      this.dirty=true;
    },{signal});
    canvas.addEventListener('pointermove',e=>{
      if (!e.isPrimary) return;
      this.pointer=point(e); this.dirty=true;
      const d=this.drag;
      if (!d || d.id!==e.pointerId) return;
      const dx=this.pointer.x-d.x, dy=this.pointer.y-d.y;
      if (Math.hypot(dx,dy)>5 || d.moved) {
        d.moved=true; canvas.style.cursor='grabbing';
        this.panX=d.px+dx; this.panY=d.py+dy; this.frameCamera();
      }
    },{signal});
    canvas.addEventListener('pointerup',e=>{
      const d=this.drag;
      if (!d || d.id!==e.pointerId) return;
      this.drag=undefined; this.dirty=true; canvas.style.cursor='crosshair';
      if (e.pointerType==='touch') this.pointer=undefined;
      if (d.moved) return;
      if (d.button===1) reset();
      if (d.button===0) {
        const pos=this.pick(point(e));
        if (pos) this.onCell(pos.x,pos.y);
      }
    },{signal});
    canvas.addEventListener('pointerleave',()=>{this.pointer=undefined;this.dirty=true;},{signal});
    canvas.addEventListener('lostpointercapture',()=>{this.drag=undefined;canvas.style.cursor='crosshair';this.dirty=true;},{signal});
    canvas.addEventListener('contextmenu',e=>e.preventDefault(),{signal});
    window.addEventListener('keydown',e=>{if (e.code==='Home' && !document.querySelector('dialog[open]')) reset();},{signal});
  }

  private lighting(s:State) {
    const night=s.phase==='night'||s.phase==='lost';
    const dusk=s.phase==='day'?clamp(1-s.time/10,0,1):0;
    this.sky.color.setHex(night?0x96baff:0xeaf6ff).lerp(new T.Color(0xb9a0c4),dusk);
    this.sky.groundColor.setHex(night?0x606088:0xdab695);
    this.sky.intensity=night?1.23:1.86-dusk*.65;
    this.sun.color.setHex(night?0x91c7ff:0xffe5b2).lerp(new T.Color(0xff8f52),dusk);
    this.sun.intensity=night?1.34:2.18-dusk*.53;
    this.lamp.intensity=night?11:.55+6*dusk;
  }

  private pieces(s: State, night:boolean) {
    for (const b of s.buildings) structure(this.actors,b,s.buildings);
    // Decorative crew remain near the pump; avoid placing them inside player fortifications.
    const positions=[[.88,.9],[-.91,.76],[1.1,-.5],[-.9,-.75],[.02,1.35],[-1.5,.3],[1.66,.13],[-1.5,1.38],[1.7,1.39],[-.35,-1.6]];
    let n=0;
    for (const [dx,dy] of positions) {
      const x=8+dx,y=6+dy;
      if (s.buildings.some(b=>Math.abs(b.x-x)<.68 && Math.abs(b.y-y)<.68)) continue;
      if (n>=s.guards+(night?0:s.workers)) break;
      const guard=n++<s.guards;
      person(this.actors,x,y,guard?'guard':'worker',.024,Math.atan2(dx,dy));
    }
    for (const e of s.enemies) {
      const gait=Math.sin(s.time*(e.type==='runner'?13:8)+e.id)*.095;
      person(this.actors,e.x,e.y,e.type,gait,Math.atan2(8-e.x,6-e.y));
    }
    this.actors.flush();
  }

  private grid(s:State) {
    const ctx=this.ctx, building=['tower','wall','lure'].includes(this.tool);
    if (building) {
      ctx.beginPath();
      for (let i=0;i<=17;i++) {
        const a=this.project(i-.5,-.5), b=this.project(i-.5,12.5);
        ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y);
      }
      for (let j=0;j<=13;j++) {
        const a=this.project(-.5,j-.5), b=this.project(16.5,j-.5);
        ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y);
      }
      ctx.strokeStyle='rgba(232,255,224,.23)'; ctx.lineWidth=1; ctx.stroke();
    }
    const pos=this.pointer && !(this.drag && this.drag.moved) && this.pick(this.pointer);
    if (!pos) return;
    const {x,y}=pos;
    const occupied=s.buildings.some(b=>b.x===x && b.y===y);
    const color=this.tool==='focus' || (building && occupied)?'#ff8462':'#9fffe0';
    ctx.beginPath();
    for (const [dx,dy] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]) {
      const p=this.project(x+dx,y+dy); ctx.lineTo(p.x,p.y);
    }
    ctx.closePath(); ctx.fillStyle=color+'42'; ctx.fill();
    ctx.strokeStyle=color; ctx.lineWidth=2; ctx.stroke();
  }

  private glow(x:number,y:number,r:number,color:string) {
    const ctx=this.ctx, g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color+'b8'); g.addColorStop(.32,color+'4c'); g.addColorStop(1,color+'00');
    ctx.fillStyle=g; ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  private markers(s:State, night:boolean) {
    const ctx=this.ctx,k=this.unit;
    this.labels.length=0;
    const vignette=ctx.createRadialGradient(this.width/2,this.height/2,0,this.width/2,this.height/2,Math.hypot(this.width,this.height)*.53);
    vignette.addColorStop(.52,'#00152100'); vignette.addColorStop(1,night?'#020d20ba':'#03202e94');
    ctx.fillStyle=vignette; ctx.fillRect(0,0,this.width,this.height);
    for (const b of s.buildings) {
      const p=this.project(b.x,b.y,height[b.type]);
      if (b.type==='lure') {
        this.glow(p.x,p.y,k*.42,'#ff4788');
        ctx.strokeStyle='#ffafc9'; ctx.lineWidth=1.6;
        for (const a of [0,Math.PI]) for (const r of [.29,.42]) {
          ctx.beginPath();ctx.arc(p.x,p.y,r*k,a-.69,a+.69);ctx.stroke();
        }
      }
      if (night && b.type==='tower') this.glow(p.x,p.y,k*.7,'#ffcb68');
      if (night && b.type==='core') {
        const l=this.project(b.x+.24,b.y+.46,.51);
        this.glow(l.x,l.y,k*.99,'#ffbd4f');
      }
      if (!site(b) || night || this.tool!=='search') continue;
      const label=b.type==='rescue'?'救援':'补给';
      const color=b.type==='rescue'?'#85f6d1':'#ffcc79';
      const y=Math.round(p.y-16),x=Math.round(p.x);
      ctx.font=`bold ${clamp(Math.round(k*.32),11,14)}px system-ui,sans-serif`;
      const half=Math.ceil(ctx.measureText(label).width/2)+6;
      this.labels.push({x,y,b,half});
      ctx.fillStyle='#102029ed'; ctx.fillRect(x-half,y-10,half*2,20);
      ctx.fillStyle=color; ctx.fillRect(x-half,y-10,half*2,2);
      ctx.beginPath();ctx.moveTo(x-4,y+10);ctx.lineTo(x+4,y+10);ctx.lineTo(x,y+14);ctx.fill();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x,y+1);
    }
    for (const e of s.enemies) {
      const p=this.project(e.x,e.y,height[e.type]*.76);
      this.glow(p.x,p.y,k*.22,'#ff4128');
      if (s.focusId===e.id) {
        ctx.beginPath(); ctx.arc(p.x,p.y,.49*k,0,2*Math.PI);
        ctx.strokeStyle='#ff835e';ctx.lineWidth=2;ctx.stroke();
      }
    }
    for (const shot of s.shots) {
      const a=this.project(shot.x,shot.y,1.13), b=this.project(shot.tx,shot.ty,.42);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      ctx.lineWidth=3;ctx.strokeStyle='#ff8b2855';ctx.stroke();
      ctx.lineWidth=1.4;ctx.strokeStyle=shot.life>.1?'#fffcd6':'#ffc356';ctx.stroke();
      this.glow(b.x,b.y,.32*k,'#ffa23c');
    }
    const bar=(b:Unit,enemy:boolean)=>{
      if (b.hp>=b.max && b.type!=='core' && b.type!=='brute' && b.id!==s.focusId) return;
      const p=this.project(b.x,b.y,height[b.type]);
      const w=clamp(Math.round(k*(enemy ? 0.55:.86)),15,66), x=Math.round(p.x-w/2), y=Math.round(p.y)-8;
      ctx.fillStyle='#142129';ctx.fillRect(x-1,y-1,w+2,5);
      ctx.fillStyle=enemy?'#ff7959':b.hp<b.max*.4?'#ffbc60':'#7beed0';ctx.fillRect(x,y,Math.round(w*b.hp/b.max),3);
    };
    for (const b of s.buildings) bar(b,false);
    for (const e of s.enemies) bar(e,true);
    this.grid(s);
  }

  draw(s:any,tool:string):void {
    if (!this.resize()) return;
    const state:State=s;
    // The simulation ticks at a lower frequency than UI frames. Commands may mutate it while paused.
    const frame=[state.phase,state.day,state.time,state.workers,state.guards,state.focusId,
      ...state.buildings.map(b=>`${b.id}:${b.type}:${b.x}:${b.y}:${b.hp}`),
      ...state.enemies.map(e=>`${e.id}:${e.x}:${e.y}:${e.hp}`),
      ...state.shots.map(p=>`${p.x}:${p.y}:${p.tx}:${p.ty}:${p.life}`)].join('|');
    const changed=frame!==this.lastFrame || state!==this.snapshot;
    if (!this.dirty && !changed && this.tool===tool) return;
    this.snapshot=state; this.tool=tool; this.lastFrame=frame;
    const night=state.phase==='night' || state.phase==='lost';
    if (changed) {
      this.lighting(state);
      this.pieces(state,night);
    }
    if (changed || this.cameraChanged) this.renderer.render(this.scene,this.camera);
    this.cameraChanged=false;
    this.ctx.clearRect(0,0,this.width,this.height);
    this.markers(state,night);
    this.dirty=false;
  }

  dispose():void {
    this.abort.abort();
    this.sun.shadow.dispose();
    this.land.dispose(); this.actors.dispose();
    this.geometry.dispose(); this.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove(); this.overlay.remove();
  }
}
