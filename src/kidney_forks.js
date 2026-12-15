"use strict";
// A path denotes a fork. Missing paths are terminal tips. Children can swap
// independently at a matched fork unless the order is explicitly fixed.
function forkPlan(earlier,later,ordered=false){
 function children(tree){
   if(!tree.length)throw Error("Empty tree");
   const rows=tree.map(()=>[]);
   tree.forEach(({parent},i)=>{
     if(!Number.isInteger(parent)||(i===0?parent!==-1:parent<0||parent>=i))throw Error("Invalid parent");
     if(i)rows[parent].push(i);
   });
   if(rows.some(c=>c.length!==0&&c.length!==2))throw Error("Expected binary tree");
   return rows;
 }
 const a=children(earlier),b=children(later),memo=new Map();
 function match(i,j){
   if(!a[i].length||!b[j].length)return 0;
   const key=i*b.length+j;
   if(memo.has(key))return memo.get(key).score;
   const [u,v]=a[i],[x,y]=b[j];
   const direct=match(u,x)+match(v,y);
   const reverse=ordered?-1:match(u,y)+match(v,x);
   const score=1+Math.max(direct,reverse);
   memo.set(key,{score,swap:reverse>direct});
   return score;
 }
 const kept=match(0,0),before=new Set(),after=new Set();
 function map(i,j,path){
   const left=i===undefined?[]:a[i],right=j===undefined?[]:b[j];
   if(left.length)before.add(path);
   if(right.length)after.add(path);
   const swap=left.length&&right.length&&memo.get(i*b.length+j).swap;
   if(left.length||right.length){
     map(left[0],right[swap?1:0],path+"0");
     map(left[1],right[swap?0:1],path+"1");
   }
 }
 map(0,0,"");
 const remove=[...before].filter(p=>!after.has(p)).sort((u,v)=>v.length-u.length);
 const add=[...after].filter(p=>!before.has(p)).sort((u,v)=>u.length-v.length);
 if(before.size-remove.length!==kept||after.size-add.length!==kept)throw Error("Inconsistent match");
 function frame(step){
   if(!Number.isInteger(step)||step<0||step>remove.length+add.length)throw RangeError("Invalid edit");
   const forks=new Set(before);
   for(const p of remove.slice(0,step))forks.delete(p);
   for(const p of add.slice(0,Math.max(0,step-remove.length)))forks.add(p);
   return forks;
 }
 return {before,after,kept,remove,add,frame};
}
if(typeof module!=="undefined")module.exports={forkPlan};

function mountForkReplay(){
 const get=id=>document.getElementById(id);
 const panel=get("forkPanel"),slider=get("forkStep"),canvas=get("forkView");
 let plan,source,target,stage;
 function draw(){
   if(panel.hidden||!panel.open||!plan)return;
   const step=Number(slider.value),forks=plan.frame(step);
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   canvas.width=w*2;canvas.height=h*2;
   const ctx=canvas.getContext("2d");
   ctx.scale(2,2);
   const union=new Set([...plan.before,...plan.after]);
   const levels=Math.max(0,...Array.from(union,p=>p.length))+1;
   let leaf=0;
   const loc=new Map();
   function locate(p){
     const x=union.has(p)?(locate(p+"0")+locate(p+"1"))/2:leaf++;
     loc.set(p,[10+x*(w-20)/Math.max(1,union.size),10+p.length*(h-20)/levels]);
     return x;
   }
   locate("");
   function trace(p){
     const [x,y]=loc.get(p);
     if(!forks.has(p)){
       ctx.fillStyle="#ffcf88";ctx.beginPath();ctx.arc(x,y,1.7,0,2*Math.PI);ctx.fill();return;
     }
     const color=!plan.before.has(p)?"#b49aff":!plan.after.has(p)?"#ff827c":"#81e4da";
     for(const side of ["0","1"]){
       const [u,v]=loc.get(p+side);
       ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
       trace(p+side);
     }
   }
   trace("");
   get("forkState").textContent="Edit "+step+" of "+slider.max+" · "+(forks.size+1)+" tips · "+
     Math.max(0,plan.remove.length-step)+" removals and "+(plan.add.length-Math.max(0,step-plan.remove.length))+" additions left.";
 }
 function compare(){
   plan=forkPlan(source,target,get("forkOrder").checked);
   slider.max=plan.remove.length+plan.add.length;
   slider.value="0";
   get("forkSummary").textContent="Stage "+(stage-1)+" → "+stage+" · "+plan.kept+" forks retained, "+
     plan.remove.length+" removed and "+plan.add.length+" added. "+
     (plan.remove.length?"Adding forks alone cannot connect these trees.":"Adding forks alone can connect these trees.");
   draw();
 }
 panel.ontoggle=draw;
 slider.oninput=draw;
 get("forkOrder").onchange=compare;
 new ResizeObserver(draw).observe(canvas);
 return (a,b,k)=>{
   source=a;target=b;stage=k;panel.hidden=!a;
   if(a)compare();
   else{plan=null;get("forkSummary").textContent="";get("forkState").textContent="";canvas.width=1;}
 };
}
