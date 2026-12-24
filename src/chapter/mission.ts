// Player-facing evidence only. No indoor roster or enemy positions in the order.
export const operation = {
  id: 'C1-R01', title: '留盏灯', district: '临江市 · 盐湾镇外围',
  unit: '引灯人第七小队', deployment: 1, registered: 6,
  landing: '西南空投点', exit: '河堤背坡', start: 6 * 60, end: 18 * 60,
  hz: 30, daySeconds: 720,
} as const;

export type Deployment = 1 | 2 | 3 | 'squad';
export function detailSize(detail: Deployment, available: number) {
  if (!Number.isSafeInteger(available) || available < 1) throw new RangeError('在编人数无效');
  if (detail === 'squad') return available;
  if (![1, 2, 3].includes(detail) || detail > available) throw new RangeError('出勤人数无效');
  return detail;
}

export const dayLimit = operation.hz * operation.daySeconds;
export function daylight(tick: number) {
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('行动步数无效');
  const elapsed = Math.min(tick, dayLimit);
  const minute = operation.start + Math.floor(elapsed * (operation.end - operation.start) / dayLimit);
  const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  return { time, remaining: Math.ceil((dayLimit - elapsed) / operation.hz), sunset: tick >= dayLimit };
}

export const leads = {
  house: {
    code: 'A', name: '西侧民居', source: '安置点口述', stamp: '昨日 16:05', tag: '街坊报信',
    evidence: '“修鞋铺后面还有人。离开前，我看见他们往院里搬水。”',
    gap: '几条口述可能指向同一户。院门是否还能打开，没人知道。',
    foot: '沿晒场绕到南门，先找院内能应答的人。晾衣架会挡住视线。',
    drone: '低空查看院门是否堆了杂物。只能看见院子，无法确认屋内情况。',
  },
  clinic: {
    code: 'B', name: '北街诊所', source: '邻组航拍记录', stamp: '昨日 17:26', tag: '窗口人影',
    evidence: '“后窗有人举灯。雨棚挡住了下半扇窗，我们只看清一个人。”',
    gap: '屋里还有谁？有人需要抬出来吗？昨天的影像没有答案。',
    foot: '从有日照的正门靠近，先确认门能否推开。门廊下有一段盲区。',
    drone: '抵近后窗，查找新的应答。雨棚下方仍是盲区，无法确认屋内还有谁。',
  },
  shop: {
    code: 'C', name: '东侧汽修店', source: '值班台抄录', stamp: '今日 04:12', tag: '中断呼叫',
    evidence: '“东边修车的……别走卷帘门，绕到……” 信号在这里断了。',
    gap: '没有第二次呼叫。侧门在什么位置，呼叫者还在不在店里？',
    foot: '沿堤脚寻找侧门，靠近后再联络。路程最远，会晚些核实其他两处。',
    drone: '先沿屋檐找侧门，再决定从哪边接近。金属雨棚会遮住门内。',
  },
} as const;
export type Site = keyof typeof leads;
export const sites = Object.keys(leads) as Site[];
export const approaches = { foot: '地面接近', drone: '无人机抵近' } as const;
export type Approach = keyof typeof approaches;
export type Plan = Readonly<{site: Site; mode: Approach}>;
export type Order = Readonly<Plan & {mission: typeof operation.id; unit: string; size: number; objective: string}>;
export type Desk = Readonly<
  | (Plan & {stage: 'intel' | 'brief'; saved?: Order})
  | (Plan & {stage: 'order'; order: Order})
>;
export type Request = {type:'site' | 'mode'; value:string} | {type:'accept' | 'confirm' | 'back' | 'revert'};
export const initialDesk: Desk = {stage:'intel', site:'clinic', mode:'foot'};

// A sealed order cannot be silently changed through a stale marker or a key repeat.
export function issue(state: Desk, request: Request): Desk {
  const {site, mode, stage} = state;
  switch (request.type) {
    case 'site':
      if (stage !== 'intel' || !Object.hasOwn(leads, request.value)) return state;
      return {...state, site: request.value as Site};
    case 'accept':
      return stage === 'intel' ? {...state, stage:'brief'} : state;
    case 'mode':
      if (stage !== 'brief' || !Object.hasOwn(approaches, request.value)) return state;
      return {...state, mode: request.value as Approach};
    case 'confirm': {
      if (stage !== 'brief') return state;
      const order = Object.freeze({mission:operation.id, unit:operation.unit, size:operation.deployment,
        site, mode, objective:leads[site][mode]});
      return {stage:'order', site, mode, order};
    }
    case 'back':
      if (stage === 'order') return {stage:'brief', site, mode, saved:state.order};
      return stage === 'brief' ? {...state, stage:'intel'} : state;
    case 'revert': {
      if (stage === 'order' || !state.saved) return state;
      const order = state.saved;
      return {stage:'order', site:order.site, mode:order.mode, order};
    }
  }
}
