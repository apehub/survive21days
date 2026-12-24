import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fitTag,tagLead,type Rect} from '../src/chapter/tag-layout';

const screen={width:960,height:650};
const label={x:480,y:300,width:76,height:24};
function separate(a:Rect,b:Rect) {
  assert.ok(a.left>=b.right+5 || b.left>=a.right+5 || a.top>=b.bottom+5 || b.top>=a.bottom+5);
}

test('an unobstructed label returns to its projected bottom centre, without a leader',()=>{
  const box=fitTag(label,screen,[],{dx:0,dy:-30});
  assert.deepEqual(box,{left:442,right:518,top:276,bottom:300,dx:0,dy:0});
  assert.equal(tagLead(label,box),undefined);
});

// Rounded projected anchors from the two care routes; sizes here are illustrative, not DOM measurements.
test('553: the bedside waypoint shifts only enough to clear the medic',()=>{
  const medic=fitTag({...label,x:483,y:303},screen,[]);
  const guide={x:539,y:309,width:74,height:28};
  const box=fitTag(guide,screen,[medic]);
  separate(box,medic);
  assert.equal(box.dx,24);assert.equal(box.dy,0);
  assert.deepEqual(fitTag(guide,screen,[medic],box),box);
});

test('1199: the fallen resident clears the roster, while the medic and guide avoid the fixed threat',()=>{
  const roster=Object.freeze({left:19.1875,top:135,right:199.1875,bottom:370});
  const danger=Object.freeze({left:577,top:243,right:653,bottom:266});
  const blocked:Rect[]=[roster,danger];
  const fallen={...label,x:199,y:337};
  const yu=fitTag(fallen,screen,blocked);
  assert.equal(yu.left,roster.right+5);assert.equal(yu.dy,0);
  const lead=tagLead(fallen,yu);
  assert.ok(lead);
  assert.ok(Math.abs(lead.x+lead.length*Math.cos(lead.angle)-fallen.x)<1e-6);
  assert.ok(Math.abs(lead.y+lead.length*Math.sin(lead.angle)-fallen.y)<1e-6);
  blocked.push(yu);
  const shen=fitTag({...label,x:657,y:242},screen,blocked);
  assert.equal(shen.bottom,danger.top-5);
  blocked.push(shen);
  blocked.push(fitTag({x:622,y:309,width:74,height:28},screen,blocked));
  for(const [i,box] of blocked.entries())for(const other of blocked.slice(i+1))separate(box,other);
});

test('crossing obstacles require displacement on both axes; the lead stays short',()=>{
  const blocked=[{left:0,right:510,top:0,bottom:650},{left:0,right:960,top:0,bottom:365}];
  const box=fitTag(label,screen,blocked);
  assert.equal(box.left,515);assert.equal(box.top,370);
  assert.equal(tagLead(label,box)?.length,48);
  for(const obstacle of blocked)separate(box,obstacle);
});

test('coincident names, warning and guide stay separate inside the viewport',()=>{
  for(const viewport of [screen,{width:1440,height:900}]) {
    const placed:Rect[]=[];
    for(let i=0;i<4;i++) {
      const box=fitTag({...label,x:viewport.width-20,y:15},viewport,placed);
      assert.ok(box.left>=5 && box.right<=viewport.width-5 && box.top>=5 && box.bottom<=viewport.height-5);
      for(const prev of placed)separate(box,prev);
      placed.push(box);
    }
  }
});

test('small changes near a tie keep the previous side without accumulating offsets',()=>{
  const fixed=[{left:442,right:518,top:276,bottom:300}];
  const above=fitTag({...label,y:299},screen,fixed);
  assert.equal(above.dy,-28);
  const moved={...label,y:301};
  assert.equal(fitTag(moved,screen,fixed).dy,28);
  const stable=fitTag(moved,screen,fixed,above);
  assert.equal(stable.dy,-30);
  assert.deepEqual(fitTag(moved,screen,fixed,stable),stable);
  assert.equal(fitTag({...label,y:312},screen,fixed,stable).dy,17);
});

test('when no slot is free, keep a deterministic visible rectangle rather than suppressing the tag',()=>{
  const blocked=[{left:0,top:0,right:screen.width,bottom:screen.height}];
  assert.deepEqual(fitTag(label,screen,blocked),fitTag(label,screen,[]));
  const nearFull=[{...blocked[0],left:52,right:screen.width-30}];
  assert.equal(fitTag(label,screen,nearFull).left,5);
});
