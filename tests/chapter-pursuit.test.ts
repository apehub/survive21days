import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clinicPass,clinicPoints,clinicSight,thresholds} from '../src/chapter/clinic';
import {distance,pursue,walker} from '../src/chapter/pursuit';

const closed={front:false,rear:false},open={front:true,rear:false};
const loud=[{at:clinicPoints.porch,power:100,radius:20}];
test('direct controls share the path planner footprint; narrow gaps are not rays',()=>{
  const a={x:.52,z:6},b={x:.52,z:4};
  assert.equal(clinicSight(a,b,open),true);
  assert.equal(clinicPass(a,b,open),false);
  assert.equal(clinicPass(clinicPoints.porch,thresholds.front,open),true);
  assert.equal(clinicPass(clinicPoints.porch,thresholds.front,closed),false);
  assert.equal(clinicPass({x:0,z:3},{x:0,z:-2},open),false);
});
test('a sound does not authorize damage through a door, even at arm’s length',()=>{
  const w=walker({x:0,z:5.4}),hero={x:0,z:4.4};
  // Same two bodies and no motion toward a remote lure between samples.
  assert.equal(pursue(w,hero,closed,[{at:hero,power:100,radius:20}]),0);
  assert.equal(w.alert.intent,'investigate');
  assert.deepEqual(w.at,{x:0,z:5.4});
  assert.equal(pursue(w,hero,open,[]),20);
  assert.equal(w.alert.intent,'chase');
  assert.equal(pursue(w,hero,open,[]),0);
});
test('sealing the entry mid-chase stops tracking; reopening restores a real pursuit',()=>{
  const w=walker(clinicPoints.south),visible={x:0,z:4};
  pursue(w,visible,open,loud);
  for(let i=0;i<42;i++) {
    assert.equal(pursue(w,{x:3,z:3},closed,[]),0);
    assert.deepEqual(w.alert.target,visible);
    assert.ok(w.at.z>5.35);
  }
  let damage=0;
  for(let i=0;i<80;i++) damage+=pursue(w,visible,open,[]);
  assert.ok(w.at.z<5 && damage>0);
});
test('shortest walk stays outside the van and a frenzy has a recovery period',()=>{
  const w=walker({x:1,z:8}),target={x:9,z:8};
  for(let i=0;i<60;i++) {
    const before={...w.at};
    pursue(w,{x:-10,z:11},closed,[{at:target,power:150,radius:30}]);
    assert.ok(clinicPass(before,w.at,closed));
  }
  assert.equal(w.winded,30);
  const before={...w.at};
  pursue(w,{x:-10,z:11},closed,[]);
  assert.ok(distance(w.at,before)<=1.125/30+1e-8);
});
