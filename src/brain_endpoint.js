"use strict";
// Necessary conditions only. Code zero in groups denotes the nonzero union.
// In contacts it denotes background, as in constrainBrainMap.
function endpointSignature(data,w=brainGrid().width,h=brainGrid().height){
 if(!(data instanceof Uint8Array)||![w,h,data.length/(w*h)].every(x=>Number.isInteger(x)&&x>=3))
   throw RangeError("Invalid grid");
 const groups=Array(10).fill(0),contacts=new Set(),s=w*h;
 const union=new Uint8Array(data.length);
 function edge(a,b){if(a!==b)contacts.add(10*Math.min(a,b)+Math.max(a,b))}
 for(let i=0;i<data.length;i++){
   const c=data[i];
   if(c>9)throw RangeError("Invalid label");
   union[i]=+(c!==0);
   if(i%w)edge(c,data[i-1]);
   if(i%s>=w)edge(c,data[i-w]);
   if(i>=s)edge(c,data[i-s]);
 }
 for(const c of labelIslands(data,w,h).codes.slice(1))groups[c]++;
 groups[0]=labelIslands(union,w,h).codes.length-1;
 return {groups,contacts:[...contacts].sort((a,b)=>a-b)};
}
function endpointAudit(a,b,w=brainGrid().width,h=brainGrid().height){
 if(a.length!==b.length)throw RangeError("Different grids");
 const before=endpointSignature(a,w,h),after=endpointSignature(b,w,h);
 const gained=after.contacts.filter(c=>!before.contacts.includes(c));
 const lost=before.contacts.filter(c=>!after.contacts.includes(c));
 const reserved=new Uint8Array(a.length),s=w*h;
 let fixed=0,disjoint=0;
 for(let i=0;i<a.length;i++){
   if(a[i]!==b[i]&&(! (i%w)||i%w===w-1||i%s<w||i%s>=s-w||i<s||i>=a.length-s)){
     reserved[i]=1;fixed++;
   }
 }
 // Each disjoint forbidden target face needs at least one differing cell
 // in every admissible intermediate. Never count fixed changes twice.
 function match(i,j){
   if(reserved[i]||reserved[j]||b[i]===b[j])return;
   if(gained.includes(10*Math.min(b[i],b[j])+Math.max(b[i],b[j]))){
     reserved[i]=reserved[j]=1;disjoint++;
   }
 }
 if(gained.length)for(let i=0;i<b.length;i++){
   if(i%w)match(i,i-1);
   if(i%s>=w)match(i,i-w);
   if(i>=s)match(i,i-s);
 }
 // A single relabel can join six groups into one or split one into six.
 let groupBound=0;
 for(let c=0;c<10;c++)groupBound=Math.max(groupBound,Math.ceil(Math.abs(before.groups[c]-after.groups[c])/5));
 const minimum=Math.max(fixed+disjoint,groupBound,Number(lost.length>0));
 return {before,after,gained,lost,fixed,disjoint,minimum};
}
