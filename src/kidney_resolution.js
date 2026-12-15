/* Resolve each three-way junction into two binary forks with fixed tip coordinates.
   Selecting the largest direct child minimizes total added generation count. */
function resolveJunctions(tree,policy){
 if(!["least","most"].includes(policy))throw RangeError("Unknown resolution");
 const children=tree.map(()=>[]),out=[],indices=[],links=new Map();
 tree.forEach(({parent},i)=>{if(i)children[parent].push(i)});
 for(const [i,node] of tree.entries()){
   const parent=links.get(i)??(i?indices[node.parent]:-1);
   indices[i]=out.length;
   const copy={...node,parent,depth:i?out[parent].depth+1:0,
     start:i?out[parent].end:node.start,three:false};
   out.push(copy);
   if(!node.three)continue;
   const branches=children[i].slice();
   if(branches.length!==3)throw Error("Expected three children");
   branches.sort((a,b)=>(tree[a].n-tree[b].n)*(policy==="least"?-1:1));
   const [,a,b]=branches;
   const end=node.end.map((v,j)=>v+.3*((tree[a].end[j]+tree[b].end[j])/2-v));
   links.set(a,out.length);links.set(b,out.length);
   out.push({parent:indices[i],start:node.end,end,n:tree[a].n+tree[b].n,depth:copy.depth+1,connector:true});
 }
 return out;
}
if(typeof module!=="undefined")module.exports={resolveJunctions};
