"use strict";
// Values this repository does not redistribute, because their licence is not cleared
// (docs/grounding_sources.md section 15): numbers derived from the de Bakker et al. 2016
// atlas, copied from the de Bakker thesis supplement, derived from the CHN fetal brain
// atlas, or quoted from papers whose reuse terms are unknown. build_local_data.py builds
// them on the user's own computer into data/derived/ (docs/obtaining_data.md). Every file
// is pinned in src/derived_registry.js and re-checked on every load:
//  - Node (require): the file's bytes against "sha256". Missing: LocalDataMissing (a test
//    then ends as SKIP, "not supplied"). Different: an Error (a test then FAILs).
//  - Browser, or a vm context without require: the page loads ../data/derived/NAME with a
//    <script> tag; derived(NAME) returns the value only when JSON.stringify of it matches
//    "value", and null when the file is missing or different. derivedNotice() then says so
//    in the panel that needed it.
const derivedSources={
 "atlas":"the de Bakker et al. (2016) 3D atlas of human embryos (its files are CC BY-NC-ND 4.0, which allows no derived works, and no licence covers values derived from them)",
 "atlas+thesis":"the de Bakker et al. (2016) 3D atlas of human embryos and the supplement to the de Bakker PhD thesis, chapter 2.2 (no licence covers these values)",
 "thesis":"the supplement to the de Bakker PhD thesis, chapter 2.2 (University of Amsterdam; no licence is stated)",
 "chn":"the CHN fetal brain atlas (its repository has no licence file and no data-use terms)",
 "sarris":"Sarris et al. 2012, Ultrasound Obstet Gynecol 39:266-273 (reuse terms unknown)",
 "crl_paper":"Table 2 of Papageorghiou et al. 2014, Ultrasound Obstet Gynecol 44:641-8 (CC BY-NC-ND 4.0: non-commercial, which this Apache-2.0 repository cannot promise)",
 "cited":"Bellotti et al. and Acharya et al., as quoted in Table 4 of Ozawa et al. 2023 (reuse terms of the two cited studies unknown)"
};
const derivedBuild="python -B build_local_data.py";
const derivedShort={"atlas":"the de Bakker et al. 2016 atlas","atlas+thesis":"the de Bakker atlas and thesis supplement","thesis":"the de Bakker thesis supplement","chn":"the CHN fetal brain atlas","sarris":"Sarris et al. 2012","crl_paper":"Papageorghiou et al. 2014, Table 2","cited":"two studies quoted in Ozawa et al. 2023, Table 4"};

function derivedSha256(bytes){
 // FIPS 180-4 SHA-256 of a Uint8Array, synchronous (file:// pages have no fetch of local files).
 const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,
  0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,
  0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,
  0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,
  0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
 const H=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
 const n=bytes.length,total=Math.ceil((n+9)/64)*64,m=new Uint8Array(total);
 m.set(bytes);m[n]=0x80;
 const bits=n*8,view=new DataView(m.buffer);
 view.setUint32(total-8,Math.floor(bits/0x100000000));view.setUint32(total-4,bits>>>0);
 const W=new Uint32Array(64),r=(x,k)=>(x>>>k)|(x<<(32-k));
 for(let o=0;o<total;o+=64){
  for(let t=0;t<16;t++)W[t]=view.getUint32(o+4*t);
  for(let t=16;t<64;t++){
   const a=W[t-15],b=W[t-2];
   W[t]=(W[t-16]+(r(a,7)^r(a,18)^(a>>>3))+W[t-7]+(r(b,17)^r(b,19)^(b>>>10)))>>>0;
  }
  let [a,b,c,d,e,f,g,h]=H;
  for(let t=0;t<64;t++){
   const t1=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[t]+W[t])>>>0;
   const t2=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
   h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
  }
  H[0]+=a;H[1]+=b;H[2]+=c;H[3]+=d;H[4]+=e;H[5]+=f;H[6]+=g;H[7]+=h;
 }
 return Array.from(H,x=>x.toString(16).padStart(8,"0")).join("");
}

const derivedCache=new Map();
function derivedRegistryEntry(name){
 const registry=typeof derivedRegistry!=="undefined"?derivedRegistry:
   (typeof require==="function"?require("./derived_registry"):null);
 const entry=registry&&Object.hasOwn(registry,name)?registry[name]:null;
 if(!entry)throw Error("Unknown derived file "+name);
 return entry;
}
// Browser and vm contexts. The caller passes the file's global, read where it is in scope:
//   derived("section_errors.js",typeof sectionErrors==="undefined"?undefined:sectionErrors)
// (pages forbid eval, so this file cannot look the name up itself). Returns the value when
// JSON.stringify of it matches the pin, otherwise null; derivedStatus() then says why.
function derived(name,value){
 const entry=derivedRegistryEntry(name);
 if(derivedCache.has(name))return derivedCache.get(name).value;
 let status="missing";
 if(value!==undefined){
   const text=JSON.stringify(value);
   status=typeof text==="string"&&derivedSha256(new TextEncoder().encode(text))===entry.value?"ok":"different";
 }
 derivedCache.set(name,{status,value:status==="ok"?value:null});
 return status==="ok"?value:null;
}
// "ok", "missing", "different", or "unchecked" before derived(name,value) was called.
function derivedStatus(name){return derivedCache.get(name)?.status??"unchecked"}
// Missing or different: a short plain-English notice in the panel (element or id) that needed
// the files, and false. All present and matching their pins: true, and nothing is shown.
function derivedNotice(target,names,what){
 const bad=names.filter(n=>derivedStatus(n)!=="ok");
 if(!bad.length)return true;
 const doc=typeof document!=="undefined"?document:null;
 const element=typeof target==="string"?doc?.getElementById(target):target;
 if(!element||!doc)return false;
 const id="derived-notice-"+(element.id||element.tagName||"panel")+"-"+bad.join("-").replace(/[^a-z0-9-]/gi,"-");
 if(doc.getElementById(id))return false;
 const sources=[...new Set(bad.map(n=>derivedRegistryEntry(n).source))].map(s=>derivedSources[s]);
 const different=bad.filter(n=>derivedStatus(n)==="different");
 const box=doc.createElement("div");
 box.id=id;box.className="derived-notice";box.setAttribute("role","note");
 box.style.cssText="border:2px solid #b45309;background:#fffbeb;color:#1f2937;padding:10px 12px;margin:10px 0;border-radius:6px;font:15px/1.45 system-ui,sans-serif";
 const strong=doc.createElement("strong");
 strong.textContent=(what?what+": ":"")+(different.length?"values differ from the pinned copy, so they are not used.":"not included in this download.");
 const p=doc.createElement("p");p.style.margin="6px 0 0";
 p.textContent=(different.length?"The file"+(different.length>1?"s ":" ")+different.map(n=>"data/derived/"+n).join(", ")+
   " on this computer "+(different.length>1?"are":"is")+" not the pinned copy. Build "+(different.length>1?"them":"it")+" again. ":
   "This part needs values that open-embryology-sim does not distribute, because their licence is not cleared. ")+
   "They come from "+sources.join("; and from ")+". To build them on this computer from the original sources (internet needed), open a terminal in the "+
   "open-embryology-sim folder and run: "+derivedBuild+" (see docs/obtaining_data.md). Missing: "+bad.map(n=>"data/derived/"+n).join(", ")+
   ". The rest of this page works without them.";
 box.append(strong,p);
 if(element.prepend)element.prepend(box);else element.appendChild(box);
 return false;
}
// Check several files at once: values is {NAME: the file's global or undefined}. True when
// all match their pins; otherwise a notice in target (element or id) and false.
function derivedReady(target,values,what){
 for(const [name,value] of Object.entries(values))derived(name,value);
 return derivedNotice(target,Object.keys(values),what);
}

// One line under the not-for-clinical-use notice when a page's data/derived/ scripts did not load
// (the file is not built on this computer). The panels that need them say more.
if(typeof window!=="undefined"&&typeof document!=="undefined"&&typeof window.addEventListener==="function"){
 const failed=[];
 window.addEventListener("error",event=>{
   const src=event.target&&event.target.tagName==="SCRIPT"?String(event.target.src||""):"";
   const match=src.match(/\/data\/derived\/([a-z0-9_]+\.js)$/);
   if(match&&!failed.includes(match[1]))failed.push(match[1]);
 },true);
 document.addEventListener("DOMContentLoaded",()=>{
   if(!failed.length||document.getElementById("derived-banner"))return;
   const box=document.createElement("div");
   box.id="derived-banner";box.className="derived-notice";box.setAttribute("role","note");
   box.style.cssText="border:2px solid #b45309;background:#fffbeb;color:#1f2937;padding:8px 12px;margin:0 0 14px;border-radius:6px;font:15px/1.45 system-ui,sans-serif;text-align:left";
   box.textContent="Some values are not included in this download, because their licence is not cleared. "+
     "The panels that need them say so; everything else works. To build them on this computer (internet needed), run "+
     derivedBuild+" in the open-embryology-sim folder (docs/obtaining_data.md). Not found: "+failed.map(n=>"data/derived/"+n).join(", ")+".";
   const notice=document.getElementById("clinical-notice");
   if(notice)notice.after(box);else document.body.prepend(box);
 });
}

if(typeof module!=="undefined"&&typeof require==="function"){
 // Node: read data/derived/NAME next to this repository's src/ folder and check its bytes.
 const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),vm=require("node:vm");
 class LocalDataMissing extends Error{constructor(message){super(message);this.name="LocalDataMissing"}}
 const root=path.join(__dirname,"..");
 const derivedPath=name=>path.join(root,"data","derived",name);
 const sources=new Map();
 function derivedSource(name){
  if(sources.has(name))return sources.get(name);
  const entry=derivedRegistryEntry(name),file=derivedPath(name);
  if(!fs.existsSync(file))throw new LocalDataMissing("data/derived/"+name+" not supplied (from "+derivedShort[entry.source]+
    "; not redistributed, licence not cleared). To build it: "+derivedBuild+" (docs/obtaining_data.md)");
  const bytes=fs.readFileSync(file),digest=crypto.createHash("sha256").update(bytes).digest("hex");
  if(digest!==entry.sha256)throw Error("data/derived/"+name+" has SHA-256 "+digest+", expected "+entry.sha256+
    ": a different or edited copy. Build it again: "+derivedBuild);
  const text=bytes.toString("utf8");
  sources.set(name,text);
  return text;
 }
 const values=new Map();
 function loadDerived(name){
  if(values.has(name))return values.get(name);
  const entry=derivedRegistryEntry(name),context=vm.createContext({module:{exports:{}}});
  vm.runInContext(derivedSource(name)+"\n;globalThis.__derivedValue="+entry.global+";",context,{filename:derivedPath(name)});
  values.set(name,context.__derivedValue);
  return context.__derivedValue;
 }
 // Load the file into a vm context, as a page's <script> tag would.
 function runDerived(name,context){vm.runInContext(derivedSource(name),context,{filename:derivedPath(name)})}
 // "ok", "missing" or "different" for this computer's data/derived/NAME.
 function fileStatus(name){
  try{derivedSource(name);return "ok"}
  catch(error){return error instanceof LocalDataMissing?"missing":"different"}
 }
 module.exports={derived:loadDerived,loadDerived,derivedSource,derivedPath,runDerived,derivedStatus:fileStatus,
   derivedSha256,derivedSources,LocalDataMissing};
}
