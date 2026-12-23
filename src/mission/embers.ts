import * as T from 'three';
import type {Kit} from '../yard/field';
import {fireRadius,fireTicks,type Fort} from './operation';

// Reuse the yard's painted rocks and wood. Only their transforms and glow change.
export function firePit(kit:Kit,soft:T.Texture){
  const stone=kit.stone.getObjectByName('stone') as T.Mesh;
  const wood=kit.stump.getObjectByName('stump') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  if(!(stone instanceof T.Mesh)||!(wood instanceof T.Mesh))throw Error('火坑缺少林场片岩或木桩节点');
  const coal=wood.material.clone();coal.color.setHex(0x64453a);
  const light=(color:number,opacity:number)=>new T.SpriteMaterial({color,opacity,map:soft,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  const glow=light(0xff6529,.68),hot=light(0xffc646,.93);
  const ground=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:soft,color:0xff6320,opacity:.65,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  ground.rotation.x=-Math.PI/2;ground.position.y=.09;
  const ring=new T.InstancedMesh(stone.geometry,stone.material,11),pose=new T.Object3D();
  for(let i=0;i<11;i++){
    const a=i*Math.PI*2/11;
    pose.position.set(.67*Math.cos(a),.025,.67*Math.sin(a));pose.rotation.y=-a+Math.PI/2;
    pose.scale.set(.86,1.55+.45*Math.cos(i*4),1.36);pose.updateMatrix();ring.setMatrixAt(i,pose.matrix);
  }
  ring.castShadow=ring.receiveShadow=true;
  const template=new T.Group(),core=new T.Group();
  const log=new T.Mesh(wood.geometry,coal);log.scale.set(1,.65,1);
  core.add(log,ground);template.add(ring,core);
  for(let i=0;i<14;i++)core.add(new T.Sprite(i%3?glow:hot));
  function draw(root:T.Group,f:Fort,time:number){
    const [rock,bed]=root.children;
    (rock as T.InstancedMesh).count=f.ready?11:6;
    bed.visible=f.ready;if(!f.ready)return;
    const burning=f.cool>0,remaining=f.cool/fireTicks;
    const size=burning?fireRadius*2:1.38;
    bed.children[1].scale.set(size,size,1);
    for(let i=2;i<bed.children.length;i++){
      const ember=bed.children[i],spark=i>=12,u=(time*1.82+i*.38)%1;
      ember.visible=burning||i<6;if(!ember.visible)continue;
      const a=i*2.4+time*.64,r=burning?.28+(i%4)*.57:.28;
      const strength=burning?Math.min(1,remaining*8):.28;
      const s=strength*(spark?.17:.83+.2*Math.sin(i+time*8));
      ember.position.set(Math.cos(a)*r,.23+strength*(spark?u*1.45:.22*u),Math.sin(a)*r);
      ember.scale.set(s*.84,s*(spark?1:1.52-u*.38),1);
    }
  }
  return {create:()=>template.clone(),draw,release:(root:T.Group)=>(root.children[0] as T.InstancedMesh).dispose()};
}
