"use strict";
// Stream one axial plane at a time. Store selected horizontal spans as (start,length).
function indexSections(data,dims,entries,decode){
 const [w,h,d]=dims, byCode=Array(256).fill(null), result={};
 let bytes=0;
 for(const [id,item] of Object.entries(entries)){
   const code=Number(id);
   if(!Number.isInteger(code)||code<1||code>255||![0,1,2].includes(item.axis))throw Error("Invalid label");
   byCode[code]=result[id]={axis:item.axis,profile:new Int32Array(dims[item.axis]),blocks:[],used:0};
 }
 // The decoder reuses its plane. Keep two copies and visit only indexed runs.
 const area=w*h,seen=new Uint32Array(256);
 let back=new Uint8Array(area),current=new Uint8Array(area);
 // Bit 1 marks within-plane exposure, bit 2 marks through-plane exposure.
 const flags=Array.from({length:3},()=>new Uint8Array(area));
 const targets=Object.values(result);
 function expand(z,hasNext){
   const here=flags[z%3],before=flags[(z+2)%3],after=flags[(z+1)%3];
   for(const r of targets){
     const layers=r.layers;
     while(r.second<r.cursor){
       const block=r.blocks[r.second>>>16],j=r.second%65536;
       const start=block[j]-z*area;
       if(start>=area)break;
       const end=start+block[j+1];
       r.second+=2;
       for(let i=start;i<end;i++){
         const self=here[i];
         // If a direction is unexposed, its immediate neighbours share the label.
         const plane=(i%w?here[i-1]:0)|(i%w<w-1?here[i+1]:0)|
           (i>=w?here[i-w]:0)|(i<area-w?here[i+w]:0);
         const depth=(z?before[i]:0)|(hasNext?after[i]:0);
         if(self||(plane&1))r.twoPlaneOrOneDepth++;
         if(self|plane|depth)layers.all[1]++;
         if((self|plane)&1)layers.inPlane[1]++;
         if((self|depth)&2)layers.throughPlane[1]++;
       }
     }
   }
 }
 for(const r of targets){
   r.faces={};
   r.boundary={exposed:0,multiple:0,interfaces:{}};
   r.twoPlaneOrOneDepth=0;
   r.layers={all:[0,0],inPlane:[0,0],throughPlane:[0,0]};
   r.second=r.cursor=0;
 }
 function measure(z,next){
   const marked=flags[z%3];
   marked.fill(0);
   for(const r of targets){
     const b=r.boundary;
     while(r.cursor<r.used){
       const block=r.blocks[r.cursor>>>16],j=r.cursor%65536;
       const start=block[j]-z*area;
       if(start>=area)break;
       const end=start+block[j+1];
       r.cursor+=2;
       for(let i=start;i<end;i++){
         const code=current[i],stamp=z*area+i+1;
         let distinct=0,mask=0;
         for(let side=0;side<6;side++){
           let other;
           switch(side){
             case 0: if(i%w===0)continue;other=current[i-1];break;
             case 1: if(i%w===w-1)continue;other=current[i+1];break;
             case 2: if(i<w)continue;other=current[i-w];break;
             case 3: if(i>=area-w)continue;other=current[i+w];break;
             case 4: if(!z)continue;other=back[i];break;
             case 5: if(!next)continue;other=next[i];break;
           }
           if(other===code)continue;
           // Repeated contacts contribute area even when the cell is counted once.
           (r.faces[other]??=[0,0,0])[side>>1]++;
           mask|=side<4?1:2;
           if(seen[other]===stamp)continue;
           seen[other]=stamp;
           distinct++;
           b.interfaces[other]=(b.interfaces[other]||0)+1;
         }
         marked[i]=mask;
         if(mask&1)r.layers.inPlane[0]++;
         if(mask&2)r.layers.throughPlane[0]++;
         if(distinct)b.exposed++;
         if(distinct>1)b.multiple++;
       }
     }
   }
 }
 decode(data,w*h,d,(plane,z)=>{
   if(z)measure(z-1,plane);
   if(z>=2)expand(z-2,true);
   const spare=back;back=current;current=spare;
   current.set(plane);
   for(let y=0;y<h;y++){
     const end=(y+1)*w;
     for(let i=y*w;i<end;){
       const code=plane[i],r=byCode[code];
       if(!r){i++;continue}
       const start=i++;
       while(i<end&&plane[i]===code)i++;
       const n=i-start,x=start-y*w;
       if(r.used%65536===0){
         bytes+=262144;
         if(bytes>96*1024*1024)throw Error("Index limit exceeded");
         r.blocks.push(new Uint32Array(65536));
       }
       const block=r.blocks[r.blocks.length-1];
       block[r.used++%65536]=start+z*w*h;
       block[r.used++%65536]=n;
       if(r.axis===0){
         r.profile[x]++;
         if(x+n<w)r.profile[x+n]--;
       }else r.profile[r.axis===1?y:z]+=n;
     }
   }
 });
 measure(d-1,null);
 if(d>1)expand(d-2,true);
 expand(d-1,false);
 for(const r of targets){
   if(r.second!==r.used)throw Error("Incomplete layer traversal");
   r.layers.all[0]=r.boundary.exposed;
   delete r.second;
   delete r.cursor;
   if(!r.used)throw Error("Missing label");
   if(!r.axis)for(let i=1;i<w;i++)r.profile[i]+=r.profile[i-1];
 }
 return {result,bytes};
}
function indexedMask(record,dims,axis,index){
 if(record.axis!==axis||!Number.isInteger(index)||index<0||index>=dims[axis])throw Error("Invalid section");
 const [w,h,d]=dims,cols=axis===0?h:w,rows=axis===2?h:d;
 const width=Math.min(384,cols),height=Math.min(384,rows);
 const pixels=new Uint8Array(width*height);
 let cells=0;
 for(let j=0;j<record.used;j+=2){
   const block=record.blocks[j>>>16],start=block[j%65536],n=block[j%65536+1];
   const x=start%w,y=Math.floor(start/w)%h,z=Math.floor(start/(w*h));
   if(axis===0?(index<x||index>=x+n):(axis===1?y:z)!==index)continue;
   const left=axis===0?y:x,size=axis===0?1:n;
   const row=Math.floor((axis===2?y:z)*height/rows)*width;
   pixels.fill(1,row+Math.floor(left*width/cols),row+Math.floor((left+size-1)*width/cols)+1);
   cells+=size;
 }
 if(cells!==record.profile[index])throw Error("Section count disagreement");
 return {cells,width,height,pixels};
}
// Exact only when the cutoff includes all two-step planar offsets but
// excludes three planar steps, two depth steps and mixed depth paths.
function middleDistance(record,pitch,cutoff){
 if(!Array.isArray(pitch)||pitch.length!==3||!pitch.every(v=>Number.isFinite(v)&&v>0)||
    !Number.isFinite(cutoff)||cutoff<=0)return null;
 const [x,y,z]=pitch,small=Math.min(x,y);
 if(cutoff<2*Math.max(x,y)||cutoff>=Math.min(3*small,2*z,z+small))return null;
 return z<=cutoff?record.twoPlaneOrOneDepth:record.layers.inPlane[1];
}
function middlePayload(bytes){
 const marker="\n# Data section follows\n@1\n";
 const header=new TextDecoder("latin1").decode(bytes.subarray(0,262144));
 const start=header.indexOf(marker)+marker.length;
 if(start<marker.length||bytes.length!==start+37214825||bytes.at(-1)!==10)throw Error("Invalid framing");
 return bytes.subarray(start,-1);
}
if(typeof module!=="undefined")module.exports={middleDistance,indexSections,indexedMask,middlePayload};
