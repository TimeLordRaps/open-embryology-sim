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
// Frame of the pinned stage 18 label file: grid size and data length come from the file's own
// header (they are values of an atlas file whose licence is not cleared, so they are not written
// here); the SHA-256 pin fixes the whole file, header included.
function stage18Frame(bytes){
 const hash=b=>require("node:crypto").createHash("sha256").update(b).digest("hex");
 if(hash(bytes)!=="e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563")throw Error("Unexpected source");
 const marker=Buffer.from("\n# Data section follows\n@1\n");
 const start=bytes.indexOf(marker)+marker.length;
 const header=start<marker.length?"":bytes.subarray(0,start).toString("latin1");
 const lattice=header.match(/^define Lattice (\d+) (\d+) (\d+)$/m);
 const size=header.match(/Lattice \{ byte Labels \} @1\(HxByteRLE,(\d+)\)\s*\n# Data section follows/);
 if(!lattice||!size||bytes.length!==start+Number(size[1])+1||bytes.at(-1)!==10)throw Error("Invalid framing");
 return {dims:lattice.slice(1).map(Number),start};
}
function stage18(bytes,visit){
 const {dims:[w,h,d],start}=stage18Frame(bytes);
 slices(bytes.subarray(start,-1),w*h,d,visit);
 return [w,h,d];
}
if(typeof module!=="undefined")module.exports={slices,stage18,stage18Frame};
if(typeof require!=="undefined"&&require.main===module){
 const hashes=[];
 stage18(require("node:fs").readFileSync(0),plane=>hashes.push(require("node:crypto").createHash("sha256").update(plane).digest("hex")));
 console.log(hashes.join("\n"));
}
