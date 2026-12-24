import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun,relay,type Input} from '../src/chapter/field';
import {clinicPass} from '../src/chapter/clinic';
import {distance,walker} from '../src/chapter/pursuit';
import {dayLimit} from '../src/chapter/mission';
import type {ResidentId} from '../src/chapter/escort';

function walk(g:ClinicRun,n:number,dx=0,dz=0,fire:'none'|'active'|'visible'='none') {
  for(let i=0;i<n && !g.end;i++) {
    const foe=fire==='none'?undefined:g.enemies.filter(e=>e.hp && g.visible(e.at) && (fire==='visible'||e.alert.level>0))
      .sort((a,b)=>distance(g.at,a.at)-distance(g.at,b.at))[0];
    const a=g.at;
    g.step({dx,dz,shoot:!!foe,aim:foe?.at});
    assert.ok(clinicPass(a,g.at,g.doors));
    for(const p of g.convoy.people)if(p.hp && !p.arrived)assert.ok(distance(p.at,g.at)>=.68-1e-7,'no clipping into a resident');
  }
}
const interact=(g:ClinicRun)=>g.step({interact:true});
const send=(g:ClinicRun,ids:ResidentId[])=>g.step({orders:[{ids,kind:'move',to:relay}]});
function bedside(g:ClinicRun) {
  walk(g,45,0,-1);interact(g);walk(g,32,0,-1);walk(g,19,-1);
  assert.equal(g.pendingContact?.id,'yu');interact(g);walk(g,41,0,-1);walk(g,35,1);
  assert.equal(g.pendingContact?.id,'shen');interact(g);walk(g,11,1);
  assert.ok(g.canLift);assert.ok(g.convoy.people.every(p=>p.joined && !p.moving));
  return g;
}
function returnWithPatient(g:ClinicRun,cover=false) {
  const fire=cover?'active':'none';
  for(const [n,x,z] of [[69,-1,0],[62,0,1],[28,1,0],[115,0,1],[88,-1,0]])walk(g,n,x,z,fire);
  interact(g);
}
// Same four walkers, no spawns, no mobility cheats. All runs pause exactly 90 ticks
// after the first dispatch. Pre-clear adds 60 ticks before approaching the front door.
function trial({clear=false,split=false,cover=false,drone}:{clear?:boolean;split?:boolean;cover?:boolean;drone?:Input['drone']}={}) {
  const g=new ClinicRun('foot',true);g.step({drone});
  if(clear)walk(g,60,0,0,'visible');
  bedside(g);interact(g);
  assert.equal(g.combat.weapon,'pistol');
  send(g,split?['yu']:['yu','shen']);walk(g,89);
  if(split)send(g,['shen']);else g.step();
  returnWithPatient(g,cover);return g;
}

test('目击、按 E 接应、停留和提前收队分别记账，不提前揭示他人',()=>{
  const g=new ClinicRun('foot',true);
  assert.deepEqual(g.ledger,['其余线索未核实']);assert.deepEqual(g.convoy.debrief(),[]);
  walk(g,45,0,-1);interact(g);walk(g,32,0,-1);
  assert.deepEqual(g.ledger,['俞平 · 目击，未接应','其余线索未核实']);
  send(g,['yu']);assert.equal(g.convoy.people[0].order,'hold');
  walk(g,19,-1);interact(g);const a={...g.convoy.people[0].at};walk(g,64);
  assert.deepEqual(g.convoy.people[0].at,a);assert.match(g.ledger[0],/已接应，未到/);
  const tick=g.tick;g.step({standDown:true,shoot:true});g.step({interact:true});
  assert.equal(g.tick,tick);assert.equal(g.report.shots,0);assert.equal(g.end,'standDown');
  assert.doesNotMatch(g.ledger.join(),/沈岚|张伯/);
});
test('相同过门与返程，掩护让队尾脱险，但战士付出生命和手枪弹药',()=>{
  const alone=trial(),guard=trial({cover:true});
  assert.equal(alone.tick,guard.tick);assert.equal(guard.end,'relay');
  assert.deepEqual([alone.convoy.count,guard.convoy.count],[2,3]);
  assert.equal(alone.convoy.people[1].hp,0);assert.ok(guard.convoy.people[1].hp>0);
  assert.ok(guard.hp<alone.hp);assert.ok(guard.report.shots>0);assert.equal(guard.combat.rifle.mag,24);
  assert.deepEqual(guard.convoy.log.yu,alone.convoy.log.yu);
  assert.equal(guard.convoy.log.shen.exit,alone.convoy.log.shen.exit);
  assert.ok(guard.convoy.log.shen.exit>guard.convoy.log.yu.exit);
  assert.ok(guard.convoy.log.shen.arrived>guard.convoy.log.yu.arrived);
  assert.deepEqual(trial({cover:true}),guard);
});
test('同一床旁等候窗口，分批相隔三秒能以零用弹送齐；仍保留先清街无伤的反例',()=>{
  const together=trial(),split=trial({split:true}),pre=trial({clear:true});
  assert.equal(together.tick,split.tick);assert.equal(pre.tick-split.tick,60);
  assert.equal(together.report.shots+split.report.shots,0);
  assert.equal(together.convoy.log.yu.exit,split.convoy.log.yu.exit);
  assert.equal(split.convoy.log.shen.exit-together.convoy.log.shen.exit,90);
  assert.ok(together.report.firstPursuit<split.report.firstPursuit);
  assert.deepEqual([split.convoy.count,pre.convoy.count],[3,3]);
  assert.deepEqual([pre.hp,pre.report.shots,pre.convoy.log.shen.lost],[120,6,0]);
  assert.ok(split.hp<120);assert.ok(split.convoy.people.every(p=>p.hp===80));
  const protectedSplit=trial({split:true,cover:true});
  assert.equal(protectedSplit.convoy.count,3);assert.ok(protectedSplit.hp>split.hp);
  assert.equal(protectedSplit.tick,split.tick);
  assert.ok(protectedSplit.report.shots>0);
});
test('北窗和门廊的声源改变遇险顺序，阵亡不带走伤员也不抹掉此前交接',()=>{
  const north=trial({drone:'north'}),porch=trial({drone:'porch'});
  assert.equal(north.drone.left,1);assert.equal(porch.drone.left,1);
  assert.ok(north.convoy.log.yu.arrived);assert.ok(porch.convoy.log.yu.wounded);
  assert.ok(porch.report.firstPursuit<north.report.firstPursuit);
  assert.equal(porch.end,'recall');assert.equal(porch.convoy.patientAt,0);
  assert.equal(porch.carrying,false);assert.equal(porch.convoy.count,1);
  assert.ok(porch.convoy.log.shen.arrived);assert.match(porch.ledger.join(),/沈岚 · 街角已交接/);
});
test('先送张伯可再折返，已交接伤员不可重复背负；交接后人员不再受击',()=>{
  const g=new ClinicRun('foot',true);walk(g,60,0,0,'visible');bedside(g);interact(g);returnWithPatient(g);
  assert.equal(g.end,undefined);assert.equal(g.convoy.count,1);assert.ok(!g.canLift);
  interact(g);assert.ok(!g.carrying);walk(g,88,1);send(g,['yu','shen']);walk(g,240);
  assert.equal(g.convoy.count,3);assert.equal(g.end,'relay');
  const snapshot=JSON.stringify(g);g.step({shoot:true,standDown:true});assert.equal(JSON.stringify(g),snapshot);
});
test('同一步多只感染者须重选存活对象，死亡和日落都先于交接',()=>{
  const g=new ClinicRun('foot',true);const [yu,shen]=g.convoy.people;
  for(const p of [yu,shen]) {p.seen=p.joined=true;p.hp=1;}
  yu.at={x:0,z:3};shen.at={x:0,z:3.8};g.at={x:0,z:2.1};
  g.enemies=[walker({x:0,z:3.25}),walker({x:0,z:3.25})];g.step();
  assert.deepEqual([yu.hp,shen.hp],[0,0]);assert.equal(g.hp,120);
  for(const lethal of [true,false]) {
    const r=new ClinicRun('foot',true);r.tick=dayLimit-1;r.at={...relay};r.carrying=r.seen=true;
    r.hp=1;r.enemies=lethal?[walker({x:relay.x+.6,z:relay.z})]:[];
    if(lethal)r.enemies[0].alert.arousal=90;
    interact(r);assert.equal(r.end,lethal?'recall':'sunset');assert.equal(r.convoy.count,0);
  }
});
test('沈岚留守能自动照护，先走则无人处置，不能改变张伯的移动能力',()=>{
  for(const leave of [true,false]) {
    const g=bedside(new ClinicRun('foot',true));g.hp=96;
    if(leave)send(g,['shen']);walk(g,45);
    assert.equal(g.hp,leave?96:120);assert.equal(g.convoy.aid.packs,leave?2:1);
    assert.ok(g.onBed && !g.carrying);assert.equal(g.convoy.patientAt,0);
  }
});
