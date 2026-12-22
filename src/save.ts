import { Game } from './sim';

export const SLOT = 'saltbay.campaign.1';
export function save(game:Game,store: Pick<Storage,'getItem'|'setItem'>){
  const prior=store.getItem(SLOT);
  if(prior!==null && JSON.parse(prior)?.version!==1)throw Error('旧存档版本不兼容');
  store.setItem(SLOT,JSON.stringify({version:1,state:game.s}));
}
export function load(store:Pick<Storage,'getItem'>){
  const raw=store.getItem(SLOT);
  if(raw===null)return null;
  const {version,state}=JSON.parse(raw);
  const candidate=new Game(21);
  if(version!==1||!state||Object.entries(candidate.s).some(([k,v])=>!(k in state)||
      (v!==null && typeof state[k]!==typeof v)||Array.isArray(v)!==Array.isArray(state[k]))||
    !['day','night','won','lost'].includes(state.phase)||![1,2,3].includes(state.day)||
    !state.buildings.some((b:{type:string})=>b.type==='core')||
    [...state.buildings,...state.enemies].some(b=>![b.hp,b.max,b.x,b.y].every(Number.isFinite))||
    ![state.wood,state.food,state.ammo,state.workers,state.guards,state.loggers].every(n=>Number.isFinite(n)&&n>=0))throw Error('进度损坏或不兼容');
  candidate.s=state;
  return candidate;
}
