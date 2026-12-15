"use strict";
// Position in grid cells (integer centres). The warp is continuous at bin edges.
function mapAtlasPoint(point,from,to){
 if(!Array.isArray(point)||point.length!==3||!from||!to)return null;
 return point.map((v,k)=>{
   const a=from[k],b=to[k],u=v+.5,i=Math.floor(u);
   if(!Number.isFinite(v)||v<0||v>a.length-2)throw RangeError("Outside source grid");
   const q=a[i]+(u-i)*(a[i+1]-a[i]);
   let j=0;
   while(j<b.length-2&&b[j+1]<=q)j++;
   return j+(q-b[j])/(b[j+1]-b[j])-.5;
 });
}
// Leave the target out of both the weights and the displacement estimates.
// Distances are in millimetres. A unit-weight zero offset shrinks sparse fits.
function localAtlasPrediction(query,points,spacing,excludeRadius){
 const sum=[0,0,0];
 let weight=1;
 for(const neighbour of points){
   if(neighbour.code===query.code)continue;
   const distance=spacing*Math.hypot(...query.moved.map((v,i)=>v-neighbour.moved[i]));
   if(distance<excludeRadius)continue;
   const w=Math.exp(-.5*(distance/12)**2);
   weight+=w;
   for(let i=0;i<3;i++)sum[i]+=w*(neighbour.target[i]-neighbour.moved[i]);
 }
 if(weight===1)return null;
 const divisor=Math.max(weight,spacing*Math.hypot(...sum)/3);
 return query.moved.map((v,i)=>v+sum[i]/divisor);
}
function atlasCentreErrors(a,b,from,to,spacing){
 if(!a||!b||!from||!to||!Number.isFinite(spacing)||spacing<=0)return [];
 const points=[];
 for(let code=1;code<=87;code++){
   if(code>=83&&code<=85)continue; // Fluid and background dictionary groups
   const p=a[code],q=b[code];
   if(!p||!q)continue;
   const moved=mapAtlasPoint(p,from,to);
   // Partition in the source grid, without consulting target landmarks.
   const block=p.reduce((id,x,k)=>2*id+Number(x>=(from[k].length-2)/2),0);
   points.push({code,moved,target:q,p,block});
 }
 const rows=[];
 for(const point of points){
   const {code,moved,target:q,p}=point;
   const distance=x=>x?spacing*Math.hypot(...x.map((v,i)=>v-q[i])):null;
   const local=distance(localAtlasPrediction(point,points,spacing,0));
   const buffered=distance(localAtlasPrediction(point,points,spacing,10));
   const training=points.filter(other=>other.block!==point.block);
   const blocked=distance(localAtlasPrediction(point,training,spacing,10));
   rows.push({code,local,buffered,blocked,before:distance(p),after:distance(moved),section:Math.round(q[2])});
 }
 return rows.sort((x,y)=>y.after-x.after);
}
if(typeof module!=="undefined")module.exports={localAtlasPrediction,mapAtlasPoint,atlasCentreErrors};
