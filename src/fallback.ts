// 无法创建 WebGL 上下文时，保留相同格坐标、指令与模拟。
export class GridView {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private scale=1; private left=0; private top=0;
  private hover=[-1,-1];
  constructor(private host:HTMLElement, click:(x:number,y:number)=>void){
    host.replaceChildren(this.canvas);
    this.canvas.style.cssText='display:block;width:100%;height:100%;cursor:crosshair';
    const cell=(e:PointerEvent)=>[Math.floor((e.offsetX-this.left)/this.scale),Math.floor((e.offsetY-this.top)/this.scale)];
    this.canvas.onpointermove=e=>{this.hover=cell(e)};
    this.canvas.onpointerdown=e=>{const [x,y]=cell(e);if(x>=0&&x<17&&y>=0&&y<13) click(x,y)};
  }
  draw(s:any,tool:string){
    const w=this.host.clientWidth,h=this.host.clientHeight,c=this.ctx;
    if(!w||!h)return;
    const d=Math.min(2,devicePixelRatio);
    if(this.canvas.width!==Math.round(w*d)||this.canvas.height!==Math.round(h*d)){
      this.canvas.width=Math.round(w*d);this.canvas.height=Math.round(h*d);
    }
    c.setTransform(d,0,0,d,0,0);c.fillStyle='#111b21';c.fillRect(0,0,w,h);
    const k=this.scale=Math.min(w/17,(h-26)/13);if(k<=0)return;
    c.translate(this.left=(w-17*k)/2,this.top=(h-13*k)/2+10);
    const night=s.phase==='night';c.fillStyle='#c6dbd7';c.textAlign='left';c.font='12px sans-serif';
    c.fillText('战术平面图  /  选格下令  ·  救＝救援  箱＝补给',1,-6);
    for(let y=0;y<13;y++)for(let x=0;x<17;x++){
      const road=x===8||y===6;
      c.fillStyle=night?(road?'#314258':'#1c3042'):(road?'#75634d':'#455446');
      c.fillRect(x*k,y*k,k-1,k-1);
    }
    const labels:Record<string,string>={core:'站',wall:'墙',tower:'塔',lure:'诱',rescue:'救',supply:'箱',walker:'尸',runner:'迅',brute:'巨'};
    c.textAlign='center';c.textBaseline='middle';c.font=`bold ${Math.round(k*.43)}px sans-serif`;
    for(const b of [...s.buildings,...s.enemies]){
      const x=(b.x+.5)*k,y=(b.y+.5)*k,enemy=['walker','runner','brute'].includes(b.type);
      c.fillStyle=enemy?'#e16958':b.type==='core'?'#ffd280':['rescue','supply'].includes(b.type)?'#9de4ad':'#a9d3d6';
      if(enemy){c.beginPath();c.arc(x,y,k*.37,0,Math.PI*2);c.fill()}else c.fillRect(x-k*.41,y-k*.41,k*.82,k*.82);
      c.fillStyle='#172228';c.fillText(labels[b.type]||'?',x,y);
      if(b.hp<b.max){c.fillStyle='#f8cc61';c.fillRect(x-.4*k,y-.46*k,.8*k*b.hp/b.max,2)}
    }
    c.strokeStyle='#ffe495';for(const p of s.shots){c.beginPath();c.moveTo((p.x+.5)*k,(p.y+.5)*k);c.lineTo((p.tx+.5)*k,(p.ty+.5)*k);c.stroke()}
    c.strokeStyle=tool==='focus'?'#ff9783':'#fff';c.strokeRect(this.hover[0]*k,this.hover[1]*k,k,k);
  }
  dispose(){this.canvas.remove()}
}
