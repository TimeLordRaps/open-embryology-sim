"use strict";
// Each bin is a midpoint quantile of sampled distances to the full label centre.
function unitRadii(values){
 const scale=Math.sqrt(values.reduce((sum,x)=>sum+x*x,0)/values.length);
 if(!Number.isFinite(scale)||scale<=0)throw RangeError("Degenerate radial profile");
 return values.map(x=>x/scale);
}
function radialProfile({centre,points}){
 if(points.length<6||points.length%3!==0)throw RangeError("Incomplete cloud");
 const radii=[];
 for(let j=0;j<points.length;j+=3)
   radii.push(Math.hypot(points[j]-centre[0],points[j+1]-centre[1],points[j+2]-centre[2]));
 radii.sort((a,b)=>a-b);
 return unitRadii(Array.from({length:1000},(_,i)=>radii[Math.floor((i+.5)*radii.length/1000)]));
}
function predictRadii(early,middle){
 const a=radialProfile(early),baseline=radialProfile(middle);
 const trend=unitRadii(orderedTrend(a,baseline).map(v=>Math.max(0,v)));
 return {baseline,trend};
}
function orderedTrend(a,baseline){
 // Pool adjacent violations to preserve quantile order after extrapolation.
 const pools=[];
 baseline.forEach((v,i)=>{
   pools.push({sum:2*v-a[i],n:1});
   while(pools.length>1){
     const b=pools.at(-1),p=pools.at(-2);
     if(p.sum*b.n<=b.sum*p.n)break;
     p.sum+=b.sum;p.n+=b.n;pools.pop();
   }
 });
 return pools.flatMap(p=>Array(p.n).fill(p.sum/p.n));

}
function scoreRadii(prediction,late){
 const observed=radialProfile(late);
 const error=values=>Math.sqrt(observed.reduce((s,x,i)=>s+(x-values[i])**2,0)/observed.length);
 return {...prediction,observed,baselineError:error(prediction.baseline),trendError:error(prediction.trend)};
}
function drawRadii(panel,stages,target){
 panel.replaceChildren();
 let result;
 try{
   const prediction=predictRadii(stages[0][target],stages[1][target]);
   result=scoreRadii(prediction,stages[2][target]);
 }catch{
   panel.textContent="Radial comparison unavailable.";return;
 }
 const score=document.createElement("p");
 score.dataset.radialBaseline=result.baselineError;
 score.dataset.radialTrend=result.trendError;
 score.textContent=target.replaceAll("_"," ")+" / stage 23 root mean square error in normalized radius units";
 const plot=document.createElementNS("http://www.w3.org/2000/svg","svg");
 plot.setAttribute("viewBox","0 0 640 230");
 plot.setAttribute("role","img");
 plot.setAttribute("aria-label","Radius by percentile from the innermost to outermost cells");
 plot.style.width="100%";
 const peak=Math.ceil(Math.max(...result.baseline,...result.trend,...result.observed));
 function add(tag,attrs,text){
   const item=document.createElementNS(plot.namespaceURI,tag);
   for(const [k,v] of Object.entries(attrs))item.setAttribute(k,v);
   if(text)item.textContent=text;
   plot.append(item);
 }
 for(let y=0;y<=4;y++){
   add("line",{x1:52,x2:620,y1:190-43*y,y2:190-43*y,stroke:"#375262"});
   add("text",{x:5,y:195-43*y,fill:"#bdd2de"},String(peak*y/4));
 }
 for(const x of [0,25,50,75,100])add("text",{x:52+5.68*x,y:218,"text-anchor":"middle",fill:"#bdd2de"},x+"%");
 const legend=document.createElement("p");
 for(const [key,name,color,dash] of [["baseline","Stage 18 retained","#ffbe72","8 5"],["trend","Extrapolated","#65e9d5","3 3"],["observed","Stage 23 observed","#baacff","none"]]){
   const label=document.createElement("span");
   label.style.color=color;
   label.textContent=name+(key==="observed"?"":" "+result[key+"Error"].toFixed(5));
   legend.append(label,"   ");
   add("polyline",{points:result[key].map((v,j)=>(52+568*(j+.5)/1000)+","+(190-172*v/peak)).join(" "),
     fill:"none",stroke:color,"stroke-width":2,"stroke-dasharray":dash});
 }
 panel.append(score,legend,plot);
}
if(typeof module!=="undefined")module.exports={orderedTrend,radialProfile,predictRadii,scoreRadii};
