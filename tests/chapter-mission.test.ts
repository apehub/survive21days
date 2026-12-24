import test from 'node:test';
import assert from 'node:assert/strict';
import { daylight, dayLimit, detailSize, initialDesk, issue, leads, operation, sites } from '../src/chapter/mission';

test('第七小队按任务派遣，整队取实际在编人数，不预设为六人', () => {
  assert.equal(operation.deployment, 1);
  assert.deepEqual(([1, 2, 3, 'squad'] as const).map(d => detailSize(d, 5)), [1, 2, 3, 5]);
  assert.equal(detailSize('squad', 8), 8);
  assert.throws(() => detailSize(3, 2));
  assert.throws(() => detailSize('squad', 0));
  assert.throws(() => detailSize(1, 1.5));
});

test('单白天钟按模拟步计，在日落截断，不自动进入旧关的下一天', () => {
  assert.equal(dayLimit, 21600);
  assert.deepEqual(daylight(0), {time:'06:00', remaining:720, sunset:false});
  assert.equal(daylight(29).time,'06:00');
  assert.equal(daylight(30).time,'06:01');
  assert.equal(daylight(dayLimit / 2).time,'12:00');
  assert.deepEqual(daylight(dayLimit-1), {time:'17:59', remaining:1, sunset:false});
  assert.deepEqual(daylight(dayLimit), {time:'18:00', remaining:0, sunset:true});
  assert.deepEqual(daylight(dayLimit+1),daylight(dayLimit));
  for (const t of [-1, 0.5, NaN]) assert.throws(() => daylight(t));
});

test('三条线索和两种接近方式各生成不同的第一步，不把求救登记当作目视名单', () => {
  const starts = new Set<string>();
  for (const site of sites) for (const mode of ['foot','drone'] as const) {
    const intel=issue(initialDesk,{type:'site',value:site});
    const brief=issue(issue(intel,{type:'accept'}),{type:'mode',value:mode});
    const confirmed=issue(brief,{type:'confirm'});
    assert.equal(confirmed.stage, 'order');
    assert.equal(confirmed.order.site,site);
    assert.equal(confirmed.order.mode,mode);
    assert.equal(confirmed.order.objective, leads[site][mode]);
    assert.ok(Object.isFrozen(confirmed.order));
    starts.add(confirmed.order.objective);
    assert.equal(issue(confirmed,{type:'site',value:'house'}),confirmed);
    assert.equal(issue(confirmed,{type:'confirm'}),confirmed);
    const edit = issue(confirmed,{type:'back'});
    assert.equal(edit.stage,'brief');
    assert.equal(edit.mode, mode);
    const change = issue(edit, {type:'mode', value:mode === 'foot' ? 'drone' : 'foot'});
    const retarget = issue(issue(change,{type:'back'}),{type:'site',value:'shop'});
    assert.deepEqual(issue(retarget,{type:'revert'}),confirmed);
    assert.deepEqual(issue(issue(retarget,{type:'accept'}),{type:'revert'}),confirmed);
  }
  assert.equal(starts.size,6);
  assert.doesNotMatch(JSON.stringify(leads), /沈岚|张伯|老周|林禾|俞平|齐越/);
});

test('非法操作不跨阶段；撤销后可改目标，旧行动单和下次开局不被改变', () => {
  for (const value of ['__proto__','constructor','other']) assert.equal(issue(initialDesk,{type:'site',value}), initialDesk);
  assert.equal(issue(initialDesk,{type:'confirm'}),initialDesk);
  const brief=issue(initialDesk,{type:'accept'});
  assert.equal(issue(brief,{type:'mode',value:'attack'}),brief);
  const order=issue(issue(brief,{type:'mode',value:'drone'}),{type:'confirm'});
  assert.equal(order.stage,'order');
  const back=issue(issue(order,{type:'back'}),{type:'back'});
  const revised=issue(issue(issue(back,{type:'site',value:'shop'}),{type:'accept'}),{type:'confirm'});
  assert.equal(revised.stage,'order');
  assert.equal(revised.order.site,'shop');
  assert.equal(revised.order.mode,'drone');
  assert.equal(order.order.site,'clinic');
  assert.equal(initialDesk.mode,'foot');
});
