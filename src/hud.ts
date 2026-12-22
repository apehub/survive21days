import './style.css';
import type { State } from './sim';

const tools = [
  ['search', '搜索', '3 食物', '点救援处增援，点补给处取木材和弹药。每次噪音 +2。'],
  ['wall', '木墙', '10 木材', '点空地筑墙，阻挡靠近泵站的敌人。'],
  ['tower', '枪塔', '25 木材', '点空地建塔，自动射击范围内的敌人。'],
  ['lure', '诱饵', '15 木材', '点空地吸引附近敌人，尽量放在枪塔射程内。'],
  ['repair', '抢修', '5 木材', '点受损的泵站或防御设施，最多恢复 50 耐久。'],
  ['focus', '集火', '指定目标', '点敌人所在或相邻格，射程内的守军和枪塔优先攻击。'],
] as const;

const button = (command: string, label: string, title = '') =>
  `<button type="button" data-cmd="${command}" title="${title}">${label}</button>`;
const pad = (n: number) => String(n).padStart(2, '0');
const phaseLabel = { day: '白昼', night: '夜战', won: '已撤离', lost: '已失守' };
const guide = `
  <small>盐湾旧泵站　/　三日防守</small>
  <h1>守到第三夜结束</h1>
  <p>保护中央泵站。外墙可以失守，泵站耐久归零就会失败。</p>
  <ol>
    <li><strong>先搜索</strong>默认已选「搜索」。点救援处增加工人和守军，或点补给处取木材和弹药。噪音每满 4 点，每波多来 1 名敌人。</li>
    <li><strong>再布防</strong>选「枪塔」再点泵站旁的空地，迎敌方向加木墙。用 ＋ / − 调整伐木人数，其余工人采食，入夜每人需 1 份食物。</li>
    <li><strong>守三波</strong>守军自动迎敌。用「集火」点选重型敌人，「抢修」点受损建筑。空格可暂停，暂停时仍可下令。</li>
  </ol>`;

export class Hud {
  private readonly fields = new Map<string, HTMLElement>();
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly modal: HTMLDialogElement;
  private state?: State;
  private speed = 0;
  private tool = '';
  private previousPhase = '';
  private lastMessage = '';
  private resumeOnClose = false;

  constructor(private host: HTMLElement, private onCommand: (cmd: string) => void) {
    host.innerHTML = `
      <header>
        <div class="brand"><b>生存<span>21</span>天</b><small>盐湾旧泵站</small></div>
        <div class="stock">
          <span>木材<b data-id="wood"></b></span><span>食物<b data-id="food"></b></span>
          <span>弹药<b data-id="ammo"></b></span><span title="每 4 点噪音，每波增加 1 名敌人">噪音<b data-id="noise"></b></span>
        </div>
        <nav aria-label="游戏控制">
          ${button('pause','继续','空格暂停或继续')}${button('speed','倍速','切换 1 倍 / 2 倍速度并继续')}
          ${button('save','存档','保存在本浏览器，覆盖上次进度')}${button('load','读档','恢复本地存档')}
          ${button('help','说明')}${button('restart','重开')}
        </nav>
      </header>
      <aside>
        <section class="mission">
          <div class="row"><strong>第 <b data-id="day"></b> 天 <small>/ 03</small></strong><span class="clock"><span data-id="phase"></span> <b data-id="time"></b></span></div>
          <div class="row"><span>守住泵站三夜</span><small data-id="running"></small></div>
          <div class="row"><strong>核心耐久</strong><b data-id="hp"></b></div>
          <div class="meter"><div data-id="fill"></div></div>
          <div class="row stats"><span>守军 <b data-id="guards"></b></span><span>来敌 <b data-id="enemies"></b></span><span>击杀 <b data-id="kills"></b></span></div>
        </section>
        <section class="labor">
          <div class="row"><strong>工人分配 · <span data-id="workers"></span> 人</strong><small data-id="yield"></small></div>
          <div class="row"><span>伐木 <b data-id="loggers"></b></span>${button('less','−','减少伐木，增加采食')}${button('more','＋','增加伐木，减少采食')}<span>采食 <b data-id="gatherers"></b></span></div>
        </section>
        <section class="orders">
          <div class="row"><strong>战术指令</strong><small>选指令，再点战场</small></div>
          <div class="tools">${tools.map(([cmd,name,cost,tip]) => button(cmd,`${name}<small>${cost}</small>`,tip)).join('')}</div>
          <div class="tip" data-id="hint"></div>
          <div class="row"><span data-id="situation"></span>${button('night','提前入夜','立即结算口粮并开始夜战')}</div>
        </section>
        <section class="feed"><div class="row"><strong>战地通讯</strong><small>最新动态</small></div><div data-id="recent"></div></section>
      </aside>
      <footer><strong data-id="tool"></strong><span data-id="message" role="status"></span>${button('report','战报')}</footer>
      <dialog aria-label="指挥面板"></dialog>`;
    for (const field of host.querySelectorAll<HTMLElement>('[data-id]')) this.fields.set(field.dataset.id!, field);
    for (const btn of host.querySelectorAll<HTMLButtonElement>('button')) this.buttons.set(btn.dataset.cmd!, btn);
    this.modal = host.querySelector('dialog')!;
    this.modal.addEventListener('cancel', e => { e.preventDefault(); this.dismiss(); });
    host.addEventListener('click', e => {
      const cmd = (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.cmd;
      if (cmd) this.click(cmd);
    });
    this.open(`${guide}<div class="actions">${button('close','暂停布防')}${button('start','开始指挥')}</div>`);
  }

  private open(html: string) {
    if (this.speed && !this.modal.open) {
      this.onCommand('pause');
      this.resumeOnClose = true;
    }
    // Only fixed interface text goes through HTML; messages and logs use textContent.
    this.modal.innerHTML = html;
    if (!this.modal.open) this.modal.showModal();
  }

  private dismiss(resume = true) {
    this.modal.close();
    if (resume && this.resumeOnClose && !document.hidden) this.onCommand('pause');
    this.resumeOnClose = false;
  }

  private click(cmd: string) {
    switch (cmd) {
      case 'close': this.dismiss(); break;
      case 'start': this.dismiss(false); if (!this.speed) this.onCommand('pause'); break;
      case 'help': this.open(`${guide}<div class="actions">${button('close','返回战场')}</div>`); break;
      case 'report': this.report(); break;
      case 'restart':
        this.open(`<small>重置战局</small><h1>重新开始？</h1><p>未存档的进度将丢失。本浏览器中的存档会保留。</p>
          <div class="actions">${button('close','取消')}${button('confirm','确认重开')}</div>`);
        break;
      case 'confirm': this.dismiss(false); this.onCommand('restart'); break;
      case 'load': if (this.modal.open) this.dismiss(false); this.onCommand('load'); break;
      default: this.onCommand(cmd);
    }
  }

  private report() {
    const s = this.state;
    if (!s) return;
    const finished = s.phase === 'won' || s.phase === 'lost';
    const title = s.phase === 'won' ? '坚守三夜，撤离成功' : s.phase === 'lost' ? '泵站失守' : '战况记录';
    this.open(`<small>盐湾旧泵站　/　战报</small><h1>${title}</h1><p></p><div class="records"></div>
      <div class="actions">${button('close','返回战场')}${finished ? button('load','读档') + button('restart','重开') : ''}</div>`);
    this.modal.querySelector('p')!.textContent = `第 ${s.day} 天　累计击杀 ${s.kills}　剩余弹药 ${s.ammo}　剩余木材 ${s.wood}`;
    this.modal.querySelector<HTMLElement>('.records')!.textContent = s.log.join('\n');
  }

  private text(id: string, value: string | number) {
    const field = this.fields.get(id)!;
    const content = String(value);
    if (field.textContent !== content) field.textContent = content;
  }

  update(s: State, tool: string, speed: number, message: string): void {
    // The simulation mutates the snapshot in place, including while paused.
    const phaseChanged = this.previousPhase !== s.phase;
    const day = s.phase === 'day';
    const ended = !day && s.phase !== 'night';
    if (phaseChanged || speed !== this.speed) {
      this.host.dataset.phase = s.phase;
      this.host.classList.toggle('paused', !speed && !ended);
      this.text('phase', phaseLabel[s.phase]);
      this.text('running', ended ? '战局结束' : speed ? `${speed}× 进行中` : '已暂停 · 可部署');
      this.buttons.get('pause')!.textContent = speed ? '暂停' : '继续';
      this.buttons.get('speed')!.textContent = speed ? `${speed}×` : '倍速';
      this.buttons.get('night')!.hidden = !day;
      for (const [cmd, btn] of this.buttons) {
        btn.disabled = (ended && !['report','help','restart','load'].includes(cmd)) || (!day && cmd === 'search');
      }
    }
    if (phaseChanged || tool !== this.tool) {
      for (const [cmd, name, , tip] of tools) {
        this.buttons.get(cmd)!.setAttribute('aria-pressed', String(cmd === tool));
        if (cmd === tool) {
          this.text('tool', name);
          this.text('hint', tip);
        }
      }
    }
    if (phaseChanged || this.lastMessage !== message) this.text('message', message);
    this.state = s;
    this.speed = speed;
    this.tool = tool;
    this.lastMessage = message;
    this.previousPhase = s.phase;

    const seconds = Math.max(0, Math.ceil(s.time));
    this.text('time', ended ? '' : `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`);
    this.text('day', pad(s.day));
    for (const key of ['wood','food','ammo','noise','guards','kills','workers','loggers'] as const) this.text(key, s[key]);
    this.text('enemies', s.enemies.length);
    const core = s.buildings.find(b => b.type === 'core');
    const ratio = core && core.max > 0 ? Math.max(0, Math.min(1, core.hp / core.max)) : 0;
    const fill = this.fields.get('fill')!;
    const width = `${Math.round(ratio * 100)}%`;
    if (fill.style.width !== width) fill.style.width = width;
    this.text('hp', core ? `${core.hp} / ${core.max}` : '0');
    this.fields.get('hp')!.classList.toggle('warning', ratio <= 0.35);
    this.fields.get('noise')!.classList.toggle('warning', s.noise >= 4);
    this.fields.get('ammo')!.classList.toggle('warning', s.ammo <= 10);
    const gatherers = s.workers - s.loggers;
    this.text('gatherers', gatherers);
    this.text('yield', day ? `每5秒 +${2*s.loggers}木 +${gatherers}食` : '生产停止');
    const demand = s.workers + s.guards;
    this.text('situation', day ? `口粮 ${s.food} / ${demand}` : ended ? '查看战报复盘' : `第 ${s.wave} / 3 波　·　守至天亮`);
    this.fields.get('situation')!.classList.toggle('warning', day && s.food < demand);
    for (const cmd of ['more','less']) {
      const btn = this.buttons.get(cmd)!;
      const locked = !day || (cmd === 'more' ? gatherers : s.loggers) <= 0;
      if (btn.disabled !== locked) btn.disabled = locked;
    }
    this.text('recent', s.log.slice(0, 3).join('\n'));
    if (phaseChanged && ended) this.report();
  }
}
