import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clinicPoints} from '../src/chapter/clinic';
import {operation} from '../src/chapter/mission';
import {pursue,pursueGroup,walker} from '../src/chapter/pursuit';

const closed={front:false,rear:false},open={front:true,rear:false};
const lobby={x:0,z:3};

test('近身只伤最近一人，同距按名单顺序；冷却结束重新选人',()=>{
  const w=walker(lobby),hero={x:1,z:3},first={x:-.75,z:3},second={x:0,z:2.25};
  assert.deepEqual(pursueGroup(w,[hero,first,second],open,[]),{damage:12,index:1});
  assert.deepEqual(w.alert.target,first);
  assert.equal(w.cooldown,39);
  const next=[hero,{x:-1,z:3},second];
  for(let i=1;i<39;i++) {
    assert.deepEqual(pursueGroup(w,next,open,[]),{damage:0});
    assert.equal(w.cooldown,39-i);
    assert.deepEqual(w.alert.target,second);
  }
  assert.deepEqual(pursueGroup(w,next,open,[]),{damage:12,index:2});
  assert.deepEqual(pursueGroup(walker(lobby),next.slice(0,2),open,[]),{damage:12,index:0});
});

test('关门只伤外面稍远的人；开门后最近的目标变为门内的人',()=>{
  const at={x:0,z:5.4},inside={x:0,z:4.4},outside={x:1.02,z:5.4};
  assert.deepEqual(pursueGroup(walker(at),[inside,outside],closed,[]),{damage:12,index:1});
  assert.deepEqual(pursueGroup(walker(at),[inside,outside],open,[]),{damage:12,index:0});
  const w=walker(at);
  w.cooldown=2;
  pursueGroup(w,[inside],open,[]);
  assert.deepEqual(pursueGroup(w,[inside],closed,[]),{damage:0});
  assert.equal(w.alert.intent,'search');
  assert.deepEqual(w.alert.target,inside);
  assert.equal(w.cooldown,0);
});

test('无人可见仍处理声音，隔墙贴近的声源不是命中对象',()=>{
  const w=walker({x:0,z:1.3}),hidden={x:0,z:.3};
  const sound={at:hidden,power:100,radius:10};
  assert.deepEqual(pursueGroup(w,[hidden],open,[sound]),{damage:0});
  assert.equal(w.alert.intent,'investigate');
  assert.equal(w.alert.lastSeen,undefined);
  assert.deepEqual(pursueGroup(w,[],open,[{...sound,at:lobby}]),{damage:0});
  assert.deepEqual(w.alert.target,lobby);
  assert.equal(w.cooldown,0);
});

test('居民拐过隔墙后仅查旧点，移出名单也不追踪或伤人，记忆按步过期',()=>{
  const w=walker({x:0,z:1.3}),resident={x:-1.2,z:1.3},seen={...resident};
  pursueGroup(w,[clinicPoints.bedside,resident],open,[]);
  assert.equal(w.alert.intent,'chase');
  resident.z=0;
  assert.deepEqual(pursueGroup(w,[resident],open,[]),{damage:0});
  assert.equal(w.alert.intent,'search');
  assert.deepEqual(w.alert.target,seen);
  for(let i=1;i<4*operation.hz;i++) assert.deepEqual(pursueGroup(w,[],open,[]),{damage:0});
  assert.equal(w.alert.intent,'idle');
  assert.equal(w.alert.target,undefined);
  assert.ok(Math.hypot(w.at.x-seen.x,w.at.z-seen.z)<.1);
});

test('多人不重复积累声音或推进追击；单人与同一最近目标的多人状态一致',()=>{
  const single=walker(clinicPoints.south),group=walker(clinicPoints.south);
  const people=[{x:-6,z:9},clinicPoints.porch,{x:0,z:5.5}];
  const sounds=[{at:clinicPoints.south,power:15,radius:4}];
  for(let i=0;i<35;i++) {
    const sound=i<2?sounds:[];
    const damage=pursue(single,clinicPoints.porch,open,sound);
    const result=pursueGroup(group,people,open,sound);
    assert.deepEqual(result,damage?{damage,index:1}:{damage:0});
    assert.deepEqual(group,single);
    if(i===0) assert.equal(group.alert.level,0);
    if(i===1) assert.equal(group.at.z,9-2/operation.hz);
  }
  assert.ok(group.cooldown>0);
});
