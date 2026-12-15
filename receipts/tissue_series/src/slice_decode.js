"use strict";
// Reuses a single plane. Consumers must copy if keeping a slice.
function slices(data,area,depth,visit){
 if(!Number.isInteger(area)||area<1||area>4096**2||
    !Number.isInteger(depth)||depth<1||area*depth>2**31)throw RangeError("Invalid geometry");
 const plane=new Uint8Array(area);
 let pos=0,z=0,i=0;
 while(i<data.length-1){
   const flag=data[i++],literal=flag&128;
   let left=flag&127;
   if(!left||i+(literal?left:1)>data.length-1)throw Error("Invalid run");
   const value=literal?0:data[i++];
   while(left){
     if(z>=depth)throw Error("Overflow");
     const n=Math.min(area-pos,left);
     if(literal){
       plane.set(data.subarray(i,i+n),pos);
       i+=n;
     }else plane.fill(value,pos,pos+n);
     pos+=n;
     left-=n;
     if(pos===area){
       visit(plane,z++);
       pos=0;
     }
   }
 }
 if(data[i]!==0||pos||z!==depth)throw Error("Incomplete stream");
}
function stage18(bytes,visit){
 const hash=b=>require("node:crypto").createHash("sha256").update(b).digest("hex");
 if(hash(bytes)!=="e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563")throw Error("Unexpected source");
 const marker=Buffer.from("\n# Data section follows\n@1\n");
 const start=bytes.indexOf(marker)+marker.length;
 if(start<marker.length||bytes.length!==start+37214824+1||bytes.at(-1)!==10)throw Error("Invalid framing");
 slices(bytes.subarray(start,-1),972*1636,956,visit);
}
if(typeof module!=="undefined")module.exports={slices,stage18};
if(typeof require!=="undefined"&&require.main===module){
 const hashes=[];
 stage18(require("node:fs").readFileSync(0),plane=>hashes.push(require("node:crypto").createHash("sha256").update(plane).digest("hex")));
 console.log(hashes.join("\n"));
}
