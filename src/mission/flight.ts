import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import flightUrl from '../../art/review/flight/flight.glb?url';
import { supply } from './operation';

const { clamp, smoothstep } = THREE.MathUtils;
type Lift = { x:number; z:number; heading:number; progress:number };

export async function createFlight(scene:THREE.Scene, soft:THREE.Texture) {
  const { scene:kit } = await new GLTFLoader().loadAsync(flightUrl);
  function node(name:string) {
    const mesh = kit.getObjectByName(name);
    if (!(mesh instanceof THREE.Mesh) || !mesh.geometry.hasAttribute('color')) {
      throw Error(`空运样板缺少节点或顶点色：${name}`);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  const aircraft = node('transport'), main = node('mainRotor'), tail = node('tailRotor');
  const hatch = node('hatch'), closedZ = hatch.position.z;
  const chute = node('canopy'), shoulder = chute.position.y;
  const escortChutes=[chute.clone(),chute.clone()];
  for(const extra of escortChutes){extra.visible=false;kit.add(extra);}
  const crate = node('crate'), cargoChute = node('cargoCanopy');

  // A separate copy for the optional garage search; never move the live supply drop.
  const searchCase=crate.clone();
  searchCase.getObjectByName('cargoCanopy')!.removeFromParent();
  searchCase.scale.setScalar(.74);

  // Keep the two contact shadows on the ground. Reuse the field's radial map.
  const plane = new THREE.PlaneGeometry(1, 1);
  function shadow(width:number, depth:number) {
    const item = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      map:soft, color:0x181918, transparent:true, depthWrite:false
    }));
    item.scale.set(width, depth, 1);
    item.rotation.x = -Math.PI/2;
    item.visible = false;
    item.renderOrder = 1;
    scene.add(item);
    return item;
  }
  const pad = shadow(3.96, 6.4), ground = shadow(2.32, 1.7);
  pad.rotation.order = 'YXZ';
  ground.rotation.order = 'YXZ';
  ground.rotation.y = -.17;
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map:soft, color:0xff5528, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false
  }));
  beacon.position.set(0, 3.64, -5.74);
  beacon.scale.setScalar(.85);
  aircraft.add(beacon);
  aircraft.visible = chute.visible = crate.visible = false;
  scene.add(kit);

  function draw(time:number, drop:number|null, lift:Lift|null, escorts:readonly {x:number;z:number}[]=[]) {
    // The shoulder pivot is relative to the hero's feet; never animate the hero twice.
    chute.visible = drop !== null && drop < 1;
    crate.visible = ground.visible = drop !== null;
    if (drop !== null) {
      const fold = smoothstep(drop, .945, 1);
      chute.position.y = (1-drop)*9+shoulder;
      chute.rotation.set(-.063+.035*Math.sin(time*2.4)-fold*.79, 0, .056*Math.sin(time*1.9));
      chute.scale.set(1-fold*.81, 1-fold*.23, 1-fold*.81);
      // The heavier case gets down first and remains until the equipment is taken.
      const descent = clamp(drop/.88, 0, 1);
      const slack = smoothstep(drop, .88, .944);
      cargoChute.visible = slack < 1;
      cargoChute.scale.set(1-slack*.9, 1-slack*.46, 1-slack*.9);
      cargoChute.rotation.x = -slack*1.15;
      crate.position.set(supply.x+(1-descent)*.58, (1-descent)*8.9, supply.z);
      crate.rotation.set(0, -.17, (1-descent)*.096*Math.cos(time*2.24));
      ground.position.set(crate.position.x, .035, crate.position.z);
      ground.material.opacity = .15+descent*.52;
    }

    escortChutes.forEach((copy,i)=>{
      const p=escorts[i];copy.visible=chute.visible&&!!p;
      if(copy.visible){
        copy.position.set(p.x,chute.position.y,p.z);
        copy.rotation.copy(chute.rotation);copy.scale.copy(chute.scale);
      }
    });
    aircraft.visible = pad.visible = lift !== null;
    if (!lift) return;
    const {progress:p,heading}=lift;
    pad.rotation.y=heading;
    const inbound = clamp((.35-p)/.35, 0, 1), outbound = clamp((p-.7)/.3, 0, 1);
    const travel = inbound+outbound;
    // Rise over nearby trees before gaining horizontal speed. Anchor the skids at
    // exactly 0.30 m for the whole boarding window, even after a pause or seek.
    const along = 39*(outbound**3-inbound**3);
    const height = .3+13*smoothstep(travel, 0, 1);
    const x = lift.x+along*Math.sin(heading), z = lift.z+along*Math.cos(heading);
    aircraft.position.set(x, height, z);
    aircraft.rotation.set(.125*outbound-.083*inbound, heading, .075*travel, 'YXZ');
    main.rotation.y = time*14.7;
    tail.rotation.x = -time*27.8;
    hatch.position.z = closedZ-1.23*(smoothstep(p, .32, .35)-smoothstep(p, .7, .73));
    beacon.material.opacity = .12+.83*Math.max(0, Math.cos(time*6.4))**8;
    pad.position.set(x, .035, z);
    pad.material.opacity = .55/(1+height*.41);
  }
  return { draw, searchCase };
}
