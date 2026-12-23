import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Box3, Mesh} from 'three';

const models={
  'cast/hero':['hero','head','rifle','satchel','spine','armL','armR','hipL','hipR'],
  'cast/infected':['infected','spine','head','armL','armR','hipL','hipR'],
  'cast/officer':['officer','spine','head','armL','armR','hipL','hipR'],
  'flight/flight':['transport','hatch','mainRotor','tailRotor','canopy','crate','cargoCanopy'],
  'props/props':['panel','panelLeaf','radio','radioSignal','coil','mine']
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
});
