import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {apronPoints,clinicLight,clinicPass,type Point} from './clinic';
import {relay, type ClinicRun} from './field';
import {airView} from './air-view';
import {duration} from './airlift';
import aircraftUrl from '../../art/review/flight/flight.glb?url';
import {dayLimit} from './mission';

function need(model:T.Object3D,name:string) {
  const node=model.getObjectByName(name);
  if(!node) throw Error(`审查件缺少节点：${name}`);
  return node;
}
function rig(root:T.Group) {
  const get=(name:string)=>need(root,name);
  return {root,get,torso:get('torso'),head:get('head'),legL:get('legL'),legR:get('legR'),armL:get('armL'),armR:get('armR')};
}
function marker(color:number,r:number) {
  const circle=new T.Mesh(new T.RingGeometry(r-.034,r,48,1,.35,5.58),
    new T.MeshBasicMaterial({color,transparent:true,opacity:.92,depthWrite:false}));
  circle.rotation.x=-Math.PI/2;
  return circle;
}
const place=(o:T.Object3D,p:Point,height=.018)=>o.position.set(p.x,height,p.z);
const clamp=T.MathUtils.clamp;

export async function stage(host:HTMLElement,enemyCount:number,air=false) {
  const files=import.meta.glob('../../art/review/chapter/{clinic,operator,walker,patient,drone,escort,apron}.glb',{query:'?url',import:'default',eager:true}) as Record<string,string>;
  const loader=new GLTFLoader();
  const models=['clinic','operator','walker','patient','drone','escort'];
  if(air)models.push('apron','flight');
  const [hall,soldier,pedestrian,civilian,uav,escort,apron,craft]=await Promise.all(models.map(async id=>{
    const url=id==='flight'?aircraftUrl:files[`../../art/review/chapter/${id}.glb`];
    if(!url) throw Error(`缺少 ${id}.glb`);
    const {scene}=await loader.loadAsync(url);
    scene.traverse(n=>{if(n instanceof T.Mesh) {
      n.castShadow=id!=='apron' && n.name!=='street' && n.name!=='floor'; n.receiveShadow=true;
    }});
    return scene;
  }));
  const hero=rig(soldier),patient=rig(civilian);
  function local(id:'yu'|'shen') {
    const root=need(escort,id),part=(suffix:string)=>need(root,id+suffix);
    root.visible=false;
    return {root,torso:part('Torso'),armL:part('ArmL'),armR:part('ArmR'),legL:part('LegL'),legR:part('LegR')};
  }
  const locals={yu:local('yu'),shen:local('shen')};
  const mobs=Array.from({length:enemyCount},()=>rig(pedestrian.clone()));
  const model=(name:string)=>need(hall,name);
  const roof=model('roof'),south=model('wallSouth'),divider=model('divider'),cabinet=model('cabinet');
  const front=model('front'),rear=model('rear'),bed=model('bed'),van=model('van');
  const rotors=['FL','FR','RL','RR'].map(id=>need(uav,'rotor'+id));
  const mount=hero.get('carryMount');
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=T.PCFSoftShadowMap;
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-label','北街诊所；WASD 移动，E 互动，Esc 暂停和操作说明');
  host.append(canvas);
  const world=new T.Scene(),camera=new T.OrthographicCamera(-10,10,6,-6,.1,120);
  world.background=new T.Color(0x1b3032);
  const sun=new T.DirectionalLight(0xffe3b3,2.28);
  sun.position.set(-9,20,9);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-17,right:17,bottom:-17,top:17,near:.5,far:58});
  sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00035;sun.shadow.normalBias=.024;
  const ambient=new T.HemisphereLight(0xe5f2ff,0xb8ab92,1.67);
  const edge=new T.DirectionalLight(0xaddfff,.66);edge.position.set(3,7,-10);
  // The roof opens for the camera, never for intelligence. Mask each unexplored room separately.
  function cover(z:number,depth:number) {
    const fog=new T.Mesh(new T.PlaneGeometry(11.6,depth),new T.MeshBasicMaterial({color:0x304346}));
    fog.rotation.x=-Math.PI/2;fog.position.set(0,.012,z);world.add(fog);return fog;
  }
  const lobby=cover(2.85,3.9),ward=cover(-2.05,5.5),bench=model('bench');
  const ripple=marker(0xfdd99c,1);
  // Two short ground strokes, distinct from the soldier's ring and the gun/drone ripple.
  const stepWave=new T.Group(),stepRadii=[.8,.64,.48,.33];
  stepWave.visible=false;
  const arc=new T.Mesh(new T.RingGeometry(.92,1,20,1,-.72,1.44),
    new T.MeshBasicMaterial({color:0xffae43,transparent:true,depthWrite:false}));
  const opposite=arc.clone();opposite.rotation.z=Math.PI;
  stepWave.rotation.x=-Math.PI/2;stepWave.add(arc,opposite);
  const perimeter=new T.GridHelper(64,64,0x324548,0x253c3f);
  perimeter.position.y=-.04;world.add(perimeter,ripple,stepWave);
  const team=marker(0x81ffde,.54),transfer=marker(0xffcf72,1.35),assist=marker(0xffcd78,.48);
  const flight=air?airView(craft):undefined;
  if(flight) {
    world.add(apron,flight.root,sun.target);
    sun.position.z+=8;sun.target.position.z=8;
    Object.assign(sun.shadow.camera,{left:-21,right:21,top:22,bottom:-22});
    sun.shadow.camera.updateProjectionMatrix();
  }
  place(transfer,air?apronPoints.step:relay,.042);transfer.scale.setScalar(air?.4:1);
  const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
    new T.LineBasicMaterial({color:0xffe3a0,transparent:true,opacity:.9}));
  line.frustumCulled=false;
  const flash=new T.PointLight(0xffb956,0,3);
  world.add(hall,soldier,...mobs.map(m=>m.root),civilian,uav,escort,ambient,sun,edge,team,transfer,assist,line,flash);
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),-.9),floor=new T.Plane(new T.Vector3(0,1,0),0);
  let zoom=1;
  function size() {
    const w=host.clientWidth,h=host.clientHeight;
    const half=Math.min(6.3,10.9*h/w)/zoom;
    camera.top=half;camera.bottom=-half;camera.right=half*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();renderer.setSize(w,h);
  }
  size();
  function project(at:Point,h=0) {
    const p=new T.Vector3(at.x,h,at.z).project(camera);
    return {x:(p.x+1)*canvas.clientWidth/2,y:(1-p.y)*canvas.clientHeight/2};
  }
  function aim(x:number,y:number,groundOnly=false):Point {
    ray.setFromCamera(new T.Vector2(x/canvas.clientWidth*2-1,1-y/canvas.clientHeight*2),camera);
    const p=ray.ray.intersectPlane(groundOnly?floor:ground,new T.Vector3())!;
    return {x:p.x,z:p.z};
  }
  function draw(g:ClinicRun) {
    const t=g.tick/30,inside=clinicLight(g.at)==='inside';
    const drop=g.air?.drop??0,lift=g.air?.lift??0;
    const altitude=flight?.update(drop,lift,g.tick).heroY??0;
    const ease=T.MathUtils.smoothstep(drop,0,duration),ascent=T.MathUtils.smoothstep(lift,0,63);
    const x=clamp(g.at.x,-12+camera.right*.57,12-camera.right*.57);
    const z=clamp(g.at.z,-11.6+camera.top*.82,(air?27.6:11.6)-camera.top*.82)-ascent*6;
    const y=altitude*.8+ease*2.4+ascent*4;
    camera.zoom=1/(1+ease*.28+ascent*.3);camera.updateProjectionMatrix();
    camera.position.set(x,28+y,z+18);camera.lookAt(x,y,z);camera.updateMatrixWorld();
    const cut=inside || (g.at.z<-4.95 && Math.abs(g.at.x)<6.4) ||
      (g.at.z>4.95 && g.at.z<7.5 && Math.abs(g.at.x)<2.6);
    roof.visible=!cut;
    // Near occluders lower only in the cutaway. A hidden roof does not grant sight of units.
    south.scale.y=cut?.14:1; divider.scale.y=cut?.23:1; cabinet.scale.y=cut && g.at.z<-1.95?.25:1;
    van.scale.y=g.at.z<7.16 && g.at.z>4.7 && g.at.x>1.5 && g.at.x<6.5?.32:1;
    model('wallNorth').scale.y=g.at.z<-4.8?.19:1;
    front.visible=!g.doors.front;rear.visible=!g.doors.rear;
    front.scale.y=inside?.23:1; rear.scale.y=g.at.z<-4.8?.32:1;
    lobby.visible=cut && !g.explored.lobby; ward.visible=cut && !g.explored.ward;
    bench.visible=!lobby.visible; cabinet.visible=!ward.visible;
    bed.visible=g.seen || (g.explored.ward && g.convoy.people.some(p=>p.id==='shen' && p.seen));
    const scan=g.drone.phase==='scan';
    const pulse=g.flash && g.tick-g.flash.tick<15?g.flash:undefined;
    ripple.visible=!!pulse || scan;
    if(ripple.visible) {
      const phase=pulse?(g.tick-pulse.tick)/15:(g.drone.scanTicks%30)/30;
      place(ripple,pulse?.at??g.drone.at,.048);
      ripple.scale.setScalar(.35+1.6*phase);ripple.material.opacity=.9*(1-phase);
    }
    const foot=g.footfall,age=foot?g.tick-foot.tick:0;
    stepWave.visible=false;
    if(foot && age>=0 && age<12 && g.visible(foot.at)) {
      // Keep both strokes inside the clear floor around the impact, even if a door shuts.
      for(const radius of stepRadii) {
        if(!clinicPass(foot.at,foot.at,g.doors,radius)) continue;
        const phase=age/12;
        place(stepWave,foot.at,.05);
        stepWave.scale.setScalar(radius*(.84+.16*phase));
        arc.material.opacity=1-phase*phase;
        stepWave.visible=true;
        break;
      }
    }
    const recently=g.flash && g.tick-g.flash.tick<4?g.flash:undefined;
    const strike=g.flash?.action==='melee' && g.tick-g.flash.tick<17;
    const walk=g.moving?Math.sin(t*(g.carrying?9:13)):0;
    soldier.visible=!lift;team.visible=!drop && !lift;
    place(soldier,g.at,.02+altitude+Math.abs(walk)*.024);soldier.rotation.y=g.yaw;
    hero.torso.rotation.x=(g.carrying?.13:0)+(g.hurt?.08:0);
    hero.head.rotation.x=-hero.torso.rotation.x;
    hero.legL.rotation.x=walk*.42;hero.legR.rotation.x=-walk*.42;
    hero.get('kneeL').rotation.x=Math.max(0,-walk*.38);hero.get('kneeR').rotation.x=Math.max(0,walk*.38);
    const pistol=g.combat.weapon==='pistol';
    hero.get('rifle').visible=!strike && !pistol; hero.get('pistol').visible=!strike && pistol;hero.get('blade').visible=!!strike;
    if(pistol || strike) hero.armL.rotation.set(1.24,.51,-.18);
    else hero.armL.rotation.set(0,0,0);
    hero.armR.rotation.x=strike?-.65+1.5*Math.sin((g.tick-g.flash!.tick)*.18):g.combat.reload?.66:recently?-.12:0;
    place(team,g.at,.046);team.rotation.z=-g.yaw+Math.PI/2;
    transfer.visible=!drop && !lift && (g.carrying || g.convoy.enabled);
    assist.visible=!g.convoy.patientAt && !g.carrying && g.seen && g.visible(g.patient);
    for(const person of g.convoy.people) {
      if(person.id==='qi')throw new Error('汽修店仅供规则演练，齐越尚未接入场景');
      const actor=locals[person.id],healing=person.id==='shen' && !!g.convoy.aid.target;
      actor.root.visible=person.seen && !person.arrived && g.visible(person.at);
      if(!actor.root.visible) continue;
      const stride=person.moving?Math.sin(t*(person.evading?16:11))*.48:0;
      const recipient=g.convoy.aid.target==='yu'?g.convoy.people.find(p=>p.id==='yu')!.at:g.at;
      const yaw=healing?Math.atan2(recipient.x-person.at.x,recipient.z-person.at.z):person.yaw;
      place(actor.root,person.at,person.hp?.02+Math.abs(stride)*.05:.25);
      actor.root.rotation.set(person.hp?0:-Math.PI/2,yaw,0,'YXZ');
      actor.legL.rotation.x=stride;actor.legR.rotation.x=-stride;
      actor.armL.rotation.x=healing?-1.15:-stride*.74;
      actor.armR.rotation.x=healing?-.96:stride*.74;
      actor.torso.rotation.x=healing?.34:person.evading?.26:.035;
    }
    place(assist,g.patient,.04);
    if(g.carrying) {
      if(civilian.parent!==mount) mount.add(civilian);
      civilian.position.set(0,-.79,-.08);civilian.rotation.set(0,0,0);
    } else {
      if(civilian.parent!==world) world.add(civilian);
      if(g.onBed) { civilian.position.set(4.35,.84,-.225);civilian.rotation.x=-Math.PI/2; }
      else { place(civilian,g.patient,-.77);civilian.rotation.x=0; }
    }
    civilian.visible=g.carrying || assist.visible;
    patient.torso.rotation.x=g.carrying?.03:g.onBed?0:.15;
    patient.head.rotation.x=g.onBed?.06:.34;
    for(const [i,side] of ['L','R'].entries()) {
      patient.get('leg'+side).rotation.set(g.carrying?-1.36:g.onBed?0:-Math.PI/2,g.carrying?(i?-.76:.76):0,0,'YXZ');
      patient.get('knee'+side).rotation.x=g.carrying?1.6:0;
      patient.get('arm'+side).rotation.x=g.carrying?-1.65:g.onBed?0:-.65;
      patient.get('elbow'+side).rotation.x=g.carrying?.9:0;
    }
    mobs.forEach((m,i)=>{
      const e=g.enemies[i];m.root.visible=g.visible(e.at);
      if(!m.root.visible) return;
      const level=e.alert.level,dead=e.hp<=0,phase=Math.sin(t*(level===3?16:10)+i);
      place(m.root,e.at,dead?.2:.02);m.root.rotation.set(dead?-Math.PI/2:0,e.yaw,0,'YXZ');
      m.torso.rotation.x=dead?0:(e.hit?-.22:[1.05,.57,.3,.48][level])+.04*Math.sin(t*3+i);
      m.head.rotation.x=dead?0:[.48,-.4,-.16,-.27][level];
      m.legL.rotation.x=e.moving?phase*.53:0;m.legR.rotation.x=-m.legL.rotation.x;
      m.armL.rotation.x=e.swing?-1.73:level===0?-1.04:-.46-m.legL.rotation.x;
      m.armR.rotation.x=e.swing?-1.72:level===0?-1.12:-.63-m.legR.rotation.x;
    });
    uav.visible=g.drone.phase!=='ready'; place(uav,g.drone.at,g.drone.height);uav.rotation.y=g.drone.yaw;
    rotors.forEach((n,i)=>n.rotation.y=(i===0||i===3?1:-1)*t*45);
    line.visible=!!recently && recently.action!=='melee';flash.intensity=0;
    if(recently && line.visible) {
      const p=hero.get(pistol?'pistolTip':'rifleTip').getWorldPosition(new T.Vector3());
      const attr=line.geometry.attributes.position;
      attr.setXYZ(0,p.x,p.y,p.z);attr.setXYZ(1,recently.to.x,.96,recently.to.z);attr.needsUpdate=true;
      flash.position.copy(p);flash.intensity=4;
    }
    const dusk=clamp((g.tick/dayLimit-.72)/.28,0,1);
    sun.intensity=2.28-dusk*.95; sun.color.set(0xffe3b3).lerp(new T.Color(0xff975b),dusk);
    renderer.render(world,camera);
  }
  function dispose() {
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
    world.traverse(node=>{
      if(node instanceof T.Mesh || node instanceof T.Line) {
        geometries.add(node.geometry);
        for(const m of [node.material].flat()) materials.add(m);
      }
    });
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
  return {canvas,aim,draw,project,dispose,size,zoom:(delta:number)=>{zoom=clamp(zoom-delta*.001,.88,1.7);size();}};
}
