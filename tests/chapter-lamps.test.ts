import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ClinicRun} from '../src/chapter/field';
import {duration} from '../src/chapter/airlift';
import {dayLimit} from '../src/chapter/mission';
import {walker} from '../src/chapter/pursuit';

const interact={interact:true};
const ward={x:1.65,z:-1.35},hatch={x:4.98,z:20};
const blank={witness:'',reply:''};
function start() {
  const g=new ClinicRun('foot','air');g.step({skipDrop:true});g.enemies=[];return g;
}

// Keep the routes short; contact, handoff, queueing and tickets still run through the field.
function review(ids:readonly ('yu'|'shen'|'zhang')[]) {
  const g=start(),[yu,shen]=g.convoy.people;
  if(ids.includes('yu')) {g.at={x:-1.7,z:3.35};g.step(interact);}
  g.at={...ward};g.step(ids.includes('shen')?interact:{});
  if(ids.includes('zhang')) {
    g.at={x:3.2,z:-.8};g.step(interact);g.at={...hatch};g.step(interact);
  }
  g.at={x:2,z:18};
  if(yu.joined)yu.at={x:3.25,z:20};
  if(shen.joined)shen.at={x:4.1,z:20};
  const walkers=g.convoy.people.filter(p=>p.joined).map(p=>p.id);
  if(walkers.length)g.step({orders:[{kind:'move',ids:walkers,to:g.objective}]});
  for(let i=0;i<40;i++)g.step();
  g.at={...hatch};g.step(interact);assert.ok(g.air!.review);
  assert.deepEqual(g.air!.boarded.map(t=>t.id).sort(),[...ids].sort());
  return g;
}

test('未见或仅目击不泄露原话，接应后保留原话；地面演练不出空运记录',()=>{
  const g=start();assert.deepEqual(g.convoy.lampRecord,blank);
  g.at={...ward};g.step();assert.equal(g.pendingContact?.id,'shen');
  const prior=g.convoy.lampRecord;assert.deepEqual(prior,blank);
  g.step(interact);const record=g.convoy.lampRecord;
  assert.ok(Object.isFrozen(record));assert.equal(record.witness,g.notice?.text);
  assert.match(record.witness,/沈岚.*两盏灯/);assert.equal(record.reply,'');
  assert.deepEqual(prior,blank);
  const ground=new ClinicRun('foot',true);ground.at={...ward};ground.step(interact);
  assert.ok(ground.convoy.log.shen.joined);assert.deepEqual(ground.convoy.lampRecord,blank);
});

test('当面接应时遇袭，现场提示被打断仍能回看原话',()=>{
  const g=start();g.at={...ward};g.enemies=[walker({x:1.1,z:-1.35})];g.enemies[0].alert.arousal=90;
  g.step(interact);assert.match(g.notice!.text,/遭到攻击/);
  assert.match(g.convoy.lampRecord.witness,/沈岚.*两盏灯/);assert.equal(g.convoy.lampRecord.reply,'');
});

test('空载、单人或两张错配票均无回执；沈岚与张伯真实飞离即有回执，不要求俞平',()=>{
  for(const ids of [[],['yu'],['shen'],['zhang'],['yu','shen'],['yu','zhang'],['shen','zhang'],['yu','shen','zhang']] as const) {
    const g=review(ids),before=g.convoy.lampRecord;
    assert.equal(before.reply,'');assert.equal(!!before.witness,ids.some(id=>id==='shen'));
    g.step({departure:'confirm'});
    for(let i=1;i<duration;i++) {
      assert.deepEqual(g.convoy.lampRecord,before);g.step();
    }
    assert.equal(g.end,'departed');assert.equal(before.reply,'');
    const both=ids.some(id=>id==='shen') && ids.some(id=>id==='zhang');
    assert.equal(g.convoy.lampRecord.reply,both?'邻组侦察员：“收到。昨天只看清了第一盏。”':'',ids.join('/'));
    assert.equal(g.convoy.lampRecord.witness,before.witness);
  }
});

test('沈岚与张伯已登机仍可能日落或回传，保留原话但不生成回执',()=>{
  for(const lethal of [false,true]) {
    const g=review(['shen','zhang']);g.tick=dayLimit-duration;
    if(lethal){g.hp=1;g.enemies=[walker({x:4.2,z:20})];g.enemies[0].alert.arousal=90;}
    g.step({departure:'confirm'});
    for(let i=1;i<duration;i++)g.step();
    assert.equal(g.end,lethal?'recall':'sunset');assert.equal(g.air!.evacuated,0);
    assert.match(g.convoy.lampRecord.witness,/两盏灯/);assert.equal(g.convoy.lampRecord.reply,'');
  }
});
