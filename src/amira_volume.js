"use strict";
// Label lattice with optional separately framed probability bytes, capped before allocating decoded samples.
function decodeAmira(bytes){
 const fail=()=>{throw Error("Unsupported Amira label volume")};
 const text=new TextDecoder("latin1").decode(bytes.subarray(0,1048576));
 const marker="\n# Data section follows\n@1\n",split=text.indexOf(marker);
 if(split<0||!text.startsWith("# AmiraMesh BINARY-LITTLE-ENDIAN 2.1\n"))fail();
 const header=text.slice(0,split);
 const lattice=header.match(/^define Lattice (\d+) (\d+) (\d+)$/m);
 const size=header.match(/Lattice \{ byte Labels \} @1\(HxByteRLE,(\d+)\)(?:\nLattice \{ byte Probability \} @2\(HxByteRLE,(\d+)\))?\s*$/);
 if(!lattice||!size||!header.includes('CoordType "uniform"'))fail();
 const dims=lattice.slice(1).map(Number),total=dims.reduce((a,b)=>a*b);
 if(dims.some(n=>n<2||n>4096)||total>96*1024**2)fail();
 let i=split+marker.length,j=0;
 const end=i+Number(size[1]);
 if(bytes[end]!==10||bytes[end-1]!==0)fail();
 if(size[2]){
   // Check framing only. Probability bytes are not used as observations.
   const tail=end+4+Number(size[2]);
   if(bytes[end+1]!==64||bytes[end+2]!==50||bytes[end+3]!==10||
      tail+1!==bytes.length||bytes[tail-1]!==0||bytes[tail]!==10)fail();
 }else if(end+1!==bytes.length)fail();
 const values=new Uint8Array(total);
 while(i<end-1){
   const flag=bytes[i++],n=flag&127;
   if(!n||j+n>total)fail();
   if(flag&128){
     if(i+n>end-1)fail();
     values.set(bytes.subarray(i,i+n),j);
     i+=n;
   }else{
     if(i>=end-1)fail();
     values.fill(bytes[i++],j,j+n);
   }
   j+=n;
 }
 if(j!==total)fail();
 const declared=new Map(),ordered=new Map(),ambiguous=new Set();
 const materials=header.split("    Materials {\n")[1]?.split("\n    }")[0]||"";
 for(const match of materials.matchAll(/^        ([^{}\n]{1,160}) \{\n([^{}]*)\}/gm)){
   const name=match[1].trim();
   ordered.set(ordered.size,name);
   const ids=[...match[2].matchAll(/^ +Id (\d+),?$/gm)];
   if(ids.length!==1)continue;
   const key=Number(ids[0][1]);
   if(declared.has(key))ambiguous.add(key);
   declared.set(key,name);
 }
 for(const key of ambiguous)declared.delete(key);
 const used=new Uint8Array(256);
 for(let k=0;k<values.length;k++)used[values[k]]=1;
 const occupied=Array.from(used.keys()).filter(k=>used[k]);
 const missing=occupied.filter(k=>k!==0&&!declared.has(k));
 const unused=[...declared.keys()].filter(k=>!used[k]);
 const orderPossible=ordered.size===occupied.length&&occupied.every((k,i)=>k===i)&&
   ordered.size===(materials.match(/\{/g)||[]).length;
 const conflict=missing.length>0||ambiguous.size>0;
 const mapping={conflict,missing,unused,orderPossible,duplicates:[...ambiguous]};
 const names=conflict?new Map():declared;
 const bounds=header.match(/^ +BoundingBox ([0-9eE.+\- ]+),$/m);
 const box=bounds?.[1].trim().split(/ +/).map(Number);
 const steps=dims.map((n,i)=>(box?.[2*i+1]-box?.[2*i])/(n-1));
 const spacing=box?.length===6&&steps.every(v=>v>0&&Number.isFinite(v))&&Math.max(...steps)/Math.min(...steps)<1000?
   steps.map(v=>v/steps[0]):null;
 return {dims,values,names,declared,ordered,mapping,spacing,bounds:spacing?box:null,ignoredProbability:!!size[2]};
}
if(typeof module!=="undefined")module.exports={decodeAmira};

// Restricted to one reviewed plain uniform lattice. No transform interpretation.
async function readGrey836(file,labels){
 // Only the pinned file is accepted (SHA-256 below); this bound only stops very large files before reading.
 if(file.size>64*1024**2)throw Error("Unexpected grayscale file size.");
 const raw=new Uint8Array(await file.arrayBuffer());
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw)),n=>n.toString(16).padStart(2,"0")).join("");
 if(hash!=="496f5862b876fc7e44bd89cfcf3af168d9544003e2f67a0a55fa980b7baf60bd")
   throw Error("Grayscale fingerprint mismatch.");
 const marker="\n# Data section follows\n@1\n";
 const header=new TextDecoder("latin1").decode(raw.subarray(0,512));
 const end=header.indexOf(marker),start=end+marker.length;
 if(end<0||!header.includes("define Lattice "+labels.dims.join(" ")+"\n")||
    !header.includes("BoundingBox "+labels.bounds.join(" ")+",")||
    !/Lattice \{ byte Data \} @1\(HxZip,\d+\)/.test(header)||
    start+Number(header.match(/Lattice \{ byte Data \} @1\(HxZip,(\d+)\)/)[1])+1!==raw.length||raw.at(-1)!==10)throw Error("Grayscale grid mismatch.");
 const stream=new Blob([raw.subarray(start,-1)]).stream().pipeThrough(new DecompressionStream("deflate"));
 const reader=stream.getReader(),samples=new Uint8Array(labels.values.length);
 let offset=0;
 while(true){
   const {value,done}=await reader.read();
   if(done)break;
   if(offset+value.length>samples.length){await reader.cancel();throw Error("Unexpected grayscale length.")}
   samples.set(value,offset);offset+=value.length;
 }
 if(offset!==samples.length)throw Error("Incomplete grayscale volume.");
 return {samples,hash};
}
