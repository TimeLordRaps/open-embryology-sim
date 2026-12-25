"use strict";
const assert=require("node:assert/strict");
const {kidneyTree,regionalDepths}=require("../src/kidney_tree");
const cohort=require("node:vm").runInNewContext(require("node:fs").readFileSync("src/kidney_ternary.js","utf8")+";kidneyTernary");
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
function check(a,m,s){
 const center=mean(a);
 assert.equal(center.toFixed(1),m);
 assert.equal(Math.sqrt(a.reduce((sum,x)=>sum+(x-center)**2,0)/(a.length-1)).toFixed(1),s);
}
for(const variant of [0,1]){
 let forks=0;
 const groups=[[],[]],counts=[],caps=[];
 for(const lobes of cohort.trees){
   const seq=lobes.flat(),stats=[mean(seq),Math.max(...seq)];
   const tree=kidneyTree(seq.length,variant,stats,lobes,true);
   const {ranks}=regionalDepths(tree);
   const children=tree.map(()=>[]);
   tree.forEach(({parent},i)=>{if(i)children[parent].push(i)});
   const tips=[];
   function visit(i,d){
     const node=tree[i],next=children[i];
     assert.equal(node.depth,d);
     assert.equal(!!node.three,next.length===3);
     if(!next.length){
       tips.push(d);
       groups[[0,3].includes(ranks[i])?0:1].push(d);
       return 1;
     }
     if(next.length===3){forks++;assert.equal(d,2)}
     else assert.equal(next.length,2);
     const total=next.reduce((s,j)=>s+visit(j,d+1),0);
     assert.equal(total,node.n);
     return total;
   }
   counts.push(visit(0,0));caps.push(Math.max(...tips));
   assert.deepEqual(tips,Array.from(seq));
   if(tree.some(t=>t.three))assert.throws(()=>kidneyTree(seq.length,variant,stats,lobes));
 }
 assert.equal(forks,13);
 assert.equal(counts.length,10);
 check(counts,"74.1","15.2");check(caps,"8.8","0.4");check(groups.flat(),"6.3","1.2");
 assert.deepEqual(groups.map(a=>{
   a.sort((x,y)=>x-y);
   return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2;
 }),[6.5,5]);
 console.log("PASS layout",variant,"forks",forks,"tips",groups.flat().length);
}
const {resolveJunctions}=require("../src/kidney_resolution");
for(const v of [0,1])for(const policy of ["least","most"]){
 let gain=0,expected=0,connectors=0;
 const depths=[];
 for(const lobes of cohort.trees){
   const tips=lobes.flat(),base=kidneyTree(tips.length,v,[mean(tips),Math.max(...tips)],lobes,true);
   const resolved=resolveJunctions(base,policy),index=[];
   for(const [i,s] of base.entries())if(s.three){
     const counts=base.filter(c=>c.parent===i).map(c=>c.n);
     expected+=s.n-(policy==="least"?Math.max(...counts):Math.min(...counts));
   }
   let next=0;
   for(const [i,s] of resolved.entries()){
     const children=resolved.filter(c=>c.parent===i);
     assert.equal(children.length,s.n===1?0:2);
     assert.equal(s.depth,i?resolved[s.parent].depth+1:0);
     if(s.connector){connectors++;continue}
     index[i]=next;
     const original=base[next++];
     const p=resolved[s.parent]?.connector?resolved[s.parent].parent:s.parent;
     assert.equal(p<0?-1:index[p],original.parent);
     assert.deepEqual(s.end,original.end);
     if(s.n===1){
       depths.push(s.depth);
       gain+=s.depth-original.depth;
     }
   }
   assert.equal(next,base.length);
 }
 assert.equal(connectors,13);
 assert.equal(expected,gain);
 assert.equal(depths.length,741);
 console.log(v,policy,gain,mean(depths));
}
