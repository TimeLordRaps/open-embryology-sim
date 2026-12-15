"use strict";
// One vertex per mixed cube, joined across sign-changing lattice edges.
function tissueMesh(grid,target,step){
 const {dims:[w,h,d],values,stride,origin}=grid;
 if(!target||values.length!==w*h*d)throw Error("Invalid display lattice");
 const W=w+2,A=W*(h+2),ids=new Uint8Array(A*(d+2));
 const offsets=[1,W,A],vertices=[],triangles=[],index=new Int32Array(ids.length);
 for(let z=0;z<d;z++)for(let y=0;y<h;y++){
   const j=(z+1)*A+(y+1)*W+1;
   for(let x=0;x<w;x++)ids[j+x]=Number(values[(z*h+y)*w+x]===target);
 }
 const corners=[0,1,W,W+1,A,A+1,A+W,A+W+1];
 for(let z=0;z<=d;z++)for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
   const j=z*A+y*W+x;
   let mask=0;
   for(let k=0;k<8;k++)mask|=ids[j+corners[k]]<<k;
   if(!mask||mask===255)continue;
   if(vertices.length>=350000)throw Error("Display mesh exceeds budget");
   const sum=[0,0,0];let n=0;
   for(let k=0;k<8;k++)for(let axis=0;axis<3;axis++){
     const bit=1<<axis;
     if(k&bit||!(((mask>>k)^(mask>>(k|bit)))&1))continue;
     n++;
     for(let t=0;t<3;t++)sum[t]+=t===axis?.5:(k>>t)&1;
   }
   index[j]=vertices.length+1;
   vertices.push([x,y,z].map((v,t)=>(origin[t]+(v-1+sum[t]/n)*stride[t])*step[t]));
   for(let t=0;t<3;t++){
     if(ids[j]===ids[j+offsets[t]])continue;
     const a=offsets[(t+1)%3],b=offsets[(t+2)%3];
     const p=index[j]-1,q=index[j-a]-1,r=index[j-a-b]-1,s=index[j-b]-1;
     if(Math.min(q,r,s)<0)throw Error("Missing surface neighbour");
     if(ids[j])triangles.push(p,q,r,p,r,s);else triangles.push(p,s,r,p,r,q);
   }
 }
 return measuredMesh(vertices,triangles);
}
// Only use this route when the decoder retained every exposed face.
function sourceRectangles(surface,model){
 const [w,h]=model.dims,rects=[],last=new Map();
 let covered=0;
 for(const packed of surface.runs){
   const face=Math.floor(packed/4096),n=packed%4096+1,p=Math.floor(face/6);
   const axis=Math.floor(face%6/2),row=axis===1?w*h:w;
   if(p%w+n>w||(!axis&&n!==1))throw Error("Invalid face span");
   const key=(face%6+6*(axis===1?p%(w*h):p%w+w*Math.floor(p/(w*h))))*4096+n-1;
   const prev=last.get(key);
   if(prev&&prev.face+6*row*prev.height===face)prev.height++;
   else{
     const rect={face,n,height:1};
     last.set(key,rect);rects.push(rect);
     if(rects.length>260000)return null;
   }
   covered+=n;
 }
 if(covered!==surface.n)throw Error("Incomplete face spans");
 return rects;
}
function sourceCellMesh(surface,model,rects=null){
 if(!surface.n||(!rects&&surface.n!==surface.faces.length))throw Error("Incomplete source boundary");
 const position=typeof module!=="undefined"?require("./sequence_surface").facePosition:facePosition;
 const vertices=[],triangles=[],corners=new Map();
 for(const {face,n,height} of rects||Array.from(surface.faces,face=>({face,n:1,height:1}))){
   const size=[n,height,1];
   const centre=position(face,model),axis=Math.floor(face%6/2);
   if(axis===1){size[1]=1;size[2]=height}
   for(let k=0;k<3;k++)centre[k]+=(size[k]-1)*model.step[k]/2;
   const u=(axis+1)%3,v=(axis+2)%3,ids=[];
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     const q=centre.slice();
     q[u]+=x*size[u]*model.step[u]/2;q[v]+=y*size[v]*model.step[v]/2;
     const key=Math.round(q[0]/model.step[0]+.5)+4097*(Math.round(q[1]/model.step[1]+.5)+4097*Math.round(q[2]/model.step[2]+.5));
     if(!corners.has(key)){
       if(vertices.length>=350000)return null;
       corners.set(key,vertices.length);vertices.push(q);
     }
     ids.push(corners.get(key));
   }
   const [a,b,c,d]=ids;
   if(face%2)triangles.push(a,b,c,a,c,d);
   else triangles.push(a,d,c,a,c,b);
 }
 return measuredMesh(vertices,triangles);
}
function measuredMesh(vertices,triangles){
 // Signed tetrahedra relative to a nearby origin reduce cancellation.
 let volume=0;
 if(vertices.length){
   const [x,y,z]=vertices[0];
   for(let i=0;i<triangles.length;i+=3){
     const a=vertices[triangles[i]],b=vertices[triangles[i+1]],c=vertices[triangles[i+2]];
     volume+=(a[0]-x)*((b[1]-y)*(c[2]-z)-(b[2]-z)*(c[1]-y))
            +(a[1]-y)*((b[2]-z)*(c[0]-x)-(b[0]-x)*(c[2]-z))
            +(a[2]-z)*((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x));
   }
 }
 return {vertices,triangles,volume:volume/6};
}
function meshVolumeDelta(mesh,count,step){
 const source=count*step[0]*step[1]*step[2];
 if(!(source>0&&mesh.volume>0&&Number.isFinite(source)&&Number.isFinite(mesh.volume)))return "UNKNOWN";
 return (100*(mesh.volume/source-1)).toFixed(2)+"%";
}
// Retain only packed runs. Check the signed enclosed cell count independently
// along each axis by summing outward face coordinates times face area.
function runSurface(surface,model,samples){
 const [w,h]=model.dims,flux=[0,0,0],missing=new Set(samples);
 let count=0;
 for(const packed of surface.runs){
   const face=Math.floor(packed/4096),n=packed%4096+1,p=Math.floor(face/6);
   const axis=Math.floor(face%6/2),sign=face%2;
   if(p%w+n>w||(!axis&&n!==1)||p>=w*h*model.dims[2])throw Error("Invalid face run");
   const q=axis===0?p%w:axis===1?Math.floor(p/w)%h:Math.floor(p/(w*h));
   flux[axis]+=(sign?1:-1)*(q+sign)*n;
   count+=n;
   for(let i=0;i<n;i++)missing.delete(face+6*i);
 }
 if(missing.size||count!==surface.n||flux.some(v=>v!==flux[0]||v<=0))throw Error("Inconsistent source runs");
 return {runs:surface.runs,model,volume:model.step.reduce((v,x)=>v*x,flux[0]),checked:samples.length};
}
function shadeTissue(ctx,mesh,project,cut,opacity){
 const W=ctx.canvas.width,H=ctx.canvas.height,depth=new Float32Array(W*H).fill(-Infinity);
 function raster(a,b,c){

   const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],det=ux*vy-uy*vx;
   if(Math.abs(det)<1e-9)return;
   const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(W-1,Math.floor(Math.max(a[0],b[0],c[0])));
   const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(H-1,Math.floor(Math.max(a[1],b[1],c[1])));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const u=((x-a[0])*vy-(y-a[1])*vx)/det,v=((y-a[1])*ux-(x-a[0])*uy)/det,t=1-u-v;
     if(Math.min(t,u,v)<-1e-8||a[3]+u*(b[3]-a[3])+v*(c[3]-a[3])>cut+1e-9)continue;
     const k=y*W+x;
     depth[k]=Math.max(depth[k],t*a[2]+u*b[2]+v*c[2]);
   }
 }
 if(mesh.runs){
   const {dims:[w,h],step}=mesh.model;
   // The viewer projection is affine. Project basis vectors once per frame.
   const o=project([0,0,0]),basis=step.map((s,k)=>project(step.map((_,j)=>j===k?s:0)).map((v,i)=>v-o[i]));
   const a=[],b=[],c=[],d=[];
   for(const packed of mesh.runs){
     const face=Math.floor(packed/4096),n=packed%4096+1,p=Math.floor(face/6);
     const axis=Math.floor(face%6/2),side=face%2;
     const x=p%w-.5+(axis===0?side:0),y=Math.floor(p/w)%h-.5+(axis===1?side:0),z=Math.floor(p/(w*h))-.5+(axis===2?side:0);
     if(z>cut)continue;
     const u=basis[axis===0?1:0],v=basis[axis===2?1:2];
     for(let k=0;k<4;k++){
       a[k]=o[k]+basis[0][k]*x+basis[1][k]*y+basis[2][k]*z;
       b[k]=a[k]+u[k]*n;d[k]=a[k]+v[k];c[k]=b[k]+v[k];
     }
     raster(a,b,c);raster(a,c,d);
   }
 }else{
   const points=mesh.vertices.map(project),ids=mesh.triangles;
   for(let j=0;j<ids.length;j+=3)raster(points[ids[j]],points[ids[j+1]],points[ids[j+2]]);
 }
 const image=ctx.createImageData(W,H),pixels=image.data;
 let visible=0;
 for(let k=0;k<depth.length;k++){
   const z=depth[k];if(!Number.isFinite(z))continue;
   visible++;
   const slope=i=>Math.max(-5,Math.min(5,(depth[i]-z)||0));
   const x=(slope(k-2)-slope(k+2))/4,y=(slope(k-W*2)-slope(k+W*2))/4;
   const norm=Math.hypot(x,y,1),light=Math.max(0,(.77-.42*x-.48*y)/norm);
   const rim=(1-1/norm)**3,s=.25+.8*light,shine=65*light**10+38*rim;
   pixels[4*k]=40*s+shine;pixels[4*k+1]=183*s+shine;pixels[4*k+2]=176*s+shine;pixels[4*k+3]=opacity*255;
 }
 ctx.putImageData(image,0,0);return visible;
}
if(typeof module!=="undefined")module.exports={runSurface,sourceRectangles,sourceCellMesh,tissueMesh,shadeTissue,meshVolumeDelta};
function triangleGapSquared(p,a,b,c){
 const sub=(u,v)=>[u[0]-v[0],u[1]-v[1],u[2]-v[2]];
 const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
 const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a);
 const u=dot(ab,ab),v=dot(ac,ac),w=dot(ab,ac),d=dot(ap,ab),e=dot(ap,ac);
 const det=u*v-w*w,s=d*v-e*w,t=e*u-d*w;
 function residual(x,y){
   const r=ap.map((q,k)=>q-x*ab[k]-y*ac[k]);
   return dot(r,r);
 }
 if(det>0&&s>=0&&t>=0&&s+t<=det)return residual(s/det,t/det);
 const clamp=x=>Math.max(0,Math.min(1,x));
 const h=clamp(dot(sub(p,b),sub(c,b))/(dot(sub(c,b),sub(c,b))||1));
 return Math.min(residual(clamp(d/(u||1)),0),residual(0,clamp(e/(v||1))),residual(1-h,h));
}
function meshBoundaryAudit({vertices,triangles},samples){
 if(!triangles.length||!samples.length)throw Error("Missing boundary");
 // Preserve spatial locality of the mesh generator's plane order.
 function build(lo,hi){
   const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
   let left,right;
   if(hi-lo>24){
     const mid=lo+3*Math.floor((hi-lo)/6);
     left=build(lo,mid);right=build(mid,hi);
     for(let k=0;k<3;k++){
       min[k]=Math.min(left.min[k],right.min[k]);
       max[k]=Math.max(left.max[k],right.max[k]);
     }
   }else for(let i=lo;i<hi;i++){
     const p=vertices[triangles[i]];
     for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])}
   }
   return {lo,hi,min,max,left,right};
 }
 const root=build(0,triangles.length);
 const gaps=samples.map(p=>{
   let best=Infinity;
   function bound(node){
     let sum=0;
     for(let k=0;k<3;k++)sum+=Math.max(0,node.min[k]-p[k],p[k]-node.max[k])**2;
     return sum;
   }
   function visit({lo,hi,left,right}){
     if(left){
       let a=bound(left),b=bound(right);
       if(a>b){[left,right]=[right,left];[a,b]=[b,a]}
       if(a<best)visit(left);
       if(b<best)visit(right);
     }else for(let i=lo;i<hi;i+=3){
       best=Math.min(best,triangleGapSquared(p,vertices[triangles[i]],vertices[triangles[i+1]],vertices[triangles[i+2]]));
     }
   }
   visit(root);
   return Math.sqrt(best);
 }).sort((a,b)=>a-b);
 if(!Number.isFinite(gaps.at(-1)))throw Error("Invalid distance");
 return {count:gaps.length,median:gaps[Math.ceil(.5*gaps.length)-1],upper:gaps[Math.ceil(.95*gaps.length)-1],max:gaps.at(-1)};
}
if(typeof module!=="undefined")Object.assign(module.exports,{meshBoundaryAudit,triangleGapSquared});
