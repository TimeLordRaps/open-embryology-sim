"use strict";
// 0 outside, 1 interior, 2 boundary within radius, 3 boundary outside radius.
function tissueEdges(data,code){
 const s=135*189,n=data.length,mask=new Uint8Array(n);
 if(n!==s*155||!Number.isInteger(code)||code<0||code>9)throw RangeError("Invalid atlas");
 for(let i=0;i<n;i++)mask[i]=+(code?data[i]===code:data[i]!==0);
 for(let i=0;i<n;i++)if(mask[i]){
   if(i%135===0||i%135===134||i%s<135||i%s>=s-135||i<s||i>=n-s||
      !mask[i-1]||!mask[i+1]||!mask[i-135]||!mask[i+135]||!mask[i-s]||!mask[i+s])mask[i]=2;
 }
 return mask;
}
function boundaryMisses(mask,other,band){
 if(!band||!Number.isInteger(band.squared)||band.squared<0||band.squared>25)
   throw RangeError("Unsupported historical radius");
 const r=Math.floor(Math.sqrt(band.squared)),s=135*189,offsets=[];
 for(let z=-r;z<=r;z++)for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
   const d=x*x+y*y+z*z;
   if(d<=band.squared)offsets.push({x,y,z,d,index:x+y*135+z*s});
 }
 offsets.sort((a,b)=>a.d-b.d);
 const sections=new Uint32Array(155);
 let samples=0,misses=0;
 cells:for(let i=0;i<mask.length;i++)if(mask[i]===2){
   samples++;
   const x=i%135,y=Math.floor(i%s/135),z=Math.floor(i/s);
   for(const o of offsets){
     if(x+o.x<0||x+o.x>=135||y+o.y<0||y+o.y>=189||z+o.z<0||z+o.z>=155)continue;
     if(other[i+o.index]>=2)continue cells;
   }
   mask[i]=3;sections[z]++;misses++;
 }
 if(samples!==band.samples||samples-misses!==band.hits)throw Error("Boundary count mismatch");
 return {mask,sections,misses};
}
function paintMisses(canvas,mask,z,color){
 const ctx=canvas.getContext("2d"),frame=ctx.createImageData(135,189),s=135*189;
 const palette=[[0,0,0,0],[37,69,81,255],[128,180,192,255],[...color,255]];
 for(let i=0;i<s;i++)frame.data.set(palette[mask[z*s+i]],4*(s-1-i));
 ctx.putImageData(frame,0,0);
}

// Rotate around the superior axis. A ray intersects a cell's square footprint
// when its projected centre is within half the projected width of the cell.
// For a fixed ray, crossed grid centres advance monotonically in depth.
function missSurface(mask,degrees,color){
 const width=235,height=155,mid=117,angle=degrees*Math.PI/180;
 const c=Math.cos(angle),s=Math.sin(angle),half=(Math.abs(c)+Math.abs(s))/2;
 const depth=new Float32Array(width*height).fill(-Infinity);
 const front=new Int32Array(depth.length).fill(-1);
 for(let y=0;y<189;y++)for(let x=0;x<135;x++){
   const u=mid-(x-67)*c+(y-94)*s,d=(x-67)*s+(y-94)*c;
   const first=Math.ceil(u-half+1e-9),last=Math.floor(u+half-1e-9);
   if(first>last)continue;
   for(let z=0,i=x+135*y;z<height;z++,i+=135*189){
     if(!mask[i])continue;
     for(let col=first;col<=last;col++){
       const k=col+width*(154-z);
       if(d>depth[k]){depth[k]=d;front[k]=i}
     }
   }
 }
 const frame=new ImageData(width,height);
 const visible=new Set();
 for(let k=0;k<front.length;k++){
   const i=front[k];
   if(i<0)continue;
   if(mask[i]===3){
     visible.add(i);
     frame.data.set([...color,255],4*k);
   }else{
     const delta=j=>front[j]>=0?Math.max(-4,Math.min(4,depth[j]-depth[k])): -4;
     const dx=delta(k-1)-delta(k+1),dy=delta(k-width)-delta(k+width);
     const light=.38+.64*Math.max(0,(1.6+dx*.38+dy*.47)/Math.hypot(2,dx,dy));
     frame.data.set([138*light,206*light,221*light,255],4*k);
   }
 }
 return {front,visible:visible.size,frame};
}

// Shared crop retains scale and position differences between the maps.
function missCrop(renders){
 let left=235,right=-1,top=155,bottom=-1;
 for(const {front} of renders)for(let k=0;k<front.length;k++)if(front[k]>=0){
   const x=k%235,y=Math.floor(k/235);
   left=Math.min(left,x);right=Math.max(right,x);
   top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(right<0)return {x:0,y:0,width:235,height:155};
 const width=Math.max(right-left+11,Math.ceil((bottom-top+11)*1.4));
 const height=Math.ceil(width/1.4);
 return {x:Math.floor((left+right+1-width)/2),y:Math.floor((top+bottom+1-height)/2),width,height};
}
