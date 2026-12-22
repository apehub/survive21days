import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/sim';
import {save,load} from '../src/save';
function store(){let value:string|null=null;return {getItem:()=>value,setItem:(_key:string,next:string)=>{value=next}}}
test('无存档、旧版拒绝覆盖及损坏状态拒读',()=>{
  const local=store();assert.equal(load(local),null);
  local.setItem('', '{"version":2}');assert.throws(()=>save(new Game(),local));assert.equal(local.getItem(),'{"version":2}');
  local.setItem('', '{"version":1,"state":{}}');assert.throws(()=>load(local));
});
test('夜战存档读回后可继续模拟',()=>{
  const local=store(),game=new Game(21);game.act('night');
  for(let i=0;i<72;i++)game.step();save(game,local);
  const restored=load(local);assert.ok(restored);
  for(let i=0;i<100;i++){game.step();restored.step()}
  assert.deepEqual(restored.s,game.s);
});
