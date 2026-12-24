import assert from 'node:assert/strict';
import test from 'node:test';
import { durations, rehearse } from '../src/chapter/rehearsal';

test('抵近时间能改变感知试算，无目视永远不是发现主角', () => {
  const responses = durations.map(seconds => rehearse('drone',seconds));
  assert.deepEqual(responses.map(r=>r.level),[0,1,2,3]);
  assert.deepEqual(responses.map(r=>r.intent),['idle','orient','investigate','investigate']);
});

test('反复比较从同一初态出发，改变假设不污染下一次', () => {
  const quiet = rehearse('foot',3);
  assert.equal(quiet.level,0);
  assert.equal(rehearse('drone',3).level,2);
  assert.deepEqual(rehearse('foot',3), quiet);
  assert.equal(rehearse('drone',1).level,0);
});
