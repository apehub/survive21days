// CSS pixels. Projected labels use the centre of their bottom edge as the anchor.
export type Rect={left:number;top:number;right:number;bottom:number};
type Size={width:number;height:number};
type Anchor={x:number;y:number};
type Offset={dx:number;dy:number};
const gap=5;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(n,max));

// Only point back to a detached anchor. End at the visible guide, never at a hidden world position.
export function tagLead({x,y}:Anchor,box:Rect) {
  const edgeX=clamp(x,box.left,box.right);
  const edgeY=edgeX===x?clamp(y,box.top,box.bottom):(box.top+box.bottom)/2;
  const dx=x-edgeX,dy=y-edgeY,length=Math.hypot(dx,dy);
  if(length<8)return;
  return {x:edgeX,y:edgeY,length:Math.min(length,48),angle:Math.atan2(dy,dx)};
}

export function fitTag({x,y,width,height}:Size & Anchor,screen:Size,blocked:readonly Rect[],last?:Offset) {
  const left=x-width/2,top=y-height;
  const maxX=screen.width-width-gap,maxY=screen.height-height-gap;
  const xs=[clamp(left,gap,maxX)],ys=[clamp(top,gap,maxY)];
  let bestX=xs[0],bestY=ys[0],bestCost=Infinity,bestOverlap=Infinity;
  const result=()=>({left:bestX,top:bestY,right:bestX+width,bottom:bestY+height,dx:bestX-left,dy:bestY-top});
  function overlap(a:number,b:number) {
    let area=0;
    for(const r of blocked) {
      const w=Math.min(a+width,r.right+gap)-Math.max(a,r.left-gap);
      if(w>0)area+=w*Math.max(0,Math.min(b+height,r.bottom+gap)-Math.max(b,r.top-gap));
    }
    return area;
  }
  if(!overlap(bestX,bestY))return result();
  // The nearest free rectangle is flush to an obstruction on each displaced axis.
  // Consider intersections too, not just a fixed set of eight directions.
  xs.push(gap,maxX);ys.push(gap,maxY);
  for(const r of blocked) {
    xs.push(r.left-gap-width,r.right+gap);
    ys.push(r.top-gap-height,r.bottom+gap);
  }
  for(const a of xs)for(const b of ys) {
    if(a<gap || a>maxX || b<gap || b>maxY)continue;
    const dx=a-left,dy=b-top;
    // Favour the previous side for near ties, without accumulating offsets as the camera moves.
    const bias=last?4*(Math.abs(dx-last.dx)+Math.abs(dy-last.dy)):0;
    const cost=dx*dx+dy*dy+bias;
    if(!bestOverlap && cost>=bestCost)continue;
    const area=overlap(a,b);
    if(area<bestOverlap || (area===bestOverlap && cost<bestCost)) {
      bestX=a;bestY=b;bestCost=cost;bestOverlap=area;
    }
  }
  return result();
}
