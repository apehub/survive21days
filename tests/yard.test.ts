import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Texture, Vector3, Mesh, Box3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Shift } from '../src/yard/session';
import { Actor } from '../src/yard/actor';
import { world, cellAt, type Kit, type Asset } from '../src/yard/field';

async function load(id:Asset){
  const bytes=readFileSync(new URL(`../art/review/yard/${id}.glb`,import.meta.url));
  return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')).scene;
}
test('seven local models load with paint, nonempty bounds and no displaced root',async()=>{
  for(const id of ['worker','depot','barrier','alder','stump','verge','stone'] as const){
    const scene=await load(id);
    const root=scene.getObjectByName(id);
    assert.ok(root && root.position.length()<.001,id);
    const bounds=new Box3().setFromObject(scene);
    assert.ok(!bounds.isEmpty() && Math.abs(bounds.min.y)<.01,id);
    scene.traverse(node=>{if(node instanceof Mesh)assert.ok(node.geometry.hasAttribute('color'));});
  }
});

test('world grid round trip, blocked trip, recovery, correct drop face and no double credit',()=>{
  const s=new Shift(false),w=s.sim.workers[0];
  for(let x=0;x<12;x++)for(let y=0;y<10;y++)assert.deepEqual(cellAt(world({x,y})),{x,y});
  for(let i=0;i<30&&w.load<4;i++)s.step();
  assert.equal(w.load,4);assert.ok(s.toggleRoad());
  for(let i=0;i<18;i++)s.step();
  assert.equal(s.sim.stock,0);assert.equal(w.load,4);assert.equal(w.state,'blocked-depot');
  assert.ok(s.toggleRoad());
  for(let i=0;i<150;i++){
    const before=s.sim.stock;
    s.step();if(s.sim.stock>before)assert.deepEqual([w.x,w.y],[2,4]);
  }
  assert.deepEqual(s.deliveries,[4,4,1]);assert.equal(s.sim.stock,9);
});

test('three assigned routes and a single group order both finish, no overlap',()=>{
  for(const auto of [true,false]){
    const shift=new Shift(true,auto);
    if(!auto)shift.command(shift.sim.trees[0]);
    for(let i=0;i<200;i++){
      shift.step();
      assert.equal(new Set(shift.sim.workers.map(w=>`${w.x},${w.y}`)).size,3);
    }
    assert.equal(shift.sim.stock,24);
  }
});

test('GLB axe reaches the bole on impact; each load node appears once, only after contact',async()=>{
  const kit={worker:await load('worker')} as Kit;
  const s=new Shift(false),w=s.sim.workers[0],a=new Actor(kit,new Texture(),1,w);
  const tree=world(s.sim.trees[0]);
  const axe=a.model.getObjectByName('axe') as Mesh;
  const p=axe.geometry.attributes.position;
  function range(){
    a.root.updateMatrixWorld(true);
    let min=Infinity;
    for(let j=0;j<p.count;j++){
      const v=new Vector3().fromBufferAttribute(p,j).applyMatrix4(axe.matrixWorld);
      if(v.y>.35&&v.y<1.42)min=Math.min(min,Math.hypot(v.z-tree.z,v.x-tree.x));
    }
    return min;
  }
  let hits=0;
  for(let i=0;i<100;i++){
    s.step();a.advance(w,s.sim.target(w.id));a.pose(.36,i,0,true);
    if(w.state==='harvesting'){
      hits++;assert.equal(a.shownLoad,w.load-1);assert.ok(range()>.55);
      a.pose(.68,i,0,true);assert.ok(range()<.15,'axe misses trunk');
    }
    a.pose(.99,i,1,true);assert.equal(a.shownLoad,w.load);
    for(let j=1;j<=4;j++)assert.equal(a.model.getObjectByName('log'+j)?.visible,j<=w.load);
  }
  assert.equal(hits,9);assert.equal(s.sim.stock,9);
});
