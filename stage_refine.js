"use strict";
// Compare integer cell totals and oriented face counts before conversion to area.
function checkPartition(graph,grid,labels,faces,resolution){
 const totals={},contacts=new Map();
 graph.nodes.forEach(({code,count,band})=>{
   if(!grid.entries[code]||!Number.isInteger(count)||count<1||
      !Number.isInteger(band)||band<0||band>=resolution)throw Error("Invalid piece");
   totals[code]=(totals[code]??0)+count;
 });
 for(const [i,j,f] of graph.links){
   const a=graph.nodes[i],b=graph.nodes[j];
   if(a.code===b.code){
     if(graph.blocks){
       const delta=a.block.map((v,k)=>Math.abs(v-b.block[k]));
       if(delta.reduce((s,v)=>s+v,0)!==1||f.some((v,k)=>(v>0)!==Boolean(delta[k])))
         throw Error("Invalid block contact");
       continue;
     }
     if(Math.abs(a.band-b.band)!==1||f[0]||f[1]||!f[2])throw Error("Invalid section cut");
     continue;
   }
   const key=Math.min(a.code,b.code)*256+Math.max(a.code,b.code);
   if(!contacts.has(key))contacts.set(key,[0,0,0]);
   f.forEach((v,k)=>contacts.get(key)[k]+=v);
 }
 for(const [code,{name}] of Object.entries(grid.entries)){
   if(totals[code]!==labels[name].count)throw Error("Volume mismatch");
   for(const other of Object.keys(grid.entries)){
     if(+other<=+code)continue;
     const expected=faces[code][other]??[0,0,0];
     const actual=contacts.get(+code*256+Number(other))??[0,0,0];
     if(expected.some((x,k)=>x!==actual[k]))throw Error("Contact mismatch");
   }
 }
 return true;
}
if(typeof module!=="undefined")module.exports={checkPartition};
