"use strict";
// Pinned atlas grids are reoriented before comparison. No deformation is applied.
function compareBrainMasks(a,b,code,step){
 const {width,height,depth,plane:stride}=brainGrid();
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==stride*depth||
    b.length!==a.length||!Number.isInteger(code)||code<0||code>9||!Number.isFinite(step)||step<=0)
   throw RangeError("Invalid comparison");
 const regions=[0,0,0,0],delta=new Uint32Array(depth);
 const centreA=[0,0,0],centreB=[0,0,0];
 for(let z=0,i=0;z<depth;z++)for(let y=0;y<height;y++)for(let x=0;x<width;x++,i++){
   const first=code?a[i]===code:a[i]!==0,second=code?b[i]===code:b[i]!==0;
   if(!first&&!second)continue;
   regions[+first+2*second]++;
   if(first!==second)delta[z]++;
   if(first){centreA[0]+=x;centreA[1]+=y;centreA[2]+=z}
   if(second){centreB[0]+=x;centreB[1]+=y;centreB[2]+=z}
 }
 const [,held,current,both]=regions,n=held+both,m=current+both;
 if(!n||!m)return null;
 const displacement=centreB.map((v,i)=>v/m-centreA[i]/n);
 // Symmetric nearest-grid rounding, including half-step ties.
 const shift=displacement.map(v=>Math.sign(v)*Math.round(Math.abs(v)));
 return {shift,ceiling:2*Math.min(n,m)/(n+m),held,current,both,dice:2*both/(n+m),distance:step*Math.hypot(...centreA.map((v,i)=>v/n-centreB[i]/m)),
   change:(m-n)*step**3/1000,plane:delta.indexOf(Math.max(...delta))};
}
function centreBrainMasks(a,b,code,step,original){
 const [dx,dy,dz]=original.shift,{width,height,depth}=brainGrid();
 const shifted=new Uint8Array(a.length);
 for(let z=0,i=0;z<depth;z++)for(let y=0;y<height;y++)for(let x=0;x<width;x++,i++){
   if(code?a[i]!==code:!a[i])continue;
   const u=x+dx,v=y+dy,w=z+dz;
   if(u<0||u>=width||v<0||v>=height||w<0||w>=depth)return null;
   shifted[u+width*(v+height*w)]=a[i];
 }
 const stats=compareBrainMasks(shifted,b,code,step);
 if(!stats||stats.change!==original.change||stats.ceiling!==original.ceiling)
   throw Error("Translation changed mask size");
 return {shifted,stats};
}
if(typeof module!=="undefined")module.exports={compareBrainMasks,centreBrainMasks};
