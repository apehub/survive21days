import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/sim';

test('默认地图无作弊通关；相同地图不干预则失守',()=>{
  function run(deploy:boolean){
    const g=new Game(21);
    const towers=[[7,6],[9,6],[8,5],[8,7],[7,5],[9,7],[7,7],[9,5]];
    for(let tick=0;tick<2400;tick++){
      if(deploy&&g.s.phase==='day'&&tick%50===0){
        for(const b of g.s.buildings){if(['rescue','supply'].includes(b.type)&&g.s.food>=3)g.act('search',b.x,b.y);}
        while(g.s.wood>=25&&towers.length){const [x,y]=towers.shift()!;g.act('tower',x,y)}
      }
      g.step();
    }
    return g.s.phase;
  }
  assert.equal(run(true),'won');assert.equal(run(false),'lost');
});

test('噪音改变波次，诱饵改变行进方向',()=>{
  const g=new Game(21);g.act('lure',4,2);g.act('night');g.step();
  const other=new Game(21);other.act('search',3,3);other.act('search',2,9);other.act('night');other.step();
  assert.equal(other.s.enemies.length,g.s.enemies.length+1);
  const e=g.s.enemies[0];Object.assign(e,{x:4,y:5});g.step();assert.ok(e.y<5);
});
