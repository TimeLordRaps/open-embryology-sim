"use strict";
// A change may only join neighbours already connected without the centre.
// Face-connected foreground and 26-neighbour complement, tested separately
// for each changed code and the nonzero union. Outer grid faces stay fixed.
function constrainBrainMap(original,proposal,width=brainGrid().width,height=brainGrid().height,supported=false,schedule=null,settle=false){
 const stride=width*height,n=original.length,depth=n/stride;
 if(!(original instanceof Uint8Array)||!(proposal instanceof Uint8Array)||proposal.length!==n||
    ![width,height,depth].every(v=>Number.isSafeInteger(v)&&v>=3))throw RangeError("Invalid grid");
 const data=original.slice(),pending=new Uint32Array(n);
 const faces=[1,-1,width,-width,stride,-stride],contacts=new Int32Array(100);
 const key=(a,b)=>10*Math.min(a,b)+Math.max(a,b);
 let count=0,changed=0,requested=0;
 for(let i=0;i<n;i++){
   const a=data[i],x=i%width,y=Math.floor(i/width)%height;
   if(a>9||proposal[i]>9)throw RangeError("Invalid label");
   if(x+1<width)contacts[key(a,data[i+1])]++;
   if(y+1<height)contacts[key(a,data[i+width])]++;
   if(i+stride<n)contacts[key(a,data[i+stride])]++;
   if(a===proposal[i])continue;
   requested++;
   if(x&&x+1<width&&y&&y+1<height&&i>=stride&&i<n-stride)pending[count++]=i;
 }
 const offsets=[],near=[],full=[];
 let touch=0;
 for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
   if(!x&&!y&&!z)continue;
   if(Math.abs(x)+Math.abs(y)+Math.abs(z)===1)touch|=1<<offsets.length;
   offsets.push([x,y,z,x+y*width+z*stride]);
 }
 for(const p of offsets){
   let f=0,g=0;
   offsets.forEach((q,i)=>{
     const x=Math.abs(p[0]-q[0]),y=Math.abs(p[1]-q[1]),z=Math.abs(p[2]-q[2]);
     if(x+y+z===1)f|=1<<i;
     if(Math.max(x,y,z)===1)g|=1<<i;
   });
   near.push(f);full.push(g);
 }
 function connected(mask,required,links){
   if(!required)return false;
   let todo=required&-required,seen=todo;
   while(todo){
     const bit=todo&-todo;
     todo^=bit;
     const next=links[31-Math.clz32(bit)]&mask&~seen;
     seen|=next;todo|=next;
   }
   return (seen&required)===required;
 }
 function simple(mask){
   const outside=0x3ffffff^mask;
   return connected(mask,mask&touch,near)&&connected(outside,outside,full);
 }
 let rejection;
 function attempt(i){
   const a=data[i],b=proposal[i];
   let old=0,next=0,union=0;
   for(let k=0;k<26;k++){
     const c=data[i+offsets[k][3]];
     if(c===a)old|=1<<k;
     if(c===b)next|=1<<k;
     if(c)union|=1<<k;
   }
   rejection="departing";
   if(a&&!simple(old))return false;
   rejection="arriving";
   if(b&&!simple(next))return false;
   rejection="union";
   if((!a||!b)&&!simple(union))return false;
   rejection="contact";
   // Never introduce a new pair or remove the last face between a pair.
   for(const d of faces){
     const c=data[i+d];
     if(c!==b&&!contacts[key(b,c)])return false;
     if(c!==a&&contacts[key(a,c)]<=6){
       let loss=0;
       for(const e of faces)if(data[i+e]===c)loss++;
       if(loss===contacts[key(a,c)])return false;
     }
   }
   for(const d of faces){
     const c=data[i+d];contacts[key(a,c)]--;contacts[key(b,c)]++;
   }
   data[i]=b;
   return true;
 }
 // Optional first phase prefers changes that do not increase the number
 // of unlike faces. Every accepted proposal still passes the same checks.
 const journal=schedule?new Uint32Array(count):null;
 if(schedule&&(!(schedule instanceof Uint8Array)||schedule.length!==n))throw RangeError("Invalid schedule");
 const extra=Boolean(schedule&&settle),fixed=requested-count;
 let retries=0,settled=false,initial=null,reasons=null;
 for(let pass=schedule?0:supported?-6:0;pass<(extra?56:schedule?24:12)&&count;pass++){
   const retry=pass>=24;
   if(retry){
     if(initial===null)initial=changed;
     retries++;
     reasons={fixed,departing:0,arriving:0,union:0,contact:0};
   }
   let left=0;
   for(let k=0;k<count;k++){
     const i=pending[k];
     if(schedule&&schedule[i]>Math.floor(pass/3)){pending[left++]=i;continue}
     if(pass<0||(schedule&&!retry&&pass%3===0)){
       let gain=0;
       for(const d of faces)gain+=(data[i+d]===proposal[i])-(data[i+d]===data[i]);
       if(gain<0){pending[left++]=i;continue}
     }
     if(attempt(i)){
       if(journal)journal[changed]=i;
       changed++;
     }else{
       if(retry)reasons[rejection]++;
       pending[left++]=i;
     }
   }
   if(left===count&&retry){settled=true;break}
   if(left===count&&pass>=0&&!schedule)break;
   count=left;
   pending.subarray(0,count).reverse();
 }
 if(extra&&!count){
   settled=true;
   reasons={fixed,departing:0,arriving:0,union:0,contact:0};
 }
 const recovery={retries,settled,recovered:changed-(initial??changed),reasons:settled?reasons:null};
 return journal?{data,changed,requested,recovery,journal:journal.subarray(0,changed)}:{data,changed,requested};
}
if(typeof module!=="undefined")module.exports={constrainBrainMap};
