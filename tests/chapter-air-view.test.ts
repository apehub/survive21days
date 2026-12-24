import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Box3,Mesh,Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {airView} from '../src/chapter/air-view';
import {duration} from '../src/chapter/airlift';
import {apronPoints} from '../src/chapter/clinic';

const file=new URL('../art/review/flight/flight.glb',import.meta.url);
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(file)).buffer,'');
const {landing,crate,aircraft,step}=apronPoints;
function fixture() {
  const {root,update}=airView(scene.clone());
  function mesh(name:string) {
    const item=root.getObjectByName(name);
    assert.ok(item instanceof Mesh,name);
    return item;
  }
  return {root,update,mesh};
}

test('空投全程：肩带随脚底、双伞分离、箱先着地，收伞后箱体对齐阻挡区',()=>{
  const {root,update,mesh}=fixture();
  const person=mesh('canopy'),cargo=mesh('cargoCanopy'),box=mesh('crate');
  let previous=Infinity;
  for(let drop=duration;drop>=0;drop--) {
    const {heroY}=update(drop,0,0);
    root.updateMatrixWorld();
    assert.ok(heroY<previous && heroY>=0);
    previous=heroY;
    assert.equal(person.visible,drop>0);
    assert.equal(box.visible,true);
    assert.equal(person.position.x,landing.x);
    assert.equal(person.position.z,landing.z);
    assert.ok(Math.abs(person.position.y-heroY-.02-1.17)<.001);
    if(drop===duration) assert.ok(cargo.visible && box.position.y>7);
    if(cargo.visible) {
      const big=new Box3().setFromObject(person,true),small=new Box3().setFromObject(cargo,true);
      assert.ok(big.max.z<small.min.z,`双伞重叠：${drop}`);
    }
    if(drop===5) assert.ok(!cargo.visible && box.position.y<.03 && heroY>0);
  }
  assert.equal(previous,0);
  assert.equal(cargo.visible,false);
  box.geometry.computeBoundingBox();
  const b=box.geometry.boundingBox.clone().applyMatrix4(box.matrixWorld);
  assert.deepEqual([box.position.x,box.position.z],[crate.x,crate.z]);
  assert.ok(b.min.x>=-10.5 && b.max.x<=-9.5 && b.min.z>=20.6 && b.max.z<=21.4);
  assert.ok(b.max.x-b.min.x>.98 && b.max.z-b.min.z>.75 && b.min.y<.03);
});

test('机头向北，西侧踏板上方实测舱门：待命停桨开门，先关舱再爬升，飞离才隐藏',()=>{
  const {root,update,mesh}=fixture();
  const hull=mesh('transport'),main=mesh('mainRotor'),tail=mesh('tailRotor');
  const at=new Vector3(step.x,1.48,step.z);
  const door=new Raycaster(at,new Vector3(1,0,0),0,.42);
  update(0,0,900);
  root.updateMatrixWorld();
  assert.deepEqual([hull.position.x,hull.position.z],[aircraft.x,aircraft.z]);
  assert.equal(hull.rotation.y,Math.PI);
  assert.ok(hull.visible && main.rotation.y===0 && tail.rotation.x===0);
  const tread=new Raycaster(at,new Vector3(0,-1,0)).intersectObject(hull)[0];
  assert.ok(tread.point.y>.5 && tread.point.y<.56);
  assert.equal(door.intersectObject(hull).length,0);
  update(0,12,912);
  root.updateMatrixWorld();
  assert.ok(hull.position.y<.03);
  assert.equal(door.intersectObject(hull)[0].object,mesh('hatch'));
  const mainAngle=main.rotation.y,tailAngle=tail.rotation.x;
  update(0,13,913);
  assert.notEqual(main.rotation.y,mainAngle);
  assert.notEqual(tail.rotation.x,tailAngle);
  for(let lift=14;lift<=duration;lift++) {
    const {y,z}=hull.position;
    update(0,lift,900+lift);
    assert.ok(hull.position.y>y && hull.position.z<z);
    assert.equal(hull.visible,lift<duration);
  }
  assert.ok(hull.position.y>=10 && hull.position.z<-12);
});

test('跳过空投、暂停重画、飞离后重试不残留姿态',()=>{
  const {root,update}=fixture();
  function pose(drop:number,lift:number,clock:number) {
    const {heroY}=update(drop,lift,clock);
    root.updateMatrixWorld();
    const parts:unknown[]=[];
    root.traverse(n=>parts.push([n.name,n.visible,n.matrixWorld.toArray()]));
    return {heroY,parts};
  }
  const start=pose(duration,0,0),skipped=pose(0,0,0),flight=pose(0,40,800);
  assert.deepEqual(pose(0,40,800),flight);
  pose(0,duration,850);
  assert.deepEqual(pose(duration,0,0),start);
  for(let drop=duration-1;drop>0;drop--) update(drop,0,0);
  assert.deepEqual(pose(0,0,0),skipped);
  assert.deepEqual(pose(0,40,800),flight);
});
