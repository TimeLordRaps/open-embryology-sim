"use strict";
// Count only positive-axis interfaces. Never cross a row or slice boundary.
function labelInterfaces(data,[w,h,d]){
 if(!(data instanceof Uint8Array)||data.length!==w*h*d||![w,h,d].every(n=>Number.isInteger(n)&&n>0))
   throw RangeError("Expected a byte label grid");
 const table=new Uint32Array(256*256*3);
 function add(a,b,axis){
   if(b&&a!==b)table[3*(Math.min(a,b)*256+Math.max(a,b))+axis]++;
 }
 let i=0;
 for(let z=0;z<d;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const id=data[i];
   if(!id)continue;
   if(x+1<w)add(id,data[i+1],0);
   if(y+1<h)add(id,data[i+w],1);
   if(z+1<d)add(id,data[i+w*h],2);
 }
 return (a,b)=>{
   const k=3*(Math.min(a,b)*256+Math.max(a,b));
   return [table[k],table[k+1],table[k+2]];
 };
}
function pairedInterfaces(volumes,names){
 for(const v of volumes)v.interfaces??=labelInterfaces(v.raw,v.dims);
 const rows=[];
 for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++){
   const a=names[i],b=names[j];
   const faces=volumes.map(v=>v.interfaces(v.ids.get(a),v.ids.get(b)));
   const counts=faces.map(f=>f[0]+f[1]+f[2]);
   rows.push({a,b,faces,counts});
 }
 return rows;
}
if(typeof module!=="undefined")module.exports={labelInterfaces,pairedInterfaces};
// All eight parity subgrids. A two-cell jump can bridge a missing layer.
function boundaryStress(data,dims,inspectFiltered=null){
 const [w,h,d]=dims,wh=w*h;
 if(!(data instanceof Uint8Array)||data.length!==wh*d||dims.some(n=>!Number.isInteger(n)||n<2))
   throw RangeError("Each axis needs at least two samples");
 const masks=new Uint8Array(65536),filtered=data.slice();
 function mark(a,b,bit){
   if(b&&a!==b)masks[Math.min(a,b)*256+Math.max(a,b)]|=bit;
 }
 const votes=new Uint8Array(256);
 let i=0,changed=0;
 for(let z=0;z<d;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const a=data[i];
   if(a){
     const bit=1<<((x&1)+2*(y&1)+4*(z&1));
     if(x+2<w)mark(a,data[i+2],bit);
     if(y+2<h)mark(a,data[i+2*w],bit);
     if(z+2<d)mark(a,data[i+2*wh],bit);
   }
   if(!x||!y||!z||x===w-1||y===h-1||z===d-1)continue;
   const l=data[i-1],r=data[i+1],t=data[i-w],b=data[i+w],f=data[i-wh],g=data[i+wh];
   if(a===l&&a===r&&a===t)continue;
   votes[l]++;votes[r]++;votes[t]++;votes[b]++;votes[f]++;votes[g]++;
   // A strict majority must appear among the first three votes.
   const winner=votes[l]>=4?l:votes[r]>=4?r:votes[t]>=4?t:a;
   votes[l]=votes[r]=votes[t]=votes[b]=votes[f]=votes[g]=0;
   if(winner!==a){filtered[i]=winner;changed++}
 }
 const lookup=labelInterfaces(filtered,dims);
 if(inspectFiltered)inspectFiltered(filtered);
 return (a,b)=>{
   const mask=masks[Math.min(a,b)*256+Math.max(a,b)];
   let phases=0;
   for(let bits=mask;bits;bits>>=1)phases+=bits&1;
   return {mask,phases,smoothed:lookup(a,b).some(Boolean),changed};
 };
}
if(typeof module!=="undefined")module.exports.boundaryStress=boundaryStress;

// Multi-source shortest paths on a restricted six-neighbour label grid.
function contactPaths(data,dims,ids,ordered=false){
 const [w,h,d]=dims,p=w*h;
 if(dims.length!==3||!dims.every(n=>Number.isInteger(n)&&n>0)||p*d!==data.length||
    !(data instanceof Uint8Array)||ids.length<2||new Set(ids).size!==ids.length||
    !ids.every(n=>Number.isInteger(n)&&n>0&&n<=255))throw RangeError("Invalid contact grid");
 const allowed=new Uint8Array(256),counts=new Uint32Array(256);
 ids.forEach((id,i)=>{allowed[id]=i+1});
 for(let i=0;i<data.length;i++)counts[data[i]]++;
 const size=ids.reduce((sum,id)=>sum+counts[id],0);
 if(size>8000000)throw RangeError("Contact search exceeds eight million cells");
 const parent=new Uint8Array(data.length),queue=new Uint32Array(size),source=ids[0];
 const delta=[0,-1,1,-w,w,-p,p],first=new Map();
 let tail=0;
 for(let i=0;i<data.length;i++)if(data[i]===source){queue[tail++]=i;parent[i]=7}
 function add(j,back){
   if(parent[j]||!allowed[data[j]])return;
   if(ordered){
     const advance=allowed[data[j]]-allowed[data[j+delta[back]]];
     if(advance<0||advance>1)return;
   }
   parent[j]=back;queue[tail++]=j;
   if(!first.has(data[j]))first.set(data[j],j);
 }
 for(let head=0;head<tail;head++){
   const i=queue[head],x=i%w,y=Math.floor(i/w)%h;
   if(x)add(i-1,2);
   if(x+1<w)add(i+1,1);
   if(y)add(i-w,4);
   if(y+1<h)add(i+w,3);
   if(i>=p)add(i-p,6);
   if(i+p<data.length)add(i+p,5);
 }
 return ids.slice(1).map(target=>{
   const path=[];
   if(first.has(target)){
     let i=first.get(target);
     while(true){
       path.push(i);
       if(parent[i]===7)break;
       i+=delta[parent[i]];
     }
     path.reverse();
   }
   return {target,status:(!counts[source]||!counts[target]||(ordered&&ids.slice(0,ids.indexOf(target)).some(id=>!counts[id])))?"UNKNOWN":path.length?"CONNECTED":"NO_PATH",
     steps:path.length?path.length-1:null,path};
 });
}
if(typeof module!=="undefined")module.exports.contactPaths=contactPaths;

// Measure a fixed path, without reoptimizing it for a spacing assumption.
function routeGeometry(data,dims,path,scale){
 if(!path.length)return null;
 const [w,h,d]=dims,plane=w*h;
 if(w*h*d!==data.length||!path.every(i=>Number.isInteger(i)&&i>=0&&i<data.length))
   throw RangeError("Invalid route grid");
 const point=i=>[i%w,Math.floor(i/w)%h,Math.floor(i/plane)];
 const steps=[0,0,0],sections=[];
 for(let j=1;j<path.length;j++){
   const a=point(path[j-1]),b=point(path[j]);
   const change=a.map((v,i)=>Math.abs(v-b[i]));
   if(change.reduce((m,n)=>m+n)!==1)throw RangeError("Nonadjacent path");
   steps[change.indexOf(1)]++;
 }
 const mark=new Uint8Array(plane),queue=new Uint32Array(plane);
 for(let start=0,end;start<path.length;start=end){
   const label=data[path[start]];
   end=start+1;
   while(end<path.length&&data[path[end]]===label)end++;
   const mid=Math.floor((start+end-1)/2),index=path[mid],offset=index-index%plane;
   mark.fill(0);
   let count=1,inner=0,added=0,cropped=false;
   queue[0]=index%plane;mark[queue[0]]=1;
   function visit(j){
     if(data[offset+j]!==label){
       if(!mark[j]){mark[j]=2;added++}
       return 0;
     }
     if(!mark[j]){mark[j]=1;queue[count++]=j}
     return 1;
   }
   for(let k=0;k<count;k++){
     const i=queue[k],x=i%w,y=Math.floor(i/w);
     if(x===0||x===w-1||y===0||y===h-1)cropped=true;
     const neighbours=(x?visit(i-1):0)+(x<w-1?visit(i+1):0)+(y?visit(i-w):0)+(y<h-1?visit(i+w):0);
     if(neighbours===4)inner++;
   }
   const stations=[];
   if(end-start>=5){
     for(const fraction of [.25,.5,.75]){
       const step=start+Math.floor((end-start-1)*fraction);
       const radius=Math.min(4,step-start,end-1-step);
       const plane=normalSection(data,dims,scale.centres,point(path[step]),point(path[step-radius]),point(path[step+radius]));
       const wide=Math.min(8,step-start,end-1-step);
       const alternate=wide>radius?normalSection(data,dims,scale.centres,point(path[step]),point(path[step-wide]),point(path[step+wide])):null;
       const first=plane?.fine.areaSquareMicrometres,second=alternate?.fine.areaSquareMicrometres;
       stations.push({step,radius,plane,wide,alternate,orientationChangePercent:first&&second?100*(second/first-1):null});
     }
   }
   sections.push({label,step:mid,cell:point(index),cells:count,eroded:inner,dilated:count+added,cropped,stations,trace:centroidTrace(data,dims,scale.centres,path,start,end,point)});
 }
 const assumptions={};
 for(const key of ["centres","edges","publishedDepth"]){
   const spacing=scale[key];
   if(spacing.length!==3||!spacing.every(v=>Number.isFinite(v)&&v>0))throw RangeError("Invalid route scale");
   const area=spacing[0]*spacing[1];
   assumptions[key]={spacingMicrometres:spacing,lengthMicrometres:steps.reduce((t,n,i)=>t+n*spacing[i],0),
     areasSquareMicrometres:sections.map(s=>[s.eroded*area,s.cells*area,s.dilated*area])};
 }
 return {model:"fixed-grid-route-8",steps,sections,assumptions,physicalCalibration:"UNKNOWN",lumenArea:"UNKNOWN"};
}
if(typeof module!=="undefined")module.exports.routeGeometry=routeGeometry;

// A local chord defines the plane, not a proven anatomical vessel axis.
function normalSection(data,dims,spacing,origin,start,end,expanded=false){
 const [w,h]=dims;
 const label=data[origin[0]+w*(origin[1]+h*origin[2])];
 const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
 const unit=a=>a.map(x=>x/Math.hypot(...a));
 const chord=end.map((v,i)=>(v-start[i])*spacing[i]);
 if(!Math.hypot(...chord))return null;
 const normal=unit(chord),u=unit(cross(normal,Math.abs(normal[2])<.9?[0,0,1]:[0,1,0])),v=cross(normal,u);
 function sample(factor){
   const pitch=Math.min(...spacing)/factor,r=(expanded?96:48)*factor,width=2*r+1;
   const seen=new Uint8Array(width*width),queue=new Uint32Array(width*width);
   queue[0]=r*width+r;seen[queue[0]]=1;
   let count=1,clip=false,frame=false,boundary=false,sx=0,sy=0;
   function visit(i){
     if(seen[i])return;
     seen[i]=1;
     const a=i%width-r,b=Math.floor(i/width)-r;
     const p=origin.map((q,j)=>Math.floor(q+.5+pitch*(a*u[j]+b*v[j])/spacing[j]));
     if(p.some((n,j)=>n<0||n>=dims[j])){clip=boundary=true;return}
     if(data[p[0]+w*(p[1]+h*p[2])]===label)queue[count++]=i;
   }
   for(let k=0;k<count;k++){
     const i=queue[k],x=i%width,y=Math.floor(i/width);
     sx+=x-r;sy+=y-r;
     if(!x||!y||x===2*r||y===2*r){clip=frame=true;continue}
     visit(i-1);visit(i+1);visit(i-width);visit(i+width);
   }
   return {pitchMicrometres:pitch,clipped:clip,frame,boundary,areaSquareMicrometres:clip?null:count*pitch*pitch,
     centroidGrid:clip?null:origin.map((q,j)=>q+pitch*(sx*u[j]+sy*v[j])/(count*spacing[j]))};
 }
 const coarse=sample(1),fine=sample(3);
 return {normal,u,v,coarse,fine,areaChangePercent:coarse.clipped||fine.clipped?null:
   100*(fine.areaSquareMicrometres/coarse.areaSquareMicrometres-1)};
}
if(typeof module!=="undefined")module.exports.normalSection=normalSection;

// Split at every grid plane so even short excursions through another label break a link.
function insideLabel(data,dims,label,a,b){
 const cuts=[0,1];
 for(let j=0;j<3;j++){
   const low=Math.min(a[j],b[j]),high=Math.max(a[j],b[j]);
   for(let edge=Math.floor(low+.5)+.5;edge<high;edge++)
     cuts.push((edge-a[j])/(b[j]-a[j]));
 }
 cuts.sort((x,y)=>x-y);
 function valid(t){
   const p=a.map((v,j)=>Math.floor(.5+v+t*(b[j]-v)));
   return p.every((n,j)=>n>=0&&n<dims[j])&&data[p[0]+dims[0]*(p[1]+dims[1]*p[2])]===label;
 }
 return cuts.every((t,i)=>valid(t)&&(!i||valid((t+cuts[i-1])/2)));
}
// Diagnostic only. Search between rounded anchors, never substitute the walk for a centroid link.
// Count separate patches on a cube shell reachable from its centre through the label.
function shellPatches(data,dims,label,center,r){
 if(center.some((x,j)=>x-r<0||x+r>=dims[j]))return null;
 const n=2*r+1,plane=n*n,total=n*plane;
 const mask=new Uint8Array(total),queue=new Uint32Array(total);
 for(let i=0;i<total;i++){
   const x=i%n,y=Math.floor(i/n)%n,z=Math.floor(i/plane);
   const offset=center[0]+x-r+dims[0]*(center[1]+y-r+dims[1]*(center[2]+z-r));
   if(data[offset]===label)mask[i]=1;
 }
 function flood(seed,target){
   let end=1;
   queue[0]=seed;mask[seed]=0;
   function add(i){
     if(mask[i]===target){mask[i]=0;queue[end++]=i}
   }
   for(let k=0;k<end;k++){
     const i=queue[k],x=i%n,y=Math.floor(i/n)%n,z=Math.floor(i/plane);
     if(target===1&&(!x||!y||!z||x===n-1||y===n-1||z===n-1))mask[i]=2;
     if(x)add(i-1);
     if(x<n-1)add(i+1);
     if(y)add(i-n);
     if(y<n-1)add(i+n);
     if(z)add(i-plane);
     if(z<n-1)add(i+plane);
   }
 }
 const mid=(total-1)/2;
 if(!mask[mid])return null;
 flood(mid,1);
 let count=0;
 for(let i=0;i<total;i++)if(mask[i]===2){flood(i,2);count++}
 return count;
}
if(typeof module!=="undefined")module.exports.shellPatches=shellPatches;

function gapReview(data,dims,label,nodes){
 const spans=[],radii=[6,12,18];
 let last=null,unanchored=0;
 for(const node of nodes){
   if(!node.cell)continue;
   if(!last)unanchored=node.step-nodes[0].step;
   else if(!node.linked){
     const a=last.cell.map(Math.round),b=node.cell.map(Math.round);
     const checks=[0,2,6].map(pad=>{
       const low=a.map((x,j)=>Math.max(0,Math.min(x,b[j])-pad));
       const size=a.map((x,j)=>Math.min(dims[j]-1,Math.max(x,b[j])+pad)-low[j]+1);
       const volume=size[0]*size[1]*size[2];
       if(volume>250000)return "budget";
       const index=p=>p[0]-low[0]+size[0]*(p[1]-low[1]+size[1]*(p[2]-low[2]));
       const goal=index(b),queue=[a],seen=new Uint8Array(volume);
       seen[index(a)]=1;
       for(let k=0;k<queue.length;k++){
         const p=queue[k];
         if(index(p)===goal)return "connected";
         for(let j=0;j<3;j++)for(const delta of [-1,1]){
           const q=p.slice();q[j]+=delta;
           if(q[j]<low[j]||q[j]>=low[j]+size[j])continue;
           const i=index(q);
           if(seen[i])continue;
           seen[i]=1;
           if(data[q[0]+dims[0]*(q[1]+dims[1]*q[2])]===label)queue.push(q);
         }
       }
       return "absent in box";
     });
     const patches=[a,b].map(c=>radii.map(r=>shellPatches(data,dims,label,c,r)));
     spans.push({from:last.step,to:node.step,checks,patches});
   }
   last=node;
 }
 unanchored+=nodes.at(-1).step-(last||nodes[0]).step;
 const excluded=new Set(spans.flatMap(s=>[s.from,s.to])),controls=[];
 for(const span of spans){
   let best=null,distance=Infinity;
   for(let i=1;i<nodes.length;i++){
     const a=nodes[i-1],b=nodes[i];
     if(!b.linked||excluded.has(a.step)||excluded.has(b.step))continue;
     const d=Math.abs(a.step+b.step-span.from-span.to);
     if(d<distance){best=[a,b];distance=d}
   }
   if(!best)break;
   for(const n of best)excluded.add(n.step);
   const patches=best.map(n=>radii.map(r=>shellPatches(data,dims,label,n.cell.map(Math.round),r)));
   controls.push({from:best[0].step,to:best[1].step,patches});
 }
 return {radii,paddingCells:[0,2,6],spans,controls,unanchored};
}
if(typeof module!=="undefined")module.exports.gapReview=gapReview;
// Separate hypothesis seeded by the original grid walk, with fixed endpoints.
function clearanceRoute(data,dims,label,seed,spacing,weight=1){
 const cells=seed.slice(),unit=Math.min(...spacing),cache=new Map();
 const index=([x,y,z])=>x+dims[0]*(y+dims[1]*z);
 const valid=p=>p.every((v,j)=>v>=0&&v<dims[j])&&data[index(p)]===label;
 const used=new Set(seed.map(index));
 if(used.size!==seed.length||!seed.every(valid))return null;
 const delta=(a,b)=>a.map((x,j)=>(x-b[j])*spacing[j]/unit);
 const norm=v=>Math.hypot(...v);
 function clearance(p){
   const key=index(p);
   if(cache.has(key))return cache.get(key);
   let best=3;
   for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)for(let z=-2;z<=2;z++){
     const q=[p[0]+x,p[1]+y,p[2]+z];
     if(!valid(q))best=Math.min(best,norm(delta(p,q)));
   }
   cache.set(key,best);
   return best;
 }
 function turn(i){
   if(i<1||i>=cells.length-1)return 0;
   const a=delta(cells[i],cells[i-1]),b=delta(cells[i+1],cells[i]);
   return 1-a.reduce((s,v,j)=>s+v*b[j],0)/(norm(a)*norm(b));
 }
 function score(i){
   const p=cells[i];
   return norm(delta(p,cells[i-1]))+norm(delta(p,cells[i+1]))+
     weight*(turn(i-1)+turn(i)+turn(i+1))+0.25*norm(delta(p,seed[i]))-2*clearance(p);
 }
 function metrics(){
   let length=0,bend=0,sum=0,offset=0;
   cells.forEach((p,i)=>{
     if(i)length+=norm(delta(p,cells[i-1]));
     bend+=turn(i);sum+=clearance(p);offset+=norm(delta(p,seed[i]));
   });
   return {lengthMicrometres:length*unit,turnPenalty:bend,meanClearanceMicrometres:sum*unit/cells.length,
     peakTurn:Math.max(...cells.map((_,i)=>turn(i))),objective:length+weight*bend+0.25*offset-2*sum};
 }
 const before=metrics();
 for(let pass=0;pass<6;pass++){
   let changed=false;
   for(let k=1;k<cells.length-1;k++){
     const i=pass%2?cells.length-1-k:k,p=cells[i];
     let best=p,cost=score(i);
     for(let j=0;j<3;j++)for(const sign of [-1,1]){
       const q=p.slice();q[j]+=sign;
       if(!valid(q)||used.has(index(q))||norm(delta(q,seed[i]))>3)continue;
       if(!insideLabel(data,dims,label,cells[i-1],q)||!insideLabel(data,dims,label,q,cells[i+1]))continue;
       cells[i]=q;
       const trial=score(i);
       if(trial<cost-1e-9&&(weight===1||Math.max(turn(i-1),turn(i),turn(i+1))<=before.peakTurn+1e-9)){cost=trial;best=q}
     }
     cells[i]=best;
     if(best!==p){changed=true;used.delete(index(p));used.add(index(best))}
   }
   if(weight>1){
     // Translating a block preserves internal segments only geometrically. Recheck membership.
     for(const width of [2,4,6])for(let lo=1;lo+width<cells.length;lo++){
       const hi=lo+width,original=cells.slice(lo,hi);
       const occupied=new Set(original.map(index));
       function local(){
         let cost=0,peak=0;
         for(let i=lo-1;i<=hi;i++){
           const t=turn(i);
           peak=Math.max(peak,t);cost+=weight*t;
           if(i>=lo)cost+=norm(delta(cells[i],cells[i-1]));
           if(i>=lo&&i<hi)cost+=0.25*norm(delta(cells[i],seed[i]))-2*clearance(cells[i]);
         }
         return {cost,peak};
       }
       let best=original,cost=local().cost;
       for(let j=0;j<3;j++)for(const sign of [-1,1]){
         const shifted=original.map(p=>{const q=p.slice();q[j]+=sign;return q});
         if(shifted.some((q,k)=>!valid(q)||(used.has(index(q))&&!occupied.has(index(q)))||norm(delta(q,seed[lo+k]))>3))continue;
         cells.splice(lo,width,...shifted);
         const trial=local();
         if(trial.cost>=cost-1e-9||trial.peak>before.peakTurn+1e-9)continue;
         let validLinks=true;
         for(let i=lo;i<=hi;i++)if(!insideLabel(data,dims,label,cells[i-1],cells[i])){validLinks=false;break}
         if(validLinks){cost=trial.cost;best=shifted}
       }
       cells.splice(lo,width,...best);
       if(best!==original){
         original.forEach(p=>used.delete(index(p)));
         best.forEach(p=>used.add(index(p)));changed=true;
       }
     }
   }
   if(!changed)break;
 }
 return {cells,weight,before,after:metrics(),anatomicalCenterline:"UNKNOWN"};
}
if(typeof module!=="undefined")module.exports.clearanceRoute=clearanceRoute;
function compareRoutes(data,dims,label,seed,spacing){
 const trials=[1,2,4,8].map(w=>clearanceRoute(data,dims,label,seed,spacing,w));
 if(trials.some(t=>!t))return null;
 let selected=null;
 for(const trial of trials){
   const {before,after}=trial;
   trial.rejections=[];
   for(const key of ["turnPenalty","peakTurn"])
     if(after[key]>before[key]+1e-9)trial.rejections.push(key);
   if(after.meanClearanceMicrometres<=before.meanClearanceMicrometres+1e-9)
     trial.rejections.push("no clearance gain");
   if(!trial.rejections.length&&(!selected||after.meanClearanceMicrometres>selected.after.meanClearanceMicrometres))
     selected=trial;
 }
 return {trials,selectedWeight:selected?.weight??null};
}
if(typeof module!=="undefined")module.exports.compareRoutes=compareRoutes;
function centroidTrace(data,dims,spacing,path,start,end,point){
 if(end-start<5||end-start>512)return null;
 const label=data[path[start]],nodes=[];
 const rejected={degenerate:0,frame:0,boundary:0,both:0,outside:0};
 let gaps=0,length=0,previous=null,crossings=0,retried=0,recovered=0;
 for(let i=start;i<end;i++){
   const lo=Math.max(start,i-4),hi=Math.min(end-1,i+4);
   const sample=expanded=>normalSection(data,dims,spacing,point(path[i]),point(path[lo]),point(path[hi]),expanded);
   let plane=sample(false);
   const expanded=!!plane?.fine.frame&&!plane.fine.boundary;
   if(expanded){retried++;plane=sample(true)}
   const center=plane?.fine.centroidGrid;
   const cell=center&&insideLabel(data,dims,label,center,center)?center:null;
   const linked=!!(cell&&previous&&insideLabel(data,dims,label,previous,cell));
   if(linked)length+=Math.hypot(...cell.map((n,j)=>(n-previous[j])*spacing[j]));
   else if(i>start)gaps++;
   const reason=cell?null:!plane?"degenerate":plane.fine.frame?(plane.fine.boundary?"both":"frame"):plane.fine.boundary?"boundary":"outside";
   if(reason)rejected[reason]++;
   else if(expanded)recovered++;
   const crossing=!!(previous&&cell&&!linked);
   if(crossing)crossings++;
   nodes.push({step:i,cell,linked,reason,crossing,expanded});
   previous=cell;
 }
 const comparison=compareRoutes(data,dims,label,Array.from(path.slice(start,end),point),spacing);
 const candidate=comparison?.trials[0]??null;
 return {candidate,comparison,review:gapReview(data,dims,label,nodes),nodes,gaps,rejected,crossings,retried,recovered,lengthMicrometres:gaps?null:length,anatomicalCenterline:"UNKNOWN"};
}
if(typeof module!=="undefined")module.exports.insideLabel=insideLabel;
