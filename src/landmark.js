"use strict";
// Coordinates are sample centers in relative grid units, never physical units.
function centroids(data,[w,h],spacing,counts){
 const sums=Array.from({length:256},()=>[0,0,0]);
 for(let i=0;i<data.length;i++){
   const id=data[i];
   if(!id)continue;
   const a=sums[id];
   a[0]+=i%w;
   a[1]+=Math.floor(i/w)%h;
   a[2]+=Math.floor(i/(w*h));
 }
 return sums.map((sum,id)=>id&&counts[id]?sum.map((v,k)=>(v/counts[id]+.5)*spacing[k]):null);
}
function anchorFrame([origin,axis,plane]){
 const delta=p=>p.map((v,i)=>v-origin[i]);
 const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
 const d=delta(axis),e=delta(plane),length=Math.hypot(...d);
 if(!(length>1e-8))return null;
 const x=d.map(v=>v/length),along=dot(e,x);
 const perp=e.map((v,i)=>v-along*x[i]),height=Math.hypot(...perp);
 if(!(height>Math.max(1e-8,length*.01,Math.hypot(...e)*.01)))return null;
 const y=perp.map(v=>v/height);
 const z=x.map((_,i)=>x[(i+1)%3]*y[(i+2)%3]-x[(i+2)%3]*y[(i+1)%3]);
 const basis=[x,y,z];
 return {origin,length,basis,
   project:p=>basis.map(row=>dot(delta(p),row)/length),
   rotate:p=>x.map((_,i)=>x[i]*p[0]+y[i]*p[1]+z[i]*p[2])};
}
function alignVolumes(volumes,anchors,names){
 if(new Set(anchors).size!==3||anchors.some(a=>!a))return null;
 const point=(v,name)=>v.centers[v.ids.get(name)];
 const frames=volumes.map(v=>anchorFrame(anchors.map(name=>point(v,name))));
 if(frames.some(f=>!f))return null;
 // One conservative diameter for both grids, centered on the first anchor.
 const diameter=Math.max(...frames.map((f,j)=>2*Math.hypot(...volumes[j].dims.map((n,i)=>
   Math.max(f.origin[i],n*volumes[j].steps[i]-f.origin[i])))/f.length));
 for(const f of frames)f.extent=diameter*f.length;
 const residuals=names.filter(n=>!anchors.includes(n)).map(name=>{
   const [a,b]=frames.map((f,i)=>f.project(point(volumes[i],name)));
   return {name,error:Math.hypot(...a.map((v,i)=>v-b[i]))};
 });
 return {frames,residuals};
}
if(typeof module!=="undefined")module.exports={centroids,anchorFrame,alignVolumes};
// Proper rotation from normalized A to normalized B. Symmetric Jacobi
// diagonalization avoids choosing the eigenvalue of largest absolute value.
function fitCenters(pair){
 const axes=[0,1,2],indices=[0,1,2,3];
 const frames=pair.map(points=>{
   const origin=axes.map(i=>points.reduce((s,p)=>s+p[i],0)/points.length);
   const delta=p=>p.map((x,i)=>x-origin[i]);
   const length=Math.sqrt(points.reduce((s,p)=>s+Math.hypot(...delta(p))**2,0)/points.length);
   return {origin,length,normalize:p=>delta(p).map(x=>x/length)};
 });
 if(frames.some(f=>!(f.length>1e-8)))return null;
 const [a,b]=pair.map((points,i)=>points.map(frames[i].normalize));
 const [[xx,xy,xz],[yx,yy,yz],[zx,zy,zz]]=axes.map(i=>axes.map(j=>
   a.reduce((sum,p,k)=>sum+p[i]*b[k][j],0)/a.length));
 const m=[[xx+yy+zz,yz-zy,zx-xz,xy-yx],
          [yz-zy,xx-yy-zz,xy+yx,zx+xz],
          [zx-xz,xy+yx,yy-xx-zz,yz+zy],
          [xy-yx,zx+xz,yz+zy,zz-xx-yy]];
 const v=indices.map(i=>indices.map(j=>+(i===j)));
 for(let iter=0;iter<80;iter++){
   let p=0,q=1;
   for(const i of indices)for(let j=i+1;j<4;j++)if(Math.abs(m[i][j])>Math.abs(m[p][q])){p=i;q=j}
   if(Math.abs(m[p][q])<1e-14)break;
   if(iter===79)return null;
   const angle=.5*Math.atan2(2*m[p][q],m[q][q]-m[p][p]);
   const c=Math.cos(angle),s=Math.sin(angle);
   for(const row of [...m,...v])[row[p],row[q]]=[c*row[p]-s*row[q],s*row[p]+c*row[q]];
   for(const j of indices)[m[p][j],m[q][j]]=[c*m[p][j]-s*m[q][j],s*m[p][j]+c*m[q][j]];
 }
 const [best,next]=indices.sort((i,j)=>m[j][j]-m[i][i]);
 if(!(m[best][best]-m[next][next]>1e-6))return null;
 const [w,x,y,z]=v.map(row=>row[best]);
 frames[0].rotate=p=>p;
 frames[1].rotate=([i,j,k])=>[
   (1-2*(y*y+z*z))*i+2*(x*y-w*z)*j+2*(x*z+w*y)*k,
   2*(x*y+w*z)*i+(1-2*(x*x+z*z))*j+2*(y*z-w*x)*k,
   2*(x*z-w*y)*i+2*(y*z+w*x)*j+(1-2*(x*x+y*y))*k];
 return frames;
}
function multiAlign(volumes,names){
 if(names.length<4||new Set(names).size!==names.length||names.length>256)return null;
 const pair=volumes.map(v=>names.map(name=>v.centers[v.ids.get(name)]));
 if(pair.some(points=>points.some(p=>!p)))return null;
 const frames=fitCenters(pair);
 if(!frames)return null;
 const diameter=Math.max(...frames.map((f,j)=>2*Math.hypot(...volumes[j].dims.map((n,i)=>
   Math.max(f.origin[i],n*volumes[j].steps[i]-f.origin[i])))/f.length));
 for(const f of frames)f.extent=diameter*f.length;
 const residuals=[];
 for(const [k,name] of names.entries()){
   const fold=fitCenters(pair.map(points=>points.filter((_,i)=>i!==k)));
   if(!fold)return null;
   const [a,b]=fold.map((f,i)=>f.normalize(pair[i][k]));
   const distance=p=>Math.hypot(...p.map((x,i)=>x-b[i]));
   residuals.push({name,error:distance(fold[1].rotate(a)),baseline:distance(a)});
 }
 return {frames,residuals};
}
if(typeof module!=="undefined")Object.assign(module.exports,{multiAlign,fitCenters});

// Remove one additional training label, retaining the original target fold's
// specimen B radius as the common unit for measuring both predictions.
function influenceStudy(volumes,names,fit){
 if(!fit||names.length<5||names.length>40)return null;
 const pair=volumes.map(v=>names.map(n=>v.centers[v.ids.get(n)]));
 const rows=names.map(name=>({name,tests:[]}));
 for(let i=0;i<names.length;i++){
   const train=pair.map(points=>points.filter((_,k)=>k!==i));
   const unit=fitCenters(train)[1].length;
   for(let j=0;j<names.length;j++){
     if(i===j)continue;
     const f=fitCenters(pair.map(points=>points.filter((_,k)=>k!==i&&k!==j)));
     if(!f){rows[j].tests.push(null);continue}
     const a=f[0].normalize(pair[0][i]),b=f[1].normalize(pair[1][i]);
     const distance=p=>Math.hypot(...p.map((v,k)=>v-b[k]))*f[1].length/unit;
     const first=fit.residuals[i];
     rows[j].tests.push({target:names[i],original:first.error,originalBaseline:first.baseline,
       refit:distance(f[1].rotate(a)),baseline:distance(a)});
   }
 }
 for(const row of rows){
   if(row.tests.includes(null))continue;
   for(const key of ["original","originalBaseline","refit","baseline"]){
     row[key]=Math.sqrt(row.tests.reduce((sum,r)=>sum+r[key]**2,0)/row.tests.length);
   }
 }
 return rows;
}
if(typeof module!=="undefined")module.exports.influenceStudy=influenceStudy;

// Same-grid rigid check. Physical coordinates start at the first cell centre.
// Only the designated fit rows participate in estimating rotation and translation.
function checkLandmarkPairs(text,dims,spacing){
 if(dims.length!==3||dims.some(n=>!Number.isSafeInteger(n)||n<1)||
    !spacing||spacing.length!==3||spacing.some(x=>!Number.isFinite(x)||x<1e-6||x>1e6))
    throw Error("Document valid grid spacing first.");
 const lines=text.trim().split(/\r?\n/);
 if(lines.length>256)throw Error("At most 256 landmark pairs.");
 const seen=[new Set(),new Set()];
 const rows=lines.map((line,index)=>{
   const [role,...parts]=line.trim().split(/\s+/);
   if(!["fit","check"].includes(role)||parts.length!==6||parts.some(s=>!/^\d+(?:\.\d+)?$/.test(s)))
     throw Error("Expected fit or check and six coordinates on line "+(index+1)+".");
   const points=[0,1].map(side=>{
     const p=parts.slice(side*3,side*3+3).map(Number);
     if(p.some((x,i)=>x>dims[i]-1))throw Error("Outside the grid on line "+(index+1)+".");
     const key=p.join(",");
     if(seen[side].has(key))throw Error("Repeated point on line "+(index+1)+".");
     seen[side].add(key);
     return p;
   });
   return {role,first:points[0],second:points[1]};
 });
 const fit=rows.filter(r=>r.role==="fit");
 if(fit.length<3||fit.length===rows.length)throw Error("Use three or more fit pairs and at least one separate check pair.");
 const physical=p=>p.map((x,i)=>x*spacing[i]);
 const frames=fitCenters(["first","second"].map(side=>fit.map(r=>physical(r[side]))));
 if(!frames)throw Error("Rigid fit is underdetermined. Check landmark geometry.");
 const [a,b]=frames;
 const delta=(p,q)=>p.map((x,i)=>x-q[i]);
 const translation=delta(b.origin,b.rotate(a.origin));
 const rotation=[[1,0,0],[0,1,0],[0,0,1]].map(b.rotate);
 const rotationRows=rotation.map((_,i)=>rotation.map(col=>col[i]));
 for(const row of rows){
   const p=physical(row.first),q=physical(row.second);
   const projected=b.rotate(p).map((x,i)=>x+translation[i]);
   row.originalDistance=Math.hypot(...delta(p,q));
   row.rigidDistance=Math.hypot(...delta(projected,q));
 }
 const summarize=role=>{
   const points=rows.filter(r=>r.role===role);
   const rms=key=>Math.sqrt(points.reduce((s,r)=>s+r[key]**2,0)/points.length);
   return {count:points.length,originalRootMeanSquare:rms("originalDistance"),
     rigidRootMeanSquare:rms("rigidDistance"),maximumRigidDistance:Math.max(...points.map(r=>r.rigidDistance))};
 };
 return {model:"rigid-pairs-1",registration:"UNKNOWN",applied:false,unit:"micrometre",
   spacingMicrometresXYZ:spacing.slice(),rotationRows,translation,rows,fit:summarize("fit"),check:summarize("check")};
}
if(typeof module!=="undefined")module.exports.checkLandmarkPairs=checkLandmarkPairs;

// Physical nearest-landmark distance on the selected label in one volume.
// Keep full precision for inspection. Only the display uses colour bins.
// For each omitted fit pair, compute the affine difference from the full
// rigid transform. Both rotations operate in physical coordinates.
function omissionDeltas(fit,side){
 const rows=fit.rows.map((r,i)=>({...r,line:i+1})).filter(r=>r.role==="fit");
 if(rows.length<4)return {reason:"At least four fit pairs are needed for omission checks."};
 const order=side==="first"?["first","second"]:["second","first"];
 function transform(train){
   const frames=fitCenters(order.map(key=>train.map(r=>r[key].map((v,i)=>v*fit.spacingMicrometresXYZ[i]))));
   if(!frames)return null;
   const [a,b]=frames,rotated=b.rotate(a.origin);
   return [[1,0,0],[0,1,0],[0,0,1]].map(b.rotate).concat([b.origin.map((v,i)=>v-rotated[i])]);
 }
 const full=transform(rows),folds=[],failed=[];
 if(!full)return {reason:"Full rigid transform is underdetermined."};
 for(const row of rows){
   const reduced=transform(rows.filter(r=>r!==row));
   if(!reduced){failed.push(row.line);continue}
   const delta=reduced.map((col,j)=>col.map((v,k)=>v-full[j][k]));
   folds.push({line:row.line,delta});
 }
 if(failed.length)return {reason:"Underdetermined after omitting pair "+failed.join(", ")+".",failed};
 return {full,folds};
}
function landmarkCoverage(labels,dims,selected,fit,side,role){
 const [w,h,d]=dims,N=w*h*d;
 if(labels.length!==N||N>1000000||!["first","second"].includes(side)||!["fit","check","omission"].includes(role))
   throw RangeError("Invalid landmark coverage request.");
 const points=fit.rows.map((row,i)=>({role:row.role,p:row[side],line:i+1})).filter(row=>row.role===role);
 const sensitivity=role==="omission";
 const omission=sensitivity?omissionDeltas(fit,side):null;
 if(omission?.reason)return {summary:{side,role,status:"UNKNOWN",...omission}};
 if(!sensitivity&&!points.length)throw Error("No landmarks for this role.");
 if(sensitivity&&N*omission.folds.length>32000000)
   return {summary:{side,role,status:"UNKNOWN",reason:"Grid and fit pairs exceed the interactive work limit."}};
 const [sx,sy,sz]=fit.spacingMicrometresXYZ;
 const distances=new Float64Array(N),nearest=new Uint16Array(N);
 const lower=[w,h,d],upper=[0,0,0];
 let count=0,sum=0,maximum=-1,worstCellXYZ=null;
 for(let i=0;i<N;i++)if(labels[i]===selected){
   const x=i%w,y=Math.floor(i/w)%h,z=Math.floor(i/(w*h));
   lower[0]=Math.min(lower[0],x);lower[1]=Math.min(lower[1],y);lower[2]=Math.min(lower[2],z);
   upper[0]=Math.max(upper[0],x+1);upper[1]=Math.max(upper[1],y+1);upper[2]=Math.max(upper[2],z+1);
   let best=Infinity;
   if(sensitivity){
     best=-1;
     const px=x*sx,py=y*sy,pz=z*sz;
     for(const fold of omission.folds){
       const [a,b,c,t]=fold.delta;
       const dx=a[0]*px+b[0]*py+c[0]*pz+t[0];
       const dy=a[1]*px+b[1]*py+c[1]*pz+t[1];
       const dz=a[2]*px+b[2]*py+c[2]*pz+t[2];
       const squared=dx*dx+dy*dy+dz*dz;
       if(squared>best){best=squared;nearest[i]=fold.line}
     }
   }else for(let j=0;j<points.length;j++){
     const {p,line}=points[j];
     const dx=(x-p[0])*sx,dy=(y-p[1])*sy,dz=(z-p[2])*sz;
     const squared=dx*dx+dy*dy+dz*dz;
     if(squared<best){best=squared;nearest[i]=line}
   }
   const distance=distances[i]=Math.sqrt(best);
   count++;sum+=distance;
   if(distance>maximum){maximum=distance;worstCellXYZ=[x,y,z]}
 }
 if(!count)return {summary:{side,role,status:"UNKNOWN",reason:"Selected label absent"}};
 const origin=lower.map((lo,i)=>(lo+upper[i])*.5*fit.spacingMicrometresXYZ[i]);
 const extent=Math.hypot(...lower.map((lo,i)=>(upper[i]-lo)*fit.spacingMicrometresXYZ[i]));
 return {frame:{origin,extent,rotate:p=>p},distances,nearest,summary:{side,role,selected,count,...(sensitivity?{omissions:omission.folds.length}:{}),unit:"micrometre",mean:sum/count,maximum,worstCellXYZ}};
}
if(typeof module!=="undefined")Object.assign(module.exports,{landmarkCoverage,omissionDeltas});


// Whole-label second moments in relative grid coordinates, including each cell interior.
function candidateShapes(data,dims,spacing,counts,centers){
 if(!(data instanceof Uint8Array)||dims.length!==3||dims.some(n=>!Number.isSafeInteger(n)||n<1)||
    data.length!==dims.reduce((a,b)=>a*b,1)||spacing.length!==3||spacing.some(h=>!Number.isFinite(h)||h<=0))
   throw Error("Invalid shape geometry");
 const [w,h]=dims,plane=w*h;
 const moments=Array.from({length:256},()=>new Float64Array(7));
 for(let i=0;i<data.length;i++){
   const id=data[i];
   if(!id)continue;
   const c=centers[id],m=moments[id];
   const x=(i%w+.5)*spacing[0]-c[0],y=(Math.floor(i/w)%h+.5)*spacing[1]-c[1],
         z=(Math.floor(i/plane)+.5)*spacing[2]-c[2];
   m[0]+=x*x;m[1]+=y*y;m[2]+=z*z;m[3]+=x*y;m[4]+=x*z;m[5]+=y*z;m[6]++;
 }
 return moments.map((m,id)=>{
   const n=m[6];
   if(!id||!n)return null;
   if(n!==counts[id])throw Error("Shape count mismatch");
   const diag=spacing.map((h,i)=>m[i]/n+h*h/12);
   const scale=Math.max(...diag);
   const a=[[diag[0],m[3]/n,m[4]/n],[m[3]/n,diag[1],m[5]/n],[m[4]/n,m[5]/n,diag[2]]];
   for(let iteration=0;iteration<40;iteration++){
     let p=0,q=1;
     for(const j of [0,1])if(Math.abs(a[j][2])>Math.abs(a[p][q])){p=j;q=2}
     if(Math.abs(a[p][q])<=scale*1e-14){
       const lengths=a.map((row,i)=>Math.sqrt(row[i])).sort((x,y)=>y-x);
       if(lengths.some(v=>!Number.isFinite(v)||v<=0))return null;
       return lengths.map(v=>v/lengths[0]);
     }
     const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]);
     const c=Math.cos(angle),s=Math.sin(angle);
     for(const row of a)[row[p],row[q]]=[c*row[p]-s*row[q],s*row[p]+c*row[q]];
     for(let j=0;j<3;j++)[a[p][j],a[q][j]]=[c*a[p][j]-s*a[q][j],s*a[p][j]+c*a[q][j]];
   }
   return null;
 });
}
if(typeof module!=="undefined")module.exports.candidateShapes=candidateShapes;


function gridShapes(data,dims,spacing){
 const counts=new Uint32Array(256);
 for(let i=0;i<data.length;i++)counts[data[i]]++;
 return candidateShapes(data,dims,spacing,counts,centroids(data,dims,spacing,counts));
}

// Sample centers at either parity on each axis. Each retained cell represents twice the original pitch.
function shapeOffsets(data,dims,spacing){
 const [w,h,d]=dims,plane=w*h;
 if(data.length!==plane*d||dims.some(n=>!Number.isInteger(n)||n<2))throw Error("Invalid offset grid");
 return Array.from({length:8},(_,phase)=>{
   const start=dims.map((_,j)=>(phase>>j)&1);
   const size=dims.map((n,j)=>Math.ceil((n-start[j])/2));
   const sampled=new Uint8Array(size[0]*size[1]*size[2]);
   let i=0;
   for(let z=start[2];z<d;z+=2)for(let y=start[1];y<h;y+=2)
     for(let x=start[0];x<w;x+=2)sampled[i++]=data[x+w*y+plane*z];
   return gridShapes(sampled,size,spacing.map(h=>2*h));
 });
}
function shapeRange(original,offsets,smoothed){
 const valid=offsets.filter(Boolean);
 if(!original||valid.length!==8||!smoothed)return {status:"UNKNOWN",available:valid.length,smoothed:!!smoothed};
 const bounds=[1,2].map(i=>{
   const values=[original,...valid,smoothed].map(row=>row[i]);
   return [Math.min(...values),Math.max(...values)];
 });
 return {status:"MEASURED",bounds,available:8,smoothed:true};
}
function shapeOrder(a,b){
 if(a?.status!=="MEASURED"||b?.status!=="MEASURED")return ["unknown","unknown"];
 return a.bounds.map(([lo,hi],i)=>{
   const [left,right]=b.bounds[i];
   return hi+1e-10<left?"A lower":right+1e-10<lo?"B lower":"overlap or tie";
 });
}
if(typeof module!=="undefined")Object.assign(module.exports,{gridShapes,shapeOffsets,shapeRange,shapeOrder});


// Least squares in centered, radius-normalized coordinates. The two directions
// are fitted separately. Reject flat training sets, collapse and reflection.
function landmarkAffine(points,frames){
 const count=points[0].length;
 if(count<4)return {status:"UNKNOWN",reason:"fewer than four training centers"};
 const [x,y]=points.map((set,i)=>set.map(p=>frames[i].normalize(p)));
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
 const r=Array.from({length:3},()=>[0,0,0]),q=[];
 for(let j=0;j<3;j++){
   const column=x.map(row=>row[j]);
   for(let pass=0;pass<2;pass++)for(let i=0;i<j;i++){
     const projection=dot(q[i],column);
     r[i][j]+=projection;
     for(let t=0;t<count;t++)column[t]-=projection*q[i][t];
   }
   r[j][j]=Math.hypot(...column);
   if(!(r[j][j]>1e-8*Math.sqrt(count)))return {status:"UNKNOWN",reason:"training centers nearly coplanar"};
   q.push(column.map(v=>v/r[j][j]));
 }
 const matrix=q.map(axis=>[0,1,2].map(j=>dot(axis,y.map(row=>row[j]))));
 for(let i=2;i>=0;i--)for(let j=0;j<3;j++){
   for(let k=i+1;k<3;k++)matrix[i][j]-=r[i][k]*matrix[k][j];
   matrix[i][j]/=r[i][i];
 }
 const [[a,b,c],[d,e,f],[g,h,i]]=matrix;
 const det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
 if(!Number.isFinite(det)||det<=1e-8*Math.max(1,Math.hypot(...matrix.flat())**3))
   return {status:"UNKNOWN",reason:"reflection or near collapse"};
 return {status:"MEASURED",matrix,hits:0,outside:0};
}

// Compact correction in normalized coordinates. The radial weight (1-r²)²
// on the unit ball has maximum slope 8/(3 sqrt(3)). Bound the sum of
// displacement slopes below one so distinct continuous points stay distinct.
function localLandmarkField(points,[source,target],radius=1){
 if(![.5,1,2].includes(radius))throw Error("Unsupported correction radius");
 const centers=points[0].map(p=>source.normalize(p));
 const residuals=centers.map((p,i)=>{
   const q=target.normalize(points[1][i]);
   return target.rotate(p).map((v,j)=>q[j]-v);
 });
 const slope=8/(3*Math.sqrt(3)*radius)*residuals.reduce((s,r)=>s+Math.hypot(...r),0);
 const gain=slope>0?Math.min(1,.75/slope):1;
 const bound=gain*slope;
 if(!Number.isFinite(bound)||bound>=1)throw Error("Invalid local displacement bound");
 const vectors=residuals.map(r=>r.map(v=>gain*v));
 const correction=(x,y,z,out)=>{
   let dx=0,dy=0,dz=0;
   for(let j=0;j<centers.length;j++){
     const p=centers[j],u=x-p[0],v=y-p[1],w=z-p[2],s=1-(u*u+v*v+w*w)/(radius*radius);
     if(s<=0)continue;
     const r=vectors[j],weight=s*s;
     dx+=weight*r[0];dy+=weight*r[1];dz+=weight*r[2];
   }
   out[0]=dx;out[1]=dy;out[2]=dz;
 };
 return {correction,gain,bound};
}
if(typeof module!=="undefined")module.exports.localLandmarkField=localLandmarkField;

// Each target gets its own similarity fit, trained exclusively on the other labels.
// Count mapped source cell centers in half-open destination cells in each direction.
function heldOutCoverage(volumes,names,trace=false){
 const results=new Map(names.map(name=>[name,{status:"UNKNOWN",training:names.length-1}]));
 if(names.length<4||new Set(names).size!==names.length||volumes.length!==2)return results;
 for(const v of volumes){
   const ids=names.map(name=>v.ids.get(name));
   if(!v.spacing||v.steps.length!==3||v.steps.some(x=>!(x>0&&Number.isFinite(x)))||
      new Set(ids).size!==ids.length||ids.some(i=>!i||!v.counts[i]||!v.centers[i]))return results;
 }
 for(const [direction,[source,target]] of [volumes,[volumes[1],volumes[0]]].entries()){
   const table=new Array(256),[w,h]=source.dims,[W,H,D]=target.dims;
   for(const name of names){
     const training=names.filter(other=>other!==name);
     const points=[source,target].map(v=>training.map(t=>v.centers[v.ids.get(t)]));
     const fit=fitCenters(points);
     if(!fit)continue;
     const [a,b]=fit;
     const matrix=[0,1,2].map(axis=>b.rotate([0,1,2].map(j=>+(axis===j))));
     const record={total:0,hits:0,outside:0,unrotated:0,unrotatedOutside:0};
     const key=direction===0?"forward":"reverse";
     results.get(name)[key]=record;
     const affine=landmarkAffine(points,fit);
     (results.get(name).affine??={})[key]=affine;
     const fields=[.5,1,2].map(radius=>{
       const {correction,gain,bound}=localLandmarkField(points,fit,radius);
       return {correction,record:{radius,gain,bound,hits:0,outside:0}};
     });
     const local=fields[1].record;
     if(trace){
       record.destinations=new Uint32Array(256);
       local.destinations=new Uint32Array(256);
     }
     local.alternatives=[fields[0].record,fields[2].record];
     (results.get(name).local??={})[key]=local;
     table[source.ids.get(name)]={a,b,matrix,record,affine,fields,id:target.ids.get(name)};
   }
   const shift=[0,0,0];
   const [sx,sy,sz]=source.steps,[tx,ty,tz]=target.steps;
   for(let i=0;i<source.raw.length;i++){
     const entry=table[source.raw[i]];
     if(!entry)continue;
     const {a,b,matrix,record:r,id,affine,fields}=entry;
     const x=((i%w+.5)*sx-a.origin[0])/a.length;
     const y=((Math.floor(i/w)%h+.5)*sy-a.origin[1])/a.length;
     const z=((Math.floor(i/(w*h))+.5)*sz-a.origin[2])/a.length;
     r.total++;
     for(const {correction,record:local} of fields){
       correction(x,y,z,shift);
       const X0=Math.floor((b.origin[0]+b.length*(x*matrix[0][0]+y*matrix[1][0]+z*matrix[2][0]+shift[0]))/tx);
       const Y0=Math.floor((b.origin[1]+b.length*(x*matrix[0][1]+y*matrix[1][1]+z*matrix[2][1]+shift[1]))/ty);
       const Z0=Math.floor((b.origin[2]+b.length*(x*matrix[0][2]+y*matrix[1][2]+z*matrix[2][2]+shift[2]))/tz);
       if(!(X0>=0&&X0<W&&Y0>=0&&Y0<H&&Z0>=0&&Z0<D))local.outside++;
       else{
         const label=target.raw[X0+W*(Y0+H*Z0)];
         if(local.destinations)local.destinations[label]++;
         if(label===id)local.hits++;
       }
     }
     for(let rotate=0;rotate<(affine.matrix?3:2);rotate++){
       const m=rotate===2?affine.matrix:matrix;
       const X=Math.floor((b.origin[0]+b.length*(rotate?x*m[0][0]+y*m[1][0]+z*m[2][0]:x))/tx);
       const Y=Math.floor((b.origin[1]+b.length*(rotate?x*m[0][1]+y*m[1][1]+z*m[2][1]:y))/ty);
       const Z=Math.floor((b.origin[2]+b.length*(rotate?x*m[0][2]+y*m[1][2]+z*m[2][2]:z))/tz);
       if(!(X>=0&&X<W&&Y>=0&&Y<H&&Z>=0&&Z<D)){
         if(rotate===2)affine.outside++;else if(rotate)r.outside++;else r.unrotatedOutside++;
       }else{
         const label=target.raw[X+W*(Y+H*Z)];
         if(trace&&rotate===1)r.destinations[label]++;
         if(label===id){
           if(rotate===2)affine.hits++;else if(rotate)r.hits++;else r.unrotated++;
         }
       }
     }
   }
 }
 for(const [name,r] of results){
   if(r.forward&&r.reverse&&r.forward.total===volumes[0].counts[volumes[0].ids.get(name)]&&
      r.reverse.total===volumes[1].counts[volumes[1].ids.get(name)])r.status="MEASURED";
 }
 return results;
}
if(typeof module!=="undefined")module.exports.heldOutCoverage=heldOutCoverage;
"use strict";
// Exact Euclidean search. Prune only boxes farther than the current best.
function nearest(points){
 if(!points.length)throw Error("Empty target");
 function build(a){
   const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
   for(const p of a)for(let i=0;i<3;i++){
     lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);
   }
   if(a.length<=16)return {lo,hi,a};
   const span=hi.map((v,i)=>v-lo[i]),axis=span.indexOf(Math.max(...span));
   a.sort((p,q)=>p[axis]-q[axis]);
   const mid=a.length>>1;
   return {lo,hi,left:build(a.slice(0,mid)),right:build(a.slice(mid))};
 }
 const root=build(points.slice());
 return q=>{
   let best=Infinity;
   function bound(node){
     let d=0;
     for(let i=0;i<3;i++)d+=Math.max(0,node.lo[i]-q[i],q[i]-node.hi[i])**2;
     return d;
   }
   function visit(node){
     if(node.a){
       for(const p of node.a)best=Math.min(best,(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2);
       return;
     }
     const a=bound(node.left),b=bound(node.right);
     if(Math.min(a,b)<best)visit(a<b?node.left:node.right);
     if(Math.max(a,b)<best)visit(a<b?node.right:node.left);
   }
   visit(root);
   if(!Number.isFinite(best))throw Error("Invalid distance");
   return Math.sqrt(best);
 };
}
function collect(v,names){
 const table=[],map=new Map(),[w,h]=v.dims,[x,y,z]=v.steps;
 for(const name of names){
   const id=v.ids.get(name);
   if(!id||!v.counts[id]||table[id])throw Error("Missing or duplicate label");
   table[id]=[];
   map.set(name,table[id]);
 }
 for(let i=0;i<v.raw.length;i++){
   const a=table[v.raw[i]];
   if(a)a.push([(i%w+.5)*x,(Math.floor(i/w)%h+.5)*y,(Math.floor(i/(w*h))+.5)*z]);
 }
 for(const [name,a] of map)if(a.length!==v.counts[v.ids.get(name)])throw Error("Sample mismatch");
 return map;
}
function separation(pair,names,name,source,target){
 if(names.length<4||!names.includes(name)||new Set(names).size!==names.length)return null;
 const points=pair.map(v=>names.filter(n=>n!==name).map(n=>v.centers[v.ids.get(n)]));
 const fit=fitCenters(points);
 if(!fit||!source.length||!target.length)return null;
 const [a,b]=fit,find=nearest(target),unit=Math.hypot(...pair[1].steps);
 const {correction}=localLandmarkField(points,fit);
 const shift=[0,0,0],samples=[[],[]];
 for(const p of source){
   const normalized=a.normalize(p),rotated=b.rotate(normalized);
   correction(...normalized,shift);
   for(let k=0;k<2;k++){
     const q=rotated.map((x,i)=>b.origin[i]+b.length*(x+k*shift[i]));
     samples[k].push(find(q)/unit);
   }
 }
 return samples.map(s=>{
   s.sort((x,y)=>x-y);
   return [s.length,s.filter(x=>x<=1).length,s[Math.ceil(s.length*.5)-1],s[Math.ceil(s.length*.95)-1]];
 });
}
if(typeof module!=="undefined")Object.assign(module.exports,{nearest,collect,separation});

// Reflection is a diagnostic only. It never changes the displayed frames.
function handedness(pair){
 if(pair.length!==2||pair[0].length<5||pair[0].length!==pair[1].length||
    pair.some(points=>points.some(p=>!p||p.length!==3||!p.every(Number.isFinite))))return null;
 const mirror=[pair[0].map(([x,y,z])=>[-x,y,z]),pair[1]];
 const errors=[];
 for(let k=0;k<pair[0].length;k++){
   const row=[];
   for(const points of [pair,mirror]){
     const fold=fitCenters(points.map(ps=>ps.filter((_,i)=>i!==k)));
     if(!fold)return null;
     const p=fold[1].rotate(fold[0].normalize(points[0][k]));
     const q=fold[1].normalize(points[1][k]);
     row.push(Math.hypot(...p.map((v,j)=>v-q[j])));
   }
   errors.push(row);
 }
 const scores=[0,1].map(i=>Math.sqrt(errors.reduce((s,r)=>s+r[i]**2,0)/errors.length));
 if(!scores.every(Number.isFinite))return null;
 return {errors,scores};
}
if(typeof module!=="undefined")module.exports.handedness=handedness;
