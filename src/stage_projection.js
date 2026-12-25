"use strict";
// Signed coordinates along each centre-to-centre axis, in target radius units.
function signedOffsets(stage,target,keys){
 const {centre,points}=stage[target];
 if(points.length<6||points.length%3)throw Error("Incomplete target");
 const offsets=[];
 let sum=0;
 for(let j=0;j<points.length;j+=3){
   const x=points[j]-centre[0],y=points[j+1]-centre[1],z=points[j+2]-centre[2];
   offsets.push([x,y,z]);sum+=x*x+y*y+z*z;
 }
 const radius=Math.sqrt(sum/offsets.length);
 if(!Number.isFinite(radius)||radius<=0)throw Error("Degenerate cloud");
 return keys.map(key=>{
   const delta=stage[key].centre.map((x,k)=>x-centre[k]);
   const distance=Math.hypot(...delta);
   if(!Number.isFinite(distance)||distance<=0)throw Error("Undefined direction");
   const [a,b,c]=delta.map(x=>x/distance);
   return offsets.map(([x,y,z])=>(x*a+y*b+z*c)/radius);
 });
}
function slabIndices(values,position,width){
 if(!Number.isFinite(position)||!Number.isFinite(width)||width<=0)throw Error("Invalid slab");
 const indices=[];
 values.forEach((x,j)=>{
   if(!Number.isFinite(x))throw Error("Invalid offset");
   if(x>=position-width/2&&x<position+width/2)indices.push(j);
 });
 return indices;
}
// Count original grid centres using the same sample radius as the slider.
// Fraction of a rectangle whose two projected coordinates sum to at most t.
// The projected side lengths satisfy b >= c >= 0.
function rectangleFraction(t,b,c){
 if(t<=0)return 0;
 if(t>=b+c)return 1;
 if(t<c)return 0.5*(t/b)*(t/c);
 if(t<=b)return (t-c/2)/b;
 const tail=b+c-t;
 return 1-0.5*(tail/b)*(tail/c);
}
function boxCut(volume,x,y,z,offset){
 // Integrate along the widest projected side. Normal must be unit length.
 if(x<y)[x,y]=[y,x];
 if(x<z)[x,z]=[z,x];
 if(y<z)[y,z]=[z,y];
 const edge=(x+y+z)/2-Math.abs(offset);
 if(edge<=0)return 0;
 return volume/x*(rectangleFraction(edge,y,z)-rectangleFraction(edge-x,y,z));
}
function fullSlab(...args){return measureSection(...args).inside}
function measureSection(record,dims,extent,target,landmark,position,width,drawCut,frame,expectedCount=target.count){
 const {points,centre}=target;
 if(![dims,extent,centre,landmark].every(v=>v.length===3&&v.every(Number.isFinite))||
    !dims.every(n=>Number.isSafeInteger(n)&&n>0)||!extent.every(v=>v>0)||
    !Number.isFinite(position)||!Number.isFinite(width)||width<=0||
    points.length<6||points.length%3||!Number.isSafeInteger(record.used)||record.used<=0||record.used%2)
   throw Error("Invalid section");
 let sum=0;
 for(let i=0;i<points.length;i+=3){
   const x=points[i]-centre[0],y=points[i+1]-centre[1],z=points[i+2]-centre[2];
   sum+=x*x+y*y+z*z;
 }
 const radius=Math.sqrt(sum/(points.length/3));
 const delta=landmark.map((v,j)=>v-centre[j]),distance=Math.hypot(...delta);
 if(!(radius>0&&distance>0&&Number.isFinite(radius+distance)))throw Error("Undefined section");
 const [a,b,c]=delta.map(v=>v/distance),[w,h,d]=dims;
 const [xs,ys,zs]=dims.map((n,k)=>Float64Array.from({length:n},(_,i)=>(i+.5)/n*extent[k]-centre[k]));
 const [dx,dyCell,dzCell]=extent.map((v,k)=>v/dims[k]);
 const stepX=Math.abs(a)*dx,stepY=Math.abs(b)*dyCell,stepZ=Math.abs(c)*dzCell;
 const plane=position*radius;
 const polygon=drawCut?(typeof module==="undefined"?sectionFrame:require("./stage_cut").sectionFrame)([a,b,c],plane,frame):null;
 const aligned=[a,b,c].findIndex(v=>v!==0&&[a,b,c].filter(q=>q!==0).length===1);
 // Assign coincident faces to the cell starting at the face in grid order.
 const owner=aligned<0?-1:Math.floor((centre[aligned]+plane/[a,b,c][aligned])/extent[aligned]*dims[aligned]);
 let total=0,inside=0,previous=0,area=0,correction=0;
 for(let j=0;j<record.used;j+=2){
   const block=record.blocks[j>>>16],p=block[j%65536],n=block[j%65536+1];
   const x=p%w,y=Math.floor(p/w)%h,z=Math.floor(p/(w*h));
   if(!Number.isSafeInteger(p)||!Number.isSafeInteger(n)||p<previous||n<1||x+n>w||z>=d)throw Error("Invalid run");
   previous=p+n;total+=n;
   const dy=ys[y]*b,dz=zs[z]*c;
   // Reverse decreasing runs so both endpoints use the same lower bound.
   function lower(bound){
     let lo=0,hi=n;
     while(lo<hi){
       const mid=Math.floor((lo+hi)/2),k=a<0?x+n-1-mid:x+mid;
       if((xs[k]*a+dy+dz)/radius<bound)lo=mid+1;
       else hi=mid;
     }
     return lo;
   }
   inside+=lower(position+width/2)-lower(position-width/2);
   let cut=0;
   if(aligned===0)cut=x<=owner&&owner<x+n?dyCell*dzCell:0;
   else if(aligned===1)cut=y===owner?n*dx*dzCell:0;
   else if(aligned===2)cut=z===owner?n*dx*dyCell:0;
   else{
     const offset=((x+n/2)*dx-centre[0])*a+dy+dz-plane;
     if(Math.abs(offset)<(n*stepX+stepY+stepZ)/2)
       cut=boxCut(n*dx*dyCell*dzCell,n*stepX,stepY,stepZ,offset);
   }
   if(polygon&&cut>0)drawCut(polygon(
     [x*dx-centre[0],y*dyCell-centre[1],z*dzCell-centre[2]],
     [(x+n)*dx-centre[0],(y+1)*dyCell-centre[1],(z+1)*dzCell-centre[2]]));
   const adjusted=cut-correction,next=area+adjusted;
   correction=(next-area)-adjusted;
   area=next;
 }
 if(total!==expectedCount)throw Error("Section count disagreement");
 if(!Number.isFinite(area)||area<0)throw Error("Invalid section area");
 return {inside,area,section:{normal:[a,b,c],plane,frame,centre,extent,dims}};
}
function tissueProjections(stage,target,keys){
 return signedOffsets(stage,target,keys).map(values=>{
   values.sort((x,y)=>x-y);
   return Array.from({length:200},(_,i)=>values[Math.floor((i+.5)*values.length/200)]);
 });
}
function predictProjections(first,middle,target){
 const keys=Object.keys(first).filter(k=>k!==target).sort();
 if(!keys.length||Object.keys(middle).length!==keys.length+1)throw Error("Unmatched labels");
 const earlier=tissueProjections(first,target,keys),baseline=tissueProjections(middle,target,keys);
 const extrapolate=typeof module==="undefined"?orderedTrend:require("./stage_radial").orderedTrend;
 const pooled=baseline.map((v,i)=>v.map((x,j)=>(x+earlier[i][j])/2));
 return {keys,baseline,pooled,trend:baseline.map((v,i)=>extrapolate(earlier[i],v))};
}
function scoreProjections(prediction,late,target){
 const {keys,baseline,trend,pooled}=prediction;
 const observed=tissueProjections(late,target,keys);
 const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
 const errors=profiles=>profiles.map((v,i)=>rms(v.map((x,j)=>x-observed[i][j])));
 const retained=errors(baseline),projected=errors(trend),averaged=errors(pooled);
 return {observed,retained,projected,averaged,pooledError:rms(averaged),baselineError:rms(retained),trendError:rms(projected)};
}
function drawProjections(panel,stages,target){
 panel.replaceChildren();
 let p,r;
 try{
   p=predictProjections(stages[0],stages[1],target);
   r=scoreProjections(p,stages[2],target);
 }catch{panel.textContent="Directional comparison unavailable.";return}
 const summary=document.createElement("p"),select=document.createElement("select");
 summary.dataset.directionError=String(r.trendError);
 summary.textContent="Across "+p.keys.length+" directions / retained error "+r.baselineError.toFixed(5)+
   " / extrapolated error "+r.trendError.toFixed(5)+" / two-stage mean error "+r.pooledError.toFixed(5)+". Lower is closer to stage 23.";
 for(const name of p.keys)select.add(new Option(name.replaceAll("_"," "),name));
 const label=document.createElement("label"),chart=document.createElement("div");
 label.append("Direction from "+target.replaceAll("_"," ")+" toward",select);
 function render(){
   const i=select.selectedIndex;
   chart.replaceChildren();
   const series=[p.baseline[i],p.trend[i],p.pooled[i],r.observed[i]];
   const limit=Math.max(1,...series.flat().map(Math.abs));
   const position=x=>50+50*x/limit;
   for(const [j,v] of series.entries()){
     const row=document.createElement("p"),track=document.createElement("div");
     const color=["#ffbe72","#65e9d5","#f59ad7","#baacff"][j];
     const low=v[10],high=v[189],median=(v[99]+v[100])/2;
     row.textContent=["Stage 18","Extrapolated","Mean of stages 13 and 18","Stage 23"][j]+" / "+low.toFixed(3)+" to "+high.toFixed(3)+" / median "+median.toFixed(3);
     track.style.cssText="position:relative;height:16px;background:linear-gradient(90deg,#071823 49.8%,#fff 50%,#071823 50.2%)";
     const band=document.createElement("div"),tick=document.createElement("div");
     band.style.cssText="position:absolute;top:4px;height:8px;border-radius:5px;background:"+color+";left:"+position(low)+"%;width:"+(position(high)-position(low))+"%";
     tick.style.cssText="position:absolute;width:3px;height:16px;background:"+color+";left:"+position(median)+"%";
     track.append(band,tick);chart.append(row,track);
   }
   chart.append("Direction error / retained "+r.retained[i].toFixed(5)+" / extrapolated "+r.projected[i].toFixed(5)+" / two-stage mean "+r.averaged[i].toFixed(5));
 }
 select.onchange=render;render();panel.append(summary,label,chart);
}
if(typeof module!=="undefined")module.exports={predictProjections,scoreProjections,tissueProjections,signedOffsets,slabIndices,fullSlab,measureSection};
