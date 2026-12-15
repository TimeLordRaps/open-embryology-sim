"use strict";
(()=>{
 const host=document.getElementById("gapDemo");
 const scene=document.getElementById("pathScene").cloneNode(true);
 const fields={};
 for(const el of [scene,...scene.querySelectorAll("[id]")]){
   fields[el.id]=el;
   el.id="demo"+el.id[0].toUpperCase()+el.id.slice(1);
 }
 scene.querySelector("p:last-child").textContent="Unchecked shows equal cell widths. Replay stops when connectivity is determined. The numerical range can overestimate transfer.";
 host.append(scene);
 const choice=document.getElementById("gapChoice");
 function run(){
   const dims=[11,11,9],v=new Uint16Array(1089);
   for(let z=0;z<9;z++)for(let y=0;y<11;y++)for(let x=0;x<11;x++){
     if(z===4&&choice.value==="broken")continue;
     if((x-4-z/4)**2+(y-5-Math.sin(z))**2<10)v[x+11*y+121*z]=1;
   }
   const t=sectionPath(v,dims,[5,5,4],1,2,[0,8],[2,2,3],diffuseField);
   if(t.status==="UNKNOWN"){scene.hidden=true;return}
   bindSectionScene(id=>fields[id],t,v,dims);
 }
 choice.onchange=run;
 run();
})();
