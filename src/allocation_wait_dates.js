"use strict";
function tally(t,before,after){
 if(before==null){t[after==null?5:3]++;return;}
 if(after==null){t[4]++;return;}
 const delta=after-before;
 t[delta<0?0:delta>0?2:1]++;
 t[6]+=Math.max(0,-delta);
 t[7]+=Math.max(0,delta);
 t[8]=Math.max(t[8],delta);
}
function dates(log,id){
 const result=new Map();
 for(const x of log){
   const key=id(x);
   if(!result.has(key))result.set(key,[x.day,null]);
   if(x.accepted)result.get(key)[1]=x.day;
 }
 return result;
}
module.exports={tally,dates};
