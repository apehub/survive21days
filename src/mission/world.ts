import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {halo} from '../yard/actor';
import {loadKit,shadeTexture,stain} from '../yard/field';
import {loadCast} from './cast';
import {createFlight} from './flight';
import {createTerrain} from './terrain';
import {orders} from './orders';
import {firePit} from './embers';
import {dist,key,landing,liftHeading,point,refuges,type Point,sites} from './level';
import {Operation,archiveBox,aircraftProgress,panel,radio,type Actor,type Fort,type Trace} from './operation';
import {HZ} from './outcome';
import propsUrl from '../../art/review/props/props.glb?url';
import refugeUrl from '../../art/review/props/refuge.glb?url';

const floor=new T.Plane(new T.Vector3(0,1,0),0);
const day=new T.Color(0xffe0ac),moon=new T.Color(0xa1caff);
const sky=new T.Color(0xfff4dc),nightSky=new T.Color(0x9dcaff);
const dusk=new T.Color(0x735941),nightFloor=new T.Color(0x314365);
type Model=ReturnType<Awaited<ReturnType<typeof loadCast>>>;
export type ViewMode='room'|'drop'|'play'|'command';
const setAt=(obj:T.Object3D,p:Point,h=0)=>obj.position.set(p.x,h,p.z);
export async function world(host:HTMLElement){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
  const scene=new T.Scene(),soft=shadeTexture();
  const camera=new T.OrthographicCamera(-10,10,6,-6,.1,185);
  const [kit,flight,hardware,court]=await Promise.all([loadKit(),createFlight(scene,soft),new GLTFLoader().loadAsync(propsUrl),new GLTFLoader().loadAsync(refugeUrl)]);
  const yards=refuges.map(r=>{
    const hall=court.scene.clone();setAt(hall,r);scene.add(hall);
    hall.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true;});
    const l=hall.getObjectByName('slideL'),right=hall.getObjectByName('slideR');
    if(!l||!right)throw Error('缺少院门滑轨节点');
    const light=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xffb644,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
    light.position.set(-1.04,1.82,5.48);hall.add(light);
    return {r,hall,l,right,light};
  });
  const cast=await loadCast(kit,soft),terrain=createTerrain(scene,kit,soft);
  setAt(flight.searchCase,archiveBox);scene.add(flight.searchCase);
  const canvas=renderer.domElement;
  const showOrders=await orders(cast('hero').root,soft),pit=firePit(kit,soft);
  function briefing(stage:HTMLElement,now:number){
    showOrders(renderer,stage,now,canvas.parentElement!==stage);
  }
  canvas.setAttribute('aria-label','盐湾行动，WASD 移动，鼠标瞄准，E 交互，M 查看周边情报');
  renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio));renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight(),torch=new T.PointLight(0xffdfa4,0,8,1.7);
  sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-25,right:25,bottom:-25,top:25,near:.5,far:100});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00032;sun.shadow.normalBias=.026;
  scene.background=new T.Color(0x536765);scene.add(hemi,sun,sun.target,torch);
  const reticle=halo(.56,0xffd385,.052),goal=halo(1.12,0xffc56c,.076);
  scene.add(reticle,goal);
  const trees=new Map<string,{root:T.Group;leaf:T.Group;stump:T.Group}>();
  const people=new Map<Actor,{model:Model;ring:T.Mesh}>(),forts=new Map<Fort,T.Group>();
  const actorPool=new Map<string,Model[]>();
  const ringPool:T.Mesh[]=[];
  const tracer=new T.Group();scene.add(tracer);
  const shots=new Map<Trace,T.Line|T.Mesh>();
  const props=(name:string)=>{
    const item=hardware.scene.getObjectByName(name);
    if(!item)throw Error(`缺少设备节点：${name}`);
    const o=new T.Group();o.add(item.clone());
    o.traverse(obj=>{if(obj instanceof T.Mesh){obj.castShadow=true;obj.receiveShadow=true;}});
    o.add(stain(soft,2.4,1.65,.6));scene.add(o);return o;
  };
  const power=props('panel'),comm=props('radio');setAt(power,panel);setAt(comm,radio);
  const badges=sites.map(s=>{const o=halo(2.52,0x92f4d6,.068);setAt(o,landing(s),.085);scene.add(o);return o;});
  const v=new T.Vector3(),ray=new T.Raycaster();let zoom=1;
  function project(p:Point,h=0){v.set(p.x,h,p.z).project(camera);return {x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2};}
  function unproject(x:number,y:number,h=0){
    ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);
    floor.constant=-h;ray.ray.intersectPlane(floor,v);return point(v.x,v.z);
  }
  function aim(x:number,y:number,game:Operation){
    const p=unproject(x,y,1);
    let best=Math.max(14,innerWidth/(camera.right-camera.left)*.68);
    for(const e of game.enemies){
      if(dist(e,game.hero)>14)continue;
      const q=project(e,1),d=Math.hypot(q.x-x,q.y-y);
      if(d<best){best=d;p.x=e.x;p.z=e.z;}
    }
    return p;
  }
  function actor(a:Actor,type:Parameters<typeof cast>[0],time:number,selected:boolean,h=0){
    let ref=people.get(a);
    if(!ref){
      const model=actorPool.get(type)?.pop()??cast(type);
      const ring=ringPool.pop()??halo(.78,0x95ffe1,.065);
      model.root.userData.pool=type;model.root.add(ring);scene.add(model.root);
      ref={model,ring};people.set(a,ref);
    }
    const {model,ring}=ref;model.root.visible=true;setAt(model.root,a,h);
    model.root.userData.logs='log' in a?a.log:undefined;
    model.pose(a.yaw,a.walking,a.action,time,a.hit>0);ring.visible=selected;
  }
  function showTraces(g:Operation){
    for(const [e,o] of shots)if(!g.effects.includes(e)){
      tracer.remove(o);o.geometry.dispose();(o.material as T.Material).dispose();shots.delete(e);
    }
    for(const e of g.effects){
      if(dist(g.hero,e)>16)continue;
      let o=shots.get(e);
      if(!o){
        if(e.type==='shot'){
          const geo=new T.BufferGeometry().setFromPoints([new T.Vector3(e.x,1.14,e.z),new T.Vector3(e.end.x,1.03,e.end.z)]);
          o=new T.Line(geo,new T.LineBasicMaterial({color:0xffe197,transparent:true}));
        }else{
          const arc=e.type==='slash';
          o=new T.Mesh(new T.RingGeometry(.86,1,48,1,0,arc?2.45:Math.PI*2),new T.MeshBasicMaterial({color:arc?0xffefce:e.type==='shock'?0x7ae7ff:0xff8e42,transparent:true,side:T.DoubleSide}));
          o.rotation.order='YXZ';o.rotation.x=-Math.PI/2;
          o.rotation.y=Math.atan2(e.end.x-e.x,e.end.z-e.z)-Math.PI/2-1.225;setAt(o,e,arc?.82:.18);
        }
        tracer.add(o);shots.set(e,o);
      }
      (o.material as T.Material).opacity=1-e.age/(e.type==='shot'?4:10);
      if(e.type!=='shot')o.scale.setScalar(e.type==='slash'?1.85+e.age*.05:.45+e.age*.33);
    }
  }
  function draw(g:Operation,mode:ViewMode,selected:ReadonlySet<string>,drop:number,cursor?:Point){
    const room=mode==='room',air=mode==='drop',tactical=mode==='command';
    const time=room?0:g.tick/HZ+drop*3,night=room?.33:g.time.night;
    const a=innerWidth/innerHeight;
    const radius=room?Math.max(6.6,10.5/a):air?Math.max(10.8,11/a):Math.max(tactical?16:10.3,(tactical?20:12)/a)/zoom;
    Object.assign(camera,{left:-radius*a,right:radius*a,bottom:-radius,top:radius});
    const playerY=air?(1-drop)*9:0;
    const center=new T.Vector3(g.hero.x,playerY*.55+.32,g.hero.z);
    if(room)center.set(-5-radius*a*.32,1.2,-2.2);
    camera.position.set(room?.36:0,room?.69:tactical?1.5:.91,1).normalize().multiplyScalar(78).add(center);
    camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    sun.position.copy(center).add(new T.Vector3(-14,25,12));sun.target.position.copy(center);
    sun.intensity=T.MathUtils.lerp(2.35,1,night);sun.color.copy(day).lerp(moon,night);
    hemi.intensity=T.MathUtils.lerp(1.85,1.32,night);hemi.color.copy(sky).lerp(nightSky,night);hemi.groundColor.copy(dusk).lerp(nightFloor,night);
    setAt(torch,g.hero,2.7);torch.intensity=room?0:night*13;
    terrain.update(time,night,g.hero,g.seen);
    for(const {r,hall,l,right,light} of yards){
      hall.visible=dist(g.hero,r.gate)<=14||g.seen.has(key(r.gate));
      const offset=g.doors.get(r.site)!.open*1.04;
      l.position.x=-offset;right.position.x=offset;
      light.scale.setScalar((1.2+night*1.35)*(g.active.has(r.site)?1:1+.18*Math.sin(time*3)));
      light.material.color.setHex(g.active.has(r.site)?0x7affca:0xffb644);
    }
    flight.searchCase.visible=!room&&!air&&!g.archive&&g.active.has('shop');
    const f=g.flight,progress=f?aircraftProgress(f.elapsed):null;
    flight.draw(time,room?null:air?drop:g.phase===0?1:null,f&&progress!==null?{...landing(f.site),heading:liftHeading(f.site),progress}:null,g.support);
    for(const p of people.values())p.model.root.visible=false;
    if(!room)actor(g.hero,'hero',time,false,playerY);
    if(!room)for(const guard of g.support)if(guard.status==='field')actor(guard,'guard',time,selected.has(guard.name),playerY);
    for(const p of g.people){
      if(p.status==='dead'||p.status==='safe'||g.aboard(p)||room||air)continue;
      if(p.status==='lost'&&dist(g.hero,p)>14)continue;
      actor(p,p.role,time,selected.has(p.name));
    }
    for(const a of g.enemies)if(!room&&!air&&dist(g.hero,a)<14)actor(a,'infected',time,false);
    for(const [a,ref] of people)if(!ref.model.root.visible){
      const type=ref.model.root.userData.pool as string;
      if(!actorPool.has(type))actorPool.set(type,[]);
      actorPool.get(type)!.push(ref.model);ringPool.push(ref.ring);ref.model.root.remove(ref.ring);scene.remove(ref.model.root);people.delete(a);
    }
    for(const tree of g.trees){
      const id=key(tree);let item=trees.get(id);
      if(!item){
        const root=new T.Group(),leaf=kit.alder.clone(),stump=kit.stump.clone();
        root.add(leaf,stump,stain(soft,2.6,2,.72));setAt(root,tree);root.rotation.y=tree.x*1.37;scene.add(root);
        item={root,leaf,stump};trees.set(id,item);
      }
      item.root.visible=dist(tree,g.hero)<=14||g.seen.has(id);
      item.leaf.visible=tree.wood>0;item.stump.visible=!item.leaf.visible;
    }
    power.visible=g.phase>=1;comm.visible=g.phase>=2;
    power.getObjectByName('panelLeaf')!.rotation.x=g.phase>=2?0:-.52;
    comm.getObjectByName('radioSignal')!.visible=g.phase>=3;
    badges.forEach((o,i)=>o.visible=!room&&g.active.has(sites[i].id));
    for(const [item,o] of forts)if(!g.forts.includes(item)){
      scene.remove(o);forts.delete(item);
      // Instance buffers are per pit; the source geometry and materials stay shared.
      if(item.type==='pit')pit.release(o);
    }
    for(const b of g.forts){
      let o=forts.get(b);
      if(!o){
        if(b.type==='fence'){o=kit.barrier.clone();o.rotation.y=Math.PI/2;scene.add(o);}
        else if(b.type==='pit'){o=pit.create();scene.add(o);}
        else o=props(b.type);
        setAt(o,b);forts.set(b,o);
      }
      if(b.type==='pit')pit.draw(o,b,time);
      else o.scale.y=b.ready?1:.35;
    }
    goal.visible=!room&&!air;setAt(goal,g.destination,.09);goal.scale.setScalar(1+.08*Math.sin(time*3));
    reticle.visible=!!cursor&&!room&&!air;if(cursor)setAt(reticle,cursor,.095);
    showTraces(g);renderer.render(scene,camera);
  }
  function field(){
    if(canvas.parentElement===host)return;
    host.replaceChildren(canvas);renderer.setSize(innerWidth,innerHeight);
  }
  host.replaceChildren(canvas);
  return {draw,canvas,project,unproject,aim,briefing,field,resize:()=>{
    if(canvas.parentElement===host)renderer.setSize(innerWidth,innerHeight);
  },
    scale:(delta:number)=>{zoom=T.MathUtils.clamp(zoom*Math.exp(-delta*.0012),.68,1.86);},reset:()=>{zoom=1;}};
}
