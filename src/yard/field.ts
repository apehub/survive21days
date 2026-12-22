import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Cell } from '../rts/haul';

const ids = ['worker','depot','barrier','alder','stump','verge','stone'] as const;
export type Asset = typeof ids[number];
export type Kit = Record<Asset,T.Group>;
export async function loadKit(): Promise<Kit> {
  const sources = import.meta.glob('../../art/review/yard/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string,string>;
  const loader = new GLTFLoader();
  const kit = {} as Kit;
  await Promise.all(ids.map(async id => {
    const url = sources[`../../art/review/yard/${id}.glb`];
    if (!url) throw Error(`缺少 ${id}.glb`);
    const gltf = await loader.loadAsync(url);
    gltf.scene.traverse(child => {
      if (!(child instanceof T.Mesh)) return;
      child.castShadow = id !== 'verge';
      child.receiveShadow = true;
      if (!child.geometry.hasAttribute('color')) throw Error(`${id} 缺少顶点色`);
    });
    kit[id] = gltf.scene;
  }));
  return kit;
}

export const GRID = 1.65;
export const world = ({ x, y }: Cell) => new T.Vector3((x-5)*GRID,0,(4-y)*GRID);
export const cellAt = (v:T.Vector3):Cell => ({x:Math.round(v.x/GRID+5),y:Math.round(4-v.z/GRID)});
export function seeded(seed:number) {
  return () => { seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed / 4294967296; };
}

// In-world painted asphalt, wheel tracks and scuffed gravel shoulders. No external maps.
function terrain() {
  const rand = seeded(721), size = 2048, unit = size / 42;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const grid = Float32Array.from({length:256*256},()=>rand()-.5);
  function noise(x:number,y:number) {
    const i = x|0, j = y|0, u = x-i, v = y-j;
    const k = (i&255)+((j&255)<<8);
    return (1-v)*(grid[k]*(1-u)+grid[(k+1)&65535]*u) + v*(grid[(k+256)&65535]*(1-u)+grid[(k+257)&65535]*u);
  }
  const img = ctx.createImageData(size,size);
  const saturate = (t:number) => Math.min(1,Math.max(0,t));
  for (let j=0,k=0;j<size;j++) for (let i=0;i<size;i++) {
    const x=(i-size/2)/unit, z=(j-size/2)/unit;
    const a=noise(i/121,j/121), b=noise(i/29,j/29), t=noise(i/7,j/7), grain=rand()-.5;
    const n = b*.51+t*.24+grain*.14;
    const d = Math.abs(z+.25+n*.52);
    const verge = d-2.04;
    const detour = Math.abs(z-3.31+.093*x*x+n*.79);
    const trail = saturate(1.35-detour+.38*a)*saturate(5.35-Math.abs(x));
    const yard = saturate(4.3-Math.hypot(x+6.9, z*.95)+n);
    const soil = saturate(Math.max(yard,trail,1.01-verge+n));
    const road = saturate((.16-verge+.16*t)*8);
    const rut = Math.abs(Math.abs(z+.22+.07*Math.sin(x*.8))-.94);
    const light = a*34+b*19+t*13+grain*12+soil*5;
    const grit = a*14+b*8+t*11+grain*15+Math.min(1,rut*3.2)*9;
    const edge = .66+.34*saturate(Math.min((12.5-Math.abs(x))*.34,(9.2-Math.abs(z))*.34));
    img.data[k++]=((94+soil*45+light)*(1-road)+(91+grit)*road)*edge;
    img.data[k++]=((110+soil*9+light)*(1-road)+(94+grit)*road)*edge;
    img.data[k++]=((68+soil*20+light*.75)*(1-road)+(91+grit)*road)*edge;
    img.data[k++]=255;
  }
  ctx.putImageData(img,0,0);
  ctx.setTransform(unit,0,0,unit,size/2,size/2);
  function dash(x:number,z:number,len:number,w:number) {
    ctx.fillStyle = 'rgba(231,185,92,.58)'; ctx.fillRect(x,z,len,w);
    for(let i=0;i<90*len;i++) {
      ctx.fillStyle = `rgba(81,82,71,${rand()*.78})`;
      ctx.fillRect(x+rand()*len,z+rand()*w,.012+rand()*.055,.012+rand()*.045);
    }
  }
  for(let x=-21;x<21;x+=2.35) dash(x,-.28,1.29,.095);
  for(let s of [-1,1]) {
    for(let i=0;i<35;i++) dash(i*1.24-21,-.26+s*1.785,1.2,.047);
    for(let i=0;i<55;i++) {
      let x=rand()*32-16,z=-.27+s*1.9,dx=rand()-.5;
      ctx.beginPath(); ctx.moveTo(x,z);
      for(let j=0;j<3+rand()*9;j++) {
        x+=dx*.28+rand()*.24-.12; z-=s*rand()*.24; ctx.lineTo(x,z);
      }
      ctx.strokeStyle='rgba(36,31,26,.44)';ctx.lineWidth=.009+rand()*.024;ctx.stroke();
    }
  }
  for(let i=0;i<22000;i++) {
    const x=rand()*33-16.5,z=rand()*22-11;
    const shoulder = Math.abs(Math.abs(z+.25)-2.21);
    if (shoulder>.51 && rand()<.51) continue;
    const w = (rand()*.057+.018)*(shoulder<.49? 1.7:1);
    ctx.fillStyle=rand()>.5?'rgba(42,35,24,.26)':'rgba(222,206,151,.25)';
    ctx.fillRect(x,z,w,w*rand());
  }
  // White loading-bay paint and a diagonal no-parking hatch at the warehouse.
  ctx.save();ctx.translate(-5.6,0);ctx.strokeStyle='rgba(244,225,173,.51)';ctx.lineWidth=.052;
  for (let s of [-1,1]) {
    ctx.beginPath();ctx.moveTo(-1.26,s*1.09);ctx.lineTo(.79,s*1.09);ctx.lineTo(.79,s*.65);ctx.stroke();
    for(let i=0;i<6;i++) {ctx.beginPath();ctx.moveTo(-1.21+i*.31,s*1.18);ctx.lineTo(-1.02+i*.31,s*1.42);ctx.stroke();}
  }
  ctx.restore();
  // Eroded asphalt around the surviving roadside alder, still visible after felling.
  ctx.save();ctx.translate(4*GRID,0);
  const rim=Array.from({length:37},(_,i)=>{
    const a=i/37*Math.PI*2,r=.87+rand()*.39;
    return {x:Math.cos(a)*r,z:Math.sin(a)*r*.85};
  });
  for(const [scale,tint] of [[1.09,'#4c4838'],[1.02,'#665238'],[.89,'#856841']] as const){
    ctx.beginPath();for(const p of rim)ctx.lineTo(p.x*scale,p.z*scale);ctx.closePath();ctx.fillStyle=tint;ctx.fill();
  }
  for(let i=0;i<500;i++){
    const a=rand()*Math.PI*2,d=Math.sqrt(rand())*1.19;
    ctx.fillStyle=rand()>.5?'rgba(191,154,92,.35)':'rgba(56,44,33,.38)';
    ctx.fillRect(d*Math.cos(a),d*Math.sin(a)*.85,rand()*.084+.019,rand()*.045+.012);
  }
  for(let i=0;i<35;i+=5){
    const p=rim[i];ctx.beginPath();ctx.moveTo(p.x,p.z);ctx.lineTo(p.x*1.32,p.z*1.3+.11);
    ctx.lineTo(p.x*1.45,p.z*1.5-.08);ctx.lineTo(p.x*1.85,p.z*1.76);
    ctx.strokeStyle='#454037';ctx.lineWidth=.026;ctx.stroke();
  }
  ctx.restore();
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy=4;
  const ground = new T.Mesh(new T.PlaneGeometry(42,42),new T.MeshStandardMaterial({map:tex,roughness:1}));
  ground.rotation.x = -Math.PI/2; ground.receiveShadow = true;
  return ground;
}

export function shadeTexture() {
  const c = document.createElement('canvas'); c.width=c.height=128;
  const ctx = c.getContext('2d')!, grad = ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.42,'rgba(255,255,255,.58)');grad.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
const plane = new T.PlaneGeometry(1,1);
export function stain(map:T.Texture,w:number,d:number,alpha:number) {
  const obj = new T.Mesh(plane,new T.MeshBasicMaterial({color:0x19180f,map,transparent:true,opacity:alpha,depthWrite:false}));
  obj.scale.set(w,d,1);obj.position.y=.013;obj.rotation.x=-Math.PI/2;obj.renderOrder=1;return obj;
}

export function landscape(scene:T.Scene,kit:Kit,soft:T.Texture) {
  scene.add(terrain());
  const rand = seeded(1107);
  const batch = (kind:'alder'|'verge'|'stone', entries:number[][]) => {
    const mesh=kit[kind].getObjectByName(kind) as T.Mesh;
    const out=new T.InstancedMesh(mesh.geometry, mesh.material, entries.length);
    const stamp = new T.Object3D();
    entries.forEach(([x,z,s],i)=>{
      stamp.position.set(x,0,z);stamp.rotation.y=rand()*6.28;stamp.scale.setScalar(s);stamp.updateMatrix();
      out.setMatrixAt(i,stamp.matrix);out.setColorAt(i,new T.Color().setRGB(.68+rand()*.35,.69+rand()*.31,.76+rand()*.24));
    });
    out.castShadow=kind==='alder';out.receiveShadow=true;scene.add(out);
  };
  const grass:number[][]=[],rocks:number[][]=[],wood:number[][]=[];
  for(let i=0;i<870;i++) {
    const x=rand()*29-14.5,z=rand()*20-10;
    if (Math.abs(z+.25)<2.04 || Math.abs(z-3.31+.093*x*x)<1.01 || Math.hypot(x+7.6,z)<2.4) continue;
    if (rand()<.15) rocks.push([x,z,.33+rand()*.94]);
    else grass.push([x,z,.5+rand()*1.22]);
  }
  for(let i=0;i<110;i++) {
    const x=rand()*26-13,z=(rand()<.5?1:-1)*(2+rand()*.48)-.24;
    (i%4===0?rocks:grass).push([x,z,.36+rand()*.58]);
  }
  for(let i=0;i<15;i++) {
    wood.push([i*1.95-13.7,-10.5+rand()*.77,1.14+rand()*.61]);
    if(i<4||i>10) wood.push([i*1.95-13.7,8.85+rand(),1+rand()*.56]);
  }
  for(let s of [-1,1]) for(let i=0;i<10;i++) {
    const z=-9+i*1.9+rand()*.43;
    if(Math.abs(z) > 2.3) wood.push([s*(11.8+rand()*1.11),z,1.05+rand()*.5]);
  }
  for(let i=0;i<18;i++) {
    const a=i*2.39996, r=.84+rand()*.24;
    (i%3===0?grass:rocks).push([4*GRID+r*Math.cos(a),r*.83*Math.sin(a),.41+rand()*.43]);
  }
  batch('alder',wood);batch('verge',grass);batch('stone',rocks);
  const shadow = (x:number,z:number,w:number,d:number) => {
    const s=stain(soft,w,d,.69);s.position.set(x,.014,z);scene.add(s);
  };
  const depot = kit.depot.clone();depot.position.set(-7.65,0,0);depot.rotation.y=Math.PI/2;scene.add(depot);
  shadow(-7.6,0,5.35,6.38);
  for(let i=0;i<3;i++) {
    const wall=kit.barrier.clone();wall.position.set(0,0,(i-1)*1.8);wall.rotation.y=Math.PI/2;
    scene.add(wall);shadow(0,wall.position.z,1.28,3.04);
  }
  for (const s of [-1,1]) {
    const pile=kit.stone.clone();pile.position.set(-6.53,0,s*1.82);pile.scale.set(2.9,2.65,2.27);scene.add(pile);
    shadow(-6.57,s*1.82,2.3,1.65);
  }
  return depot;
}
