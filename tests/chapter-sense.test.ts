import assert from 'node:assert/strict';
import test from 'node:test';
import {createAlert} from '../src/chapter/alert';
import {clinicPoints, clinicLight, clinicSight} from '../src/chapter/clinic';
import {senseClinic} from '../src/chapter/clinic-sense';
import {operation} from '../src/chapter/mission';

const {south,porch,bedside}=clinicPoints;
const lobby={x:0,z:4};
const open={front:true,rear:true};
const shut={front:false,rear:true};
const drone=[{at:porch,power:40/operation.hz,radius:10}];
function hover(front:boolean) {
  let state=createAlert(clinicLight(south));
  for(let i=0;i<3*operation.hz;i++) state=senseClinic(state,south,{front,rear:true},[lobby],drone);
  return state;
}

test('只改变诊所前门：同一声音引向门廊，打开门且目视后才追前厅的人',()=>{
  const hidden=hover(false), visible=hover(true);
  assert.equal(hidden.level,2);
  assert.equal(hidden.intent,'investigate');
  assert.deepEqual(hidden.target,porch);
  assert.equal(hidden.lastSeen,undefined);
  assert.equal(visible.intent,'chase');
  assert.deepEqual(visible.target,lobby);
  assert.deepEqual(visible.lastHeard?.at,porch);
  assert.deepEqual(hover(false), hidden);
});

test('诊所关门或居民退入遮挡后，查旧目视点，不再复制屋内位置',()=>{
  const before=hover(true);
  const atDoor=senseClinic(before,south,shut,[{x:0,z:3.5}]);
  assert.equal(atDoor.intent,'search');
  assert.deepEqual(atDoor.target,lobby);
  const inside={x:0,z:3.5};
  assert.equal(clinicSight(inside,bedside,open),false);
  const behind=senseClinic(createAlert('inside'),inside,open,[bedside]);
  assert.equal(behind.intent,'idle');
  assert.equal(behind.target,undefined);
});

test('不能隔墙选择最近的人；视线畅通但超过视距也不能追击',()=>{
  const awakened=hover(false);
  const distant={x:-9,z:9};
  assert.ok(clinicSight(south,distant,shut));
  assert.equal(senseClinic(awakened,south,shut,[distant]).intent,'investigate');
  const further={x:-6,z:9};
  const selected=senseClinic(awakened,south,shut,[lobby,further]);
  assert.equal(selected.intent,'chase');
  assert.deepEqual(selected.target,further);
});
