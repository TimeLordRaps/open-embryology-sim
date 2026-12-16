"""Run offline station jobs, then inject late results and a failed worker."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    for entry in ("anatomy.html","label_stack.html"):
        page=browser.new_page()
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto((Path(__file__).resolve().parent.parent/"pages"/entry).as_uri())
        result=page.evaluate("""async ()=>{
          const dims=[8,8,8],data=new Uint8Array(512).fill(2);
          const path=[288,289,290,291,292],scale={centres:[24,24,144]};
          const cells=path.map(i=>[i%8,4,4]);
          const simulate=(points,k,...options)=>routeOxygen(data,dims,scale,[],2,points,k,...options);
          const real=await simulate(cells,2,false,false,16).result;
          if(real.frames.length!==17||Math.abs(real.frames[16].samples[2]-Math.exp(-.1))>1e-12)
            throw Error("Wrong uniform-loss result");
          if(idleStation||activeStations.size)throw Error("Default retained worker");
          reuseStationWorkers=true;
          await simulate(cells,2,false,false,16).result;
          const first=idleStation;
          if(!first)throw Error("Missing reusable worker");
          const other=simulate(cells,1,false,false,32);
          if(idleStation!==null)throw Error("Busy worker retained");
          const concurrent=simulate(cells,3,false,false,16);
          const oldHandler=first.onmessage;
          const later=await other.result;
          const also=await concurrent.result;
          if(later.station!==1||also.station!==3||!idleStation||activeStations.size)
            throw Error("Concurrent results crossed");
          const cached=idleStation;
          const next=simulate(cells,4,false,false,16);
          cached.onmessage({data:{ticket:0,frames:[]}});
          oldHandler({data:{ticket:2,frames:[]}});
          other.cancel();
          if((await next.result).frames.length!==17||idleStation!==cached)
            throw Error("Old handle affected reuse");
          const cancelled=simulate(cells,0,false,false,16);
          cancelled.cancel();
          await cancelled.result.then(()=>{throw Error("Cancelled job succeeded")},e=>{
            if(e.name!=="AbortError")throw e;
          });
          if(idleStation||activeStations.size)throw Error("Cancelled worker retained");
          const bad=routeOxygen(data,dims,{centres:[0,1,1]},[],2,cells,1,false,false,16);
          await bad.result.then(()=>{throw Error("Invalid grid succeeded")},()=>{});
          if(idleStation||activeStations.size)throw Error("Failed worker retained");
          const again=await simulate(cells,2,false,false,16).result;
          if(JSON.stringify(real)!==JSON.stringify(again))throw Error("Recovery changed result");
          resetStations();
          if(idleStation||activeStations.size)throw Error("Worker reset failed");
          const jobs=[];
          const trace={nodes:cells.map((cell,step)=>({step})),comparison:{trials:[],selectedWeight:null}};
          function delayed(points,k){
            const job={k,cancel(){this.stopped=true}};
            job.result=new Promise((resolve,reject)=>Object.assign(job,{resolve,reject}));
            jobs.push(job);return job;
          }
          const panel=routeInspector(data,dims,scale.centres,path,{trace,label:2},[],()=>{},delayed);
          document.body.append(panel);
          const input=panel.querySelector("input"),oxygen=panel.querySelector("[data-oxygen-route]");
          panel.querySelector("[data-solver]").value="16";
          oxygen.checked=true;panel.open=true;
          const tick=()=>new Promise(resolve=>setTimeout(resolve,25));
          await tick();
          function move(k){input.value=k;input.dispatchEvent(new Event("change",{bubbles:true}))}
          move(1);
          if(!jobs[0].stopped||trace.oxygen)throw Error("Wrong pending state");
          jobs[1].resolve({...real,station:1});await tick();
          jobs[0].resolve(real);await tick();
          if(trace.oxygen.station!==1)throw Error("Stale result accepted");
          move(3);
          if(trace.oxygen)throw Error("Old receipt retained");
          jobs[2].reject(Error("synthetic failure"));await tick();
          if(trace.oxygen||!panel.querySelector("[data-oxygen-note]").textContent.includes("synthetic failure"))
            throw Error("Failure was hidden");
          move(4);panel.open=false;await tick();
          jobs[3].resolve(real);await tick();
          if(!jobs[3].stopped||trace.oxygen)throw Error("Closed panel accepted result");
          panel.remove();
          const sameGrid=await simulate(cells,2,false,false,16,false,true,false,true,10,true,true,false,false,true).result;
          if(sameGrid.stats.gridPair.status!=="UNKNOWN"||sameGrid.stats.gridPair.reason!=="no distinct grid"||
             sameGrid.frames.some(f=>f.gridPair))throw Error("Identical grids counted as evidence");
          const uniform=await simulate(cells,2,false,false,16,false,false,false,true,10,false,true).result;
          if(uniform.stats.branches.status!=="LOSS_ONLY"||uniform.frames.some(f=>"joint" in f.branches)||
             Math.abs(uniform.frames[16].branches.loss[2]-Math.exp(-.15))>1e-12)
            throw Error("No boundary should be available");
          for(let i=0;i<data.length;i++)if(i%8>=5)data[i]=1;
          const fine=await routeOxygen(data,dims,{centres:[5.88,5.88,16.55]},[],2,cells,2,
            false,false,16,false,false,false,true).result;
          if(fine.reachLayers!==4||fine.stats.refined!==512||fine.frames.some(f=>f.uniformComparison))
            throw Error("Fine spacing did not reach the whole small domain");
          scale.publishedDepth=[24,24,120];
          const live=routeInspector(data,dims,scale.centres,path,{trace,label:2},[],()=>{},simulate,scale.publishedDepth);
          document.body.append(live);
          const selector=live.querySelector("[data-solver]");
          selector.value="16";
          live.querySelector("[data-oxygen-route]").checked=true;
          live.open=true;
          async function ready(extra){
            for(let i=0;i<1200&&!trace.oxygen;i++)await tick();
            if(trace.oxygen?.extraLayer!==extra)throw Error(live.querySelector("[data-oxygen-note]").textContent);
            return trace.oxygen.stats.refined;
          }
          if(await ready(false)!==128)throw Error("Wrong interface");
          const endpoint={};
          for(const mode of ["16+","check","16+","16","32","32+","check","selective","check","selective","reach","16","reach5","reach","reach20"]){
            selector.value=mode;
            selector.dispatchEvent(new Event("change",{bubbles:true}));
            const extra=mode==="selective"||mode==="check"||mode.endsWith("+");
            if(await ready(extra)!==(mode==="reach20"?384:extra||mode.startsWith("reach")?256:128))throw Error("Incorrect layer depth");
            if(mode.startsWith("reach")){
              const coefficient=Number(mode.slice(5)||10);
              endpoint[coefficient]=trace.oxygen.frames[16].samples[4];
              if(trace.oxygen.diffusivitySquareMicrometresPerSecond!==coefficient||
                 trace.oxygen.reachLayers!==(coefficient===20?2:1)||trace.oxygen.compareUniform||
                 !live.querySelector("[data-oxygen-note]").textContent.includes("spacing-based layers"))
                throw Error("Wrong spacing plan");
            }else if(trace.oxygen.reachLayers)throw Error("Stale spacing plan");
            const frames=trace.oxygen.frames;
            const audit=trace.oxygen.stats.refinement;
            if(mode==="selective"?(audit?.decision!=="below threshold"||audit.flagged!==0):!!audit)
              throw Error("Wrong selective refinement state");
            if(mode==="check"||mode==="selective"){
              const check=frames[16].uniformComparison;
              if(check.count!==512||frames[0].uniformComparison.maximum!==0||
                 !(check.maximum>0&&check.maximum>=check.rootMeanSquare)||
                 !live.querySelector("[data-oxygen-note]").textContent.includes("Uniform grid comparison"))
                throw Error("Invalid uniform check");
            }else if(frames.some(f=>f.uniformComparison))throw Error("Stale comparison");
            if(live.querySelector("[data-oxygen-note]").textContent.includes("plus one layer")!==extra)
              throw Error("Wrong refinement caption");
          }
          const toggle=live.querySelector("[data-time-check]");
          for(const checked of [true,false,true]){
            toggle.checked=checked;
            toggle.dispatchEvent(new Event("change",{bubbles:true}));
            await ready(false);
            const r=trace.oxygen,t=r.stats.timeCheck;
            if(!checked){
              if(t||r.frames.some(f=>f.timeCheck))throw Error("Stale sensitivity");
              continue;
            }
            if(t.status!=="COMPARED"||t.fineSteps!==64||t.peak!==Math.max(...r.frames.map(f=>f.timeCheck.maximum))||
               !(t.peak>0)||r.frames[0].timeCheck.maximum!==0||r.frames.some(f=>"field" in f)||
               !live.querySelector("[data-oxygen-note]").textContent.includes("Half time step"))
              throw Error("Invalid sensitivity report");
          }
          const space=live.querySelector("[data-space-check]");
          for(const [spatial,temporal] of [[true,true],[true,false],[false,false],[true,true]]){
            space.checked=spatial;
            toggle.checked=temporal;
            space.dispatchEvent(new Event("change",{bubbles:true}));
            await ready(false);
            const r=trace.oxygen,report=r.stats.sensitivity;
            if(report.frameCount!==17||report.baselineSteps!==32||report.baselineCells!==24704)
              throw Error("Incorrect baseline");
            for(const [axis,key,on] of [["spatial","uniformComparison",spatial],["temporal","timeCheck",temporal]]){
              const summary=report[axis];
              if(!on){
                if(summary.status!=="UNCHECKED"||"peak" in summary||r.frames.some(f=>key in f))
                  throw Error("Stale comparison state");
                continue;
              }
              const peaks=r.frames.map(f=>f[key].maximum);
              if(summary.status!=="COMPARED"||summary.peak!==Math.max(...peaks)||
                 summary.firstPeakSeconds!==peaks.indexOf(summary.peak)/16)throw Error("Wrong peak");
            }
            if(r.frames.some(f=>"field" in f)||r.frames[16].samples[4]!==endpoint[20])
              throw Error("Comparison changed baseline");
          }
          const branch=live.querySelector("[data-branches]");
          for(const checked of [true,false,true]){
            branch.checked=checked;
            branch.dispatchEvent(new Event("change",{bubbles:true}));
            await ready(false);
            const r=trace.oxygen;
            if(r.frames[16].samples[4]!==endpoint[20])throw Error("Changed baseline");
            if(!checked){
              if(r.stats.branches||r.frames.some(f=>f.branches))throw Error("Stale branches");
            }else if(r.stats.branches.added!==64||r.frames.some(f=>f.branches.joint.length!==5||!f.timeCheck.branches||!f.uniformComparison.branches||!f.effects.interaction)||
              !live.querySelector("[data-oxygen-note]").textContent.includes("Interaction"))
              throw Error("Missing branches");
          }
          resetStations();
          const extend=live.querySelector("[data-extend-reach]");
          function setExpansion(value){
            extend.checked=value;
            extend.dispatchEvent(new Event("change",{bubbles:true}));
          }
          setExpansion(true);setExpansion(false);setExpansion(true);
          if(await ready(false)!==448||trace.oxygen.reachLayers!==3||!trace.oxygen.extendReach)
            throw Error("Stale reach change");
          if(!live.querySelector("[data-oxygen-note]").textContent.includes("Across 16 frames after start"))
            throw Error("Missing trajectory summary");
          for(const [key,tally] of Object.entries(trace.oxygen.stats.branches.postStartCounts)){
            const flags=trace.oxygen.frames.slice(1).map(f=>f.effects[key].status);
            if(flags.length!==16||flags.some(v=>tally[v]!==flags.filter(t=>v===t).length)||
               Object.values(tally).reduce((a,b)=>a+b,0)!==16)throw Error("Incorrect trajectory counts");
          }
          const extended=trace.oxygen.frames.map(f=>f.effects);
          setExpansion(false);
          if(await ready(false)!==384||trace.oxygen.extendReach||trace.oxygen.frames[16].samples[4]!==endpoint[20])
            throw Error("Original spacing calculation did not replay");
          const original=trace.oxygen.frames.map(f=>f.effects);
          const paired=live.querySelector("[data-pair-grids]");
          function setPair(value){
            paired.checked=value;
            paired.dispatchEvent(new Event("change",{bubbles:true}));
          }
          setPair(true);setPair(false);setPair(true);
          await ready(false);
          const combined=trace.oxygen;
          if(combined.stats.gridPair.status!=="COMPARED"||combined.stats.gridPair.extraStats.activeCells!==448*64+64)
            throw Error("Incorrect second grid");
          for(const [i,f] of combined.frames.entries()){
            if(JSON.stringify(f.effects)!==JSON.stringify(original[i]))throw Error("Original changed");
            for(const [key,row] of Object.entries(f.gridPair)){
              if(JSON.stringify(row.extra)!==JSON.stringify(extended[i][key]))throw Error("Second grid changed");
              if(!i&&row.status!=="UNRESOLVED")throw Error("Zero treated as agreement");
            }
          }
          setPair(false);
          await ready(false);
          if(trace.oxygen.stats.gridPair||trace.oxygen.frames.some(f=>f.gridPair))throw Error("Stale grid pair");
          const depth=live.querySelector("[data-route-depth]");
          const setDepth=enabled=>{
            depth.checked=enabled;
            depth.dispatchEvent(new Event("change",{bubbles:true}));
          };
          setDepth(true);setDepth(false);setDepth(true);
          await ready(false);
          if(trace.oxygen.depthAssumption!=="publishedDepth"||trace.oxygen.spacingMicrometres[2]!==120||
             !live.querySelector("[data-oxygen-note]").textContent.includes("published depth assumed"))
            throw Error("Stale depth assumption");
          setDepth(false);
          await ready(false);
          if(trace.oxygen.spacingMicrometres[2]!==144||trace.oxygen.frames[16].samples[4]!==endpoint[20])
            throw Error("Centre depth did not replay");
          setDepth(true);
          await ready(false);
          resetStations();
          if(!(endpoint[5]<endpoint[10]&&endpoint[10]<endpoint[20]))throw Error("Transport did not respond");
          const unstable=routeOxygen(data,dims,{centres:[4,4,4]},[],2,cells,2,
            false,false,16,false,true,false,true,20,true,true);
          const recovered=await unstable.result;
          if(recovered.frames[16].effects.loss.status!=="INCOMPLETE"||recovered.stats.sensitivity.spatial.status!=="UNKNOWN"||
             recovered.stats.sensitivity.temporal.status!=="COMPARED"||
             recovered.stats.steps!==128||recovered.stats.requestedSteps!==32||
             recovered.frames.length!==17||recovered.frames.some((f,i)=>f.step!==8*i||f.seconds!==i/16))
            throw Error("Incorrect recovered timeline");
          const dense=new Uint8Array(4096).fill(1);
          for(let i=0;i<dense.length;i++)if(i%2)dense[i]=2;
          const limited=await routeOxygen(dense,[16,16,16],{centres:[4,4,4]},[],2,[[7,8,8]],0,
            false,false,16,false,true,false,true,10,true).result;
          if(limited.stats.sensitivity.temporal.status!=="UNKNOWN"||limited.stats.timeCheck.status!=="UNKNOWN"||limited.frames.length!==17||
             limited.frames.some(f=>"field" in f||f.timeCheck))throw Error("Missing budget abstention");
          const over=routeOxygen(dense,[16,16,16],{centres:[4,4,4]},[],2,[[7,8,8]],0,
            false,false,16,false,false,false,true,20);
          await over.result.then(()=>{throw Error("Work budget bypass")},error=>{
            if(!error.message.includes("work budget"))throw error;
          });
          setPair(true);
          await ready(false);
          if(!live.querySelector("[data-oxygen-note]").textContent.includes("Original versus one more layer"))
            throw Error("Missing paired readout");
          const depthPair=live.querySelector("[data-pair-depths]");
          function setBoth(v){
            depthPair.checked=v;
            depthPair.dispatchEvent(new Event("change",{bubbles:true}));
          }
          setBoth(true);setBoth(false);setBoth(true);
          await ready(false);
          const both=trace.oxygen,report=both.stats.sensitivity.depthPair;
          if(report.status!=="COMPARED"||report.alternateSpacing[2]!==144||
             !live.querySelector("[data-oxygen-note]").textContent.includes("Two grids at depths"))
            throw Error("Missing depth report");
          for(const [key,tally] of Object.entries(report.postStartCounts)){
            const statuses=both.frames.slice(1).map(f=>f.depthPair[key].status);
            if(Object.values(tally).reduce((a,b)=>a+b,0)!==16||
               statuses.some(v=>tally[v]!==statuses.filter(s=>s===v).length))throw Error("Bad counts");
          }
          setDepth(false);
          await ready(false);
          for(const [i,f] of trace.oxygen.frames.entries()){
            for(const [key,r] of Object.entries(f.depthPair)){
              const previous=both.frames[i].depthPair[key];
              if(JSON.stringify(previous.alternate)!==JSON.stringify(f.effects[key])||
                 JSON.stringify(previous.alternateExtra)!==JSON.stringify(f.gridPair[key].extra)||
                 r.maximumDepthShift!==previous.maximumDepthShift||r.status!==previous.status)
                throw Error("Depth order changed result");
            }
          }
          const route=trace.oxygen,colors=live.querySelector("[data-screen-effect]");
          const map=live.querySelector("[data-screen-map]"),clock=live.querySelector("[data-time]");
          if(route.stats.sensitivity.depthPair.routeCoverage.uniqueCells!==5)throw Error("Bad coverage");
          for(const effect of ["loss","boundary","joint","interaction"]){
            colors.value=effect;
            colors.dispatchEvent(new Event("change",{bubbles:true}));
            if(trace.oxygen!==route||map.hidden||route.display.routeEffect!==effect||
               !map.getAttribute("aria-label").includes("5 of 5"))throw Error("Bad route map");
            for(const [i,f] of route.frames.entries()){
              const row=f.routeScreen[effect];
              if(row.length!==5||row[route.station]!==f.depthPair[effect].status||
                 JSON.stringify(row)!==JSON.stringify(both.frames[i].routeScreen[effect]))throw Error("Inconsistent screen");
            }
          }
          clock.value=8;clock.dispatchEvent(new Event("change",{bubbles:true}));
          if(trace.oxygen!==route||route.display.seconds!==.5)throw Error("Map time changed trial");
          const long=new Uint8Array(24*4*4).fill(2);
          for(let i=0;i<long.length;i++)if(i%24>=12)long[i]=1;
          const probes=[[0,1,1],[10,1,1],[11,1,1],[10,1,1]];
          const audit=await routeOxygen(long,[24,4,4],scale,[],2,probes,1,
            false,false,16,false,true,false,true,10,true,true,false,false,true,true).result;
          const coverage=audit.stats.sensitivity.depthPair.routeCoverage;
          if(coverage.inWindow!==3||coverage.positions!==4||coverage.uniqueCells!==2||
             audit.frames.some(f=>f.routeScreen.loss[0]!==null||f.routeScreen.loss[1]!==f.routeScreen.loss[3]))
            throw Error("Clipped or duplicate probe counted incorrectly");
          for(const alt of [undefined,[24,24,144],[24,24,6]]){
            const result=await routeOxygen(data,dims,{centres:scale.centres,publishedDepth:alt},[],2,
              cells,2,false,false,16,false,true,false,true,20,true,true,false,false,true,true).result;
            if(result.stats.sensitivity.depthPair.status!=="UNKNOWN"||result.frames.some(f=>f.depthPair))
              throw Error("Unmatched comparison accepted");
          }
          resetStations();
          return real.execution;
        }""")
        if os.getenv("LAYER_PREVIEW"):
            page.locator("[data-screen-map]").last.screenshot(path=os.environ["LAYER_PREVIEW"]+entry+"-map.png")
            page.locator("[data-oxygen-note]").last.screenshot(path=os.environ["LAYER_PREVIEW"]+entry+".png")
        assert result=="worker" and not errors,errors
        print("PASS",entry,"offline reuse, concurrency, cancellation, stale reply, recovery, reset, close and extra layer")
        page.close()
    browser.close()
