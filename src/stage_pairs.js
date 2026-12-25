"use strict";
// Group only unambiguous exact source names. No numeric cross-file joins.
function stagePairs(extras){
 const groups=new Map();
 extras.forEach((items,i)=>{
   for(const [code,{candidate}] of Object.entries(items)){
     if(!candidate)continue;
     if(!groups.has(candidate))groups.set(candidate,new Map());
     const group=groups.get(candidate);
     group.set(i,group.has(i)?null:code);
   }
 });
 return [...groups].filter(([,g])=>g.size>=2&&![...g.values()].includes(null))
   .sort(([a],[b])=>a<b?-1:a>b?1:0);
}
function centreGaps(rows){
 const gaps=[];
 rows.forEach((r,i)=>{
   if(!r.marker)return;
   for(let j=0;j<i;j++)if(rows[j].marker){
     const distance=Math.hypot(...r.marker.map((x,k)=>x-rows[j].marker[k]));
     gaps.push({i:j,j:i,distance});
   }
 });
 return gaps;
}
if(typeof module!=="undefined")module.exports={stagePairs,centreGaps};
