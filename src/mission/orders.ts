import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {stain} from '../yard/field';
import {ground,roads,sites,type Point} from './level';
import officerUrl from '../../art/review/cast/officer.glb?url';

// The screen is the commander's dispatch overlay, not an exploration snapshot.
// Use the same fictional coastline and road graph without touching the player's fog.
function dispatch(highRisk:boolean){
  const c=document.createElement('canvas');c.width=1536;c.height=640;
  const pen=c.getContext('2d')!;
  const gradient=pen.createRadialGradient(768,294,20,768,294,784);
  gradient.addColorStop(0,'#184351');gradient.addColorStop(1,'#041a25');
  pen.fillStyle=gradient;pen.fillRect(0,0,c.width,c.height);
  const px=(x:number)=>596+x*4.9,py=(z:number)=>313+z*4.9;
  const mint='#84f4e2',amber=highRisk?'#ff825d':'#ffcb65';
  function line(x:number,y:number,u:number,v:number,color:string,width=1){
    pen.strokeStyle=color;pen.lineWidth=width;pen.beginPath();pen.moveTo(x,y);pen.lineTo(u,v);pen.stroke();
  }
  for(let z=-50;z<=50;z+=.5)for(let x=-16;x<=110;x+=.5){
    if(!ground(x,z))continue;
    pen.fillStyle=ground(x+.65,z)&&ground(x-.65,z)&&ground(x,z-.65)&&ground(x,z+.65)?'#2c696a':'#89cdc1';
    pen.fillRect(px(x),py(z),2.55,2.55);
  }
  for(let x=0;x<=1536;x+=32)line(x,0,x,640,'#8cd9e320');
  for(let y=0;y<=640;y+=32)line(0,y,1536,y,'#8cd9e320');
  for(const [a,b] of roads)line(px(a.x),py(a.z),px(b.x),py(b.z),'#acf0e3a0',4);
  line(px(0),py(0),px(sites[1].x),py(0),amber,8);
  function pin(p:Point,active:boolean){
    pen.fillStyle=active?amber:mint;pen.strokeStyle=pen.fillStyle;pen.lineWidth=3;
    pen.beginPath();pen.arc(px(p.x),py(p.z),active?10:7,0,Math.PI*2);pen.fill();
    pen.beginPath();pen.arc(px(p.x),py(p.z),active?23:14,0,Math.PI*2);pen.stroke();
  }
  sites.forEach((s,i)=>pin(s,i<2));
  pen.font='bold 27px Microsoft YaHei, sans-serif';pen.fillStyle=amber;
  pen.fillText('泵站岛',px(0)-40,py(0)-34);pen.fillText('林场',px(32)-25,py(0)+57);
  pen.font='bold 30px monospace';pen.fillStyle=mint;
  pen.fillText(highRisk?'OP-01H  /  03':'OP-01  /  01',1122,96);
  for(const x of [34,1482]){
    line(x,42,x,572,'#59c6c999',2);
    for(let i=0;i<26;i++)line(x,56+i*20,x+(i%5?12:28),56+i*20,mint,2);
  }
  for(let i=0;i<10;i++)line(1140+24*i,528,1140+24*i,473-27*Math.sin(i*7.1),mint,10);
  line(0,8,1536,8,'#448487',5);line(0,629,1536,629,'#95f4d6',6);
  for(let y=0;y<640;y+=5)line(0,y,1536,y,'#010c1617');
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}

// Share the field renderer, but never borrow a live actor or the mission camera.
export async function orders(hero:T.Group,soft:T.Texture){
  const {scene:general}=await new GLTFLoader().loadAsync(officerUrl);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,1,-1,.1,24);
  scene.background=new T.Color(0x0c1e28);
  const screens=[dispatch(false),dispatch(true)];
  const wall=new T.Mesh(new T.PlaneGeometry(5.52,2.3),new T.MeshBasicMaterial({map:screens[0]}));
  wall.position.set(0,1.17,-.87);scene.add(wall);
  const floor=new T.Mesh(new T.PlaneGeometry(15,12),new T.MeshStandardMaterial({color:0x293a42,roughness:.56}));
  floor.rotation.x=-Math.PI/2;floor.position.z=3;scene.add(floor);
  const rim=new T.DirectionalLight(0x76e2ff,3.2),key=new T.DirectionalLight(0xffddb1,2.45);
  key.position.set(-2,4,4);rim.position.set(1,2,-4);
  scene.add(new T.HemisphereLight(0xfff7df,0x629eac,1.9),key,rim);
  const fill=new T.PointLight(0x50f8e1,2.8,4);fill.position.set(0,.38,-.55);scene.add(fill);
  const joint=(model:T.Group,id:string)=>{
    const part=model.getObjectByName(id);
    if(!(part instanceof T.Mesh)||!part.geometry.hasAttribute('color'))throw Error(`简报角色缺少节点：${id}`);
    return part;
  };
  joint(general,'officer');
  const face=joint(general,'head'),arm=joint(general,'armR'),helm=joint(hero,'head');
  joint(hero,'armR').rotation.x=joint(hero,'armL').rotation.x=.81;
  hero.position.set(-1.29,0,.24);hero.rotation.y=1.97;
  general.position.set(1.31,0,0);general.rotation.y=-.76;
  general.add(stain(soft,1.28,1.06,.86));scene.add(hero,general);
  const signal=new T.Mesh(new T.RingGeometry(.11,.125,48),new T.MeshBasicMaterial({transparent:true,depthWrite:false}));
  signal.position.set((596+sites[1].x*4.9-768)*5.52/1536,1.195,-.85);scene.add(signal);
  camera.position.set(0,2.1,7);camera.lookAt(0,1.08,0);
  let start=0,last=-Infinity;
  return (renderer:T.WebGLRenderer,host:HTMLElement,now:number,first:boolean)=>{
    const canvas=renderer.domElement;
    if(first){
      canvas.style.removeProperty('width');canvas.style.removeProperty('height');
      host.prepend(canvas);start=now;
    }
    if(!first&&now-last<1000/24)return;
    last=now;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight),aspect=w/h;
    const size=renderer.getSize(new T.Vector2());
    if(w!==size.x||h!==size.y)renderer.setSize(w,h,false);
    const height=Math.max(2.48,4.12/aspect),width=height*aspect;
    Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2});
    camera.updateProjectionMatrix();
    const t=(now-start)/1000,beat=(1-Math.cos(t*1.32))*.5;
    face.rotation.y=-.16-.57*beat;face.rotation.x=.02+.055*Math.sin(t*2.64);
    arm.rotation.z=.47*(1-T.MathUtils.smoothstep(t,0,.76))-.075*beat;
    helm.rotation.y=-.3+.37*beat;helm.rotation.x=-.05+.072*Math.sin(2.64*t);
    const risk=host.dataset.operation==='OP-01H';wall.material.map=screens[Number(risk)];
    const pulse=t%1.6/1.6;signal.scale.setScalar(1+1.5*pulse);
    signal.material.color.setHex(risk?0xff825d:0xffcb65);signal.material.opacity=1-pulse;
    renderer.render(scene,camera);
  };
}
