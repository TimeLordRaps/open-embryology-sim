"use strict";
// Start with a path to the requested maximum. Each extra fork replaces
// one leaf at depth d with two at d+1, increasing the depth sum by d+2.
function depthPlan(count,[mean,maximum]){
 const cap=Math.round(maximum);
 if(!Number.isFinite(mean)||mean<0||mean>maximum||!Number.isInteger(cap)||
    cap<1||cap>16||count<cap+1||count>2**cap)throw RangeError("Infeasible generation summary");
 const bins=Array(cap+1).fill(1);
 bins[0]=0;bins[cap]++;
 const goal=count*mean;
 let sum=cap*(cap+1)/2+cap;
 function shallowCompletion(freq,left,total){
   for(let d=1;d<cap&&left;d++){
     const forks=Math.min(freq[d],left);
     freq[d+1]+=2*forks;
     left-=forks;
     total+=forks*(d+2);
   }
   return left?Infinity:total;
 }
 for(let left=count-cap-1;left>0;left--){
   let selected=-1,excess=Infinity;
   for(let d=cap-1;d>0;d--){
     if(!bins[d])continue;
     const trial=bins.slice();
     trial[d]--;trial[d+1]+=2;
     const cost=Math.max(0,shallowCompletion(trial,left-1,sum+d+2)-goal);
     if(cost<excess){selected=d;excess=cost;}
     if(!cost)break;
   }
   if(selected<0)throw Error("No feasible fork");
   bins[selected]--;bins[selected+1]+=2;sum+=selected+2;
 }
 return bins.flatMap((n,d)=>Array(n).fill(d));
}
function kidneyTree(count,variant=0,target=null,lobes=null,allowThree=false){
 if(!Number.isInteger(count)||count<1||count>512||![0,1].includes(variant))throw RangeError("Invalid tree");
 const points=Array.from({length:count},(_,i)=>{
   const y=2*(i+.5)/count-1,angle=i*Math.PI*(3-Math.sqrt(5))+.4*variant;
   const radius=Math.sqrt(1-y*y);
   return [radius*Math.cos(angle)*.76+.18*(1-y*y),y,radius*Math.sin(angle)*.63];
 });
 const plan=lobes?lobes.flat():target?depthPlan(count,target):null;
 if(lobes&&(!target||lobes.length!==4||plan.length!==count||
    plan.some(d=>!Number.isInteger(d)||d<2||d>16)||
    Math.max(...plan)!==Math.round(target[1])||
    Math.abs(plan.reduce((a,b)=>a+b,0)/count-target[0])>.07000001||
    lobes.some(l=>{
      const mass=l.reduce((s,d)=>s+2**(-d),0);
      return mass!==.25&&!(allowThree&&mass===.375&&l.every(d=>d>=3));
    })))throw Error("Invalid regional plan");
 const segments=[];
 function split(group,start,depth,parent,offset=0){
   const n=group.length;
   const axes=[0,1,2];
   const center=axes.map(j=>group.reduce((s,p)=>s+p[j],0)/n);
   const end=n===1?center:center.map((x,i)=>x*.8+start[i]*.2);
   const index=segments.length;
   segments.push({start,end,n,depth,parent});
   if(n===1){
     if(plan&&plan[offset]!==depth)throw Error("Depth mismatch");
     return;
   }
   const variance=axes.map(j=>group.reduce((s,p)=>s+(p[j]-center[j])**2,0));
   const axis=lobes&&depth<2?1:variance.indexOf(Math.max(...variance));
   group.sort((a,b)=>a[axis]-b[axis]);
   let cut=Math.max(1,Math.floor(n*(variant ? .36 : .5)));
   if(allowThree&&lobes&&depth<2){
     cut=depth===0?lobes[0].length+lobes[1].length:lobes[offset===0?0:2].length;
   }else if(allowThree&&lobes&&depth===2&&plan.slice(offset,offset+n).reduce((s,d)=>s+2**(-d),0)===.375){
     segments[index].three=true;
     let pos=0;
     for(let child=0;child<3;child++){
       const begin=pos;
       let mass=0;
       while(pos<n&&mass<.125)mass+=2**(-plan[offset+pos++]);
       if(mass!==.125)throw Error("Invalid three-child partition");
       split(group.slice(begin,pos),end,depth+1,index,offset+begin);
     }
     if(pos!==n)throw Error("Unassigned tip");
     return;
   }else if(plan){
     // Sorted prefix lengths fill exactly half the subtree for each child.
     let weight=0;
     cut=0;
     while(cut<n&&weight<.5)weight+=2**(depth-plan[offset+cut++]);
     if(weight!==.5||cut===n)throw Error("Invalid prefix weights");
     if(variant&&depth%2===0&&(!lobes||depth>=2))group.reverse();
   }
   split(group.slice(0,cut),end,depth+1,index,offset);
   split(group.slice(cut),end,depth+1,index,offset+cut);
 }
 split(points,[-.94,.32,0],0,-1);
 return segments;
}
function regionalDepths(tree){
 const lobes=[],owners=[];
 tree.forEach((s,i)=>{
   if(s.depth<2)return;
   if(s.depth===2){
     owners[i]={tips:[],y:0,index:i};
     lobes.push(owners[i]);
   }else owners[i]=owners[s.parent];
   if(s.n===1){
     owners[i].tips.push(s.depth);
     owners[i].y+=s.end[1];
   }
 });
 if(lobes.length!==4)return null;
 for(const l of lobes)l.y/=l.tips.length;
 lobes.sort((a,b)=>a.y-b.y||a.index-b.index);
 const ranks=owners.map(o=>lobes.indexOf(o));
 function median(values){
   values.sort((a,b)=>a-b);
   return (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
 }
 const pairs=[[0,3],[0,1],[0,2],[1,2],[1,3],[2,3]].map(pair=>{
   const tips=[[],[]];
   lobes.forEach((l,i)=>tips[pair.includes(i)?0:1].push(...l.tips));
   const weighting=[true,false].map(polar=>{
     const [a,b]=lobes.filter((_,i)=>pair.includes(i)===polar).map(l=>l.tips);
     // Each lobe contributes a.length*b.length integer units.
     const mass=new Map();
     for(const [values,w] of [[a,b.length],[b,a.length]])
       for(const d of values)mass.set(d,(mass.get(d)||0)+w);
     const depths=[...mass.keys()].sort((x,y)=>x-y);
     let remaining=a.length*b.length;
     for(const [i,d] of depths.entries()){
       remaining-=mass.get(d);
       if(remaining<=0)return {equal:remaining===0?(d+depths[i+1])/2:d,
         lobes:[median([...a]),median([...b])],range:[depths[0],depths.at(-1)]};
     }
   });
   return {pair,counts:tips.map(t=>t.length),medians:tips.map(median),weighting};
 });
 return {ranks,pairs,sizes:lobes.map(l=>l.tips.length)};
}
if(typeof module!=="undefined")module.exports={kidneyTree,regionalDepths};
function mountKidneyTree(){
 const replayForks=mountForkReplay();
 let previous=null;
 const canvas=document.getElementById("treeView"),ctx=canvas.getContext("2d");
 let yaw,pitch,drag,segments=[],variant=0,stage,average,target;
 const panel=document.getElementById("regionPanel"),choice=document.getElementById("polarPair");
 let reference,regions;
 function highlight(){
   const selected=regions?.pairs[choice.selectedIndex];
   segments.forEach((s,i)=>s.polar=panel.open&&!!reference&&!!selected&&selected.pair.includes(regions.ranks[i]));
   const comparison=document.getElementById("lobeComparison");
   comparison.replaceChildren();
   if(selected&&reference){
     const source=kidneyRegions[stage];
     selected.weighting.forEach(({equal,lobes,range},i)=>{
       const [group,upper,lower]=source.slice(i*3,i*3+3);
       const line=document.createElement("p");
       const describe=([m,lo,hi])=>m+" ("+lo+"–"+hi+")";
       line.textContent=(i?"Interpolar":"Polar")+" · model median by tip "+selected.medians[i]+
         ", by equal lobe weight "+equal+". Model range "+range.join("–")+
         ". Subtree medians "+lobes.join(" and ")+". Published median (range) "+describe(group)+
         ", upper "+describe(upper)+", lower "+describe(lower)+".";
       comparison.append(line);
     });
     const [a,b]=selected.medians;
     document.getElementById("regionResult").textContent="Polar (violet) · "+selected.counts[0]+
       " tips, median "+a+" versus published "+reference[0]+". Interpolar (teal) · "+selected.counts[1]+
       " tips, median "+b+" versus published "+reference[1]+". Model gap "+(a-b)+
       " generations. Published gap "+(reference[0]-reference[1])+".";
   }
   draw();
   canvas.dataset.polar=panel.open&&selected?selected.pair.join(','):'';
 }
 panel.ontoggle=choice.onchange=highlight;
 function reset(){yaw=-.36;pitch=.16;draw();}
 function draw(){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   const ratio=Math.min(2,window.devicePixelRatio||1);
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
   ctx.scale(ratio,ratio);
   const scale=.415*Math.min(w,h);
   const project=([x,y,z])=>{
     const X=x*Math.cos(yaw)+z*Math.sin(yaw),Z=z*Math.cos(yaw)-x*Math.sin(yaw);
     return [w/2+X*scale,h/2+(y*Math.cos(pitch)-Z*Math.sin(pitch))*scale,Z*Math.cos(pitch)+y*Math.sin(pitch)];
   };
   const bg=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,scale*1.25);
   bg.addColorStop(0,"#133949");bg.addColorStop(1,"#071722");ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
   ctx.lineCap="round";
   const items=[];
   for(const {start,end,n,parent,polar,three,connector} of segments){
     const a=project(start),b=project(end),p=parent<0?a:project(segments[parent].start);
     const width=Math.min(10,1.25*Math.sqrt(n)+.5)*scale/140;
     const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
     const t=.3*len/Math.max(1,Math.hypot(a[0]-p[0],a[1]-p[1]));
     items.push({depth:(a[2]+b[2])/2,paint(){
       ctx.beginPath();ctx.moveTo(a[0],a[1]);
       ctx.quadraticCurveTo(a[0]+t*(a[0]-p[0]),a[1]+t*(a[1]-p[1]),b[0],b[1]);
       for(const [size,color] of [[width+1.6,"#061a24"],[width,polar?"#895bb4":"#348d90"],[width*.55,polar?"#e8bcff":"#96f6dd"]]){
         ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
       }
     }});
     if(three||connector)items.push({depth:100,paint(){
       ctx.beginPath();ctx.arc(b[0],b[1],5,0,2*Math.PI);
       ctx.fillStyle=connector?"#ff79bc":"#ffc783";ctx.fill();ctx.strokeStyle="#402303";ctx.lineWidth=1;ctx.stroke();
     }});
     if(n===1)items.push({depth:Math.max(b[2],(a[2]+b[2])/2)+.001,paint(){
       ctx.fillStyle="#ffbf65";ctx.beginPath();ctx.arc(b[0],b[1],2.6*scale/140,0,2*Math.PI);ctx.fill();
       ctx.fillStyle="#fff3ce";ctx.beginPath();ctx.arc(b[0]-.4,b[1]-.6,1,0,2*Math.PI);ctx.fill();
     }});
   }
   for(const item of items.sort((a,b)=>a.depth-b.depth)){
     ctx.globalAlpha=Math.min(1,.74+.34*item.depth);item.paint();
   }
   ctx.globalAlpha=1;
 }
 const mode=document.getElementById("cohortMode"),member=document.getElementById("cohortMember");
 kidneyCohort.pooled.trees.forEach((t,i)=>member.add(new Option((i+1)+" · "+t.flat().length+" tips",i)));
 const limit=document.getElementById("boundMean"),divisor=document.getElementById("boundDivisor");
 const unit=document.getElementById("boundUnit");
 function updateBound(){
   const d=Number(divisor.value),m=Number(limit.value)/100;
   const variance=unit.value==="tip"?
     (741*((89/5-12.7)*m+6.35**2-402/5)+6*5120/5)/(d===9?740:741):
     (2.55-.07448+.00146*(d*15.25**2+.1)+29.1344*(m-6.35))/d;
   const upper=(Math.ceil(Math.sqrt(variance)*1000)/1000).toFixed(3);
   document.getElementById("boundResult").textContent="Mean at most "+m.toFixed(2)+
     " · standard deviation at most "+upper+" generations. "+
     (variance<1.15**2?"Below 1.15, the minimum consistent with a reported 1.2.":
      "This bound no longer excludes 1.15. Feasibility remains unknown.");
 }
 function resetBound(){unit.value="kidney";limit.value="635";divisor.value="9";updateBound();}
 unit.onchange=limit.oninput=divisor.onchange=updateBound;
 document.getElementById("boundReset").onclick=resetBound;
 const resolution=document.getElementById("resolveFork");
 resolution.onchange=mode.onchange=member.onchange=rebuild;
 function rebuild(){
   const available=stage===21&&!!previous;
   document.getElementById("cohortPanel").hidden=!available;
   if(!available){mode.value="";resetBound();}
   const ternary=mode.value==="ternary";
   if(!ternary)resolution.value="";
   const policy=resolution.value;
   const cohort=ternary?kidneyTernary:kidneyCohort[mode.value];
   document.getElementById("boundPanel").hidden=ternary;
   document.getElementById("ternaryNote").hidden=!ternary;
   document.getElementById("singleControls").hidden=!!cohort;
   document.getElementById("cohortDetail").hidden=!cohort;
   if(cohort){
     const expanded=policy?cohort.trees.map(t=>{
       const tips=t.flat();
       return resolveJunctions(kidneyTree(tips.length,variant,
         [tips.reduce((s,d)=>s+d,0)/tips.length,Math.max(...tips)],t,true),policy);
     }):null;
     const groups=expanded?expanded.map(tree=>tree.filter(s=>s.n===1).map(s=>s.depth)):cohort.trees.map(t=>t.flat());
     const all=groups.flat();
     const meanOf=g=>g.reduce((s,d)=>s+d,0)/g.length;
     const squares=(g,m)=>g.reduce((s,d)=>s+(d-m)**2,0);
     const overall=meanOf(all),total=squares(all,overall);
     const within=groups.reduce((sum,g)=>sum+squares(g,meanOf(g)),0);
     const share=100*within/total;
     document.getElementById("tipStats").textContent="Across "+all.length+" tips · mean depth "+
       overall.toFixed(3)+" generations · sample standard deviation "+Math.sqrt(total/(all.length-1)).toFixed(3)+
       " generations. Kidneys with more tips contribute more weight.";
     document.getElementById("tipWithin").style.width=share+"%";
     document.getElementById("tipShares").textContent="Share of pooled variance · teal "+share.toFixed(1)+
       "% within kidneys · violet "+(100-share).toFixed(1)+"% between kidney means. These are synthetic trees.";
     const lobes=cohort.trees[member.selectedIndex],tips=groups[member.selectedIndex];
     const center=tips.reduce((a,b)=>a+b,0)/tips.length,cap=Math.max(...tips);
     segments=expanded?expanded[member.selectedIndex]:kidneyTree(tips.length,variant,[center,cap],lobes,ternary);
     replayForks(null,segments,stage);
     regions=regionalDepths(segments);
     panel.hidden=true;
     choice.replaceChildren();
     document.getElementById("regionResult").textContent="";
     document.getElementById("treeReadout").textContent="Stage 21 · synthetic kidney "+(member.selectedIndex+1)+" · "+tips.length+" tips"+(policy?" · pink added forks "+segments.filter(s=>s.connector).length:ternary?" · amber three-child forks "+segments.filter(s=>s.three).length:"");
     document.getElementById("depthStats").textContent="Individual mean depth "+center.toFixed(3)+" generations · maximum "+cap;
     document.getElementById("fitReport").textContent="Individual polar and interpolar medians "+regions.pairs[0].medians.join(" / ")+" generations.";
     document.getElementById("cohortReport").textContent="Polar / interpolar medians in generations. Published 6.5 / 5. Pooling tips gives "+cohort.pooled.join(" / ")+
       ". Taking the median of kidney medians gives "+cohort.kidneys.join(" / ")+
       ". Mean kidney depth "+cohort.center.toFixed(3)+" versus published 6.3. Sample standard deviation "+cohort.spread.toFixed(3)+" versus published 1.2. The spread differs from the study.";
     if(expanded){
       const added=expanded.flat().reduce((s,t)=>s+(t.connector?t.n:0),0);
       const maxima=groups.map(g=>Math.max(...g));
       document.getElementById("cohortReport").textContent="Hypothetical binary reconstruction · "+added+
         " of "+all.length+" tips gain one generation. Mean maximum depth "+meanOf(maxima).toFixed(2)+
         " versus published 8.8. The pooled depth fit no longer holds.";
     }
     highlight();
     return;
   }
   const count=Math.round(average);
   const fit=document.getElementById("fitDepth").checked;
   const option=document.getElementById("regionalFit");
   option.disabled=!fit||!reference;
   if(option.disabled)option.checked=false;
   const balance=document.getElementById("balanceFit");
   balance.disabled=!option.checked;
   if(balance.disabled)balance.checked=false;
   const original=option.checked?kidneyPlans[stage]:null;
   const joint=document.getElementById("jointFit");
   joint.disabled=!balance.checked||!previous||stage<19;
   if(joint.disabled)joint.checked=false;
   const flexible=document.getElementById("flexibleFit");
   flexible.disabled=!joint.checked;
   document.getElementById("flexiblePanel").hidden=flexible.disabled;
   if(flexible.disabled)flexible.checked=false;
   const plans=flexible.checked?kidneyFlexible:joint.checked?kidneyJoint:balance.checked?kidneyBalanced:kidneyPlans;
   const sweep=document.getElementById("sweep");
   sweep.disabled=!flexible.checked||stage!==22;
   document.getElementById("sweepPanel").hidden=sweep.disabled;
   if(sweep.disabled)sweep.value="5";
   const hypothetical=sweep.value!=="5";
   const lobes=hypothetical?kidneySweep[sweep.value]:option.checked?plans[stage]:null;
   if(option.checked&&!lobes)throw Error("Missing regional plan");
   segments=kidneyTree(count,variant,fit?target:null,lobes);
   const earlierPlan=previous&&option.checked&&previous.priorRegion?
     plans[stage-1]:null;
   const earlier=previous?kidneyTree(Math.round(previous.tips),variant,fit?previous.priorDepth:null,earlierPlan):null;
   replayForks(earlier,segments,stage);
   const depths=segments.filter(s=>s.n===1).map(s=>s.depth);
   const mean=depths.reduce((a,b)=>a+b,0)/depths.length;
   document.getElementById("depthStats").textContent="Drawn mean depth "+mean.toFixed(2)+
     " · maximum "+Math.max(...depths)+". Published mean depth "+
     target[0].toFixed(1)+" · average maximum "+target[1].toFixed(1)+".";
   document.getElementById("treeReadout").textContent="Stage "+stage+" · "+average+" mean tips · "+
     count+" drawn · "+(fit?(variant?"fitted layout B":"fitted layout A"):(variant?"uneven":"balanced")+" branching");
   regions=regionalDepths(segments);
   const report=document.getElementById("fitReport");
   report.textContent="";
   if(lobes){
     const [a,b]=regions.pairs[0].medians;
     const span=sizes=>Math.max(...sizes)-Math.min(...sizes);
     const gap=span(regions.sizes);
     if(balance.checked){
       const baseline=regionalDepths(kidneyTree(count,variant,target,original));
       if(baseline.pairs[0].medians.some((x,i)=>(hypothetical&&i===1?Number(sweep.value):x)!==regions.pairs[0].medians[i])||
          original.flat().reduce((s,d)=>s+d,0)!==depths.reduce((s,d)=>s+d,0)||
          gap>span(kidneyBalanced[stage].map(l=>l.length))+(flexible.checked?({20:1,22:6}[stage]||0):0))throw Error("Inconsistent balance plan");
     }
     if(hypothetical){
       report.textContent="Hypothetical stage 22 · interpolar median "+b+" instead of "+reference[1]+
         ". Polar median "+a+". Tips per subtree "+regions.sizes.join(" / ")+". Largest minus smallest: "+gap+" tips.";
     }else report.textContent=(flexible.checked?"Flexible fit · balanced gap "+span(kidneyBalanced[stage].map(l=>l.length))+" tips. ":"")+"Regional fit · tips per subtree "+regions.sizes.join(" / ")+
       ". Polar median "+a+" (target "+reference[0]+"), interpolar "+b+" (target "+reference[1]+
       "). Largest minus smallest: "+gap+" tips."+
       (balance.checked?" Original gap: "+span(original.map(l=>l.length))+
       " tips. Balancing is a modeling choice. The fitted medians and whole-tree mean are unchanged.":
       " Subtree sizes are unconstrained by measurements. Even a matching median can hide extreme imbalance.");
   }else if(!reference)report.textContent="Regional measurements start at stage 18.";
   else if(!fit)report.textContent="Enable generation fitting to use regional constraints.";
   choice.replaceChildren();
   document.getElementById("regionResult").textContent="";
   panel.hidden=!regions||!reference;
   if(!panel.hidden)regions.pairs.forEach(({pair},i)=>{
     choice.add(new Option(pair.map(j=>j+1).join(" and ")+(i===0?" (outermost)":""),i));
   });
   highlight();
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];};
 canvas.onlostpointercapture=()=>{drag=null;};
 canvas.onpointermove=e=>{
   if(!drag)return;
   yaw=drag[2]+(e.clientX-drag[0])*.012;pitch=drag[3]+(e.clientY-drag[1])*.012;draw();
 };
 canvas.onkeydown=e=>{
   if(e.key==="Home")reset();
   else if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){
     yaw+=.15*((e.key==="ArrowRight")-(e.key==="ArrowLeft"));
     pitch+=.15*((e.key==="ArrowDown")-(e.key==="ArrowUp"));draw();
   }else return;
   e.preventDefault();
 };
 document.getElementById("regionalFit").onchange=rebuild;
 document.getElementById("balanceFit").onchange=rebuild;
 document.getElementById("jointFit").onchange=rebuild;
 document.getElementById("flexibleFit").onchange=rebuild;
 document.getElementById("sweep").onchange=rebuild;
 document.getElementById("fitDepth").onchange=rebuild;
 document.getElementById("layout").onclick=()=>{variant=1-variant;rebuild();};
 document.getElementById("homeView").onclick=reset;
 reset();
 new ResizeObserver(draw).observe(canvas);
 return {show(k,tips,depth,region,prior=null){previous=prior;reference=region;stage=k;average=tips;target=depth;rebuild();}};
}
