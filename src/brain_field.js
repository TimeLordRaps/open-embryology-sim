"use strict";
// Inverse residual in target grid coordinates. All 84 companion centres
// participate in this fit. Scores on these atlas pairs are descriptive.
function residualGrid(points,spacing){
 if(!points.length||!Number.isFinite(spacing)||spacing<=0)return null;
 // A 12 x 16 x 14 block lattice over the grid read from the label map header (brain_grid.js).
 const nodes=[],maxima=[0,0,0],[X,Y,Z]=brainGrid().dims.map(n=>n-1);
 for(let z=0;z<=14;z++)for(let y=0;y<=16;y++)for(let x=0;x<=12;x++){
   const p=[X*x/12,Y*y/16,Z*z/14];
   const interior=x&&y&&z&&x<12&&y<16&&z<14;
   const q=interior?localAtlasPrediction({code:-1,moved:p},points,spacing,0):null;
   const d=q?q.map((v,k)=>v-p[k]):[0,0,0];
   if(!d.every(Number.isFinite))return null;
   const i=nodes.length;
   nodes.push(d);
   for(const [k,t,stride,h] of [[0,x,1,X/12],[1,y,13,Y/16],[2,z,221,Z/14]]){
     if(!t)continue;
     const prev=nodes[i-stride];
     maxima[k]=Math.max(maxima[k],Math.hypot(...d.map((v,j)=>v-prev[j]))/h);
   }
 }
 // Each derivative column is a convex combination of parallel edge slopes.
 // Bound its matrix norm by the root sum of squared column bounds.
 const raw=Math.hypot(...maxima),gain=raw>.45?.45/raw:1;
 return {nodes:nodes.map(d=>d.map(v=>v*gain)),bound:raw*gain,gain};
}
function sampleResidual(grid,volume,factor=1){
 if(!Number.isFinite(factor)||factor<1)throw RangeError("Invalid expansion");
 // Compose both inverse maps before rounding so small shifts survive.
 const sample=(v,centre)=>Math.round(factor===1?v:centre+(v-centre)/factor);
 const {nodes}=grid,out=new volume.constructor(volume.length),{width,height,depth,size}=brainGrid();
 if(volume.length!==size||!(grid.bound<1))throw RangeError("Unsafe residual grid");
 const line=Array.from({length:13},()=>new Float64Array(3));
 const [cx,cy,cz]=[width-1,height-1,depth-1].map(n=>n/2);
 for(let z=0,i=0;z<depth;z++)for(let y=0;y<height;y++){
   const v=y*16/(height-1),w=z*14/(depth-1),b=Math.min(15,Math.floor(v)),c=Math.min(13,Math.floor(w));
   const fy=v-b,fz=w-c;
   for(let j=0;j<13;j++){
     const n=j+13*b+221*c;
     for(let k=0;k<3;k++){
       line[j][k]=(1-fz)*((1-fy)*nodes[n][k]+fy*nodes[n+13][k])+
         fz*((1-fy)*nodes[n+221][k]+fy*nodes[n+234][k]);
     }
   }
   for(let x=0;x<width;x++,i++){
     const u=x*12/(width-1),a=Math.min(11,Math.floor(u)),f=u-a,l=line[a],r=line[a+1];
     const X=sample(x+(1-f)*l[0]+f*r[0],cx),Y=sample(y+(1-f)*l[1]+f*r[1],cy),Z=sample(z+(1-f)*l[2]+f*r[2],cz);
     if(!(X>=0&&X<width&&Y>=0&&Y<height&&Z>=0&&Z<depth))throw RangeError("Residual outside grid");
     out[i]=volume[X+width*(Y+height*Z)];
   }
 }
 return out;
}
function fitBrainResidual(a,b,from,to,spacing,volume){
 const points=[];
 for(let code=1;code<=87;code++){
   if(code>=83&&code<=85)continue;
   if(!a[code]||!b[code])return null;
   points.push({code,moved:b[code],target:mapAtlasPoint(a[code],from,to)});
 }
 const grid=residualGrid(points,spacing);
 return grid&&{grid,bound:grid.bound,gain:grid.gain,data:sampleResidual(grid,volume)};
}
