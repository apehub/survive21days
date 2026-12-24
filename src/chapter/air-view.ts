import * as T from 'three';
import {duration} from './airlift';
import {apronPoints} from './clinic';
import {operation} from './mission';

const {smoothstep}=T.MathUtils;
const ground=.02, closeSteps=12;

// The stage owns this instance of FLIGHT-A, including the original mesh hierarchy.
export function airView(model:T.Object3D) {
  function mesh(name:string) {
    const part=model.getObjectByName(name);
    if(!(part instanceof T.Mesh)) throw Error(`空运审查件缺少节点：${name}`);
    part.castShadow=part.receiveShadow=true;
    return part;
  }
  const hull=mesh('transport'),hatch=mesh('hatch'),closedZ=hatch.position.z;
  const rotor=mesh('mainRotor'),tail=mesh('tailRotor');
  const canopy=mesh('canopy'),shoulder=canopy.position.y;
  const box=mesh('crate'),cargo=mesh('cargoCanopy');
  const {landing,crate,aircraft}=apronPoints;
  // Handles included, the 1.366 × 1.058 m case fits the 1 × 0.8 m obstacle.
  box.scale.setScalar(.73);

  function update(drop:number,lift:number,clock:number) {
    // The action clock is frozen during descent. Keep the risers on the shoulder pivot
    // and trail the large canopy north, away from the case that touches down first.
    const heroY=9*drop/duration,wind=(duration-drop)/operation.hz;
    const fold=1-smoothstep(drop,0,8);
    canopy.visible=drop>0;
    canopy.position.set(landing.x,ground+heroY+shoulder,landing.z);
    canopy.rotation.set(-.22+.03*Math.sin(2.4*wind)-.65*fold,0,.05*Math.sin(1.9*wind));
    canopy.scale.z=1-.8*fold;
    const descent=Math.max(0,(drop-12)/(duration-12));
    const slack=1-smoothstep(drop,5,12);
    box.position.set(crate.x,ground+8.4*descent,crate.z);
    cargo.visible=slack<1;
    cargo.rotation.x=.72*slack;
    cargo.scale.set(1-.8*slack,1-.6*slack,1-.8*slack);

    // Remain parked with the west hatch open. Close it before the skids lift.
    hatch.position.z=closedZ-1.23*(1-smoothstep(lift,0,closeSteps));
    const spin=lift ? clock/operation.hz : 0;
    rotor.rotation.y=14.7*spin;
    tail.rotation.x=-27.8*spin;
    const p=Math.max(0,(lift-closeSteps)/(duration-closeSteps));
    hull.position.set(aircraft.x,ground+10*smoothstep(p,0,1),aircraft.z-40*p**3);
    hull.rotation.set(.12*p,Math.PI,.045*p,'YXZ');
    hull.visible=lift<duration;
    return {heroY};
  }
  update(duration,0,0);
  return {root:model,update};
}
