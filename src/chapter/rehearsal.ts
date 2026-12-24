import { createAlert, advanceAlert } from './alert';
import { operation, type Approach } from './mission';

// An isolated what-if. Same subject and exposure for both approaches, no campaign state.
export const durations = [1, 2, 3, 5] as const;
export type Duration = typeof durations[number];
export const reaction = ['睡眠', '觉醒', '活动', '狂躁'] as const;
const source = {x:0,z:0};
const subject = {x:3,z:0};
const noise = { foot: {perSecond:5, radius:6}, drone:{perSecond:40, radius:10} };
export function rehearse(mode: Approach, seconds: Duration) {
  const {perSecond, radius} = noise[mode];
  const sounds = [{at:source, power:perSecond / operation.hz, radius}];
  let state = createAlert('sun');
  for (let i=0; i<seconds * operation.hz; i++) {
    state = advanceAlert(state, {at:subject, light:'sun', sounds});
  }
  return {level:state.level, intent:state.intent, label:reaction[state.level]};
}
