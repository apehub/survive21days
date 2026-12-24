import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Aid} from '../src/chapter/aid';

const person=(x:number,z:number,hp=80)=>({at:{x,z},hp,joined:true,arrived:false,moving:false,evading:false});
const front={front:true,rear:false},closed={front:false,rear:false};
test('连续照护 45 步，换人、受击、移动或暂避中断，不浪费消耗品',()=>{
  const aid=new Aid(),medic=person(0,3),yu=person(1,3,40),hero=person(-1,3,96);
  for(let i=0;i<44;i++) aid.step(medic,yu,hero,front,false);
  assert.equal(aid.target,'yu');assert.equal(yu.hp,40);
  aid.step(medic,yu,hero,front,true);assert.equal(aid.ticks,0);
  yu.moving=true;aid.step(medic,yu,hero,front,false);assert.equal(aid.target,'hero');
  medic.evading=true;aid.step(medic,yu,hero,front,false);assert.equal(aid.ticks,0);
  medic.evading=yu.moving=false;
  for(let i=0;i<135;i++) aid.step(medic,yu,hero,front,false);
  assert.equal(yu.hp,80);assert.equal(hero.hp,96);assert.equal(aid.packs,0);assert.equal(aid.treated,40);
});
test('不开门不能照护，离场、倒下与未接应人员不纳入，医生不能复活战士',()=>{
  const aid=new Aid(),medic=person(0,4.4),yu=person(0,5.4,10),hero=person(.6,3.6,0);
  for(let i=0;i<50;i++) aid.step(medic,yu,hero,closed,false);
  assert.equal(aid.ticks,0);assert.equal(hero.hp,0);assert.equal(yu.hp,10);
  for(const state of [{arrived:true},{joined:false},{hp:0}]) {
    aid.step(medic,{...yu,...state},hero,front,false);assert.equal(aid.target,undefined);
  }
  for(let i=0;i<45;i++) aid.step(medic,yu,hero,front,false);
  assert.equal(yu.hp,34);assert.equal(aid.packs,1);
});
