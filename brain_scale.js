"use strict";
// Inverse sample an axis-aligned expansion. Each input cell must survive as
// a rectangular block. Only empty outer slices may fall outside the grid.
function forecastTissue(source,read,week,horizon,localSpacing=null,directional=false){
 const centres=forecastCentres(read,week,horizon),factor=centres[0].factor;
 if(directional&&localSpacing!==null)throw RangeError("Local adjustments require uniform expansion");
 const factors=directional?centres[0].axisFactors:[factor,factor,factor];
 if(!(source instanceof Uint8Array)||source.length!==135*189*155||
    !factors.every(v=>Number.isFinite(v)&&v>=1))throw RangeError("Unsupported grid or contraction");
 const maps=[135,189,155].map((n,k)=>{
   const mid=(n-1)/2;
   return Array.from({length:n},(_,i)=>Math.round(mid+(i-mid)/factors[k]));
 });
 const [xs,ys,zs]=maps;
 const data=new Uint8Array(source.length),counts=new Uint32Array(10);
 for(let z=0,i=0;z<155;z++)for(let y=0;y<189;y++){
   const offset=135*(ys[y]+189*zs[z]);
   for(let x=0;x<135;x++,i++){
     if(source[i]>9)throw RangeError("Invalid tissue code");
     if(source[i]&&(x<=xs[0]||x>=xs[134]||y<=ys[0]||y>=ys[188]||z<=zs[0]||z>=zs[154]))
       throw RangeError("Insufficient empty margin");
     data[i]=source[offset+xs[x]];
     counts[data[i]]++;
   }
 }
 if(localSpacing===null)return directional?{data,counts,factors}:{data,counts,factor};
 // Sample from the forecast position back toward the uniform prediction.
 const points=centres.map(r=>({code:r.code,moved:r.capped,target:r.pooled}));
 const field=residualGrid(points,localSpacing);
 if(!field||field.bound>.45000001)throw RangeError("Invalid forecast field");
 const proposal=sampleResidual(field,source,factor);
 const result=constrainBrainMap(data,proposal,135,189,true);
 const localCounts=new Uint32Array(10);
 for(const c of result.data)localCounts[c]++;
 return {...result,counts:localCounts,factor,uniform:data,bound:field.bound};
}

// Propose only ventricular exchanges within the uniformly expanded domain.
// Keep background and disputed label 4 fixed. Each site retains exactly one label.
function forecastVentricularExchange(source,read,week,horizon){
 const uniform=forecastTissue(source,read,week,horizon);
 const axis=forecastTissue(source,read,week,horizon,null,true);
 const proposal=uniform.data.slice();
 for(let i=0;i<proposal.length;i++){
   const a=proposal[i],b=axis.data[i];
   if(a&&b&&a!==4&&b!==4&&(a===5||b===5))proposal[i]=b;
 }
 const result=constrainBrainMap(uniform.data,proposal,135,189,true);
 const counts=new Uint32Array(10);
 for(const c of result.data)counts[c]++;
 return {...result,counts,factor:uniform.factor,factors:axis.factors};
}
