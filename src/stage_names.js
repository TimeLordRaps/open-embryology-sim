"use strict";
// Caller verifies the source fingerprint before passing the original header.
// Keep unused material positions so that later codes never shift.
function stageNames(raw,hash,lookup,occupied){
 const text=new TextDecoder("latin1").decode(new Uint8Array(raw,0,Math.min(raw.byteLength,262144)));
 const block=text.split("# Data section follows",1)[0].split("    Materials {\n")[1]?.split("\n    }")[0];
 if(!block)return new Map();
 const names=Array.from(block.matchAll(/^        ([^{}\n]+) \{\n/gm),m=>m[1]);
 if(names.length!==(block.match(/\{/g)||[]).length||!Array.isArray(occupied))return new Map();
 const orderPossible=names.length===occupied.length&&occupied.every((k,i)=>k===i);
 const ordered=new Map(names.map((name,i)=>[i,name]));
 let candidates;
 if(hash==="e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563"){
   if(names.length!==98||occupied.length!==97||!occupied.every((k,i)=>k===(i<95?i:i+1)))return new Map();
   // atlas_6524.py, palette fingerprint bef8a40eeddfe7fd0cf19a19ff2eb2c30e9c4634d7514e295ee72d24c7d2b1e0.
   // The code list is derived from the de Bakker atlas and not redistributed (licence not cleared):
   // data/derived/atlas_codes.js, built by build_local_data.py. Without it, no names are offered.
   const atlas=typeof module!=="undefined"&&typeof require==="function"?require("./derived").derived("atlas_codes.js"):
     derived("atlas_codes.js",typeof atlasCodes==="undefined"?undefined:atlasCodes);
   if(!atlas)return new Map();
   const codes=atlas.stage18;
   candidates=new Map(codes.map(i=>[i,names[i]]));
 }else{
   candidates=lookup(hash,{ordered,mapping:{orderPossible}})?.names;
 }
 return new Map([...(candidates??[])].filter(([i,n])=>n&&names.indexOf(n)===i&&names.lastIndexOf(n)===i));
}
// Diagnostic only. Never feed conditional assignments back into stageNames.
function paletteReason(hash,occupied,code,audit){
 const entry=audit?.[hash],row=entry?.rows?.[code];
 if(!Array.isArray(row)||row.length!==3||!Array.isArray(occupied))return "";
 const skip=hash==="e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563";
 if(occupied.length!==entry.size-Number(skip)||!occupied.includes(code)||
    !occupied.every((v,i)=>v===(skip&&i>=95?i+1:i)))return "";
 if(!row.every(list=>Array.isArray(list)&&list.includes(code)&&
    list.every((v,i)=>Number.isInteger(v)&&v>=0&&v<entry.size&&(!i||v>list[i-1]))))return "";
 const [incoming,outgoing,possible]=row;
 if(incoming.length+outgoing.length<=2||!possible.every(v=>incoming.includes(v)))return "";
 return "Within one colour level per channel, palette position "+code+" matches material slots "+
   incoming.join(", ")+". Material slot "+code+" matches palette positions "+outgoing.join(", ")+
   ". Assuming a one-to-one assignment across the full table, remaining slots for this code are "+
   possible.join(", ")+". This assumption is unverified.";
}
if(typeof module!=="undefined")module.exports={stageNames,paletteReason};
