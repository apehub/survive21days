import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ClinicRun,relay,type Input} from '../src/chapter/field';
import {dayLimit} from '../src/chapter/mission';
import {clinicPass,clinicPoints} from '../src/chapter/clinic';
import {distance,walker} from '../src/chapter/pursuit';

function walk(g:ClinicRun,n:number,dx=0,dz=0,extra:Input={}) {
  for(let i=0;i<n;i++) {
    const a=g.at; g.step({dx,dz,...extra});
    assert.ok(clinicPass(a,g.at,g.doors),'step through scenery');
  }
}
function arrive(g=new ClinicRun()) {
  walk(g,45,0,-1); assert.equal(g.nearDoor,'front');
  g.step({interact:true}); walk(g,32,0,-1);
  assert.equal(g.seen,false); assert.equal(g.canLift,false);
  walk(g,19,-1); walk(g,41,0,-1); walk(g,46,1);
  assert.ok(g.canLift && g.onBed);
  return g;
}
function carryBack(g:ClinicRun) {
  g.step({interact:true});
  assert.equal(g.combat.weapon,'pistol');
  walk(g,69,-1); walk(g,62,0,1); walk(g,28,1); walk(g,115,0,1);
}

test('walk the actual southern entrance, reach the patient, then carry and hand over at street level',()=>{
  const g=arrive();
  // Keep aim at the immediate threat instead of spawning or deleting enemies.
  carryBack(g);
  for(let i=0;i<200 && !g.canRelay && !g.end;i++) {
    const foe=g.enemies.filter(e=>e.hp>0 && g.visible(e.at) && distance(e.at,g.at)<6)
      .sort((a,b)=>distance(a.at,g.at)-distance(b.at,g.at))[0];
    g.step({dx:relay.x-g.at.x,dz:relay.z-g.at.z,aim:foe?.at,shoot:!!foe,reload:!g.combat.pistol.mag && !g.combat.reload});
  }
  assert.ok(g.canRelay); assert.equal(g.end,undefined);
  g.step({interact:true}); assert.equal(g.end,'relay'); assert.ok(!g.carrying);
  const done=JSON.stringify(g); g.step({shoot:true}); assert.equal(JSON.stringify(g),done);
});
test('same entrance: return alone vs braced steps with a patient, same sun and same door',()=>{
  const alone=arrive(),loaded=arrive();
  walk(alone,46,-1);walk(alone,41,0,1);walk(alone,19,1);walk(alone,77,0,1);
  carryBack(loaded);
  assert.ok(distance(alone.at,loaded.at)<.3);
  assert.equal(alone.report.firstPursuit,0);
  assert.ok(loaded.report.firstPursuit>0);
  assert.equal(loaded.combat.rifle.mag,24);
  const clone=arrive(); carryBack(clone); assert.deepEqual(clone,loaded);
});
test('counterexample: two seconds watching the open street can make both passes safe',()=>{
  const g=new ClinicRun();
  for(let i=0;i<60;i++) {
    const e=g.enemies.filter(e=>e.hp && g.visible(e.at)).sort((a,b)=>distance(a.at,g.at)-distance(b.at,g.at))[0];
    g.step({aim:e?.at,shoot:!!e});
  }
  assert.equal(g.enemies.filter(e=>!e.hp).length,2);
  arrive(g); carryBack(g); walk(g,88,-1);g.step({interact:true});
  assert.equal(g.end,'relay');assert.equal(g.hp,120);assert.equal(g.report.shots,6);
  const direct=arrive();carryBack(direct);walk(direct,88,-1);direct.step({interact:true});
  assert.equal(direct.end,'relay');assert.ok(direct.hp<g.hp);
  assert.equal(g.tick-direct.tick,60);
});
test('loaded sprint is capped; hands, patient, and ammunition cannot be duplicated',()=>{
  const g=arrive(); g.step({interact:true});
  const start=g.at; walk(g,15,-1,0,{sprint:true,swap:true,melee:true});
  assert.ok(Math.abs(distance(start,g.at)-1)<1e-6);
  assert.equal(g.combat.weapon,'pistol'); assert.equal(g.report.swings,0);
  assert.deepEqual(g.patient,g.at);
  g.step({lower:true});assert.ok(!g.carrying && !g.onBed && g.canLift);
  g.step({interact:true});assert.ok(g.carrying);
});
test('a blocked drop keeps the passenger; death precedes handover even on the last step',()=>{
  const g=arrive(); g.step({interact:true});
  g.at={...relay}; g.enemies=[walker({x:relay.x+.5,z:relay.z})];
  g.step({lower:true}); assert.ok(g.carrying);
  g.enemies[0].alert.arousal=80;g.hp=1;g.tick=dayLimit-1;
  g.step({interact:true}); assert.equal(g.end,'recall'); assert.ok(!g.carrying);
  const h=new ClinicRun();h.tick=dayLimit-1;h.step();assert.equal(h.end,'sunset');
});
test('doors refuse an occupied threshold; a closed clinic never reveals the patient',()=>{
  const g=new ClinicRun(); walk(g,100,0,-1);assert.ok(!g.seen);
  g.step({interact:true}); walk(g,5,0,-1); g.step({interact:true});
  assert.ok(g.doors.front);assert.match(g.notice!.text,/门口有人/);
  const rear=new ClinicRun();rear.at={...clinicPoints.north,z:-6};
  rear.step({interact:true});assert.ok(rear.doors.rear && !rear.seen);
});
test('cutting away a roof at the porch does not reveal the lobby or the ward',()=>{
  const g=new ClinicRun();walk(g,45,0,-1);
  assert.deepEqual(g.explored,{lobby:false,ward:false});
  g.step({interact:true});walk(g,32,0,-1);
  assert.deepEqual(g.explored,{lobby:true,ward:false});
  walk(g,19,-1);walk(g,41,0,-1);walk(g,46,1);
  assert.deepEqual(g.explored,{lobby:true,ward:true});
  assert.ok(g.seen);
});
test('the signed approach changes sortie count, flight, dated evidence and local arousal, not the indoor roster',()=>{
  const a=new ClinicRun('foot'),b=new ClinicRun('drone');
  walk(a,300);walk(b,300);
  assert.equal(a.drone.left,2); assert.equal(b.drone.left,1);
  assert.equal(a.clue,'');assert.ok(b.clue && b.clueAt>0);
  assert.equal(b.seen,false);assert.doesNotMatch(b.clue,/张伯|沈岚|病床/);
  assert.ok(b.enemies[2].alert.level>a.enemies[2].alert.level || distance(b.enemies[2].at,a.enemies[2].at)>.1);
});
