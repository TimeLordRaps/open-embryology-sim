"use strict";
// Horizontal runs are maximal within each row. Join overlapping same-label
// spans on the previous row and plane, then replay contacts after union.
function middleComponents(result,[w,h,d]){
 const area=w*h,records=Object.entries(result);
 const n=records.reduce((sum,[,r])=>sum+r.used/2,0);
 const parent=new Int32Array(n+1),code=new Uint8Array(n+1);
 let base=1;
 const runs=records.map(([id,r])=>{
   const start=base;
   base+=r.used/2;
   code.fill(+id,start,base);
   return {start,r,cursor:0};
 });
 parent.fill(-1);
 function root(i){
   while(parent[i]>0){
     if(parent[parent[i]]>0)parent[i]=parent[parent[i]];
     i=parent[i];
   }
   return i;
 }
 function join(i,j){
   if(!j||code[i]!==code[j])return;
   i=root(i);j=root(j);
   if(i===j)return;
   if(parent[i]>parent[j]){const tmp=i;i=j;j=tmp}
   parent[i]+=parent[j];parent[j]=i;
 }
 const labels=[],counts=[],seeds=[],pairs=new Map();
 const index=new Int32Array(n+1);
 function contact(a,b,axis,position){
   if(!b||a===b)return;
   const i=Math.min(a,b)-1,j=Math.max(a,b)-1,key=i*65536+j;
   if(labels[i]===labels[j])throw Error("Disconnected shared face");
   let edge=pairs.get(key);
   if(!edge){
     if(pairs.size>=262144)throw RangeError("Interface limit");
     pairs.set(key,edge={i,j,position,axis,faces:[0,0,0]});
   }
   // Store as exact integers in doubles. Three times a stack index can exceed 32 bits.
   (edge.locations??=[]).push(3*position+axis);
   edge.faces[axis]++;
 }
 let prior=new Int32Array(area),plane=new Int32Array(area);
 for(let pass=0;pass<2;pass++){
   prior.fill(0);
   for(const item of runs)item.cursor=0;
   for(let z=0;z<d;z++){
     plane.fill(0);
     for(const item of runs){
       item.begin=item.cursor;
       const {start,r}=item;
       while(item.cursor<r.used){
         const j=item.cursor,block=r.blocks[j>>>16],k=j%65536;
         const pos=block[k]-area*z,len=block[k+1];
         if(pos>=area)break;
         if(pos<0||!len||pos%w+len>w)throw Error("Invalid span");
         const id=start+j/2;
         let value=id;
         if(pass){
           const group=root(id);
           if(!index[group]){
             if(labels.length>=65535)throw RangeError("Component limit");
             index[group]=labels.push(code[id]);
             seeds.push([pos%w,Math.floor(pos/w),z]);counts.push(0);
           }
           value=index[group];
           counts[value-1]+=len;
         }
         plane.fill(value,pos,pos+len);
         item.cursor+=2;
       }
     }
     for(const {r,begin,cursor} of runs)for(let j=begin;j<cursor;j+=2){
       const block=r.blocks[j>>>16],k=j%65536,pos=block[k]-area*z,end=pos+block[k+1];
       for(let p=pos;p<end;p++){
       const a=plane[p];

       if(pass){
         if(p%w)contact(a,plane[p-1],0,z*area+p);
         if(p>=w)contact(a,plane[p-w],1,z*area+p);
         contact(a,prior[p],2,z*area+p);
       }else{
         if(p>=w&&(p===pos||plane[p-w]!==plane[p-w-1]))join(a,plane[p-w]);
         if(p===pos||prior[p]!==prior[p-1])join(a,prior[p]);
       }
     }
     }
     const tmp=prior;prior=plane;plane=tmp;
   }
   if(runs.some(t=>t.cursor!==t.r.used))throw Error("Incomplete spans");
 }
 const edges=[...pairs.values()].sort((a,b)=>a.i-b.i||a.j-b.j);
 const locations=edges.map(edge=>{
   const packed=Float64Array.from(edge.locations);
   delete edge.locations;
   return packed;
 });
 return {labels,counts,seeds,edges,locations};
}
if(typeof module!=="undefined")module.exports={middleComponents};
