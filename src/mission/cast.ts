import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stain, type Kit } from '../yard/field';
import heroUrl from '../../art/review/cast/hero.glb?url';
import infectedUrl from '../../art/review/cast/infected.glb?url';

type Role = 'hero'|'infected'|'worker'|'medic'|'guard'|'civilian';
type Action = 'idle'|'shoot'|'melee'|'chop'|'carry';
type Figure = {
  root:T.Group;
  pose:(yaw:number, walk:boolean, action:Action, time:number, hit:boolean)=>void;
};
type Painted = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const cycle = Math.PI*2;
const { smoothstep } = T.MathUtils;

function node(model:T.Group, name:string):Painted {
  const mesh = model.getObjectByName(name);
  if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)
      || !mesh.material.vertexColors || !mesh.geometry.hasAttribute('color')) {
    throw Error(`角色缺少动作节点或顶点色：${name}`);
  }
  return mesh;
}

function joints(model:T.Group) {
  return { spine:node(model,'spine'), head:node(model,'head'),
    armR:node(model,'armR'), armL:node(model,'armL'),
    hipR:node(model,'hipR'), hipL:node(model,'hipL') };
}

// A palette belongs to the role template, never to an individual or the old GLB.
function retint(model:T.Group, colors:Record<string,string>) {
  const palette = new Map(Object.entries(colors).map(([a,b])=>[parseInt(a,16),new T.Color('#'+b)]));
  const sample = new T.Color();
  model.traverse(o=>{
    if (!(o instanceof T.Mesh)) return;
    const geometry:T.BufferGeometry = o.geometry, paint = geometry.getAttribute('color');
    let copy:ReturnType<typeof paint.clone>|undefined;
    for (let i=0; i<paint.count; i++) {
      const color = palette.get(sample.fromBufferAttribute(paint,i).getHex());
      if (!color) continue;
      copy ??= paint.clone();
      copy.setXYZ(i,color.r,color.g,color.b);
    }
    if (!copy) return;
    const variant = new T.BufferGeometry().setIndex(geometry.index);
    for (const [key,value] of Object.entries(geometry.attributes)) variant.setAttribute(key,value);
    o.geometry = variant.setAttribute('color',copy);
  });
}

function crew(kit:Kit, hero:T.Group) {
  const guard = hero.clone(), medic = kit.worker.clone(), civilian = kit.worker.clone();
  node(hero,'rifle');
  node(guard,'pack').removeFromParent();
  retint(guard, {'ee5526':'244968','ff853d':'5789a3','9b311e':'132734','fff0bd':'badcde'});
  retint(civilian, {ed921e:'a97046',ffc646:'d59d69','9f5017':'67483d',ffb43c:'c38358',
    '467789':'997450','315363':'4a5252',ad3323:'496156',dc5130:'708763'});
  retint(medic, {ed921e:'e2ecd9',ffc646:'fff8df','9f5017':'76968d',ffb43c:'ffffff',
    '467789':'57afa1','315363':'326463',ad3323:'277869',dc5130:'78d3b2'});
  const bag = node(hero,'satchel').clone();
  bag.position.set(.294,.123,-.115);
  bag.rotation.y = -1.27;
  bag.scale.setScalar(1.18);
  node(medic,'spine').add(bag);
  const templates = {hero, guard, medic, civilian, worker:kit.worker};
  for (const model of Object.values(templates)) joints(model);
  for (const key of ['axe','log1','log2','log3','log4']) node(kit.worker,key);
  return templates;
}

// Bake the seven drifter joints once per clip frame. One draw per body, no
// per-enemy skeleton, and no allocations or vertex transforms during playback.
function drifterClips(model:T.Group) {
  const {spine, head, armR, armL, hipR, hipL} = joints(model);
  const pieces = [node(model,'infected'), spine, head, armR, armL, hipR, hipL];
  const rest = pieces.map(o=>o.geometry.clone());
  let reference:T.BufferGeometry|undefined;
  function clip(count:number, move:boolean, attack:boolean) {
    return Array.from({length:count}, (_,i)=>{
      const t = i/count, a = cycle*t, gait = move ? Math.sin(a) : 0;
      const draw = attack ? smoothstep(t,0,.2)-smoothstep(t,.2,.34) : 0;
      const lunge = attack ? smoothstep(t,.2,.34)-smoothstep(t,.44,.88) : 0;
      hipR.rotation.x = .39*gait;
      hipL.rotation.x = -.31*gait;
      spine.rotation.set(.055+.062*Math.sin(2*a)-.22*draw+.39*lunge, .14*gait-.27*draw+.18*lunge, -.061+.069*Math.cos(a));
      head.rotation.set(-.11-.083*Math.cos(2*a)-.21*lunge,.091*Math.sin(a),.16*Math.sin(a+.55));
      armR.rotation.set(.114*Math.cos(a)+.57*draw-.45*lunge,.18*draw-.13*lunge,.05);
      armL.rotation.set(.13*gait-.09*Math.sin(a)-.97*lunge,-.12*gait-.19*lunge,-.06);
      model.updateMatrixWorld(true);
      const transformed = rest.map((g,k)=>g.copy(pieces[k].geometry).applyMatrix4(pieces[k].matrixWorld));
      const frame = mergeGeometries(transformed);
      if (!frame) throw Error('感染者动作网格无法合并');
      if (reference) {
        frame.setIndex(reference.index);
        frame.setAttribute('color',reference.getAttribute('color'));
      } else reference = frame;
      frame.computeBoundingBox();
      frame.translate(0,-frame.boundingBox!.min.y,0);
      frame.computeBoundingSphere();
      return frame;
    });
  }
  return { wait:clip(10,false,false), walk:clip(16,true,false), melee:clip(18,false,true) };
}

export async function loadCast(kit:Kit, soft:T.Texture) {
  const loader = new GLTFLoader();
  async function read(url:string,name:string) {
    try {
      const {scene} = await loader.loadAsync(url);
      node(scene,name);
      return scene;
    } catch (cause) {
      throw Error(`无法读取本地角色 ${name}.glb`,{cause});
    }
  }
  const [hero, infected] = await Promise.all([read(heroUrl,'hero'),read(infectedUrl,'infected')]);
  const templates = crew(kit,hero), clips = drifterClips(infected);
  const canvas = node(hero,'hero').material, flash = canvas.clone();
  flash.emissive.setHex(0xff8157);
  flash.emissiveIntensity = .76;
  const shadow = stain(soft,1.32,1.1,.72);
  let serial = 0;

  return function cast(type:Role):Figure {
    const root = new T.Group(), contact = shadow.clone();
    root.name = type+'-actor';
    root.add(contact);
    const phase = (++serial*2.399963) % cycle;
    let last:Action = 'idle', start = 0;
    function elapsed(action:Action, time:number) {
      if (last!==action || time<start) { last=action; start=time; }
      return time-start;
    }
    if (type==='infected') {
      const body = new T.Mesh(clips.wait[0],canvas);
      body.name = 'infected';
      body.receiveShadow = true;
      root.add(body);
      return {root, pose(yaw, walk, action, time, hit) {
        const age = elapsed(action,time);
        const attack = action==='melee' && !walk;
        const frames = attack ? clips.melee : walk ? clips.walk : clips.wait;
        const t = attack ? age : time*(walk ? 1.62 : .64)+phase/cycle;
        body.geometry = frames[Math.floor((t%1)*frames.length)];
        body.rotation.y = yaw;
        body.material = hit ? flash : canvas;
      }};
    }

    const model = templates[type].clone();
    const {spine,head,armR,armL,hipR,hipL} = joints(model);
    const armed = type==='hero'||type==='guard';
    const axe = armed ? null : node(model,'axe');
    const logs = armed ? [] : [1,2,3,4].map(i=>node(model,'log'+i));
    const pieces:Painted[] = [];
    model.traverse(o=>{
      if (!(o instanceof T.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      o.material = canvas;
      pieces.push(o);
    });
    root.add(model);
    let lit = false;
    function pose(yaw:number, walk:boolean, action:Action, time:number, hit:boolean) {
      const age = elapsed(action,time);
      const chopping = action==='chop', carrying = action==='carry', shooting = action==='shoot';
      const melee = action==='melee', breathing = Math.sin(time*2.68+phase);
      const leg = walk ? Math.sin(time*(carrying ? 10.6 : 13.4)+phase) : 0;
      const pitch = leg*(carrying ? .39 : .56);
      const swing = melee ? Math.sin(cycle*(age/.44-.04)) : 0;
      contact.visible = root.position.y < .05;
      model.rotation.y = yaw;
      model.position.y = Math.max(0,.188*Math.sin(Math.abs(pitch))-.646*(1-Math.cos(pitch)));
      hipR.rotation.x = pitch;
      hipL.rotation.x = -pitch;
      if (hit!==lit) {
        lit = hit;
        for (const piece of pieces) piece.material = lit ? flash : canvas;
      }
      if (armed) {
        const kick = shooting ? (1-(age%.2)/.2)**3 : 0;
        const lean = .024+.018*breathing+(walk ? .112 : 0)-.084*kick;
        spine.rotation.set(lean,melee ? swing*.89 : shooting ? 0 : .067*leg,.036*leg);
        head.rotation.set(-lean*.6,melee ? -.41*swing : 0,0);
        // Both shoulders lie on the same axis; the support palm follows the fore-end.
        armR.rotation.x = armL.rotation.x = shooting ? -lean-.067*kick : melee ? -.15*swing : .204+.026*breathing+.08*leg;
        return;
      }
      const t = (age/.6)%1;
      const raise = chopping ? smoothstep(t,0,.37)-smoothstep(t,.37,.68) : 0;
      const strike = chopping ? smoothstep(t,.38,.68)-smoothstep(t,.72,1) : 0;
      const lean = .025+.026*breathing+(carrying ? .214 : 0)-.21*raise+.38*strike;
      spine.rotation.set(lean,.081*leg+.22*strike+.55*swing,.042*leg);
      head.rotation.set(-.57*lean,melee ? -.22*swing : .076*Math.sin(time*1.67+phase),0);
      const tool = !carrying && (type==='worker'||chopping||melee);
      axe!.visible = tool;
      axe!.rotation.set(.66-1.04*raise-.41*strike-(melee ? .52 : 0),.058+.097*strike,0);
      armR.rotation.set(-.31*leg-.12-1.48*raise-.86*strike-(melee ? .76+.37*swing : 0),0,-.075-.11*raise+.18*strike);
      armL.rotation.x = .31*leg-.33*raise-(type==='medic' ? .79 : type==='civilian' ? .26 : 0);
      const amount = root.userData.logs ?? (carrying ? (type==='worker' ? 4 : 2) : 0);
      for (let i=0; i<logs.length; i++) logs[i].visible = i<amount;
    }
    pose(0,false,'idle',0,false);
    return {root,pose};
  };
}
