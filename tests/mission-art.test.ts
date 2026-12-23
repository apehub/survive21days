import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Box3, Mesh, Vector3} from 'three';
import {contact,dist,hatchAt,landing,liftHeading,sites} from '../src/mission/level';

const models={
  'cast/hero':['hero','head','rifle','satchel','spine','armL','armR','hipL','hipR'],
  'cast/infected':['infected','spine','head','armL','armR','hipL','hipR'],
  'cast/officer':['officer','spine','head','armL','armR','hipL','hipR'],
  'flight/flight':['transport','hatch','mainRotor','tailRotor','canopy','crate','cargoCanopy'],
  'props/props':['panel','panelLeaf','radio','radioSignal','coil','mine'],
  'props/refuge':['refuge','slideL','slideR']
};
for(const [file,names] of Object.entries(models))test(`审核件 ${file} 可离线加载且保留原点、独立节点和绘色`,async()=>{
  const bytes=Uint8Array.from(readFileSync(new URL(`../art/review/${file}.glb`,import.meta.url)));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer,'');
  for(const name of names){
    const matches=scene.getObjectsByProperty('name',name);assert.equal(matches.length,1,name);
    const n=matches[0];assert.ok(n instanceof Mesh && n.geometry.hasAttribute('color'),name);
    assert.ok(!new Box3().setFromObject(n.clone()).isEmpty());
  }
  const box=new Box3().setFromObject(scene);
  assert.ok(Math.abs(box.min.y)<.03);
  if(file.startsWith('cast/'))assert.ok(box.max.y>1.6&&box.max.y<2.1);
  if(file==='flight/flight'){
    const hull=scene.getObjectByName('transport')!,door=scene.getObjectByName('hatch')!;
    for(const s of sites){
      const h=landing(s),step=hatchAt(s);
      hull.position.set(h.x,.3,h.z);hull.rotation.y=liftHeading(s);
      const threshold=door.getWorldPosition(new Vector3());
      assert.ok(dist(step,threshold)<.28,`${s.name} 踏板应在滑动舱门外`);
      assert.ok(dist(step,contact(s))<dist(h,contact(s)));
    }
  }
  if(file==='props/refuge'){
    const left=scene.getObjectByName('slideL')!,right=scene.getObjectByName('slideR')!;
    assert.ok(Math.abs(left.position.z-5.4)<.01 && Math.abs(right.position.z-5.4)<.01);
    const gap=()=>new Box3().setFromObject(right).min.x-new Box3().setFromObject(left).max.x;
    assert.ok(Math.abs(gap())<.05);left.position.x-=1.04;right.position.x+=1.04;
    assert.ok(gap()>2 && box.max.x<2.4 && box.min.x> -2.4);
  }
});
