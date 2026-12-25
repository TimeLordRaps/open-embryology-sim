"use strict";
// Carnegie Collection section counts from Table S1 of the de Bakker thesis chapter 2.2, checked by
// sequence_scale_test.py. Not redistributed (licence not cleared): data/derived/table_s1.js.
function sequenceSectionNote(grid){
 const table=typeof module!=="undefined"&&typeof require==="function"?require("./derived").derived("table_s1.js"):
   derived("table_s1.js",typeof tableS1==="undefined"?undefined:tableS1);
 if(!table)return "Section comparison unavailable: the published section counts (de Bakker thesis, Table S1) are not included. Build them with: python -B build_local_data.py";
 const sections=table[grid.case]?.sections;
 const planes=grid.dims[2];
 if(!Number.isInteger(sections)||!Number.isInteger(planes)||planes<1)return "Section comparison unavailable.";
 return planes+" reconstructed planes and "+sections+" published sections. "+
   (planes===sections?"Counts match.":"Counts differ by "+Math.abs(planes-sections)+".");
}

function extentReason(grids,models,id,code,name,aligned,failure){
 if(!code)return "Select a named tissue to compare its extent.";
 if(!name)return "This code has no assigned tissue name. Select a named tissue.";
 const index=grids.findIndex(g=>g.case===id);
 if(index<0)return "Unknown atlas specimen.";
 if(index===0||index===grids.length-1)return "Stage "+Number(id.slice(2,4))+" is an atlas endpoint. Choose stage 15, 16, 17 or 18 for interpolation.";
 const absent=grids.slice(index-1,index+2).map(g=>g.case).filter(k=>models.has(k)&&!Object.hasOwn(models.get(k).labels,name));
 if(absent.length)return "No shared label for "+name.replaceAll("_"," ")+" in "+absent.join(", ")+". Choose a tissue labelled in all three adjacent specimens.";
 const required=new Set([grids[index-1].case,grids[index+1].case,"CS16-6517"]);
 const missing=[...required].filter(k=>!models.has(k));
 if(missing.length)return "Load "+missing.join(", ")+" for adjacent stages and the stage 16 alignment reference.";
 if(!aligned)return "Enable alignment to stage 16 to compare tissue extent.";
 if(failure)return "Alignment unavailable. "+failure;
 return "A valid tissue spread could not be calculated for all three stages.";
}

function drawExtentChart(panel,models,id,name,raw,relative){
 panel.replaceChildren();
 panel.hidden=true;
 if(!raw?.spreads)return;
 const source=s=>[...models.keys()].find(k=>Number(k.slice(2,4))===s);
 const add=(parent,tag,text)=>{
   const node=document.createElement(tag);
   node.textContent=text;
   parent.append(node);
   return node;
 };
 add(panel,"strong",name.replaceAll("_"," ")+" | Principal spreads");
 add(panel,"p","Reconstructed from "+id+" and compared with linear interpolation by stage between "+
   source(raw.previousStage)+" and "+source(raw.nextStage)+". Separate specimens. Physical scale unknown.");
 const grid=add(panel,"div","");
 grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:1.2em";
 for(const [title,check] of [["Header units",raw],["Relative to landmarks (dimensionless)",relative]]){
   const card=add(grid,"div","");
   add(card,"strong",title);
   if(!check?.spreads){add(card,"p","Unknown");continue}
   const {actual,prediction}=check.spreads;
   const max=Math.max(...actual,...prediction);
   for(const [i,label] of ["Largest","Middle","Smallest"].entries()){
     add(card,"div",label).style.cssText="margin-top:.9em;color:#b1cbd8;font-size:.85em";
     for(const [caption,value,color] of [["Reconstructed",actual[i],"#71e2d4"],["Interpolated",prediction[i],"#ffc47a"]]){
       const row=add(card,"div","");
       row.style.cssText="display:grid;grid-template-columns:8em 1fr 6em;align-items:center;gap:.4em;font-size:.85em;margin:.35em 0";
       add(row,"span",caption);
       const track=add(row,"div","");
       track.style.background="#254556";
       add(track,"div","").style.cssText="background:"+color+";height:9px;width:"+100*value/max+"%";
       add(row,"span",value.toPrecision(5)).style.cssText="text-align:right;font-variant-numeric:tabular-nums";
     }
   }
 }
 add(panel,"p","Each column starts at zero and uses its own maximum. Ranked spreads describe the full tissue even when the view is cut. Relative values use the other shared centres in each specimen.");
 panel.hidden=false;
}

function tissueProfile(grid,surface,id,step){
 const area=axes=>axes.reduce((v,n,i)=>v+n*step[(i+1)%3]*step[(i+2)%3],0);
 const total=area(surface.axes),volume=step.reduce((v,x)=>v*x,grid.counts[id]);
 if(!(total>0&&volume>0&&Number.isFinite(total+volume)))return null;
 const contacts=Object.create(null);
 for(const [other,axes] of Object.entries(surface.contacts)){
   const fraction=area(axes)/total;
   if(!(fraction>=0&&fraction<=1))return null;
   if(grid.names[other])contacts[grid.names[other]]=fraction;
 }
 return {shape:Math.log(total)-2*Math.log(volume)/3,contacts};
}
// Principal spreads of the occupied cuboids, normalized by total variance.
function tissueAxes(m,n,step,normalize=true){
 if(!m||m.length!==6||!Number.isSafeInteger(n)||n<=0||step.length!==3||
    !step.every(x=>Number.isFinite(x)&&x>0)||!m.every(Number.isFinite))return null;
 const a=[[0,3,4],[3,1,5],[4,5,2]].map((row,i)=>row.map((k,j)=>
   (m[k]/n+(i===j?1/12:0))*step[i]*step[j]));
 const trace=a[0][0]+a[1][1]+a[2][2];
 if(!(trace>0&&Number.isFinite(trace)))return null;
 for(let iter=0;iter<32;iter++){
   let p=0,q=1;
   for(const [i,j] of [[0,2],[1,2]])if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j}
   if(Math.abs(a[p][q])<1e-14*trace){
     const v=a.map((r,i)=>r[i]/(normalize?trace:1)).sort((x,y)=>y-x);
     return v.every(x=>x>0&&Number.isFinite(x))?v.map(Math.sqrt):null;
   }
   const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(angle),s=Math.sin(angle);
   const u=a[p][p],v=a[q][q],w=a[p][q],k=3-p-q;
   a[p][p]=c*c*u+s*s*v-2*s*c*w;a[q][q]=s*s*u+c*c*v+2*s*c*w;
   a[p][q]=a[q][p]=0;
   const x=a[k][p],y=a[k][q];
   a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;
 }
 return null;
}
function intermediateModel(grid,sample){
 const step=grid.dims.map((n,k)=>(grid.box[2*k+1]-grid.box[2*k])/(n-1));
 const labels={};
 for(const [id,name] of Object.entries(grid.names)){
   labels[name]={extent:tissueAxes(sample.moments?.[id],grid.counts[id],step,false),axes:tissueAxes(sample.moments?.[id],grid.counts[id],step),profile:sample.surfaces?tissueProfile(grid,sample.surfaces[id],id,step):null,centre:sample.sums[id].map((v,k)=>v/grid.counts[id]*step[k])};
 }
 return {...grid,...sample,labels,step};
}
function intermediateFit(data,ref,target){
 const keys=Object.keys(ref.labels).filter(n=>data.labels[n]&&n!==target);
 const fit=typeof module!=="undefined"?require("./stage_geometry").stageFit:stageFit;
 return {keys,transform:data===ref?null:fit(data.labels,ref.labels,keys,"rotation")};
}
function tissueSeries(grids,name){
 return grids.map(g=>{
   const ids=Object.keys(g.names).filter(k=>g.names[k]===name&&+k>0&&g.counts[k]>0);
   const entry={specimen:g.case,id:null,reason:ids.length?"Ambiguous":"No match"};
   if(ids.length!==1)return entry;
   const id=Number(ids[0]),count=g.counts[id],total=g.counts.slice(1).reduce((s,x)=>s+x,0);
   if(!g.counts.every(x=>Number.isSafeInteger(x)&&x>=0)||!Number.isSafeInteger(total)||
      g.dims.length!==3||g.box.length!==6||!g.dims.every(n=>Number.isSafeInteger(n)&&n>1)||
      total+g.counts[0]!==g.dims.reduce((a,b)=>a*b,1))throw Error("Invalid atlas counts");
   const spacing=g.dims.map((n,k)=>(g.box[2*k+1]-g.box[2*k])/(n-1));
   const volume=spacing.reduce((v,s)=>v*s,count);
   if(!spacing.every(x=>x>0&&Number.isFinite(x))||!Number.isFinite(volume))throw Error("Invalid atlas scale");
   return {specimen:g.case,id,count,total,volume,share:count/total};
 });
}
function stageShareProfile(rows){
 const points=rows.map(r=>({stage:Number(r.specimen.slice(2,4)),share:r.id===null?null:r.share,specimen:r.specimen}));
 if(points.length<2||points.some((p,i)=>!Number.isInteger(p.stage)||(i&&p.stage<=points[i-1].stage)||
   p.share!==null&&(!Number.isFinite(p.share)||p.share<0||p.share>1)))throw Error("Invalid stage profile");
 const line=(a,b,x)=>a.share===null||b.share===null?null:a.share+(b.share-a.share)*(x-a.stage)/(b.stage-a.stage);
 const checks=[];
 for(let i=1;i<points.length-1;i++){
   const {stage,share}=points[i],estimate=line(points[i-1],points[i+1],stage);
   if(share===null||estimate===null)continue;
   const left=points[i-1],right=points[i+1],difference=(stage-left.stage)-(right.stage-stage);
   const earlier=difference<=0?left:right,later=difference<0?left:right;
   checks.push({stage,share,estimate,error:Math.abs(share-estimate),
     earlierStage:earlier.stage,laterStage:later.stage,
     earlierError:Math.abs(share-earlier.share),laterError:Math.abs(share-later.share)});
 }
 function at(x){
   if(!Number.isFinite(x)||x<points[0].stage||x>points.at(-1).stage)return null;
   const i=points.findIndex(p=>p.stage>=x),b=points[i];
   if(b.stage===x)return b.share===null?null:{kind:"Reconstructed",share:b.share,source:b.specimen};
   const a=points[i-1],share=line(a,b,x);
   return share===null?null:{kind:"Interpolated",share,source:a.specimen+" to "+b.specimen};
 }
 return {points,checks,at};
}
function tissueCoordinates(labels,anchors){
   const mean=[0,1,2].map(j=>anchors.reduce((s,k)=>s+labels[k].centre[j],0)/anchors.length);
   const scale=Math.sqrt(anchors.reduce((s,k)=>s+mean.reduce((u,x,j)=>u+(labels[k].centre[j]-x)**2,0),0)/anchors.length);
   if(!Number.isFinite(scale)||scale<=0)throw Error("Invalid landmark spread");
   const point=p=>p.map((x,j)=>(x-mean[j])/scale);
   const normalized=Object.fromEntries(Object.entries(labels).map(([k,v])=>{
     if(v.centre.length!==3||!v.centre.every(Number.isFinite))throw Error("Invalid position");
     return [k,{centre:point(v.centre)}];
   }));
   return {normalized,point,mean,scale};
}
function tissueCorrespondence(src,dst,target){
 const {stageFit:fit,transformStage:move}=typeof module!=="undefined"?require("./stage_geometry"):{stageFit,transformStage};
 if(!Object.hasOwn(src,target)||!Object.hasOwn(dst,target))return {reason:"Missing candidate"};
 const keys=Object.keys(src).filter(k=>k!==target&&Object.hasOwn(dst,k)).sort();
 if(keys.length<5)return {reason:"Insufficient shared landmarks"};
 const profiles=[...Object.values(src),...Object.values(dst)].every(x=>x.profile&&Number.isFinite(x.profile.shape));
 function trial(anchors){
   const a=tissueCoordinates(src,anchors).normalized,b=tissueCoordinates(dst,anchors).normalized;
   const f=fit(a,b,anchors,"rotation");
   const distance=(x,y)=>Math.hypot(...move(f,a[x].centre).map((v,j)=>v-b[y].centre[j]));
   const gap=distance(target,target);
   const forward=Math.min(...Object.keys(b).filter(k=>k!==target).map(k=>distance(target,k)));
   const reverse=Math.min(...Object.keys(a).filter(k=>k!==target).map(k=>distance(k,target)));
   if(![gap,forward,reverse].every(Number.isFinite))throw Error("Invalid distance");
   const result={gap,mutual:gap+1e-10<Math.min(forward,reverse)};
   if(!profiles)return result;
   function scores(x,y,exclude=null){
     const u=src[x].profile,v=dst[y].profile;
     let squared=0;
     for(const k of anchors){
       if(k===exclude)continue;
       const delta=(u.contacts[k]??0)-(v.contacts[k]??0);
       squared+=delta*delta;
     }
     const d=distance(x,y),shape=u.shape-v.shape,contact=Math.sqrt(squared);
     const left=src[x].axes,right=dst[y].axes;
     const axes=left&&right?Math.hypot(...left.map((v,i)=>v-right[i])):NaN;
     return {axes:Math.hypot(d,axes),axesContact:Math.hypot(d,axes,contact),combined:Math.hypot(d,shape,contact),shape:Math.hypot(d,shape),contact:Math.hypot(d,contact)};
   }
   const baseline=scores(target,target);
   const margins={axes:Infinity,axesContact:Infinity,combined:Infinity,shape:Infinity,contact:Infinity,matched:Infinity};
   function compare(x,y,k){
     const competitor=scores(x,y);
     for(const method of ["combined","shape","contact","axes","axesContact"])
       margins[method]=Math.min(margins[method],competitor[method]-baseline[method]);
     // Keep the same fitted transform. Exclude the rival's contact coordinate
     // from BOTH distances in this particular comparison.
     const margin=anchors.includes(k)?scores(x,y,k).combined-scores(target,target,k).combined:
       competitor.combined-baseline.combined;
     margins.matched=Math.min(margins.matched,margin);
   }
   for(const k of Object.keys(b))if(k!==target)compare(target,k,k);
   for(const k of Object.keys(a))if(k!==target)compare(k,target,k);
   for(const [method,value] of Object.entries(margins))result[method]=Number.isFinite(value)?value>1e-10:null;
   return result;
 }
 try{
   const base=trial(keys);
   const omissions=keys.map(k=>trial(keys.filter(name=>name!==k)));
   const hits=omissions.filter(r=>r.mutual).length;
   const complete=profiles&&[base,...omissions].every(x=>typeof x.combined==="boolean");
   const supported=complete?omissions.filter(x=>x.combined).length:null;
   const combinedStatus=!complete?"Unknown":base.combined&&supported===keys.length?"Consistent":!base.combined&&!supported?"Not mutual":"Sensitive";
   const variants={};
   for(const method of ["shape","contact","matched","axes","axesContact"]){
     const outcomes=[base,...omissions].map(r=>r[method]);
     variants[method]=outcomes.some(x=>typeof x!=="boolean")?"Unknown":
       outcomes.every(Boolean)?"Consistent":outcomes.some(Boolean)?"Sensitive":"Not mutual";
   }
   return {...base,hits,supported,combinedStatus,variants,count:keys.length,status:base.mutual&&hits===keys.length?"Consistent":!base.mutual&&!hits?"Not mutual":"Sensitive"};
 }catch{return {reason:"Unresolved fit"}}
}
// A balanced spatial tree prunes only branches farther than the current best.
function pairedSurfaceDistances(a,b){
 for(const points of [a,b])if(!points.length||points.some(p=>p.length!==3||!p.every(Number.isFinite)))throw Error("Invalid surface points");
 function tree(ps,axis=0){
   if(!ps.length)return null;
   ps.sort((x,y)=>x[axis]-y[axis]);
   const mid=Math.floor(ps.length/2),next=(axis+1)%3;
   return {p:ps[mid],axis,left:tree(ps.slice(0,mid),next),right:tree(ps.slice(mid+1),next)};
 }
 function nearest(node,q,best){
   if(!node)return best;
   const {p,axis,left,right}=node,d=q[axis]-p[axis];
   best=Math.min(best,(q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2);
   best=nearest(d<0?left:right,q,best);
   return d*d<best?nearest(d<0?right:left,q,best):best;
 }
 function directed(src,dst){
   const root=tree(dst.slice());
   const values=src.map(p=>Math.sqrt(nearest(root,p,Infinity)));
   const sorted=values.slice().sort((x,y)=>x-y);
   const mean=values.reduce((s,x)=>s+x,0)/values.length;
   if(!Number.isFinite(mean))throw Error("Invalid distance");
   return {values,mean,p95:sorted[Math.ceil(.95*sorted.length)-1]};
 }
 const sides=[directed(a,b),directed(b,a)];
 return {sides,mean:(sides[0].mean+sides[1].mean)/2,limit:Math.max(...sides.map(s=>s.p95))};
}
function surfaceSamplingAudit(full,half,faces,steps){
 const result={equal:[0,0,0],area:[0,0,0]};
 for(let side=0;side<2;side++){
   const all=full.sides[side].values,thin=half.sides[side].values,step=steps[side];
   if(!all.length||all.length!==faces[side].length||thin.length!==Math.ceil(all.length/2)||
      step.length!==3||!step.every(x=>x>0&&Number.isFinite(x)))throw Error("Invalid surface sample");
   const sums=[0,0,0],areas=[0,0,0],counts=[0,0,0],weighted=[0,0,0];
   for(let i=0;i<all.length;i++){
     const face=faces[side][i],axis=Math.floor(face%6/2);
     if(!Number.isSafeInteger(face)||face<0)throw Error("Invalid face code");
     const area=step[(axis+1)%3]*step[(axis+2)%3];
     for(let j=0;j<(i%2?1:3);j++){
       const d=j===2?thin[i/2]:all[i];
       if(!(d>=0&&Number.isFinite(d))||d<all[i]-1e-12)throw Error("Inconsistent nested samples");
       counts[j]++;sums[j]+=d;areas[j]+=area;weighted[j]+=area*d;
     }
   }
   for(let j=0;j<3;j++){
     result.equal[j]+=.5*sums[j]/counts[j];
     result.area[j]+=.5*weighted[j]/areas[j];
     if(!Number.isFinite(result.area[j]+result.equal[j]))throw Error("Invalid surface mean");
   }
 }
 return result;
}
// Queries are in the target specimen's native header coordinates.
function gridFaceDistances({dims,step,runs,faces,count,queries,source},progress){
 const [w,h,d]=dims,input=runs||faces,n=input.length;
 if(!n||!count||!step.every(x=>x>0&&Number.isFinite(x)))throw Error("Missing geometry");
 const boxes=new Float64Array(6*n),order=new Uint32Array(n);
 let covered=0;
 for(let i=0;i<n;i++){
   const v=input[i],face=runs?Math.floor(v/4096):v,len=runs?v%4096+1:1;
   const p=Math.floor(face/6),axis=Math.floor(face%6/2);
   if(!Number.isSafeInteger(v)||v<0||p>=w*h*d||p%w+len>w||(!axis&&len!==1))throw Error("Invalid face");
   const xyz=[p%w,Math.floor(p/w)%h,Math.floor(p/(w*h))];
   for(let j=0;j<3;j++){
     const centre=xyz[j]+(axis===j?(face%2?.5:-.5):0);
     boxes[6*i+j]=(centre-(axis===j?0:.5))*step[j];
     boxes[6*i+j+3]=(centre+(axis===j?0:.5)+(j===0?len-1:0))*step[j];
   }
   covered+=len;order[i]=i;
 }
 if(covered!==count)throw Error("Incomplete boundary");
 function build(start,end,depth){
   const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
   for(let i=start;i<end;i++)for(let j=0;j<3;j++){
     const k=6*order[i]+j;
     bounds[j]=Math.min(bounds[j],boxes[k]);bounds[j+3]=Math.max(bounds[j+3],boxes[k+3]);
   }
   const node={bounds,start,end};
   if(end-start<=16||depth>=48)return node;
   let axis=0;
   for(let j=1;j<3;j++)if(bounds[j+3]-bounds[j]>bounds[axis+3]-bounds[axis])axis=j;
   const split=bounds[axis]+bounds[axis+3];
   let mid=start;
   for(let i=start;i<end;i++){
     const k=6*order[i]+axis;
     if(boxes[k]+boxes[k+3]<split){
       const t=order[mid];order[mid++]=order[i];order[i]=t;
     }
   }
   if(mid===start||mid===end)mid=Math.floor((start+end)/2);
   node.left=build(start,mid,depth+1);node.right=build(mid,end,depth+1);
   return node;
 }
 function squared(q,box,k){
   let sum=0;
   for(let j=0;j<3;j++){
     const delta=Math.max(0,box[k+j]-q[j],q[j]-box[k+j+3]);
     sum+=delta*delta;
   }
   return sum;
 }
 let nearest=0;
 function visit(node,q,best){
   if(!node.left){
     for(let i=node.start;i<node.end;i++){
       const k=6*order[i],d=squared(q,boxes,k);
       if(d<best){nearest=k;best=d}
     }
     return best;
   }
   const a=squared(q,node.left.bounds,0),b=squared(q,node.right.bounds,0);
   if(Math.min(a,b)<best)best=visit(a<b?node.left:node.right,q,best);
   if(Math.max(a,b)<best)best=visit(a<b?node.right:node.left,q,best);
   return best;
 }
 const root=build(0,n,0);
 const values=queries.map(q=>{
   if(q.length!==3||!q.every(Number.isFinite))throw Error("Invalid query");
   return Math.sqrt(visit(root,q,Infinity));
 });
 if(!source)return values;
 // Stream all source centres through the existing target tree. Keep only the display sample.
 const {dims:sd,step:ss,runs:sr,faces:sf,offset,columns}=source;
 const xyz=[0,0,0],q=[0,0,0];
 let total=0,sum=0,weighted=0,area=0;
 for(const code of sr||sf){
   const f=sr?Math.floor(code/4096):code,length=sr?code%4096+1:1;
   const p=Math.floor(f/6),axis=Math.floor(f%6/2);
   if(!Number.isSafeInteger(code)||code<0||p>=sd[0]*sd[1]*sd[2]||p%sd[0]+length>sd[0]||(!axis&&length!==1))throw Error("Invalid source face");
   const weight=ss[(axis+1)%3]*ss[(axis+2)%3];
   xyz[0]=p%sd[0];xyz[1]=Math.floor(p/sd[0])%sd[1];xyz[2]=Math.floor(p/(sd[0]*sd[1]));
   xyz[axis]+=f%2?.5:-.5;
   for(let t=0;t<length;t++,xyz[0]++){
     for(let j=0;j<3;j++)q[j]=offset[j]+xyz[0]*columns[0][j]+xyz[1]*columns[1][j]+xyz[2]*columns[2][j];
     const distance=Math.sqrt(visit(root,q,squared(q,boxes,nearest)));
     if(progress&&(total%100000===0))progress(total,source.count);
     sum+=distance;weighted+=distance*weight;area+=weight;total++;
   }
 }
 if(!total||total!==source.count||!ss.every(x=>Number.isFinite(x)&&x>0)||!Number.isFinite(sum+weighted+area)||!(area>0))throw Error("Invalid query boundary");
 return {values,total,equal:sum/total,area:weighted/area};
}
function fittedSurfaceMean(src,dst,keys,a,b){
 const geometry=typeof module!=="undefined"?require("./stage_geometry"):{stageFit,transformStage};
 const fit=geometry.stageFit(src,dst,keys,"rotation");
 return pairedSurfaceDistances(a.map(p=>geometry.transformStage(fit,p)),b).mean;
}
function stagePoolBalance(share,ratio,time,supply=0,reserve=null){
 if(reserve!==null&&(!Number.isFinite(reserve)||reserve<0||reserve>100))throw RangeError("Invalid reserve");
 if(![share,ratio,time,supply].every(Number.isFinite)||supply<0||supply>100||share<0||share>1||ratio<0||ratio>100||time<0||time>100)
   throw RangeError("Invalid pool parameters");
 const a=share*ratio,b=1-share,demand=a+b;
 // The external reservoir replaces a fraction of the deficit per unit time.
 const rate=demand+supply;
 function inflow(t){
   const x=rate*t;
   // Avoid cancellation in the time integral of a small deficit.
   const averageLoss=x<1e-3?x*(.5+x*(-1/6+x*(1/24-x/120))):1+Math.expm1(-x)/x;
   return rate?supply*t*(demand/rate)*averageLoss:0;
 }
 const unlimited=inflow(time);
 let exhausted=null;
 if(reserve===0)exhausted=0;
 else if(reserve!==null&&unlimited>=reserve){
   // Locate the first crossing of cumulative inflow, then close the pool.
   let lo=0,hi=time;
   for(let i=0;i<640;i++){
     const mid=lo+(hi-lo)/2;
     if(mid===lo||mid===hi)break;
     if(inflow(mid)<reserve)lo=mid;else hi=mid;
   }
   exhausted=hi;
 }
 const active=exhausted??time,x=rate*active;
 const supplied=exhausted===null?unlimited:reserve;
 const depleted=rate?demand/rate*(-Math.expm1(-x)):0;
 const atStop=rate?(supply+demand*Math.exp(-x))/rate:1;
 const tail=demand*(time-active);
 const remaining=atStop*Math.exp(-tail);
 const used=depleted+supplied+atStop*(-Math.expm1(-tail));
 const selected=demand?used*(a/demand):0,other=demand?used*(b/demand):0;
 if(Math.abs(selected+other+remaining-1-supplied)>1e-12*(1+supplied))throw Error("Resource balance failed");
 return {demand,selected,other,remaining,supplied,exhausted,unused:reserve===null?null:reserve-supplied,closed:Math.exp(-time*demand)};
}
if(typeof module!=="undefined")module.exports={stageShareProfile,sequenceSectionNote,stagePoolBalance,fittedSurfaceMean,gridFaceDistances,surfaceSamplingAudit,pairedSurfaceDistances,intermediateModel,intermediateFit,tissueSeries,tissueCorrespondence,tissueProfile,tissueAxes,tissueCoordinates};
else (()=>{
 const el=id=>document.getElementById("s15"+id),canvas=el("Canvas"),ctx=canvas.getContext("2d");
 // Grid metadata derived from the de Bakker atlas loads from data/derived/ (build_local_data.py).
 if(!derivedReady(el("SeriesPanel"),{"sequence_grids.js":typeof sequenceGrids==="undefined"?undefined:sequenceGrids,"intermediate_grids.js":typeof intermediateGrids==="undefined"?undefined:intermediateGrids},"Six-stage grid catalogue"))return;
 const grids=[...intermediateGrids,...sequenceGrids].sort((a,b)=>a.case.localeCompare(b.case));
 const models=new Map();
 let data,worker,revision=0,cache=null;
 const tissue=el("Tissue"),series=el("Series");
 const names=[...new Set(grids.flatMap(g=>Object.values(g.names)))].sort();
 for(const name of names)tissue.add(new Option(name.replaceAll("_"," "),name));
 tissue.value="Liver";
 let comparison=null,faceWorker=null;
 function resetFaceSearch(){
   faceWorker?.terminate();faceWorker=null;
   el("FaceMode").hidden=true;
   el("FaceSearch").disabled=true;el("FaceResult").textContent="";delete el("FaceResult").dataset.measures;
 }
 el("FaceSearch").onclick=()=>{
   if(!comparison||faceWorker)return;
   const current=comparison,out=el("FaceResult");
   function fail(){if(current!==comparison)return;resetFaceSearch();out.textContent="Full grid search unavailable."}
   try{
     const source=gridFaceDistances.toString()+"\nonmessage=e=>postMessage(e.data.map((x,i)=>gridFaceDistances(x,(done,count)=>postMessage({i,done,count}))))";
     const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
     try{faceWorker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     el("FaceSearch").disabled=true;out.textContent="Searching all retained boundary faces…";
     faceWorker.onerror=fail;
     faceWorker.onmessage=e=>{
       if(current!==comparison)return;
       if(!Array.isArray(e.data)){
         const {i,done,count}=e.data;
         out.textContent="Measuring direction "+(i+1)+" of 2 · "+done.toLocaleString()+" of "+count.toLocaleString()+" face centres. Select another pair to cancel.";
         return;
       }
       const means=e.data.map(({values},i)=>{
         const sampled=current.distances.sides[i].values;
         if(values.length!==sampled.length)return NaN;
         let sum=0;
         for(let j=0;j<values.length;j++){
           const v=values[j]/current.targets[i].scale;
           if(!Number.isFinite(v)||v<0||v>sampled[j]+1e-9)return NaN;
           values[j]=v;
           sum+=v;
         }
         return sum/values.length;
       });
       const mean=(means[0]+means[1])/2;
       if(!Number.isFinite(mean))return fail();
       resetFaceSearch();
       current.faceValues=e.data.map(x=>x.values);
       const average=key=>e.data.reduce((sum,x,i)=>sum+.5*x[key]/current.targets[i].scale,0);
       const equal=average("equal"),area=average("area");
       const sample={sides:current.faceValues.map(values=>({values}))};
       const thin={sides:current.faceValues.map(values=>({values:values.filter((_,j)=>j%2===0)}))};
       const sampleArea=surfaceSamplingAudit(sample,thin,current.faces,current.steps).area[0];
       const summary={equal,area,sampleArea,mean,counts:e.data.map(x=>x.total)};
       out.dataset.measures=JSON.stringify(summary);
       el("FaceMap").value="faces";
       el("FaceMode").hidden=false;
       el("SurfaceHeat").checked=true;
       drawComparison();
       out.textContent="Full grid face mean · "+mean.toPrecision(6)+" · directional means "+means.map(x=>x.toPrecision(6)).join(" / ")+
         " · reduction from sampled search "+(current.distances.mean-mean).toPrecision(5)+" in landmark-radius units. "+
         "All query centres ("+summary.counts.join(" / ")+") · equal faces "+equal.toPrecision(6)+" · area weighted "+area.toPrecision(6)+
         ". Sampled area-weighted mean "+sampleArea.toPrecision(6)+". The map displays sampled centres.";
     };
     faceWorker.postMessage(current.targets);
   }catch{fail()}
 };
 el("FaceMap").onchange=()=>{el("SurfaceHeat").checked=true;drawComparison()};
 const surfaceCanvas=el("PairCanvas"),surfaceCtx=surfaceCanvas.getContext("2d");
 function drawComparison(){
   if(!comparison)return;
   const {points,names,centres,radius,distances}=comparison;
   const heat=el("SurfaceHeat").checked;
   const faces=el("FaceMap").value==="faces"&&comparison.faceValues;
   el("HeatSource").textContent=faces?"Nearest point on all grid faces":"Nearest sampled centre";
   el("SurfaceLegend").hidden=!heat;
   const palette=["#4056ac","#3881d4","#28bdd6","#58e1ad","#e4df6e","#ffad4e","#ff6555","#fc4584"];
   const angle=+el("PairAngle").value*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
   const ctx=surfaceCtx,scale=135/radius;
   const project=([x,y,z])=>[160+scale*(c*x+s*z),168+scale*y,c*z-s*x];
   const colours=["#49e1cf","#ffac72"];
   ctx.clearRect(0,0,960,332);
   for(let i=0;i<3;i++){
     ctx.fillStyle="#061723";ctx.fillRect(320*i+2,0,316,332);
     ctx.font="600 16px system-ui";ctx.fillStyle=colours[i]||"#ecf8ff";
     ctx.fillText(names[i]||"Overlay",320*i+16,26);
     for(let j=0;j<2;j++){
       if(i!==2&&i!==j)continue;
       ctx.fillStyle=colours[j];
       let index=0;
       for(const p of points[j]){
         if(heat&&i!==2){
           const value=(faces?faces[j]:distances.sides[j].values)[index++];
           const ratio=distances.limit?value/distances.limit:value>0?1:0;
           ctx.fillStyle=palette[Math.min(7,Math.floor(ratio*7))];
         }
         const [x,y,z]=project(p);
         ctx.globalAlpha=heat&&i!==2?.85:(i===2?.18:.38)*(.72+.28*z/radius);
         ctx.fillRect(320*i+x-1,y-1,2,2);
       }
       ctx.globalAlpha=1;
     }
     for(let j=0;j<2;j++){
       if(i!==2&&i!==j)continue;
       const [x,y]=project(centres[j]);
       ctx.beginPath();ctx.arc(320*i+x,y,5,0,Math.PI*2);
       ctx.strokeStyle="#03131f";ctx.lineWidth=5;ctx.stroke();
       ctx.strokeStyle=colours[j];ctx.lineWidth=2;ctx.stroke();
     }
     ctx.fillStyle="#b6d0dc";ctx.font="13px system-ui";
     ctx.fillText(i===2?"Shared scale":points[i].length.toLocaleString("en-US")+" face samples",320*i+16,318);
   }
 }
 function surfaceGeometry(left,right,a,b,name){
   const keys=Object.keys(left.labels).filter(k=>k!==name&&Object.hasOwn(right.labels,k)).sort();
   const l=tissueCoordinates(left.labels,keys),r=tissueCoordinates(right.labels,keys);
   const fit=stageFit(l.normalized,r.normalized,keys,"rotation");
   const transform=[p=>transformStage(fit,l.point(p)),r.point];
   const centres=[left,right].map((m,i)=>transform[i](m.labels[name].centre));
   const origin=centres[0].map((v,k)=>(v+centres[1][k])/2);
   const relative=p=>p.map((v,k)=>v-origin[k]);
   const faces=[left,right].map((m,i)=>spreadFaces(m.surfaces[[a.id,b.id][i]].faces,12000));
   const points=[left,right].map((m,i)=>faces[i].map(v=>relative(transform[i](facePosition(v,m)))));
   const radius=points.flat().reduce((best,p)=>Math.max(best,Math.hypot(...p)),0);
   if(!points.every(ps=>ps.length)||!Number.isFinite(radius)||radius<=0)return;
   const distances=pairedSurfaceDistances(...points);
   return {keys,l,r,fit,centres,origin,relative,faces,points,radius,distances};
 }
 const allChecks=names.flatMap(name=>stageShareProfile(tissueSeries(grids,name)).checks.map(c=>({...c,name})));
 const byLabel=names.map(name=>allChecks.filter(c=>c.name===name)).filter(g=>g.length);
 const meanShare=g=>g.reduce((s,c)=>s+c.share,0)/g.length;
 byLabel.sort((a,b)=>meanShare(b)-meanShare(a));
 const omitted=byLabel.slice(0,5);
 function showBenchmark(profile){
   const body=el("BenchRows");
   body.replaceChildren();
   function add(label,checks){
     const tr=body.insertRow(),heading=document.createElement("th");
     heading.scope="row";heading.textContent=label;tr.append(heading);
     tr.insertCell().textContent=checks.length;
     for(const key of ["error","earlierError","laterError"]){
       const mean=checks.reduce((sum,c)=>sum+c[key],0)/checks.length;
       tr.insertCell().textContent=checks.length?(100*mean).toPrecision(5):"Unknown";
     }
   }
   add(tissue.value.replaceAll("_"," "),profile.checks);
   add("All eligible pairs",allChecks);
   for(const p of profile.points.slice(1,-1))add("Stage "+p.stage,allChecks.filter(c=>c.stage===p.stage));
   const remaining=byLabel.slice(5).flat();
   add("Without five largest labels",remaining);
   const gain=(rows,key)=>rows.reduce((sum,c)=>sum+c[key]-c.error,0);
   const reversal=["earlierError","laterError"].every(key=>gain(allChecks,key)>0&&gain(remaining,key)<0);
   const wins=["earlierError","laterError"].map(key=>byLabel.filter(g=>
     g.reduce((s,c)=>s+c[key]-c.error,0)>1e-14*g.length).length);
   el("Influence").textContent="Linear interpolation reduced mean absolute error for "+wins[0]+" of "+byLabel.length+
     " labels with earlier ties and "+wins[1]+" with later ties. Each label counts once. The last row excludes the five largest by mean observed share at eligible withheld stages: "+
     omitted.map(g=>g[0].name.replaceAll("_"," ")).join(", ")+". This is a descriptive sensitivity check."+
     (reversal?" The ranking reverses. Both nearest-stage methods have lower average error after exclusion.":"");
   const ties=allChecks.filter(c=>c.earlierStage!==c.laterStage).length;
   el("BenchNote").textContent=ties+" of "+allChecks.length+" checks have equally distant neighbours.";
 }
 const common=names.map(name=>({name,rows:tissueSeries(grids,name)})).filter(x=>x.rows.every(r=>r.id!==null));
 const stages=grids.map(g=>g.case.slice(2,4));
 for(let i=1;i<stages.length;i++){
   const th=document.createElement("th");
   th.textContent=stages[i-1]+" → "+stages[i];el("AcrossHead").append(th);
 }
 let generation=0;
 function updateMatrix(){
   const token=++generation,body=el("AcrossRows"),run=el("RunAcross"),status=el("AcrossStatus"),jobs=[];
   body.replaceChildren();
   for(const {name,rows} of common){
     const tr=body.insertRow(),label=name.replaceAll("_"," ");
     tr.insertCell().textContent=label;
     for(let i=1;i<rows.length;i++){
       const a=rows[i-1],b=rows[i],left=models.get(a.specimen),right=models.get(b.specimen),cell=tr.insertCell();
       cell.textContent="Unloaded";
       if(!left||!right)continue;
       cell.textContent="Ready";
       jobs.push(()=>{
         try{
           const {distances,centres}=surfaceGeometry(left,right,a,b,name);
           const gap=Math.hypot(...centres[0].map((x,j)=>x-centres[1][j]));
           const button=document.createElement("button");
           button.textContent=distances.mean.toPrecision(6);
           button.setAttribute("aria-label",label+" stages "+stages[i-1]+" to "+stages[i]+" gap "+button.textContent);
           button.onclick=()=>{
             tissue.value=name;showSeries();
             compareSurfaces(left,right,a,b,name,gap);
             el("SurfacePair").scrollIntoView({block:"center"});
           };
           cell.replaceChildren(button);
           return 1;
         }catch{cell.textContent="Unknown";return 0}
       });
     }
   }
   run.disabled=!jobs.length;
   status.textContent=common.length+" shared labels · "+jobs.length+" comparisons ready";
   run.onclick=async()=>{
     run.disabled=true;
     let measured=0;
     for(const [i,job] of jobs.entries()){
       await new Promise(resolve=>setTimeout(resolve,0));
       if(token!==generation)return;
       measured+=job();
       status.textContent=(i+1)+" of "+jobs.length+" checked · "+measured+" measured · "+(i+1-measured)+" unknown";
     }
   };
 }
 updateMatrix();
 function compareSurfaces(left,right,a,b,name,gap){
   resetFaceSearch();
   const {keys,l,r,fit,centres,origin,relative,faces,points,radius,distances}=surfaceGeometry(left,right,a,b,name);
   const half=pairedSurfaceDistances(...points.map(ps=>ps.filter((_,i)=>i%2===0)));
   const audit=surfaceSamplingAudit(distances,half,faces,[left.step,right.step]);
   const table=el("SamplingRows");
   table.replaceChildren();
   for(const [label,[full,queries,both]] of [["Equal faces",audit.equal],["Face area",audit.area]]){
     const tr=table.insertRow();
     tr.insertCell().textContent=label;
     for(const x of [full,queries,both,queries-full,both-queries])
       tr.insertCell().textContent=x.toPrecision(6);
   }
   const fmt=x=>x.toPrecision(4);
   el("SurfaceMetrics").textContent="Mean nearest-sample gap · "+fmt(distances.mean)+" with all displayed samples · "+fmt(half.mean)+" with every other sample. Directional 95th percentiles · "+
     distances.sides.map(x=>fmt(x.p95)).join(" / ")+" in landmark-radius units.";
   el("SurfaceLimit").textContent=distances.limit?fmt(distances.limit)+" or higher":"Any positive gap";
   comparison={points,faces,steps:[left.step,right.step],centres:centres.map(relative),radius,distances,names:[a,b].map(x=>"Stage "+x.specimen.slice(2,4)+" · "+x.specimen.split("-")[1])};
   el("FitCheck").disabled=false;
   el("FitReport").textContent="";
   el("FitDetails").hidden=true;
   el("FitDetails").open=false;
   el("FitRows").replaceChildren();
   el("FitCheck").onclick=async()=>{
     const current=comparison,report=el("FitReport"),rows=[];
     el("FitCheck").disabled=true;
     const samples=faces.map((fs,i)=>fs.map(f=>(i?r:l).point(facePosition(f,i?right:left))));
     const measure=anchors=>fittedSurfaceMean(l.normalized,r.normalized,anchors,...samples);
     try{
       if(Math.abs(measure(keys)-distances.mean)>1e-10)throw Error("Inconsistent baseline");
       for(const omitted of keys){
         report.textContent="Refitting alignment · "+rows.length+" of "+keys.length;
         await new Promise(resolve=>setTimeout(resolve,0));
         if(current!==comparison)return;
         const mean=measure(keys.filter(k=>k!==omitted));
         rows.push({omitted,mean,delta:mean-distances.mean});
       }
       rows.sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta));
       for(const item of rows){
         const tr=el("FitRows").insertRow();
         for(const v of [item.omitted.replaceAll("_"," "),item.mean.toPrecision(7),item.delta.toPrecision(7)])tr.insertCell().textContent=v;
       }
       const means=rows.map(x=>x.mean);
       report.textContent="Sampled gap across "+rows.length+" omissions · "+Math.min(...means).toPrecision(6)+" to "+Math.max(...means).toPrecision(6)+
         ". Largest absolute change when omitting "+rows[0].omitted.replaceAll("_"," ")+" · "+Math.abs(rows[0].delta).toPrecision(5)+" at fixed scale.";
       el("FitDetails").hidden=false;
     }catch{
       report.textContent="Alignment sensitivity unknown. At least one fit could not be verified.";
     }
   };
   comparison.targets=[right,left].map((m,i)=>{
     const surface=m.surfaces[i?a.id:b.id],frame=i?l:r;
     const queries=points[i].map(p=>{
       const q=p.map((x,k)=>x+origin[k]);
       const native=i?q.map((_,k)=>fit.matrix.reduce((v,row,j)=>v+row[k]*(q[j]-fit.shift[j]),0)):q;
       return native.map((x,k)=>x*frame.scale+frame.mean[k]);
     });
     const from=i?r:l,model=i?right:left,src=model.surfaces[i?b.id:a.id];
     const matrix=i?fit.matrix.map((_,k)=>fit.matrix.map(row=>row[k])):fit.matrix;
     const offset=matrix.map((row,j)=>frame.mean[j]+frame.scale*((i?0:fit.shift[j])-
       row.reduce((s,x,k)=>s+x*(from.mean[k]/from.scale+(i?fit.shift[k]:0)),0)));
     const columns=model.step.map((v,k)=>matrix.map(row=>row[k]*v*frame.scale/from.scale));
     const source={dims:model.dims,step:model.step,runs:src.runs,faces:src.faces,count:src.n,offset,columns};
     return {dims:m.dims,step:m.step,scale:frame.scale,runs:surface.runs,faces:surface.faces,count:surface.n,queries,source};
   });
   el("FaceSearch").disabled=!comparison.targets.every(t=>t.runs||t.faces.length===t.count);
   if(el("FaceSearch").disabled)el("FaceResult").textContent="Full boundary unavailable for this pair.";
   el("PairTitle").textContent=name.replaceAll("_"," ")+" · "+keys.length+" other landmarks · scaled centre gap "+gap.toPrecision(4);
   el("SurfacePair").hidden=false;
   drawComparison();
 }
 el("SurfaceHeat").onchange=el("PairAngle").oninput=drawComparison;
 let poolWorker=null;
 let timeWorker=null;
 let jointRun=null;
 function stopClock(){
   timeWorker?.terminate();timeWorker=null;
   el("JointClock").hidden=true;el("JointPosition").oninput=null;
   el("JointLabel").onchange=null;el("JointStage").onchange=null;
   el("JointSeries").onclick=null;el("JointSeriesTable").hidden=true;
 }
 function jointClock(run,stage,labelName){
   stopClock();
   jointRun=run;
   const slider=el("JointPosition"),reading=el("JointReading");
   const labelSelect=el("JointLabel"),stageSelect=el("JointStage");
   stageSelect.replaceChildren();
   for(const specimen of run.specimens){
     const option=document.createElement("option");
     option.value=specimen;option.textContent="Stage "+specimen.slice(2,4);
     stageSelect.append(option);
   }
   stageSelect.value=run.clicked.specimen;
   function fillLabels(){
     const specimen=stageSelect.value,entry=run.bySpecimen.get(specimen);
     labelSelect.replaceChildren();
     for(const {target} of entry.targets){
       const found=common.find(x=>x.rows.some(r=>r.specimen===specimen&&r.id===target));
       const option=document.createElement("option");
       option.value=target;option.textContent=found?found.name.replaceAll("_"," "):String(target);
       labelSelect.append(option);
     }
   }
   fillLabels();
   const clickedEntry=common.find(x=>x.name===labelName);
   const clickedRow=clickedEntry?clickedEntry.rows.find(r=>r.specimen===run.clicked.specimen):null;
   labelSelect.value=clickedRow?clickedRow.id:run.clicked.id;
   el("JointClock").hidden=false;slider.value=100;slider.disabled=run.time===0;
   function current(){
     const specimen=stageSelect.value,entry=run.bySpecimen.get(specimen);
     const id=+labelSelect.value,index=entry.byTarget.get(id);
     const found=common.find(x=>x.rows.some(r=>r.specimen===specimen&&r.id===id));
     const label=found?found.name.replaceAll("_"," "):String(id);
     const targetRow=found?found.rows.find(r=>r.specimen===specimen):run.clicked;
     return {entry,index,label,row:targetRow&&targetRow.id===id?targetRow:run.clicked};
   }
   let shownLabel=labelName.replaceAll("_"," ");
   function display(rows){
     const {entry,index,label,row:targetRow}=current();
     const result=rows?rows[index]:null;
     if(!result||!(result.change<=1e-6)){reading.textContent="Unresolved at this time.";return}
     shownLabel=label;
     openLocal(entry.model,targetRow,result,label);
     const pct=x=>(100*x).toPrecision(7)+"%";
     reading.textContent="Time "+(run.time*+slider.value/100).toPrecision(5)+" · "+label+
       " · concentration "+pct(result.concentration)+
       " · cumulative tissue use "+pct(result.selected)+" · whole pool remaining "+pct(result.remaining);
   }
   function load(){
     timeWorker?.terminate();timeWorker=null;
     const {entry}=current();
     const key=+slider.value,t=run.time*key/100;
     if(entry.cache.has(key))return display(entry.cache.get(key));
     el("LocalAngle").oninput=null;el("LocalCoverage").textContent="";
     const canvas=el("LocalCanvas");
     canvas.getContext("2d").clearRect(0,0,canvas.width,canvas.height);
     reading.textContent="Calculating time "+t.toPrecision(5);
     const source=sparsePiecePool.toString()+"\nonmessage=e=>{try{const {graph,t,speed,targets}=e.data;postMessage(sparsePiecePool(graph,t,speed,1,targets))}catch{postMessage(null)}}";
     const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
     try{
       const worker=timeWorker=new Worker(url);
       const finish=rows=>{
         if(worker!==timeWorker)return;
         worker.terminate();timeWorker=null;
         if(Array.isArray(rows))entry.cache.set(key,rows);
         display(rows);
       };
       worker.onmessage=e=>finish(e.data);worker.onerror=()=>finish(null);
       worker.postMessage({graph:pieceModelGraph(entry.model,entry.anchorId),t,speed:run.speed,targets:entry.targets});
     }catch{timeWorker?.terminate();timeWorker=null;display(null)}
     finally{URL.revokeObjectURL(url)}
   }
   const seriesButton=el("JointSeries"),seriesTable=el("JointSeriesTable"),seriesRows=el("JointSeriesRows");
   function renderSeries(){
     const {entry,index}=current();
     seriesRows.replaceChildren();
     for(const key of [0,25,50,75,100]){
       const rows=entry.cache.get(key),result=rows?rows[index]:null;
       const tr=seriesRows.insertRow();
       const pct=x=>(100*x).toPrecision(7)+"%";
       tr.insertCell().textContent=(run.time*key/100).toPrecision(5);
       if(result&&result.change<=1e-6){
         tr.insertCell().textContent=pct(result.concentration);
         tr.insertCell().textContent=pct(result.selected);
         tr.insertCell().textContent=pct(result.remaining);
       }else{
         tr.insertCell().textContent="Unknown";tr.insertCell().textContent="Unknown";tr.insertCell().textContent="Unknown";
       }
     }
     seriesTable.hidden=false;
   }
   function series(){
     const {entry}=current();
     const missing=[0,25,50,75,100].filter(k=>!entry.cache.has(k));
     if(!missing.length)return renderSeries();
     seriesButton.disabled=true;
     const step=()=>{
       const key=missing.shift();
       if(key===undefined){seriesButton.disabled=false;return renderSeries()}
       const t=run.time*key/100;
       const source=sparsePiecePool.toString()+"\nonmessage=e=>{try{const {graph,t,speed,targets}=e.data;postMessage(sparsePiecePool(graph,t,speed,1,targets))}catch{postMessage(null)}}";
       const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
       try{
         const worker=timeWorker=new Worker(url);
         const finish=rows=>{
           if(worker!==timeWorker){seriesButton.disabled=false;return}
           worker.terminate();timeWorker=null;
           if(Array.isArray(rows))entry.cache.set(key,rows);
           step();
         };
         worker.onmessage=e=>finish(e.data);worker.onerror=()=>finish(null);
         worker.postMessage({graph:pieceModelGraph(entry.model,entry.anchorId),t,speed:run.speed,targets:entry.targets});
       }catch{timeWorker?.terminate();timeWorker=null;step()}
       finally{URL.revokeObjectURL(url)}
     };
     step();
   }
   seriesButton.onclick=series;
   slider.oninput=load;
   labelSelect.onchange=()=>{
     display(current().entry.cache.get(+slider.value)||null);
     if(!seriesTable.hidden)renderSeries();
   };
   stageSelect.onchange=()=>{
     const keepLabel=shownLabel,keep=+labelSelect.value;
     fillLabels();
     const wanted=common.find(x=>x.name.replaceAll("_"," ")===keepLabel);
     const wantedRow=wanted?wanted.rows.find(r=>r.specimen===stageSelect.value):null;
     labelSelect.value=wantedRow?wantedRow.id:keep;
     const {entry}=current();
     if(entry.cache.has(+slider.value))display(entry.cache.get(+slider.value));
     else load();
     if(!seriesTable.hidden)series();
   };
   slider.oninput();
 }
 function openLocal(model,row,result,name=tissue.value){
   if(!result.joint)stopClock();
   const panel=el("LocalPanel"),angle=el("LocalAngle"),ctx=el("LocalCanvas").getContext("2d");
   panel.hidden=false;angle.oninput=null;ctx.clearRect(0,0,720,380);
   el("LocalTitle").textContent="Stage "+row.specimen.slice(2,4)+" · "+name.replaceAll("_"," ")+(result.joint?" · joint closed pool":" · closed pool");
   const note=el("LocalCoverage");
   try{
     const map=localPoolCloud(model,row.id,result);
     note.textContent=map.resolved+" of "+result.count+" pieces shown · "+(100*map.coverage).toFixed(5)+"% of selected volume · "+map.anchors+" added anchors. "+
       (result.sparse?"Simultaneous exchange · "+result.steps+" intervals. Maximum regional balance residual "+result.residual.toExponential(2)+".":
       "At the first stable aggregate ("+result.baseline.steps+" steps), "+result.baseline.eligible+" "+(result.baseline.eligible===1?"piece":"pieces")+" met the local threshold. "+
       "Final resolution · "+result.steps+" steps.");
     if(!map.resolved)return;
     angle.oninput=()=>projectFlow(ctx,map.cloud,result.local,null,false,+angle.value);
     angle.oninput();
   }catch{note.textContent="Unknown · cannot match samples to solved pieces."}
 }
 let matrixWorker=null;
 function invalidateJoint(){
   clearPoolMatrix();el("LocalPanel").hidden=true;el("LocalAngle").oninput=null;
   el("JointSettings").hidden=!el("JointPool").checked;
 }
 el("JointPool").onchange=invalidateJoint;
 const rateInputs=common.map(({name})=>{
   const label=document.createElement("label"),input=document.createElement("input");
   label.textContent=name.replaceAll("_"," ");
   Object.assign(input,{type:"number",min:"0",max:"100",step:"any",value:"1",oninput:invalidateJoint});
   label.append(input);el("JointRates").append(label);return input;
 });
 for(const stage of stages){
   const th=document.createElement("th");th.textContent=stage;el("PoolMatrixHead").append(th);
 }
 function clearPoolMatrix(){
   stopClock();jointRun=null;
   matrixWorker?.terminate();matrixWorker=null;
   el("PoolMatrixStatus").textContent="";
   el("PoolMatrixRows").replaceChildren();
   el("RunPoolMatrix").textContent="Run shared tissue comparisons";
 }
 el("RunPoolMatrix").onclick=()=>{
   const cancel=!!matrixWorker;
   clearPoolMatrix();
   el("LocalPanel").hidden=true;el("LocalAngle").oninput=null;
   if(cancel)return;
   const speed=el("PoolSpeed").valueAsNumber,ratio=el("Ratio").valueAsNumber,time=el("Duration").valueAsNumber;
   const status=el("PoolMatrixStatus"),joint=el("JointPool").checked;
   const rates=rateInputs.map(x=>x.valueAsNumber);
   if(![speed,time,...(joint?rates:[ratio])].every(x=>Number.isFinite(x)&&x>=0&&x<=100)){
     status.textContent="Enter uptake, time and exchange speed between 0 and 100.";return;
   }
   const groups=grids.map(()=>[]);
   for(const {name,rows} of common){
     const tr=el("PoolMatrixRows").insertRow();
     tr.insertCell().textContent=name.replaceAll("_"," ");
     rows.forEach((row,i)=>{
       const model=models.get(row.specimen),cell=tr.insertCell();
       cell.textContent=model?"Pending":"Load specimen";
       if(model)groups[i].push({model,row,name,cell});
     });
   }
   const totals=[];
   if(joint)for(const label of ["Other labels · use","Whole pool · remaining"]){
     const tr=el("PoolMatrixRows").insertRow();tr.insertCell().textContent=label;
     totals.push(groups.map(g=>{const td=tr.insertCell();td.textContent=g.length?"Unknown":"Load specimen";return td}));
   }
   const queue=groups.filter(group=>group.length);
   if(!queue.length){status.textContent="Load a specimen to run comparisons.";return}
   const source=sparsePiecePool.toString()+"\n"+String(function batch(e){
     const {graph,targets,time,speed,ratio,joint}=e.data;
     if(joint){
       try{postMessage(sparsePiecePool(graph,time,speed,1,targets))}
       catch{postMessage(null)}
       return;
     }
     for(const {target,initial} of targets){
       try{postMessage(sparsePiecePool({...graph,target,initial},time,speed,ratio))}
       catch{postMessage(null)}
     }
   })+"\nonmessage=batch";
   const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
   try{matrixWorker=new Worker(url)}catch{clearPoolMatrix();status.textContent="Worker unavailable.";return}
   finally{URL.revokeObjectURL(url)}
   const worker=matrixWorker,total=queue.length*common.length;
   const run=joint?{time,speed,clicked:null,specimens:[],bySpecimen:new Map()}:null;
   let done=0,valid=0;
   el("RunPoolMatrix").textContent="Cancel comparisons";
   function advance(){
     status.textContent=done+" of "+total+" checked · "+valid+" measured · "+(done-valid)+" unresolved";
     if(!queue.length){
       worker.terminate();matrixWorker=null;el("RunPoolMatrix").textContent="Run shared tissue comparisons";return;
     }
     const group=queue[0],{model,row}=group[0];
     try{
       const graph=pieceModelGraph(model,row.id);
       const targets=group.map(({row},i)=>({target:row.id,initial:model.counts[row.id],rate:rates[i]}));
       if(joint){
         for(const job of group)job.targets=targets;
         run.bySpecimen.set(row.specimen,{model,anchorId:row.id,targets,
           byTarget:new Map(targets.map((x,i)=>[x.target,i])),cache:new Map()});
         run.specimens.push(row.specimen);
       }
       worker.postMessage({graph,targets,time,speed,ratio,joint});
     }catch{
       for(const job of group)job.cell.textContent="Unknown";
       done+=group.length;queue.shift();advance();
     }
   }
   worker.onmessage=e=>{
     if(worker!==matrixWorker)return;
     if(joint){
       const rows=e.data,group=queue[0];
       if(Array.isArray(rows))run.bySpecimen.get(group[0].row.specimen).cache.set(100,rows);
       const rateLimited=rows&&rows.rateLimited;
       for(const [i,job] of group.entries()){
         const result=Array.isArray(rows)?rows[i]:null;
         done++;
         if(result&&result.change<=1e-6){
           valid++;
           const button=document.createElement("button");
           button.textContent=(100*result.concentration).toPrecision(7)+"%";
           button.setAttribute("aria-label",job.name.replaceAll("_"," ")+" stage "+job.row.specimen.slice(2,4)+" "+button.textContent);
           button.onclick=()=>{
             run.clicked=job.row;
             jointClock(run,job.row.specimen,job.name);
             el("LocalPanel").scrollIntoView({block:"center"});
           };
           job.cell.replaceChildren(button);
           const col=stages.indexOf(job.row.specimen.slice(2,4));
           const use=document.createElement("small");
           use.textContent="Use "+(100*result.selected).toPrecision(7)+"%";
           job.cell.append(document.createElement("br"),use);
           totals[0][col].textContent=(100*result.background).toPrecision(7)+"%";
           totals[1][col].textContent=(100*result.remaining).toPrecision(7)+"%";
         }else job.cell.textContent=rateLimited?"Rate limit":"Unknown";
       }
       queue.shift();advance();
       return;
     }
     const result=e.data,{model,row,name,cell}=queue[0].shift();
     done++;
     if(result&&result.change<=1e-6){
       valid++;
       const button=document.createElement("button");
       button.textContent=(100*result.concentration).toPrecision(7)+"%";
       button.setAttribute("aria-label",name.replaceAll("_"," ")+" stage "+row.specimen.slice(2,4)+" "+button.textContent);
       button.onclick=()=>{
         openLocal(model,row,result,name);
         el("LocalPanel").scrollIntoView({block:"center"});
       };
       cell.replaceChildren(button);
     }else cell.textContent=result?.rateLimited?"Rate limit":"Unknown";
     if(!queue[0].length){queue.shift();advance()}
     else status.textContent=done+" of "+total+" checked";
   };
   worker.onerror=()=>{if(worker===matrixWorker){clearPoolMatrix();status.textContent="Calculation interrupted."}};
   advance();
 };
 function resetTransport(){
   clearPoolMatrix();
   poolWorker?.terminate();poolWorker=null;
   el("RunPieces").disabled=true;el("RunPieces").onclick=null;
   el("LocalPanel").hidden=true;el("LocalAngle").oninput=null;
   el("PieceRows").replaceChildren();el("PieceStatus").textContent="";
   el("TransportRows").replaceChildren();
   el("TransportStatus").textContent="";
 }
 el("PieceSolver").onchange=()=>{
   stopClock();
   poolWorker?.terminate();poolWorker=null;
   el("LocalPanel").hidden=true;el("LocalAngle").oninput=null;
   el("PieceRows").replaceChildren();el("PieceStatus").textContent="";
   if(el("RunPieces").onclick)el("RunPieces").disabled=!el("TransportRows").querySelector("tr td:nth-child(3)");
 };
 el("PoolSpeed").oninput=resetTransport;
 el("RunTransport").onclick=()=>{
   resetTransport();
   const speed=el("PoolSpeed").valueAsNumber,ratio=el("Ratio").valueAsNumber,time=el("Duration").valueAsNumber;
   const status=el("TransportStatus");
   if(![speed,ratio,time].every(x=>Number.isFinite(x)&&x>=0&&x<=100)){
     status.textContent="Enter uptake, time and exchange speed between 0 and 100.";return;
   }
   let count=0;const jobs=[];
   for(const row of tissueSeries(grids,tissue.value)){
     const tr=el("TransportRows").insertRow(),model=models.get(row.specimen);
     tr.insertCell().textContent=row.specimen.slice(2,4);
     const missing=message=>{const td=tr.insertCell();td.colSpan=5;td.textContent=message};
     if(row.id===null){missing("Unknown · "+row.reason);continue}
     if(!model){missing("Load specimen");continue}
     try{
       const g=specimenGraph(model,row.id);
       const state=stageNetwork(g.volumes,g.edges,g.ids.map((_,i)=>i),time,speed,{index:g.source,ratio});
       const mixed=stagePoolBalance(row.share,ratio,time).closed;
       for(const value of [mixed,state.remaining,state.selected,state.other,state.concentration[g.source]])
         tr.insertCell().textContent=(100*value).toPrecision(7)+"%";
       jobs.push({model,row});count++;
     }catch{missing("Unknown · network calculation failed")}
   }
   el("RunPieces").disabled=!jobs.length;
   el("RunPieces").onclick=()=>{
     const out=el("PieceStatus"),body=el("PieceRows");
     el("RunPieces").disabled=true;
     let i=0;
     const solve=el("PieceSolver").value==="sparse"?sparsePiecePool:piecePool;
     const code=[pieceStep.toString(),solve.toString(),
       "onmessage=e=>{try{postMessage("+solve.name+"(...e.data))}catch{postMessage(null)}}"].join("\n");
     const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
     try{poolWorker=new Worker(url)}catch{out.textContent="Worker unavailable.";return}finally{URL.revokeObjectURL(url)}
     const worker=poolWorker;
     function next(){
       if(i===jobs.length){
         worker.terminate();poolWorker=null;out.textContent=i+" specimens checked.";return;
       }
       const {model,row}=jobs[i];
       out.textContent="Resolving stage "+row.specimen.slice(2,4)+" · "+(i+1)+" of "+jobs.length;
       try{worker.postMessage([pieceModelGraph(model,row.id),time,speed,ratio])}catch{record(null)}
     }
     function record(result){
       if(worker!==poolWorker)return;
       const tr=body.insertRow();
       const {model,row}=jobs[i++],stage=tr.insertCell();
       stage.textContent=row.specimen.slice(2,4);
       if(result?.rateLimited){
         const cell=tr.insertCell();cell.colSpan=6;cell.textContent="Unresolved · exchange too fast for step limit";
         next();return;
       }
       if(result&&result.change<=1e-6){
         const button=document.createElement("button");
         button.textContent=stage.textContent;
         button.setAttribute("aria-label","Map concentration for stage "+stage.textContent);
         button.onclick=()=>openLocal(model,row,result);
         stage.replaceChildren(button);
       }
       if(!result){
         const cell=tr.insertCell();cell.colSpan=6;cell.textContent="Unknown · calculation failed";
       }else{
         tr.insertCell().textContent=result.count;
         for(const v of [result.remaining,result.selected,result.concentration])
           tr.insertCell().textContent=result.change<=1e-6?(100*v).toPrecision(7)+"%":"Unresolved";
         tr.insertCell().textContent=result.steps;
         tr.insertCell().textContent=(100*result.change).toPrecision(4);
       }
       next();
     }
     worker.onmessage=e=>record(e.data);
     worker.onerror=()=>{if(worker===poolWorker){worker.terminate();poolWorker=null;out.textContent="Calculation interrupted."}};
     next();
   };
   status.textContent=count+" of "+grids.length+" specimens compared for "+tissue.value.replaceAll("_"," ")+".";
 };
 function showPool(){
   resetTransport();
   const rows=tissueSeries(grids,tissue.value),body=el("PoolRows"),status=el("PoolStatus");
   const ratio=el("Ratio").valueAsNumber,time=el("Duration").valueAsNumber,supply=el("SupplyRatio").valueAsNumber;
   const finite=el("Finite").checked;
   el("PoolReserve").disabled=!finite;
   const reserve=finite?el("PoolReserve").valueAsNumber:null;
   el("ReserveLeft").hidden=el("ReserveTime").hidden=!finite;
   el("PoolTitle").textContent=tissue.value.replaceAll("_"," ")+" · hypothetical resource use";
   body.replaceChildren();
   try{
     stagePoolBalance(0,ratio,time,supply,reserve);
     for(const row of rows){
       const tr=body.insertRow();
       tr.insertCell().textContent=row.specimen.slice(2,4);
       if(row.id===null){
         const cell=tr.insertCell();cell.colSpan=finite?8:6;cell.textContent="Unknown · "+row.reason;continue;
       }
       const result=stagePoolBalance(row.share,ratio,time,supply,reserve);
       tr.insertCell().textContent=result.demand.toPrecision(6);
       for(const value of [result.selected,result.other,result.supplied,result.closed,result.remaining])
         tr.insertCell().textContent=(100*value).toPrecision(6)+"%";
       if(finite){
         tr.insertCell().textContent=(100*result.unused).toPrecision(6)+"%";
         tr.insertCell().textContent=result.exhausted===null?"Not reached":result.exhausted.toPrecision(6);
       }
     }
     status.textContent="Each row starts with a fresh pool. Selected use + other use + remaining = 100% + supplied. Cumulative amounts can exceed 100%.";
   }catch(error){
     body.replaceChildren();
     status.textContent=error instanceof RangeError?"Enter a number from 0 to 100 for each active control.":"Resource balance unknown.";
   }
 }
 el("Ratio").oninput=el("Duration").oninput=el("SupplyRatio").oninput=el("PoolReserve").oninput=el("Finite").onchange=showPool;
 function showExtentSeries(rows,name){
   const body=el("ExtentRows");
   body.replaceChildren();
   let available=0;
   for(let i=1;i<rows.length-1;i++){
     const group=rows.slice(i-1,i+2),id=rows[i].specimen;
     const tr=body.insertRow(),label=document.createElement("th");
     label.scope="row";label.textContent=id;tr.append(label);
     const unavailable=message=>{
       const cell=tr.insertCell();
       cell.colSpan=5;cell.textContent=message;
     };
     const missing=group.filter(r=>r.id===null).map(r=>r.specimen);
     if(missing.length){unavailable("No unique label in "+missing.join(", "));continue}
     const needed=group.filter(r=>!models.has(r.specimen)).map(r=>r.specimen);
     if(needed.length){unavailable("Load "+needed.join(", "));continue}
     const frame=localExtentFrame(group.map(r=>models.get(r.specimen)),name);
     const check=sequenceCentreCheck(models,frame,id,name,"relative");
     if(!check){unavailable("Unknown spread or insufficient landmarks");continue}
     available++;
     for(const key of ["linear","left","right"])tr.insertCell().textContent=check[key].toPrecision(5);
     const detail=document.createElement("details"),summary=document.createElement("summary");
     summary.textContent=frame.keys.length+" landmarks";
     const sources=document.createElement("p");
     sources.style.cssText="white-space:normal;max-width:30em;text-align:left";
     sources.textContent=group.map(r=>r.specimen).join(" / ")+" · "+frame.keys.map(k=>k.replaceAll("_"," ")).join(", ");
     const trials=relativeOmissions(models,frame,id,name);
     const verdict=tr.insertCell();
     verdict.textContent="Unknown";
     const benchmark=document.createElement("div");
     benchmark.className="extentBenchmark";
     const tied=check.previousStage+check.nextStage===2*Number(id.slice(2,4));
     benchmark.textContent=(tied?"Equally near stages":"One nearest stage")+
       " · Expected nearest error "+check.nearestExpected.toPrecision(5)+
       " · Midpoint error "+check.midpoint.toPrecision(5);
     detail.append(summary,benchmark,sources);
     if(trials){
       const gains=[check.nearestEarly-check.linear,check.nearestLate-check.linear,
         ...trials.flatMap(t=>[t.early,t.late])];
       const low=Math.min(...gains),high=Math.max(...gains);
       verdict.textContent=low>1e-10?"Linear":high< -1e-10?"Nearest":"No consistent winner";
       const range=document.createElement("div");
       range.className="extentRange";
       range.textContent="Nearest minus linear error, "+low.toPrecision(5)+" to "+high.toPrecision(5);
       const rank=x=>Math.abs(x)<=1e-10?0:Math.sign(x);
       const early=rank(gains[0]),late=rank(gains[1]);
       const tieChoice=early!==late||trials.some(t=>rank(t.early)!==rank(t.late));
       const influential=trials.filter(t=>rank(t.early)!==early||rank(t.late)!==late);
       const reason=document.createElement("div");
       reason.className="extentSensitivity";
       reason.textContent=tieChoice?(influential.length?"Both factors":"Stage tie choice only"):
         (influential.length?"Landmark omission only":"Unchanged");
       const omitted=document.createElement("div");
       omitted.className="extentInfluence";
       omitted.style.cssText="white-space:normal;max-width:30em;text-align:left";
       omitted.textContent=influential.length?"Rank changes when omitting "+influential.map(t=>t.omitted.replaceAll("_"," ")).join(", "):
         "No single omission changes the ranking at a fixed tie choice.";
       detail.append(range,reason,omitted);
     }
     tr.insertCell().append(detail);
   }
   el("ExtentTitle").textContent=name.replaceAll("_"," ")+" · "+available+" of "+(rows.length-2)+" three-stage comparisons available";
 }
 function showSeries(){
   showPool();
   resetFaceSearch();
   el("SamplingRows").replaceChildren();
   el("FitCheck").onclick=null;
   comparison=null;el("SurfacePair").hidden=true;el("SurfaceMetrics").textContent="";el("SurfaceLimit").textContent="";
   surfaceCtx.clearRect(0,0,960,332);el("PairTitle").textContent="";
   series.replaceChildren();
   const rows=tissueSeries(grids,tissue.value);
   const peak=Math.max(...rows.map(r=>r.share||0));
   const profile=stageShareProfile(rows),slider=el("Position"),chart=el("Profile");
   const x=s=>70+(s-13)*44,y=v=>142-116*v/(peak||1);
   const percent=v=>(100*v).toPrecision(5)+"%";
   const named=tissue.value.replaceAll("_"," ");
   chart.setAttribute("aria-label",named+" share of nonzero volume by Carnegie stage");
   chart.innerHTML=[0,.5,1].map(f=>`<path d="M70 ${142-116*f}h440" stroke="#365365"/>
     <text x="64" y="${147-116*f}" fill="#b6cdd6" text-anchor="end" font-size="11">${peak?(100*peak*f).toPrecision(3)+"%":"—"}</text>`).join("")+
     profile.points.map((p,i)=>{
       const a=profile.points[i-1];
       return `<text x="${x(p.stage)}" y="167" text-anchor="middle" fill="#e0efef" font-size="14">${p.stage}</text>`+
         (p.share===null?"":(a&&a.share!==null?`<path d="M${x(a.stage)} ${y(a.share)}L${x(p.stage)} ${y(p.share)}" stroke="#72cfc9" stroke-dasharray="5 4" stroke-width="2"/>`:"")+
         `<circle cx="${x(p.stage)}" cy="${y(p.share)}" r="4" fill="#9fe6ef"><title>${p.specimen} · ${percent(p.share)}</title></circle>`);
     }).join("")+'<line y1="12" y2="148" stroke="#ffc275" stroke-width="2"/>';
   showBenchmark(profile);
   showExtentSeries(rows,tissue.value);
   renderSpreadForecast(el("ForecastRows"),rows,models,tissue.value);
   renderSpreadAudit(el("ForecastAudit"),grids,models,el("ForecastBands"),tissue.value,el("ForecastDiagnostics"));
   const worst=profile.checks.reduce((a,b)=>!a||b.error>a.error?b:a,null);
   el("Check").textContent=worst?"Withheld one specimen at a time · "+profile.checks.length+" checks. Largest absolute difference at stage "+worst.stage+" · "+(100*worst.error).toPrecision(4)+" percentage points.":"No interior specimen has two usable neighbours for a withheld check.";
   slider.oninput=()=>{
     const pos=slider.valueAsNumber,result=profile.at(pos);
     for(const key of ["x1","x2"])chart.lastElementChild.setAttribute(key,x(pos));
     const text=named+" · position "+pos.toFixed(1)+" · "+(result?result.kind+" · "+percent(result.share)+" · "+result.source:"Unknown · no unique match");
     el("Estimate").textContent=text;
     slider.setAttribute("aria-valuetext",text);
   };
   slider.oninput();
   const audit=el("MatchRows");
   audit.replaceChildren();
   el("VariantRows").replaceChildren();
   for(let i=1;i<rows.length;i++){
     const a=rows[i-1],b=rows[i],left=models.get(a.specimen),right=models.get(b.specimen);
     if(!left||!right)continue;
     const tr=audit.insertRow();
     tr.insertCell().textContent=a.specimen.slice(2,4)+" → "+b.specimen.slice(2,4);
     const check=a.id===null||b.id===null?{reason:"Missing or ambiguous"}:tissueCorrespondence(left.labels,right.labels,tissue.value);
     const detail=el("VariantRows").insertRow();
     detail.insertCell().textContent=tr.cells[0].textContent;
     if(check.reason){
       const missing=detail.insertCell();missing.colSpan=7;missing.textContent="Unknown · "+check.reason;
       const cell=tr.insertCell();cell.colSpan=7;cell.textContent="Unknown · "+check.reason;
     }else{
       const inspect=document.createElement("button");
       inspect.textContent=tr.cells[0].textContent;
       inspect.setAttribute("aria-label","Compare surfaces for stages "+inspect.textContent);
       inspect.onclick=()=>compareSurfaces(left,right,a,b,tissue.value,check.gap);
       tr.cells[0].replaceChildren(inspect);
       for(const v of [check.status,check.variants.shape,check.variants.contact,check.combinedStatus,check.variants.matched,check.variants.axes,check.variants.axesContact])
         detail.insertCell().textContent=v;
       for(const v of [check.gap.toPrecision(4),check.mutual?"Yes":"No",check.hits+" / "+check.count,check.status,
         check.supported===null?"—":check.combined?"Yes":"No",check.supported===null?"—":check.supported+" / "+check.count,check.combinedStatus])
         tr.insertCell().textContent=v;
     }
   }
   el("MatchPanel").hidden=!audit.rows.length;
   for(const r of rows){
     const tr=series.insertRow(),cell=tr.insertCell();
     const stage="Stage "+r.specimen.slice(2,4);
     if(models.has(r.specimen)&&r.id!==null){
       const button=document.createElement("button");
       button.textContent=stage;
       button.onclick=()=>{
         el("Stage").value=r.specimen;choose();
         el("Code").value=r.id;render();
         canvas.scrollIntoView({block:"center"});
       };
       cell.append(button);
     }else cell.textContent=stage;
     if(data?.case===r.specimen)tr.className="activeStage";
     tr.insertCell().textContent=r.specimen.split("-")[1];
     if(r.id===null){
       const missing=tr.insertCell();missing.colSpan=4;missing.textContent=r.reason+" · unknown";
       continue;
     }
     tr.insertCell().textContent=r.id;
     tr.insertCell().textContent=r.count.toLocaleString("en-US");
     tr.insertCell().textContent=r.volume.toPrecision(6);
     const value=tr.insertCell(),bar=document.createElement("meter");
     bar.max=peak;bar.value=r.share;bar.setAttribute("aria-hidden","true");
     value.append(bar," "+(100*r.share).toPrecision(5)+"%");
   }
   el("SeriesNote").textContent=rows.filter(r=>r.id!==null).length+" of "+grids.length+" specimens have a unique candidate name match. Bars scale to the largest displayed share.";
 }
 tissue.onchange=showSeries;
 showSeries();
 let pairSource=null,pairId=0;
 function showPair(target){
   if(pairSource===data&&pairId===target)return;
   pairSource=data;pairId=target;
   if(data.names[target])tissue.value=data.names[target];
   showSeries();
   const rates=el("RateFields");
   rates.replaceChildren();
   const choice=el("Independent");
   choice.replaceChildren(new Option("None · shared uptake factor",""),new Option("All labels · 32 samples","all"),new Option("All labels · adaptive","adaptive"),new Option("All labels · 32 samples with pair balancing","paired"));
   el("SeedField").hidden=true;
   el("RunScenarios").textContent="Compare nine scenarios";
   el("Rates").open=false;
   if(target)for(let code=1;code<data.counts.length;code++){
     if(!data.counts[code])continue;
     choice.add(new Option(code+" · "+(data.names[code]?.replaceAll("_"," ")||"Unassigned"),String(code)));
     if(code===target)continue;
     const label=document.createElement("label"),field=document.createElement("input");
     label.textContent=code+" · "+(data.names[code]?.replaceAll("_"," ")||"Unassigned");
     Object.assign(field,{type:"number",min:"0",max:"1",step:"0.01",placeholder:"Default"});
     field.dataset.code=code;
     label.append(field);rates.append(label);
   }
   const receiver=el("Receiver");
   receiver.replaceChildren(new Option("Choose a neighbour",""));
   el("Pair").hidden=!target;
   if(target){
     const ids=Object.keys(data.surfaces[target].contacts).map(Number);
     const pairs=ids.map(id=>({id,area:specimenPair(data,target,id).area}));
     for(const {id} of pairs.sort((a,b)=>b.area-a.area)){
       receiver.add(new Option(id+" · "+(data.names[id]?.replaceAll("_"," ")||"Unassigned"),id));
     }
   }
   updatePair();updateRegions();
 }
 let playback=null,scenarioWorker=null;
 function sensorRows(ensemble){
   const area=el("SensorArea").value;
   return labelReadings(ensemble.rows,playback.graph,area===""?null:Number(area));
 }
 el("SensorArea").onchange=()=>{
   el("Early").value=el("Later").value="";
   updateForecast();
 };
 function updatePlan(){
   const ensemble=playback?.ensemble;
   if(!ensemble)return;
   const fields=["PlanBudget","CostQ","AccessQ","CostH","AccessH"].map(el);
   const out=el("Plan");
   el("Control").textContent="";
   if(fields.some(x=>!x.validity.valid||!Number.isFinite(x.valueAsNumber))){
     out.textContent="Enter whole credits from 0 to 9999 and percentages from 0 to 100.";
     return;
   }
   const [budget,q,a,h,b]=fields.map(x=>x.valueAsNumber);
   const history=["Early","Later"].map(id=>el(id).value===""?null:Number(el(id).value));
   const local=sensorRows(ensemble);
   const evaluate=rows=>tracerPlan(rows,history,+el("Noise").value,[q,h],[a/100,b/100],budget);
   const {baseline,plans,best}=evaluate(local);
   const name=x=>x.slots.map(i=>i?"Half-time":"Quarter-time").join(" + ");
   const fmt=x=>x<=1e-15?"0":x.toPrecision(4);
   if(local!==ensemble.rows&&history.every(x=>x===null)&&best){
     const {rows,shares}=shareControl(ensemble.rows,local);
     const gain=input=>evaluate(input).plans[plans.indexOf(best)].reduction;
     const control=gain(rows),whole=gain(ensemble.rows),delta=best.reduction-control;
     const fractions=shares.map(s=>s===null?"unknown":(100*s).toPrecision(4)+"%").join(" / ");
     el("Control").textContent="Same schedule · "+name(best)+". Expected error reduction for whole specimen "+fmt(whole)+
       ", fixed share "+fmt(control)+", selected area "+fmt(best.reduction)+". Area minus fixed share "+
       (Math.abs(delta)<=1e-15?"0":delta.toPrecision(5))+". The control assigns every scenario the same fraction of its tracer at each time (quarter / half · "+fractions+").";
   }
   out.textContent=[!plans.length?"No future readings remain.":best?"Largest affordable reduction · "+name(best):"No affordable gain.",
     "Current expected error · "+fmt(baseline),
     ...plans.map(x=>name(x)+" · "+x.price+(x.price===1?" credit":" credits")+" · reduction "+fmt(x.reduction)+(x.price?" · "+fmt(x.reduction/x.price)+" per credit":" · free")+(x.affordable?"":" · over budget"))].join("\n");
 }
 for(const id of ["PlanBudget","CostQ","AccessQ","CostH","AccessH"])el(id).oninput=updatePlan;
 function updateForecast(){
   updatePlan();
   const ensemble=playback?.ensemble;
   if(!ensemble)return;
   const readings=["Early","Later"].map(id=>el(id).value===""?null:Number(el(id).value));
   const local=sensorRows(ensemble),result=tracerForecast(local,readings,+el("Noise").value);
   playback.posterior=readings.every(x=>x===null)?null:result.weights;
   const pct=x=>(100*x).toFixed(3)+"%";
   for(const [i,row] of Array.from(el("ScenarioRows").rows).entries())row.cells[2].textContent=(100*result.weights[i]).toPrecision(6)+"%";
   el("Forecast").textContent="Chance of a high final reading · "+pct(result.prior)+" before observations · "+pct(result.probability)+" after. Updated mean remaining tracer · "+pct(result.remaining)+" of the initial amount.";
   if(ensemble.sampling){
     playback.pools=poolMapModel(local,readings,+el("Noise").value);
     const gap=Math.abs(playback.pools[0].forecast.probability-playback.pools[1].forecast.probability);
     el("Forecast").textContent+=" Current forecast gap between pools · "+(100*gap).toFixed(3)+" percentage points. "+
       (gap>ensemble.sampling.threshold?"Above target. ":"")+"This measures disagreement, not an error bound.";
   }
   el("Decision").textContent=result.decision+" · high probability across both models "+pct(result.low)+" to "+pct(result.high)+" · updated probability of doubled noise "+pct(result.noisy)+".";
   const rate=xs=>xs.map(x=>x===null?"unavailable":pct(x)).join(" → ");
   el("Coverage").textContent="With zero, one and two readings under the selected sensor assumption · fraction classified "+rate(result.coverage)+" · expected error among classifications "+rate(result.mistakes)+".";
   const fmt=xs=>xs.map(x=>x.toFixed(5)).join(" → ");
   el("Score").textContent="Expected squared probability error with zero, one and two readings · "+fmt(result.matched)+" · doubled noise "+fmt(result.shifted)+". Mean absolute calibration gap · standard "+fmt(result.baseGaps)+" · doubled "+fmt(result.gaps)+".";
   drawFlow();
 }
 el("Noise").onchange=el("Early").onchange=el("Later").onchange=updateForecast;
 el("WorstGap").onclick=()=>{
   const w=playback?.ensemble?.sampling?.witness;
   if(!w)return;
   el("SensorArea").value="";
   el("Early").value=w.history[0]??"";
   el("Later").value=w.history[1]??"";
   el("Noise").value=w.prior;
   el("Moment").value=w.frame;
   el("Style").value="peak";
   el("Locate").checked=true;
   el("Field").value="pool";
   el("Slice").checked=false;
   updateForecast();
   el("Map").scrollIntoView({block:"center"});
 };
 function clearScenarios(){
   el("WorstGap").hidden=true;
   el("Locator").hidden=true;el("Locate").checked=false;el("Location").textContent="";
   el("Control").textContent=el("Plan").textContent="";el("Observations").hidden=true;el("Early").value=el("Later").value="";
   el("Noise").value="0";
   el("Decision").textContent=el("Coverage").textContent="";
   el("Forecast").textContent=el("Score").textContent="";
   scenarioWorker?.terminate();scenarioWorker=null;
   el("Scenarios").hidden=true;el("ScenarioDetails").hidden=true;
   el("ScenarioRows").replaceChildren();el("ScenarioStatus").textContent="";
   el("RunScenarios").disabled=false;
   for(const o of el("Field").options)if(["mean","spread","pool"].includes(o.value))o.disabled=true;
 }
 el("RunScenarios").onclick=()=>{
   if(!playback||scenarioWorker)return;
   const current=playback,status=el("ScenarioStatus");
   const fail=()=>{
     if(current!==playback)return;
     scenarioWorker?.terminate();scenarioWorker=null;
     status.textContent="Scenario comparison unavailable. Check geometry and inputs.";
     el("RunScenarios").disabled=false;
   };
   try{
     const chosen=el("Independent"),adaptive=chosen.value==="adaptive",sampled=adaptive||chosen.value==="all"||chosen.value==="paired";
     const independent=sampled?{mode:chosen.value,seed:+el("Seed").value}:chosen.value===""?null:+chosen.value;
     const count=adaptive?"64 to 128":sampled?32:independent===null?9:27;
     el("RunScenarios").disabled=true;status.textContent="Computing "+count+" scenarios…";
     const code=[pieceStep.toString(),pieceEnsemble.toString(),tracerForecast.toString(),posteriorFrame.toString(),samplePools.toString(),poolMapModel.toString(),spatialStop.toString(),adaptiveEnsemble.toString(),"onmessage=e=>postMessage(adaptiveEnsemble(...e.data))"].join("\n");
     const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
     try{scenarioWorker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     scenarioWorker.onerror=fail;
     scenarioWorker.onmessage=e=>{
       if(current!==playback)return;
       scenarioWorker.terminate();scenarioWorker=null;
       const ensemble=current.ensemble=e.data,b=ensemble.budget;
       const pct=x=>(100*x).toPrecision(6)+"%";
       const heading=el("IndependentHead");
       heading.hidden=independent===null;
       heading.textContent=sampled?"Uptake by label":heading.hidden?"":chosen.selectedOptions[0].textContent+" factor";
       for(const item of ensemble.rows){
         const row=el("ScenarioRows").insertRow();
         for(const value of [item.demand,item.availability,item.weight,item.supplied,item.remaining,item.removed])
           row.insertCell().textContent=value===null?"—":pct(value);
         if(sampled){
           const detail=document.createElement("details"),summary=document.createElement("summary");
           summary.textContent="Factors";
           detail.append(summary);
           for(const code of new Set(current.graph.codes)){
             const line=document.createElement("div");
             line.textContent=code+" · "+(data.names[code]||"Unassigned")+" · "+pct(item.factors[code]);
             detail.append(line);
           }
           row.insertCell().append(detail);
         }else if(independent!==null)row.insertCell().textContent=pct(item.labelFactor);
       }
       status.textContent="Weighted mean · original assumptions · "+pct(b.supplied)+" supplied · "+pct(b.remaining)+" remaining · "+pct(b.removed)+
         " consumed. Worst relative balance error "+ensemble.residual.toExponential(2)+
         ". Largest total change from 64 to 128 steps across scenarios "+(100*ensemble.refinement).toPrecision(4)+" percentage points.";
       if(sampled)status.textContent+=" Approximate · "+ensemble.rows.length+" balanced samples · seed "+independent.seed+".";
       if(ensemble.pairedLabels)status.textContent+=" Exact pair frequencies for reserve and labels "+ensemble.pairedLabels.join(", ")+". Higher-order combinations remain approximate.";
       if(adaptive){
         const check=ensemble.sampling;
         status.textContent+=" Maximum whole-specimen forecast gap between pools at 64"+(check.gaps.length===2?" and 128":"")+" samples · "+
           check.gaps.map(x=>(100*x).toFixed(3)).join(" → ")+" percentage points. "+
           "Largest local mean gaps · "+check.checks.map(x=>x.peak.toPrecision(4)).join(" → ")+
           " in relative concentration. "+(check.met?"Both targets met.":"Sample limit reached above target.");
         const w=check.witness;
         el("WorstGap").hidden=!w;
         if(w)status.textContent+=" Final check · "+w.code+" · "+(data.names[w.code]?.replaceAll("_"," ")||"Unassigned")+
           " · piece index "+w.piece+" · frame "+w.frame+" of 16 · readings "+
           w.history.map(v=>v===null?"missing":v?"high":"low").join(" / ")+" · doubled noise prior "+(100*w.prior)+"%.";
       }
       el("ScenarioDetails").hidden=false;
       for(const o of el("Field").options)o.disabled=o.value==="pool"&&!adaptive;
       const area=el("SensorArea");
       area.replaceChildren(new Option("Whole specimen",""));
       for(const code of new Set(current.graph.codes)){
         const name=data.names[code]?.replaceAll("_"," ")||"Unassigned";
         area.add(new Option(code+" · "+name,String(code)));
       }
       area.value="";
       el("Observations").hidden=false;el("Field").value="spread";updateForecast();
     };
     current.graph=pieceModelGraph(data,pairId);
     scenarioWorker.postMessage([current.graph,current.t,current.k,current.uptake,current.supply,128,independent]);
   }catch{fail()}
 };
 function updateSizeAudit(){
   const values=playback?.auditValues,table=el("SizeRows");
   table.replaceChildren();
   el("SizeAudit").hidden=!values;
   if(!values)return;
   const minimum=+el("SizeMinimum").value;
   const percent=x=>x===null?"—":x===0?"0%":(100*x).toPrecision(5)+"%";
   const number=x=>x===null?"—":x.toPrecision(5);
   const groups=fragmentAudit(playback.graph,values,minimum);
   for(const [i,g] of groups.entries()){
     const row=table.insertRow();
     const label=g.code===null?"—":g.code+" · "+(data.names[g.code]?.replaceAll("_"," ")||"Unassigned");
     for(const value of [(i?"≥ ":"< ")+minimum,g.pieces,percent(g.volumeShare),percent(g.gapShare),number(g.rms),number(g.peak),label])
       row.insertCell().textContent=value;
   }
 }
 el("SizeMinimum").onchange=updateSizeAudit;
 function drawFlow(){
   if(!playback)return;
   const {flow,t,cloud}=playback,j=+el("Moment").value;
   const field=el("Field").value,scenario=field==="mean"||field==="spread"||field==="pool";
   const pool=field==="pool"?poolMapFrame(playback.pools,playback.graph,j):null;
   playback.auditValues=pool?.values;
   updateSizeAudit();
   const updated=scenario&&playback.posterior;
   const fine=pool?pool.values:updated?posteriorFrame(playback.ensemble.rows,updated,j,field==="spread"):scenario?playback.ensemble[field][j]:flow.frames[j];
   const rough=pool||field==="spread"?new Float64Array(fine.length):flow.coarse[j];
   const difference=field==="difference"||field==="spread"||field==="pool";
   const view=el("Projection"),ctx=view.getContext("2d");
   const slice=el("Slice").checked?+el("Depth").value:null;
   el("Depth").disabled=slice===null;
   const stats={};
   const mode=el("Style").value,angle=+el("Turn").value;
   const w=playback.ensemble?.sampling?.witness;
   el("Locator").hidden=!pool||!w;
   el("Location").textContent="";
   const locate=pool&&w&&el("Locate").checked;
   const marker=locate&&mode==="peak"?pieceAnchor(data,w.piece,w.code):null;
   const peak=mode==="peak"?projectFlow(ctx,cloud,fine,rough,difference,angle,slice,stats,marker):
     rayFlow(ctx,data,fine,rough,difference,angle,slice,stats,mode==="volume");
   if(locate){
     const name=data.names[w.code]?.replaceAll("_"," ")||"Unassigned";
     el("Location").textContent="Recorded piece "+w.piece+" · "+name+" · current gap "+pool.values[w.piece].toPrecision(5)+". "+
       (!marker?"Switch to peak samples to locate it.":"Projected samples "+stats.hits+" of "+marker.size+(marker.size===1?" grid cell. ":" grid cells. ")+
       (stats.hits?"Other samples are dimmed. ":"No samples of this piece in this view. ")+
       "First grid cell (zero-based) "+marker.xyz.join(", ")+". "+
       (stats.anchorVisible?"Ring marks its projection regardless of depth.":"First cell outside the section or viewport."));
   }
   el("Mid").textContent=(stats.high/4).toPrecision(4);
   el("High").textContent=stats.high.toPrecision(4);
   el("MapInfo").textContent=(updated?"Updated scenario weights · ":"")+"Relative time "+(t*j/16).toFixed(5)+(slice===null?"":" · section "+slice+"%")+" · "+stats.visible+(mode==="peak"?" sampled cells":" occupied pixels · reduced grid "+data.lattice.dims.join(" × "))+" · peak sampled "+(pool?"absolute pool mean gap ":field==="spread"?"scenario standard deviation ":field==="mean"?"scenario mean ":difference?"absolute difference ":"concentration ")+peak.toPrecision(5);
   if(pool){
     const code=pool.dominant;
     el("MapInfo").textContent+=" · All pieces, including those outside the view · volume-weighted root mean square gap "+
       pool.rms.toPrecision(5)+" · maximum "+pool.peak.toPrecision(5)+
       (code===null?" · No gap above the display floor.":" · Largest contribution to squared gap · "+code+" · "+
       (data.names[code]?.replaceAll("_"," ")||"Unassigned")+" ("+(100*pool.share).toFixed(2)+"%).");
   }
 }
 el("Locate").onchange=el("Style").onchange=el("Slice").onchange=el("Depth").oninput=el("Moment").oninput=el("Turn").oninput=el("Field").onchange=drawFlow;
 function resetFlow(){
   clearScenarios();
   playback=null;updateSizeAudit();el("Map").hidden=true;el("MapInfo").textContent="";
   el("Projection").getContext("2d").clearRect(0,0,840,460);
   el("FlowStatus").textContent="";
   el("Budget").textContent="";
   for(const row of el("RegionRows").rows)row.cells[4].textContent=row.cells[5].textContent="—";
 }
 el("Seed").onchange=resetFlow;
 el("Independent").onchange=()=>{
   resetFlow();
   el("SeedField").hidden=!["all","adaptive","paired"].includes(el("Independent").value);
   el("RunScenarios").textContent=el("Independent").value==="adaptive"?"Compare adaptive samples":!el("SeedField").hidden?"Compare 32 samples":el("Independent").value?"Compare 27 scenarios":"Compare nine scenarios";
 };
 el("RateFields").oninput=resetFlow;
 el("Refill").oninput=el("Reserve").oninput=el("SourceLoss").oninput=el("OtherLoss").oninput=resetFlow;
 el("Flow").onclick=()=>{
   resetFlow();
   try{
     const t=+el("Time").value/100,k=+el("Coupling").value/100;
     const fields=[el("SourceLoss"),el("OtherLoss")];
     if(fields.some(f=>!Number.isFinite(f.valueAsNumber)||!f.validity.valid)){
       el("FlowStatus").textContent="Enter both rates from 0 to 1 in steps of 0.01.";return;
     }
     const supply=[el("Refill"),el("Reserve")];
     if(supply.some(f=>!Number.isFinite(f.valueAsNumber)||!f.validity.valid)){
       el("FlowStatus").textContent="Enter refill rate and reserve fraction from 0 to 1 in steps of 0.01.";return;
     }
     const uptake=new Float64Array(data.counts.length);
     uptake[pairId]=fields[0].valueAsNumber;
     for(const field of el("RateFields").querySelectorAll("input")){
       if(!field.validity.valid){
         el("FlowStatus").textContent="Invalid rate for label "+field.dataset.code+". Enter 0 to 1 in steps of 0.01.";return;
       }
       uptake[+field.dataset.code]=field.value===""?fields[1].valueAsNumber:field.valueAsNumber;
     }
     const flow=pieceRefinement(data,pairId,t,k,true,uptake,supply.map(f=>f.valueAsNumber));
     playback={flow,t,k,uptake,supply:supply.map(f=>f.valueAsNumber),cloud:flowCloud(data,flow.count)};
     el("Scenarios").hidden=false;
     el("Moment").value=16;el("Field").value="amount";
     drawFlow();el("Map").hidden=false;
     const pct=x=>(100*x).toPrecision(6)+"%";
     for(const row of el("RegionRows").rows){
       row.cells[4].textContent=pct(flow.mass[+row.dataset.code]);
       row.cells[5].textContent=pct(flow.consumed[+row.dataset.code]);
     }
     el("Budget").textContent="As percentages of initial tracer · "+pct(flow.supplied)+" supplied · "+pct(flow.unused)+" unused reserve · "+pct(flow.remaining)+" remaining · "+pct(flow.removed)+" consumed. "+
       "Consumption with all uptake rates reduced by 25% or increased by 25%: "+flow.sensitivity.map(pct).join(" / ")+". Hypothetical scenarios, not confidence limits.";
     el("FlowStatus").textContent=flow.count+" pieces · "+flow.edges+" interfaces · time "+t+" · coupling "+k+
       " · 128 steps · largest change in supply or remaining or consumed label share (percentage points), 32 to 64 and 64 to 128 steps: "+
       flow.changes.map(x=>(100*x).toPrecision(4)).join(" / ")+" · relative balance error "+flow.residual.toExponential(2)+
       ". Step differences are not error bounds.";
   }catch{resetFlow();el("FlowStatus").textContent="Piece transport unavailable. Check geometry and balance."}
 };
 function updateRegions(){
   resetFlow();
   const table=el("RegionRows"),status=el("RegionStatus");
   table.replaceChildren();status.textContent="";
   if(!data||!pairId||!el("Regions").open)return;
   try{
     const r=regionEquilibrium(data,pairId);
     for(const item of r.rows.sort((a,b)=>b.mass-a.mass||a.id-b.id)){
       const row=table.insertRow();
       row.dataset.code=item.id;
       row.insertCell().textContent=item.id+" · "+(data.names[item.id]?.replaceAll("_"," ")||"Unassigned");
       row.insertCell().textContent=item.pieces;
       row.insertCell().textContent=item.reachable+" / "+item.cells;
       row.insertCell().textContent=(100*item.mass).toPrecision(6)+"%";
       row.insertCell().textContent="—";row.insertCell().textContent="—";
     }
     status.textContent=r.seeded+" of "+r.regions+" connected regions contain source cells · relative balance error "+r.residual.toExponential(2);
   }catch{table.replaceChildren();status.textContent="Regional equilibrium unavailable."}
 }
 el("Regions").ontoggle=updateRegions;
 function updatePair(){
   resetFlow();
   const result=el("Transfer"),receiver=el("Receiver"),id=+receiver.value;
   const network=el("Network").checked;
   receiver.disabled=network;
   el("Distribution").hidden=true;
   el("Rows").replaceChildren();
   delete result.dataset.network;
   if(network&&data&&pairId){
     try{
       const time=+el("Time").value/100,coupling=+el("Coupling").value/100;
       const graph=specimenGraph(data,pairId);
       const state=stageNetwork(graph.volumes,graph.edges,graph.source,time,coupling);
       const rows=graph.ids.map((id,i)=>({id,m:state.mass[i],c:state.concentration[i]}));
       for(const {id,m,c} of rows.sort((a,b)=>b.m-a.m||a.id-b.id)){
         const row=el("Rows").insertRow();
         row.insertCell().textContent=id+" · "+(data.names[id]?.replaceAll("_"," ")||"Unassigned")+(id===pairId?" (source)":"");
         row.insertCell().textContent=(100*m).toPrecision(5)+"%";
         row.insertCell().textContent=c.toPrecision(5);
       }
       result.textContent=graph.ids.length+" labels · "+graph.edges.length+" interfaces · relative time "+time+" · coupling "+coupling+" · relative balance error "+state.residual.toExponential(2);
       result.dataset.network=JSON.stringify({graph,time,coupling,state});
       el("Distribution").hidden=false;
     }catch{
       el("Rows").replaceChildren();
       result.textContent="Network unavailable. Check geometry and solver limits.";
     }
     return;
   }
   if(!data||!pairId||!id){
     result.textContent=receiver.length>1?"Neighbours ordered by shared area.":"No touching nonzero label.";
     return;
   }
   try{
     const pair=specimenPair(data,pairId,id),time=+el("Time").value/100,coupling=+el("Coupling").value/100;
     const r=stageExchange(pair,time,coupling);
     result.textContent=pair.faces+" shared faces · "+pair.area.toPrecision(6)+" square header units · relative time "+time+" · coupling "+coupling+" · "+(100*r.transferred).toFixed(4)+"% of initial tracer transferred · relative balance error "+r.residual.toExponential(2);
   }catch{result.textContent="Exchange unavailable. Check source geometry."}
 }
 el("Network").onchange=el("Receiver").onchange=el("Time").oninput=el("Coupling").oninput=updatePair;
 function clear(){
   el("Refill").value=el("Reserve").value=el("SourceLoss").value=el("OtherLoss").value="0";
   resetFlow();
   el("Regions").open=false;el("RegionRows").replaceChildren();el("RegionStatus").textContent="";
   el("Network").checked=false;el("Distribution").hidden=true;el("Rows").replaceChildren();delete el("Transfer").dataset.network;
   pairSource=null;pairId=0;el("Receiver").replaceChildren();el("Transfer").textContent="";el("Pair").hidden=true;
   cache=null;el("Mesh").checked=false;el("MeshInfo").textContent="";
   revision++;worker?.terminate();worker=null;models.clear();updateMatrix();data=null;showSeries();el("Timeline").replaceChildren();el("Align").checked=el("Surface").checked=false;el("Measure").textContent="";el("View").hidden=true;
   drawExtentChart(el("ExtentChart"));
   el("ExtentReason").textContent="";el("ExtentReason").hidden=true;
   el("Code").replaceChildren();el("Stage").replaceChildren();
   ctx.clearRect(0,0,900,600);el("Counts").textContent=el("Info").textContent=el("Status").textContent="";
 }
 function render(){
   drawExtentChart(el("ExtentChart"));
   if(!data)return;
   const target=+el("Code").value,ang=+el("Angle").value*Math.PI/180,cut=+el("Plane").value;
   showPair(target);
   const ca=Math.cos(ang),sa=Math.sin(ang),points=[];
   const {dims:[w,h,d],step,names,counts}=data,ref=models.get("CS16-6517");
   let f=null,frame=null,failure="",description="Individual framing";
   if(el("Align").checked&&ref&&models.size>=2){
     try{
       if(target&&!names[target])throw Error("Unassigned code");
       frame=sequenceFrame(models,names[target],ang);
       f=frame.transforms.get(data.case);
       description=(f?"Rigid fit to stage 16":"Stage 16 reference")+" · "+frame.keys.length+" common centres";
       if(target){
         const check=sequenceCentreCheck(models,frame,data.case,names[target]);
         description+=check?" · Withheld centre error in header units, linear by stage "+check.linear.toFixed(2)+
           ", stage "+check.previousStage+" "+check.left.toFixed(2)+", stage "+check.nextStage+" "+check.right.toFixed(2)+
           (2*Number(data.case.slice(2,4))===check.previousStage+check.nextStage?
             ". Both neighbours are equally close by stage":
             ". Nearest by stage has error "+check.nearestEarly.toFixed(2))+
           ". Other centres in this specimen guide alignment.":" · Withheld interpolation unknown without both adjacent atlas stages";
       }
       if(frame.gaps.has(data.case)){
         description+=" · withheld centre gap "+frame.gaps.get(data.case).toFixed(1)+" header units";
         const peak=sequenceGapSensitivity(models,frame,data.case,names[target]);
         description+=peak?" · largest absolute gap change "+peak.change.toFixed(1)+" header units when omitting "+peak.omitted.replaceAll("_"," "):
           " · gap sensitivity unavailable (needs five centres and valid refits)";
       }
     }catch(e){
       failure=e.message;
       drawExtentChart(el("ExtentChart"));
       f=frame=null;
       description="Alignment unavailable · "+failure+" · individual framing";
     }
   }
   if(target&&names[target]&&el("Align").checked&&ref){
     const index=grids.findIndex(g=>g.case===data.case);
     const windowModels=grids.slice(index-1,index+2).map(g=>models.get(g.case));
     const localOnly=[...models.values()].some(m=>!Object.hasOwn(m.labels,names[target]));
     const local=localExtentFrame(windowModels,names[target]);
     if(localOnly&&local){
       description+=" · Three-stage extent comparison only. The view retains individual framing.";
       showExtent(local,true);
     }else if(frame){
       showExtent(frame,false);
       if(local&&local.keys.length>frame.keys.length&&!el("ExtentChart").hidden){
         const globalCheck=sequenceCentreCheck(models,frame,data.case,names[target],"relative");
         const localCheck=sequenceCentreCheck(models,local,data.case,names[target],"relative");
         if(globalCheck&&localCheck){
           const note=document.createElement("p");
           const outcome=(check,key)=>{
             const delta=check[key]-check.linear;
             return Math.abs(delta)<=1e-10?"tie":delta>0?"linear":"nearest";
           };
           const compare=key=>outcome(globalCheck,key)+" → "+outcome(localCheck,key);
           const early=compare("nearestEarly"),late=compare("nearestLate");
           note.textContent="Lower relative error using all loaded stages ("+frame.keys.length+
             " landmarks) → three adjacent stages ("+local.keys.length+" landmarks). "+
             (early===late?early:"Earlier ties: "+early+". Later ties: "+late)+
             ". The chart uses the first set. Differences within 0.0000000001 count as ties.";
           note.className="extentScaleComparison";
           el("ExtentChart").append(note);
         }
       }
     }
   }
   function showExtent(frame,localOnly){
         const extent=sequenceCentreCheck(models,frame,data.case,names[target],true);
         description+=extent?" · Tissue extent error in header units (distance between three ranked principal standard deviations of occupied cells), linear "+
           extent.linear.toFixed(2)+", stage "+extent.previousStage+" "+extent.left.toFixed(2)+
           ", stage "+extent.nextStage+" "+extent.right.toFixed(2)+".":" · Tissue extent comparison unavailable.";
         if(extent){
           const triple=(suffix,digits)=>["linear","left","right"].map(k=>extent[k+suffix].toFixed(digits)).join(" / ");
           description+=" In the same order, overall spread errors (header units) "+triple("Size",2)+
             ". Proportion errors (distance between unit-length spread vectors, dimensionless) "+triple("Proportion",4)+".";
           const relative=sequenceCentreCheck(models,frame,data.case,names[target],"relative");
           drawExtentChart(el("ExtentChart"),models,data.case,names[target],extent,relative);
           description+=relative?" Relative extent errors "+[relative.linear,relative.left,relative.right].map(x=>x.toFixed(4)).join(" / ")+
             " (dimensionless). Each specimen uses the root mean square distance of "+frame.keys.length+
             " other shared centres from their mean as its unit.":" Relative extent unknown.";
           if(relative){
             const trials=relativeOmissions(models,frame,data.case,names[target]);
             if(trials){
               const gains=trials.flatMap(t=>[t.early,t.late]);
               const low=Math.min(...gains),high=Math.max(...gains);
               description+=" Omitting each other centre in turn, nearest error minus linear error ranges from "+
                 low.toPrecision(4)+" to "+high.toPrecision(4)+" across both tie choices. "+
                 (low>0?"Linear wins throughout.":high<0?"Nearest wins throughout.":"No consistent strict winner.");
             }else description+=" Landmark omission sensitivity unknown.";
           }
         }
         if(extent&&localOnly){
           const note=document.createElement("p");
           note.textContent="Three-stage comparison only. Relative scale uses "+frame.keys.length+" other labels shared by these three specimens. Global alignment is unavailable.";
           el("ExtentChart").append(note);
         }
   }
   const reason=el("ExtentReason");
   reason.hidden=!el("ExtentChart").hidden;
   reason.textContent=reason.hidden?"":extentReason(grids,models,data.case,target,names[target],el("Align").checked,failure);
   el("Surface").disabled=!target;
   if(!target)el("Surface").checked=false;
   el("Mesh").disabled=!target;
   if(!target)el("Mesh").checked=false;
   const shaded=el("Mesh").checked;
   el("Opacity").disabled=!shaded;
   el("Surface").disabled=!target||shaded;
   el("MeshInfo").textContent="";
   const surface=shaded||el("Surface").checked;
   el("Measure").textContent="";
   if(surface){
     const s=data.surfaces[target],area=s.axes.reduce((v,n,i)=>v+n*step[(i+1)%3]*step[(i+2)%3],0);
     let msg=s.n.toLocaleString("en-US")+" exposed grid faces · "+s.crop+" on file edges · "+area.toFixed(1)+" square header units before cut.";
     if(f&&frame){
       const id=Object.keys(ref.names).find(i=>ref.names[i]===names[target]);
       const samples=(m,i,fit)=>spreadFaces(m.surfaces[i].faces,1600).map(v=>{
         const p=facePosition(v,m);return fit?transformStage(fit,p):p;
       });
       const a=samples(data,target,f),b=samples(ref,id,null);
       const gap=surfaceGap(a,b),coarse=surfaceGap(spreadFaces(a,800),spreadFaces(b,800));
       msg+=" Symmetric mean nearest sample gap to stage 16 · "+gap.toFixed(1)+" header units ("+a.length+" and "+b.length+" points, before cut). With up to 800 points per surface · "+coarse.toFixed(1)+" header units.";
     }
     el("Measure").textContent=msg+" Includes cavity walls. Sampling and grid resolution affect correspondence.";
   }
   let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
   for(const [id,a] of data.points.entries()){
     if(target&&id!==target)continue;
     for(const value of surface?data.surfaces[id].faces:a){
       const p=surface?Math.floor(value/6):value;
       const z=Math.floor(p/(w*h)),v0=surface?facePosition(value,data):[(p%w)*step[0],(Math.floor(p/w)%h)*step[1],z*step[2]];
       const [x,y,q]=f?transformStage(f,v0):v0;
       const u=x*ca+q*sa,v=y*.94-(-x*sa+q*ca)*Math.sqrt(1-.94**2);
       l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
       if(z<=cut)points.push([u,v,id,y*Math.sqrt(1-.94**2)+.94*(-x*sa+q*ca)]);
     }
   }
   if(frame){
     ({left:l,right:r,top:t,bottom:b}=frame);
     description+=" · shared width "+(900/Math.min(850/Math.max(1,r-l),550/Math.max(1,b-t))).toFixed(1)+" header units";
   }
   const scale=Math.min(850/Math.max(1,r-l),550/Math.max(1,b-t));
   ctx.clearRect(0,0,900,600);
   const colors={Liver:"#ffa97499",Neural_tube:"#67edd999",Heart_lumen:"#ff819aaa",Neural_canal:"#83b0ff77"};
   if(shaded){
     const info=el("MeshInfo");
     try{
       if(cache?.model!==data||cache.id!==target){
         const boundary=data.surfaces[target],rects=boundary.runs&&boundary.runs.length<=350000?sourceRectangles(boundary,data):null;
         const complete=Boolean(rects)||boundary.n===boundary.faces.length;
         const original=(complete?sourceCellMesh(boundary,data,rects):null)||
           (boundary.runs?runSurface(boundary,data,spreadFaces(boundary.faces,1600)):null);
         cache={model:data,id:target,complete:Boolean(original),mesh:original||tissueMesh(data.lattice,target,step)};
       }
       const mesh=cache.mesh;
       if(!mesh.runs&&!mesh.vertices.length)throw Error("Code absent from reduced grid");
       const audit=mesh.runs?null:cache.audit??=meshBoundaryAudit(mesh,spreadFaces(data.surfaces[target].faces,1600).map(v=>facePosition(v,data)));
       const project=p=>{
         const [x,y,z]=f?transformStage(f,p):p;
         const back=-x*sa+z*ca;
         return [450+scale*(x*ca+z*sa-(l+r)/2),300+scale*(y*.94-back*Math.sqrt(1-.94**2)-(t+b)/2),
           scale*(y*Math.sqrt(1-.94**2)+.94*back),p[2]/step[2]];
       };
       const visible=shadeTissue(ctx,mesh,project,cut===d-1?Infinity:cut+.5,+el("Opacity").value/100);
       if(mesh.runs){
         info.textContent=(2*mesh.runs.length).toLocaleString("en-US")+" triangles before cut · all original grid faces · streamed. Signed volume change vs full label grid before cut: "+meshVolumeDelta(mesh,counts[target],step)+". All three axis volume sums agree. Source face membership confirmed for "+mesh.checked+" samples. Grid steps reflect source labels."+(visible?"":" No visible surface at this cut.");
       }else info.textContent=(mesh.triangles.length/3).toLocaleString("en-US")+" triangles before cut · "+(cache.complete?"all original grid faces":"display grid "+data.lattice.dims.join(" × "))+". Signed mesh volume change vs full label grid before cut: "+meshVolumeDelta(mesh,counts[target],step)+". Source face centres to nearest triangle before cut ("+audit.count+" samples), median / 95th percentile / maximum in header units: "+[audit.median,audit.upper,audit.max].map(x=>x.toFixed(2)).join(" / ")+". "+(cache.complete?"Grid steps reflect source labels.":"Local errors can cancel. Thin structures may be lost.")+" Shading and opacity are illustrative."+(visible?"":" No visible surface at this cut.");
     }catch(e){info.textContent="Mesh unavailable · "+e.message+". Uncheck shaded mesh for sampled boundaries."}
   }else if(surface){
     points.sort((a,b)=>a[3]-b[3]);
     const low=points[0]?.[3],range=Math.max(1,points.at(-1)?.[3]-low);
     for(const [u,v,,depth] of points){
       const shade=(depth-low)/range;
       ctx.fillStyle="hsl(173 57% "+(22+shade*49)+"%)";
       ctx.beginPath();ctx.arc(450+scale*(u-(l+r)/2),300+scale*(v-(t+b)/2),3.5,0,Math.PI*2);ctx.fill();
     }
   }
   let previous=-1;
   for(const [u,v,id] of surface?[]:points){
     if(previous!==id){ctx.fillStyle=target?"#70ede3bb":colors[names[id]]||"#9ebbd424";previous=id}
     ctx.fillRect(449+scale*(u-(l+r)/2),299+scale*(v-(t+b)/2),target?3:2,target?3:2);
   }
   const count=target?counts[target]:w*h*d-counts[0];
   el("Info").textContent=count.toLocaleString("en-US")+" grid cells before cut · "+(shaded?"mesh":points.length.toLocaleString("en-US")+" displayed samples")+" · planes 0 through "+cut+" · "+description;
 }
 function choose(){
   const old=+el("Code").value,name=data?.names[old];
   data=models.get(el("Stage").value);
   el("Counts").textContent=sequenceSectionNote(data);
   el("Timeline").replaceChildren(...grids.map(g=>{
     const button=document.createElement("button");
     button.textContent="Stage "+g.case.slice(2,4);
     button.disabled=!models.has(g.case);button.setAttribute("aria-pressed",String(data.case===g.case));
     if(data.case===g.case)button.style.borderColor="#65e9d5";
     if(button.disabled)button.style.opacity=".45";
     button.onclick=()=>{el("Stage").value=g.case;choose()};
     return button;
   }));
   el("Code").replaceChildren(new Option("All nonzero codes",0));
   for(const [id,n] of data.counts.entries())if(id&&n)el("Code").add(new Option(id+" · "+(data.names[id]?.replaceAll("_"," ")||"Unassigned"),id));
   const match=name&&Object.keys(data.names).find(id=>data.names[id]===name);
   if(match)el("Code").value=match;
   el("Plane").max=data.dims[2]-1;
   el("Plane").value=el("Plane").max;
   el("Align").disabled=!models.has("CS16-6517")||models.size<2;
   el("Status").textContent="Stage "+data.case.slice(2,4)+" · "+data.dims[2]+" planes · "+(el("Code").length-1)+" occupied nonzero codes"+(old&&!match?" · No matching candidate, showing all codes":"");
   render();
 }
 el("Clear").onclick=()=>{clear();el("File").value=""};
 el("Stage").onchange=choose;
 el("Mesh").onchange=el("Opacity").oninput=el("Surface").onchange=el("Align").onchange=el("Code").onchange=el("Angle").oninput=el("Plane").oninput=render;
 el("File").onchange=async()=>{
   const ticket=++revision,file=el("File").files[0];
   worker?.terminate();worker=null;
   if(!file)return;
   const reject=()=>{if(ticket===revision){clear();el("Status").textContent="Unavailable. Check the original Amira file for a listed specimen."}};
   try{
     if(!grids.some(g=>g.bytes===file.size))return reject();
     const raw=await file.arrayBuffer();
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw)),v=>v.toString(16).padStart(2,"0")).join("");
     if(ticket!==revision)return;
     const grid=grids.find(g=>g.pins[0]===hash);
     if(!grid)return reject();
     el("Status").textContent="Fingerprint matched. Sampling "+grid.case+"…";
     const url=URL.createObjectURL(new Blob([boundaryRows.toString(),"\n",sampleIntermediate.toString(),"\nonmessage=e=>postMessage(sampleIntermediate(e.data.raw,e.data.grid))"],{type:"text/javascript"}));
     try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     worker.onerror=reject;
     worker.onmessage=e=>{
       if(ticket!==revision)return;
       worker.terminate();worker=null;
       models.set(grid.case,intermediateModel(grid,e.data));updateMatrix();
       el("Stage").replaceChildren(...Array.from(models.keys()).sort().map(k=>new Option("Stage "+k.slice(2,4)+" · "+k.split("-")[1],k)));
       el("Stage").value=grid.case;el("View").hidden=false;choose();
     };
     worker.postMessage({raw,grid},[raw]);
   }catch{reject()}
 };
})();


function localPoolCloud(model,id,result){
 const {pieces,owners}=model.surfaces[id],points=model.points[id];
 const {local,delta,count}=result,[w,h,d]=model.dims;
 if(!count||count!==pieces.length||local.length!==count||delta.length!==count||points.length!==owners.length)
   throw Error("Invalid local arrays");
 const index=new Map(),seen=new Set(),cloud=[];
 let resolved=0,cells=0,total=0,anchors=0;
 for(let j=0;j<count;j++){
   const [seed,size]=pieces[j];
   if(index.has(seed)||!Number.isSafeInteger(size)||size<1||!Number.isFinite(local[j])||local[j]<0||local[j]>1+1e-12||
      !Number.isFinite(delta[j])||delta[j]<0)throw Error("Invalid piece");
   index.set(seed,j);total+=size;
   if(delta[j]<=1e-6){resolved++;cells+=size}
 }
 if(total!==model.counts[id])throw Error("Incomplete volume");
 function add(p,j){
   if(j===undefined||!Number.isSafeInteger(p)||p<0||p>=w*h*d)throw Error("Invalid sample");
   if(delta[j]>1e-6)return;
   seen.add(j);
   cloud.push((p%w-(w-1)/2)*model.step[0],(Math.floor(p/w)%h-(h-1)/2)*model.step[1],
     (Math.floor(p/(w*h))-(d-1)/2)*model.step[2],j);
 }
 for(let i=0;i<points.length;i++)add(points[i],index.get(owners[i]));
 for(let j=0;j<count;j++)if(!seen.has(j)&&delta[j]<=1e-6){add(pieces[j][0],j);anchors++}
 return {cloud:Float64Array.from(cloud),resolved,coverage:cells/total,anchors};
}
if(typeof module!=="undefined")module.exports.localPoolCloud=localPoolCloud;
// Traverse labels and pieces in the same order as pieceGraph.
function flowCloud(model,count){
 const [w,h,d]=model.dims,[sx,sy,sz]=model.step;
 const cloud=new Float64Array(4*model.points.reduce((s,a)=>s+a.length,0));
 let offset=0,index=0;
 for(let code=1;code<model.counts.length;code++){
   if(!model.counts[code])continue;
   const {pieces,owners}=model.surfaces[code],points=model.points[code];
   const lookup=new Map();
   for(const [seed] of pieces)lookup.set(seed,index++);
   if(owners.length!==points.length)throw Error("Missing sample mapping");
   for(let i=0;i<points.length;i++){
     const p=points[i],id=lookup.get(owners[i]);
     if(id===undefined)throw Error("Unknown piece");
     cloud[offset++]=(p%w-(w-1)/2)*sx;
     cloud[offset++]=(Math.floor(p/w)%h-(h-1)/2)*sy;
     cloud[offset++]=(Math.floor(p/(w*h))-(d-1)/2)*sz;
     cloud[offset++]=id;
   }
 }
 if(index!==count||offset!==cloud.length||!offset)throw Error("Inconsistent sample graph");
 return cloud;
}
function pieceAnchor(model,index,code){
 const [w,h,d]=model.dims;
 let offset=0;
 for(let id=1;id<model.counts.length;id++){
   const pieces=model.surfaces[id].pieces||[];
   if(index>=offset&&index<offset+pieces.length){
     const [first,size]=pieces[index-offset];
     if(id!==code||!Number.isSafeInteger(first)||first<0||first>=w*h*d||!(size>0))throw Error("Invalid piece anchor");
     const xyz=[first%w,Math.floor(first/w)%h,Math.floor(first/(w*h))];
     return {index,xyz,size,point:xyz.map((v,i)=>(v-(model.dims[i]-1)/2)*model.step[i])};
   }
   offset+=pieces.length;
 }
 throw Error("Missing piece anchor");
}
function projectFlow(ctx,cloud,fine,rough,difference,degrees,slice=null,stats={},marker=null){
 const {width:w,height:h}=ctx.canvas;
 const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const pixels=new Float32Array(w*h).fill(-1);
 const selected=marker?new Float32Array(w*h).fill(-1):null;
 if(marker)stats.hits=0;
 let radius=0,vertical=0,peak=0,lo=Infinity,hi=-Infinity,visible=0;
 for(let i=0;i<cloud.length;i+=4){
   radius=Math.max(radius,cloud[i]**2+cloud[i+2]**2);
   vertical=Math.max(vertical,Math.abs(cloud[i+1]));
   const z=c*cloud[i+2]-s*cloud[i];
   lo=Math.min(lo,z);hi=Math.max(hi,z);
 }
 const scale=Math.min((w-10)/(2*Math.sqrt(radius)||1),(h-10)/(2*vertical||1));
 for(let i=0;i<cloud.length;i+=4){
   const depth=c*cloud[i+2]-s*cloud[i];
   if(slice!==null&&Math.abs(depth-(lo+(hi-lo)*slice/100))>(hi-lo)*.025)continue;
   visible++;
   const id=cloud[i+3],v=difference?Math.abs(fine[id]-rough[id]):fine[id];
   if(!Number.isFinite(v))throw Error("Missing tracer value");
   const x=Math.round(w/2+scale*(c*cloud[i]+s*cloud[i+2])),y=Math.round(h/2+scale*cloud[i+1]);
   const hit=marker&&id===marker.index;
   if(hit)stats.hits++;
   peak=Math.max(peak,v);
   for(let k=y*w+x,j=k+w;k<=j;k+=w){
     if(hit)selected[k]=selected[k+1]=v;
     pixels[k]=Math.max(pixels[k],v);pixels[k+1]=Math.max(pixels[k+1],v);
   }
 }
 const image=ctx.createImageData(w,h),rgba=image.data;
 stats.visible=visible;
 stats.high=difference&&peak>0?peak:1;
 const stops=[[35,52,85],[18,201,186],[255,220,101]];
 for(let i=0;i<pixels.length;i++){
   if(pixels[i]<0)continue;
   const hit=selected&&selected[i]>=0;
   const u=2*Math.sqrt(Math.min(1,(hit?selected[i]:pixels[i])/stats.high)),k=u<1?0:1;
   for(let j=0;j<3;j++)rgba[4*i+j]=stops[k][j]+(u-k)*(stops[k+1][j]-stops[k][j]);
   rgba[4*i+3]=marker&&!hit?48:255;
 }
 ctx.putImageData(image,0,0);
 if(marker){
   const [x,y,z]=marker.point,depth=c*z-s*x;
   const px=Math.round(w/2+scale*(c*x+s*z)),py=Math.round(h/2+scale*y);
   stats.anchorVisible=px>=0&&px<w&&py>=0&&py<h&&(slice===null||Math.abs(depth-(lo+(hi-lo)*slice/100))<=(hi-lo)*.025);
   if(stats.anchorVisible){
     ctx.save();ctx.beginPath();ctx.arc(px,py,7,0,2*Math.PI);
     ctx.strokeStyle="#071827";ctx.lineWidth=5;ctx.stroke();
     ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.stroke();ctx.restore();
   }
 }
 return peak;
}
if(typeof module!=="undefined")Object.assign(module.exports,{flowCloud,projectFlow,pieceAnchor});

// Orthographic rays cross the X-Z grid at fixed Y. Split each ray at
// cell boundaries so opacity depends on distance, not sample count.
function rayFlow(ctx,model,fine,rough,difference,degrees,slice,stats,volume){
 const {dims:[nx,ny,nz],stride,owners}=model.lattice;
 const [dx,dy,dz]=stride.map((v,i)=>v*model.step[i]);
 const {width:w,height:h}=ctx.canvas,angle=degrees*Math.PI/180;
 const c=Math.cos(angle),s=Math.sin(angle),X=nx*dx/2,Z=nz*dz/2;
 const span=Math.hypot(X,Z)*2,scale=Math.min((w-6)/span,(h-6)/(ny*dy));
 const extent=Math.abs(s)*X+Math.abs(c)*Z;
 const low=slice===null?-extent:Math.max(-extent,extent*(slice/50-1.05));
 const high=slice===null?extent:Math.min(extent,extent*(slice/50-.95));
 const field=Float64Array.from(fine,(v,i)=>difference?Math.abs(v-rough[i]):v);
 const depth=new Float32Array(w*h).fill(-Infinity),values=new Float64Array(w*h),alpha=new Float32Array(w*h);
 let peak=0,visible=0;
 for(let x=0;x<w;x++){
   const u=(x+.5-w/2)/scale,breaks=[low,high];
   if(Math.abs(s)>1e-12)for(let i=0;i<=nx;i++){
     const t=(u*c+X-i*dx)/s;if(t>low&&t<high)breaks.push(t);
   }
   if(Math.abs(c)>1e-12)for(let i=0;i<=nz;i++){
     const t=(i*dz-Z-u*s)/c;if(t>low&&t<high)breaks.push(t);
   }
   breaks.sort((a,b)=>b-a);
   const cells=[];
   for(let i=1;i<breaks.length;i++){
     const front=breaks[i-1],length=front-breaks[i],t=front-length/2;
     const a=Math.floor((u*c-t*s+X)/dx),b=Math.floor((u*s+t*c+Z)/dz);
     if(length<=span*1e-12||a<0||a>=nx||b<0||b>=nz)continue;
     cells.push([a+nx*ny*b,front*scale,volume?-Math.expm1(-4*length/span):1]);
   }
   let prev=-1;
   for(let y=0;y<h;y++){
     const row=Math.floor((y+.5-h/2)/(scale*dy)+ny/2),p=y*w+x;
     if(row<0||row>=ny)continue;
     if(row===prev){
       values[p]=values[p-w];alpha[p]=alpha[p-w];depth[p]=depth[p-w];
     }else{
       prev=row;
       let sum=0,opacity=0;
       for(let j=0;j<cells.length;j++){
         const cell=cells[j],id=owners[cell[0]+nx*row];
         if(!id)continue;
         const v=field[id-1];
         if(!Number.isFinite(v))throw Error("Missing field");
         if(!opacity)depth[p]=cell[1];
         peak=Math.max(peak,v);
         const weight=(1-opacity)*cell[2];
         sum+=weight*v;opacity+=weight;
         if(!volume)break;
       }
       if(opacity){values[p]=sum/opacity;alpha[p]=opacity}
     }
     if(alpha[p])visible++;
   }
 }
 stats.visible=visible;stats.high=difference&&peak>0?peak:1;
 const image=ctx.createImageData(w,h),rgba=image.data;
 const stops=[[35,52,85],[18,201,186],[255,220,101]];
 const radius=Math.max(2,Math.round(scale*Math.max(dx,dy,dz)));
 for(let p=0;p<depth.length;p++){
   if(!alpha[p])continue;
   const x=p%w,z=depth[p];
   const slope=q=>Number.isFinite(depth[q])?Math.max(-2,Math.min(2,(depth[q]-z)/radius)):-1;
   const a=((x>=radius?slope(p-radius):-1)-(x+radius<w?slope(p+radius):-1))/2;
   const b=(slope(p-w*radius)-slope(p+w*radius))/2;
   const normal=Math.sqrt(1+a*a+b*b),rim=1-1/normal;
   const light=.46+.62*Math.max(0,(.8-.46*a-.38*b)/normal);
   const u=2*Math.sqrt(Math.min(1,values[p]/stats.high)),k=u<1?0:1;
   for(let j=0;j<3;j++)rgba[4*p+j]=light*(stops[k][j]+(u-k)*(stops[k+1][j]-stops[k][j]))+rim*38;
   rgba[4*p+3]=255*alpha[p];
 }
 ctx.putImageData(image,0,0);
 return peak;
}
if(typeof module!=="undefined")module.exports.rayFlow=rayFlow;
