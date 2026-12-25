const assert=require("node:assert/strict");
const {requestTrials,packStarts}=require("../src/demand");
const {compareWaits}=require("../src/waits");
const {allocateOpening}=require("../src/budget");
let checked=0,protectedPairs=0;
// Independent hourly simulation. All requests are eligible by their planned
// slots. Count starts only when both a lane and a pack are available.
for(const lanes of [1,2,3])for(let code=0;code<256;code++){
 const times=[];
 for(let hour=0;hour<4;hour++){
   const count=(code>>(2*hour))&3;
   for(let i=0;i<Math.min(count,lanes);i++)times.push(hour);
 }
 for(let arrival=0;arrival<=5;arrival++)for(let ship=0;ship<=5;ship++){
   let prior;
   for(let opening=0;opening<=times.length;opening++){
     const actual=packStarts(times,lanes,{opening,ship,arrival});
     const expected=[];
     let available=opening;
     for(let h=0;h<=5+times.length;h++){
       if(h===arrival)available+=ship;
       for(let left=lanes;left>0&&available>0&&times[expected.length]<=h;left--){
         expected.push(h);available--;
       }
     }
     assert.deepEqual(actual,expected);
     const missed=times.filter((t,i)=>actual[i]!==t).length;
     if(prior&&prior.missed===missed&&prior.actual.length===actual.length){
       assert.deepEqual(prior.actual,actual);
       protectedPairs++;
     }
     prior={actual,missed};
     checked++;
   }
 }
}
const make=caseNumber=>({caseNumber,arrival:1,items:[{site:"Harbor",name:"Blood count",eligible:3}]});
const selected={encounters:[make(14),make(2),make(7)]};
const lanes={Harbor:2,Ridge:1,Valley:1};
const trials=requestTrials(selected,lanes,2,3);
assert.deepEqual(trials[2].requests.Harbor.map(r=>r.caseNumber??"extra"+r.burstNumber),[2,7,14,"extra1","extra2"]);
assert.deepEqual(trials[2].starts.Harbor,[3,3,4,4,5]);
assert.deepEqual(trials[3].starts.Harbor,[2,2,3,3,4]);
const original=Object.keys(lanes).map(site=>({site,opening:2,ship:1,arrival:6}));
const context={selected,lanes,extra:2,burstHour:3,original};
const report=allocateOpening(trials,lanes,original,0,false,false);
const waits=compareWaits(context,report);
assert.deepEqual(waits[2].counts,{longer:1,shorter:0,lost:2,gained:0,unchanged:0,stillUnfilled:2});
assert.equal(waits[2].rows[0].beforeWait,0);
assert.equal(waits[2].rows[0].afterWait,3);
assert.equal(waits[2].rows[1].afterWait,null);
assert.equal(waits[2].rows[3].beforeWait,null);
report.rows[0].missed++;
assert.throws(()=>compareWaits(context,report),/disagrees/);
console.log({checked,protectedPairs});
