import { Haul, WIDTH, HEIGHT, type Cell } from '../rts/haul';

export const TICK = .51;
export const states: Record<string,string> = {
  'idle':'待命','moving':'前往指定地点','approaching':'前往赤杨树','harvesting':'挥斧采木',
  'returning':'负重返仓','unloading':'仓门交货','no-trees':'采伐完毕','blocked-tree':'林场道路不通',
  'blocked-depot':'返仓道路不通','no-depot':'缺少仓库','blocked-move':'目的地受阻'
};
export const equal=(a:Cell,b:Cell)=>a.x===b.x&&a.y===b.y;
export const inGrid=({x,y}:Cell) => x>=0&&x<WIDTH&&y>=0&&y<HEIGHT;
export const atDepot=({x,y}:Cell) => x<=1 && x>=0 && y>=3 && y<=5;
export const wallColumn = (y:number) => ({x:5,y});

export class Shift {
  readonly sim=new Haul();
  readonly selected=new Set([1]);
  readonly deliveries:number[]=[];
  readonly total:number;
  closed=false;
  constructor(readonly crew:boolean,auto=true) {
    const sim=this.sim;
    // Keep a single unload face open, in front of the actual GLB doorway.
    for(let x=0;x<2;x++) for(let y=3;y<=5;y++) {
      if(!sim.depots.some(d=>equal(d,{x,y}))) sim.walls.push({x,y});
    }
    if(crew) {
      sim.workers.push({id:2,x:3,y:6,state:'idle',load:0},{id:3,x:3,y:2,state:'idle',load:0});
      sim.trees.push({x:8,y:7,wood:8},{x:10,y:1,wood:7});
      this.selected.add(2);this.selected.add(3);
    }
    this.total=sim.trees.reduce((sum,t)=>sum+t.wood,0);
    if (auto) sim.workers.forEach((w,i)=>sim.order(w.id,sim.trees[i].x,sim.trees[i].y));
  }
  step() {
    const before=this.sim.stock;
    this.sim.step();
    if(this.sim.stock!==before) this.deliveries.push(this.sim.stock-before);
  }
  toggleRoad() {
    if(this.closed) {
      this.sim.walls=this.sim.walls.filter(c=>c.x!==5||(c.y>=3&&c.y<=5));
    } else {
      if(this.sim.workers.some(w=>w.x===5)) return false;
      for(let y=0;y<HEIGHT;y++) if(y<3||y>5) this.sim.walls.push(wallColumn(y));
    }
    this.closed=!this.closed;
    return true;
  }
  command(cell:Cell):string {
    const sim=this.sim;
    if(!this.selected.size) return '请先左键选择检修工，或拖动框选';
    if(!inGrid(cell)) return '超出作业区';
    const tree=sim.trees.find(t=>equal(t,cell));
    const deliver=atDepot(cell);
    if(tree && !tree.wood) return '树木已采尽，仅剩树桩';
    if(!deliver && sim.walls.some(w=>equal(w,cell))) return '路障不可通行';
    const workers=sim.workers.filter(w=>this.selected.has(w.id));
    if(tree||deliver) {
      const count=workers.filter(w=>tree?sim.order(w.id,tree.x,tree.y):sim.deliver(w.id)).length;
      return count?`${count} 人 · ${tree?'采木，装满自动返仓':'就近卸货后待命'}`:'没有可卸的木料';
    }
    // Reserve distinct walkable destinations, keeping the closest worker on the cursor.
    const occupied=[...sim.walls,...sim.depots,...sim.trees,...sim.workers.filter(w=>!this.selected.has(w.id))];
    if(occupied.some(c=>equal(c,cell))) return '此处已被占用';
    const distance=(p:Cell)=>Math.abs(p.x-cell.x)+Math.abs(p.y-cell.y);
    const candidates=Array.from({length:WIDTH*HEIGHT},(_,i)=>({x:i%WIDTH,y:Math.floor(i/WIDTH)}))
      .filter(p=>!occupied.some(c=>equal(c,p))).sort((a,b)=>distance(a)-distance(b));
    workers.sort((a,b)=>distance(a)-distance(b)).forEach((w,i)=>{
      const target=candidates[i];if(target) sim.move(w.id,target.x,target.y);
    });
    return `${workers.length} 人 · 前往指定地点`;
  }
}
