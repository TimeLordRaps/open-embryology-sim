"use strict";
// Index is squared distance in grid steps. Pool only completed windows.
function boundaryRadius(read,week,horizon){
 if(!Number.isInteger(week)||week<26||![1,2,4].includes(horizon)||week+horizon>38)
   throw RangeError("Invalid atlas interval");
 const bins=[];
 let total=0,windows=0;
 for(let origin=26;origin+horizon<=week;origin++){
   const hist=read(origin);
   if(!Array.isArray(hist)||!hist.length||!hist.at(-1))return null;
   for(let j=0;j<hist.length;j++){
     if(!Number.isSafeInteger(hist[j])||hist[j]<0)return null;
     bins[j]=(bins[j]||0)+hist[j];
     total+=hist[j];
   }
   windows++;
 }
 let cumulative=0;
 for(let j=0;j<bins.length;j++){
   cumulative+=bins[j];
   if(10*cumulative>=9*total)return {squared:j,windows,total};
 }
 return null;
}
function boundaryCheck(read,week,h){
 const band=boundaryRadius(read,week,h);
 if(!band)return null;
 const observed=read(week);
 if(!Array.isArray(observed)||!observed.at(-1)||!observed.every(n=>Number.isSafeInteger(n)&&n>=0))return null;
 const sum=(a,b)=>a+b;
 const hits=observed.slice(0,band.squared+1).reduce(sum,0),total=observed.reduce(sum,0);
 return {...band,hits,samples:total};
}
function surfaceEvidence(model){
 if(typeof model==="boolean"||model===0||model===1)return {evidence:tissueBands,index:Number(model)};
 if((model==="axis"||model==="exchange")&&exchangeBands.models?.length===2&&
    exchangeBands.models[0]==="axis"&&exchangeBands.models[1]==="exchange")
   return {evidence:exchangeBands,index:model==="axis"?0:1};
 throw Error("Unrecognized surface model");
}
function boundaryReport(week,h,code,local,spacing){
 const missing="Boundary radius UNKNOWN · Missing or inconsistent evidence.";
 if(code===4)return "Boundary radius UNKNOWN · Code 4 has unresolved identity.";
 if(week-h<26)return "Boundary radius UNKNOWN · No completed forecast at this horizon.";
 try{
   const {evidence,index}=surfaceEvidence(local);
   const read=(key,w)=>evidence[key]?.[h]?.[w]?.[code]?.[index];
   for(let i=23;i<=week+h;i++){
     if(evidence.pins[i-23]!==brainWeeks[i].pin||brainWeeks[i].step!==spacing)return missing;
     if(i<=week&&evidence.companions[i-23]!== (brainCentres[i]??brainWeeks[i]).companion)return missing;
   }
   function describe(key,label){
     const result=boundaryCheck(w=>read(key,w),week,h);
     if(!result)return label+" · UNKNOWN";
     const {squared,hits,samples}=result;
     return label+" · "+(Math.sqrt(squared)*spacing).toFixed(2)+" millimetres · "+
       hits+" of "+samples+" within radius ("+(100*hits/samples).toFixed(1)+"%).";
   }
   return "Historical 90% boundary radii from "+(week-h-25)+" completed windows. Week "+(week+h)+
     " check · "+describe("records","Later to forecast")+" "+describe("reverse","Forecast to later");
 }catch{return missing}
}

function historicalSurfaceBand(week,h,code,local,step){
 if(code===4||week-h<26)return null;
 try{
   const {evidence,index}=surfaceEvidence(local);
   for(let i=23;i<=week;i++){
     const ref=brainCentres[i]??brainWeeks[i];
     if(!ref.companion||ref.pin!==brainWeeks[i].pin||evidence.pins[i-23]!==ref.pin||
        evidence.companions[i-23]!==ref.companion||brainWeeks[i].step!==step)return null;
   }
   return boundaryRadius(w=>evidence.records[h][w][code][index],week,h);
 }catch{return null}
}

// Only resolved historical windows contribute to each regional radius.
function octantRadii(week,h,code,local,step){
 if(!historicalSurfaceBand(week,h,code,local,step))return null;
 try{
   for(let i=0;i<=week-23;i++)
     if(octantBands.pins[i]!==tissueBands.pins[i]||octantBands.companions[i]!==tissueBands.companions[i])return null;
   const past={};
   for(let w=26;w+h<=week;w++){
     const parts=octantBands.records[h][w][code][Number(local)];
     const global=tissueBands.records[h][w][code][Number(local)];
     if(parts.length!==8||parts.some(a=>!Array.isArray(a)||a.length>global.length)||
        global.some((n,i)=>parts.reduce((s,a)=>s+(a[i]??0),0)!==n))return null;
     past[w]=parts;
   }
   const radii=Array.from({length:8},(_,i)=>boundaryRadius(w=>past[w][i],week,h)?.squared);
   return radii.every(r=>Number.isInteger(r)&&r<=400)?radii:null;
 }catch{return null}
}

function forecastCentre(data,code){
 const grid=brainGrid();
 let x=0,y=0,z=0,n=0;
 for(let i=0;i<data.length;i++)if(code?data[i]===code:data[i]){
   n++;x+=i%grid.width;y+=Math.floor(i/grid.width)%grid.height;z+=Math.floor(i/grid.plane);
 }
 return n?[x/n,y/n,z/n]:null;
}

// Intersect spheres around six-neighbour surface cells with a single axial plane.
function surfaceBandSlice(data,code,z,squared,regional=null,centre=null){
 const {width,height,depth,plane}=brainGrid();
 if(data.length!==plane*depth||!Number.isInteger(z)||z<0||z>=depth||
    !Number.isInteger(squared)||squared<0||squared>400)throw RangeError("Unsupported section or radius");
 if(regional){
   const valid=regional.length===2?code===5&&centre?.length===2&&centre.every(p=>p.length===3&&p.every(Number.isFinite)):
     regional.length===8&&centre?.length===3&&centre.every(Number.isFinite);
   if(!valid||!regional.every(r=>Number.isInteger(r)&&r>=0&&r<=400))throw RangeError("Invalid regional thresholds");
   squared=Math.max(...regional);
 }
 const out=new Uint8Array(plane),radius=Math.floor(Math.sqrt(squared));
 const inside=i=>code?data[i]===code:data[i]!==0;
 for(let layer=Math.max(0,z-radius);layer<=Math.min(depth-1,z+radius);layer++){
   const budget=squared-(layer-z)**2,reach=Math.floor(Math.sqrt(budget));
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const p=y*width+x,i=layer*plane+p;
     if(!inside(i))continue;
     if(layer===z&&!out[p])out[p]=1;
     if(x&&x<width-1&&y&&y<height-1&&layer&&layer<depth-1&&inside(i-1)&&inside(i+1)&&
        inside(i-width)&&inside(i+width)&&inside(i-plane)&&inside(i+plane))continue;
     for(let dy=-reach;dy<=reach;dy++){
       if(y+dy<0||y+dy>=height)continue;
       const dx=Math.floor(Math.sqrt(budget-dy*dy)),base=(y+dy)*width;
       for(let j=base+Math.max(0,x-dx);j<=base+Math.min(width-1,x+dx);j++){
         if(out[j]>=2)continue;
         if(regional){
           const group=regional.length===2?nearerSide(centre,j-base,y+dy,z):Number(j-base>=centre[0])+2*(y+dy>=centre[1])+4*(z>=centre[2]);
           if((j-base-x)**2+dy*dy+(layer-z)**2>regional[group])continue;
         }
         out[j]=2;
       }
     }
     if(layer===z)out[p]=3;
   }
 }
 return out;
}

function bilateralRadii(week,h,local,step,share=true){
 const band=historicalSurfaceBand(week,h,5,local,step);
 if(!band)return null;
 try{
   for(let i=0;i<=week-23;i++)
     if(bilateralBands.pins[i]!==tissueBands.pins[i]||bilateralBands.companions[i]!==tissueBands.companions[i])return null;
   const centres=w=>forecastCentres(i=>(brainCentres[i]??brainWeeks[i]).centres,w,h)
     .filter(r=>r.code===49||r.code===50).map(r=>local?r.capped:r.pooled);
   const samples={};
   for(let w=26;w+h<=week;w++){
     const {pair,parts}=bilateralBands.records[h][w][Number(local)];
     const global=tissueBands.records[h][w][5][Number(local)];
     if(JSON.stringify(pair)!==JSON.stringify(centres(w))||parts.length!==2||
        parts.some(a=>!Array.isArray(a)||!a.at(-1)||a.length>global.length||
          !a.every(n=>Number.isSafeInteger(n)&&n>=0))||
        global.some((n,i)=>(parts[0][i]??0)+(parts[1][i]??0)!==n))return null;
     // Add one average side-window of pooled evidence, using integer weights.
     samples[w]=parts.map(a=>share?global.map((n,i)=>n+2*band.windows*(a[i]??0)):a);
   }
   const limits=[0,1].map(i=>boundaryRadius(w=>samples[w][i],week,h)?.squared);
   const pair=centres(week);
   return pair[0][0]<67&&pair[1][0]>67&&limits.every(r=>Number.isInteger(r)&&r<=400)?{pair,limits}:null;
 }catch{return null}
}
function nearerSide(pair,x,y,z){
 const distance=p=>(p[0]-x)**2+(p[1]-y)**2+(p[2]-z)**2;
 return Number(distance(pair[1])<distance(pair[0]));
}
