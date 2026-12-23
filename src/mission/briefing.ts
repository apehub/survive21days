import { sites, total } from './level';
import type { finish } from './outcome';
import './briefing.css';

export type Loadout = 'ammo' | 'medical';
export type Report = Omit<NonNullable<ReturnType<typeof finish>>, 'highRisk'> & { highRisk?: boolean };

type Page = 'home' | 'brief' | 'report';
const ranks = ['未授衔', '引灯士', '护航士', '巡湾尉', '破潮校', '灯塔将'];
const rankOf = (merit: number) => Math.min(ranks.length - 1, Math.max(0, Math.floor(merit / 100)));
const standard = { code: 'OP-01', title: '留盏灯', intro: '泵站的灯还亮着，夜班的人却没回来。<br>沿旧公路搜救失联人员，掩护他们登上运输机。' };
const exercise = { code: 'OP-01H', title: '断潮', intro: '盐湾高危演习：游荡感染者增多，每晚再增 3 只。<br>两名护卫随你空降，生还可多得 50% 军功。' };
const roster = sites.flatMap(site => site.roster);
const destinations = sites.filter(site => site.roster.length).length;

// Small instrument marks, drawn inline so the offline build needs no fonts or images.
function mark(path: string, size = 24) {
  return `<svg aria-hidden="true" viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
}
const beacon = mark('M20 2 36 8v13q0 9-16 17Q4 30 4 21V8z M12 26l3-2 5 2 5-2 3 2 M16 29l4 2 4-2 M16 21l2-6h4l2 6 M16 15h8 M18 12V9h4v3 M9 9l4 2 M9 14l4-1 M31 9l-4 2 M31 14l-4-1', 40);
const arrow = mark('M3 12h17m-7-7 7 7-7 7');
const pin = mark('M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0 M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0');
const ammo = mark('M3 18h7v3H3z M4 18V9l2.5-6L9 9v9 M4 10h5 M14 18h7v3h-7z M15 18V9l2.5-6L20 9v9 M15 10h5');
const med = mark('M9 6V3h6v3 M4 6h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V8q0-2 2-2 M12 10v7 M8.5 13.5h7');
const waveform = [3,5,2,7,13,9,5,14,20,12,4,7,3,9,15,24,17,8,10,4,3,6,3,10,14,9,5,16,23,18,11,6,2,5,9,7,3,6,2]
  .map(height => `<i style="height:${height}px"></i>`).join('');

function service(merit: number) {
  const rank = rankOf(merit);
  const percent = rank === 5 ? 100 : merit % 100;
  const target = rank === 5 ? '满级' : `/ ${(rank + 1) * 100}`;
  return `<div class="sb-service">
    <div class="sb-agent"><b>精英战士</b><span>${rank ? `军衔 ${rank} 级 · ` : ''}${ranks[rank]}</span></div>
    <div class="sb-merit"><div>累计军功 <b>${merit}</b><span>${target}</span></div>
      <span class="sb-meter"><i style="width:${percent}%"></i></span>
    </div>
  </div>`;
}

function monitor(caption: string) {
  return `<div class="sb-monitor" aria-hidden="true">
    <div class="sb-live"><i></i>现场回传</div>
    <div class="sb-bars"><i></i><i></i><i></i><i></i></div>
    <div class="sb-lens"></div>
    <div class="sb-feed">${pin}${caption}</div>
    <div class="sb-cam">CAM &nbsp;01</div>
  </div>`;
}

function primary(id: string, action: string) {
  return `<button class="sb-primary" type="button" id="${id}">${action}${arrow}</button>`;
}

function home(rank: number, highRisk: boolean) {
  const mission = highRisk ? exercise : standard;
  return `<div class="sb-content">
    <div class="sb-logo">
      <div class="sb-kicker">临江市 · 盐湾行动</div>
      <h1>生存<span>21</span>天</h1>
    </div>
    <div class="sb-order">
      <div class="sb-missions" role="radiogroup" aria-label="选择盐湾行动">
        <label>
          <input type="radio" name="sb-op" id="op-standard" value="standard" ${highRisk ? '' : 'checked'}>
          <span><b>${standard.code}</b>${standard.title}</span><small>常规任务 · 单人空降</small>
        </label>
        <label>
          <input type="radio" name="sb-op" id="op-high-risk" value="high-risk" ${highRisk ? 'checked' : ''} ${rank ? '' : 'disabled'}>
          <span><b>${exercise.code}</b>${exercise.title}</span><small>${rank ? '高危演习 · 三人空降' : '高危演习 · 100 军功解锁'}</small>
        </label>
      </div>
      <p class="sb-intro" aria-live="polite">${mission.intro}</p>
      <dl class="sb-numbers">
        <div><dt>登记目标</dt><dd><b>${total}</b>人</dd></div>
        <div><dt>搜救站点</dt><dd><b>${destinations}</b>处</dd></div>
        <div><dt>行动期限</dt><dd><b>21</b>天</dd></div>
      </dl>
      ${primary('accept-op', '接收任务')}
    </div>
  </div>
  <div class="sb-aside">${monitor('泵站岛　/　初始投送区')}</div>
  <div class="sb-foot">
    <div><span class="sb-ranks" aria-hidden="true">${Array.from({length: 5}, (_, i) => `<i${i < rank ? ' class="earned"' : ''}></i>`).join('')}</span>
      ${rank === 5 ? '军衔已满级 · 每次出动备弹 +60' : `每 100 军功晋升一级 · 下一级 ${ranks[rank + 1]} · 每级备弹 +12 · 最高 5 级`}
    </div>
    <a href="?yard">林场旧样板 ${mark('M5 19 18 6 M8 6h10v10')}</a>
  </div>`;
}

const controls = [
  ['WASD', '移动'], ['Shift', '冲刺'], ['左键', '射击'], ['右键', '近战'],
  ['E', '交互'], ['R', '换弹'], ['F', '急救'], ['B', '部署'],
  ['Tab', '指挥'], ['X', '撤离名单'], ['M', '任务情报'], ['空格', '暂停']
];
function briefing(rank: number, highRisk: boolean) {
  const mission = highRisk ? exercise : standard;
  const orders = highRisk
    ? `“盐湾有更多游荡感染者，每晚再增 3 只。两名护卫随你空降，不计入 ${total} 人名单。接上林场夜班，别让他们掉队。”`
    : `“你的任务是营救临江市盐湾的 ${total} 名居民。你单人空降，恢复泵站通信，再往东过桥。林场夜班守在灯下的院子里。先隔门联络，报好名单，再守住他们到停机坪的路。”`;
  const counts = Object.entries({civilian: '平民', worker: '工人', medic: '医生', guard: '护卫'})
    .map(([role, label]) => `<span>${label} <b>${roster.filter(([, r]) => r === role).length}</b></span>`).join('');
  return `<div class="sb-content">
    <div class="sb-orders">
      <h1><span class="sb-op">${mission.code}</span>${mission.title}</h1>
      <h2 class="sb-label">将军简报${highRisk ? '　/　高危演习' : ''}</h2>
      <p>${orders}</p>
      <div class="sb-counts">${counts}</div>
      <div class="sb-tape">
        <div>陶姨　/　求救录音转写</div><strong>“看见那盏灯就到了。”</strong>
        <span aria-hidden="true">${waveform}</span>
      </div>
      <dl class="sb-notes">
        <div><dt>落地</dt><dd>靠近空投按 E 领取装备，按指引完成部署。</dd></div>
        <div><dt>空运</dt><dd>按 X 选人，每班 4 席。约 2 游戏小时后飞抵，趁这段时间清出通往 H 的路。</dd></div>
        <div><dt>支线</dt><dd>接应汽修厂人员后，到棚前橙箱按 E 搜索工程档案。</dd></div>
        ${highRisk ? '<div><dt>军功</dt><dd>生还另奖行动评分的 50%，向下取整。</dd></div>' : ''}
      </dl>
    </div>
    <div class="sb-ready">
      <div class="sb-kit-head"><h2 id="sb-kit-title">携行物资</h2><span>二选一${rank ? `　/　军衔另加 ${rank * 12} 发备弹` : ''}</span></div>
      <div class="sb-kit" role="radiogroup" aria-labelledby="sb-kit-title">
        <label><input type="radio" name="sb-kit" value="ammo" checked><span>${ammo}<span>弹药包<b>备弹 +36</b></span></span></label>
        <label><input type="radio" name="sb-kit" value="medical"><span>${med}<span>医疗包<b>急救 +2</b></span></span></label>
      </div>
      <div class="sb-actions"><button type="button" id="sb-back">返回</button>${primary('launch-op', '执行任务')}</div>
    </div>
  </div>
  <div class="sb-aside">
    <div class="sb-monitor sb-stage" data-operation="${mission.code}" role="img" aria-label="将军在盐湾作战大屏前向精英战士指示空降点和林场方向">
      <div class="sb-live">作战室 / 将军简报</div>
    </div>
    <div class="sb-info">
      <h2 class="sb-label">撤离规则</h2>
      <dl class="sb-notes">
        <div><dt>阵亡</dt><dd>你一旦阵亡，整场行动失败。仅你一人回传，不能带走其他人。</dd></div>
        <div><dt>交接</dt><dd>第 21 天结束时仍有人待救，你将因新任务强制撤离，由友军接手。</dd></div>
        <div><dt>收队</dt><dd>所有人已撤离或阵亡，立即收队。你离开后将大规模清理现场。</dd></div>
      </dl>
      <div class="sb-keys">${controls.map(([key, label]) => `<span><kbd>${key}</kbd>${label}</span>`).join('')}</div>
    </div>
  </div>`;
}

function result(report: Report) {
  if (report.reason === 'recall') return ['行动失败', '你已阵亡。紧急回传仅带回你一人，其他人无法随行。此前已撤离的人员仍列入报告，本次不计军功。'];
  if (report.reason === 'handover') return ['移交友军', `第 21 天结束。因另有任务，你已被强制撤离。仍有 ${report.remaining.length} 人待救，后续部队将接手搜救。`];
  const allSafe = report.evacuated.length === total;
  return [allSafe ? '全员撤离' : '搜救结束',
    (allSafe ? '登记册上的每个人都已安全撤离。' : `已无人待救，但有 ${report.dead.length} 人阵亡。`) + '你已收队离场，后续部队开始大规模清理。'];
}

function afterAction(report: Report, merit: number) {
  const [heading, detail] = result(report);
  const rank = rankOf(merit);
  const mission = report.highRisk ? exercise : standard;
  const previousRank = rankOf(merit - report.merit);
  const promotion = rank > previousRank ? `晋升至 ${rank} 级${ranks[rank]}！` : '';
  const perk = rank ? `下次出动备弹 +${rank * 12}` : ranks[0];
  const next = rank === 5 ? '已达满级' : `再获 ${(rank + 1) * 100 - merit} 军功晋级`;
  const bonus = report.reason === 'recall' ? '阵亡不计军功' : `本次军功已含演习奖励 +${report.merit - report.score}`;
  const groups = [
    ['已撤离', report.evacuated], ['阵亡', report.dead], ['待救', report.remaining]
  ] as const;
  const count = groups.reduce((sum, [, names]) => sum + names.length, 0) || total;
  const ratio = (n: number) => `${+(n * 100 / count).toFixed(1)}%`;
  return `<div class="sb-content">
    <div class="sb-kicker">${mission.code}　${mission.title}　/　第 ${report.day} 天</div>
    <h1 class="sb-${report.reason}">${heading}</h1>
    <p>${detail}</p>
    <dl class="sb-numbers">
      <div><dt>行动评分</dt><dd><b>${report.score}</b>/ 100</dd></div>
      <div><dt>击杀感染者</dt><dd><b>${report.kills}</b></dd></div>
      <div><dt>本次军功</dt><dd><b>+${report.merit}</b></dd></div>
    </dl>
    <dl class="sb-notes">
      <div><dt>支线</dt><dd>汽修厂工程档案 · ${report.archive ? '已回收' : '未回收'}</dd></div>
      ${report.highRisk ? `<div><dt>高危</dt><dd>${bonus} · 随队护卫不计入名单</dd></div>` : ''}
      <div><dt>军衔</dt><dd>${promotion}${perk} · ${next}</dd></div>
      ${!previousRank && rank ? '<div><dt>解锁</dt><dd>OP-01H 断潮 · 两名护卫随队空降</dd></div>' : ''}
    </dl>
    ${primary('return-room', '回到作战室')}
  </div>
  <div class="sb-aside">
    ${monitor('盐湾行动　/　现场回传')}
    <div class="sb-info sb-roll">
      <h2 class="sb-label">人员清点　/　登记 ${count} 人</h2>
      <div class="sb-distribution" aria-hidden="true">${groups.map(([, names]) => `<i style="flex:${names.length}"></i>`).join('')}</div>
      <dl>${groups.map(([label, names]) => `<div><dt>${label}　<b>${names.length} / ${count}</b>　${ratio(names.length)}</dt><dd></dd></div>`).join('')}</dl>
    </div>
  </div>`;
}

export function room(host: HTMLElement, merit: number, launch: (kit: Loadout, highRisk: boolean) => void, report?: Report): void {
  const rank = rankOf(merit);
  let highRisk = false;
  const root = document.createElement('div');
  root.tabIndex = -1;
  host.replaceChildren(root);
  function show(page: Page) {
    const title = { home: '作战室', brief: '出动准备', report: '战后报告' }[page];
    const content = page === 'report' && report ? afterAction(report, merit)
      : page === 'brief' ? briefing(rank, highRisk) : home(rank, highRisk);
    root.className = `sb-room sb-${page}`;
    root.setAttribute('aria-label', title);
    root.innerHTML = `<div class="sb-wrap">
      <div class="sb-top"><div class="sb-id">${beacon}<b>${title}</b><span>${page === 'home' ? '联合救援指挥部' : '临江市 · 盐湾行动'}</span></div>${service(merit)}</div>
      <div class="sb-layout">${content}</div>
    </div>`;
    if (page === 'report' && report) {
      const lists = [report.evacuated, report.dead, report.remaining];
      root.querySelectorAll('.sb-roll dd').forEach((row, index) => {
        row.textContent = lists[index].join('、') || '无';
      });
    }
    root.scrollTop = 0;
    root.focus({ preventScroll: true });
  }
  // Keep handlers on the disposable overlay; no game hotkey or pointer input passes through it.
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'wheel', 'keyup']) {
    root.addEventListener(type, event => event.stopPropagation());
  }
  root.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.repeat && (event.key === 'Enter' || event.code === 'Space')) event.preventDefault();
    if (event.key === 'Escape' && root.classList.contains('sb-brief')) show('home');
  });
  root.addEventListener('change', event => {
    const choice = event.target;
    if (!(choice instanceof HTMLInputElement) || choice.name !== 'sb-op' || !choice.checked) return;
    highRisk = rank > 0 && choice.value === 'high-risk';
    const intro = root.querySelector('.sb-intro');
    if (intro) intro.innerHTML = (highRisk ? exercise : standard).intro;
  });
  root.addEventListener('click', event => {
    event.stopPropagation();
    if (event.detail > 1 || !(event.target instanceof Element) || root.parentElement !== host) return;
    switch (event.target.closest('button')?.id) {
      case 'accept-op': show('brief'); break;
      case 'sb-back':
      case 'return-room': show('home'); break;
      case 'launch-op': {
        const medical = root.querySelector('input[value="medical"]:checked');
        host.replaceChildren();
        launch(medical ? 'medical' : 'ammo', highRisk);
        break;
      }
    }
  });
  show(report ? 'report' : 'home');
}
