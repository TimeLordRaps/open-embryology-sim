"use strict";
function boundaryRows([w,h,d],counts,limit=12000,spanLimit=0,names={},samples=null,lattice=null){
 const surfaces=counts.map((n,id)=>({contacts:{},axes:[0,0,0],crop:0,n:0,faces:new Float64Array(id?Math.min(6*n,limit):0)}));
 // A face index and a row length minus one fit exactly in 47 bits.
 const runs=counts.map(()=>[]);let retained=0;
 // Runs carry separate roots for same-code pieces and all-open regions.
 const pieces=new Set();
 const ranks=counts.map(()=>0),owners=counts.map(()=>[]);
 function root(a){
   while(a.parent){if(a.parent.parent)a.parent=a.parent.parent;a=a.parent}
   return a;
 }
 function join(a,b){
   a=root(a);b=root(b);
   if(a===b)return a;
   if(a.size<b.size)[a,b]=[b,a];
   a.size+=b.size;b.parent=a;
   return a;
 }
 function edge(a,b){
   const links=a.links??=new Map();
   let axes=links.get(b);
   if(!axes){
     axes=[0,0,0];links.set(b,axes);
     (b.links??=new Map()).set(a,axes);
   }
   return axes;
 }
 function link(a,b,axis,n){
   if(!a||!b)return;
   a=root(a);b=root(b);
   if(a===b)return;
   const region=join(a.region,b.region);
   if(a.code===b.code){
     const merged=join(a,b);
     merged.region=region;merged.first=Math.min(a.first,b.first);
     const child=merged===a?b:a;
     if(child.head){
       if(merged.tail)lattice.owners[merged.tail-1]=child.head;
       else merged.head=child.head;
       merged.tail=child.tail;
     }
     if(child.links){
       for(const [other,counts] of child.links){
         other.links.delete(child);
         const axes=edge(merged,other);
         for(let k=0;k<3;k++)axes[k]+=counts[k];
       }
       child.links=null;
     }
     pieces.delete(child);
   }else{
     edge(a,b)[axis]+=n;
   }
 }
 const prior=Array(h),outside=[w,0];
 let row=[],prev=outside,y=0,z=0,x=0,seed=24;
 function add(id,p,axis,sign,n,crop){
   if(!id)return;
   const s=surfaces[id],a=s.faces;
   if(spanLimit&&runs[id]){
     if(retained>=6000000&&names[id]){
       let largest=0;
       for(let j=1;j<runs.length;j++)if(!names[j]&&runs[j]?.length>runs[largest].length)largest=j;
       if(largest){retained-=runs[largest].length;runs[largest]=null}
     }
     if(runs[id].length>=spanLimit||retained>=6000000){
       retained-=runs[id].length;runs[id]=null;
     }else{
       runs[id].push((6*p+2*axis+Number(sign>0))*4096+n-1);retained++;
     }
   }
   s.axes[axis]+=n;if(crop)s.crop+=n;
   for(let j=0;j<n;j++){
     let k=s.n++;
     if(k>=a.length){
       seed=(Math.imul(seed,1664525)+1013904223)>>>0;
       k=Math.floor(seed/4294967296*s.n);
     }
     if(k<a.length)a[k]=6*(p+j)+2*axis+(sign>0?1:0);
   }
 }
 function contact(a,b,axis,n){
   if(!a||!b||a===b)return;
   const counts=surfaces[a].contacts[b]??=[0,0,0];
   surfaces[b].contacts[a]=counts;
   counts[axis]+=n;
 }
 function compare(other,axis,step,crop){
   let i=0,j=0,start=0;
   while(start<w){
     const end=Math.min(row[i],other[j]),a=row[i+1],b=other[j+1];
     if(a&&b)link(row.nodes[i],other.nodes[j],axis,end-start);
     if(a!==b){
       contact(a,b,axis,end-start);
       const p=(z*h+y)*w+start;
       add(a,p,axis,-1,end-start,crop);
       add(b,p-step,axis,1,end-start,crop);
     }
     if(row[i]===end)i+=2;
     if(other[j]===end)j+=2;
     start=end;
   }
 }
 function finish(){
   const base=(z*h+y)*w;
   row.nodes=[];
   let line=-1;
   if(lattice){
     const {dims:[nx,ny,nz],origin:[,oy,oz],stride:[,dy,dz]}=lattice;
     const iy=(y-oy)/dy,iz=(z-oz)/dz;
     if(Number.isInteger(iy)&&Number.isInteger(iz)&&iy>=0&&iy<ny&&iz>=0&&iz<nz)line=nx*(iy+ny*iz);
   }
   for(let i=0;i<row.length;i+=2){
     const start=i?row[i-2]:0,end=row[i],id=row[i+1];
     if(id){
       const size=end-start;
       const node={size,first:base+start,code:id,region:{size}};
       row.nodes[i]=node;pieces.add(node);
       // One-based links let a later union splice sample lists without
       // keeping every row node alive. Reuse the array for final owners.
       if(line>=0){
         const dx=lattice.stride[0],ox=lattice.origin[0];
         const first=Math.max(0,Math.ceil((start-ox)/dx));
         const last=Math.min(lattice.dims[0],Math.ceil((end-ox)/dx));
         if(first<last){
           node.head=line+first+1;node.tail=line+last;
           for(let j=node.head;j<node.tail;j++)lattice.owners[j-1]=j+1;
         }
       }
       if(samples){
         const n=samples[id].length,refs=owners[id];
         while(refs.length<n&&Math.floor((refs.length+.5)*counts[id]/n)<ranks[id]+size)refs.push(node);
         ranks[id]+=size;
       }
       if(i)link(node,row.nodes[i-2],0,1);
     }
     if(i)contact(id,row[i-1],0,1);
     add(id,base+start,0,-1,1,start===0);
     add(id,base+end-1,0,1,1,end===w);
     if(y===h-1)add(id,base+start,1,1,end-start,true);
     if(z===d-1)add(id,base+start,2,1,end-start,true);
   }
   compare(prev,1,w,y===0);compare(prior[y]||outside,2,w*h,z===0);
   prior[y]=prev=row;row=[];x=0;
   if(++y===h){y=0;z++;prev=outside}
 }
 return {
   push(id,n){
     while(n){
       const take=Math.min(n,w-x);x+=take;n-=take;
       if(row.length&&row[row.length-1]===id)row[row.length-2]=x;
       else row.push(x,id);
       if(x===w)finish();
     }
   },
   result(){
     if(z!==d||x||y)throw Error("Incomplete surface");
     for(const s of surfaces)s.faces=s.faces.slice(0,s.n);
     if(spanLimit)surfaces.forEach((s,id)=>{
       if(s.n>s.faces.length&&runs[id])s.runs=Float64Array.from(runs[id]);
     });
     const totals=counts.map(()=>0);
     for(const node of pieces){
       const region=root(node.region),s=surfaces[node.code];
       (s.pieces??=[]).push([node.first,node.size,region.first??=node.first]);
       if(node.links)for(const [other,axes] of node.links){
         if(node.code<other.code)(s.interfaces??=[]).push([node.first,other.first,...axes]);
       }
       totals[node.code]+=node.size;
     }
     if(totals.some((n,i)=>i&&n!==counts[i]))throw Error("Component count mismatch");
     if(samples)for(let id=1;id<counts.length;id++){
       if(owners[id].length!==samples[id].length)throw Error("Incomplete sample ownership");
       surfaces[id].owners=Uint32Array.from(owners[id],node=>root(node).first);
     }
     if(lattice){
       const lookup=new Map();
       for(const s of surfaces)for(const [first] of s.pieces||[])lookup.set(first,lookup.size+1);
       for(const node of pieces){
         const index=lookup.get(node.first);
         for(let j=node.head;j;){
           if(lattice.values[j-1]!==node.code)throw Error("Volume label mismatch");
           const next=lattice.owners[j-1];lattice.owners[j-1]=index;j=next;
         }
       }
       for(let i=0;i<lattice.values.length;i++)
         if(Boolean(lattice.owners[i])!==Boolean(lattice.values[i]))throw Error("Missing volume owner");
     }
     return surfaces;
   }
 };
}
function facePosition(v,m){
 const [w,h]=m.dims,p=Math.floor(v/6),axis=Math.floor(v%6/2);
 const q=[p%w,Math.floor(p/w)%h,Math.floor(p/(w*h))];
 q[axis]+=v%2?.5:-.5;
 return q.map((x,k)=>x*m.step[k]);
}
function spreadFaces(faces,limit){
 const n=Math.min(faces.length,limit);
 return Array.from({length:n},(_,i)=>faces[Math.floor((i+.5)*faces.length/n)]);
}
function surfaceGap(a,b){
 if(!a.length||!b.length)throw Error("Missing surface");
 function directed(src,dst){
   let total=0;
   for(const p of src){
     let best=Infinity;
     for(const q of dst){
       const x=p[0]-q[0],y=p[1]-q[1],z=p[2]-q[2];
       best=Math.min(best,x*x+y*y+z*z);
     }
     total+=Math.sqrt(best);
   }
   return total/src.length;
 }
 return (directed(a,b)+directed(b,a))/2;
}
if(typeof module!=="undefined")module.exports={spreadFaces,boundaryRows,facePosition,surfaceGap};
