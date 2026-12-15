"use strict";
function resolveGuidance(data,hash,dims,label){
 const g=data?.catalog?.[hash], entry=g?.entries?.[label];
 if(!/^[0-9a-f]{64}$/.test(hash)||!entry||!Array.isArray(g.dims)||g.dims.length!==3||
    !g.dims.every((n,i)=>dims[i]===n)||![0,1,2].includes(entry.axis)||
    !Array.isArray(entry.cuts)||entry.cuts.length!==2||
    !entry.cuts.every(c=>Array.isArray(c)&&c.length===5&&c[0]===0&&c[4]===dims[entry.axis]&&
      c.every((x,i)=>Number.isInteger(x)&&(!i||x>c[i-1]))))return null;
 return {...entry,specimen:g.specimen,input:hash,sourceStudy:data.input};
}

function guidedSections(profile,item,mode,phase,follow="none"){
 const cuts=item.cuts[mode==="aligned"?0:1];
 if(!["aligned","spread"].includes(mode)||!Number.isInteger(phase)||phase<0||phase>=1000||
    cuts[4]!==profile.length)throw RangeError("Invalid guided section plan");
 const widths=cuts.slice(1).map((x,i)=>x-cuts[i]);
 const indices=widths.map((w,i)=>cuts[i]+Math.floor(w*phase/1000));
 const counts=indices.map(i=>profile[i]);
 const total=profile.reduce((s,n)=>s+n,0);
 if(!total)throw RangeError("Empty label");
 const estimate=counts.reduce((s,n,i)=>s+n*widths[i],0);
 if(!["none","miss","always"].includes(follow)||follow!=="none"&&widths.some(w=>w<2))
   throw RangeError("Invalid follow-up");
 const firstMiss=counts.every(x=>x===0);
 const extra=follow==="always"||follow==="miss"&&firstMiss;
 const secondPhase=(phase+500)%1000;
 const second=extra?widths.map((w,i)=>cuts[i]+Math.floor(w*secondPhase/1000)):[];
 const all=indices.concat(second),observed=all.map(i=>profile[i]);
 const weights=follow==="always"?widths.concat(widths).map(w=>w/2):widths.concat(second.map(()=>0));
 const weighted=observed.reduce((s,n,i)=>s+n*weights[i],0);
 let originalMisses=0,pairedMisses=0,firstError=0,pairedError=0,sum=0;
 for(let t=0;t<500;t++){
   let left=0,right=0;
   for(let j=0;j<4;j++){
     const w=widths[j];
     left+=w*profile[cuts[j]+Math.floor(w*t/1000)];
     right+=w*profile[cuts[j]+Math.floor(w*(t+500)/1000)];
   }
   originalMisses+=Number(!left)+Number(!right);
   if(!left&&!right)pairedMisses+=2;
   firstError+=Math.abs(left-total)+Math.abs(right-total);
   pairedError+=Math.abs(left+right-2*total);
   sum+=left+right;
 }
 const missedPositions=follow==="none"?originalMisses:pairedMisses;
 const audit={originalMisses,pairedMisses,meanPlanes:4+4*(follow==="always"?1:follow==="miss"?originalMisses/1000:0),
   originalMeanAbsolutePercent:firstError/(10*total),pairedMeanAbsolutePercent:pairedError/(10*total),
   meanSignedPercent:(sum-1000*total)/(10*total)};
 return {missedPositions,missedAll:observed.every(x=>x===0),method:follow==="none"?"atlas-guided-v1":"atlas-guided-v2",
   mode,specimen:item.specimen,input:item.input,sourceStudy:item.sourceStudy,follow,audit,firstMiss,
   firstEstimate:estimate,weights,secondPhaseThousandths:extra?secondPhase:null,
   candidate:item.name,landmarks:item.landmarks,phaseThousandths:phase,cuts,widths,indices:all,counts:observed,
   budget:all.length,cells:observed.reduce((s,n)=>s+n,0),total,estimate:weighted,signedPercent:100*(weighted/total-1)};
}
if(typeof module!=="undefined")module.exports={resolveGuidance,guidedSections};
