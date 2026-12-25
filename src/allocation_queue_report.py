from pathlib import Path
import hashlib,json
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_capacity.json").read_text())
for name,digest in data["sources"].items():
    if hashlib.sha256((root/"src"/name).read_bytes()).hexdigest()!=digest:
        raise ValueError("Source changed "+name)
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shared scan queue | Open Embryology Sim</title>
<style>
body{margin:auto;max-width:1080px;padding:4vw;background:#f2f6f4;color:#173937;font:16px/1.55 system-ui}
h1{font:clamp(2rem,5vw,3.4rem) Georgia;margin:.4em 0}p{max-width:83ch}
small{letter-spacing:.1em;color:#16655b;font-weight:bold}
section{background:white;border:1px solid #c9d8d4;border-radius:12px;overflow:auto;max-height:65vh}
table{border-collapse:collapse;width:100%;text-align:right;font-variant-numeric:tabular-nums}
td,th{padding:.6rem .9rem;border-bottom:1px solid #dae5e2;white-space:nowrap}
th{position:sticky;top:0;background:#164d4e;color:white;font-weight:500}
th:first-child,td:first-child{text-align:left}tr:hover{background:#edf6f3}
select,button{font:inherit;padding:.4rem}button{background:#164d4e;color:white;border:none;border-radius:5px}
input{accent-color:#16655b;vertical-align:middle}
</style>
<style>
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1em;padding:1em;background:#deebe6;border-radius:12px}
label{display:grid;gap:.25em}output{font-weight:bold}select{max-width:100%}h1{margin-bottom:.2em}
#finding{background:#fff3da;border-left:4px solid #bf7126;padding:1rem}
</style>
<small>OPEN EMBRYOLOGY SIM · SYNTHETIC LOGISTICS</small>
<h1>Who waits for a scan?</h1>
<p>Ten days, eight fictional cases per day. Each same-visit repeat uses one slot that could serve another request. Other requests wait in arrival order until served. Repeat requests expire at day’s end.</p>
<div class="controls" id="controls">
<label>Repeat planner staffing forecast<select id="staffing"><option value="announced">Announced staffing</option><option value="nominal">Assume full shifts</option><option value="recent">Last observed even shift</option><option value="mean">Average observed even shifts</option><option value="robust">All staffing scenarios</option><option value="joint">Staffing and closure scenarios</option></select></label>
<label>Disruption notice<select id="notice"><option value="planned">Known in advance</option><option value="surprise">Unexpected</option></select></label>
<label>Added shift in millimetres<select id="shift"></select></label>
<label>Repeat error<select id="mode"><option value="separate">Separate shift</option><option value="shared">Shared shift</option></select></label>
<label>Repeat priority<select id="policy"><option value="nearest">Closest to threshold</option><option value="order">Case order</option></select></label>
</div>
<p><button id="reset">Reset scenario</button></p>
<p>Staffing reductions are scheduled on even days through day ten. An unexpected closure becomes known when it starts. An unexpected report delay becomes known after booking. The delay affects scans taken on the selected day.</p>
<p id="protection"></p>
<h3>Adaptive repeats · staffing forecasts</h3>
<button id="learnExample">Try learning from the last shift</button>
<button id="jointExample">Try an unexpected three-day closure</button>
<button id="changingExample">Try alternating shortages</button>
<label>Even-day losses<select id="pattern"><option value="fixed">Repeat the single loss setting</option><option value="custom">Set each shift separately</option></select></label>
<div id="shiftPanel" hidden><div class="controls" id="shiftControls"></div></div>
<p>All six planners see today's staffing and scheduled arrivals. The last-shift forecast starts at full capacity and updates after an ordinary even shift starts. Backup shifts are excluded. The selected forecast feeds the queue and dispatch comparisons below.</p>
<section><table><thead><tr><th>Forecast</th><th>Repeats</th><th>Requests over limit</th><th>Longest added wait in days</th><th>Total waiting days</th><th>Absolute error in slots</th></tr></thead><tbody id="forecastRows"></tbody></table></section>
<div id="scenarioPanel" hidden>
<p>Each future ordinary even shift can be full, short two slots or empty. Each calendar has its own no-repeat deadlines. The planner uses the smallest allowance across calendars. Counts describe possibilities, without probabilities. The joint planner also tests no closure and every remaining start through day ten until the closure is observed. Its duration and backup pattern are preset. Other disruptions can still break the wait limit.</p>
<section><table><thead><tr><th>Decision day</th><th>Calendars</th><th>Already infeasible</th><th>Minimum allowance</th><th>Booked</th><th>Allowance → calendar count</th></tr></thead><tbody id="scenarioRows"></tbody></table></section>
</div>
<div id="pointPanel"><p>Absolute error sums the day-before forecast misses on ordinary even shifts. The average uses all observed ordinary even shifts, rounded to the nearest slot with ties up. Both learning rules start at full capacity.</p>
<section><table><thead><tr><th>Day</th><th>Selected forecast</th><th>Actual slots</th><th>Absolute error</th></tr></thead><tbody id="shiftRows"></tbody></table></section></div>
<p id="finding"></p>
<section><table><thead><tr><th>Scheduling rule</th><th>Repeats</th><th>Late reports</th><th>Missed failures</th><th>False alarms</th><th>Other scans delayed</th><th>Extra waiting days</th><th>Longest added wait</th></tr></thead><tbody id="totals"></tbody></table></section>
<p>Spare slots serve other requests first. Repeats first serves requested repeats up to capacity. Adaptive skips reports expected to be late and limits repeats using projected capacity. Surprises can break the wait limit. The wait limit applies only to Adaptive. Delays compare each other request with its completion day without repeats. Extra waiting days sum those delays across requests.</p>
<h2>How many backup slots protect the wait limit?</h2>
<p>During a primary scanner closure, a separate staffed scanner can serve other requests only. Its slots expire daily. Adaptive scheduling is replayed for every closure start from day 1 through day 10. Each column shows its own worst result across those starts.</p>
<p id="reserveFinding"></p>
<button id="example">Try a two-day surprise closure</button>
<section><table><thead><tr><th>Backup per day</th><th>Starts exceeding limit</th><th>Requests over limit</th><th>Longest added wait</th><th>Total waiting days</th><th>Idle backup slots</th><th>Unavailable slots</th><th>Late reports</th><th>Missed failures</th></tr></thead><tbody id="reserves"></tbody></table></section>
<p>Added wait compares with no repeats at the same backup level. Total waiting days counts time from arrival for all competing requests. Backup can change both schedules. Extra scanner capacity cannot speed up a delayed report.</p>
<h2>Could another hospital shorten the wait?</h2>
<p>This comparison holds the selected local schedule’s repeat bookings fixed. During closure, a partner can take other requests after protecting its own queue. Transfer only if the slot on arrival beats the earliest local finish, even with no more repeats. Partner demand is scheduled in advance.</p>
<div class="controls" id="partnerControls"></div>
<p id="sharing"></p>
<section><table><thead><tr><th>Request</th><th>Departure day</th><th>Partner scan day</th><th>Earliest local estimate</th><th>Without sharing</th><th>Days saved</th></tr></thead><tbody id="transfers"></tbody></table></section>
<details><summary>Partner hospital calendar</summary>
<section><table><thead><tr><th>Day</th><th>Local arrivals</th><th>Local scans</th><th>Local backlog</th><th>Incoming transfers served</th><th>Idle</th></tr></thead><tbody id="partnerDays"></tbody></table></section></details>
<p>Travel counts toward waiting time. The comparison uses fictional requests and assumes exact travel times. The reserve sweep and local queue below exclude transfers.</p>
<h2>What if the network is disrupted?</h2>
<p>West uses the partner settings above. East offers its own spare slots. Both protect their scheduled local demand first and share the departure limit. Under the original policy, the earliest available arrival wins, then the site with more open slots, then West. The earliest-arrival policy books only when arrival beats the earliest local estimate.</p>
<button id="networkExample">Try a disrupted network</button>
<div class="controls" id="networkControls"></div>
<h3>Should the request stay local?</h3>
<p>Compare earliest arrival with a guarded policy. The guard checks both partners against the displayed disruptions before booking. It requires a faster expected scan and limits the worst extra wait relative to the earliest local estimate. An eligible partner with the earliest worst finish wins. If neither qualifies, the request stays in the local queue.</p>
<section><table><thead><tr><th>Policy</th><th>Transfers</th><th>Expected days saved</th><th>Lowest days saved</th><th>Most requests delayed</th><th>Longest added wait</th></tr></thead><tbody id="guardRows"></tbody></table></section>
<label>Inspect bookings <select id="routing"><option>Earliest arrival</option><option>Guarded</option><option>Schedule search</option><option>Day by day</option><option>Same-day staffing notice</option></select></label>
<button id="staffExample">Try a surprise staffing shortage</button>
<button id="searchExample">Try a schedule with competing destinations</button>
<p id="searchStatus"></p>
<h3 id="decisionTitle">Day by day · decision history</h3>
<p>Same-day staffing notice assumes regular shifts will be fully staffed until each shift starts. Backup schedules remain announced. Both policies are scored against actual staffing. Select either policy above to inspect its decisions.</p>
<p>Each closure day uses local arrivals and repeat work through today, announced capacity and partner calendars. The projection counts all requests so far and assumes no further local demand. The policy comparison above replays the entire schedule.</p>
<section><table><thead><tr><th>Day</th><th>Arrived so far</th><th>West limit</th><th>East limit</th><th>Booked today</th><th>Lowest projected days saved</th></tr></thead><tbody id="onlineRows"></tbody></table></section>
<p>The offline search tests daily departure limits for West and East against the fixed local schedule. It maximizes the lowest total days saved across the four scenarios while retaining the guarded delay check. It can keep the original guarded schedule. The search has access to the full local schedule, so this comparison does not establish live performance.</p>
<p id="networkStatus"></p>
<section><table><thead><tr><th>Scenario</th><th>Days saved overall</th><th>Earlier</th><th>Later</th><th>Longest extra wait in days</th></tr></thead><tbody id="networkTotals"></tbody></table></section>
<p>These replays keep all bookings fixed. Extra travel affects every transfer. A capacity loss lasts one day at the named partner. Late arrivals wait behind its own requests. Counts compare all origin requests with local service alone. No scenario probabilities are assumed.</p>
<label>Trace transfers <select id="networkScenario"><option>Expected</option><option>Travel delay</option><option>Travel delay and West loss</option><option>Travel delay and East loss</option></select></label>
<section><table><thead><tr><th>Request</th><th>Site</th><th>Departure</th><th>Booked day</th><th>Arrival</th><th>Scan day</th><th>Local only</th><th>Days saved</th></tr></thead><tbody id="networkTransfers"></tbody></table></section>
<details><summary>Both partner queues</summary><section><table><thead><tr><th>Site</th><th>Day</th><th>Slots</th><th>Own scans</th><th>Own backlog</th><th>Transfers served</th><th>Transfers waiting</th></tr></thead><tbody id="networkDays"></tbody></table></section></details>
<h2>Daily queue</h2>
<label>Inspect schedule<select id="inspect"><option>No repeats</option><option>Spare slots</option><option>Repeats first</option><option selected>Adaptive</option></select></label>
<p id="backupUsage"></p>
<div id="backupDetail">
<p>Backup startup begins on the first closure day. Repairs and startup can overlap. Each lost slot is counted once, first under startup, then equipment, then staffing. Idle slots were available but unused. The closure notice also determines when the backup calendar is known.</p>
<section><table><thead><tr><th>Day</th><th>Committed</th><th>Startup loss</th><th>Equipment loss</th><th>Staffing loss</th><th>Used</th><th>Idle</th><th>Equipment state</th></tr></thead><tbody id="backupDays"></tbody></table></section>
</div>
<h3>All service days</h3><section><table><thead><tr><th>Day</th><th>Other arrivals</th><th>Repeat requests</th><th>Repeats done</th><th>Other scans done</th><th>Waiting at close</th><th>Repeat reports back</th><th>Slots available</th><th>Expected / actual report days</th><th>Why repeats were limited</th></tr></thead><tbody id="days"></tbody></table></section>
<h2>Which other requests waited longer?</h2>
<p id="delaySummary"></p>
<section><table><thead><tr><th>Request</th><th>Arrival day</th><th>Without repeats</th><th>Selected schedule</th><th>Added days</th></tr></thead><tbody id="delays"></tbody></table></section>
<h2>Review a batch</h2>
<label>Arrival day<select id="day"></select></label>
<section><table><thead><tr><th>Case</th><th>Earlier warning</th><th>Report day</th><th>At review</th><th>Coverage target</th></tr></thead><tbody id="cases"></tbody></table></section>
<h3>Recovery uncertainty · individual cases</h3>
<button id="recoveryExample">Try eight recovery paths</button>
<p>This separate adaptive experiment assumes surprise notice. Before closure it tests no closure and every remaining start, one to four days closed, with the configured backup schedule or a complete backup outage. The eight replays below use the selected first closure day and override duration, forecast and notice. Identical backup outcomes can recur. Counts are scenarios, not probabilities.</p>
<p id="recoverySummary"></p>
<section><table><thead><tr><th>Days closed</th><th>Backup</th><th>Repeats</th><th>Requests over limit</th><th>Total waiting days</th><th>Repeat cases on selected day</th></tr></thead><tbody id="recoveryRows"></tbody></table></section>
<section><table><thead><tr><th>Selected day case</th><th>Booked out of 8</th><th>On time out of 8</th><th>New warnings out of 8</th><th>Closure lengths with a booking · configured / offline</th></tr></thead><tbody id="recoveryCases"></tbody></table></section>
<h3>Growth projections by report availability</h3>
<div class="controls">
<label>Case on selected arrival day<select id="growthCase"></select></label>
<label>Days since arrival at review<select id="reviewOffset"></select></label>
</div>
<p id="growthSummary"></p>
<p>Each row shows a model mean and interval in millimetres. Both fits use the same earlier scan. The alternative replaces the second scan with its same-visit repeat. Unavailable repeats leave the original projection unchanged. Later reviews here do not change the queue’s next-day warning counts. Synthetic sensitivity experiment only.</p>
<section><table><thead><tr><th>Pregnancy week</th><th>Measurement</th><th>Original</th><th>Repeat alternative</th><th>Mean change</th></tr></thead><tbody id="growthRows"></tbody></table></section>
<section><table><thead><tr><th>Closure days</th><th>Backup</th><th>Repeat report</th><th>Alternative projection</th></tr></thead><tbody id="growthPaths"></tbody></table></section>
<h3>Next visit · matched pregnancy weeks</h3>
<p>Choose a recovery path. The next simulated scan uses a different scanner and fresh measurement error. This later review checks repeat availability again. Each comparison holds the target week and earlier readings fixed. Width change is the new central 80% interval width minus the previous width, in millimetres.</p>
<div class="controls">
<label>Recovery path<select id="laterPath"></select></label>
<label>Next report delay in days<select id="laterLag"><option value="missing">Missing</option></select></label>
<label>Review days after next scan<select id="laterDay"></select></label>
</div>
<p id="laterSummary"></p>
<section><table><thead><tr><th>Pregnancy week</th><th>Measurement</th><th>Earlier fit</th><th>Before next report</th><th>After next report</th><th>Width change</th></tr></thead><tbody id="laterRows"></tbody></table></section>
<h3>Withheld synthetic outcomes · before → after the next scan</h3>
<label>Earlier reading used for all cases<select id="scoreFit"><option value="original">Original</option><option value="separate">Repeat without added shift</option><option value="shared">Repeat with shared shift</option></select></label>
<p>Retrospective comparison at the selected shift across all 80 fictional cases, assuming reports are available. This separate experiment ignores booking and review controls. Each pair compares the same measurement, case and future week. Cases contribute multiple targets.</p>
<p id="scoreSummary"></p>
<section><table><thead><tr><th>Week</th><th>Measurement</th><th>Pairs</th><th>Mean absolute error</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean interval score</th><th>Error increased</th></tr></thead><tbody id="scoreRows"></tbody></table></section>
<p>Errors, widths and interval scores are in millimetres. The interval score adds ten times the distance outside the interval to its width. Lower scores are better. Coverage uses inclusive endpoints. These outcomes come from the same synthetic model family and cannot establish clinical calibration.</p>
<h3>Interval calibration · separate synthetic cohorts</h3>
<p>Fit on 160 unshifted cases from seed blocks 89–92. Test on 160 different cases from blocks 93–96. Each case contributes one target per measurement at the first forecast week after scan three. Only interval widths change. This experiment uses the original second scan and assumes all three reports arrived.</p>
<label>Added shift on test scan two, in millimetres<select id="calShift"><option value="0">0</option><option value="-5">−5</option><option value="5">+5</option></select></label>
<p id="calSummary"></p>
<section><table><thead><tr><th>Measurement</th><th>Width multiplier</th><th>Inside interval</th><th>Mean width</th><th>Mean interval score</th></tr></thead><tbody id="calRows"></tbody></table></section>
<p>Original → adjusted. The target is 80% coverage. Width and interval score are in millimetres. Each multiplier uses the 129th smallest absolute error divided by its corresponding interval radius, ranked by that ratio. The same test cases recur across shifts. These experimental adjustments leave individual projections unchanged.</p>
<h3>Calibration stress test · 120 additional cases</h3>
<p>Seed blocks 97–99 use the same three measurement types and the test shift selected above. Double the third scan’s measurement error while keeping the simulated growth path and the forecast model fixed. The same cases recur in each comparison.</p>
<label>Third scan measurement error<select id="stressNoise"><option value="1">Original</option><option value="2">Doubled</option></select></label>
<section><table><thead><tr><th>Width rule</th><th>Inside interval</th><th>Mean width</th><th>Mean interval score</th><th>Measurements with lower score</th></tr></thead><tbody id="stressRows"></tbody></table></section>
<p>Half adjustment moves each multiplier halfway back to one. Pooled uses one multiplier from all 480 training ratios. Each row counts 360 measurements. Widths and scores are in millimetres. A lower score rewards narrower intervals and penalizes missed outcomes. No adjustment is applied to the individual view.</p>
<h3>Learning from earlier repeat scans</h3>
<p>The same 120 cases are replayed in simulation order. A repeat provides three paired measurements. Only completed pairs from earlier cases inform the next interval. For each cadence, the final column shows the mean interval score in millimetres. The shift and error controls above apply here too.</p>
<section><table><thead><tr><th>Repeat cadence</th><th>Extra scans</th><th>Pairs before last case</th><th>Estimated variance ratio before last case</th><th>Inside interval</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="adaptiveRows"></tbody></table></section>
<p>The variance ratio compares paired reading differences with the assumed measurement noise. Values above one widen intervals in proportion to each forecast’s sensitivity to the third scan. Means stay fixed. Shared biases can cancel in paired differences. This separate experiment counts extra scans without charging them to the queue.</p>
<h3>What does learning cost the queue?</h3>
<button id="chargeExample">Try delayed repeats under pressure</button>
<p>Twelve additional synthetic cases arrive daily for ten days. Their initial scans are already complete. Each learning repeat needs one primary scanner slot that day. Existing repeat bookings stay fixed under the selected schedule. Other requests queue in arrival order. This comparison runs before transfers.</p>
<p>Spare uses only unclaimed slots. Priority can delay other requests. Reports follow the queue delay controls. A same-day report can inform the next case. A later report becomes visible at the start of its release day.</p>
<section><table><thead><tr><th>Rule</th><th>Requested</th><th>Booked</th><th>Visible before last case</th><th>Other requests delayed</th><th>Added waiting days</th><th>Inside interval</th><th>Mean score in millimetres</th><th>Longest delay from no repeats</th><th>Requests over limit</th></tr></thead><tbody id="chargedRows"></tbody></table></section>
<p><b>Wait limit</b> uses the full local calendar, including future disruptions, to test each booking against the adaptive extra wait limit. Deadlines start from service with no repeats. A request already over its limit cannot be delayed further. The last two columns include pre-existing delays. This offline comparison skips reports that cannot inform another case.</p>
<p id="chargeLimit"></p>
<h3>Day-by-day learning · every eighth case</h3>
<p>Online rows use the observed daily averages for future arrivals and existing repeat bookings, rounded to whole slots. Tomorrow may have four extra requests, half the usual capacity rounded down, both, or neither. Each column shows how many slots the forecast allows today. Bookings use the smallest allowance and the announced report delay. Unexpected disruptions can still cause breaches.</p>
<section><table><thead><tr><th>Day</th><th>Usual</th><th>Half capacity</th><th>Surge</th><th>Both</th><th>Booked</th></tr></thead><tbody id="onlineLearning"></tbody></table></section>
<h3>Closure protection · every eighth case</h3>
<button id="closureLearningExample">Try a surprise closure during learning</button>
<label>Longest closure considered in days<select id="protectDays"><option>1</option><option>2</option><option>3</option><option selected>4</option></select></label>
<p>Protected rows also consider a single closure starting on any remaining arrival day. Each duration tests no backup and the configured nominal backup capacity. Columns show the smallest allowance across starts for each duration. A dash means that duration was not tested. After the first closure no second closure is modeled. Actual recovery can differ.</p>
<section><table><thead><tr><th>Day</th><th>Scenarios</th><th>One day</th><th>Two days</th><th>Three days</th><th>Four days</th><th>Booked</th></tr></thead><tbody id="protectedLearning"></tbody></table></section>
<h3>After reopening · repeat disruptions</h3>
<button id="renewExample">Try two closures and falling demand</button>
<p>Separate stress test with every eighth case sampled. It uses the no-repeat queue, the main closure controls and another complete outage. Overlapping closures merge. The second outage overrides backup. Other demand changes from day six, with a floor of zero.</p>
<div class="controls"><label>Second outage starts on day<select id="secondStart"></select></label><label>Second outage length in days<select id="secondLength"></select></label><label>Change in daily requests<select id="demandChange"></select></label></div>
<section><table><thead><tr><th>Rule</th><th>Booked</th><th>Substitute cases</th><th>Reports before last case</th><th>Added waiting days</th><th>Over limit</th><th>Inside interval</th><th>Mean score in millimetres</th></tr></thead><tbody id="renewRows"></tbody></table></section>
<p>Renewed protection tests one possible future closure each day, even after reopening. Idle sampling uses otherwise unused primary slots on later days to sample different cases in place of missed samples. It preserves the original bookings. A substitute cannot supply a missing observation for the earlier individual.</p>
<h3>Who gets sampled at the same cost?</h3>
<p>Every eighth case repeatedly selects the same position in an eight-case batch. The balanced comparison reallocates the same daily slots, including idle sampling, to the least sampled template positions among that day’s twelve cases. Ties go to the earlier case. Same-day reporting keeps its original order. The eight positions are synthetic study labels, not clinical groups.</p>
<section><table><thead><tr><th>Selection</th><th>Bookings by template 1–8</th><th>Bookings</th><th>Visible before last case</th><th>Inside interval</th><th>Mean score in millimetres</th></tr></thead><tbody id="selectionRows"></tbody></table></section>
<h3>Does case order change the result?</h3>
<p>Each row averages 32 paired shuffles using seeds 1–32. Within-day shuffles preserve the twelve cases arriving each day. Full shuffles also move cases across days. Both rules see the same order in each trial. All readings and outcomes travel with their case. The same 120 synthetic cases recur.</p>
<section><table><thead><tr><th>Shuffle</th><th>Fixed mean score</th><th>Balanced mean score</th><th>Balanced wins</th><th>Ties</th><th>Fixed wins</th><th>Mean coverage · fixed → balanced</th></tr></thead><tbody id="orderRows"></tbody></table></section>
<p>Lower interval scores in millimetres win. Differences smaller than one billionth of a millimetre count as ties. Coverage is the share of measurements inside the forecast intervals.</p>
<p>Both alternatives preserve daily usage, report dates and competing service. The selector receives no readings or outcomes. This is a comparison before booking, with no changes to the original cases.</p>
<p>The selected local schedule supplies today's existing bookings. Its upstream planner may have used future information. Forecast limits are separate from realized wait checks above.</p>
<p>Added waiting days are summed across unrelated requests relative to the same schedule without learning repeats. The score uses the 120 stress cases and the selected test shift and measurement error. Lower scores are better.</p>
<p>Reports count through the end of the day after arrival. Later reports consume capacity but cannot change the review. A warning means UNKNOWN. Repeats can add warnings only in previously unflagged cases. Shared shift applies the added shift to both readings.</p>
<p>Failure means fewer than 820 of 1,024 simulated paths fit all projected measurements. The fixed forecast outcomes come from the <a href="allocation_capacity.html">repeat capacity experiment</a>. The queue models neither patient outcomes nor clinical urgency. All scheduling assumptions are fictional.</p>
<script>
CODE
const projections=PROJECTIONS;
const scores=SCORES;
const calibration=CALIBRATION;
const stress=STRESSRESULTS;
const adaptiveScores=ADAPTIVERESULTS;
const learning=LEARNINGDATA;
const groups=DATA,el=id=>document.getElementById(id);
const fields=[["capacity","Daily slots",1,12,5],["demand","Other requests per day",0,12,4],["surge","Extra requests on day 5",0,24,4],["budget","Repeat limit per day",0,8,2],["lag","Days until repeat report",0,3,1],["limit","Adaptive extra wait limit in days",0,5,1],["staffLoss","Slots lost on even days",0,12,0],["outageDay","First day of closure",1,10,5],["outage","Days closed",0,4,0],["delayDay","Scan day with report delay",1,10,4],["delay","Extra report days",0,3,0],["backup","Backup slots per closure day",0,12,0],["activation","Backup startup days",0,4,0],["staffCap","Staffed backup slots per day",0,12,12],["failureStart","First backup failure day within closure",1,4,1],["failureDays","Days of backup failure",0,4,0]];
const partnerFields=[["partner","Partner slots per day",1,12,6],["partnerDemand","Partner requests per day",0,12,4],["partnerSurge","Extra partner requests on day 5",0,24,0],["travel","Travel days",0,4,1],["transferCap","Transfers per closure day",0,8,2]];
const networkFields=[["east","East daily slots",1,12,5],["eastDemand","East daily requests",0,12,3],["eastSurge","Extra East requests on day 5",0,24,0],["eastTravel","East travel days",0,4,1],["extraTravel","Extra days in transit",0,4,1],["lossDay","Partner disruption day",1,17,6],["loss","Partner slots lost",0,12,3],["transferLimit","Guarded transfer delay limit in days",0,5,0]];
const shifts=[2,4,6,8,10].map(day=>["loss"+day,"Slots lost on day "+day,0,12,0]);
fields.push(...shifts,...partnerFields,...networkFields);
for(const [id,label,min,max,value] of fields){
 const field=document.createElement("label");
 field.innerHTML=label+' <output id="'+id+'Value"></output><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'">';
 el(shifts.some(f=>f[0]===id)?"shiftControls":networkFields.some(f=>f[0]===id)?"networkControls":partnerFields.some(f=>f[0]===id)?"partnerControls":"controls").appendChild(field);
}
for(const shift of [...new Set(groups.map(g=>g.shift))].sort((a,b)=>a-b))el("shift").add(new Option(shift,shift));
for(let i=1;i<=10;i++)el("day").add(new Option(i,i-1));
for(let i=0;i<8;i++)el("laterPath").add(new Option((1+Math.floor(i/2))+" days · "+(i%2?"offline":"configured"),i));
for(const id of ["laterLag","laterDay"])for(let i=0;i<=6;i++)el(id).add(new Option(i,i));
for(let i=0;i<=6;i++)el("reviewOffset").add(new Option(i,i));
for(const [id,lo,hi] of [["secondStart",1,10],["secondLength",0,4],["demandChange",-12,12]])
 for(let n=lo;n<=hi;n++)el(id).add(new Option(n,n));
function row(id,values){
 const tr=el(id).insertRow();
 for(const v of values)tr.insertCell().textContent=v;
}
function render(){
 const settings={staffing:el("staffing").value,notice:el("notice").value,mode:el("mode").value,policy:el("policy").value};
 for(const [id] of fields)el(id+"Value").value=settings[id]=+el(id).value;
 const custom=el("pattern").value==="custom";
 el("shiftPanel").hidden=!custom;
 el("staffLoss").disabled=custom;
 if(custom)settings.shiftLosses=shifts.map(([id])=>settings[id]);
 const cohort=groups.filter(g=>g.shift===+el("shift").value);
 const plans=simulate(cohort,settings);
 const sweep=reserveSweep(cohort,settings);
 el("reserves").replaceChildren();
 for(const r of sweep.levels){
   row("reserves",[r.backup,r.failedStarts.join(", ")||"None",r.breaches,r.maxDelay,r.waitDays,r.idle,r.unavailable,r.late,r.misses]);
   if(r.backup===settings.backup)el("reserves").lastChild.style.background="#d1ece3";
 }
 el("reserveFinding").textContent=!settings.outage?"No closure selected. Backup stays inactive.":
   sweep.minimum===null?"No tested backup level protected every start.":"Smallest daily backup covering the wait limit at all ten starts · "+sweep.minimum+" slots.";

 for(const id of ["totals","days","cases","delays"])el(id).replaceChildren();
 plans.forEach((r,i)=>row("totals",[el("inspect").options[i].text,r.used,r.late,r.misses,r.alarms,r.delayed,r.extraDays,r.maxDelay]));
 const adaptive=plans[3];
 el("forecastRows").replaceChildren();
 const multiple=["robust","joint"].includes(settings.staffing);
 el("scenarioPanel").hidden=!multiple;
 el("pointPanel").hidden=multiple;
 el("scenarioRows").replaceChildren();
 for(const d of adaptive.days)if(d.assessment){
   const a=d.assessment;
   row("scenarioRows",[d.day+1,a.scenarios,a.infeasible,Math.max(0,a.minimum),d.served,
     a.counts.map((n,i)=>n?i+" → "+n:"").filter(Boolean).join(" · ")]);
 }
 el("shiftRows").replaceChildren();
 for(const d of adaptive.shiftForecasts)row("shiftRows",[d.day+1,d.predicted,d.actual,d.error]);
 for(const option of el("staffing").options){
   const r=option.selected?adaptive:simulate(cohort,{...settings,staffing:option.value})[3];
   row("forecastRows",[option.text,r.used,r.breaches,r.maxDelay,r.waitDays,["robust","joint"].includes(option.value)?"—":r.shiftForecasts.reduce((sum,d)=>sum+d.error,0)]);
   if(option.selected)el("forecastRows").lastChild.style.background="#d1ece3";
 }
 el("protection").textContent="Adaptive · "+adaptive.breaches+" other requests exceeded the added wait limit · "+adaptive.late+" repeat reports arrived after review.";
 el("protection").style.color=adaptive.breaches||adaptive.late?"#9a410e":"#16655b";
 const plan=plans[el("inspect").selectedIndex];
 const shared=shareQueue(plan,settings);
 el("sharing").textContent=shared.transfers.length+" transferred · "+shared.earlier+" requests finished earlier · "+plan.waitDays+" total waiting days without sharing · "+shared.waitDays+" with sharing · "+shared.saved+" days saved";
 el("transfers").replaceChildren();
 el("partnerDays").replaceChildren();
 for(const j of shared.transfers){
   const before=plan.jobs[j.id].done;
   row("transfers",[j.id+1,j.departure+1,j.done+1,j.earliestLocal+1,before+1,before-j.done]);
 }
 for(const d of shared.calendar)row("partnerDays",[d.day+1,d.arrivals,d.own,d.backlog,d.accepted,settings.partner-d.own-d.accepted]);
 const searched=optimizeNetwork(plan,settings);
 const announced=onlineNetwork(plan,settings);
 const surprise=onlineNetwork(plan,{...settings,sameDayStaff:true});
 const lateNotice=el("routing").selectedIndex===4;
 const online=lateNotice?surprise:announced;
 el("decisionTitle").textContent=(lateNotice?"Same-day staffing notice":"Day by day")+" · decision history";
 el("onlineRows").replaceChildren();
 for(const d of online.decisions)row("onlineRows",[d.day+1,d.arrived,...d.pair,d.bookings.length,d.score[0]]);
 const routes=[network(plan,settings),network(plan,{...settings,guarded:true}),searched,announced,surprise];
 const limits=Object.entries(searched.search.quotas).map(([d,q])=>"day "+(+d+1)+" · West "+q[0]+", East "+q[1]);
 el("searchStatus").textContent=searched.search.evaluated+" schedule replays · "+(searched.search.pruned?"limited to 16 partial schedules per day":"all distinct daily quota histories covered")+" · "+(limits.length?limits.join(" | ")+". Other days use guarded routing.":"Guarded schedule retained.");
 el("guardRows").replaceChildren();
 routes.forEach((route,i)=>{
   const scenarios=route.scenarios;
   row("guardRows",[el("routing").options[i].text,route.bookings.length,scenarios[0].saved,
     Math.min(...scenarios.map(s=>s.saved)),Math.max(...scenarios.map(s=>s.later)),Math.max(...scenarios.map(s=>s.worstDelay))]);
 });
 const net=routes[el("routing").selectedIndex];
 const selector=el("networkScenario");
 for(const id of ["networkTotals","networkTransfers","networkDays"])el(id).replaceChildren();
 el("networkStatus").textContent=net.sites.map((s,k)=>s.name+" · "+net.bookings.filter(b=>b.site===k).length+" transfers").join(" | ");
 net.scenarios.forEach((s,i)=>row("networkTotals",[selector.options[i].text,s.saved,s.earlier,s.later,s.worstDelay]));
 const scenario=net.scenarios[selector.selectedIndex];
 for(const j of scenario.completed.filter(j=>j.transfer)){
   const t=j.transfer,before=plan.jobs[j.id].done;
   row("networkTransfers",[j.id+1,net.sites[t.site].name,t.departure+1,t.expected+1,t.arrival+1,j.done+1,before+1,before-j.done]);
 }
 scenario.calendars.forEach((days,k)=>days.forEach(d=>row("networkDays",[net.sites[k].name,d.day+1,d.slots,d.own,d.backlog,d.served,d.waiting])));
 el("backupUsage").textContent="Backup slots used · "+plan.backupUsed+" of "+(plan.backupUsed+plan.backupIdle)+" available · "+plan.unavailable+" unavailable · Total waiting days for other requests · "+plan.waitDays;
 el("backupDetail").hidden=!plan.ledger.length;
 el("backupDays").replaceChildren();
 for(const d of plan.ledger)row("backupDays",[d.day+1,settings.backup,d.activationLoss,d.equipmentLoss,d.staffingLoss,d.used,d.idle,d.broken?"Offline":"Operational"]);
 el("finding").textContent=el("inspect").selectedOptions[0].text+" compared with no repeats · "+plan.caught+" additional failures flagged · "+plan.added+" extra false alarms · "+plan.extraDays+" extra waiting days";
 for(const d of plan.days)row("days",[d.day+1,d.arrivals,d.requested,d.served,d.other,d.pending,d.returned,d.available,d.arrivals||d.day<10?d.expectedLag+" / "+d.actualLag:"—",d.reason]);
 el("delaySummary").textContent=plan.delayed+" of "+plan.jobs.length+" other requests waited longer.";
 for(const j of plan.jobs){
   const before=plans[0].jobs[j.id].done;
   if(j.done>before)row("delays",[j.id+1,j.arrival+1,before+1,j.done+1,j.done-before]);
 }
 const runs=recoverySweep(cohort,settings);
 const selected=+el("day").value;
 el("recoverySummary").textContent="Arrival day "+(selected+1)+" · first closure day "+settings.outageDay+" · identical pre-closure decisions across eight replays. Day-one calendars evaluated · "+(runs[0].plan.days[0].assessment?.scenarios??0);
 el("recoveryRows").replaceChildren();
 el("recoveryCases").replaceChildren();
 for(const {outage,backupOffline,plan:r} of runs){
   row("recoveryRows",[outage,backupOffline?"Offline":"Configured",r.used,r.breaches,r.waitDays,
     r.cases.filter(c=>c.day===selected&&c.booked).map(c=>c.name).join(", ")||"—"]);
 }
 for(const c of runs[0].plan.cases.filter(c=>c.day===selected)){
   const cases=runs.map(r=>r.plan.cases.find(x=>x.day===selected&&x.slot===c.slot));
   const lengths=offline=>runs.filter((r,i)=>r.backupOffline===offline&&cases[i].booked).map(r=>r.outage).join(", ")||"—";
   row("recoveryCases",[c.name,cases.filter(x=>x.booked).length,cases.filter(x=>x.booked&&x.release<=selected+1).length,
     cases.filter(x=>x.extra).length,lengths(false)+" / "+lengths(true)]);
 }
 const group=cohort[selected];
 const slot=+el("growthCase").value;
 el("growthCase").replaceChildren(...group.rows.map((r,i)=>new Option(r.name,i)));
 el("growthCase").value=slot;
 const record=projections[groups.indexOf(group)][slot];
 if(record.seed!==group.rows[slot].seed)throw Error("Projection identity mismatch");
 const cutoff=selected+Number(el("reviewOffset").value);
 for(const id of ["growthRows","growthPaths"])el(id).replaceChildren();
 const paths=runs.map(r=>{
   const c=r.plan.cases.find(x=>x.day===selected&&x.slot===slot);
   const fit=reviewProjection(record,c,settings.mode,cutoff);
   row("growthPaths",[r.outage,r.backupOffline?"Offline":"Configured",fit.status,fit.alternative?"Shown":"UNKNOWN"]);
   return fit;
 });
 const visible=paths.filter(r=>r.alternative);
 const alternative=visible[0]?.alternative;
 el("growthSummary").textContent=group.rows[slot].name+" · scan at pregnancy week "+record.week+" · review on queue day "+(cutoff+1)+" · repeat available in "+visible.length+" of 8 paths · pending in "+paths.filter(r=>r.status==="Pending").length;
 const fmt=m=>m.mean.toFixed(2)+" ("+m.low.toFixed(2)+" – "+m.high.toFixed(2)+")";
 paths[0].original.forEach((v,i)=>v.updated.forEach((m,j)=>{
   const alt=alternative?.[i].updated[j];
   row("growthRows",[v.week,m.metric,fmt(m),alt?fmt(alt):"UNKNOWN",alt?(alt.mean-m.mean).toFixed(2):"—"]);
 }));
 const chosen=runs[+el("laterPath").value].plan.cases.find(x=>x.day===selected&&x.slot===slot);
 const lag=el("laterLag").value;
 const update=followupProjection(record,chosen,settings.mode,+el("laterDay").value,lag==="missing"?null:+lag);
 el("laterSummary").textContent="Scan week "+record.visit+" · repeat "+update.before.status+" · next report "+update.status+
   (update.readings?" · "+update.readings.map((v,i)=>record.original[0].updated[i].metric+" "+v.toFixed(2)).join(" · ")+" millimetres":"");
 el("laterRows").replaceChildren();
 for(const key of ["original","alternative"]){
   if(!update.before[key])continue;
   for(const v of update.before[key].filter(x=>x.week>record.visit)){
     const revised=update.after?.[key].find(x=>x.week===v.week);
     v.updated.forEach((m,j)=>{
       const next=revised?.updated[j];
       row("laterRows",[v.week,m.metric,key==="original"?"Original":"Repeat",fmt(m),next?fmt(next):"UNKNOWN",
         next?((next.high-next.low)-(m.high-m.low)).toFixed(2):"—"]);
     });
   }
 }
 const bins=scores.filter(b=>b.shift===group.shift&&b.fit===el("scoreFit").value);
 const n=bins.reduce((sum,b)=>sum+b.n,0);
 const pair=(b,key)=>["before","after"].map(t=>key==="covered"?b[t][key]+" / "+b.n:(b[t][key]/b.n).toFixed(2)).join(" → ");
 const all={n,before:{},after:{}};
 for(const t of ["before","after"])for(const key of ["absolute","covered"])
   all[t][key]=bins.reduce((sum,b)=>sum+b[t][key],0);
 el("scoreSummary").textContent="Mean absolute error · "+pair(all,"absolute")+" millimetres · inside interval · "+pair(all,"covered")+" · error increased in "+bins.reduce((sum,b)=>sum+b.worse,0)+" pairs";
 el("scoreRows").replaceChildren();
 for(const b of bins.sort((a,b)=>a.week-b.week))
   row("scoreRows",[b.week,b.metric,b.n,pair(b,"absolute"),pair(b,"covered"),pair(b,"width"),pair(b,"interval"),b.worse]);
 const sample=calibration.filter(b=>b.shift===+el("calShift").value);
 const summary={n:sample.reduce((a,b)=>a+b.n,0)};
 for(const stage of ["original","adjusted"])summary[stage]={covered:sample.reduce((a,b)=>a+b[stage].covered,0)};
 const comparison=(b,key)=>["original","adjusted"].map(t=>key==="covered"?b[t][key]+" / "+b.n:(b[t][key]/b.n).toFixed(2)).join(" → ");
 el("calSummary").textContent="Measurements inside the interval · "+comparison(summary,"covered");
 el("calRows").replaceChildren();
 for(const b of sample)row("calRows",[b.metric,b.scale.toFixed(3),comparison(b,"covered"),comparison(b,"width"),comparison(b,"interval")]);
 const selectedStress=stress.filter(b=>b.shift===+el("calShift").value&&b.factor===+el("stressNoise").value);
 el("stressRows").replaceChildren();
 for(const [key,label] of Object.entries({original:"Original",individual:"Per measurement",half:"Half adjustment",pooled:"Pooled"})){
   const items=selectedStress.filter(b=>b.method===(key==="original"?"individual":key));
   const total=items.reduce((sum,b)=>sum+b.n,0);
   const sum=field=>items.reduce((s,b)=>s+b[key==="original"?"original":"adjusted"][field],0);
   row("stressRows",[label,sum("covered")+" / "+total,(sum("width")/total).toFixed(2),(sum("interval")/total).toFixed(2),
     key==="original"?"—":items.filter(b=>b.adjusted.interval<b.original.interval).length+" / 3"]);
 }
 el("adaptiveRows").replaceChildren();
 for(const b of adaptiveScores.filter(b=>b.shift===+el("calShift").value&&b.factor===+el("stressNoise").value))
   row("adaptiveRows",[!b.every?"None":b.every===1?"Every case":"Every "+b.every+" cases",b.every?120/b.every:0,b.prior,
     b.prior?b.ratio.toFixed(2):"Unknown",b.covered+" / "+b.n,(b.width/b.n).toFixed(2),(b.interval/b.n).toFixed(2)]);
 el("chargedRows").replaceChildren();
 const chosenFits=learning.map(options=>options.find(f=>f.factor===+el("stressNoise").value&&f.shift===+el("calShift").value));
 el("chargeLimit").textContent="Limit · "+settings.limit+" added days per request. Initial requests over limit · "+plan.breaches+".";
 el("onlineLearning").replaceChildren();
 el("protectedLearning").replaceChildren();
 const schedules=[[0,"spare"]];
 for(const n of [8,4,1])schedules.push([n,"spare"],[n,"priority"]);
 for(const rule of ["bounded","online","recovery"])for(const n of [8,4,1])schedules.push([n,rule]);
 for(const [every,rule] of schedules){
   const charge=chargeLearning(plan,settings.capacity,every,rule,plans[0],settings.limit,+el("protectDays").value,settings.backup);
   if(rule==="recovery"&&every===8)for(const d of charge.days.slice(0,10))
     row("protectedLearning",[d.day+1,d.forecast.scenarios,...Array.from({length:4},(_,i)=>d.forecast.durations[i]??"—"),d.used]);
   if(rule==="online"&&every===8)for(const d of charge.days.slice(0,10))
     row("onlineLearning",[d.day+1,...d.forecast.branches,d.used]);
   const delays=charge.done.map((d,i)=>d-plans[0].jobs[i].done);
   const replay=learnAfterRelease(chosenFits,charge.bookings);
   const score=scoreLearning(replay,chosenFits.map(f=>f.errors));
   row("chargedRows",[every?({spare:"Spare",priority:"Priority",bounded:"Wait limit",online:"Online",recovery:"Protected"}[rule])+" · "+(every===1?"all":"every "+every):"No repeats",
     every?120/every:0,charge.bookings.length,replay.at(-1).prior,charge.delayed,charge.added,
     score.covered+" / "+score.n,(score.interval/score.n).toFixed(2),Math.max(0,...delays),delays.filter(x=>x>settings.limit).length]);
 }
 el("renewRows").replaceChildren();
 const stressPlan=repeatDisruption(plans[0],settings.capacity,+el("secondStart").value,+el("secondLength").value,+el("demandChange").value);
 const protect=rule=>chargeLearning(stressPlan,settings.capacity,8,rule,null,settings.limit,+el("protectDays").value,settings.backup);
 const renewed=protect("renew");
 for(const [label,s] of [["Single closure",protect("recovery")],["Renewed",renewed],["Renewed + idle sampling",fillIdle(stressPlan,renewed,8)]]){
   const r=learnAfterRelease(chosenFits,s.bookings);
   const score=scoreLearning(r,chosenFits.map(f=>f.errors));
   row("renewRows",[label,s.bookings.length,s.bookings.filter(b=>b.substitute).length,r.at(-1).prior,s.added,
     s.done.filter((day,i)=>day>stressPlan.jobs[i].done+settings.limit).length,score.covered+" / "+score.n,(score.interval/score.n).toFixed(2)]);
 }
 el("selectionRows").replaceChildren();
 const allocated=fillIdle(stressPlan,renewed,8).bookings;
 const templates=chosenFits.map(f=>f.template);
 const balanced=balanceSamples(allocated,templates,stressPlan.days.slice(0,10).map(d=>d.expectedLag));
 for(const [label,bookings] of [["Fixed order",allocated],["Balanced",balanced]]){
   const counts=Array(8).fill(0);
   for(const b of bookings)counts[templates[b.index]]++;
   const r=learnAfterRelease(chosenFits,bookings);
   const score=scoreLearning(r,chosenFits.map(f=>f.errors));
   row("selectionRows",[label,counts.join(" · "),bookings.length,r.at(-1).prior,score.covered+" / "+score.n,(score.interval/score.n).toFixed(2)]);
 }
 el("orderRows").replaceChildren();
 for(const scope of ["day","all"]){
   const trials=compareOrders(chosenFits,allocated,stressPlan.days.slice(0,10).map(d=>d.expectedLag),scope);
   const mean=(key,field)=>trials.reduce((s,t)=>s+t[key][field]/t[key].n,0)/trials.length;
   const wins=trials.filter(t=>t.delta<=-1e-9).length,losses=trials.filter(t=>t.delta>=1e-9).length;
   row("orderRows",[scope==="day"?"Within day":"Full cohort",mean("fixed","interval").toFixed(3),mean("alternative","interval").toFixed(3),
     wins,trials.length-wins-losses,losses,["fixed","alternative"].map(k=>(100*mean(k,"covered")).toFixed(1)+"%").join(" → ")]);
 }
 for(const c of plan.cases.filter(c=>c.day===+el("day").value))row("cases",[c.name,c.prior?"Yes":"No",c.booked?c.release+1:"—",c.prior||c.extra?"UNKNOWN":"Unflagged",c.failed?"Below":"Reached"]);
}
function reset(example=false){
 el("protectDays").value=4;el("secondStart").value=6;el("secondLength").value=1;el("demandChange").value=0;
 el("stressNoise").selectedIndex=0;el("calShift").selectedIndex=0;el("scoreFit").selectedIndex=0;el("growthCase").selectedIndex=0;
 el("reviewOffset").value=1;
 el("laterPath").value=0;el("laterLag").value=1;el("laterDay").value=1;
 for(const [id,,, ,value] of fields)el(id).value=value;
 el("pattern").selectedIndex=0;el("staffing").selectedIndex=0;el("notice").selectedIndex=0;el("shift").value=5;el("mode").selectedIndex=el("policy").selectedIndex=el("day").selectedIndex=0;
 el("routing").selectedIndex=0;el("networkScenario").selectedIndex=0;el("inspect").selectedIndex=3;
 if(example){
   el("notice").value="surprise";el("staffLoss").value=1;el("outage").value=2;el("delay").value=2;
 }
 render();
}
el("reset").onclick=()=>reset();
el("example").onclick=()=>reset(true);
el("networkExample").onclick=()=>{
 reset(true);
 el("transferCap").value=4;el("extraTravel").value=2;el("lossDay").value=8;
 el("networkScenario").selectedIndex=2;
 render();
};
el("renewExample").onclick=()=>{
 reset();
 el("outageDay").value=2;el("outage").value=1;
 el("notice").value="surprise";el("stressNoise").value=2;
 el("demand").value=3;el("demandChange").value=-1;
 render();
};
el("closureLearningExample").onclick=()=>{
 reset();
 el("stressNoise").value=2;
 el("lag").value=2;
 el("demand").value=5;
 el("notice").value="surprise";
 el("outageDay").value=3;
 el("outage").value=3;
 render();
};
el("chargeExample").onclick=()=>{
 reset();
 el("stressNoise").value=2;
 el("lag").value=2;
 el("demand").value=5;
 render();
};
el("recoveryExample").onclick=()=>{
 reset();
 el("outageDay").value=3;
 el("backup").value=2;
 el("limit").value=2;
 el("day").value=4;el("growthCase").value=5;
 render();
};
el("jointExample").onclick=()=>{
 reset();
 el("staffing").value="joint";
 el("notice").value="surprise";
 el("outageDay").value=2;
 el("outage").value=3;
 el("limit").value=2;
 render();
};
el("changingExample").onclick=()=>{
 reset();
 el("pattern").value="custom";
 el("staffing").value="mean";
 el("loss4").value=el("loss8").value=4;
 render();
};
el("learnExample").onclick=()=>{
 reset();
 el("staffing").value="recent";
 el("staffLoss").value=2;
 render();
};
el("staffExample").onclick=()=>{
 reset(true);
 for(const [key,value] of Object.entries({outageDay:1,outage:1,staffLoss:5,demand:8,transferCap:4,eastTravel:2,extraTravel:2,lossDay:7}))el(key).value=value;
 el("inspect").selectedIndex=2;
 el("routing").selectedIndex=4;
 render();
};
el("searchExample").onclick=()=>{
 reset(true);
 el("eastTravel").value=2;el("extraTravel").value=2;el("lossDay").value=7;
 el("routing").selectedIndex=2;
 render();
};
document.oninput=render;
reset();
</script></html>"""
import subprocess
code=subprocess.check_output(["node","-e","console.log(Object.values({...require('./src/allocation_queue'),...require('./src/allocation_network'),...require('./src/allocation_learning_queue'),priorVariance:require('./src/allocation_interval_calibration').priorVariance,propagate:require('./src/allocation_interval_calibration').propagate}).map(f=>f.toString()).join('\\n'))"],cwd=root,text=True)
code+="\n"+subprocess.check_output(["node","-e","const m=require('./src/allocation_recovery');console.log(m.reviewProjection.toString(),m.followupProjection.toString())"],cwd=root,text=True)
bundle=json.loads(subprocess.check_output(["node","src/allocation_recovery_scores.js"],cwd=root,text=True))
projections=json.dumps(bundle["records"],separators=(",",":"))
calibration=subprocess.check_output(["node","src/allocation_interval_calibration.js"],cwd=root,text=True)
tables=json.loads(calibration)
html=html.replace("LEARNINGDATA",json.dumps(tables["learning"],separators=(",",":")))
html=html.replace("ADAPTIVERESULTS",json.dumps(tables["adaptive"]))
html=html.replace("CALIBRATION",json.dumps(tables["rows"])).replace("STRESSRESULTS",json.dumps(tables["stress"]))
html=html.replace("SCORES",json.dumps(bundle["scores"],separators=(",",":")))
(root/"pages/allocation_queue.html").write_text(html.replace("PROJECTIONS",projections).replace("CODE",code).replace("DATA",json.dumps(data["groups"]).replace("<","\\u003c")),encoding="utf-8")
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_queue.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
