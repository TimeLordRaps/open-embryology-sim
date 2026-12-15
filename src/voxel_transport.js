"use strict";
// Cell-centred diffusion on a rectangular grid with reflecting missing faces.
function isolatedReservoirLoss(law){
 if(!law?.volume||!law.exchange)return law;
 for(let i=0;i<law.exchange.length;i++)if(law.exchange[i]!==0)return law;
 for(let i=1;i<law.rates.length;i++)if(law.rates[i]!==law.rates[0])return law.rates;
 return law.rates[0];
}
function transportSteps(spacing,peak,time,loss,refine){
 loss=isolatedReservoirLoss(loss);
 const sum=spacing.reduce((s,h)=>s+peak/(h*h),0);
 const base=Math.max(1,Math.ceil(time*2.1*sum));
 if(typeof loss==="number"||(!peak&&!loss.volume)||!time)return refine*base;
 let highest=loss.flow?loss.flow*(loss.downstream?2:1)/loss.volume:0;
 if(loss.exchange){
   for(let i=0;i<loss.rates.length;i++)highest=Math.max(highest,loss.rates[i]+loss.exchange[i]);
 }else for(const k of loss)highest=Math.max(highest,k);
 // Stability alone can leave large splitting and transient errors.
 return refine*Math.max(4*base,Math.ceil(4*time*highest));
}
function diffuseField(initial,mask,dims,spacing,D,time,loss,method="euler",refine=1,minimumSteps=1,observe=null){
 const [w,h,d]=dims,N=w*h*d;
 if(dims.length!==3||dims.some(n=>!Number.isSafeInteger(n)||n<1)||N>1000000||
    initial.length!==N||mask.length!==N||spacing.length!==3||
    spacing.some(x=>!Number.isFinite(x)||x<1e-6||x>1e6)||
    !Number.isFinite(time)||time<0)
   throw RangeError("Invalid domain or parameters");
 const supply=loss?.exchange?loss:null;
 const kinetics=loss;
 if(supply){
   if(supply.exchange.length!==N||supply.rates?.length!==N||
      !Number.isFinite(supply.reservoir)||supply.reservoir<0||supply.reservoir>3)
      throw RangeError("Invalid reservoir or exchange grid");
   for(let i=0;i<N;i++){
     const e=supply.exchange[i];
     if(!Number.isFinite(e)||e<0||!Number.isFinite((e+supply.rates[i])*time))
       throw RangeError("Invalid exchange rate");
   }
   const isolated=isolatedReservoirLoss(supply);
   loss=isolated===supply?supply.rates:isolated;
 }
 const local=typeof loss!=="number";
 if(local&&loss?.length!==N)throw RangeError("Consumption grid mismatch");
 for(let i=0;i<(local?N:1);i++){
   const k=local?loss[i]:loss;
   if(!Number.isFinite(k)||k<0||!Number.isFinite(k*time))throw RangeError("Invalid consumption rate");
 }
 const varying=typeof D!=="number";
 if(varying&&D?.length!==N)throw RangeError("Diffusivity grid mismatch");
 let peak=varying?0:D;
 if(varying)for(let i=0;i<N;i++){
   if(!Number.isFinite(D[i])||D[i]<0)throw RangeError("Invalid local diffusivity");
   if(mask[i])peak=Math.max(peak,D[i]);
 }
 if(!Number.isFinite(peak)||peak<0)throw RangeError("Invalid diffusivity");
 const rates=Array.from(spacing,x=>peak/(x*x));
 if(!["euler","heun"].includes(method)||!Number.isSafeInteger(refine)||refine<1)throw RangeError("Invalid integration settings");
 if(!Number.isSafeInteger(minimumSteps)||minimumSteps<1)throw RangeError("Invalid minimum steps");
 const steps=Math.max(minimumSteps,transportSteps(spacing,peak,time,kinetics,refine));
 if(!Number.isSafeInteger(steps)||steps*N>30000000)throw RangeError("Reduce duration or diffusivity for this spacing and grid.");
 const [x,y,z]=rates.map(r=>r*(time/steps)),plane=w*h;
 let a=Float64Array.from(initial),b=new Float64Array(N),sum=0;
 for(let i=0;i<N;i++){
   if(!Number.isFinite(a[i])||a[i]<0||(!mask[i]&&a[i]))throw RangeError("Invalid initial field");
   sum+=a[i];
 }
 // Store each shared face once. Two half-cell diffusion resistances add in series.
 const wx=new Float64Array(N),wy=new Float64Array(N),wz=new Float64Array(N);
 function weight(i,j,base){
   if(!mask[j]||!base)return 0;
   if(!varying)return base;
   const lo=Math.min(D[i],D[j]),hi=Math.max(D[i],D[j]);
   return lo===0?0:base*(lo/peak)*(2/(1+lo/hi));
 }
 for(let i=0;i<N;i++)if(mask[i]){
   if(i%w<w-1)wx[i]=weight(i,i+1,x);
   if(Math.floor(i/w)%h<h-1)wy[i]=weight(i,i+w,y);
   if(i<N-plane)wz[i]=weight(i,i+plane,z);
 }
 function stage(a,b,average){
   // In stage two, b still holds the start of this time step at each destination.
   for(let i=0;i<N;i++)if(mask[i]){
     const c=a[i],u=i%w,v=Math.floor(i/w)%h;
     let delta=0;
     if(u&&mask[i-1])delta+=wx[i-1]*(a[i-1]-c);
     if(u<w-1&&mask[i+1])delta+=wx[i]*(a[i+1]-c);
     if(v&&mask[i-w])delta+=wy[i-w]*(a[i-w]-c);
     if(v<h-1&&mask[i+w])delta+=wy[i]*(a[i+w]-c);
     if(i>=plane&&mask[i-plane])delta+=wz[i-plane]*(a[i-plane]-c);
     if(i<N-plane&&mask[i+plane])delta+=wz[i]*(a[i+plane]-c);
     b[i]=average?0.5*(b[i]+(c+delta)):c+delta;
   }
 }
 // Spatially varying loss does not commute with diffusion. Apply exact
 // half steps on both sides and accumulate removed concentration directly.
 const dt=time/(2*steps);
 const finite=supply?.volume!=null;
 if(finite&&(!Number.isFinite(supply.volume)||supply.volume<=0))throw RangeError("Invalid finite reservoir volume");
 const flow=supply?.flow??0,inlet=supply?.inlet??0;
 if(!Number.isFinite(flow)||flow<0||(flow>0&&!finite)||!Number.isFinite(inlet)||inlet<0||inlet>3)
   throw RangeError("Invalid reservoir flow or inlet concentration");
 const totalRate=supply&&!finite?Float64Array.from(loss,(k,i)=>k+supply.exchange[i]):loss;
 const fraction=local?Float64Array.from(totalRate,k=>-Math.expm1(-k*dt)):null;
 const retain=local?Float64Array.from(totalRate,k=>Math.exp(-k*dt)):null;
 const equilibrium=supply&&!finite?Float64Array.from(totalRate,(k,i)=>k?supply.reservoir*(supply.exchange[i]/k):0):null;
 const integral=supply&&!finite?Float64Array.from(totalRate,(k,i)=>k?fraction[i]/k:dt):null;
 let incoming=0,outgoing=0;
 const factor=spacing.reduce((a,b)=>a*b,.001);
 const split=supply?.split,parallel=split!=null;
 const two=supply?.downstream!=null,serial=two&&!parallel;
 if(parallel&&(!two||!Number.isFinite(split)||split<0||split>1))throw RangeError("Invalid branch split");
 if(two&&(!finite||supply.downstream.length!==N))throw RangeError("Two stages require a finite volume and contact map");
 const pools=finite?Array(two?2:1).fill(supply.reservoir):[];
 const poolVolume=finite?supply.volume/pools.length:0;
 let transferred=0;
 const reservoirAmount=()=>finite?(pools[0]+(pools[1]||0))*poolVolume*.001:null;
 const branches=parallel?[split,1-split].map(share=>({share,entered:0,exited:0,toTissue:0,fromTissue:0})):null;
 const stages=()=>parallel?{branches:branches.map((branch,i)=>{
   const remaining=pools[i]*poolVolume*.001;
   const residual=remaining-reservoirInitial/2+branch.exited-branch.entered+branch.toTissue-branch.fromTissue;
   const scale=reservoirInitial/2+branch.entered+branch.fromTissue;
   if(!Number.isFinite(residual)||Math.abs(residual)>scale*1e-9)throw RangeError("Branch inventory imbalance");
   return {...branch,remaining,residual};
 })}:serial?{upstream:pools[0]*poolVolume*.001,downstream:pools[1]*poolVolume*.001,transferred}:null;
 const reservoirInitial=reservoirAmount();
 // Equal volume enters and leaves. Integrate the well-mixed outlet over
 // each half step instead of sampling the beginning or ending concentration.
 let flowIn=0,flowOut=0,flowHalf=null;
 if(flow>0&&parallel){
   const advances=branches.map(({share},i)=>{
     const turnover=share*flow/poolVolume*dt;
     if(!Number.isFinite(turnover))throw RangeError("Invalid branch turnover");
     const replaced=-Math.expm1(-turnover);
     const inletShare=turnover<1e-4?turnover*(.5-turnover*(1/6-turnover/24)):1-replaced/turnover;
     const passed=share*flow*dt*.001;
     return ()=>{
       const entered=passed*inlet,exited=passed*((1-inletShare)*pools[i]+inletShare*inlet);
       branches[i].entered+=entered;branches[i].exited+=exited;
       flowIn+=entered;flowOut+=exited;
       pools[i]=pools[i]*(1-replaced)+inlet*replaced;
     };
   });
   flowHalf=()=>{for(const advance of advances)advance()};
 }else if(flow>0){
   const turnover=(flow/poolVolume)*dt;
   if(!Number.isFinite(turnover))throw RangeError("Invalid flow turnover");
   const replaced=-Math.expm1(-turnover);
   const inletShare=turnover<1e-4?turnover*(.5-turnover*(1/6-turnover/24)):1-replaced/turnover;
   const passed=flow*dt*.001;
   // Exact equal-volume cascade. The second pool is driven by the
   // continuously changing first pool throughout this interval.
   const decay=Math.exp(-turnover),coupling=turnover*decay;
   const lag=turnover<1e-3?turnover**2*(.5-turnover/3+turnover**2/8-turnover**3/30):replaced-coupling;
   const upstreamShare=turnover?lag/turnover:0;
   const directShare=turnover<1e-3?turnover**2*(1/6-turnover/12+turnover**2/40):inletShare-upstreamShare;
   flowHalf=()=>{
     const upstreamOut=passed*((1-inletShare)*pools[0]+inletShare*inlet);
     flowIn+=passed*inlet;
     if(serial){
       transferred+=upstreamOut;
       flowOut+=passed*((1-inletShare)*pools[1]+upstreamShare*pools[0]+directShare*inlet);
       pools[1]=decay*pools[1]+coupling*pools[0]+lag*inlet;
     }else flowOut+=upstreamOut;
     pools[0]=pools[0]*decay+replaced*inlet;
   };
 }
 let exchangeHalf=null;
 if(finite){
   let rate=0;
   const groups=pools.map(()=>[]),exchanges=[];
   for(let i=0;i<N;i++)if(mask[i]&&supply.exchange[i]>0){
     if(rate&&rate!==supply.exchange[i])throw RangeError("Finite contacts must share one exchange rate");
     rate=supply.exchange[i];
     const group=two?supply.downstream[i]:0;
     if(group!==0&&group!==1)throw RangeError("Invalid contact group");
     groups[group].push(i);
   }
   for(const [index,contacts] of groups.entries()){
     if(!contacts.length)continue;
     // The contact mean and reservoir form two well-mixed compartments.
     // Individual deviations from the contact mean decay at the exchange rate.
     const ratio=contacts.length*factor*1000/poolVolume;
     const lambda=rate*(1+ratio);
     if(!Number.isFinite(lambda)||!Number.isFinite(lambda*dt))throw RangeError("Reservoir scale outside numerical range");
     const relax=-Math.expm1(-lambda*dt);
     const weight=relax/(1+ratio),back=relax*ratio/(1+ratio);
     const keep=Math.exp(-rate*dt),mix=Math.max(0,-Math.expm1(-rate*dt)-weight);
     const transient=relax/lambda;
     exchanges.push(()=>{
       const reservoir=pools[index];
       let mean=0;
       for(const i of contacts)mean+=a[i];
       mean/=contacts.length;
       const shared=reservoir/(1+ratio)+mean*(ratio/(1+ratio));
       const common=shared*Math.max(0,dt-transient);
       const toTissue=contacts.length*rate*(reservoir*transient+common);
       const fromTissue=contacts.length*rate*(mean*transient+common);
       incoming+=toTissue;outgoing+=fromTissue;
       if(parallel){
         branches[index].toTissue+=toTissue*factor;
         branches[index].fromTissue+=fromTissue*factor;
       }
       const offset=mix*mean+weight*reservoir;
       for(const i of contacts)a[i]=keep*a[i]+offset;
       pools[index]=(1-back)*reservoir+back*mean;
     });
   }
   exchangeHalf=()=>{for(const apply of exchanges)apply()};
 }
 let removed=0,compensation=0;
 function consume(){
   let subtotal=0,inflow=0,outflow=0;
   for(let i=0;i<N;i++)if(mask[i]){
     if(supply&&!finite&&supply.exchange[i]){
       // Exact integral of the local concentration over the half step.
       const exposure=a[i]*integral[i]+equilibrium[i]*Math.max(0,dt-integral[i]);
       inflow+=supply.exchange[i]*supply.reservoir*dt;
       outflow+=supply.exchange[i]*exposure;
       subtotal+=loss[i]*exposure;
       a[i]=a[i]*retain[i]+equilibrium[i]*fraction[i];
       continue;
     }
     const change=a[i]*fraction[i];
     a[i]*=retain[i];
     subtotal+=change;
   }
   incoming+=inflow;outgoing+=outflow;
   const adjusted=subtotal-compensation,total=removed+adjusted;
   compensation=(total-removed)-adjusted;
   removed=total;
 }
 function consumedAt(seconds){
   return factor*(local?removed:sum*(-Math.expm1(-loss*seconds)));
 }
 // Observe completed steps. Uniform loss commutes with diffusion.
 // Never pass the live integration buffers to observers.
 const intervals=Math.min(steps,32,Math.max(1,Math.floor(8000000/N)-1));
 let next=1;
 if(observe&&time>0)observe(0,0,a.slice(),0,0,0,reservoirAmount(),0,0,stages());
 for(let t=0;t<steps;t++){
   if(flowHalf)flowHalf();
   if(local)consume();
   if(exchangeHalf)exchangeHalf();
   stage(a,b,false);
   if(method==="heun")stage(b,a,true);
   else [a,b]=[b,a];
   if(exchangeHalf)exchangeHalf();
   if(local)consume();
   if(flowHalf)flowHalf();
   if(observe&&time>0&&next<intervals&&t+1===Math.round(steps*next/intervals)){
     const elapsed=time*((t+1)/steps),attenuation=local?1:Math.exp(-loss*elapsed);
     const sample=a.slice();
     for(let j=0;j<N;j++)sample[j]*=attenuation;
     observe(t+1,elapsed,sample,consumedAt(elapsed),incoming*factor,outgoing*factor,reservoirAmount(),flowIn,flowOut,stages());
     next++;
   }
 }
 const survival=local?1:Math.exp(-loss*time);
 let end=0;
 for(let i=0;i<N;i++){
   a[i]*=survival;
   if(!(a[i]>=0))throw RangeError("Negative or undefined concentration");
   end+=a[i];
 }
 const supplied=incoming*factor,returned=outgoing*factor;
 const consumed=consumedAt(time),residual=(end-sum)*factor+consumed+returned-supplied;
 if(!Number.isFinite(factor*sum)||!(Number.isFinite(residual)&&Math.abs(residual)<=(sum*factor+supplied)*1e-9))throw RangeError("Balance failure");
 const reservoirRemaining=reservoirAmount();
 const combinedResidual=finite?((end-sum)*factor+consumed)+(reservoirRemaining-reservoirInitial)+(flowOut-flowIn):null;
 if(finite&&(pools.some(c=>!(c>=0))||!Number.isFinite(combinedResidual)||
   Math.abs(combinedResidual)>(sum*factor+reservoirInitial+flowIn)*1e-9))throw RangeError("Combined inventory imbalance");
 if(observe)observe(time===0?0:steps,time,a.slice(),consumed,supplied,returned,reservoirRemaining,flowIn,flowOut,stages());
 return {field:a,steps,method,refine,initial:sum*factor,remaining:end*factor,consumed,supplied,returned,residual,reservoirInitial,reservoirRemaining,flowIn,flowOut,combinedResidual,stageAttomoles:stages()};
}
// Split each cell into eight equal children without inventing new label boundaries.
function compareTransportGrid(initial,mask,dims,spacing,D,time,loss,method,refine,onFields=null){
 const [w,h,d]=dims,N=w*h*d;
 if(N>125000)throw RangeError("Eight children per cell exceed the one million cell limit.");
 const source=new Uint32Array(8*N);
 for(let z=0,k=0;z<2*d;z++)for(let y=0;y<2*h;y++)for(let x=0;x<2*w;x++)
   source[k++]=(x>>1)+w*((y>>1)+h*(z>>1));
 const fine=diffuseField(Float64Array.from(source,i=>initial[i]),Uint8Array.from(source,i=>mask[i]),
   dims.map(n=>2*n),spacing.map(x=>x/2),Float64Array.from(source,i=>D[i]),time,
   loss.exchange?{rates:Float64Array.from(source,i=>loss.rates[i]),exchange:Float64Array.from(source,i=>loss.exchange[i]),
     split:loss.split,downstream:loss.downstream?Uint8Array.from(source,i=>loss.downstream[i]):null,
     reservoir:loss.reservoir,volume:loss.volume,flow:loss.flow,inlet:loss.inlet}:typeof loss==="number"?loss:Float64Array.from(source,i=>loss[i]),method,refine);
 const coarse=diffuseField(initial,mask,dims,spacing,D,time,loss,method,refine,fine.steps);
 if(coarse.steps!==fine.steps)throw Error("Time steps differ");
 const mean=new Float64Array(N);
 for(let i=0;i<source.length;i++)mean[source[i]]+=fine.field[i]/8;
 let peak=0,squares=0,count=0,index=null;
 for(let i=0;i<N;i++)if(mask[i]){
   const change=Math.abs(mean[i]-coarse.field[i]);
   count++;squares+=change*change;
   if(change>peak){peak=change;index=i}
 }
 if(!count)throw Error("Empty domain");
 if(onFields)onFields(coarse.field,mean);
 return {steps:fine.steps,maximum:peak,rootMeanSquare:Math.sqrt(squares/count),
   unit:"micromoles per litre",worstCellXYZ:index===null?null:[index%w,Math.floor(index/w)%h,Math.floor(index/(w*h))]};
}
// Move the diffusivity assignment by one shared face while keeping the
// starting inventory, exterior and physical coordinates fixed.
function boundaryVariants(values,mask,dims,selected){
 const [w,h,d]=dims,plane=w*h,N=plane*d;
 if(values.length!==N||mask.length!==N)throw RangeError("Boundary grid mismatch");
 const inner=new Uint8Array(N),outer=new Uint8Array(N);
 let count=0,total=0;
 function pair(i,j){
   if(!mask[j]||(values[i]===selected)===(values[j]===selected))return;
   inner[values[i]===selected?i:j]=1;
   outer[values[i]===selected?j:i]=1;
 }
 for(let i=0;i<N;i++)if(mask[i]){
   total++;
   if(values[i]===selected)count++;
   if(i%w<w-1)pair(i,i+1);
   if(Math.floor(i/w)%h<h-1)pair(i,i+w);
   if(i<N-plane)pair(i,i+plane);
 }
 const removed=inner.reduce((a,b)=>a+b,0),added=outer.reduce((a,b)=>a+b,0);
 if(!removed)throw RangeError("No included face crosses the selection.");
 return {inner,outer,removed,added,count,total};
}

// Local closed diffusion experiment around one depth interface.
// Distances in face crossings within one conducting mask. Never traverse a union of masks.
function probeDistances(mask,width,probe){
 const plane=width*width,dist=new Int32Array(mask.length).fill(-1),queue=new Int32Array(mask.length);
 if(!mask[probe])throw RangeError("Probe outside conducting region");
 let tail=1;
 queue[0]=probe;dist[probe]=0;
 for(let head=0;head<tail;head++){
   const i=queue[head],x=i%width,y=Math.floor(i/width)%width;
   function visit(j){
     if(mask[j]&&dist[j]===-1){dist[j]=dist[i]+1;queue[tail++]=j}
   }
   if(x)visit(i-1);
   if(x+1<width)visit(i+1);
   if(y)visit(i-width);
   if(y+1<width)visit(i+width);
   if(i>=plane)visit(i-plane);
   if(i+plane<mask.length)visit(i+plane);
 }
 return dist;
}
function explainDirection(s){
 if(s.result!=="UNKNOWN")return s.result==="REVERSED"?"reversed":"same sign";
 return "unknown ("+[s.original.length?"original: "+s.original.join(", "):"",
   s.fixed.length?"fixed: "+s.fixed.join(", "):""].filter(Boolean).join(" / ")+")";
}
// The selected side diffuses. Only the connected context at this face forms a pool.
function contactPool(initial,width,probe,spacing,seconds,rate,reservoir,minimum){
 const plane=width*width,upper=probe+plane,side=initial[probe]===1?probe:upper;
 const seed=side===probe?upper:probe;
 if(initial[side]!==1||initial[seed]!==3)throw RangeError("Missing interface");
 const tissue=Uint8Array.from(initial,c=>c===1);
 const pool=probeDistances(Uint8Array.from(initial,c=>c===3),width,seed);
 const exchange=new Float64Array(initial.length);
 let cells=0,contacts=0,faces=0;
 for(let i=0;i<initial.length;i++){
   if(pool[i]>=0)cells++;
   if(!tissue[i])continue;
   const x=i%width,y=Math.floor(i/width)%width;
   const count=(x>0&&pool[i-1]>=0)+(x+1<width&&pool[i+1]>=0)+
     (y>0&&pool[i-width]>=0)+(y+1<width&&pool[i+width]>=0)+
     (pool[i-plane]>=0)+(pool[i+plane]>=0);
   if(count){exchange[i]=.05;contacts++;faces+=count}
 }
 const volume=cells*spacing.reduce((p,h)=>p*h,1);
 const law={rates:Float64Array.from(tissue,m=>m*rate),exchange,reservoir,volume,flow:0,inlet:0};
 const size=[width,width,initial.length/plane];
 const count=Math.max(minimum,transportSteps(spacing,10,seconds,law,1));
 const solve=n=>diffuseField(tissue,tissue,size,spacing,10,seconds,law,"heun",1,n);
 const low=solve(count),high=solve(2*count);
 return {model:"contact-pool-1",poolCells:cells,contactCells:contacts,sharedFaces:faces,
   volumeCubicMicrometres:volume,tissueSide:side===probe?"lower":"higher",
   exchangePerSecond:.05,consumptionPerSecond:rate,steps:high.steps,
   concentration:high.field[side],poolConcentration:high.reservoirRemaining*1000/volume,
   concentrationStepChange:Math.abs(low.field[side]-high.field[side]),
   poolStepChange:Math.abs(low.reservoirRemaining-high.reservoirRemaining)*1000/volume,
   initial:high.initial,remaining:high.remaining,consumed:high.consumed,netToTissue:high.supplied-high.returned,
   reservoirInitial:high.reservoirInitial,reservoirRemaining:high.reservoirRemaining,combinedResidual:high.combinedResidual};
}
function depthPatch(values,dims,spacing,review,seconds=1,consumption=null,reservoir=3){
 if(![null,0,1,3].includes(reservoir))throw RangeError("Unsupported local reservoir");
 if(consumption&&(!Array.isArray(consumption)||consumption.length!==2||
    !consumption.every(k=>Number.isFinite(k)&&k>=0&&k<=1)))throw RangeError("Invalid local consumption");
 if(![.25,1,4].includes(seconds))throw RangeError("Unsupported patch duration");
 const [w,h,d]=dims,[a,b]=review.labels,k=review.face.lowerIndex;
 const x=k%w,y=Math.floor(k/w)%h,z=Math.floor(k/(w*h));
 if(!Number.isSafeInteger(k)||x<6||x+6>=w||y<6||y+6>=h||z<4||z+5>=d||
    !a||!b||a===b||!((values[k]===a&&values[k+w*h]===b)||(values[k]===b&&values[k+w*h]===a)))
   throw RangeError("Incomplete patch or invalid contact");
 const steps=Math.max(32,32*seconds,transportSteps(spacing,10,seconds,0,1));
 if(steps>256)throw RangeError("Patch step budget exceeded");
 function windowAt(r){
 const width=2*r+1,plane=width*width,size=[width,width,2*r],length=plane*2*r;
 const probe=(r-1)*plane+r*width+r;
 const scenarios=[],masks=[];
 let reaction=null;
 let common,baseDistances;
 for(const [direction,dx,dy] of [["base",0,0],["left",-1,0],["right",1,0],["up",0,-1],["down",0,1]]){
   const mask=new Uint8Array(length),initial=new Float64Array(length);
   let selected=0,context=0,contacts=0;
   for(let i=0;i<length;i++){
     const dz=Math.floor(i/plane)-r+1;
     const label=values[k+i%width-r+w*(Math.floor(i/width)%width-r+h*dz)+(dz>0?dx+w*dy:0)];
     if(label!==a&&label!==b)continue;
     mask[i]=1;initial[i]=label===a?1:3;
     if(label===a)selected++;else context++;
     if(dz===1&&mask[i-plane]&&initial[i-plane]!==initial[i])contacts++;
   }
   masks.push(mask);
   const distances=probeDistances(mask,width,probe);
   baseDistances??=distances;
   let changedCells=0,reachableChanges=0,nearestSteps=null;
   for(let j=0;j<length;j++)if(mask[j]!==masks[0][j]){
     changedCells++;
     const hops=mask[j]?distances[j]:baseDistances[j];
     if(hops>=0){
       reachableChanges++;
       nearestSteps=Math.min(nearestSteps??Infinity,hops);
     }
   }
   if(!common)common=initial.slice();
   else for(let i=0;i<length;i++)if(!mask[i])common[i]=0;
   const run=n=>diffuseField(initial,mask,size,spacing,10,seconds,0,"heun",1,n);
   const coarse=run(steps),fine=run(steps*2);
   if(direction==="base"&&consumption){
     const rates=initial.map(c=>c===0?0:consumption[c===1?0:1]);
     const count=Math.max(steps,transportSteps(spacing,10,seconds,rates,1));
     const solve=n=>diffuseField(initial,mask,size,spacing,10,seconds,rates,"heun",1,n);
     const low=solve(count),high=solve(count*2);
     reaction={ratesPerSecond:consumption,steps:high.steps,initial:high.initial,remaining:high.remaining,
       consumed:high.consumed,residual:high.residual,concentration:high.field[probe],
       changeFromDiffusion:high.field[probe]-fine.field[probe],
       concentrationStepChange:Math.abs(high.field[probe]-low.field[probe]),
       remainingStepChange:Math.abs(high.remaining-low.remaining)};
     if(reservoir!==null){
       const law={rates,reservoir,exchange:initial.map(c=>c===3 ? .05 : 0)};
       const n=Math.max(count,transportSteps(spacing,10,seconds,law,1));
       const coupled=m=>diffuseField(initial,mask,size,spacing,10,seconds,law,"heun",1,m);
       const rough=coupled(n),fineOpen=coupled(2*n);
       reaction.exchange={model:"fixed-context-reservoir-1",contextLabel:b,contextCells:context,
         reservoirMicromolesPerLitre:reservoir,ratePerSecond:.05,steps:fineOpen.steps,
         concentration:fineOpen.field[probe],changeFromClosed:fineOpen.field[probe]-high.field[probe],
         supplied:fineOpen.supplied,returned:fineOpen.returned,net:fineOpen.supplied-fineOpen.returned,
         consumed:fineOpen.consumed,remaining:fineOpen.remaining,residual:fineOpen.residual,
         concentrationStepChange:Math.abs(fineOpen.field[probe]-rough.field[probe]),
         remainingStepChange:Math.abs(fineOpen.remaining-rough.remaining)};
       // Compare equal initial pools, with and without external turnover.
       if(context){
         const volume=context*spacing.reduce((p,h)=>p*h,1)/4;
         reaction.contactPool=contactPool(initial,width,probe,spacing,seconds,consumption[0],reservoir,steps);
         reaction.finitePools=[0,.25].map(turnover=>{
           const supply={...law,volume,flow:turnover*volume,inlet:reservoir};
           const steps=Math.max(n,transportSteps(spacing,10,seconds,supply,1));
           const runPool=m=>diffuseField(initial,mask,size,spacing,10,seconds,supply,"heun",1,m);
           const coarsePool=runPool(steps),pool=runPool(2*steps);
           const final=q=>q.reservoirRemaining*1000/volume;
           return {model:"finite-context-pool-1",volumeCubicMicrometres:volume,turnoverPerSecond:turnover,
             flowCubicMicrometresPerSecond:supply.flow,inletMicromolesPerLitre:reservoir,steps:pool.steps,
             concentration:pool.field[probe],poolConcentration:final(pool),
             reservoirInitial:pool.reservoirInitial,reservoirRemaining:pool.reservoirRemaining,
             flowIn:pool.flowIn,flowOut:pool.flowOut,netToTissue:pool.supplied-pool.returned,
             remaining:pool.remaining,consumed:pool.consumed,combinedResidual:pool.combinedResidual,
             concentrationStepChange:Math.abs(pool.field[probe]-coarsePool.field[probe]),
             poolStepChange:Math.abs(final(pool)-final(coarsePool)),
             remainingStepChange:Math.abs(pool.remaining-coarsePool.remaining)};
         });
       }
     }
   }
   const concentration=fine.field[probe],coarseValue=coarse.field[probe];
   const change=concentration-(scenarios[0]?.concentration??concentration);
   const stepChange=Math.abs(change-(coarseValue-(scenarios[0]?.coarseValue??coarseValue)));
   scenarios.push({direction,changedCells,reachableChanges,nearestSteps,selected,context,contacts,concentration,coarseValue,change,stepChange,
     initial:fine.initial,remaining:fine.remaining,residual:fine.residual});
 }
 // Fixed starting field on the common cells. Extra conducting sites start empty.
 for(const [i,mask] of masks.entries()){
   const run=n=>diffuseField(common,mask,size,spacing,10,seconds,0,"heun",1,n);
   const coarse=run(steps),fine=run(2*steps),base=scenarios[0].control;
   const concentration=fine.field[probe],coarseValue=coarse.field[probe];
   const change=base?concentration-base.concentration:0;
   const stepChange=base?Math.abs(change-(coarseValue-base.coarseValue)):0;
   scenarios[i].control={concentration,coarseValue,change,stepChange,initial:fine.initial,residual:fine.residual,
     startingFieldContrast:scenarios[i].change-change};
 }
 return {size,scenarios,reaction};
 }
 const central=windowAt(5),small=windowAt(3);
 const large=x>=8&&x+8<w&&y>=8&&y+8<h&&z>=6&&z+7<d?windowAt(7):null;
 function compare(first,second){
   if(!second)return null;
   const maxDelta=(key,control)=>Math.max(...first.scenarios.map((s,i)=>{
     const t=second.scenarios[i];
     return Math.abs(control?s.control[key]-t.control[key]:s[key]-t[key]);
   }));
   return {probe:maxDelta("concentration",false),effect:maxDelta("change",false),
     fixedProbe:maxDelta("concentration",true),fixedEffect:maxDelta("change",true)};
 }
 const directionScreen=central.scenarios.slice(1).map((s,i)=>{
   const t=large?.scenarios[i+1];
   function assess(u,v){
     if(!v)return ["missing window"];
     const reasons=[],signal=Math.min(Math.abs(u.change),Math.abs(v.change));
     if(signal<=1e-10)reasons.push("signal floor");
     if(Math.sign(u.change)!==Math.sign(v.change))reasons.push("sign disagreement");
     if(signal>0&&signal<=10*Math.max(u.stepChange,v.stepChange))reasons.push("time refinement");
     if(signal>0&&signal<=2*Math.abs(u.change-v.change))reasons.push("window sensitivity");
     return reasons;
   }
   const original=assess(s,t),fixed=assess(s.control,t?.control);
   if(t&&s.changedCells===0&&t.changedCells===0)fixed.push("unchanged conducting cells");
   else if(t&&s.reachableChanges===0&&t.reachableChanges===0)fixed.push("changes disconnected from probe");
   else if(t&&fixed.includes("signal floor")){
     const describe=q=>q.nearestSteps===null?(q.changedCells?"disconnected":"unchanged"):q.nearestSteps+" faces";
     fixed.push("nearest change in 11 and 15 cell windows: "+describe(s)+" and "+describe(t));
   }
   const result=original.length||fixed.length?"UNKNOWN":
     (s.change*s.control.change<0?"REVERSED":"SAME_SIGN");
   const floorMargin=(u,v)=>v?Math.min(Math.abs(u.change),Math.abs(v.change))-1e-10:null;
   return {direction:s.direction,result,original,fixed,
     floorMargin:{original:floorMargin(s,t),fixed:floorMargin(s.control,t?.control)}};
 });
 return {model:"depth-patch-6",signalFloor:1e-10,directionScreen,humanRequirements:"UNKNOWN",labels:[a,b],probe:[x,y,z],size:central.size,reaction:central.reaction,
   controlDefinition:"Unshifted concentrations on cells active in all five configurations, zero elsewhere",
   windows:{small,large,smallToCentral:compare(small,central),centralToLarge:compare(central,large)},
   spacingMicrometres:spacing,coarseSteps:steps,fineSteps:2*steps,seconds,diffusivitySquareMicrometresPerSecond:10,
   initialMicromolesPerLitre:[1,3],amountUnit:"attomole",concentrationUnit:"micromoles per litre",scenarios:central.scenarios};
}

function compareBoundary(values,mask,dims,spacing,selected,initial,selectedD,otherD,time,loss,method,refine,onFields){
 const {inner,outer,removed,added,count,total}=boundaryVariants(values,mask,dims,selected);
 // Match the original two-class stability limit even if one class disappears.
 const peak=Math.max(selectedD,otherD);
 const steps=transportSteps(spacing,peak,time,loss,refine);
 const solve=expand=>{
   const D=Float64Array.from(values,(v,i)=>
     (expand?(v===selected||outer[i]):(v===selected&&!inner[i]))?selectedD:otherD);
   return diffuseField(initial,mask,dims,spacing,D,time,loss,method,refine,steps);
 };
 const a=solve(false),b=solve(true);
 if(a.steps!==steps||b.steps!==steps)throw Error("Time steps differ");
 let maximum=0,index=null,squares=0,fixedA=0,fixedB=0;
 for(let i=0;i<values.length;i++)if(mask[i]){
   const change=Math.abs(a.field[i]-b.field[i]);
   squares+=change*change;
   if(change>maximum){maximum=change;index=i}
   if(values[i]===selected){fixedA+=a.field[i];fixedB+=b.field[i]}
 }
 const factor=spacing.reduce((a,b)=>a*b,.001),[w,h]=dims;
 onFields(a.field,b.field);
 return {model:"one-face-diffusivity-1",steps,maximum,rootMeanSquare:Math.sqrt(squares/total),
   unit:"micromoles per litre",worstCellXYZ:index===null?null:[index%w,Math.floor(index/w)%h,Math.floor(index/(w*h))],
   originalCells:count,includedCells:total,contractedCells:count-removed,expandedCells:count+added,
   originalRegionAttomoles:{contracted:fixedA*factor,expanded:fixedB*factor}};
}
if(typeof module!=="undefined")module.exports={probeDistances,depthPatch,diffuseField,compareTransportGrid,boundaryVariants,compareBoundary};

function parseAnnotation(buffer,dims){
 const n=dims.reduce((a,b)=>a*b,1);
 if(n>1000000||buffer.byteLength!==48+2*n)throw Error("Annotation size mismatch.");
 const header=new DataView(buffer);
 if(header.getUint32(0)!==0x4f455331||dims.some((s,i)=>header.getUint32(4+4*i,true)!==s))
   throw Error("Expected a packed .oes annotation with identical dimensions.");
 return Uint16Array.from({length:n},(_,i)=>header.getUint16(48+2*i,true));
}

// Compare numeric codes on the entire lattice. Transform descriptions map
// first-volume coordinates to second-volume coordinates, without resampling.
function alignmentScreen(first,second,dims,spacing){
 const [w,h,d]=dims,n=w*h*d;
 if(first.length!==n||second.length!==n||dims.length!==3||spacing.length!==3||
    dims.some(x=>!Number.isSafeInteger(x)||x<1)||spacing.some(x=>!Number.isFinite(x)||x<=0))
   throw Error("Invalid comparison geometry.");
 const strides=[1,w,w*h];
 let original=0;
 for(let i=0;i<n;i++)if(first[i]!==second[i])original++;
 let best=original,example=null,ties=0,tested=0;
 function record(score,transform){
   tested++;
   if(score<best){best=score;example=transform;ties=1}
   else if(score===best){ties++;example??=transform}
 }
 for(const axes of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
   if(axes.some((axis,i)=>dims[i]!==dims[axis]||spacing[i]!==spacing[axis]))continue;
   for(let bits=0;bits<8;bits++){
     if(!bits&&axes[0]===0&&axes[1]===1)continue;
     const flips=axes.map((_,i)=>!!(bits&(1<<i)));
     const [dx,dy,dz]=axes.map((axis,i)=>strides[axis]*(flips[i]?-1:1));
     let start=0,score=0;
     for(let i=0;i<3;i++)if(flips[i])start+=(dims[i]-1)*strides[axes[i]];
     for(let z=0,i=0;z<d;z++)for(let y=0;y<h;y++){
       let j=start+z*dz+y*dy;
       for(let x=0;x<w;x++,i++,j+=dx)if(first[i]!==second[j])score++;
     }
     record(score,{axes,flips});
   }
 }
 // Zero-extend both arrays. Include the displaced far face in the score
 // so a shift cannot improve agreement merely by cropping nonzero cells.
 for(let axis=0;axis<3;axis++)for(const shift of [-1,1]){
   const stride=strides[axis],edge=shift===1?dims[axis]-1:0;
   let score=0;
   for(let i=0;i<n;i++){
     const p=Math.floor(i/stride)%dims[axis];
     if(first[i]!== (p===edge?0:second[i+shift*stride]))score++;
     if(p===dims[axis]-1-edge&&second[i]!==0)score++;
   }
   record(score,{axis,shift});
 }
 return {status:best<original?"REVIEW":ties?"AMBIGUOUS":"NO_BETTER_MATCH",
   originalMismatches:original,minimumMismatches:best,tested,alternativeMinima:ties,example};
}
if(typeof module!=="undefined")module.exports.alignmentScreen=alignmentScreen;

function describePlacement(example){
 const names=["horizontal","vertical","depth"];
 if("shift" in example)return "Sample the second volume one cell "+(example.shift>0?"forward":"backward")+
   " along its "+names[example.axis]+" axis.";
 return "First to second axis mapping · "+example.axes.map((axis,i)=>
   names[i]+" → "+names[axis]+(example.flips[i]?" reversed":"")).join(", ")+".";
}
function annotationStats(values,alternate,selected,excluded){
 if(values.length!==alternate.length||excluded.has(selected))throw Error("Invalid selection or dimensions.");
 let original=0,second=0,shared=0,included=0;
 for(let i=0;i<values.length;i++){
   if(excluded.has(values[i])!==excluded.has(alternate[i]))throw Error("Included volume differs. Check exterior labels and alignment.");
   if(excluded.has(values[i]))continue;
   included++;
   const a=values[i]===selected,b=alternate[i]===selected;
   original+=a;second+=b;shared+=a&&b;
 }
 if(!original||!second)throw Error("Selected label missing from one annotation.");
 return {original,second,shared,included,changed:original+second-2*shared,dice:2*shared/(original+second)};
}

// Pull second-volume labels into first-grid centres. All trials use the
// same intersection, with reflecting faces wherever coverage is lost.
function registrationTransport(values,second,dims,selected,excluded,fit,selectedD,otherD,time,loss,method,refine,storeFields){
 const build=typeof module==="undefined"?omissionDeltas:require("./landmark").omissionDeltas;
 const {full,folds,reason}=build(fit,"first");
 if(reason)throw Error(reason);
 const spacing=fit.spacingMicrometresXYZ,[sx,sy,sz]=spacing,[w,h,d]=dims,N=w*h*d;
 const steps=transportSteps(spacing,Math.max(selectedD,otherD),time,loss,refine);
 if((folds.length+1)*N*steps>30000000)throw Error("Reduce duration or diffusivity for the full set of landmark trials.");
 const mask=Uint8Array.from(values,v=>!excluded.has(v));
 const original=mask.reduce((s,v)=>s+v,0);
 const trials=[{line:null},...folds].map(({line,delta})=>{
   const [a,b,c,t]=full.map((col,j)=>col.map((v,k)=>v+(delta?delta[j][k]:0)));
   const chosen=new Uint8Array(N);
   for(let i=0;i<N;i++)if(mask[i]){
     const x=(i%w)*sx,y=(Math.floor(i/w)%h)*sy,z=Math.floor(i/(w*h))*sz;
     const u=Math.round((a[0]*x+b[0]*y+c[0]*z+t[0])/sx);
     const v=Math.round((a[1]*x+b[1]*y+c[1]*z+t[1])/sy);
     const q=Math.round((a[2]*x+b[2]*y+c[2]*z+t[2])/sz);
     if(u<0||u>=w||v<0||v>=h||q<0||q>=d){mask[i]=0;continue}
     const label=second[u+w*(v+h*q)];
     if(excluded.has(label))mask[i]=0;
     else chosen[i]=+(label===selected);
   }
   return {line,chosen};
 });
 const included=mask.reduce((s,v)=>s+v,0);
 const retained=mask.reduce((s,v,i)=>s+(v&&values[i]===selected?1:0),0);
 if(!retained)throw Error("No selected cells in common coverage.");
 const initial=Float64Array.from(mask,(v,i)=>v?(values[i]===selected?1:3):0);
 const factor=sx*sy*sz*.001;
 let base,peak=0,index=null;
 const envelope=new Float64Array(N),influence=new Uint16Array(N),records=[];
 for(const {line,chosen} of trials){
   let assigned=0;
   const D=Float64Array.from(chosen,(v,i)=>{
     if(v&&mask[i])assigned++;
     return v?selectedD:otherD;
   });
   if(!assigned)throw Error("Selected label missing from a resampled trial.");
   const result=diffuseField(initial,mask,dims,spacing,D,time,loss,method,refine,steps);
   if(result.steps!==steps)throw Error("Time steps differ.");
   if(!base){base=result.field;envelope.set(base)}
   let amount=0,maximum=0;
   for(let i=0;i<N;i++)if(mask[i]){
     if(values[i]===selected)amount+=result.field[i];
     const change=Math.abs(result.field[i]-base[i]);
     maximum=Math.max(maximum,change);
     if(change>Math.abs(envelope[i]-base[i])){
       envelope[i]=result.field[i];influence[i]=line;
       if(change>peak){peak=change;index=i}
     }
   }
   records.push({omittedPair:line,assigned,selectedAttomoles:amount*factor,maximum,residualAttomoles:result.residual});
 }
 let squares=0;
 for(let i=0;i<N;i++)squares+=(envelope[i]-base[i])**2;
 storeFields({parent:base,children:envelope,influence,mask});
 return {model:"rigid-omission-transport-1",registration:"UNKNOWN",secondFileSHA256:fit.secondFileSHA256,
   steps,original,included,retained,records,unit:"micromoles per litre",maximum:peak,
   rootMeanSquare:Math.sqrt(squares/included),worstCellXYZ:index===null?null:[index%w,Math.floor(index/w)%h,Math.floor(index/(w*h))]};
}

if(typeof module!=="undefined")module.exports.registrationTransport=registrationTransport;

// Steady Poiseuille flow in an ideal feeder and two parallel tubes.
// With length and radius in micrometres, conductance is cubic micrometres
// per second per pascal when viscosity is converted to pascal seconds.
// Depth-normal sections only. Require contiguous runs along both transverse axes.
function sectionTube(data,dims,spacing,label){
 const [w,h,d]=dims,[dx,dy,dz]=spacing;
 if(dims.length!==3||spacing.length!==3||dims.some(n=>!Number.isSafeInteger(n)||n<1)||
    data.length!==w*h*d||spacing.some(n=>!Number.isFinite(n)||n<=0)||!Number.isSafeInteger(label)||label<=0)
   throw RangeError("Invalid section grid or label.");
 const areas=[],last=new Int32Array(w);
 let first=-1,minimum=Infinity,narrowest=-1,series=0;
 for(let z=0;z<d;z++){
   let count=0,overlap=false,left=-1,right=-1,previous=-1;
   last.fill(-1);
   for(let y=0;y<h;y++){
     let start=-1,end=-1;
     for(let x=0;x<w;x++){
       const i=x+w*(y+h*z);
       if(data[i]!==label)continue;
       if(!x||!y||x===w-1||y===h-1)throw Error("Branch touches a transverse image edge.");
       if((end>=0&&end!==x-1)||(last[x]>=0&&last[x]!==y-1))throw Error("Branch section has multiple runs or holes.");
       if(start<0)start=x;
       end=x;last[x]=y;count++;
       if(z&&data[i-w*h]===label)overlap=true;
     }
     if(start<0)continue;
     if(previous>=0&&(previous!==y-1||start>right||end<left))throw Error("Disconnected branch section.");
     previous=y;left=start;right=end;
   }
   if(!count)continue;
   if(first<0)first=z;
   else if(!overlap||z!==first+areas.length)throw Error("Branch sections must overlap without gaps.");
   const area=count*dx*dy;
   areas.push(area);
   series+=dz*(Math.PI/area)**2;
   if(area<minimum){minimum=area;narrowest=z;}
 }
 if(areas.length<2)throw Error("Each branch needs at least two depth sections.");
 const length=areas.length*dz,radius=(length/series)**.25;
 if(!Number.isFinite(length+radius)||!(radius>0))throw RangeError("Section scale exceeds precision.");
 return {label,firstDepthIndex:first,narrowestDepthIndex:narrowest,areasSquareMicrometres:areas,
   lengthMicrometres:length,effectiveRadiusMicrometres:radius};
}
if(typeof module!=="undefined")module.exports.sectionTube=sectionTube;

function pressureBranches(drop,viscosity,radii,lengths){
 if(!Number.isFinite(drop)||drop<0||drop>1e6||!Number.isFinite(viscosity)||viscosity<.001||viscosity>1000||
    radii.length!==3||lengths.length!==3||[...radii,...lengths].some(v=>!Number.isFinite(v)||v<.01||v>1e6))
   throw RangeError("Invalid tube dimensions, pressure or viscosity.");
 const conductance=radii.map((r,i)=>Math.PI*r**4/(8*viscosity*.001*lengths[i]));
 const [feed,a,b]=conductance,split=a/(a+b);
 const junction=drop*feed/(feed+a+b),feederDrop=drop*(a+b)/(feed+a+b);
 const flows=[a*junction,b*junction],total=flows[0]+flows[1];
 if(!(split>0&&split<1)||!Number.isFinite(total)||Math.abs(total-feed*feederDrop)>1e-10*total||
    flows.some((v,i)=>Math.abs(total*(i?1-split:split)-v)>v*1e-9))
    throw RangeError("Branch contrast exceeds numerical precision.");
 return {model:"steady-rigid-tubes-1",dropPascals:drop,viscosityMillipascalSeconds:viscosity,
   order:["feeder","first","second"],radiiMicrometres:radii,lengthsMicrometres:lengths,
   conductanceCubicMicrometresPerSecondPerPascal:conductance,junctionAboveOutletPascals:junction,
   feederDropPascals:feederDrop,branchCubicMicrometresPerSecond:flows,total,split};
}
if(typeof module!=="undefined")module.exports.pressureBranches=pressureBranches;

// Move one contact boundary at a time, preserving axial endpoints and the other branch.
function sectionSensitivity(values,dims,spacing,base){
 const [w,h]=dims,plane=w*h,rows=[];
 const {sectionProfiles:profiles,radiiMicrometres:r,lengthsMicrometres:l}=base;
 for(const [k,p] of profiles.entries())for(const change of ["contract","expand"]){
   const row={label:p.label,change,status:"UNKNOWN"};
   rows.push(row);
   try{
     const mask=new Uint8Array(values.length),expand=change==="expand";
     for(let i=0;i<values.length;i++){
       if(values[i]!==p.label)continue;
       let interior=true;
       for(const j of [i-1,i+1,i-w,i+w]){
         if(values[j]===p.label)continue;
         interior=false;
         if(expand){
           if(values[j]===profiles[1-k].label)throw RangeError("Would overlap the other branch.");
           mask[j]=1;
         }
       }
       mask[i]=Number(expand||interior);
     }
     for(let z=p.firstDepthIndex;z<p.firstDepthIndex+p.areasSquareMicrometres.length;z++)
       if(!mask.subarray(z*plane,(z+1)*plane).includes(1))throw RangeError("A section disappears.");
     const variant=sectionTube(mask,dims,spacing,1),radii=r.slice();
     radii[k+1]=variant.effectiveRadiusMicrometres;
     const result=pressureBranches(base.dropPascals,base.viscosityMillipascalSeconds,radii,l);
     Object.assign(row,{status:"CALCULATED",effectiveRadiusMicrometres:radii[k+1],
       firstConductanceFraction:result.split,totalCubicMicrometresPerSecond:result.total});
   }catch(error){
     if(!(error instanceof RangeError)&&!error.message.startsWith("Branch ")&&!error.message.startsWith("Disconnected branch"))throw error;
     row.reason=error.message;
   }
 }
 return {model:"single-branch-four-neighbor-1",rows};
}
if(typeof module!=="undefined")module.exports.sectionSensitivity=sectionSensitivity;

// Replay hydraulic changes on the original tissue grid at two matched time resolutions.
function replayBoundaryFlow(rows,values,selected,initial,mask,dims,spacing,D,time,law,method,refine,onMap=null){
 let peak=0;
 for(let i=0;i<D.length;i++)if(mask[i])peak=Math.max(peak,D[i]);
 const factor=spacing.reduce((a,b)=>a*b,.001);
 const stepsFor=model=>transportSteps(spacing,peak,time,model,refine);
 let steps=stepsFor(law);
 const eligible=[];
 const samples=new WeakMap();
 const output=rows.map((row,index)=>{
   if(row.status!=="CALCULATED")return {status:"UNKNOWN",reason:row.reason};
   const model={...law,flow:row.totalCubicMicrometresPerSecond,split:row.firstConductanceFraction};
   const count=stepsFor(model);
   if(!Number.isSafeInteger(count)||count*initial.length*2>30000000)
     return {status:"UNKNOWN",reason:"Refined scenario exceeds the grid budget."};
   steps=Math.max(steps,count);
   const result={};
   eligible.push({model,result,index});
   return result;
 });
 function solve(model,n){
   const run=diffuseField(initial,mask,dims,spacing,D,time,model,method,refine,n);
   if(run.steps!==n)throw RangeError("Unmatched integration steps.");
   let total=0;
   for(let i=0;i<values.length;i++)if(values[i]===selected)total+=run.field[i];
   const inventory={selectedAttomoles:total*factor,combinedResidualAttomoles:run.combinedResidual};
   if(onMap)samples.set(inventory,run.field);
   return inventory;
 }
 if(!eligible.length)return output;
 try{
   if(3*steps*initial.length*(eligible.length+1)>60000000)
     throw RangeError("Reduce duration or grid size for paired replay.");
   const base=solve(law,steps),fineBase=solve(law,2*steps);
   for(const {model,result,index} of eligible){
     try{
       const changed=solve(model,steps),fineChanged=solve(model,2*steps);
       const delta=changed.selectedAttomoles-base.selectedAttomoles;
       const fineDelta=fineChanged.selectedAttomoles-fineBase.selectedAttomoles;
       if(onMap){
         const parent=samples.get(fineBase),children=samples.get(fineChanged);
         const coarse=samples.get(changed),original=samples.get(base);
         let maximum=0,worstCellXYZ=null,maximumStepSensitivity=0;
         const [w,h]=dims;
         for(let i=0;i<mask.length;i++)if(mask[i]){
           const signed=children[i]-parent[i];
           coarse[i]=Math.abs(signed-(coarse[i]-original[i]));
           maximumStepSensitivity=Math.max(maximumStepSensitivity,coarse[i]);
           if(Math.abs(signed)>maximum){
             maximum=Math.abs(signed);
             worstCellXYZ=[i%w,Math.floor(i/w)%h,Math.floor(i/(w*h))];
           }
         }
         result.spatial={maximum,worstCellXYZ,maximumStepSensitivity,unit:"micromoles per litre"};
         onMap(index,{parent,children,stepChange:coarse});
       }
       Object.assign(result,{status:"CALCULATED",steps,refinedSteps:2*steps,base,changed,fineBase,fineChanged,
         deltaAttomoles:delta,refinedDeltaAttomoles:fineDelta,stepSensitivityAttomoles:Math.abs(delta-fineDelta)});
     }catch(error){
       if(!(error instanceof RangeError))throw error;
       Object.assign(result,{status:"UNKNOWN",reason:error.message});
     }
   }
 }catch(error){
   if(!(error instanceof RangeError))throw error;
   for(const {result} of eligible)Object.assign(result,{status:"UNKNOWN",reason:error.message});
 }
 return output;
}
if(typeof module!=="undefined")module.exports.replayBoundaryFlow=replayBoundaryFlow;

// Compare the same cells after moving artificial reflecting faces into surrounding source tissue.
function windowSensitivity(source,scope,values,selected,excluded,spacing,selectedD,otherD,
                           selectedLoss,otherLoss,time,method,refine,onFields,trial=null){
 const {originXYZ:o,dimensionsXYZ:d,sourceDimensionsXYZ:s}=scope;
 const pad=trial?.pad??8;
 const start=o.map(n=>Math.max(0,n-pad));
 const size=d.map((n,a)=>Math.min(s[a],o[a]+n+pad)-start[a]);
 const offset=o.map((v,a)=>v-start[a]);
 if(size.every((n,a)=>n===d[a]))throw Error("No additional source cells outside this window.");
 const [W,H,Z]=size,[w,h,zCount]=d;
 if(trial){
   if(trial.size?.every((n,i)=>size[i]===n))throw RangeError("Reached the source edges.");
   const cost=trial.steps*(W*H*Z+(trial.base?0:values.length));
   if(cost+trial.work>60000000||trial.steps*W*H*Z>30000000)throw RangeError("Cell-step budget reached.");
   trial.work+=cost;
   trial.size=size;
 }
 const outer=new Uint16Array(W*H*Z);
 for(let z=0;z<Z;z++)for(let y=0;y<H;y++){
   const k=start[0]+s[0]*(start[1]+y+s[1]*(start[2]+z));
   outer.set(source.subarray(k,k+W),W*(y+H*z));
 }
 function solve(labels,dims,minimum){
   const mask=Uint8Array.from(labels,v=>!excluded.has(v));
   const initial=Float64Array.from(labels,(v,i)=>mask[i]?(v===selected?1:3):0);
   const D=Float64Array.from(labels,v=>v===selected?selectedD:otherD);
   const loss=selectedLoss===otherLoss?selectedLoss:Float64Array.from(labels,v=>v===selected?selectedLoss:otherLoss);
   return diffuseField(initial,mask,dims,spacing,D,time,loss,method,refine,minimum);
 }
 const big=solve(outer,size,trial?.steps??1),small=trial?.base??solve(values,d,big.steps);
 if(trial){
   if(big.steps!==trial.steps)throw Error("Adaptive time grid mismatch.");
   trial.base=small;
   trial.change=0;
 }
 if(small.steps!==big.steps)throw Error("Mismatched window time steps.");
 const matched=new Float64Array(values.length);
 const distance=(a,i)=>Math.min(o[a]>0?i:Infinity,o[a]+d[a]<s[a]?d[a]-1-i:Infinity);
 let maximum=0,worstCellXYZ=null,squares=0,included=0,innerCount=0,innerMax=0,original=0,expanded=0;
 for(let z=0;z<zCount;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=x+w*(y+h*z),j=x+offset[0]+W*(y+offset[1]+H*(z+offset[2]));
   if(values[i]!==outer[j])throw Error("Window differs from source.");
   if(excluded.has(values[i]))continue;
   matched[i]=big.field[j];
   const diff=Math.abs(small.field[i]-matched[i]);
   if(diff>maximum){maximum=diff;worstCellXYZ=[x,y,z]}
   squares+=diff*diff;included++;
   if(Math.min(distance(0,x),distance(1,y),distance(2,z))>=4){
     innerCount++;innerMax=Math.max(innerMax,diff);
     if(trial){
       trial.change=Math.max(trial.change,Math.abs((trial.previous??small.field)[i]-matched[i]));
       if(trial.coarse){
         const drift=Math.abs(trial.coarse[i]-matched[i]);
         if(drift>trial.temporal){
           trial.temporal=drift;
           trial.peak=[x+o[0],y+o[1],z+o[2]];
         }
       }
     }
   }
   if(values[i]===selected){original+=small.field[i];expanded+=matched[i]}
 }
 if(!included)throw Error("No included cells.");
 const factor=spacing.reduce((a,b)=>a*b,.001);
 onFields({parent:small.field,children:matched});
 return {model:"reflecting-window-1",expandedOriginXYZ:start,expandedDimensionsXYZ:size,steps:big.steps,
   maximum,worstCellXYZ,rootMeanSquare:Math.sqrt(squares/included),included,unit:"micromoles per litre",
   interior:{minimumLayers:4,count:innerCount,maximum:innerCount?innerMax:null},
   originalRegionAttomoles:{original:original*factor,expanded:expanded*factor}};
}
if(typeof module!=="undefined")module.exports.windowSensitivity=windowSensitivity;

function adaptiveWindow(tolerance,source,scope,values,selected,excluded,spacing,selectedD,otherD,
                        selectedLoss,otherLoss,time,method,refine,onFields){
 if(!Number.isFinite(tolerance)||tolerance<=0)throw RangeError("Enter a positive finite window tolerance.");
 const law=selectedLoss===otherLoss?selectedLoss:[selectedLoss,otherLoss];
 // Allow at least 64 nearest-neighbour updates across the 24-cell padding and four-cell inset.
 const steps=Math.max(transportSteps(spacing,Math.max(selectedD,otherD),time,law,refine),
   time&&Math.max(selectedD,otherD)>0?(method==="heun"?32:64)*refine:1);
 const levels=[];
 let work=0,cache=[],accepted=false,reason="Three expansions exhausted.",display;
 for(let level=0;level<=8;level++){
   const coarse={steps:steps*2**level},fine={steps:2*coarse.steps};
   const history=[],next=[];
   let streak=0,spatialStreak=0,retry=false,halt=false;
   for(const pad of [8,16,24]){
     if(level&&history.length===cache.length){
       reason="Reached the source edges.";
       break;
     }
     let pair,check;
     function advance(state){
       state.pad=pad;state.work=work;
       try{
         const result=windowSensitivity(source,scope,values,selected,excluded,spacing,selectedD,otherD,
           selectedLoss,otherLoss,time,method,refine,data=>{pair=data},state);
         state.previous=pair.children;
         return result;
       }finally{work=state.work}
     }
     try{
       // A completed finer sweep is the next coarse sweep on exactly the same windows.
       const prior=cache[history.length];
       if(prior){
         coarse.change=prior.change;
         fine.coarse=prior.field;
       }else{
         if(level)throw Error("Missing paired window.");
         advance(coarse);
         fine.coarse=pair.children;
       }
       fine.temporal=0;fine.peak=null;
       check=advance(fine);
     }catch(error){
       if(!display||!(error instanceof RangeError))throw error;
       reason=error.message;
       halt=!(retry&&reason==="Reached the source edges.");
       break;
     }
     next.push({field:pair.children,change:fine.change});
     const valid=check.interior.count>0;
     const spatial=valid&&Math.max(coarse.change,fine.change)<=tolerance;
     history.push({pad,originXYZ:check.expandedOriginXYZ,dimensionsXYZ:check.expandedDimensionsXYZ,
       changeFromPrevious:valid?fine.change:null,coarseChangeFromPrevious:valid?coarse.change:null,
       temporalMaximum:valid?fine.temporal:null,temporalPeakSourceXYZ:fine.peak,
       changeFromOriginal:check.interior.maximum,originalSelectionAttomoles:check.originalRegionAttomoles.expanded});
     display={check,pair,history,coarseSteps:coarse.steps,fineSteps:fine.steps};
     if(!valid){reason="No included interior cells.";halt=true;break}
     if(tolerance<Number.EPSILON*fine.steps*3){reason="Tolerance below the roundoff screening threshold.";halt=true;break}
     spatialStreak=spatial?spatialStreak+1:0;
     streak=spatial&&fine.temporal<=tolerance?streak+1:0;
     if(streak===2){accepted=true;reason="Two consecutive windows passed both spatial and temporal checks.";break}
     if(spatialStreak===2)retry=true;
   }
   levels.push({coarseSteps:coarse.steps,fineSteps:fine.steps,history,cumulativeCellSteps:work});
   if(accepted||halt||!retry)break;
   if(level===8){reason="Time refinement limit reached.";break}
   cache=next;
 }
 onFields(display.pair);
 return {...display.check,adaptive:{model:"paired-window-time-2",coarseSteps:display.coarseSteps,fineSteps:display.fineSteps,
   status:accepted?"WITHIN_TOLERANCE":"UNKNOWN",reason,tolerance,levels,
   unit:"micromoles per litre",history:display.history,cellSteps:work}};
}
if(typeof module!=="undefined")module.exports.adaptiveWindow=adaptiveWindow;

function transportPanel(root,values,dims,exterior,scope=null,source=null){
 root.innerHTML=`<summary>Spatial oxygen experiment · synthetic</summary>
 <p>Selected label starts at 1 micromole per litre. Other included labels start at 3. Set separate diffusivities for the two groups. Consumption rates follow the original labels in every comparison. A zero diffusivity seals adjoining faces. Zero and declared exterior are sealed. An optional reservoir exchanges oxygen with other included labels. Zero exchange closes the system. Human requirements unknown.</p>
 <canvas width="600" height="400" style="height:auto" aria-label="Spatial oxygen field"></canvas>
 <p data-scale>Violet to gold · 0 to 3 micromoles per litre</p>
 <div style="height:10px;background:linear-gradient(to right,rgb(74,54,150),rgb(255,222,90))"></div>
 <button type="button">Compare with twice the spatial resolution</button>
 <fieldset data-adapt hidden><legend>Adaptive window · tissue only</legend>
 <label>Interior tolerance in micromoles per litre<input type="text" inputmode="decimal" value="0.001" data-tolerance></label>
 <button type="button" data-expand>Test successive expansions</button>
 <p>Require two consecutive expansions within tolerance at both time resolutions. Halving the time step must also change interior concentrations by at most the tolerance. Up to three expansions of eight cells per side. If only the time check fails, retry with twice as many steps up to eight times within the work budget. The map compares the original and last tested windows at the finer time step. Small changes can round to zero.</p>
 <div aria-live="polite" data-history></div></fieldset>
 <button type="button" data-window-test hidden>Compare with up to eight extra cells on each side</button>
 <button type="button" data-boundary>Compare contracted and expanded diffusivity boundaries</button>
 <p>Boundary trials move the selected diffusivity one face inward or outward across included labels. Initial oxygen and the exterior stay fixed. Use unequal diffusivities to see an effect.</p>
 <p role="status"></p>
 <div data-map hidden>
 <button type="button" data-toggle>Show concentration</button>
 <button type="button" data-peak>Inspect maximum</button>
 <p>Click the volume to inspect a visible cell. Differences measure sensitivity to the chosen comparison. They do not estimate biological uncertainty.</p>
 <p data-probe role="status"></p></div>
 <label>Depth slices retained<input type="range" min="1" max="${dims[2]}" value="${dims[2]}"></label>
 <label>Orbit in degrees<input type="range" min="-180" max="180" value="32"></label>
 <section data-timeline hidden>
 <strong>Oxygen in the selected region · fixed anatomy</strong>
 <svg viewBox="0 0 600 82" role="img" aria-label="Selected oxygen inventory from zero to the maximum sampled amount" style="width:100%;display:block;background:#102532">
 <polyline fill="none" stroke="#77dfcd" stroke-width="2.5"></polyline>
 <line y1="0" y2="82" stroke="#ffdf82" stroke-width="2"></line></svg>
 <span data-axis></span>
 <label>Elapsed seconds<input type="range" data-frame min="0" step="1" value="0"></label>
 <button type="button" data-replay>Play trajectory</button>
 <span data-current></span>
 <div data-branch-view hidden style="margin-top:16px;background:#102532;padding:16px">
 <strong>Parallel inlet · flow allocation</strong>
 <div style="display:flex;height:9px;margin:10px 0" aria-hidden="true"><div style="background:#77dfcd"></div><div style="background:#ffce80"></div></div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:15px">
 <div data-arm style="color:#77dfcd"></div><div data-arm style="color:#ffce80"></div></div>
 </div>
 <p>Playback visits saved solver steps. Comparisons use the final time. Changing the camera leaves the simulation unchanged.</p>
 </section>
 <button type="button" data-return hidden>Clear comparison and return to trajectory</button>
 <label>Selected diffusivity in square micrometres per second<input type="number" min="0" max="100" step="any" value="1"></label>
 <label>Other labels’ diffusivity in square micrometres per second<input type="number" min="0" max="100" step="any" value="1"></label>
 <label>Duration in seconds<input type="number" min="0" max="60" step="any" value="5"></label>
 <label>Selected consumption rate in inverse seconds<input type="number" min="0" max="1" step="any" value="0.05"></label>
 <label>Other labels’ consumption rate in inverse seconds<input type="number" min="0" max="1" step="any" value="0.05"></label>
 <label>Reservoir contact<select data-contact><option value="0">All included labels except the selection</option></select></label>
 <label>Reservoir exchange rate in inverse seconds<input type="number" min="0" max="1" step="any" value="0"></label>
 <label>Reservoir concentration in micromoles per litre<input type="number" min="0" max="3" step="any" value="3"></label>
 <label>Reservoir volume in cubic micrometres · zero holds concentration constant<input type="number" min="0" max="1000000000000" step="any" value="0"></label>
 <label>Second contact<select data-downstream><option value="0">Single reservoir</option></select></label>
 <p>For two stages, choose two distinct contact labels outside the selection. Each holds half the volume. By default fluid passes from the first contact to the second. Swap labels to reverse the route. This route is hypothetical.</p>
 <label>Throughflow in cubic micrometres per second<input type="number" min="0" max="1000000000000" step="any" value="0"></label>
 <label>Inlet oxygen in micromoles per litre<input type="number" min="0" max="3" step="any" value="3"></label>
 <label><input type="checkbox" data-parallel> Split inlet flow between two parallel contacts</label>
 <div data-branches hidden><label>First contact share of inlet flow (%)<input type="range" min="0" max="100" value="50"></label>
 <span data-shares></span>
 <label><input type="checkbox" data-pressure> Derive total flow and split from pressure</label>
 <fieldset data-tubes hidden><legend>Hypothetical rigid tubes</legend>
 <p>Steady flow through a shared feeder and two branches with the same outlet pressure. The feeder is hypothetical. The reservoirs retain equal volumes.</p>
 <label><input type="checkbox" data-sections> Estimate both branches from contact labels as straight, solid channels along stack depth</label>
 <p data-profile></p>
 <details data-stress hidden><summary>Boundary sensitivity · one transverse cell</summary>
 <p>Move one label at a time using four side neighbours. Only flow changes. Tissue shape and exchange sites stay fixed. These scenarios carry no probabilities. Other tissue boundaries are ignored.</p>
 <label><input type="checkbox" data-flow-replay> Replay oxygen transport at two time resolutions</label>
 <p>Change in final oxygen inventory of the selected region relative to the matched original. Step sensitivity measures how much this change shifts when time steps are halved.</p>
 <div data-results></div></details>
 <label>Inlet pressure above outlets in pascals<input type="number" min="0" max="1000000" step="any" value="10"></label>
 <label>Dynamic viscosity in millipascal seconds<input type="number" min=".001" max="1000" step="any" value="1"></label>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:12px">
 ${["Feeder","First branch","Second branch"].map((name,i)=>`<div><strong>${name}</strong>
 <label>Radius in micrometres<input type="number" min=".01" max="1000000" step="any" value="${[7,4,5][i]}"></label>
 <label>Length in micrometres<input type="number" min=".01" max="1000000" step="any" value="500"></label></div>`).join("")}
 </div>
 <svg viewBox="0 0 560 136" style="width:100%;background:#102532" role="img" aria-label="Shared feeder and parallel branch flow">
 <g fill="none" stroke-linecap="round"><path d="M30 68H185" stroke="#a8bfd6"/>
 <path d="M185 68 Q215 68 235 34 H348" stroke="#77dfcd"/>
 <path d="M185 68 Q215 68 235 102 H348" stroke="#ffce80"/></g>
 <g font-size="15" fill="#eefafa"><text x="16" y="36"></text><text x="372" y="39"></text><text x="372" y="107"></text></g></svg>
 <p data-hydraulic></p></fieldset>
 <p>Each branch drains independently. A branch with zero flow can still exchange its stored oxygen with tissue.</p></div>
 <p>Each finite stage is well mixed. Throughflow replaces fluid at a constant rate. Equal volumes enter and leave. Zero flow isolates the reservoir from the inlet.</p>
 <label>Time integration<select><option value="heun">Heun · two stages</option><option value="euler">Forward Euler</option></select></label>
 <label>Time steps<select><option value="1">Base count</option><option value="2">Double</option><option value="4">Quadruple</option></select></label>
 <fieldset><legend>Second annotation · local research data only</legend>
 <label>Packed .oes labels for the same non-patient volume<input type="file" accept=".oes" data-second></label>
 <p data-file-status role="status"></p>
 <details><summary>Check paired landmarks · optional</summary>
 <p>Use a separate row for each corresponding point. Start with fit or check, then enter horizontal, vertical and depth indices in the first volume followed by the second. The first cell centre is zero. Fractional indices are allowed. Use at least three noncollinear fit pairs and reserve at least one distinct pair for checking. Enter coordinates only.</p>
 <label>Landmark pairs<textarea data-points rows="6" maxlength="24000" style="display:block;width:95%" placeholder="fit 1 2 3 1 2 3"></textarea></label>
 <button type="button" data-fit disabled>Check rigid alignment</button>
 <p data-residual role="status"></p>
 <button type="button" data-propagate disabled>Simulate oxygen after each landmark omission</button>
 <p>Assumes matching specimen, label codes and spacing. Each trial samples the second annotation at transformed cell centres. Only cells inside both volumes for every fit are retained. New edges are sealed. The map shows the largest change at each cell across trials.</p>
 <div data-coverage hidden>
 <strong>Landmark evidence · selected label</strong>
 <label><input type="checkbox" data-omit> Map the largest displacement after omitting each fit pair</label>
 <label><input type="checkbox" data-other> Second annotation</label>
 <label><input type="checkbox" data-training> Use fit points instead of held-out points</label>
 <canvas width="600" height="400" style="height:auto;cursor:crosshair;touch-action:auto" aria-label="Nearest landmark distance"></canvas>
 <div style="height:8px;background:linear-gradient(to right,rgb(74,54,150),rgb(255,222,90))"></div>
 <p data-summary></p>
 <label>Orbit in degrees<input type="range" data-angle min="-180" max="180" value="32"></label>
 <label>Depth slices retained<input type="range" data-cut min="1" max="${dims[2]}" value="${dims[2]}"></label>
 <p>Click a cell for its nearest landmark or most influential omitted pair. Omission compares each refit with the full rigid fit at the same cell. Neither measure bounds registration error.</p>
 <p data-local role="status"></p></div>
 <p>The fit uses rotation and translation only. The omission experiment resamples a temporary copy. Original grids stay unchanged. A saved trial includes these coordinates and residuals.</p></details>
 <label><input type="checkbox" data-aligned disabled>I checked the same specimen, orientation, origin, spacing, label codes and grid alignment.</label>
 <button type="button" data-pair disabled>Compare annotated diffusivity regions</button>
 <p>Only the diffusivity assignment changes. Registration is user-declared. The software checks dimensions and included cells and screens for flips, compatible axis swaps and one-cell shifts. No transform is applied.</p></fieldset>
 <output role="status"></output>
`;
 const ctx=root.querySelector("canvas").getContext("2d"),out=root.querySelector("output");
 const [contact,downstream,method,refine]=root.querySelectorAll("select");
 const parallel=root.querySelector("[data-parallel]"),branchBox=root.querySelector("[data-branches]");
 const share=branchBox.querySelector("input");
 const pressure=branchBox.querySelector("[data-pressure]"),tubes=branchBox.querySelector("[data-tubes]");
 const geometry=[...tubes.querySelectorAll("input[type=number]")],hydraulic=tubes.querySelector("[data-hydraulic]");
 const sections=tubes.querySelector("[data-sections]"),profile=tubes.querySelector("[data-profile]");
 const flowReplay=tubes.querySelector("[data-flow-replay]");
 pressure.onchange=sections.onchange=flowReplay.onchange=run;
 for(const input of geometry)input.oninput=run;
 parallel.onchange=share.oninput=contact.onchange=downstream.onchange=method.onchange=refine.onchange=run;
 const [depth,orbit,...controls]=root.querySelectorAll(":scope > label > input[type=range],:scope > label > input[type=number]");
 const colors=Array.from({length:256},(_,i)=>[74+181*i/255,54+168*i/255,150-60*i/255]);
 let m,report,grid,fields,differenceGrid,projection,view="concentration",probe;
 const map=root.querySelector("[data-map]"),toggle=root.querySelector("[data-toggle]");
 const peak=root.querySelector("[data-peak]"),info=root.querySelector("[data-probe]");
 const scale=root.querySelector("[data-scale]"),canvas=ctx.canvas;
 const ramp=scale.nextElementSibling,originalRamp=ramp.style.background;
 const signedColors=Array.from({length:257},(_,i)=>{
   const end=i<128?[54,169,255]:[255,151,62];
   return [35,42,55].map((v,k)=>v+(end[k]-v)*Math.abs(i-128)/128);
 });
 const [w,h]=dims,plane=w*h;
 const windowTest=root.querySelector("[data-window-test]");
 const expand=root.querySelector("[data-expand]"),tolerance=root.querySelector("[data-tolerance]");
 const historyView=root.querySelector("[data-history]");
 root.querySelector("[data-adapt]").hidden=windowTest.hidden=!scope;
 tolerance.oninput=run;
 const boundary=root.querySelector("[data-boundary]");
 let kind="gridComparison";
 if(scope){
   root.querySelector("[data-second]").closest("fieldset").hidden=true;
   root.querySelector("summary").textContent+=" · fixed window";
 }
 const second=root.querySelector("[data-second]"),aligned=root.querySelector("[data-aligned]");
 const pair=root.querySelector("[data-pair]"),fileStatus=root.querySelector("[data-file-status]");
 const points=root.querySelector("[data-points]"),fitButton=root.querySelector("[data-fit]"),residual=root.querySelector("[data-residual]");
 const propagate=root.querySelector("[data-propagate]");
 let alternate=null,loadId=0,landmarkCheck=null;
 const coverage=root.querySelector("[data-coverage]"),other=coverage.querySelector("[data-other]");
 const omit=coverage.querySelector("[data-omit]");
 const training=coverage.querySelector("[data-training]"),angle=coverage.querySelector("[data-angle]");
 const cut=coverage.querySelector("[data-cut]"),sampling=coverage.querySelector("canvas");
 const samplingCtx=sampling.getContext("2d"),local=coverage.querySelector("[data-local]");
 let coverageData,coverageGrid,coverageProjection;
 function showCoverage(){
   coverageProjection=null;local.textContent="";
   samplingCtx.clearRect(0,0,600,400);
   if(!landmarkCheck||!coverageGrid)return;
   const view=landmarkCheck.coverage;
   view.orbitDegrees=+angle.value;view.depthSlices=+cut.value;view.probe=null;
   coverageProjection=drawAssembly(samplingCtx,coverageGrid,dims,m.spacingMicrometresXYZ,null,
     view.orbitDegrees,view.depthSlices,coverageData.frame,null,"",coverageGrid,colors);
 }
 function updateCoverage(){
   if(!landmarkCheck)return;
   const labels=other.checked?alternate.labels:values;
   training.disabled=omit.checked;
   const metric=omit.checked?"Maximum displacement":"Nearest landmark distance";
   sampling.setAttribute("aria-label",metric);
   coverageData=landmarkCoverage(labels,dims,m.label,landmarkCheck,other.checked?"second":"first",omit.checked?"omission":training.checked?"fit":"check");
   const s=landmarkCheck.coverage=coverageData.summary;
   coverage.hidden=false;
   const floor=omit.checked?Math.min(...m.spacingMicrometresXYZ)*1e-6:0;
   if(s.count)s.colourMaximum=Math.max(s.maximum,floor);
   coverageGrid=s.count?Uint16Array.from(labels,(v,i)=>v===m.label?1+Math.round(255*(coverageData.distances[i]/(s.colourMaximum||1))):0):null;
   coverage.querySelector("[data-summary]").textContent=s.count?
     metric+" · label "+s.selected+" · "+s.count+" cells. Violet to gold · 0 to "+s.colourMaximum.toPrecision(5)+
     " micrometres. Mean "+s.mean.toPrecision(5)+". Maximum "+s.maximum.toPrecision(5)+" at cell ("+s.worstCellXYZ.join(", ")+").":"UNKNOWN · "+s.reason;
   showCoverage();
 }
 omit.onchange=other.onchange=training.onchange=updateCoverage;
 angle.oninput=cut.oninput=showCoverage;
 sampling.onclick=e=>{
   if(!landmarkCheck||!coverageProjection)return;
   const {hits,indices,w:pw,h:ph}=coverageProjection,rect=sampling.getBoundingClientRect();
   const j=Math.floor((e.clientX-rect.left)*pw/rect.width)+pw*Math.floor((e.clientY-rect.top)*ph/rect.height);
   const view=landmarkCheck.coverage;
   local.textContent="";view.probe=null;
   if(!hits[j])return;
   const i=indices[j],cell=[i%w,Math.floor(i/w)%h,Math.floor(i/plane)];
   if(omit.checked&&coverageData.distances[i]===0){
     view.probe={cellXYZ:cell,distance:0,omittedPair:null};
     local.textContent="Cell ("+cell.join(", ")+") · no displacement in any refit.";
     return;
   }
   const pairIndex=coverageData.nearest[i];
   view.probe={cellXYZ:cell,distance:coverageData.distances[i],...(omit.checked?{omittedPair:pairIndex}:{nearestPair:pairIndex})};
   local.textContent="Cell ("+cell.join(", ")+(omit.checked?") · omitted pair ":") · pair ")+pairIndex+" · "+view.probe.distance.toPrecision(6)+" micrometres.";
 };
 function clearLandmarks(){
   coverage.hidden=true;coverageData=coverageGrid=coverageProjection=null;
   samplingCtx.clearRect(0,0,600,400);local.textContent="";
   propagate.disabled=true;landmarkCheck=null;residual.textContent="";
 }
 points.oninput=()=>{clearLandmarks();aligned.checked=false;run()};
 fitButton.onclick=()=>{
   clearLandmarks();
   try{
     if(!alternate)throw Error("Load the second annotation first.");
     if(!m?.label||exterior.includes(m.label))throw Error("Choose an interior label for landmark coverage.");
     const result=checkLandmarkPairs(points.value,dims,m?.spacingMicrometresXYZ);
     landmarkCheck={...result,secondFileSHA256:alternate.hash};
     omit.checked=other.checked=training.checked=false;cut.value=dims[2];angle.value=32;
     updateCoverage();
     propagate.disabled=!report;
     const fmt=x=>x.toPrecision(5);
     residual.textContent="Root mean square distances in micrometres. Fit after rotation and translation "+
       fmt(result.fit.rigidRootMeanSquare)+". Held-out pairs ("+result.check.count+") before "+
       fmt(result.check.originalRootMeanSquare)+", after "+fmt(result.check.rigidRootMeanSquare)+
       ". Largest held-out residual "+fmt(result.check.maximumRigidDistance)+". Registration unknown.";
   }catch(e){clearLandmarks();residual.textContent="UNKNOWN · "+e.message}
 };
 second.onchange=async()=>{
   const id=++loadId,file=second.files[0];
   clearLandmarks();points.value="";fitButton.disabled=true;
   alternate=null;aligned.checked=false;aligned.disabled=true;
   run();fileStatus.textContent=file?"Checking annotation…":"";
   if(!file)return;
   try{
     if(values.length>1000000||file.size!==48+2*values.length)throw Error("Annotation size mismatch or grid too large.");
     const bytes=await file.arrayBuffer();
     const labels=parseAnnotation(bytes,dims);
     const digest=await crypto.subtle.digest("SHA-256",bytes);
     if(id!==loadId||!root.contains(second))return;
     alternate={labels,hash:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")};
     fitButton.disabled=false;aligned.disabled=false;
     fileStatus.textContent="Dimensions match. Check alignment before comparison.";
   }catch(error){if(id===loadId)fileStatus.textContent="UNKNOWN · "+error.message}
 };
 aligned.onchange=run;
 function inspect(i){
   probe=null;info.textContent="";
   if(i==null||!fields||!grid[i])return;
   const xyz=[i%w,Math.floor(i/w)%h,Math.floor(i/plane)];
   const parent=fields.parent[i],children=fields.children[i],change=Math.abs(children-parent);
   if(fields.stepChange){
     probe={cellXYZ:xyz,label:values[i],original:parent,changed:children,signedChange:children-parent,
       stepSensitivity:fields.stepChange[i],unit:"micromoles per litre"};
     info.textContent="Cell ("+xyz.join(", ")+") · label "+values[i]+" · original "+parent.toPrecision(7)+
       " · changed "+children.toPrecision(7)+" · signed change "+probe.signedChange.toPrecision(5)+
       " · step sensitivity "+probe.stepSensitivity.toPrecision(4)+" micromoles per litre.";
     return;
   }
   if(fields.influence){
     if(!fields.mask[i])return;
     const omittedPair=fields.influence[i]||null;
     probe={cellXYZ:xyz,label:values[i],fullFit:parent,omittedPair,refit:children,absoluteChange:change};
     info.textContent="Cell ("+xyz.join(", ")+") · full fit "+parent.toPrecision(6)+
       (omittedPair?" · omit pair "+omittedPair+" → "+children.toPrecision(6):" · no change")+
       " · absolute difference "+change.toPrecision(6)+" micromoles per litre.";
     return;
   }
   if(kind==="windowComparison"){
     const sourceCell=xyz.map((v,a)=>v+scope.originXYZ[a]);
     probe={cellXYZ:xyz,label:values[i],original:parent,expanded:children,absoluteChange:change};
     info.textContent="Source cell ("+sourceCell.join(", ")+") · original "+parent.toPrecision(6)+
       " · larger window "+children.toPrecision(6)+" · absolute difference "+change.toPrecision(6)+" micromoles per litre.";
     return;
   }
   const moved=kind==="boundaryComparison",paired=kind==="annotationComparison";
   probe={cellXYZ:xyz,label:values[i],...(paired?{secondLabel:alternate.labels[i],original:parent,second:children}:moved?{contracted:parent,expanded:children}:{parent,childrenMean:children}),absoluteChange:change};
   info.textContent="Cell ("+xyz.join(", ")+") · label "+values[i]+" · matched steps · "+(paired?"original ":moved?"contracted ":"parent ")+
     parent.toPrecision(6)+(paired?" · second label "+alternate.labels[i]+" · concentration ":moved?" · expanded ":" · child mean ")+children.toPrecision(6)+" · absolute difference "+
     change.toPrecision(6)+" micromoles per litre.";
 }
 function draw(){
   projection=null;inspect(null);
   ctx.clearRect(0,0,600,400);
   const delta=view!=="concentration";
   const maximum=delta?report[kind].maximum:3;
   scale.textContent=(delta?(kind==="windowComparison"?"Absolute window difference":kind==="registrationComparison"?"Largest omission difference":kind==="annotationComparison"?"Absolute annotation difference":kind==="boundaryComparison"?"Absolute boundary difference":"Absolute grid difference"):fields?.mask?"Full fit on common coverage":"Concentration")+" · violet to gold · "+
     (maximum?"0 to "+maximum.toPrecision(5):"all zero")+" micromoles per litre";
   const signed=delta&&kind==="flowComparison";
   ramp.style.background=signed?"linear-gradient(to right,#36a9ff,#232a37,#ff973e)":originalRamp;
   if(signed)scale.textContent="Label "+report[kind].label+" · "+report[kind].change+
     " · oxygen change in micromoles per litre · blue −"+maximum.toPrecision(4)+" · neutral 0 · orange +"+maximum.toPrecision(4);
   if(!delta&&fields?.stepChange)scale.textContent="Matched original · violet to gold · 0 to 3 micromoles per litre";
   canvas.setAttribute("aria-label",scale.textContent);
   canvas.style.cursor=fields?"crosshair":"default";
   toggle.textContent=delta?"Show concentration":"Show differences";
   if(!report)return;
   let data=delta?differenceGrid:grid;
   if(!delta&&(fields?.stepChange||fields&&kind==="windowComparison"))data=Uint16Array.from(grid,(v,i)=>v?1+Math.min(255,Math.round(fields.parent[i]*85)):0);
   if(!delta&&fields?.mask)data=Uint16Array.from(fields.mask,(v,i)=>v?1+Math.min(255,Math.round(fields.parent[i]*85)):0);
   if(view==="maximumSlice"){
     const z=report[kind].worstCellXYZ[2];
     data=new Uint16Array(grid.length);
     data.set(differenceGrid.subarray(z*plane,(z+1)*plane),z*plane);
     scale.textContent+=" · isolated depth index "+z;
   }
   projection=drawAssembly(ctx,data,dims,m.spacingMicrometresXYZ,null,+orbit.value*Math.PI/180,+depth.value,null,null,"",data,signed?signedColors:colors);
 }
 toggle.onclick=()=>{view=view==="concentration"?"difference":"concentration";draw()};
 peak.onclick=()=>{
   const [x,y,z]=report[kind].worstCellXYZ;
   view="maximumSlice";depth.value=z+1;orbit.value=0;draw();
   const index=x+w*y+plane*z;
   inspect(index);
   const {indices,hits,w:pw,h:ph}=projection;
   let sx=0,sy=0,count=0;
   for(let j=0;j<hits.length;j++)if(hits[j]&&indices[j]===index){
     sx+=j%pw+.5;sy+=Math.floor(j/pw)+.5;count++;
   }
   if(count){
     ctx.beginPath();ctx.arc(sx*600/(count*pw),sy*400/(count*ph),9,0,2*Math.PI);
     ctx.strokeStyle="white";ctx.lineWidth=2;ctx.stroke();
   }else info.textContent+=" Cell unresolved at display resolution.";
 };
 canvas.onclick=e=>{
   if(!fields||!projection)return;
   const {indices,hits,w:pw,h:ph}=projection,rect=canvas.getBoundingClientRect();
   const i=Math.floor((e.clientX-rect.left)*pw/rect.width)+pw*Math.floor((e.clientY-rect.top)*ph/rect.height);
   if(view==="maximumSlice")draw();
   inspect(hits[i]?indices[i]:null);
 };
 const compare=root.querySelector("button"),note=root.querySelector("p[role]");
 const timeline=root.querySelector("[data-timeline]"),slider=root.querySelector("[data-frame]");
 const replay=root.querySelector("[data-replay]"),back=root.querySelector("[data-return]");
 const current=root.querySelector("[data-current]"),marker=timeline.querySelector("line");
 let frames=[],timer=null;
 function stopPlayback(){
   clearTimeout(timer);timer=null;replay.textContent="Play trajectory";
 }
 function seek(index){
   if(!report||!frames[index])return;
   const point=report.trajectory[index];
   grid=frames[index];slider.value=index;report.frameIndex=index;
   const x=report.seconds?600*point.seconds/report.seconds:0;
   marker.setAttribute("x1",x);marker.setAttribute("x2",x);
   current.textContent=point.seconds.toPrecision(5)+" seconds · "+point.selectedAttomoles.toPrecision(6)+
     " attomoles · concentration range "+point.minimum.toPrecision(4)+" to "+point.maximum.toPrecision(4)+" micromoles per litre · total consumed "+point.consumedAttomoles.toPrecision(5)+" attomoles · net reservoir transfer "+(point.suppliedAttomoles-point.returnedAttomoles).toPrecision(5)+" attomoles"+
     (point.reservoirAttomoles===null?"":" · reservoir remaining "+point.reservoirAttomoles.toPrecision(5)+" attomoles")+
     (report.flowCubicMicrometresPerSecond?" · inlet "+point.flowInAttomoles.toPrecision(5)+" / outlet "+point.flowOutAttomoles.toPrecision(5)+" attomoles":"")+
     (point.stageAttomoles?.branches?"":
       point.stageAttomoles?" · upstream "+point.stageAttomoles.upstream.toPrecision(5)+" / downstream "+
       point.stageAttomoles.downstream.toPrecision(5)+" / transferred "+point.stageAttomoles.transferred.toPrecision(5)+" attomoles":"");
   const branchView=timeline.querySelector("[data-branch-view]");
   const arms=point.stageAttomoles?.branches;
   branchView.hidden=!arms;
   if(arms)arms.forEach((b,i)=>{
     const label=i?report.secondContactLabel:report.contactLabel;
     const percent=Number((b.share*100).toPrecision(4))+"%";
     branchView.querySelector("[aria-hidden]").children[i].style.width=b.share*100+"%";
     const arm=branchView.querySelectorAll("[data-arm]")[i];
     arm.style.whiteSpace="pre-line";
     arm.textContent="Label "+label+"  ·  "+percent+"  ·  "+(b.share*report.flowCubicMicrometresPerSecond).toPrecision(4)+
       " cubic micrometres per second\nStored  "+b.remaining.toPrecision(5)+" attomoles\nNet to tissue  "+
       (b.toTissue-b.fromTissue).toPrecision(5)+" attomoles\nOutlet  "+b.exited.toPrecision(5)+" attomoles";
   });
   slider.setAttribute("aria-valuetext",current.textContent);
   draw();
 }
 slider.oninput=()=>{stopPlayback();seek(+slider.value)};
 replay.onclick=()=>{
   if(timer!==null)return stopPlayback();
   if(+slider.value===frames.length-1)seek(0);
   replay.textContent="Pause";
   function tick(){
     if(!root.open||!root.contains(replay)||!report||timeline.hidden)return stopPlayback();
     seek(+slider.value+1);
     if(+slider.value>=frames.length-1)return stopPlayback();
     timer=setTimeout(tick,180);
   }
   timer=setTimeout(tick,180);
 };
 back.onclick=()=>{if(report){
   historyView.textContent="";delete report[kind];fields=differenceGrid=null;view="concentration";map.hidden=back.hidden=true;
   timeline.hidden=false;note.textContent="";seek(frames.length-1);
 }};
 function run(){
   stopPlayback();timeline.hidden=back.hidden=true;frames=[];
   propagate.disabled=true;propagate.onclick=null;
   pair.disabled=true;pair.onclick=null;
   expand.disabled=true;expand.onclick=null;historyView.textContent="";
   windowTest.disabled=true;windowTest.onclick=null;
   boundary.disabled=true;boundary.onclick=null;
   compare.disabled=true;compare.onclick=null;note.textContent="";
   fields=differenceGrid=null;map.hidden=true;view="concentration";
   report=grid=null;draw();
   const driven=parallel.checked&&pressure.checked;
   branchBox.hidden=!parallel.checked;
   tubes.hidden=!driven;
   controls[8].disabled=share.disabled=driven;
   branchBox.querySelector("[data-shares]").hidden=driven;
   const stress=tubes.querySelector("[data-stress]"),results=stress.querySelector("[data-results]");
   stress.hidden=true;
   results.replaceChildren();
   profile.textContent="";
   for(const field of geometry.slice(4))field.disabled=driven&&sections.checked;
   hydraulic.textContent="";
   tubes.querySelector("svg").style.display="none";
   try{
     if(!m?.spacingMicrometresXYZ||!m.label||exterior.includes(m.label))throw Error("Select an interior label and document spacing.");
     if(values.length>1000000)throw Error("Interactive limit is one million grid cells. Capture a window at the crosshairs.");
     if(scope&&!values.includes(m.label))throw Error("Selected label is outside this window. Reposition or select another label.");
     if(controls.some(c=>!c.disabled&&(!c.value||!c.validity.valid)))throw Error("Check parameter ranges.");
     const [selectedD,otherD,time,selectedLoss,otherLoss,exchange,reservoir,volume,manualFlow,inlet]=controls.map(c=>+c.value),excluded=new Set([0,...exterior]);
     if(contact.options.length===1){
       for(const id of [...new Set(values)].sort((a,b)=>a-b))if(!excluded.has(id))
         for(const menu of [contact,downstream])menu.add(new Option("Label "+id,String(id)));
     }
     const sourceLabel=+contact.value,secondLabel=+downstream.value;
     let hydraulics=null;
     if(driven){
       if(geometry.some(c=>!c.disabled&&(!c.value||!c.validity.valid)))throw Error("Check tube and pressure inputs.");
       let [drop,viscosity,r0,l0,r1,l1,r2,l2]=geometry.map(c=>+c.value);
       let profiles;
       if(sections.checked){
         if(!sourceLabel||!secondLabel||sourceLabel===secondLabel||[sourceLabel,secondLabel].includes(m.label))
           throw Error("Choose two distinct external contact labels.");
         profiles=[sourceLabel,secondLabel].map(label=>sectionTube(values,dims,m.spacingMicrometresXYZ,label));
         if(scope&&profiles.some(p=>(p.firstDepthIndex===0&&scope.originXYZ[2]>0)||
           (p.firstDepthIndex+p.areasSquareMicrometres.length===dims[2]&&scope.originXYZ[2]+dims[2]<scope.sourceDimensionsXYZ[2])))
           throw Error("A branch reaches a depth cut. Capture its full length.");
         [r1,r2]=profiles.map(p=>p.effectiveRadiusMicrometres);
         [l1,l2]=profiles.map(p=>p.lengthMicrometres);
       }
       hydraulics=pressureBranches(drop,viscosity,[r0,r1,r2],[l0,l1,l2]);
       if(profiles){
         hydraulics.sectionProfiles=profiles;
         const sensitivity=sectionSensitivity(values,dims,m.spacingMicrometresXYZ,hydraulics);
         hydraulics.boundarySensitivity=sensitivity;
         stress.hidden=false;
         const show=(name,share,total,reason)=>{
           const line=document.createElement("p");
           line.textContent=name+" · "+(reason?"UNKNOWN — "+reason:
             (100*share).toFixed(2)+"% first branch conductance share · "+total.toPrecision(5)+" cubic micrometres per second total");
           results.append(line);
         };
         show("Original",hydraulics.split,hydraulics.total);
         for(const row of sensitivity.rows)show("Label "+row.label+" · "+row.change,
           row.firstConductanceFraction,row.totalCubicMicrometresPerSecond,row.reason);
         hydraulics.geometryModel="depth-series-equal-area-circles-1";
         profile.textContent=profiles.map(p=>"Label "+p.label+" · "+p.areasSquareMicrometres.length+
           " slices · effective radius "+p.effectiveRadiusMicrometres.toPrecision(4)+" micrometres · length "+
           p.lengthMicrometres.toPrecision(4)+" micrometres · narrowest slice "+(1+p.narrowestDepthIndex)).join(" / ");
       }
       const flows=[hydraulics.total,...hydraulics.branchCubicMicrometresPerSecond];
       const svg=tubes.querySelector("svg");
       svg.style.display="block";
       svg.querySelectorAll("text").forEach((el,i)=>el.textContent=["Total","First","Second"][i]+" · "+flows[i].toPrecision(5));
       svg.querySelectorAll("path").forEach((el,i)=>el.setAttribute("stroke-width",flows[0]?2+12*flows[i]/flows[0]:1));
       hydraulic.textContent="Flow in cubic micrometres per second. Junction pressure above outlets "+
         hydraulics.junctionAboveOutletPascals.toPrecision(5)+" pascals. "+
         (drop?"First branch receives "+(100*hydraulics.split).toPrecision(5)+"%.":"Zero flow. Shares indicate relative conductance.");
     }
     const flow=driven?hydraulics.total:manualFlow;
     const split=driven?hydraulics.split:parallel.checked?+share.value/100:null;
     branchBox.querySelector("[data-shares]").textContent=share.value+"% first · "+(100-share.value)+"% second";
     if(parallel.checked&&!secondLabel)throw Error("Choose a second contact label for parallel flow.");
     if(secondLabel&&(!volume||!sourceLabel||sourceLabel===secondLabel||[sourceLabel,secondLabel].includes(m.label)))
       throw Error("Two stages require a positive volume and two distinct nonselected contacts.");
     if(exchange&&sourceLabel===m.label)throw Error("Choose a reservoir contact outside the selected region.");
     const isContact=v=>v!==m.label&&!excluded.has(v)&&(!sourceLabel||v===sourceLabel||v===secondLabel);
     const contactCells=values.reduce((n,v)=>n+Number(isContact(v)),0);
     if(exchange&&!contactCells)throw Error("No eligible reservoir contact cells.");
     if(flow&&!volume)throw Error("Set a positive reservoir volume for throughflow.");
     const rates=!volume&&!exchange&&selectedLoss===otherLoss?selectedLoss:Float64Array.from(values,v=>v===m.label?selectedLoss:otherLoss);
     const loss=exchange||volume?{rates,reservoir,flow,inlet,split,downstream:secondLabel?Uint8Array.from(values,v=>v===secondLabel):null,volume:volume||null,exchange:Float64Array.from(values,v=>isContact(v)?exchange:0)}:rates;
     const mask=Uint8Array.from(values,v=>!excluded.has(v));
     const D=Float64Array.from(values,v=>v===m.label?selectedD:otherD);
     const initial=Float64Array.from(values,(v,i)=>mask[i]?(v===m.label?1:3):0);
     const factor=m.spacingMicrometresXYZ.reduce((a,b)=>a*b,.001),trajectory=[];
     let selectedCount=0;
     function capture(step,seconds,sample,consumedAttomoles,suppliedAttomoles,returnedAttomoles,reservoirAttomoles,flowInAttomoles,flowOutAttomoles,stageAttomoles){
       let minimum=Infinity,maximum=-Infinity,sum=0,count=0,total=0;
       const pixels=new Uint16Array(sample.length);
       for(let i=0;i<sample.length;i++)if(mask[i]){
         const c=sample[i];total+=c;
         pixels[i]=1+Math.min(255,Math.round(c*85));
         if(values[i]===m.label){sum+=c;count++;minimum=Math.min(minimum,c);maximum=Math.max(maximum,c)}
       }
       if(!count)throw Error("Selection absent");
       selectedCount=count;
       frames.push(pixels);
       trajectory.push({step,seconds,stageAttomoles,consumedAttomoles,suppliedAttomoles,returnedAttomoles,reservoirAttomoles,flowInAttomoles,flowOutAttomoles,remainingAttomoles:total*factor,selectedAttomoles:sum*factor,minimum,maximum});
     }
     const {field,...balance}=diffuseField(initial,mask,dims,m.spacingMicrometresXYZ,D,time,loss,method.value,+refine.value,1,capture);
     const {minimum:low,maximum:high,selectedAttomoles:selectedRemaining}=trajectory.at(-1);
     const selectedSealed=selectedCount*Math.exp(-selectedLoss*time)*factor;
     const selectedDifference=selectedRemaining-selectedSealed;
     if(hydraulics?.boundarySensitivity&&flowReplay.checked){
       const rows=hydraulics.boundarySensitivity.rows;
       const maps=[];
       const effects=replayBoundaryFlow(rows,values,m.label,initial,mask,dims,m.spacingMicrometresXYZ,D,time,loss,method.value,+refine.value,(i,data)=>{maps[i]=data});
       hydraulics.boundarySensitivity.replayModel="fixed-tissue-matched-steps-1";
       effects.forEach((effect,i)=>{
         rows[i].transport=effect;
         if(rows[i].status!=="CALCULATED")return;
         const line=document.createElement("strong");
         line.style.display="block";
         line.textContent=effect.status==="UNKNOWN"?"Oxygen change UNKNOWN — "+effect.reason:
           "Oxygen change "+effect.refinedDeltaAttomoles.toPrecision(4)+" attomoles · step sensitivity "+
           effect.stepSensitivityAttomoles.toPrecision(3)+" attomoles · "+effect.refinedSteps+" refined steps";
         results.children[i+1].append(line);
         if(!maps[i])return;
         const button=document.createElement("button");
         button.type="button";button.dataset.flowMap=i;
         button.textContent="Map label "+rows[i].label+" · "+rows[i].change;
         results.children[i+1].append(button);
         button.onclick=()=>{
           if(!report)return;
           stopPlayback();timeline.hidden=true;back.hidden=false;
           grid=frames.at(-1);report.frameIndex=frames.length-1;
           historyView.textContent="";delete report[kind];kind="flowComparison";fields=maps[i];
           const check=report[kind]={...effect.spatial,label:rows[i].label,change:rows[i].change,steps:effect.refinedSteps};
           differenceGrid=Uint16Array.from(mask,(v,j)=>v?129+Math.round(128*(fields.children[j]-fields.parent[j])/(check.maximum||1)):0);
           map.hidden=false;peak.disabled=!check.worstCellXYZ;
           note.textContent="Flow replay on fixed tissue · "+check.steps+" matched steps · largest local step sensitivity "+
             check.maximumStepSensitivity.toPrecision(4)+" micromoles per litre. Scale follows this scenario.";
           view="difference";draw();canvas.scrollIntoView({block:"nearest"});
         };
       });
     }
     report={model:"synthetic-voxel-10",hydraulics,route:parallel.checked?"parallel":secondLabel?"serial":"single",
       firstFlowFraction:split,secondContactLabel:secondLabel||null,downstreamLabel:parallel.checked?null:secondLabel||null,flowCubicMicrometresPerSecond:flow,inletMicromolesPerLitre:inlet,reservoirVolumeCubicMicrometres:volume||null,exchangePerSecond:exchange,contactCells,contactLabel:sourceLabel||null,reservoirMicromolesPerLitre:reservoir,trajectory,selectedRemaining,selectedSealed,selectedDifference,humanRequirements:"UNKNOWN",selected:m.label,
       excludedLabels:[...excluded],diffusivitySquareMicrometresPerSecond:{selected:selectedD,others:otherD},seconds:time,
       consumptionPerSecond:{selected:selectedLoss,others:otherLoss},selectedRangeMicromolesPerLitre:[low,high],amountUnit:"attomole",...balance};
     timeline.hidden=false;slider.max=frames.length-1;
     replay.disabled=slider.disabled=frames.length<2;
     const top=Math.max(...trajectory.map(p=>p.selectedAttomoles));
     timeline.querySelector("polyline").setAttribute("points",trajectory.map(p=>
       (time?600*p.seconds/time:0)+","+(79-76*p.selectedAttomoles/(top||1))).join(" "));
     timeline.querySelector("[data-axis]").textContent="0 to "+time+" seconds · 0 to "+top.toPrecision(5)+" attomoles";
     seek(frames.length-1);
     compare.disabled=boundary.disabled=false;
     if(scope){
       expand.disabled=windowTest.disabled=false;
       expand.onclick=()=>compareFields(false,false,false,"adaptive");
       windowTest.onclick=()=>compareFields(false,false,false,true);
     }
     compare.onclick=()=>compareFields(false);
     boundary.onclick=()=>compareFields(true);
     propagate.disabled=!landmarkCheck;
     propagate.onclick=()=>compareFields(false,false,true);
     pair.disabled=!(alternate&&aligned.checked);
     pair.onclick=()=>compareFields(false,true);
     let screen;
     function annotatedTrial(){
       if(!alternate||!aligned.checked)throw Error("Alignment declaration required.");
       screen=alignmentScreen(values,alternate.labels,dims,m.spacingMicrometresXYZ);
       const stats=annotationStats(values,alternate.labels,m.label,excluded);
       const secondD=Float64Array.from(alternate.labels,v=>v===m.label?selectedD:otherD);
       const other=diffuseField(initial,mask,dims,m.spacingMicrometresXYZ,secondD,time,loss,method.value,+refine.value,balance.steps);
       if(other.steps!==balance.steps)throw Error("Time steps differ.");
       let maximum=0,squares=0,index=null,fixed=0;
       for(let i=0;i<values.length;i++)if(mask[i]){
         const change=Math.abs(field[i]-other.field[i]);
         if(change>maximum){maximum=change;index=i}
         squares+=change*change;
         if(values[i]===m.label)fixed+=other.field[i];
       }
       fields={parent:field,children:other.field};
       return {model:"paired-label-1",secondFileSHA256:alternate.hash,alignment:"USER_DECLARED",
         registration:"UNKNOWN",screen,stats,steps:balance.steps,maximum,rootMeanSquare:Math.sqrt(squares/stats.included),
         unit:"micromoles per litre",worstCellXYZ:index===null?null:[index%w,Math.floor(index/w)%h,Math.floor(index/plane)],
         originalRegionAttomoles:{original:selectedRemaining,second:fixed*factor}};
     }
     function compareFields(moved,paired=false,propagated=false,larger=false){
       stopPlayback();timeline.hidden=true;back.hidden=false;
       grid=frames.at(-1);report.frameIndex=frames.length-1;
       delete report.flowComparison;delete report.registrationComparison;
       historyView.textContent="";delete report.windowComparison;
       kind=larger?"windowComparison":propagated?"registrationComparison":paired?"annotationComparison":moved?"boundaryComparison":"gridComparison";
       delete report.annotationComparison;delete report.gridComparison;delete report.boundaryComparison;
       try{
         if(larger&&(exchange||volume))throw Error("Set exchange and reservoir volume to zero for a tissue-only window comparison.");
         const windowSolver=larger==="adaptive"?adaptiveWindow.bind(null,Number(tolerance.value)):windowSensitivity;
         const check=larger?windowSolver(source,scope,values,m.label,excluded,m.spacingMicrometresXYZ,
           selectedD,otherD,selectedLoss,otherLoss,time,method.value,+refine.value,data=>{fields=data}):propagated?registrationTransport(values,alternate.labels,dims,m.label,excluded,landmarkCheck,
           selectedD,otherD,time,loss,method.value,+refine.value,data=>{fields=data}):paired?annotatedTrial():moved?compareBoundary(values,mask,dims,m.spacingMicrometresXYZ,m.label,initial,selectedD,otherD,time,loss,method.value,+refine.value,
           (parent,children)=>{fields={parent,children}}):compareTransportGrid(initial,mask,dims,m.spacingMicrometresXYZ,D,time,loss,method.value,+refine.value,
           (parent,children)=>{fields={parent,children}});
         report[kind]=check;
         if(check.adaptive){
           const a=check.adaptive;
           historyView.textContent=a.status+" · "+a.reason;
           if(a.levels.length>1){
             const retries=document.createElement("p");
             retries.textContent="Time refinement · fine step counts tested "+a.levels.filter(l=>l.history.length).map(l=>l.fineSteps).join(" → ")+
               " · "+a.cellSteps.toLocaleString()+" cell steps";
             historyView.append(retries);
           }
           const details=document.createElement("p");
           details.textContent="Maximum interior changes in micromoles per litre · "+a.coarseSteps+" and "+a.fineSteps+" time steps";
           historyView.append(details);
           const fmt=x=>x==null?"UNKNOWN":x.toPrecision(4);
           for(const r of a.history){
             const line=document.createElement("div");
             line.textContent=r.dimensionsXYZ.join(" × ")+" · window at coarse steps "+fmt(r.coarseChangeFromPrevious)+
               " · window at fine steps "+fmt(r.changeFromPrevious)+" · time refinement "+fmt(r.temporalMaximum);
             historyView.append(line);
           }
         }
         if(propagated)check.fullGridSelectedCells=selectedCount;
         differenceGrid=Uint16Array.from(fields.mask||mask,(v,i)=>v?1+Math.round(255*(Math.abs(fields.children[i]-fields.parent[i])/(check.maximum||1))):0);
         map.hidden=false;peak.disabled=!check.worstCellXYZ;
         view="difference";draw();canvas.scrollIntoView({block:"nearest"});
         const warning=paired?(check.screen.status==="REVIEW"?
           "Review alignment. A different placement reduces label mismatches from "+check.screen.originalMismatches+" to "+check.screen.minimumMismatches+". Candidate only. "+describePlacement(check.screen.example)+" Showing the original pairing. ":
           check.screen.status==="AMBIGUOUS"?"Ambiguous alignment. "+check.screen.alternativeMinima+" alternatives tie the original. ":
           "No tested alternative improved label agreement. Registration unknown. "):"";
         note.textContent=warning+"At "+check.steps+" matched steps, maximum change "+check.maximum.toPrecision(4)+
           (check.worstCellXYZ?" at zero-based cell ("+check.worstCellXYZ.join(", ")+")":"")+
           ". Root mean square change "+check.rootMeanSquare.toPrecision(4)+" micromoles per litre. "+(larger?
           "Expanded grid "+check.expandedDimensionsXYZ.join(" × ")+". At least four cells inside artificial cuts ("+
           check.interior.count+" included cells), maximum change "+
           (check.interior.count?check.interior.maximum.toPrecision(5)+" micromoles per litre":"UNKNOWN")+
           ". This map compares the original with the last tested window.":propagated?
           "Common coverage "+check.included+" of "+check.original+" cells. "+check.retained+" of "+selectedCount+" selected cells retained. "+
           (check.records.length-1)+" omission trials. Registration unknown.":paired?
           check.stats.changed+" cells changed selection membership. Dice overlap "+check.stats.dice.toPrecision(5)+
           ". Oxygen in original selection "+check.originalRegionAttomoles.original.toPrecision(6)+" versus "+
           check.originalRegionAttomoles.second.toPrecision(6)+" attomoles.":moved?
           "Selected diffusivity covers "+check.contractedCells+" or "+check.expandedCells+" cells versus "+check.originalCells+
           " originally. Oxygen in the original selection is "+check.originalRegionAttomoles.contracted.toPrecision(6)+" or "+
           check.originalRegionAttomoles.expanded.toPrecision(6)+" attomoles respectively.":"Original label boundaries retained.");
       }catch(e){
         fields=differenceGrid=null;map.hidden=true;view="concentration";draw();
         report[kind]={status:"UNKNOWN",reason:e.message,...(paired&&screen?
           {screen,secondFileSHA256:alternate.hash,registration:"UNKNOWN"}:{})};
         note.textContent="Comparison UNKNOWN · "+e.message+
           (paired&&screen?.status==="REVIEW"?" Review alignment. Another placement improves label agreement. "+describePlacement(screen.example):"");
       }
     };
     out.textContent="Final time on original grid · selected range "+low.toPrecision(5)+" to "+high.toPrecision(5)+" micromoles per litre. "+
       "Selected inventory "+selectedRemaining.toPrecision(5)+" attomoles ("+
       (Math.abs(selectedDifference)<=balance.initial*1e-12?"no resolved difference":selectedDifference.toPrecision(5)+" attomoles difference")+
       " versus a sealed selection). "+balance.steps+(balance.method==="heun"?" two-stage Heun":" forward Euler")+" steps. Total remaining "+balance.remaining.toPrecision(5)+" attomoles. Total consumed "+balance.consumed.toPrecision(5)+" attomoles. Reservoir supplied "+balance.supplied.toPrecision(5)+" and received "+balance.returned.toPrecision(5)+" attomoles. Balance residual "+balance.residual.toPrecision(3)+" attomoles. "+
       (volume?"Reservoir remaining "+balance.reservoirRemaining.toPrecision(5)+" of "+balance.reservoirInitial.toPrecision(5)+" attomoles. External inlet "+balance.flowIn.toPrecision(5)+" and outlet "+balance.flowOut.toPrecision(5)+
         " attomoles. Combined residual "+balance.combinedResidual.toPrecision(3)+" attomoles. ":"")+"Spatial accuracy unknown.";
   }catch(e){report=null;draw();out.textContent="UNKNOWN · "+e.message}
 }
 depth.oninput=orbit.oninput=()=>{if(view==="maximumSlice")view="difference";draw()};
 for(const c of controls)c.oninput=run;
 root.ontoggle=()=>{if(root.open)run();else stopPlayback()};
 function read(){
   if(!root.open||!report)return null;
   const trial={...report,landmarkCheck,view,probe,depthSlices:+depth.value,orbitDegrees:+orbit.value};
   if(scope){
     trial.window=scope;
     const source=cell=>cell.map((v,i)=>v+scope.originXYZ[i]);
     if(probe)trial.probe={...probe,sourceCellXYZ:source(probe.cellXYZ)};
     if(report[kind]?.worstCellXYZ)trial[kind]={...report[kind],sourceWorstCellXYZ:source(report[kind].worstCellXYZ)};
   }
   return trial;
 }
 return {dispose:()=>{stopPlayback();root.ontoggle=null;report=null},bind:value=>{if(m?.label!==value.label||String(m?.spacingMicrometresXYZ)!==String(value.spacingMicrometresXYZ)){clearLandmarks();aligned.checked=false;}m=value;report=null;if(root.open)run()},
   read};
}
"use strict";
// A planar interface normal to one grid axis. The offset starts at the low box face.
// The calculation assumes a single mixed concentration within each cell.
function planarLossGrid(dims,spacing,axis,offset,lowRate,highRate,mode="fractional"){
 if(!Array.isArray(dims)||dims.length!==3||dims.some(n=>!Number.isSafeInteger(n)||n<=0)||
    !Array.isArray(spacing)||spacing.length!==3||spacing.some(h=>!Number.isFinite(h)||h<=0)||
    ![0,1,2].includes(axis)||![offset,lowRate,highRate].every(v=>Number.isFinite(v)&&v>=0)||
    offset>dims[axis]*spacing[axis]||!["fractional","centre"].includes(mode))
   throw RangeError("Invalid planar loss geometry or rate");
 const count=dims.reduce((a,b)=>a*b),stride=[1,dims[0],dims[0]*dims[1]][axis];
 if(count>1000000)throw RangeError("Grid exceeds transport limit");
 const loss=new Float64Array(count),fraction=new Float64Array(count);
 const cut=offset/spacing[axis];
 for(let i=0;i<count;i++){
   const j=Math.floor(i/stride)%dims[axis];
   const f=mode==="centre"?Number(j+.5<cut):Math.max(0,Math.min(1,cut-j));
   fraction[i]=f;
   loss[i]=f*lowRate+(1-f)*highRate;
 }
 return {loss,fraction};
}
if(typeof module!=="undefined")module.exports.planarLossGrid=planarLossGrid;

// Synthetic station benchmark. Each marked source cell defaults to 4 children per axis.
// Face fluxes use normal centre separation, ignoring transverse offsets.
function adaptiveStation(mask,labels,dims,spacing,label,marked,steps,observe=null,diffusivity=10,autoSteps=false,loss=.1,division=4){
 if(![2,4].includes(division))throw RangeError("Unsupported station subdivision");
 const children=division**3,tilesPerFace=division**2;
 if(![.1,.15].includes(loss))throw RangeError("Unsupported station loss");
 if(autoSteps&&steps!==32)throw RangeError("Automatic station stepping starts at 32");
 if(![5,10,20].includes(diffusivity))throw RangeError('Unsupported station diffusivity');
 const N=mask.length;
 if(!N||N>32768||dims.length!==3||dims.some(n=>!Number.isInteger(n)||n<1)||
    dims[0]*dims[1]*dims[2]!==N||spacing.length!==3||spacing.some(h=>!Number.isFinite(h)||h<=0)||
    marked.length!==N||labels.length!==N||!Number.isSafeInteger(steps)||steps<1||steps>1024)
   throw RangeError("Invalid adaptive station grid");
 const offsets=new Uint32Array(N+1),strides=[1,dims[0],dims[0]*dims[1]];
 let count=0,refined=0;
 for(let j=0;j<N;j++){
   if(mask[j]){count++;if(marked[j])refined++}
   offsets[j+1]=count+(children-1)*refined;
 }
 const size=offsets[N];
 if(!count||size>1000000||steps*size>30000000)throw RangeError("Invalid adaptive work size");
 const volume=new Float64Array(size),retain=new Float64Array(size),out=new Float64Array(size);
 let capacity=3*(division-1)*tilesPerFace*refined,faces=0;
 for(let j=0;j<N;j++)if(mask[j])for(let axis=0;axis<3;axis++){
   const stride=strides[axis],next=j+stride;
   if(Math.floor(j/stride)%dims[axis]!==dims[axis]-1&&mask[next])
     capacity+=marked[j]||marked[next]?tilesPerFace:1;
 }
 const left=new Uint32Array(capacity),right=new Uint32Array(capacity),weights=new Float64Array(capacity);
 function face(a,b,axis,tiles){
   const distance=spacing[axis]*(Math.cbrt(volume[a])+Math.cbrt(volume[b]))/2;
   const weight=diffusivity/(steps*tiles*spacing[axis]*distance);
   left[faces]=a;right[faces]=b;weights[faces++]=weight;
   out[a]+=weight/volume[a];out[b]+=weight/volume[b];
 }
 for(let j=0;j<N;j++)if(mask[j]){
   volume.fill(marked[j]?1/children:1,offsets[j],offsets[j+1]);
   retain.fill(labels[j]===label?Math.exp(-loss/(2*steps)):1,offsets[j],offsets[j+1]);
 }
 for(let j=0;j<N;j++)if(mask[j]){
   const start=offsets[j];
   for(let axis=0;axis<3;axis++){
     const stride=strides[axis],s=division**axis;
     if(marked[j])for(let q=0;q<children;q++)if(Math.floor(q/s)%division<division-1)
       face(start+q,start+q+s,axis,tilesPerFace);
     const next=j+stride;
     if(Math.floor(j/stride)%dims[axis]===dims[axis]-1||!mask[next])continue;
     if(!marked[j]&&!marked[next]){face(start,offsets[next],axis,1);continue}
     for(let q=0;q<children;q++)if(Math.floor(q/s)%division===0)
       face(start+(marked[j]?q+(division-1)*s:0),offsets[next]+(marked[next]?q:0),axis,tilesPerFace);
   }
 }
 if(faces!==capacity)throw Error("Adaptive face count mismatch");
 // The outgoing diffusion fractions scale linearly with the step duration.
 // Choose a single stable grid before sending the first observation.
 const requested=steps;
 if(autoSteps){
   let peak=0;
   for(const value of out)peak=Math.max(peak,value);
   if(!Number.isFinite(peak))throw RangeError("Nonfinite adaptive flux");
   while(peak>1){
     steps*=2;
     if(steps>1024||steps*size>30000000)throw RangeError("Stable time step exceeds station work budget");
     peak/=2;
   }
   if(steps!==requested){
     const ratio=requested/steps;
     for(let e=0;e<faces;e++)weights[e]*=ratio;
     for(let i=0;i<size;i++)out[i]*=ratio;
     for(let j=0;j<N;j++)if(mask[j]&&labels[j]===label)
       retain.fill(Math.exp(-loss/(2*steps)),offsets[j],offsets[j+1]);
   }
 }
 if(out.some(v=>!Number.isFinite(v)||v>1))throw RangeError("Unstable adaptive time step");
 const sampleStride=autoSteps?steps/16:2;
 const field=new Float64Array(size).fill(1),predict=new Float64Array(size);
 // The stability check is complete. Each flux call clears this scratch space.
 const delta=out;
 let removed=0;
 function decay(){
   for(let i=0;i<size;i++){
     const next=field[i]*retain[i];
     removed+=(field[i]-next)*volume[i];field[i]=next;
   }
 }
 function flux(values){
   delta.fill(0);
   for(let e=0;e<left.length;e++){
     const a=left[e],b=right[e],transfer=weights[e]*(values[b]-values[a]);
     delta[a]+=transfer;delta[b]-=transfer;
   }
 }
 function averages(){
   const mean=new Float64Array(N);
   for(let j=0;j<N;j++)for(let i=offsets[j];i<offsets[j+1];i++)mean[j]+=field[i]*volume[i];
   return mean;
 }
 if(observe)observe(0,averages());
 for(let step=0;step<steps;step++){
   decay();flux(field);
   for(let i=0;i<size;i++)predict[i]=field[i]+delta[i]/volume[i];
   flux(predict);
   // Apply the second half decay while the corrected value is still local.
   for(let i=0;i<size;i++){
     const corrected=(field[i]+predict[i]+delta[i]/volume[i])/2;
     const next=corrected*retain[i];
     removed+=(corrected-next)*volume[i];
     field[i]=next;
   }
   if(observe&&(step+1)%sampleStride===0)observe(step+1,averages());
 }
 const mean=averages();
 if(observe&&steps%2)observe(steps,mean.slice());
 const residual=mean.reduce((a,b)=>a+b,0)-count+removed;
 if(!(Math.abs(residual)<=1e-9*count)||field.some(v=>!(v>=0)))throw Error("Adaptive balance failure");
 return {mean,steps,refined,activeCells:size,uniformActiveCells:children*count,faces:left.length,
   residualAttomoles:residual*spacing.reduce((a,b)=>a*b,.001)};
}
if(typeof module!=="undefined")module.exports.adaptiveStation=adaptiveStation;

// Add exactly one layer across active faces. Read only the original marks.
function expandStationFaces(mask,dims,marked){
 const result=marked.slice(),[w,h]=dims;
 for(let i=0;i<mask.length;i++)if(mask[i]){
   for(const [axis,s] of [1,w,w*h].entries()){
     if(Math.floor(i/s)%dims[axis]+1>=dims[axis]||!mask[i+s])continue;
     if(marked[i]||marked[i+s])result[i]=result[i+s]=1;
   }
 }
 return result;
}
if(typeof module!=="undefined")module.exports.expandStationFaces=expandStationFaces;

// Compare whole-window errors on the same 17 stored snapshots.
function preferStationGrid(before,after){
 if(before.length!==17||after.length!==17)return false;
 const valid=v=>Number.isFinite(v)&&v>=0;
 return after.every((row,i)=>["maximum","rootMeanSquare"].every(key=>
   valid(row[key])&&valid(before[i][key])&&row[key]<=before[i][key]))&&
   Math.max(...after.map(r=>r.maximum))<Math.max(...before.map(r=>r.maximum));
}
if(typeof module!=="undefined")module.exports.preferStationGrid=preferStationGrid;
// Heuristic for the fixed one-second synthetic station trial only.
// Four one-axis diffusion lengths, rounded up in units of the shortest pitch.
function stationReach(mask,dims,spacing,boundary,diffusivity=10){
 if(![5,10,20].includes(diffusivity)||spacing.length!==3||spacing.some(v=>!Number.isFinite(v)||v<=0))
   throw RangeError("Unsupported spacing or diffusivity");
 const layers=Math.ceil(4*Math.sqrt(2*diffusivity*1)/Math.min(...spacing));
 if(!Number.isSafeInteger(layers)||layers<1||layers>8)throw RangeError("Unsupported station reach");
 let marks=boundary;
 for(let i=0;i<layers;i++)marks=expandStationFaces(mask,dims,marks);
 return {layers,marks};
}
if(typeof module!=="undefined")module.exports.stationReach=stationReach;

// Screen paired differences at one source station. No statistical inference.
function stationEffects(frame,k){
 function contrasts(row){
   if(!row)return null;
   const base=row.samples[k],b=row.branches;
   const values=[base,b.loss[k]];
   if(b.boundary)values.push(b.boundary[k],b.joint[k]);
   if(!values.every(Number.isFinite))throw Error("Missing branch concentration");
   const delta={loss:b.loss[k]-base};
   if(b.boundary){
     delta.boundary=b.boundary[k]-base;
     delta.joint=b.joint[k]-base;
     delta.interaction=(b.joint[k]-b.boundary[k])-delta.loss;
   }
   return delta;
 }
 const original=contrasts(frame),space=contrasts(frame.uniformComparison),time=contrasts(frame.timeCheck);
 const effects={};
 for(const [key,value] of Object.entries(original)){
   const spatial=space?.[key]??null,temporal=time?.[key]??null;
   const checks=[spatial,temporal].filter(v=>v!==null);
   if(![value,...checks].every(Number.isFinite))throw Error("Invalid branch effect");
   const largestChange=checks.length?Math.max(...checks.map(v=>Math.abs(v-value))):null;
   const floor=64*Number.EPSILON*Math.max(1,Math.abs(value),...checks.map(Math.abs));
   const status=Math.abs(value)<=floor?"NEAR_ZERO":
     checks.some(v=>Math.sign(v)!==Math.sign(value)||Math.abs(v)<=floor)?"DIRECTION_UNRESOLVED":
     largestChange!==null&&largestChange>=Math.abs(value)?"CHANGE_AS_LARGE":
     checks.length<2?"INCOMPLETE":"SAME_DIRECTION";
   effects[key]={value,spatial,temporal,largestChange,status};
 }
 return effects;
}
if(typeof module!=="undefined")module.exports.stationEffects=stationEffects;

// Both grids must independently pass the spatial and temporal contrast screens.
function pairedStationStatus(a,b){
 if(!a||!b||![a.value,b.value,a.spatial,b.spatial,a.temporal,b.temporal].every(Number.isFinite))
   return "UNKNOWN";
 const first=a.status==="SAME_DIRECTION",second=b.status==="SAME_DIRECTION";
 if(first!==second)return "GRID_DEPENDENT";
 if(!first)return "UNRESOLVED";
 if(a.value*b.value<=0)return "GRID_DEPENDENT";
 return "AGREES";
}
if(typeof module!=="undefined")module.exports.pairedStationStatus=pairedStationStatus;

function stationDepthStatus(a,b,c,d){
 const grids=[pairedStationStatus(a,b),pairedStationStatus(c,d)];
 const depths=[pairedStationStatus(a,c),pairedStationStatus(b,d)];
 if(grids.includes("UNKNOWN")||depths.includes("UNKNOWN"))return "UNKNOWN";
 const grid=grids.includes("GRID_DEPENDENT"),depth=depths.includes("GRID_DEPENDENT");
 if(grid&&depth)return "BOTH_DEPENDENT";
 if(grid)return "GRID_DEPENDENT";
 if(depth)return "DEPTH_DEPENDENT";
 return grids.every(s=>s==="AGREES")&&depths.every(s=>s==="AGREES")?"AGREES":"UNRESOLVED";
}
if(typeof module!=="undefined")module.exports.stationDepthStatus=stationDepthStatus;

// Align local integer indices before solving. A source cell has exactly one owner.
function joinStationWindows(windows,scopes){
 if(windows.length!==scopes.length||windows.length<2)throw Error("Missing window geometry");
 const axes=[0,1,2];
 const origin=axes.map(j=>Math.min(...scopes.map(s=>s.originXYZ[j])));
 const dims=axes.map(j=>Math.max(...scopes.map(s=>s.originXYZ[j]+s.dimensionsXYZ[j]))-origin[j]);
 const volume=dims.reduce((p,n)=>p*n,1);
 if(!Number.isSafeInteger(volume)||volume<1||volume>32768)throw RangeError("Unsupported union size");
 const patch=new Uint16Array(volume),mask=new Uint8Array(volume),seen=new Uint8Array(volume);
 const indices=windows[0].indices.map(()=>null);
 for(const [n,part] of windows.entries()){
   const scope=scopes[n],[w,h,d]=scope.dimensionsXYZ;
   const [x,y,z]=scope.originXYZ.map((v,j)=>v-origin[j]);
   if(part.patch.length!==w*h*d||part.mask.length!==w*h*d||part.indices.length!==indices.length)
     throw Error("Window shape mismatch");
   const offset=i=>x+i%w+dims[0]*(y+Math.floor(i/w)%h+dims[1]*(z+Math.floor(i/(w*h))));
   for(let i=0;i<part.patch.length;i++){
     const j=offset(i);
     if(seen[j]&&(patch[j]!==part.patch[i]||mask[j]!==part.mask[i]))throw Error("Conflicting source cells");
     seen[j]=1;patch[j]=part.patch[i];mask[j]=part.mask[i];
   }
   part.indices.forEach((i,k)=>{
     if(i===null)return;
     if(!Number.isInteger(i)||i<0||i>=part.patch.length||!part.mask[i])throw Error("Invalid route cell");
     const j=offset(i);
     if(indices[k]!==null&&indices[k]!==j)throw Error("Route position mismatch");
     indices[k]=j;
   });
 }
 if(seen.includes(0))throw Error("Incomplete rectangular union");
 return {patch,mask,indices,origin,dims};
}
if(typeof module!=="undefined")module.exports.joinStationWindows=joinStationWindows;


// Uniformization of the joined reflecting grid for shared parent-cell means.
// The longest retained walk bounds the required halo in subcells.
function stationProbe(mask,labels,dims,spacing,label,index,route=[index],station=0,finest=8){
 if(finest!==4&&finest!==8)throw Error("Invalid probe resolution");
 const levels=[finest/4,finest/2,finest],plans=[];
 let work=0;
 if(!Number.isInteger(index)||!mask[index]||labels[index]!==label||
    dims.length!==3||dims.some(n=>!Number.isSafeInteger(n)||n<1)||
    dims.reduce((a,b)=>a*b,1)!==mask.length||labels.length!==mask.length||
    spacing.length!==3||spacing.some(h=>!Number.isFinite(h)||h<=0))throw Error("Invalid station probe");
 if(route[station]!==index||!Number.isInteger(station))throw Error("Invalid probe station");
 const position=j=>[j%dims[0],Math.floor(j/dims[0])%dims[1],Math.floor(j/(dims[0]*dims[1]))];
 const point=position(index);
 for(const n of levels){
   const rates=Array.from(spacing,h=>10*(n/h)**2);
   const rate=2*rates.reduce((a,b)=>a+b,0)+.1;
   if(rate>32)return {status:"UNKNOWN",reason:"reference rate exceeds 32 per second"};
   // Upper bound the omitted Poisson tail at one second by a geometric series.
   let jumps=0,weight=Math.exp(-rate);
   while(true){
     const next=weight*rate/(jumps+1),ratio=rate/(jumps+2);
     if(ratio<1&&next/(1-ratio)<=1e-16)break;
     jumps++;weight=next;
   }
   plans.push({n,rates,rate,jumps});
 }
 // Prefer positions close in route order. Skipping a costly point leaves room for later ones.
 const parents=new Map();
 let lo=point,hi=point;
 function include(j){
   if(j===null||parents.has(j))return;
   if(!Number.isInteger(j)||!mask[j]||labels[j]!==label)throw Error("Invalid probe route");
   const p=position(j),low=p.map((v,i)=>Math.min(v,lo[i])),high=p.map((v,i)=>Math.max(v,hi[i]));
   let total=0;
   const boxes=plans.map(({n,jumps})=>{
     const start=low.map(v=>Math.max(0,v*n-jumps));
     const size=high.map((v,i)=>Math.min(dims[i]*n,(v+1)*n+jumps)-start[i]);
     // Count subcells by minimum face jumps to the selected bounding box.
     // Convolve the three one-dimensional distance histograms, clipping at real faces.
     let counts=[1];
     for(let axis=0;axis<3;axis++){
       const left=low[axis]*n,right=(dims[axis]-1-high[axis])*n;
       const width=(high[axis]-low[axis]+1)*n;
       const next=new Array(jumps+1).fill(0);
       for(let r=0;r<counts.length;r++){
         next[r]+=counts[r]*width;
         for(let q=1;q+r<=jumps;q++)next[r+q]+=counts[r]*((q<=left)+(q<=right));
       }
       counts=next;
     }
     const cells=counts.reduce((a,b)=>a+b,0);
     const visits=counts.reduce((a,b,r)=>a+b*(jumps+1-r),0);
     total+=visits;
     return {start,size,cells,visits};
   });
   if(total>30000000||boxes.some(box=>box.cells>1000000))return;
   boxes.forEach((box,i)=>Object.assign(plans[i],box));
   work=total;lo=low;hi=high;
   parents.set(j,parents.size);
 }
 include(index);
 if(!parents.size)return {status:"UNKNOWN",reason:"reference work limit"};
 for(let distance=1;distance<route.length;distance++){
   if(station>=distance)include(route[station-distance]);
   if(station+distance<route.length)include(route[station+distance]);
 }
 const slots=route.map(j=>parents.get(j)??null);
 const byLevel=plans.map(({n,rates,rate,jumps,start,size,cells,visits})=>{
   const [w,h,d]=size,kind=new Uint8Array(cells);
   const selected=Array.from(parents,()=>[]);
   let a=new Float64Array(cells).fill(1),b=new Float64Array(cells);
   const lower=lo.map((v,i)=>v*n-start[i]),upper=hi.map((v,i)=>(v+1)*n-start[i]);
   const base=new Int32Array(h*d),distance=new Int32Array(h*d);
   let used=0;
   // Pack only rows inside the face-connected halo. base[row]+x addresses a subcell.
   for(let z=0;z<d;z++)for(let y=0;y<h;y++){
     const row=z*h+y;
     distance[row]=Math.max(0,lower[1]-y,y-upper[1]+1)+Math.max(0,lower[2]-z,z-upper[2]+1);
     const reach=jumps-distance[row];
     if(reach<0)continue;
     const first=Math.max(0,lower[0]-reach),end=Math.min(w,upper[0]+reach);
     base[row]=used-first;
     for(let x=first;x<end;x++,used++){
       const parent=Math.floor((x+start[0])/n)+dims[0]*(Math.floor((y+start[1])/n)+dims[1]*Math.floor((z+start[2])/n));
       if(mask[parent])kind[used]=labels[parent]===label?2:1;
       const slot=parents.get(parent);
       if(slot!==undefined)selected[slot].push(used);
     }
   }
   if(used!==cells)throw Error("Probe storage mismatch");
   let visited=used;
   if(selected.some(group=>group.length!==n**3))throw Error("Incomplete probe");
   const weights=Array.from({length:17},(_,t)=>Math.exp(-rate*t/16));
   const rows=selected.map(()=>weights.map(()=>0));
   for(let k=0;k<=jumps;k++){
     selected.forEach((group,j)=>{
       const mean=group.reduce((sum,i)=>sum+a[i],0)/group.length;
       for(let t=0;t<=16;t++)rows[j][t]+=weights[t]*mean;
     });
     for(let t=0;t<=16;t++)weights[t]*=rate*t/(16*(k+1));
     if(k===jumps)break;
     // After each jump the outermost layer can no longer reach a sample.
     for(let z=0;z<d;z++)for(let y=0;y<h;y++){
       const row=z*h+y,reach=jumps-k-1-distance[row];
       if(reach<0)continue;
       const first=Math.max(0,lower[0]-reach),end=Math.min(w,upper[0]+reach);
       visited+=end-first;
       for(let x=first;x<end;x++){
         const i=base[row]+x;
         if(!kind[i])continue;
         const v=a[i];
         let change=kind[i]===2?-.1*v:0;
         if(x&&kind[i-1])change+=rates[0]*(a[i-1]-v);
         if(x+1<w&&kind[i+1])change+=rates[0]*(a[i+1]-v);
         if(y&&kind[base[row-1]+x])change+=rates[1]*(a[base[row-1]+x]-v);
         if(y+1<h&&kind[base[row+1]+x])change+=rates[1]*(a[base[row+1]+x]-v);
         if(z&&kind[base[row-h]+x])change+=rates[2]*(a[base[row-h]+x]-v);
         if(z+1<d&&kind[base[row+h]+x])change+=rates[2]*(a[base[row+h]+x]-v);
         b[i]=v+change/rate;
       }
     }
     [a,b]=[b,a];
   }
   if(visited!==visits)throw Error("Probe work mismatch");
   if(rows.some(row=>row.some(v=>!Number.isFinite(v)||v<0||v>1+1e-12)))throw Error("Invalid probe concentration");
   return rows;
 });
 const values=byLevel.map(rows=>rows[0]);
 const covered=slots.filter(v=>v!==null).length;
 let peak=0;
 for(let j=0;j<parents.size;j++)for(let t=0;t<=16;t++)
   peak=Math.max(peak,Math.abs(byLevel[2][j][t]-byLevel[1][j][t]));
 return {status:"SOLVED",levels,point,work,plans,slots,byLevel,covered,peak,units:"micromoles per litre",values};
}
if(typeof module!=="undefined")module.exports.stationProbe=stationProbe;


// Each batch reads the original joined domain. Only sampled means survive between batches.
function routeProbes(mask,labels,dims,spacing,label,route,station,limit=4,finest=8){
 if(![4,8,24].includes(limit))throw Error("Invalid probe batch limit");
 const slots=route.map(()=>null),pending=route.slice(),batches=[];
 const byLevel=[[],[],[]],plans=[];
 let anchor=station,work=0,peak=0,first,reason;
 while(anchor>=0&&batches.length<limit){
   const result=stationProbe(mask,labels,dims,spacing,label,pending[anchor],pending,anchor,finest);
   if(result.status!=="SOLVED"){
     if(!first)return result;
     reason=result.reason;
     break;
   }
   if(!first)first=result;
   const offset=byLevel[0].length;
   result.byLevel.forEach((series,i)=>byLevel[i].push(...series));
   result.slots.forEach((slot,i)=>{
     if(slot===null)return;
     if(pending[i]===null||slots[i]!==null)throw Error("Duplicate route probe");
     slots[i]=offset+slot;
     pending[i]=null;
   });
   if(slots[anchor]!==offset)throw Error("Missing probe anchor");
   batches.push({anchor,offset,unique:result.byLevel[0].length,covered:result.covered,work:result.work});
   for(const plan of result.plans)plans.push({...plan,batch:batches.length-1});
   work+=result.work;
   peak=Math.max(peak,result.peak);
   anchor=pending.findIndex(v=>v!==null);
 }
 const eligible=route.filter(v=>v!==null).length,covered=slots.filter(v=>v!==null).length;
 return {status:"SOLVED",levels:first.levels,point:first.point,units:first.units,values:first.values,
   byLevel,plans,slots,batches,work,peak,eligible,covered,limit,
   coverageStatus:covered===eligible?"COMPLETE":"PARTIAL",
   reason:covered===eligible?null:reason||"batch limit"};
}
if(typeof module!=="undefined")module.exports.routeProbes=routeProbes;
