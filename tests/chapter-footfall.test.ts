import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ClinicRun,type Input} from '../src/chapter/field';
import {dayLimit} from '../src/chapter/mission';
import {walker} from '../src/chapter/pursuit';

const E={interact:true},W={dz:-1},S={dz:1},A={dx:-1},D={dx:1};
function start(){
  const g=new ClinicRun('foot','air');
  g.step({skipDrop:true});
  return g;
}
function loaded(){
  const g=start();g.enemies=[];
  g.at={x:3.2,z:-.8};g.step(E);
  assert.ok(g.carrying);
  return g;
}
function approach(){
  const g=start();
  function walk(n:number,key:Input){for(let i=0;i<n;i++)g.step(key);}
  walk(80,D);walk(130,W);g.step(E);walk(32,W);walk(19,A);g.step(E);
  walk(41,W);walk(35,D);g.step(E);walk(11,D);g.step(E);
  assert.ok(g.tick===352 && g.carrying && g.convoy.people.every(p=>p.joined));
  assert.equal(g.footfall,undefined);
  return g;
}

test('only successful loaded movement advances the brace; the last landing is a frozen position, not a live target',()=>{
  const plain=start();plain.step({...D,sprint:true});
  assert.ok(plain.moving);assert.equal(plain.footfall,undefined);
  const g=loaded();g.at={x:0,z:5.45};g.step(W);
  const first=g.footfall!;
  assert.deepEqual(first,{tick:2,at:g.at});assert.notEqual(first.at,g.at);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.at) && !Object.isFrozen(g.at));
  const at={...g.at};
  for(let i=0;i<31;i++){
    g.step(i%2?W:{}); // The closed door blocks every northward attempt.
    assert.ok(!g.moving);assert.deepEqual(g.at,at);assert.equal(g.footfall,first);
  }
  for(let i=0;i<13;i++){g.step(S);assert.equal(g.footfall,first);}
  g.step(S);assert.deepEqual(g.footfall,{tick:47,at:g.at});
  assert.notEqual(g.footfall,first);assert.deepEqual(first,{tick:2,at});
});

test('a quick drop replaces the pistol notice; immediately lifting again clears the trail but keeps the cadence',()=>{
  const g=approach();g.step(S);assert.equal(g.footfall?.tick,353);
  assert.match(g.notice!.text,/仅能用手枪/);
  g.step({lower:true});assert.ok(!g.carrying && g.canLift);
  assert.equal(g.notice!.text,'已放下张伯 · 仍需转移');assert.equal(g.footfall,undefined);
  g.step(E);assert.ok(g.carrying);assert.equal(g.footfall,undefined);
  for(let i=0;i<13;i++){g.step(S);assert.equal(g.footfall,undefined);}
  g.step(S);assert.deepEqual(g.footfall,{tick:369,at:g.at});
});

test('a rejected drop keeps the last landing; a successful drop cannot replace an attack notice',()=>{
  const g=loaded();g.at={x:0,z:15};g.step(S);const first=g.footfall;
  const foe=walker({x:0,z:g.at.z+.65});g.enemies=[foe];
  g.step({lower:true});assert.ok(g.carrying && first);assert.equal(g.footfall,first);
  assert.match(g.notice!.text,/仍在背负/);
  foe.alert.arousal=90;g.step();const hit=g.notice;
  assert.match(hit!.text,/遭到攻击/);
  g.enemies=[];g.step({lower:true});assert.ok(!g.carrying);
  assert.equal(g.footfall,undefined);assert.equal(g.notice,hit);
});

test('handoff, same-step loss of load, recall, sunset and a fresh deployment never show an old landing',()=>{
  const g=loaded();g.at={x:4.98,z:20};g.step(D);assert.ok(g.footfall);
  g.step(E);assert.ok(g.convoy.patientAt);assert.equal(g.footfall,undefined);
  const drop=loaded();drop.at={x:0,z:15};drop.step({...S,lower:true});
  assert.ok(drop.moving && !drop.carrying);assert.equal(drop.footfall,undefined);
  for(const end of ['sunset','recall']){
    const h=loaded();h.at={x:0,z:15};h.step(S);assert.ok(h.footfall);
    if(end==='sunset')h.tick=dayLimit-1;
    else {h.hp=1;h.enemies=[walker({x:0,z:15.8})];h.enemies[0].alert.arousal=90;}
    h.step();assert.equal(h.end,end);assert.equal(h.footfall,undefined);
  }
  assert.equal(start().footfall,undefined);
});

test('both doors keep E first and warn only while loaded; a nearby resident still has priority',()=>{
  for(const [name,at] of [['正门',{x:0,z:6}],['后门',{x:3,z:-6}]] as const){
    for(const carrying of [false,true]){
      const g=carrying?loaded():start();g.enemies=[];g.at={...at};
      const warning=carrying?' · 负重脚步可能惊醒感染者':'';
      for(const verb of ['开','关']){
        assert.equal(g.action,`E  ${verb}${name}${warning}`);g.step(E);
      }
    }
  }
  const g=loaded();g.at={x:0,z:6};g.convoy.people[0].at={x:0,z:6.9};g.step();
  assert.match(g.action,/^E  接应俞平/);g.step(E);
  assert.ok(g.convoy.people[0].joined && !g.doors.front);
  assert.equal(g.action,'E  开正门 · 负重脚步可能惊醒感染者');
});

test('unmodified front-door approach: pausing at 642 retains the landing at 640 and delays the next to 684',()=>{
  const g=approach(),ticks:number[]=[];
  function walk(n:number,key:Input={}){
    for(let i=0;i<n;i++){
      g.step(key);
      if(g.footfall?.tick===g.tick)ticks.push(g.tick);
    }
  }
  g.step({orders:[{kind:'move',ids:['yu','shen'],to:g.objective}]});walk(90);
  walk(69,A);walk(62,S);walk(28,D);walk(40,S);
  assert.equal(g.tick,642);assert.equal(g.action,'E  关正门 · 负重脚步可能惊醒感染者');
  assert.deepEqual(ticks,[444,458,472,486,500,514,528,542,556,570,584,598,612,626,640]);
  const landing=g.footfall;walk(30);assert.equal(g.footfall,landing);
  walk(15,D);walk(39,S);assert.deepEqual(ticks.slice(15),[684,698,712,726]);
});
