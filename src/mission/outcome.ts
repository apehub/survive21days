export const HZ=30, DAY=90*HZ, LIMIT=21*DAY;
export type Reason='recall'|'handover'|'cleared';
export type Ledger={name:string;status:'lost'|'field'|'boarding'|'safe'|'dead'};
export function clock(step:number) {
  const local=step%DAY/DAY;
  const minute=(360+Math.floor(local*1440))%1440;
  const night=Math.max(0,Math.min(1,(local-.44)*10,(1-local)*10));
  return {day:Math.min(21,Math.floor(step/DAY)+1),night,minute,remaining:Math.max(0,Math.ceil((LIMIT-step)/HZ))};
}
export function finish(step:number,hp:number,people:Ledger[],kills:number,archive:boolean,highRisk=false) {
  const alive=people.filter(p=>p.status!=='safe' && p.status!=='dead');
  // On the deadline tick the completed lift counts, but a fatal hit always overrides it.
  const reason:Reason|undefined=hp<=0?'recall':!alive.length?'cleared':step>=LIMIT?'handover':undefined;
  if(!reason) return;
  const evacuated=people.filter(p=>p.status==='safe').map(p=>p.name);
  const dead=people.filter(p=>p.status==='dead').map(p=>p.name);
  const remaining=alive.map(p=>p.name);
  const score=evacuated.length?Math.round((75*evacuated.length+20*(people.length-dead.length))/people.length)+(archive?5:0):0;
  const merit=reason==='recall'?0:score+(highRisk?Math.floor(score/2):0);
  return {reason,day:clock(step).day,evacuated,dead,remaining,kills,score,merit,archive,highRisk};
}
