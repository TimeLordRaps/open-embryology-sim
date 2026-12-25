from pathlib import Path
import json
root=Path(__file__).parent.parent
attendance=json.loads((root/'src/allocation_attendance.json').read_text())
assert len(attendance)==2016
eligibility=json.loads((root/'src/allocation_eligibility.json').read_text())
ledger=json.loads((root/'src/allocation_repeat_ledger.json').read_text())
assert len(ledger)==len(eligibility)==len(attendance)
standby=json.loads((root/'src/allocation_standby.json').read_text())
assert len(standby)==len(ledger)
for r,l in zip(standby,ledger):
    assert all(r[k]==l[k] for k in ('id','kind','rate','shock','cap','reserve','every'))
    assert r['n']==len(l['trials']) and len(r['totals'])==24
    for j,x in enumerate(r['totals']):
        assert x['open']==sum(t[j//6][k] for t in l['trials'] for k in ('cancelled','early','capacity'))
        assert x['open']==x['recovered']+x['waiting']+x['late']+x['exhausted']
queues=json.loads((root/'src/allocation_queue_priority.json').read_text())
assert len(queues)==8064
pooled={}
for q in queues:
    key=tuple(q[k] for k in ('kind','rate','shock','cap','reserve','every','rule'))
    if key not in pooled:
        pooled[key]={k:q[k] for k in ('kind','rate','shock','cap','reserve','every','rule')}
        pooled[key].update(n=0,stats={p:[[0]*7 for _ in range(12)] for p in ('oldest','first','rotate')})
    group=pooled[key]
    group['n']+=q['n']
    for policy,items in q['stats'].items():
        for i,c in enumerate(items):
            for j,f in enumerate(('open','offered','offers','recovered','eligible','within','capped')):
                group['stats'][policy][i][j]+=c[f]
assert len(pooled)==2016
del queues
contacts=json.loads((root/'src/allocation_contact_access.json').read_text())
assert len(contacts)==2016
contact_groups={}
windows=json.loads((root/'src/allocation_window.json').read_text())
for r,w in zip(contacts,windows,strict=True):
    assert all(r[k]==w[k] for k in ('id','kind','rate','shock','cap','reserve','every','n'))
    for scenario in ('contact','both'):
        r['stats'][scenario]['window']=w['stats'][scenario]
del windows
for r in contacts:
    key=tuple(r[k] for k in ('kind','rate','shock','cap','reserve','every'))
    if key not in contact_groups:
        contact_groups[key]={k:r[k] for k in ('kind','rate','shock','cap','reserve','every')}
        contact_groups[key].update(n=0,results={})
    out=contact_groups[key]
    out['n']+=r['n']
    for scenario,strategies in r['stats'].items():
        for policy,cohorts in strategies.items():
            groups=out['results'].setdefault(scenario+policy,[[0]*7 for _ in range(2)])
            for i,c in enumerate(cohorts):
                group=groups[(i+1+r['id'])%2]
                for j,f in enumerate(('open','offered','offers','recovered','eligible','within','capped')):
                    group[j]+=c[f]
assert len(contact_groups)==504
del contacts
summaries=[]
for l,e in zip(ledger,eligibility):
    keys=('id','kind','rate','shock','cap','reserve','every')
    assert all(l[k]==e[k] for k in keys)
    assert len(l['trials'])==len(e['trials'])
    for trial,ref in zip(l['trials'],e['trials']):
        assert len(trial)==4
        for x,y in zip(trial,ref):
            assert x['filled']==y[2] and x['direct']==y[6]
            assert x['requests']==sum(x[k] for k in ('direct','credited','same','later','cancelled','early','capacity'))
    totals=[{k:sum(t[j][k] for t in l['trials'])/len(l['trials']) for k in l['trials'][0][j]} for j in range(4)]
    summaries.append(dict(**{k:l[k] for k in keys},totals=totals))
for e,a in zip(eligibility,attendance):
    assert all(e[k]==a[k] for k in ('id','kind','rate','shock','cap','reserve','every'))
    assert all(len(t)==4 and all(len(v)==7 for v in t) for t in e["trials"])
    assert [t[0][:4] for t in e['trials']]==a['trials']
irregular=json.loads((root/'src/allocation_irregular.json').read_text())
assert len(irregular)==4 and all(len(s['rows'])==1296 for s in irregular)
staggered=json.loads((root/'src/allocation_staggered.json').read_text())
assert len(staggered)==2304
plans=json.loads((root/'src/allocation_shared_repeats.json').read_text())
assert len(plans)==1152
data=json.loads((root/'src/allocation_repeat_budget.json').read_text())
assert len(data)==4 and all(len(p['rows'])==864 for p in data)
rows=[dict(r,pop=p['id']) for p in data for r in p['rows']]
style=(root/'pages/allocation_growth_mixture.html').read_text(encoding='utf8').split('<style>')[1].split('</style>')[0]
balance=json.loads((root/'src/allocation_balance.json').read_text())
assert len(balance)==2016
intervals={tuple(r['key']):r for r in json.loads((root/'src/allocation_interval.json').read_text())}
assert len(intervals)==2016
calendar_rows={tuple(r['key']):r for r in json.loads((root/'src/allocation_calendar_draw.json').read_text())}
protected_rows={tuple(r['key']):r for r in json.loads((root/'src/allocation_protected_offer.json').read_text())}
adaptive_rows={tuple(r['key']):r for r in json.loads((root/'src/allocation_adaptive_offer.json').read_text())}
third_rows={tuple(r['key']):r for r in json.loads((root/'src/allocation_third_queue.json').read_text())}
staff_rows={tuple(r['key']):r for r in json.loads((root/'src/allocation_staff_minutes.json').read_text())}
orders={tuple(r['key']):r for r in json.loads((root/'src/allocation_outreach_order.json').read_text())}
one_place={tuple(r['key']):r for r in json.loads((root/'src/allocation_one_place.json').read_text())}
assert one_place.keys()==orders.keys()==staff_rows.keys()==third_rows.keys()==adaptive_rows.keys()==protected_rows.keys()==calendar_rows.keys()==intervals.keys()
for site in balance:
    entry=intervals[tuple(site['key'])]
    assert site['n']==entry['n']
    site['intervals']=entry['counts']
    site['waits']=entry['waits']
    alternate=calendar_rows[tuple(site['key'])]
    protected=protected_rows[tuple(site['key'])]
    assert protected['n']==site['n'] and protected['base']==alternate['counts']['0'][:4]
    site['protected']=protected['stats']
    adaptive=adaptive_rows[tuple(site['key'])]
    assert adaptive['base']==protected['base'] and adaptive['n']==site['n']
    site['adaptive']=adaptive['stats']
    third=third_rows[tuple(site['key'])]
    assert third['n']==site['n'] and third['base']==adaptive['base'][1::2]
    site['third']=third['stats']
    staff=staff_rows[tuple(site['key'])]
    assert staff['n']==site['n'] and staff['base']==third['base']
    site['staff']=staff['stats']
    order=orders[tuple(site['key'])]
    assert order['n']==site['n'] and order['base']==staff['base']
    bounded=one_place[tuple(site['key'])]
    assert bounded['n']==order['n'] and bounded['base']==order['base']
    site['once']={}
    site['rotate']={}
    for d,limits in order['stats'].items():
        site['once'][d]={}
        site['rotate'][d]={}
        for budget,pair in limits.items():
            assert all(pair['same'][f]==staff['stats'][d][budget][f] for f in ('contacts','offers','limited','gains'))
            alternate_order=bounded['stats'][d][budget]
            assert alternate_order['same']==pair['same']
            site['once'][d][budget]=alternate_order['once']
            site['rotate'][d][budget]=pair['rotate']
    assert alternate['n']==site['n']
    site['calendar']={'intervals':alternate['counts'],'waits':alternate['waits']}
    for days,policy in [('0','base'),('7','extra')]:
        assert site['intervals'][days][:5]==site['counts'][policy]
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Repeat scheduling | Open Embryology Sim</title><style>STYLE
.track{display:grid;grid-template-columns:repeat(120,1fr);height:22px;background:#98a4a933;margin:6px 0 18px}
.track span{position:relative}.off{background:#87878766}.slot{background:#1c988b}.change{border-left:2px solid #ec7746}
</style>
<a href="allocation_reliability_shift.html">← Reliability experiments</a>
<h1>When should a repeat slot move?</h1>
<p>Four synthetic populations · 48 cohorts · 120 days each. Every cohort has one new case per day and an equal mix of five growth patterns. The change starts on day 50 through 61, varying by cohort. The booking rule never sees the change date.</p>
<nav><label>Measurement error<select id="direction"><option value="fall">Doubled to original</option><option value="rise">Original to doubled</option></select></label>
<label>Repeat budget<select id="every"><option value="10">One per 10 days</option><option value="5">One per 5 days</option></select></label>
<label>Availability<select id="outage"><option value="0">Uninterrupted</option><option value="1">Closed days 61–80</option></select></label></nav>
<section><small>PAIRED COMPARISON</small><h2>Same number of repeat readings</h2>
<p id="finding" aria-live="polite"></p>
<table><thead><tr><th>Schedule</th><th>Wait in days</th><th>80% interval coverage</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="scores"></tbody></table>
<p>Wait counts forecast days before two post-change pairs are available. A repeat first informs the next day. Width and interval score are in millimetres. Lower scores are better. Each schedule scores the same 60 arrivals from the change onward per cohort, three measurements each.</p></section>
<section><small>SHARED STAFFING · 12 COHORTS PER SITE</small><h2>What happens when repeat requests collide?</h2>
<nav><label>Slots per day<select id="cap"><option>1</option><option selected>2</option><option>3</option><option>4</option><option>6</option><option>12</option></select></label>
<label>Booking rule<select id="mode"><option value="responsive">Responsive</option><option value="middle">Middle</option><option value="end">End</option></select></label></nav>
<p id="demand"></p>
<table><thead><tr><th>Dates</th><th>Filled</th><th>Moved</th><th>Missed</th><th>Mean wait</th><th>Score</th></tr></thead><tbody id="staff"></tbody></table>
<p id="missed" aria-live="polite"></p>
<p>Fixed accepts the requested day only. Flexible takes the closest open day in the same block, favoring earlier days on ties. Each slot repeats that day’s arriving case. Cohorts with fewer completed repeats go first. Ties rotate. The block is planned before new results arrive.</p>
<p>Counts are averages per site over 120 days. Wait counts days without two new pairs during the 60-day scoring window, capped at 60. All cases remain scored. Scores are in millimetres.</p>
<label>Inspect site<select id="site"><option>19</option><option>20</option><option>21</option><option>22</option></select></label>
<div id="loads"></div><p>Each strip spans 120 days. Bar height shows slots used as a share of daily capacity. Gray marks closures. Hover for daily counts.</p>
</section>
<section><small>COMPETING DEMAND · OPEN SITES</small><h2>What changes when cohorts start on different days?</h2>
<p>This comparison uses the error, repeat budget, daily slots and booking rule above. All days are open here regardless of the outage selector. Synchronized cohorts run for 120 site days. Staggered cohorts start one day apart and span 131 site days. Each cohort still has 120 arrivals.</p>
<label>Other work<select id="reserve"><option value="1">Reserve one slot on days 1, 3 and 5 each week</option><option value="0">No reservations</option></select></label>
<p id="resources"></p>
<table><thead><tr><th>Starts</th><th>Dates</th><th>Filled</th><th>Mean wait</th><th>Score</th></tr></thead><tbody id="competition"></tbody></table>
<p>Filled counts are averages per site. Mean wait is capped at 60 days. Scores are in millimetres. The longer calendar provides additional capacity. Differences combine timing and total available slots.</p>
<h2>Daily use at the selected site</h2><div id="competitionLoad"></div>
<p>Staggered starts only. Teal shows completed repeats. Orange shows reserved capacity. Each bar represents one site day. Hover for counts. A cohort books at the start of its own block. Existing bookings stay in place.</p></section>
<section><small>FIXED CAPACITY · 120 SITE DAYS</small><h2>What if arrivals bunch together?</h2>
<p>All cases use the same staffing calendar, 1,440 arrivals per site and one request per cohort per block. The error, repeat budget, slots, booking rule, competing work and site controls above apply. The outage selector does not apply.</p>
<p id="equalCapacity"></p>
<table><thead><tr><th>Arrivals</th><th>Fixed</th><th>Flexible</th><th>Reassigned</th><th>Empty blocks</th></tr></thead><tbody id="irregular"></tbody></table>
<p>Entries are mean completed requests per site. Empty blocks count cohort requests with no arrivals in the entire block. Steady has one arrival per cohort each day. Independent distributes each cohort’s cases separately. Clustered uses the same daily counts across all cohorts.</p>
<p>Arrival calendars are known at booking. Fixed requires the requested date. Flexible takes the closest available date. Reassigned can move an earlier booking inside the block to fit another request. Only days with arrivals qualify. The first case of the day receives the repeat.</p>
<label>Inspect arrivals<select id="flow"><option value="independent">Independent</option><option value="cluster">Clustered</option><option value="steady">Steady</option></select></label>
<div id="flowChart"></div><p>Each strip spans 120 days at the selected site. Arrival bars scale to the busiest day. Repeat bars show the share of total daily slots used for repeats. This experiment measures access only. The forecast scores above use regular daily arrivals.</p></section>
<section><small>ATTENDANCE UNCERTAINTY · 120 OPEN DAYS</small><h2>Can same-day scheduling recover missed repeats?</h2>
<p>This experiment uses the arrival pattern above, repeat budget, daily capacity and competing work. Initial assignments use the end-of-block preference with reassignment. All sites stay open. The error, outage, booking rule and individual site selectors do not apply.</p>
<nav><label>Visits disrupted<select id="rate"><option value="0">None</option><option value="20" selected>20%</option><option value="40">40%</option></select></label>
<label>Disruption<select id="shock"><option value="individual">Move individually</option><option value="shared">Shared date disruptions</option><option value="cancel">Cancel without replacement</option></select></label></nav>
<p id="attendanceInfo"></p>
<table><thead><tr><th>Policy</th><th>Mean filled</th><th>Gain over frozen</th><th>Lowest</th><th>Highest</th></tr></thead><tbody id="attendance"></tbody></table>
<p id="attendResult" aria-live="polite"></p>
<p>Each cohort requests one repeat per block. Frozen keeps the booked day whenever the cohort has anyone present. Backfill offers spare capacity to present cohorts whose date has passed or who lack a booking. Early also accepts cohorts booked later in the block, releasing their future slot. Today's bookings have priority. A cohort cannot receive two repeats in one block.</p>
<p>Only the retrospective ceiling knows all actual arrivals. It maximizes completions within each block. All other policies see actual attendance one day at a time. Visits can move to any other day in the 120-day calendar. Shared disruptions use common date and visit rankings across cohorts, preserving identical arrival calendars when clustered. Cancellations reduce attendance and leave the requested repeat budget unchanged. These are hypothetical scheduling conditions.</p></section>
<section><small>INDIVIDUAL VISITS · SAME ATTENDANCE TRIALS</small><h2>Who received the repeat?</h2>
<p>The designated visit is the first case originally scheduled on the booked day. For an unbooked request it is the first planned case in the block, if any. The designation follows that case through a move or cancellation. It carries no clinical priority.</p>
<label>Scheduling policy<select id="dispatch"><option value="2">Early</option><option value="1">Backfill</option><option value="0">Frozen</option></select></label>
<p>All rows use the attendance controls above. Counts are mean repeats per site. A substitute counts as a filled cohort request only.</p>
<table><thead><tr><th>Eligible visits</th><th>Filled</th><th>Designated</th><th>Substitutes</th><th>Unfilled</th></tr></thead><tbody id="eligibility"></tbody></table>
<p id="identity" aria-live="polite"></p>
<p>Any permits all present cases in the cohort. Same block requires the visit to have been planned in that block. Designated only excludes all substitutes. Hold allows the designated case immediately and allows substitutes from its planned day onward, or immediately if no case was designated. All rules prefer the designated case when present. A missed visit never transfers a request across blocks.</p></section>
<section><small>INDIVIDUAL REQUESTS · EARLY SCHEDULING</small><h2>Which requests remain open on day 120?</h2>
<p>Uses the same attendance settings and always starts with Early scheduling. The policy selector above applies only to the preceding table. A designated request opens on the first day of its planned block. Only that individual can close it.</p>
<p id="ledgerInfo"></p>
<table><thead><tr><th>Eligibility</th><th>Direct</th><th>Credited</th><th>Extra in block</th><th>Extra later</th><th>Open</th></tr></thead><tbody id="ledger"></tbody></table>
<p>Direct counts designated repeats in the planned block. Credited counts individuals who received a repeat as a substitute in a later block. That single repeat closes their own earlier request. Extra repeats use remaining daily capacity after cohort bookings, oldest planned dates first. They can exceed the original one-repeat-per-block budget.</p>
<h2>Why requests stayed open</h2>
<table><thead><tr><th>Eligibility</th><th>Cancelled</th><th>Arrived before opening</th><th>No spare slot</th><th>Also had a substitute</th></tr></thead><tbody id="unresolved"></tbody></table>
<p>The final column overlaps the first three. A substitute can fill the cohort slot while the designated request stays open. Each synthetic individual has one planned visit. No return visit is assumed. All counts are means per site.</p></section>
<section><small>STANDBY RETURNS · DAYS 1–120</small><h2>How many open requests can spare slots cover?</h2>
<p>This experiment adds return visits to the individual ledger above. Original bookings and same-day repeats take priority. Each standby offer consumes one remaining slot, even when missed. The longest waiting request goes first.</p>
<label>Starting eligibility<select id="returnRule"><option value="3">Hold</option><option value="0">Any</option><option value="1">Same block</option><option value="2">Designated only</option></select></label>
<p id="returnCount"></p>
<table><thead><tr><th>Delay</th><th>Attendance</th><th>Offer limit</th><th>Offers used</th><th>Completed</th><th>Still open</th></tr></thead><tbody id="returns"></tbody></table>
<p>Attendance is a synthetic probability per offer. Delay is the minimum number of days before each offer. Cancellations become known on the planned day. Moved visits retain their booking until they occur. For an early visit, the delay starts when its request opens.</p>
<label>Inspect remaining requests<select id="returnScenario"></select></label>
<p id="returnBreakdown" aria-live="polite"></p>
<p>All counts are means per site. The standby model assumes immediate contact and availability of staff for returns. A missed offer can be retried only under the two-offer rule. Return opportunities are simulated for the same designated individual.</p></section>
<section><small>QUEUE PRIORITY · TWO OFFERS</small><h2>Who gets a first offer within 14 days?</h2>
<p>This comparison uses the starting eligibility above, a one-day minimum delay, two attempts and 50% simulated attendance per offer. Oldest prioritizes the earliest known miss. First prioritizes people without an offer. Rotate moves to the next waiting cohort after each offer and takes its oldest request.</p>
<p id="queueInfo"></p>
<table><thead><tr><th>Priority</th><th>No offer by day 120</th><th>Returns completed</th><th>Offered within 14 days</th><th>Mean capped wait</th></tr></thead><tbody id="priority"></tbody></table>
<p>The first two counts are means per site for all requests. The last two columns include only misses known by day 106. Wait counts days to the first offer, capped at 14 even if no offer arrived. An offer is counted whether accepted or missed.</p>
<label>Inspect cohort results<select id="compareQueue"><option value="oldest">Oldest</option><option value="first">First</option><option value="rotate">Rotate</option></select></label>
<p id="queueRange"></p>
<table><thead><tr><th>Cohort</th><th>Full windows</th><th>Offered within 14 days</th><th>Mean capped wait</th></tr></thead><tbody id="cohortWait"></tbody></table>
<p>Counts pool the same cohort position across sites and attendance schedules. Cases recur across trials. These positions do not represent demographic groups. A dash indicates no eligible requests.</p></section>
<section><small>CONTACT AND ATTENDANCE · HOLD ELIGIBILITY</small><h2>Who can accept a standby offer?</h2>
<p>This comparison fixes Hold eligibility, a one-day delay and two attempts. Six cohorts per site are assigned to each synthetic group. Group membership alternates by site and cohort number. A contact limit makes group A reachable two days per week. Other cohorts are reachable daily. An unreachable person stays queued without consuming a slot or attempt.</p>
<nav><label>Contact and attendance<select id="accessProfile"><option value="both">Both differences</option><option value="contact">Contact only</option><option value="attendance">Attendance only</option><option value="baseline">Equal access</option></select></label></nav>
<p id="profileInfo"></p><p>Window gives priority to reachable requests whose contact window closes tomorrow. Ties use Oldest. With daily contact it matches Oldest and is hidden.</p>
<table><thead><tr><th>Priority</th><th>Group A offered</th><th>Group B offered</th><th>Offers per site</th><th>Returns per site</th></tr></thead><tbody id="contactCompare"></tbody></table>
<p>Offer percentages use first offers within 14 days among requests known by day 106. Offers and completed returns include all requests through day 120. A missed appointment uses its slot.</p>
<h2>How many open requests were resolved?</h2>
<table><thead><tr><th>Priority</th><th>Group</th><th>Open records</th><th>Resolved</th><th>Capped wait</th></tr></thead><tbody id="contactDetail"></tbody></table>
<section id="balancePanel"><h3>Where does extra capacity help?</h3>
<p>Both differences · Hold · Changes in counts versus Oldest, summed across trials at each site. Tie favors a closing contact window only among equally old requests. Extra adds one standby slot every seventh day. Combined uses both. Used counts additional slots occupied, including missed visits.</p>
<table><thead><tr><th>Site</th><th>Rule</th><th>A timely</th><th>A returns</th><th>B timely</th><th>B returns</th><th>Used</th></tr></thead><tbody id="balanceTable"></tbody></table>
<h3>How often is another slot needed?</h3>
<label>Attendance for the two tables below <select id="drawBasis"><option value="attempt">By attempt number</option><option value="date">By offer date</option></select></label>
<p>Each comparison uses its own baseline. The same request keeps the same attendance draw on matching attempts or matching dates, respectively. Moving an offer can change attendance under the date model. Both models use the same group probabilities. A lost return means the baseline completed it and the changed schedule did not by day 120.</p>
<p>Oldest priority across four sites. Each schedule adds one slot per site on multiples of the interval. Changes are pooled across trials against no extra slots. Lost counts track previously timely offers and completed returns separately for each request. Longer waits within the same thresholds are invisible here.</p>
<table><thead><tr><th>Interval</th><th>A timely</th><th>A returns</th><th>B timely</th><th>B returns</th><th>Lost timely</th><th>Lost returns</th><th>Slots used</th></tr></thead><tbody id="intervalTable"></tbody></table>
<p id="intervalResult"></p>
<h3>Did each request move earlier or later?</h3>
<p>Matched by request within each trial against no extra slots. All first offers count here, including those after 14 days. New and lost events occurred on only one schedule by day 120. Neither means no event on either schedule. Mean days saved uses only events observed on both schedules, including unchanged events and subtracting delays.</p>
<label>Extra slot every <select id="waitInterval"><option value="28">28 days</option><option value="14" selected>14 days</option><option value="7">7 days</option></select></label>
<table><thead><tr><th>Event</th><th>Earlier</th><th>Same</th><th>Later</th><th>New</th><th>Lost</th><th>Neither</th><th>Mean days saved</th><th>Longest delay in days</th></tr></thead><tbody id="waitDates"></tbody></table>
<div id="protection"><h3>Keep the original offers?</h3>
<p>Replay with date-based attendance. An extra slot goes to the oldest reachable request still awaiting its first offer. A miss preserves both original attempts. An early success leaves any later baseline slots unused. Counts compare with no extra slots across all four sites. Third attempts and unused slots are separate costs.</p>
<table><thead><tr><th>Interval</th><th>Early offers</th><th>Third attempts</th><th>Unused baseline slots</th><th>Earlier returns</th><th>New returns</th><th>Lost returns</th><th>Net returns</th><th>Net without protection</th></tr></thead><tbody id="protectionRows"></tbody></table>
<h3>Reuse freed capacity each day</h3>
<p>After an early success, the next reachable request can take a regular slot. An early miss leaves two ordinary attempts. Regular offer change compares with the fixed replay above and includes changes to retries. Return counts compare with no additional slots. Lost means no return by day 120.</p>
<table><thead><tr><th>Interval</th><th>Early offers</th><th>Third attempts</th><th>Regular offer change</th><th>Earlier</th><th>Later</th><th>New</th><th>Lost</th><th>Net returns</th></tr></thead><tbody id="adaptiveRows"></tbody></table>
<h3>What can spare slots do after two misses?</h3>
<p>Ordinary visits stay fixed. Starting the next day, each request can receive one third offer, in order of second miss among reachable requests. Spare slots are used first. Group returns are additional to the ordinary two-attempt schedule. New and lost compare individual returns against spare slots alone by day 120. An earlier third offer can change attendance.</p>
<table><thead><tr><th>Extra slot</th><th>Spare used</th><th>Extra used</th><th>A returns</th><th>B returns</th><th>New vs spare</th><th>Lost vs spare</th><th>Net vs spare</th></tr></thead><tbody id="thirdRows"></tbody></table>
<h3>Can staff fill those slots?</h3>
<p>Third offers only. Each outreach attempt costs 5 staff minutes. Reaching someone commits another 15 minutes even if the visit is missed. These are hypothetical costs. Calls start only with 20 minutes left or more. Unused time expires daily. The oldest eligible request is tried first each day.</p>
<label>Daily staff minutes per site <select id="staffBudget"><option>20</option><option selected>40</option><option>80</option><option value="Infinity">Unlimited</option></select></label>
<p>Totals across trials and sites. Stopped days count site days when time prevented another call while a slot and a pending request remained. New and lost returns compare with unlimited staff time at the same slot frequency.</p>
<table><thead><tr><th>Extra slot</th><th>Failed contacts</th><th>Offers</th><th>Staff hours</th><th>Stopped days</th><th>A returns</th><th>B returns</th><th>New</th><th>Lost</th></tr></thead><tbody id="staffRows"></tbody></table>
<h3>What happens after an unanswered call?</h3>
<p><a href="observation_replay.html">Explore individual pregnancy projections with delayed reports</a> · fixed weekly expansion example with 20 daily staff minutes.</p>
<label>Compare with keeping the original place <select id="callOrder"><option value="rotate">Move to back each time</option><option value="once">Move back one place once</option></select></label>
<p>At day’s end, move unanswered requests to the back or swap adjacent pairs starting from the front. Only an unanswered request that has never been moved back can yield one place. The swap rule leaves waiting time in days uncapped. New and lost count individual returns by day 120. Net is new minus lost across both groups. Positive hours mean more staff time used.</p>
<table><thead><tr><th>Extra slot</th><th>A new</th><th>A lost</th><th>B new</th><th>B lost</th><th>Net</th><th>Change in staff hours</th></tr></thead><tbody id="orderRows"></tbody></table></div></section>
<p>Resolved is the percentage of initially open records completed through standby. Wait uses the same 14-day cap as above. Counts pool repeated synthetic schedules. Group assignments and probabilities are hypothetical and represent no demographic group.</p></section>
<section><small>UNCONSTRAINED BOOKING CALENDAR</small><h2>Inspect an individual cohort</h2>
<label>Population and cohort<select id="example"></select></label>
<p id="calendarInfo"></p><div id="calendar"></div>
<p>Each strip runs from day 1 to 120. Teal marks completed repeats, orange marks the change and gray marks unavailable days. Hover over a day for its number.</p></section>
<h2>How the booking rules work</h2>
<p>Each open block gets one repeat. End and Middle use the last or middle day. Responsive normally uses the last day. At the start of a block, it compares the latest completed pair with the two before it. If the two variance estimates fall on opposite sides of twice nominal variance, it books the first day instead. The rule treats equality as the lower side. An outage skips entire blocks.</p>
<p>All three use the same reset forecasting rule. This comparison assumes immediate repeat results, interchangeable slots within a block and no extra cost for moving a slot. Equal counts do not guarantee equal daily staffing needs. These simulations do not establish clinical benefit.</p>
<script>
const arrivalSites=ARRIVALS;
const competition=STAGGERED;
const balanceRows=BALANCEDATA;
const contactGroups=CONTACTGROUPS;
const priorities=PRIORITYROWS;
const standby=RETURNDATA;
const summaries=LEDGERROWS;
const eligibility=ELIGIBILITY;
const attendance=ATTENDANCE;
const plans=PLANS;
const rows=DATA,el=id=>document.getElementById(id);
const labels={end:"End",middle:"Middle",responsive:"Responsive"};
for(let p=19;p<=22;p++)for(let c=1;c<=12;c++)el("example").add(new Option("Set "+p+" · Cohort "+c,p+"/"+c));
const scenarios=[[1,50,1],[1,50,2],[1,100,1],[7,50,1],[7,50,2],[7,100,1]];
scenarios.forEach(([d,p,n],i)=>el("returnScenario").add(new Option(d+" day"+(d===1?"":"s")+" · "+p+"% · "+n+" offer"+(n===1?"":"s"),i)));
function render(){
 const group=rows.filter(r=>r.direction===el("direction").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value));
 el("scores").replaceChildren();el("calendar").replaceChildren();
 const avg=(a,f)=>a.reduce((s,r)=>s+r[f],0)/a.length;
 const waits={};
 const cap=+el("cap").value;
 const reserve=Boolean(+el("reserve").value);
 const reserved=i=>Number(reserve&&[0,2,4].includes(i%7));
 const capacity=n=>Array.from({length:n},(_,i)=>cap-reserved(i)).reduce((a,b)=>a+b);
 el("resources").textContent=(1440/+el("every").value)+" repeat requests per site. Available slots after reservations · "+capacity(120)+" synchronized and "+capacity(131)+" staggered.";
 el("competition").replaceChildren();el("competitionLoad").replaceChildren();
 for(const stagger of [false,true])for(const flex of [false,true]){
   const matched=competition.filter(r=>r.direction===el("direction").value&&r.every===+el("every").value&&r.cap===cap&&r.mode===el("mode").value&&r.reserve===reserve&&r.stagger===stagger&&r.flex===flex);
   const cases=matched.flatMap(r=>r.results),tr=el("competition").insertRow();
   const label=flex?"Flexible":"Fixed";
   for(const v of [stagger?"Staggered":"Together",label,cases.reduce((s,r)=>s+r.days.length,0)/matched.length,(cases.reduce((s,r)=>s+(r.wait??60),0)/cases.length).toFixed(2),(avg(cases,"interval")/180).toFixed(3)])tr.insertCell().textContent=v;
   if(!stagger)continue;
   const site=matched.find(r=>r.id===+el("site").value);
   const title=document.createElement("strong");title.textContent=label+" · site "+site.id;el("competitionLoad").append(title);
   const track=document.createElement("div");track.className="track";track.style.gridTemplateColumns="repeat(131,1fr)";el("competitionLoad").append(track);
   site.load.forEach((v,i)=>{
     const bar=document.createElement("span"),a=v*100/cap,b=(v+reserved(i))*100/cap;
     bar.style.background="linear-gradient(to top,#1c988b "+a+"%,#ec7746 "+a+"% "+b+"%,transparent "+b+"%)";
     bar.title="Day "+(i+1)+" · "+v+" repeats · "+reserved(i)+" reserved";track.append(bar);
   });
 }
 const flows=arrivalSites.flatMap(s=>s.rows.filter(r=>r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value&&r.mode===el("mode").value&&r.direction===el("direction").value));
 el("equalCapacity").textContent=(1440/+el("every").value)+" requests and "+capacity(120)+" available repeat slots per site.";
 el("irregular").replaceChildren();el("flowChart").replaceChildren();
 for(const [kind,label] of Object.entries({steady:"Steady",independent:"Independent",cluster:"Clustered"})){
   const selected=flows.filter(r=>r.kind===kind);
   const completed=["fixed","flex","match"].map(k=>selected.filter(r=>r.policy===k).reduce((s,r)=>s+r.load.reduce((x,y)=>x+y,0),0)/4);
   const tr=el("irregular").insertRow();
   for(const v of [label,...completed,avg(selected,"empty")])tr.insertCell().textContent=v;
 }
 const focus=arrivalSites.find(s=>s.id===+el("site").value);
 const flow=el("flow").value;
 const arrivals=Array.from({length:120},(_,i)=>focus.counts[flow].reduce((s,c)=>s+c[i],0));
 function strip(name,values,limit){
   const head=document.createElement("strong");head.textContent=name+" · peak "+Math.max(...values);el("flowChart").append(head);
   const track=document.createElement("div");track.className="track";track.style.alignItems="end";el("flowChart").append(track);
   values.forEach((v,i)=>{const item=document.createElement("span");item.className="slot";item.style.height=(100*v/limit)+"%";item.title="Day "+(i+1)+" · "+v;track.append(item)});
 }
 strip("Arrivals",arrivals,Math.max(...arrivals));
 for(const [key,label] of Object.entries({fixed:"Fixed",flex:"Flexible",match:"Reassigned"}))strip(label,flows.find(r=>r.id===focus.id&&r.kind===flow&&r.policy===key).load,cap);
 const rate=+el("rate").value,shock=rate?el("shock").value:"individual";
 el("shock").disabled=!rate;
 const experiments=attendance.filter(r=>r.kind===flow&&r.rate===rate&&r.shock===shock&&r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value);
 const trials=experiments.flatMap(r=>r.trials);
 const means=[0,1,2,3].map(i=>avg(trials,i));
 el("attendanceInfo").textContent=trials.length+" site runs · "+(1440/+el("every").value)+" repeat requests · "+(shock==="cancel"?1440*(100-rate)/100:1440)+" arrivals per site. Mean booked before disruptions · "+avg(experiments,"planned").toFixed(2)+".";
 el("attendance").replaceChildren();
 ["Frozen","Backfill","Early","Retrospective ceiling"].forEach((name,i)=>{
   const tr=el("attendance").insertRow(),values=trials.map(r=>r[i]);
   for(const v of [name,means[i].toFixed(2),(means[i]-means[0]).toFixed(2),Math.min(...values),Math.max(...values)])tr.insertCell().textContent=v;
 });
 el("attendResult").textContent="Early finished "+(means[3]-means[2]).toFixed(2)+" repeats per site below the ceiling on average. Each site contributes "+(trials.length/4)+" attendance schedules. The range spans all site runs.";
 const tests=eligibility.filter(r=>r.kind===flow&&r.rate===rate&&r.shock===shock&&r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value).flatMap(r=>r.trials);
 const dispatch=+el("dispatch").value;
 const result=(k,f)=>tests.reduce((s,t)=>s+t[k][f],0)/tests.length;
 el("eligibility").replaceChildren();
 ["Any","Same block","Designated only","Hold"].forEach((label,i)=>{
   const filled=result(i,dispatch),named=result(i,dispatch+4);
   const tr=el("eligibility").insertRow();
   for(const v of [label,filled.toFixed(2),named.toFixed(2),(filled-named).toFixed(2),(1440/+el("every").value-filled).toFixed(2)])tr.insertCell().textContent=v;
 });
 el("identity").textContent="Hold minus any · "+(result(3,dispatch+4)-result(0,dispatch+4)).toFixed(2)+" designated visits and "+(result(3,dispatch)-result(0,dispatch)).toFixed(2)+" total repeats per site.";
 const audits=summaries.filter(r=>r.kind===flow&&r.rate===rate&&r.shock===shock&&r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value);
 el("ledger").replaceChildren();el("unresolved").replaceChildren();
 const requests=avg(audits.map(r=>r.totals[0]),"requests");
 el("ledgerInfo").textContent=requests.toFixed(2)+" designated requests per site. "+(1440/+el("every").value-requests).toFixed(2)+" cohort blocks lack a planned visit and have no designated request.";
 ["Any","Same block","Designated only","Hold"].forEach((label,i)=>{
   const mean=k=>avg(audits.map(r=>r.totals[i]),k);
   const active=mean("cancelled")+mean("early")+mean("capacity");
   for(const [table,fields] of [["ledger",["direct","credited","same","later","open"]],["unresolved",["cancelled","early","capacity","subOpen"]]]){
     const tr=el(table).insertRow();tr.insertCell().textContent=label;
     for(const f of fields)tr.insertCell().textContent=(f==="open"?active:mean(f)).toFixed(2);
   }
 });
 const runs=standby.filter(r=>r.kind===flow&&r.rate===rate&&r.shock===shock&&r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value);
 const total=(j,k)=>runs.reduce((s,r)=>s+r.totals[6*(+el("returnRule").value)+j][k],0);
 const perSite=(j,k)=>total(j,k)/runs.reduce((s,r)=>s+r.n,0);
 el("returnCount").textContent=perSite(0,"open").toFixed(2)+" individual requests per site remain open without returns.";
 el("returns").replaceChildren();
 scenarios.forEach(([d,p,n],j)=>{
   const tr=el("returns").insertRow();
   for(const v of [d+(d===1?" day":" days"),p+"%",n,perSite(j,"offers").toFixed(2),perSite(j,"recovered").toFixed(2),(perSite(j,"open")-perSite(j,"recovered")).toFixed(2)])tr.insertCell().textContent=v;
 });
 const idx=+el("returnScenario").value;
 el("returnBreakdown").textContent=perSite(idx,"waiting").toFixed(2)+" waiting for capacity · "+perSite(idx,"late").toFixed(2)+" next eligible after day 120 · "+perSite(idx,"exhausted").toFixed(2)+" out of attempts. "+(total(idx,"recovered")?"Mean wait for completed returns was "+(total(idx,"days")/total(idx,"recovered")).toFixed(1)+" days.":"No completed returns.");
 const rule=["any","block","named","hold"][+el("returnRule").value];
 const q=priorities.find(r=>r.kind===flow&&r.rate===rate&&r.shock===shock&&r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value&&r.rule===rule);
 el("priority").replaceChildren();el("cohortWait").replaceChildren();
 function addTableRow(id,values){
   const tr=el(id).insertRow();
   for(const v of values)tr.insertCell().textContent=v;
 }
 const waitStats=c=>c[4]?[(100*c[5]/c[4]).toFixed(1)+"%",(c[6]/c[4]).toFixed(2)+" days"]:["—","—"];
 for(const [key,name] of Object.entries({oldest:"Oldest",first:"First",rotate:"Rotate"})){
   const sums=q.stats[key].reduce((a,b)=>a.map((v,i)=>v+b[i]));
   el("queueInfo").textContent=sums[4]+" of "+sums[0]+" open request records have a full 14-day window across "+q.n+" site runs.";
   addTableRow("priority",[name,((sums[0]-sums[1])/q.n).toFixed(2),(sums[3]/q.n).toFixed(2),...waitStats(sums)]);
 }
 const detail=q.stats[el("compareQueue").value];
 detail.forEach((c,i)=>addTableRow("cohortWait",[i+1,c[4],...waitStats(c)]));
 const cohortMeans=detail.filter(c=>c[4]).map(c=>c[6]/c[4]);
 el("queueRange").textContent=cohortMeans.length?"Cohort mean waits span "+Math.min(...cohortMeans).toFixed(2)+" to "+Math.max(...cohortMeans).toFixed(2)+" days.":"No complete observation windows.";
 const contact=contactGroups.find(r=>r.kind===flow&&r.rate===rate&&r.shock===shock&&r.cap===cap&&r.reserve===reserve&&r.every===+el("every").value);
 const scenario=el("accessProfile").value;
 el("balancePanel").hidden=scenario!=="both";
 el("balanceTable").replaceChildren();
 el("intervalTable").replaceChildren();
 el("waitDates").replaceChildren();
 if(scenario==="both"){
   const match=["kind","rate","shock","cap","reserve","every"].map(k=>contact[k]);
   const sites=balanceRows.filter(r=>match.every((v,i)=>v===r.key[i]));
   const comparisonSites=sites.map(site=>el("drawBasis").value==="date"?{...site,...site.calendar}:site);
   el("protection").hidden=el("drawBasis").value!=="date";
   el("protectionRows").replaceChildren();
   el("adaptiveRows").replaceChildren();
   el("thirdRows").replaceChildren();
   el("staffRows").replaceChildren();
   el("orderRows").replaceChildren();
   for(const d of [0,28,14,7]){
     const v=[0,0,0,0,0];
     for(const site of sites){
       const b=el("staffBudget").value;
       const q=site[el("callOrder").value][d][b],s=site.staff[d][b];
       [q.added[0],q.lost[0],q.added[1],q.lost[1],5*(q.contacts-s.contacts)+15*(q.offers-s.offers)].forEach((x,i)=>v[i]+=x);
     }
     addTableRow("orderRows",[d?d+" days":"None",...v.slice(0,4),v[0]-v[1]+v[2]-v[3],(v[4]/60).toFixed(2)]);
   }
   for(const d of [0,28,14,7]){
     const sums=Array(8).fill(0);
     for(const site of sites){
       const q=site.staff[d][el("staffBudget").value];
       [q.contacts-q.offers,q.offers,5*q.contacts+15*q.offers,q.limited,...q.gains,q.new,q.lost].forEach((v,i)=>sums[i]+=v);
     }
     sums[2]=(sums[2]/60).toFixed(2);
     addTableRow("staffRows",[d?d+" days":"None",...sums]);
   }
   for(const d of [0,28,14,7]){
     const counts=[0,0,0,0,0,0];
     for(const site of sites){
       const q=site.third[d];
       [q.spare,q.extra,...q.gains,q.new,q.lost].forEach((v,i)=>counts[i]+=v);
     }
     addTableRow("thirdRows",[d?d+" days":"None",...counts,counts[4]-counts[5]]);
   }
   for(const d of [28,14,7]){
     const values=[0,0,0,0,0,0,0];
     for(const site of sites){
       const a=site.adaptive[d];
       values[0]+=a.offers;
       values[1]+=a.third;
       values[2]+=a.regular-a.baseline+site.protected[d].unused;
       for(const w of a.returns)[0,2,3,4].forEach((k,i)=>values[i+3]+=w[k]);
     }
     addTableRow("adaptiveRows",[d+" days",...values,values[5]-values[6]]);
   }
   for(const d of [28,14,7]){
     const costs=[0,0,0],outcomes=[0,0,0];
     let net=0;
     for(const site of sites){
       const s=site.protected[d];
       ["offers","third","unused"].forEach((k,i)=>costs[i]+=s[k]);
       for(const w of s.returns)[0,3,4].forEach((k,i)=>outcomes[i]+=w[k]);
       for(const j of [1,3])net+=site.calendar.waits[d][j][3]-site.calendar.waits[d][j][4];
     }
     addTableRow("protectionRows",[d+" days",...costs,...outcomes,outcomes[1]-outcomes[2],net]);
   }
   const intervalDays=el("waitInterval").value;
   ["A first offer","A return","B first offer","B return"].forEach((label,j)=>{
     const w=Array(9).fill(0);
     for(const site of comparisonSites)site.waits[intervalDays][j].forEach((v,k)=>w[k]=k===8?Math.max(w[k],v):w[k]+v);
     const matched=w[0]+w[1]+w[2];
     addTableRow("waitDates",[label,...w.slice(0,6),matched?((w[6]-w[7])/matched).toFixed(2):"—",matched?w[8]:"—"]);
   });
   let fewest=null;
   for(const days of [28,14,7]){
     const totals=Array(7).fill(0);
     let budget=0;
     for(const site of comparisonSites){
       site.intervals[days].forEach((v,i)=>totals[i]+=v-(i<4?site.intervals[0][i]:0));
       budget+=Math.floor(120/days)*site.n;
     }
     const changes=totals.slice(0,4);
     if(!fewest&&changes.every(v=>v>0)&&!totals[5]&&!totals[6])fewest=days;
     addTableRow("intervalTable",[days+" days",...changes.map(v=>v>0?"+"+v:String(v)),totals[5],totals[6],totals[4]+"/"+budget]);
   }
   el("intervalResult").textContent=fewest?"Fewest added slots tested with gains on all four measures and no lost outcomes — every "+fewest+" days.":"No tested interval improved all four counts without lost outcomes.";
   for(const row of sites){
     for(const [k,label] of Object.entries({tie:"Tie",extra:"Extra",combined:"Combined"})){
       const v=row.counts[k];
       const diff=v.slice(0,4).map((x,i)=>x-row.counts.base[i]);
       addTableRow("balanceTable",[row.key[6],label,...diff.map(x=>x>0?"+"+x:String(x)),k==="tie"?"None added":v[4]+"/"+17*row.n]);
     }
   }
 }
 const limited=["contact","both"].includes(scenario),uneven=["attendance","both"].includes(scenario);
 el("profileInfo").textContent=(limited?"A is reachable twice weekly. B is reachable daily. ":"Both groups are reachable daily. ")+(uneven?"Attendance per offer is 25% for A and 75% for B.":"Attendance per offer is 50% for both groups.");
 el("contactCompare").replaceChildren();el("contactDetail").replaceChildren();
 for(const [key,name] of Object.entries({oldest:"Oldest",first:"First",rotate:"Rotate",...(limited?{window:"Window"}:{})})){
   const groups=contact.results[scenario+key];
   const per=f=>((groups[0][f]+groups[1][f])/contact.n).toFixed(2);
   addTableRow("contactCompare",[name,...groups.map(c=>waitStats(c)[0]),per(2),per(3)]);
   groups.forEach((c,i)=>addTableRow("contactDetail",[name,i?"B":"A",c[0],c[0]?(100*c[3]/c[0]).toFixed(1)+"%":"—",waitStats(c)[1]]));
 }
 const pool=plans.filter(r=>r.direction===el("direction").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value)&&r.cap===cap&&r.mode===el("mode").value);
 const demand=12*(pool[0].outage?100:120)/pool[0].every;
 el("demand").textContent=demand+" open-block requests per site. "+(pool[0].outage?240/pool[0].every:0)+" requests excluded during closure.";
 el("staff").replaceChildren();el("loads").replaceChildren();
 const messages=[];
 for(const flexible of [false,true]){
   const sites=pool.filter(x=>x.flex===flexible),cases=sites.flatMap(x=>x.results);
   const filled=cases.reduce((s,x)=>s+x.days.length,0)/sites.length;
   const label=flexible?"Flexible":"Fixed",tr=el("staff").insertRow();
   for(const v of [label,filled,avg(sites,"moved"),demand-filled,(cases.reduce((s,x)=>s+(x.wait??60),0)/cases.length).toFixed(2),(avg(cases,"interval")/180).toFixed(3)])tr.insertCell().textContent=v;
   messages.push(label+" · "+cases.filter(x=>x.wait===null).length+" of 48 cohorts without two usable new pairs");
   const site=sites.find(x=>x.id===+el("site").value);
   const head=document.createElement("strong");head.textContent=label+" · peak "+site.peak+" of "+cap+" slots";el("loads").append(head);
   const strip=document.createElement("div");strip.className="track";strip.style.alignItems="end";el("loads").append(strip);
   for(let d=1;d<=120;d++){
     const used=site.results.filter(c=>c.days.includes(d)).length;
     const bar=document.createElement("span"),off=site.outage&&d>=61&&d<=80;
     bar.className=off?"off":"slot";bar.style.height=off?"100%":(used*100/cap)+"%";
     bar.title="Day "+d+" · "+(off?"closed":used+" of "+cap);strip.append(bar);
   }
 }
 el("missed").textContent=messages.join(". ")+".";

 for(const [mode,name] of Object.entries(labels)){
   const a=group.filter(r=>r.mode===mode),tr=el("scores").insertRow();
   waits[mode]=avg(a,"wait");
   for(const v of [name,waits[mode].toFixed(2),(100*avg(a,"covered")/60).toFixed(2)+"%",(avg(a,"width")/60).toFixed(3),(avg(a,"interval")/60).toFixed(3)])tr.insertCell().textContent=v;
   const r=a.find(x=>x.pop+"/"+x.cohort===el("example").value);
   el("calendarInfo").textContent="Change on day "+(r.cut+1)+" · "+r.days.length+" completed repeats per schedule";
   const title=document.createElement("strong");title.textContent=name+" · "+r.wait+" days waiting";el("calendar").append(title);
   const track=document.createElement("div");track.className="track";el("calendar").append(track);
   for(let d=1;d<=120;d++){
     const item=document.createElement("span");item.title="Day "+d;
     if(r.days.includes(d))item.classList.add("slot");
     if(r.outage&&d>=61&&d<=80)item.classList.add("off");
     if(d===r.cut+1)item.classList.add("change");
     track.append(item);
   }
 }
 el("finding").textContent=group[0].days.length+" repeats per cohort. Responsive minus end · "+(waits.responsive-waits.end).toFixed(2)+" days of waiting.";
}
document.oninput=render;render();
</script></html>"""
(root/'pages/allocation_repeat_budget.html').write_text(html.replace('BALANCEDATA',json.dumps(balance,separators=(',',':'))).replace('STYLE',style).replace('ARRIVALS',json.dumps(irregular,allow_nan=False,separators=(',',':'))).replace('STAGGERED',json.dumps(staggered,allow_nan=False,separators=(',',':'))).replace('CONTACTGROUPS',json.dumps(list(contact_groups.values()),allow_nan=False,separators=(',',':'))).replace('PRIORITYROWS',json.dumps(list(pooled.values()),allow_nan=False,separators=(',',':'))).replace('RETURNDATA',json.dumps(standby,allow_nan=False,separators=(',',':'))).replace('LEDGERROWS',json.dumps(summaries,allow_nan=False,separators=(',',':'))).replace('ELIGIBILITY',json.dumps(eligibility,allow_nan=False,separators=(',',':'))).replace('const attendance=ATTENDANCE;', 'const attendance='+json.dumps(attendance,allow_nan=False,separators=(',',':'))+';').replace('PLANS',json.dumps(plans,allow_nan=False,separators=(',',':'))).replace('DATA',json.dumps(rows,allow_nan=False,separators=(',',':'))),encoding='utf8')
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_repeat_budget.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
