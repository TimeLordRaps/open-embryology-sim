# Scenario notes (archive)

Versioned scenario documentation formerly appended to README.md, preserved
verbatim. For the project overview and quickstart, see ../README.md.

## When are ultrasound and blood reports both available?

Enable **Include fictional maternal blood reports** before **Compare queue orders**, then choose **Compare five schedules** or expand the search. The laboratory queue is fixed across ultrasound orders. The comparison export includes the laboratory settings and weekly counts under `access.orders`. No measured blood values enter the growth model or schedule ranking.

**First both** is the first review week with at least one follow-up scan measurement and one recorded maternal blood value. **First complete** requires all six scan measurements, at least one blood sample and recorded values for every sample collected so far. A new sample can change completeness. A dash means the condition was never observed during the review window. Neither condition establishes a diagnosis or clinical readiness.

With one laboratory slot per week and two weeks of delay in the eight-case example, Clover 4 first had both report types at gestational week 25 under grouped forward and week 24 under mirrored. Aster 4 never had both during the four reviews under either order.

### Which cases gain access within a weekly budget?

Under **Which cases can gain access within budget?**, set fictional weekly credits and prices per reserved local slot. The search keeps current capacities as minimums, holds laboratory delay and partner support fixed, and preserves access for every case with both report types under grouped forward at the selected review. This constraint applies only to that review. The search maximizes the number with both report types, then minimizes weekly spending and retains all ties. Changing the choice shows additional cases and remaining gaps without rerunning growth forecasts.

For the eight-case example with six ultrasound slots at two credits each and one laboratory slot at one credit, grouped forward covers five at the first review. At 13 credits, reordering can add Clover 4. At 14 credits, an extra laboratory slot and reordering can add both Clover 2 and Clover 4. At the last review, 14 credits can cover all eight. These are simulated reporting counts with invented prices.

**Export access comparison** saves the settings and each increase in achievable coverage. Rebuild the comparison with `const data = compareRoster(sharedPregnancies(saved.inputs), saved.expanded)`, then call `accessBudget(data, saved.offset, saved.prices)`. A selected index of −1 means the budget cannot cover existing reservations.

### Can one reservation work across all reviews?

Set **Planning window** to **All reviews**. This keeps one queue order and one pair of weekly slot totals throughout the window. Every case that had both report types under grouped forward must retain them at each review where it had access. The objective counts each case once per review with both report types, then minimizes weekly spending. Each review has equal weight. The export uses `offset: "all"`, with names by review under each choice's `reviews`.

| Fixed plan in the eight-case example | First review | One week later | Two weeks later | Three weeks later | Covered case reviews |
|---|---:|---:|---:|---:|---:|
| Grouped forward at 13 credits | 5 | 7 | 7 | 7 | 26 of 32 |
| Best fixed order at 13 credits | 6 | 7 | 7 | 7 | 27 of 32 |
| Best fixed order at 14 credits | 7 | 7 | 8 | 8 | 30 of 32 |

With six ultrasound and two laboratory slots, 64 orders tie at 14 credits. The four additional case reviews relative to the original reservation are Clover 2 at week 27, Clover 4 at week 24 and Aster 4 at weeks 32 and 33. The comparison measures report availability only.

### Do tied reservations withstand interruptions?

Under **All reviews**, choose **Test tied choices**. This checks the least expensive schedules that maximize ordinary access within the weekly budget. It does not search for a different reservation that might perform better under disruption. Every choice keeps its queue order and capacities throughout the replay.

The simulation inserts extra ultrasound reports ahead of new tickets in one hospital week. A laboratory pause stops processing while samples continue to queue. Already processed reports retain their release dates. Negative hospital weeks precede the first scheduled follow-up. The table reports minimum coverage across the tested start weeks. A worst example lists losses relative to that choice under ordinary service.

In the 14-credit example all 64 tied choices ordinarily cover 30 of 32 case reviews. With a two-week pause and four extra reports, the minimum is 28 for every choice. With 17 extra reports and the same pause, the minimum varies between 24 and 25 by order. These are simulated scenarios without probability weights.

**Export interruption results** includes each choice's count matrix. Rows correspond to surge starts and columns to pause starts. A null start omits that interruption. To replay, use the saved inputs with `sharedPregnancies`, rebuild the comparison with `compareRoster(report, saved.expanded)`, and call `stressAccess(report, data, saved.prices, saved)`.

### Can spare budget improve coverage during interruptions?

Choose **Search all affordable reservations** under **All reviews**. The simulator considers every listed order and each weekly capacity pair at or above current reservations within the budget. It excludes choices that lose any grouped forward access during ordinary service. For each remaining choice it finds the lowest number of covered case reviews across all tested interruption starts. It maximizes this minimum, then maximizes ordinary coverage, then minimizes weekly cost. All ties remain available. Individual access can still fall during disruptions.

For 17 extra reports, a two-week pause and a ceiling of 16 fictional weekly credits, 392 of 396 affordable choices preserved ordinary access. The 64 winning choices reserve seven weekly ultrasound slots and two laboratory slots. Both approaches below cover 30 of 32 case reviews during ordinary service.

| Search | Weekly spending | Best minimum coverage |
|---|---:|---:|
| Ordinary winners only | 14 | 25 of 32 |
| All affordable expansions | 16 | 28 of 32 |

The export marks the expanded search with `optimize` set to true and records the tested and eligible counts. The same replay command applies. These results cover the modeled start weeks and interruption sizes only.

### Which pregnancies can lose access during an interruption?

The interruption table shows the first review with both report types under ordinary service and the latest such review across all tested start combinations. These two columns use gestational weeks. The example surge and pause starts use hospital weeks. Unseen means the window ended before both reports were available. The simulation cannot infer a later date from that result.

In the 16-credit example, all 64 winning choices had the same counts of delayed starts per case across 117 combinations. Clover 2 moved from week 27 to week 28 in 18 combinations. Aster 4 normally had both reports at week 32. Of 45 combinations that delayed Aster 4, 18 left both reports unavailable together through week 33. The other six cases had no delays.

The export stores each case under `plans[].individuals`. The final bin of `startsByOffset` counts unseen combinations. A case already unseen under ordinary service is never counted as delayed. The lost reviews column counts only missed opportunities within the observation window. Individual worst interruptions can differ, so summing their losses can overstate the loss from a single event. Start counts have no probability weights.

### Can every pregnancy have both reports by its last review?

The interruption export includes a separate `deadline` comparison across all listed orders. This search preserves grouped forward access at each ordinary review. During interruptions it requires at least one scan measurement and one recorded maternal blood value by each case's final review. Earlier reviews may still lose access. It searches from current weekly reservations through 50 ultrasound and 16 laboratory slots, including choices beyond the weekly budget. Because the two queues are independent, each must meet its deadlines for every applicable interruption start.

In the eight-case example with 17 extra ultrasound reports and a two-week laboratory pause, a pause starting in hospital week 4 blocks Aster 4 at the original two-week release delay. Processing can resume in week 6, so the earliest release of the second sample is week 8, after the week 7 cutoff. The earlier sample had no recorded value.

Reducing the delay to one week permits all eight cases to receive both report types by the last review across all 117 start combinations. At the minimum tested reservation of six ultrasound and two laboratory slots, 65 of 66 orders qualify. The 14 fictional weekly credits cover reservations alone. The actual price and feasibility of shortening the delay remain unknown.

### How early can every case receive both report types?

The interruption search also tests each earlier review as a separate deadline. Each candidate uses a single fixed reservation and queue order across all interruption starts. Ordinary access under grouped forward must still be preserved. The deadline is relative to each pregnancy's first review, so actual gestational weeks may differ.

In the example above, no tested reservation meets the first or second review deadline. At the third review, six ultrasound and two laboratory slots suffice with zero delay after processing. At the fourth review the same capacities also work with a one-week delay. With 16 weekly credits and a one-week-delay charge of two, the earliest affordable review changes from the third to the fourth if the zero-delay charge rises from two to three.

The export keeps the final review in `deadline` and all review targets in `deadlines`. Under `timing`, `earliest` uses known prices and `possible` also considers unpriced options with affordable reservations. Both are zero-based week offsets. Null means no qualifying review. An unpriced option is never reported as affordable.

### Can standby processing protect earlier reviews?

Set **Standby laboratory slots per paused week** before running the interruption search. Zero reproduces the original pause. A positive setting assumes separately reserved service that takes the next reports from the same queue during the pause, up to the normal weekly laboratory reservation. Reports keep their release delay. Standby costs are outside this experiment. The example below assumes zero additional return time. Previously entered release charges carry over when changing standby capacity within the same budget view.

With 16 fictional weekly credits, 17 extra ultrasound reports and a two-week laboratory pause, the expanded search gave the following results at the original two-week release delay. Worst coverage uses the best disruption plan. The earliest review column uses a separate minimum-capacity search for each deadline.

| Standby slots per paused week | Worst covered case reviews | Earliest review with both reports for everyone |
|---|---:|---|
| 0 | 28 of 32 | Unmet |
| 1 | 29 of 32 | Fourth |
| 2 | 30 of 32 | Third |

With two standby slots the first review is possible only if the modeled delay is reduced to zero and the charge fits the budget. At the 16-credit ceiling the first-review reservation uses all 16 credits. An unknown charge leaves affordability unresolved. The interruption export records standby slots as `backup`.

### How long does standby take to activate?

Set **Weeks to activate standby** from zero to four. Activation starts when the laboratory pause begins. Reports remain queued until standby becomes available or local service resumes. If activation takes at least as long as the pause, standby processes nothing. Paid standby slots still consume the full weekly reservation charge. The separate return delay starts after processing.

In the eight-case example below, 17 extra ultrasound reports coincide with a search over two-week laboratory pauses. With two separately funded standby slots, 16 local credits and zero additional return time, minimum coverage across interruption starts fell from 30 of 32 case reviews with immediate activation to 29 with one week of activation and 28 with two weeks.

Under the shared 16-credit budget with one credit per standby slot, a three-slot limit, and one credit for each faster release option, immediate activation permitted the second review. One week of activation moved the earliest affordable target to the third review. These calculations use fictional prices.

Open **Trace laboratory returns** to inspect processing capacity, completed reports and the queue remaining each hospital week. Interruption and paid exports record `activation` in weeks. Interruption exports include the weekly queue in `laboratoryRuns[].runs[].weeks`.

### What if standby results take longer to return?

Set **Additional weeks for standby results to return** from zero through six before running the interruption comparison. Only reports processed during a pause incur this added return time. A standby report leaves the shared queue when processed. It cannot be processed again locally after service resumes. The earliest released recorded value determines access, even when a later local report arrives first.

In the 16-credit example, one standby slot with one extra return week reduced worst coverage from 29 to 28 of 32 case reviews. With two standby slots, one extra week reduced it from 30 to 29. These results use the original two-week release delay. A long return delay can make standby worse than waiting for local processing.

Open **Trace laboratory returns** to inspect each pause start for the selected reservation. The export records the additional time in `returnDelay` and the processing histories in `laboratoryRuns`, grouped by reserved laboratory slots. All trace dates are hospital weeks. The trace shows processed reports only, including scheduled releases beyond the last review. A recorded value only counts once released.

### Should standby slots share the same weekly budget?

Set the standby limit above, enter **Weekly credits per standby slot**, then choose **Compare paid reservations**. A blank price prevents the search. An explicit zero models separately funded standby. The search pays for every reserved standby slot every week, even when unused, and optimizes the remaining local budget under the original reporting delay. Counts beyond the point where existing local reservations become unaffordable are omitted. Select a count and expand **Local choices** to inspect the tied orders and capacities.

In the eight-case example with 16 weekly credits, 17 additional reports, a two-week pause and no additional return delay, the table shows minimum covered case reviews out of 32.

| Standby slot price | No standby | One slot | Two slots | Three slots |
|---|---:|---:|---:|---:|
| 0 | 28 | 29 | 30 | 30 |
| 1 | 28 | 27 | 27 | 24 |
| 2 | 28 | 26 | Unaffordable | Unaffordable |

The search maximizes minimum coverage across interruptions, then ordinary coverage, then minimizes total weekly spending. A different budget, queue or interruption size can change the result. These fictional prices do not establish a real purchasing decision.

For replay, rebuild the roster and comparison from the export, then call `paidStandby(report, data, saved.prices, saved)`. Advance the iterator until it finishes. The final value includes every affordable standby count and the winning row indices. To inspect a row's interruption histories, call `stressAccess(report, data, row.localPrices, {...saved, backup: row.backup, optimize: true})`.

### How early can everyone receive both reports under one shared budget?

After **Compare paid reservations**, enter optional weekly charges under **When could every case have both reports within this budget?** These fields apply to this comparison only. The deadline search subtracts weekly standby costs before pricing the local reservation and faster release. For each review, it retains all least-cost feasible choices with known charges. It lists unpriced alternatives separately with the maximum charge that would fit. An empty field never counts as a free upgrade.

With 16 weekly credits, up to three standby slots priced at one credit each, no extra return time, 17 additional ultrasound reports and a two-week pause, the original delay permits access for all eight cases by the third review. If zero-delay reporting costs one additional credit per week, the second review becomes affordable. That plan spends 14 credits locally, one on standby and one on faster reporting. Each deadline uses its own fixed plan. The original-delay coverage ranking is unchanged.

In the paid export, `combined.earliest` and `combined.possible` count weeks from the first review. For each choice in `combined.reviews`, retrieve qualifying schedules from `rows[choice.backup].deadlines[review.offset].orders`. To replay the paid export, pass the saved object as the fourth argument of `paidStandby` so the release charges are included.

### Which cases have time to spare?

Under **Replay a priced deadline**, choose a reservation and queue order. The replay rebuilds the ultrasound and laboratory queues from submissions, including background work, partner service, standby processing and return time. It checks first releases directly against each case's deadline and checks ordinary access against grouped forward. It does not use the optimizer's slot thresholds to infer release times.

For the 16-credit second-review example, all 64 qualifying orders meet the deadline under all 117 interruption combinations. Aster 4 has zero weeks to spare under every order in its worst combination. Other cases have zero or one week to spare depending on the order. These individual worst combinations may differ.

**Export deadline replay** includes first releases for every surge and pause start, individual deadlines, misses and one latest example per case. Dates use hospital weeks except for the explicit gestational deadline. For reproduction, rebuild the comparison from the saved inputs, finish `paidStandby(report, data, saved.prices, saved.settings)` and pass its final value to `replayDeadline(report, data, paid, saved.selection)`. The pass flag covers timing and ordinary access in this synthetic model only.

### What is the maximum affordable weekly charge for faster reporting?

After an interruption search, enter an optional weekly charge for each reduced delay. Each charge applies to the whole laboratory reservation and is independent of the other options. The original delay has no added charge. Leave a field blank to keep the charge unknown. Enter zero only to model a free change. Invalid entries disable the interruption export until corrected.

At 16 fictional weekly credits, a 14-credit reservation leaves a ceiling of two credits. A one-week delay priced at two credits totals 16. A zero-week delay priced at three totals 17 and exceeds the budget by one. These example prices do not estimate real costs. The unchanged two-week delay fails the access requirement regardless of price.

The export records user-entered charges in `premiums` by delay in weeks. The `pricing` rows report the ceiling, total, shortfall and status. Unmet means no reservation in the tested range meets the deadline. When reservations alone exceed budget and the premium is unknown, the status is over budget but the exact total and shortfall remain unknown. Repricing does not alter the queue replay or the ordinary schedule ranking.

### Which reporting constraint matters?

The capacity table tests whole weekly slot totals from the current settings through 50 for ultrasound and 16 for the laboratory. It preserves the selected queue order, partner constraints and sample calendar. Each case needs both displayed thresholds. The last column tests the laboratory without a delay after processing. Unmet means the tested range could not provide a recorded value or scan reading by that review. The export stores these thresholds under `access.orders[].cases[].minimumSlots`. These alternatives do not change forecast inputs or the schedule ranking.

In the mirrored example, Aster 4's week 26 sample has no recorded value. The week 30 sample would be released in week 35 under the original settings, after the last review. Keeping six weekly ultrasound slots gives these synthetic results.

| Weekly laboratory slots | Processing to release delay in weeks | First review with both report types |
|---:|---:|---|
| 1 | 2 | Unseen through week 33 |
| 1 | 0 | Week 33 |
| 2 | 2 | Week 32 |
| 2 | 0 | Week 30 |

### Can a different reservation accommodate late reports?

Before **Compare paid reservations**, set the ultrasound and laboratory delay allowances. The combined deadline search adds these weeks after processing, including ordinary service and standby returns. It preserves the original grouped forward access dates under ordinary service. The separate ranking by number of covered reviews still uses the original timing.

With 16 credits, one credit per standby slot, a limit of three standby slots and one credit for each faster release option, the eight-case example gives these results across the modeled interruptions.

| Extra ultrasound weeks | Extra laboratory weeks | Earliest affordable review | Least weekly cost at that review |
|---:|---:|---|---:|
| 0 | 0 | Second | 16 |
| 1 | 0 | Third | 15 |
| 0 | 1 | Third | 16 |
| 1 | 1 | Third | 16 |
| 6 | 6 | None | — |

Expand a review to see how many standby and delay combinations failed the ultrasound or laboratory capacity limits, both limits, or the weekly budget. The search excludes standby counts that cannot fund existing reservations before this breakdown. The paid export records the planning allowances in `scanLag` and `labLag`. Replay starts with these same allowances. Editing the replay controls replaces them for the selected reservation only.

### How does a delayed scan change a growth forecast?

Changing either interruption start updates the table for all pregnancies. Each row compares availability at that case's own review week. Lost and gained readings are matched by visit and measurement, so a swap can show one of each even when totals are unchanged. The table sorts by lost readings only. This is an access comparison, not clinical triage. Select a case name to calculate its forecast.

In the deadline replay, select a synthetic pregnancy and interruption starts, then choose **Compare growth forecasts**. Both runs keep the same schedule, reporting lags and seeded growth paths. The baseline removes the interruptions. Each run only uses ultrasound readings released by that pregnancy's review. Blood report availability is tracked separately and has no effect on growth estimates.

The six-row report history shows the scan week and both release weeks in pregnancy time. A dash means the report was unavailable by review. Each lost reading gets a separate experiment using its ordinary release date and keeping every other interrupted release fixed, including gained readings. The table compares mean absolute forecast errors across the same synthetic paths in millimetres. Effects can interact, so do not add them. These experiments assume spare capacity and do not establish that a schedule is feasible. Downloads include the history in `timeline` and each experiment in the corresponding `restored` field.

**Exchange an occupied reporting slot** lists independent alternatives for each lost reading. An exchange uses another pregnancy's slot only if processing occurs on or after the selected scan's submission and release meets the selected review. Both tickets share the same reporting delay. The displaced ticket takes the later slot or inherits pending status at the replay horizon. Weekly processing counts and outside demand stay fixed. This assumes the hospital can reorder its own scan tickets. A pending ticket has no known completion date in this replay.

The table uses hospital weeks and shows the effect at the other pregnancy's own deadline. Losing joint access means losing the last on-time scan reading when the blood report was available. Select **Export exchanges** to save the forecast and alternatives together. To reproduce the alternatives, use the export's `forecast` as `saved` in the example below and call `reviewSwaps(report, replay, saved.scenario)`. Each row is a separate experiment. Combining rows can double-book a slot. The isolated error estimates above do not include displacement costs.

**Combine exchanges across pregnancies** applies selected exchanges together to the interrupted schedule. Each reading may participate once in either role. Conflicting selections disable export until corrected. The table recomputes scan counts and combined scan and blood availability at each case's own review after all moves. Two individually harmless exchanges can remove the final two readings from the same case. The separate individual forecast controls still describe the original schedule.

**Find slots preserving scan access** treats every selected lost reading as required, even if the original choices double-book a slot. It searches for disjoint exchanges that restore those readings by review and leave at least one on-time reading for each pregnancy that already had one. Blood report dates stay fixed. A pregnancy can give up a different reading when it receives one. The search visits options with no reading loss first, favoring the selected slot within each group. It compares feasible arrangements by total on-time readings across the roster (higher first), largest net drop in any case's reading count relative to the interrupted schedule (lower first), then number of changed slot selections (lower first). Ties retain the first match. These are synthetic logistics preferences. Measurement identity and forecast error do not enter the ranking.

**Keep on-time readings in the slot search** protects each selected measurement at every visit across the roster. A reading available by the interrupted schedule's review must remain available at that case's review. Its exact release week can change. A different visit cannot replace it. This constraint applies to the automatic search and its forecast comparison. Manual schedules remain unconstrained. Changing a checkbox clears the search preview. Export works even if no match was found. The exported `protectedMetrics` array uses 0 for head circumference, 1 for abdominal circumference and 2 for femur length. These are column indices. Measurements use millimetres.

The search checks up to 50,000 slot options. When the limit cuts the search short, the best match so far can still be previewed and exported. Without a match, feasibility remains unknown. Exhaustion covers only disjoint exchanges for the requested readings. **Export search** records the replay, selections, first and best matches, counts and exhaustion flag. Reproduce the result for a parsed download named `saved` with `preserveAccess(sharedPregnancies(saved.replay.inputs), saved.replay, saved.scenario, saved.requests, saved.result.limit, true, saved.result.protectedMetrics)`. **Use these slots** applies the preview locally. It does not guarantee the same measurements, forecast quality or clinical benefit.

**Test alternatives on separate batches** compares the access search result with equal-total-reading alternatives among the first 20 feasible arrangements encountered. All candidates retain the selected measurement protections. The largest individual drop in reading count and number of changed slots may differ. For each pregnancy and measurement, the trial computes the change in mean absolute forecast error in millimetres against the interrupted schedule without exchanges. It selects the smallest maximum positive increase across those pairs on batches 1 through 3, keeping the earlier candidate on ties. Unchanged schedules contribute zero. Batches 4 and 5 evaluate the fixed choice and the access search result. Other simulator tools also use these synthetic batches. They provide no independent clinical validation. A smaller maximum can still hide increases in individual measurements.

**Minimize the largest gap** optionally compares seven growth scenarios on selection batches 1 through 3. The original assumptions and the six changes under **What if growth changes?** use the same draws. A candidate must meet any chosen individual error limit in every selection scenario. For each scenario, compute the smallest maximum error increase among candidates eligible across all seven. Subtract that score from each eligible candidate's score in the same scenario. The largest of these seven gaps is the candidate's maximum regret in millimetres. Choose the smallest maximum regret, retaining the earlier candidate on ties. This comparison covers only the sampled candidates. It assigns no probabilities to growth scenarios.

The export records the single-scenario choice in `ordinarySelection`, the final choice in `selected`, and scores and eligibility checks in `scenarios`. Batches 4 and 5 still evaluate the original growth assumptions. Use **Retest fixed schedules** for the six other growth scenarios on separate draws. A smaller maximum gap need not reduce the number of scenarios where the access schedule performs better.

**Maximum individual error increase** optionally limits the increase in each pregnancy's mean absolute error for each measurement compared with the access search result. Enter a nonnegative number in millimetres. Blank disables filtering. Zero allows ties and improvements only. By default, selection uses unrounded means over batches 1 through 3. Select **Require the limit in every batch** to check each of the three batches separately. Equality is allowed under both rules. The access search schedule always qualifies. Among eligible schedules the original ranking by largest increase versus no exchanges still applies.

The trial then applies the same rule to batches 4 and 5 without changing the selection. The export stores the rule as `mean` or `each`. Both modes report the largest increase averaged across batches (`meanPeak`) and the largest increase in a single batch (`batchPeak`). The `breaches` list identifies each case, measurement and evaluation batch exceeding the limit. With the mean rule, an individual batch can exceed the limit while the average remains within it. Blank limits produce an empty list and no pass or fail judgment. An increase can exceed the limit on those batches. The export records the training comparison in each candidate's `largest` and `eligible` fields. The `constraint` object records the evaluation comparison in `largest` and `within`. A null `within` means filtering was disabled. This experiment sets no clinical threshold.

The individual comparison uses a different baseline from the maximum increase above. It directly compares the access search schedule with the selected schedule on batches 4 and 5. The table includes each case with changed on-time dates under either schedule relative to the interrupted queue. When only one schedule changes a case, the unchanged side uses the original forecast. The count of higher errors compares unrounded batch values. A lower maximum increase can coexist with a higher error for another measurement.

Run `node trial_populations_test.js` to repeat a fixed exchange request across two synthetic starting profile sets and measurement noise settings of 3 and 6 millimetres. It recomputes each displayed batch error from the growth model using the corresponding schedule. These four configurations share simulation machinery and are not independent clinical populations.

**Retest fixed schedules** compares the same access and selected exchanges over five further paired batches. Block zero is reserved for the original trial. Blocks 1 through 99 advance both growth and measurement noise seeds by five batch positions per block. Reusing a number repeats those draws. Distinct seeds do not establish statistical independence. Results are conditional on the same synthetic population, queue and growth model. The retest never changes candidate selection. The maximum increases compare each schedule with the interrupted queue. The limit compares the selected schedule with the access schedule.

**What if growth changes?** shows six synthetic scenarios in each fixed schedule retest. After follow-up 1 or 2, the simulated growth process switches to a persistence of −0.8, 0 or 0.8 for the remaining intervals. Persistence is the dimensionless coefficient multiplying the preceding standardized growth deviation. Negative values tend to reverse that deviation. The simulator reuses the same random draws and recalculates any affected readings and outcomes. The forecast model keeps its original assumptions. Each case uses its own follow-up dates.

The table reports each schedule's maximum increase in mean absolute forecast error in millimetres against the interrupted queue in that scenario. The limit instead compares the selected and access schedules directly. The exported `retest.sensitivity` list includes the per-batch comparisons for each scenario. These settings are stress tests with no assigned probabilities.

**Scanner error and growth** crosses the seven growth scenarios with five dimensionless error correlations between visits for the same measurement (0, 0.25, 0.5, 0.75 and 1). Zero uses a fresh measurement error at the second visit. One repeats the first error. Only simulated measurements change with correlation. Both schedules and the forecast's assumed covariance stay fixed. These stress tests do not select a schedule or enter the seven-scenario gap calculation.

The export stores 35 rows under `retest.scannerStress`. Each schedule's score is the largest positive increase in mean absolute forecast error in millimetres versus no exchanges. The limit compares the selected schedule with the access schedule. Rows are scenarios without probability weights. Run `node trial_scanner_test.js` to check the two-visit calculation against the underlying scanner model on a constructed calendar. Run `node trial_retest_test.js` for cases with only first-visit readings at review.

**Individual scanner sensitivity** lists pregnancies whose available report dates changed in either schedule relative to the interrupted queue. Select a case and growth assumption to compare all five scanner settings. The visit counts show the number of available readings at the first and second follow-ups. Each cell shows mean absolute error in millimetres across five batches for no exchanges, the access search and the selected schedule, in that order. The export stores these values in each scanner scenario's `cases` array. An unchanged roster maximum can hide substantial changes in an individual forecast.

The coverage table counts how often each simulated outcome fell within its own forecast's middle 80% interval. The percentage divides the total covered count by all paths across the five batches. The second line gives mean interval width in millimetres, weighted by the number of paths. Each row compares no exchanges, access search and selected schedule in that order. The export stores `interval.paths` and each schedule's `covered` count and `width` for each case and measurement. An observed percentage above 80% can indicate overly wide intervals. These synthetic coverage checks do not establish calibration in clinical use.

**Test wider intervals on another block** uses the selected case, schedule and growth assumption. For each path it records the distance outside the forecast interval, zero for an outcome inside. For each measurement and scanner setting it takes the 80th percentile by nearest rank. The largest of the five values is added to each side of the original interval. This preserves the forecast center and can widen intervals that already exceed 80% coverage.

The table also evaluates each of the five individual expansions against every simulated scanner correlation. **Match each simulated setting** assumes the true correlation is known. Select a fixed correlation to see how a mistaken assumption changes the result. Each detailed cell compares original, shared, individual and balanced fits in that order. Mean miss is the average distance outside the interval over all paths, counting zero inside. The 80% interval score is width plus ten times mean miss, in millimetres. Lower scores favor narrower intervals with smaller misses. Scores do not alter the fitted widths or select a schedule.

**Unknown scanner correlation** uses a single balanced width per measurement. The fitting block supplies the original width and five individual fits. Duplicate widths count once. For each setting, subtract the best candidate's interval score from each candidate's score. Choose the width with the smallest maximum gap across settings, breaking ties toward the narrower width. The fit is frozen before the next block runs. Evaluation recomputes the best score at each setting only to measure the gap. This procedure makes no assumption about the relative frequency of the settings and does not guarantee minimum coverage.

The summary compares each fixed width's largest evaluation gap and lowest coverage. It identifies all simulated correlations with coverage strictly below 80%. The export records candidate fitting scores in `unknown.candidates` on each measurement and evaluation summaries in `comparison`.

#### Explore intermediate access levels

Open [Review access](allocation.html) from the pregnancy timeline to compare the default schedules offline. Set the largest permitted individual interval increase from 0 to 20 percent. The view chooses the highest available access count within that limit. Choose another enabled card to inspect a lower count. Export includes the limit, selected count, the schedule for each available access count and source file digests. The page starts from a saved snapshot. To run the model locally, set extra blood and scan delays from zero to six whole weeks and click Recalculate. A background browser worker rebuilds the queues and searches exchanges. The applied settings identify the displayed results separately from the draft cost. During calculation or after cancellation, export still uses those displayed results. Restore snapshot returns to four extra weeks for blood and two for scans. Changing the limit filters existing results without rerunning the model.

Staffing is modeled as weekly processing capacity. Choose 4–10 scan slots, 1–6 laboratory slots and 0–3 standby slots within a budget of 1–30 fictional credits. Standby cannot exceed laboratory capacity. It replaces paused laboratory service for the two-week interruption. Each scan slot costs two credits. Each laboratory and standby slot costs one credit. Same-week laboratory release before extra delays costs one more credit. Budget is a ceiling. Increasing it alone does not add capacity. Invalid plans leave the previous results available.

Set the one-time scan surge to 0–50 extra requests in hospital week 0–7. The laboratory pause lasts 0–4 weeks and can start in week −4 through 7. Negative weeks precede the opening of the scan queue. The review deadline is week 7 inclusive. Zero requests or zero duration disables that interruption. Both calculation modes keep the entered workload fixed while evaluating plans. Exports store the applied values under `workload`. Loading a ranked plan restores the workload used in the search.

For command-line replay, append extra requests, pause duration, surge week and pause start week after the six reservation arguments. For example, `node allocation_steps.js 4 2 4 1 0 10 50 4 7 0` tests a week-seven surge with a four-week pause starting at week zero. Run `node allocation_workload_test.js` for independent timing checks and `python allocation_workload_test.py` for browser recalculation, budget search, export and reset.

Choose **Search budget** to enumerate the affordable slot combinations for the current budget and delays. This replaces the draft slot counts with the first ranked plan. The minimum budget is ten credits. The search applies the widening limit at submission. It maximizes cases with both results, then minimizes the largest individual widening, maximizes visible scan readings and minimizes spending. Remaining ties use ascending scan, laboratory and standby counts. Widening is relative to each plan before exchanges. Zero widening can occur with no available scans, so check absolute widths and reading counts.

Expand the affordable plans table to compare results. Load copies a row to the draft. Recalculate applies it. Slider changes filter the displayed plan only. Search again to rank all plans under the new limit. The export records both the search limit and the displayed limit. Within one search, plans sharing scan capacity, scan release schedules and the same per-case blood availability at review reuse exchange results. Their costs remain separate. Forecast reuse requires the same case and visible scan release weeks. This assumes blood only affects access. Run `node allocation_budget_test.js` for zero-limit queue replay and `python allocation_budget_test.py` for browser enumeration, sorting, export and draft loading.

**After protecting access** controls the next advance search. Each option first protects minimum joint access and the count always served. The identities can differ. Initial readings first ranks the remaining criteria by initial readings, timely follow-ups and cost. Timely follow-ups first uses timely follow-ups, cost and initial readings. Lowest cost first uses cost, timely follow-ups and initial readings. The comparison table and exported budgetSearch.alternatives show four policy winners by default. The slower forecast priority adds a fifth winner. Only the selected winner exports detailed weekly forecasts. Changing the selector requires another search.

**Lowest worst-case forecast error** is an optional staffing priority in Plan before disruptions. For each affordable plan, compare all 66 fixed queue orders for minimum joint access and number always served. Score every order tied on both criteria using the weekly policy before redistribution. The fixed order breaks ties between eligible weekly decisions. This protects fixed-order access counts. The weekly policy can change individual access. At each timing, score each pregnancy under each growth assumption using the combined late-report and follow-up forecast. Average the absolute errors in millimetres across three measurements and all projected visits for that pregnancy. After protecting fixed-order access, minimize the largest such mean, then the equally weighted mean across the eight pregnancies, 96 timing pairs and 22 settings, then cost. Total joint access and enumeration order resolve remaining ties. The timing grid has no probability weights. This objective gives all three measurements equal weight in millimetres. The search covers only the built-in catalog. The weights are synthetic and have no established clinical meaning. In order labels F means forward roster order and R means reverse. Each group specifies head, abdomen and femur in that sequence, with the first and second visits separated by a slash.

Each ranking row exports longitudinal.maximum, average, comparisons and a limiting witness. The scores list includes both access criteria for every order and longitudinal results for every eligible order. orderSearch records that plan’s initial readings winner and its score. budgetSearch.orderComparison records the previous two-stage choice across staffing plans. The chosen plan is checked against its detailed weekly replay. Run python -B allocation_staffing_test.py to recalculate both scores from the selected plan’s exported trajectories, verify ranking and compare the browser table. In the 16-credit example with no disruption, immediate scan reports and a one-week blood reporting delay, 35 staffing plans and 66 orders per plan each receive 16,896 pregnancy, timing and assumption scores per eligible combination. With no disruption many timing pairs repeat the same observations. Run python -B allocation_staffing_test.py --disrupted to check the 17-request surge and two-week laboratory pause with two-week scan and four-week blood reporting delays.

**Do the gains repeat with new simulated readings?** appears in the forecast priority ranking. Batch 1 selects a staffing plan and order by each method. The previous method fixes each plan’s order by initial readings before comparing staffing. The joint method also evaluates access-tied orders. Both choices and their weekly decisions are held fixed for batches 2 through 5. Each additional batch regenerates the first synthetic example of the original scans per case and uses batch-specific seeds for growth paths and observation noise. The two plans share the same draws within a batch. Changes subtract the previous method from the joint method. Negative values indicate lower simulated error.

This checks sensitivity to repeated draws under the same model. Case profiles, anchors, laboratory outcomes, timing grid and assumptions remain fixed. These batches are not external patient data. Reusing them for subsequent tuning would weaken their value for evaluation. The export under budgetSearch.orderComparison.validation contains the scores, batch numbers, original readings and seed records. The scanner applies its batch offset internally. The growth ensemble receives the batch-specific seed directly. Run python -B allocation_staffing_test.py with and without --disrupted to check both changed and identical plan choices.

**How sensitive are the results to starting measurements and timing?** The group selector compares eight synthetic cases per group using batch 2. The original group is the batch 2 control. The size variation cycles through the 50th, 90th and 10th percentiles at the original weeks. The earlier and later groups repeat that cycle starting in weeks 16 through 19 and 20 through 23 respectively. Each percentile applies separately to all three measurements. These combinations have no assigned population probabilities.

Staffing, hospital timing decisions, blood report outcomes and seed assignments stay fixed. Different follow-up lengths can change which random draws contribute. Through week 40 the four groups have 24, 24, 26 and 18 projected visits respectively. Each case contributes equally to the overall mean regardless of visit count. The comparison therefore cannot isolate developmental timing from follow-up length. Scores measure forecast errors in millimetres, with no inference about diagnosis or treatment. Inspect budgetSearch.orderComparison.validation.groups in the export for individual anchors, readings and errors. Run node allocation_profiles_test.js to check the changed starting measurements and visit weeks against the bundled reference.

**Does a different reading change the forecast?** Under the forecast priority, choose a case and an experiment. This separate diagnostic uses all six initial readings from batch 2 and 1,024 simulated baseline outcomes per case. The forecast is the model mean. Mean absolute error averages the absolute distance from that forecast to each simulated size, in millimetres. No later measurements enter the forecast.

Rotating starting size regenerates the readings and outcomes at the same weeks with matched seeds. The additive model moves forecast and outcome together because the growth increments do not depend on absolute size. Equal errors under this translation provide no evidence for accuracy across different growth patterns. The other six experiments add or subtract three millimetres from one measurement at the second scan, refit the forecast and score it against the unchanged original outcomes. This arbitrary perturbation tests sensitivity only. It neither estimates scanner accuracy nor represents a treatment. Inspect budgetSearch.orderComparison.validation.sensitivity for the values behind the table. The staffing ranking does not use these experiments.

**What if size affects subsequent growth?** Choose the original or rotated profile and an outcome weight. Each row compares forecasts with weights zero, half and full against the same 1,024 outcomes. Weights are dimensionless hypothetical assumptions. Zero reproduces the additive baseline. The table starts from the unperturbed second scan for that profile.

For each measurement, begin at the second reading and carry forward the additive model's increments. At each visit also add the weight times the previous adjusted size minus its previous reference median (the difference in millimetres), multiplied by the fractional change in reference median. For example, a 10 millimetre excess and 20 percent median increase add 1 millimetre at half weight. Forecasts use the baseline mean increments. Each outcome path uses its own simulated increments and adjusted prior size. Only the original model fits the initial scans. The alternative dynamics begin after them. The second reading can carry measurement error into this feedback.

The export under budgetSearch.orderComparison.validation.sensitivity.cases contains sizeModels in original and rotated order. Within each visit and measurement, errors are indexed first by outcome weight and then by forecast weight. The browser test prints an average for the original profiles giving equal weight to each measurement at each visit, so cases with more visits contribute more. Comparing a model to outcomes generated under matching assumptions checks implementation consistency. It cannot select a biological growth law. No staffing choices use this comparison. Run node allocation_size_test.js to check the recurrence and independence of forecasts from check outcomes.

**What if the growth assumption is unknown?** The comparison averages mean absolute errors over measurements and visits within each case, then averages cases equally. The first number is the largest such average over possible outcome weights. The second is maximum regret, the largest excess error relative to the best single forecast weight for the same assignment. Both are in millimetres. Their maximizing assignments can differ. The case row considers three possibilities. Shared assigns the same weight to all eight cases. Mixed allows one weight per case, held fixed for all its visits and measurements. These are finite stress tests with no probability weights.

For mixed outcomes, fix a candidate and a comparator. Each case can maximize their error difference independently. Average those maxima and take the largest result over the three comparators. This preserves a single comparator across cases. Comparing against a different best forecast in every case would answer another question. The export under budgetSearch.orderComparison.validation.sensitivity.robustness lists original then rotated profiles. Each worst or regret entry stores the value and one maximizing assignment in case order. The worlds array and comparator field against use indices 0, 1 and 2 for zero, half and full weight. The comparator is null for absolute error. Tied maxima retain the first encountered assignment. The browser test checks the shortcut by enumerating all 6,561 mixed assignments per profile. The scores do not change staffing or establish which assumptions describe real pregnancies.

**Does half weight hold up on fresh draws?** The half-weight forecast was fixed after examining the original and rotated profiles in batch 2. The separate evaluation uses block 73, batches 1 through 5, with earlier starts for odd batches and later starts for even batches. Each batch regenerates readings and 1,024 baseline paths per case. These 40 case instances reuse eight synthetic templates. Starting weeks and batch vary together, so timing effects cannot be isolated.

For each batch, the same three forecasts are scored under mixed outcome assumptions with no additional shift and with minus or plus three millimetres added to every measurement at the second scan. The unshifted readings already contain simulated noise. The shift changes the fitted forecast and its starting size. Outcome paths and their starting sizes always use the unshifted readings. These hypothetical shared errors have no assigned probability. Case counts include ties at full numerical precision. The test reports how often half weight has the lowest worst error and lowest maximum regret across batches, then counts individual instances with lowest worst error.

The export under budgetSearch.orderComparison.validation.sensitivity.holdout includes the fixed weight, seeds, anchors, original readings, per-visit forecasts, errors and maximizing assignments. This checks sensitivity inside the same synthetic generator. Reusing these results to choose another model would require new evaluation draws. No clinical decisions or staffing rankings depend on this comparison.

**Which individual rankings survive all nine checks?** For each shift, score all 1,024 paired outcomes and separately the first and last 512. Reuse the same forecasts for all three path sets. Within each set, average absolute errors over paths, measurements and visits for each outcome weight before taking the largest of the three averages per forecast. The unique lowest score leads. The same forecast must lead all nine comparisons to receive STABLE. Otherwise the ranking is UNKNOWN and the exported winner is null. Incomplete or nonfinite inputs fail the calculation.

Shift indicates disagreement between unique full-sample leaders across shifts. Path split indicates disagreement between unique leaders within a shift. Tie indicates an exact tie for first place in any comparison. Reasons may overlap. The minimum gap in millimetres is the smallest distance between first and second scores across checks, computed before display rounding. A small positive gap can still yield STABLE. No practical significance threshold is assumed. These overlapping checks cannot estimate a confidence level or establish accuracy.

Within each exported holdout trial, records[].stability.checks lists shifts in order zero, minus three and plus three millimetres. Each row lists all paths, first half and second half. Each values array lists zero, half and full forecast weights in that order, with winner indices starting at zero. Run node allocation_stability_test.js to exercise the decision rule and replay one case from baseline draws.

**Does a shared scan adjustment help?** Block 74 repeats the earlier and later template schedule with fresh draws for a paired experiment. The scanner model predicts each second reading with all three second readings hidden. For each shift, subtract half the mean of the three observed minus predicted readings from each observed value. This fixed heuristic treats part of a shared deviation as possible measurement error. It can suppress true simulated differences. The factor one half is arbitrary and separate from the growth feedback weight.

Both forecasts use the same 1,024 check paths conditioned on the unshifted scans, including the unshifted starting size for outcome feedback. This favors the original fit when no shift is added. Compare each shift separately. No frequency distribution for shifts is assumed. The table averages the worst mean absolute error of the fixed half-weight growth forecast equally across 40 case instances. The stability count compares all three growth weights across the nine checks above. The export under budgetSearch.orderComparison.validation.sensitivity.holdout.offsetStudy includes predictions, adjusted readings, scores, seeds and ranking checks. The experiment does not change other forecasts, staffing or clinical decisions. Run node allocation_stability_test.js to replay one case against the original path generator.

**Does agreement across measurements help?** Block 75 repeats the paired comparison on fresh simulated draws. The adaptive experiment uses only the three predicted and observed second readings. When all differences have the same strict sign, subtract half the signed difference closest to zero from every reading. Mixed signs or an exact match leave the scan unchanged. For example, positive differences of 2, 4 and 10 millimetres give a correction of 1 millimetre. This agreement rule cannot distinguish shared measurement error from growth.

Compare original, fixed and adaptive methods within block 75 because block 74 uses different draws. The summary averages each case's worst mean absolute error over the three growth assumptions for the half-weight forecast. Improvement and worsening counts compare unrounded adaptive and original errors. Stable rankings use all nine checks. The simulated outcomes remain conditioned on the unshifted scan, which favors the original method in the absence of an added shift. No shift frequencies or clinical thresholds are assumed.

The export under budgetSearch.orderComparison.validation.sensitivity.holdout.adaptiveStudy contains the reported scores, pre-scan forecasts, seeds, shift-specific corrections and case rankings. Within each scan, original, candidate and adaptive refer to the unmodified, fixed and adaptive fits. The rule field contains the adaptive correction and adjusted readings in millimetres. Neither adjustment changes default forecasts or staffing.

**How much does a wider range buy?** Block 76 repeats the five-batch schedule with 40 synthetic case instances. For each measurement and visit, take the scanner model’s central 80% interval for simulated size under the original, fixed and adaptive fits. The combined interval spans the smallest lower bound and largest upper bound. It has no assigned probability level. This experiment uses additive growth only. It does not test the other growth weights or predict noisy future readings.

For each added shift, check both intervals against the same 1,024 additive outcomes generated from the unshifted original fit. That construction favors the original method without an added shift. Coverage counts values on either endpoint as inside. The 80% interval score adds ten times the mean distance outside the bounds to the width, in millimetres. Lower scores are better. A wider interval can improve coverage automatically, so read the score and width alongside coverage. Average each quantity within each case over visits and measurements, then equally across cases. Minimum coverage is the lowest case average. These are marginal comparisons, with no guarantee that a whole trajectory stays inside.

The export under budgetSearch.orderComparison.validation.sensitivity.holdout.rangeStudy includes bounds in original, fixed and adaptive order, case inputs, seed records and per-measurement results. Run node allocation_stability_test.js to replay the three fits at each shift and check hit counts and penalties for one case. No forecast or staffing defaults change.

**Does the entire projected path fit?** In block 76, a path succeeds only if every size at every projected visit lies inside its interval, including endpoints. Keep the same draw index across measurements and weeks. The original and combined ranges are evaluated again with this stricter criterion. The summary weights cases equally.

For each case and shift, generate 1,024 calibration paths from the additive model fitted to visible readings. For each path take the largest absolute distance from a combined interval midpoint divided by its half-width across all visits and sizes. Both quantities are in millimetres. Use the 820th smallest ratio (round up 80% of 1,025), floored at one, as a dimensionless multiplier on every combined half-width. The exported trajectory field under each rangeStudy scan contains the multiplier, rank, calibration count n, evaluation count m, mean expanded width in millimetres and three whole-path hit counts. Original and combined endpoints are in the scan rows.

The 1,024 evaluation paths use a separate random sequence and the unshifted original fit. Block 76 was previously inspected for marginal coverage. This diagnostic reuses those cases. The 80% target offers no guarantee under shifted readings or for real pregnancies. UNKNOWN flags insufficient calibration rank, unequal path counts or invalid numerical bounds in the path comparison. Run node allocation_stability_test.js to check paired indices, endpoint inclusion, calibration isolation and direct replay.

**What if the scan shift is unknown?** Block 77 evaluates 40 fresh synthetic case instances at added shifts of minus three, minus one and a half, zero, plus one and a half and plus three millimetres. For each observed second scan, compute the combined bounds once. Fit calibration paths using the observed scan and two alternative readings obtained by subtracting or adding three millimetres to all three sizes. Use matched random draws across fits. The standard method uses only the visible fit. The shift-aware method keeps the largest of the three case-specific expansion factors, with no knowledge of the actual shift. The midpoint stays fixed. No additional widening limit is assumed.

The two methods share 1,024 evaluation paths from the unshifted additive model per case. All five shifts reuse those paths. Average coverage and width equally across cases. Reaching 80% means at least 820 complete evaluation paths fit for that case. The two intermediate shifts are absent from the correction grid. These finite checks establish no coverage guarantee under other shifts or growth models. Wider bands necessarily preserve prior hits. Check the width cost before interpreting coverage gains.

The export under budgetSearch.orderComparison.validation.sensitivity.holdout.shiftStudy contains the ordered adjustments and the fitted scales in each scan’s trajectory.robust object. A missing alternative yields UNKNOWN. Run node allocation_stability_test.js for a direct replay and python -B allocation_staffing_test.py with and without --disrupted for the browser tables.

**Can the lower and upper bounds expand differently?** Compare the previous block 77 and fresh block 78 separately. Both use the same three calibration corrections per observed scan and five evaluation shifts. For each case and shift, start with the symmetric expansion. Test twelve additional splits using offsets from minus 0.30 to plus 0.30 in steps of 0.05, excluding zero. The lower side receives weight one plus the offset, the upper side one minus the offset. These weights are dimensionless.

For each calibration path, divide each signed distance from a combined interval midpoint by that interval's half-width and the weight on the corresponding side. Take the maximum across measurements and visits. Choose the largest of the three correction-specific 820th ordered values. Multiply by each side's weight and floor each resulting multiplier at one. Retain a split only if its total width is strictly smaller and it includes at least 820 entire calibration paths in each correction scenario. Equal widths keep the earlier choice, starting with the symmetric range. The search uses calibration data for selection, so the nominal rank gives no guarantee on new paths.

The evaluation counts cases crossing the 80% threshold in either direction against symmetric calibration. All five shifts reuse the same 40 case instances per block. In the export, shiftStudy and asymmetricStudy contain blocks 77 and 78 respectively. Each scan's trajectory.asymmetric stores lower and upper half-width multipliers, mean width in millimetres and whole-path hits. The original midpoint is the center of each combined interval before expansion. This experiment changes no default forecasts or staffing. Run node allocation_stability_test.js to check the bounds directly and replay the comparison with different evaluation paths.

**Does a calibration buffer protect individual cases?** Block 79 compares three methods on fresh synthetic draws. The buffered method uses the same thirteen splits and the same three correction scenarios as the previous search. Before comparing widths, require each candidate to include at least 872 out of 1,024 calibration paths in every correction scenario for that case. This rank rounds up 85% of 1,025. The five percentage point buffer is an experimental choice. The evaluation threshold remains 820 out of 1,024 separate paths.

The selector switches between symmetric and previous split comparisons using the same 40 case instances. A recovery crosses the evaluation threshold from below. A loss crosses it from above or at the threshold. The final column reports the lowest individual whole-path coverage. Shifts reuse paths within each case. These checks cannot establish a population guarantee. No default forecast changes.

In the export under budgetSearch.orderComparison.validation.sensitivity.holdout.bufferStudy, each scan's trajectory.buffered stores the two multipliers, required rank, three calibration counts in correction order, mean width in millimetres and evaluation hits. UNKNOWN means the requested calibration count could not be supported. Run node allocation_stability_test.js to replay one case across all five shifts, compare widths against the candidate grid and replace evaluation paths to check isolation.

**[Does buffered coverage replicate?](allocation_replication.html)** The separate offline report tests the unchanged calibration rule in seed blocks 80 through 82. The 120 simulated instances reuse eight case templates. Each instance uses the same evaluation paths across thirteen second-scan perturbations. The three shifts in a row apply to head circumference, abdominal circumference and femur length respectively, in millimetres. Five shared shifts repeat the previous grid, two shared shifts exceed it and six patterns vary by measurement. Calibration still considers only shared corrections of zero and plus or minus three millimetres. These are mathematical stress tests with no assigned population probability.

Run node allocation_replication.js to regenerate allocation_replication.json, then python -B allocation_replication_report.py to check recorded source hashes and render the standalone report. Run node allocation_replication_test.js to replay one instance per block and python -B allocation_replication_test.py to check all report rows using Playwright and Edge. Regeneration replaces the local snapshot. Source hashes bind the loaded simulation files and reference table. The report renderer and runtime are separate dependencies. Distinct seeds do not demonstrate statistical independence or external validation. The main interactive page does not run this replication automatically.

**[Can the visible scan flag lost coverage?](allocation_abstain.html)** Blocks 83 and 84 reuse eight fictional templates across 80 case instances. Each instance receives ten perturbations to the second scan. The screen takes the absolute value of the median signed difference between observed and predicted readings in millimetres. The original threshold of three millimetres was fixed before evaluation. Scores above it return UNKNOWN. Missing or nonfinite readings also return UNKNOWN. UNFLAGGED carries no assurance of accuracy.

Failure means fewer than 820 of the 1,024 simulated trajectories fit the buffered bounds. This retrospective label uses outcomes from the original unshifted fit. The screen sees only predictions made before the second scan and the three observed readings. The interactive slider explores alternative thresholds on the same cases. Selecting a threshold this way requires fresh evaluation. The patterns share cases and outcomes and have no assigned prevalence. This screen does not control forecasts, staffing or care.

Run node allocation_abstain.js to regenerate the results and recorded source hashes, then python -B allocation_abstain_report.py to rebuild the standalone page. These commands replace the local snapshots. Run node allocation_abstain_test.js to replay one slot per batch and python -B allocation_abstain_test.py to check all rows and threshold controls in Edge using Playwright.

**[Does a repeat reading catch missed failures?](allocation_repeat.html)** Blocks 85 and 86 repeat the fixed three-millimetre screen on 80 case instances across seven shared measurement shifts. The original screen compares the second reading with its prediction from the earlier scan. The repeat experiments compare it with a second simulated reading at the same visit on the same growth path. That reading comes from a different synthetic noise stream. Only its second visit enters the comparison.

When both readings receive the same added shift, subtraction cancels that shift. A warning based solely on their difference cannot detect it. The separate-shift comparison assumes the added shift affects only the original reading. Both experiments preserve the original forecast, evaluation paths and failure labels. The repeat consumes no modeled capacity and does not update the forecast. This isolates the warning mechanism and cannot establish a clinical or operational benefit.

Run node allocation_repeat.js then python -B allocation_repeat_report.py to replace the local data snapshot and standalone report. The renderer checks recorded simulation source hashes. Run node allocation_repeat_test.js to reconstruct both noise streams and python -B allocation_repeat_test.py to verify the tables in Edge through Playwright. The main simulator remains unchanged.

**[What does a repeat scan buy?](allocation_capacity.html)** Seed blocks 87 and 88 supply ten batches of eight synthetic cases. Each batch has its own allowance of zero to eight same-visit repeats. Each repeat consumes one slot for three readings. Slots expire after the batch. This represents capacity only. It omits staff time, delay, monetary costs and displacement of other work.

The earlier forecast screen retains all existing UNKNOWN warnings. Only unflagged cases can receive a repeat. Choose original case order or descending magnitude of the median signed difference, breaking ties by case order. A repeat adds a warning if the absolute median signed difference between the two scans exceeds three millimetres. The separate and shared shift experiments use identical selections. The simulator generates paired observations in advance, but allocation reads only visible predictions and measurements. The extra scan changes warnings only. Failure means fewer than 820 of 1,024 buffered trajectories fit. Outcomes are synthetic and reused across budgets, shifts and priorities. No clinical or staffing recommendations follow.

Run node allocation_capacity.js then python -B allocation_capacity_report.py to regenerate the data snapshot and standalone page. Run node allocation_capacity_test.js for input isolation and budget checks and python -B allocation_capacity_test.py for independent count reconstruction and browser tests. The data export records selected slot indices starting at zero within each batch, in allocation order.

**[Who waits for a scan?](allocation_queue.html)** The queue reuses the capacity experiment snapshot in block and batch order as ten consecutive synthetic arrival days. Each day brings eight already observed cases plus a configurable number of unrelated requests. Day five adds a one-day surge. Other requests carry forward in arrival order and the queue drains after day ten. The eight initial observations have already occurred and consume no slots here.

Compare no repeats, spare slots, repeats first and adaptive scheduling. One repeat consumes one scan slot on its arrival day. Unserved repeats expire that evening. A result arriving through the end of the following day can add a warning. A late result still costs a slot. The fixed review deadline and timing are hypothetical. The simulator compares each competing request's completion day with its no-repeat counterpart. Total extra waiting days equal the sum of daily backlogs minus that same sum without repeats. The longest added wait is in days. Late repeat reports and unserved requests are distinct.

Adaptive scheduling skips repeats expected to report after review. The extra wait limit ranges from zero to five days and defaults to one. Each other request's deadline is its completion day without repeats plus the limit. The scheduler checks the accumulated slots available through every deadline for outstanding requests including scheduled future arrivals. It admits the most repeats possible today assuming no further repeats, then recalculates daily. Constant demand and the day-five surge are known in advance. Scheduled reductions apply on even days through day ten. Equipment closure takes precedence over staffing. After the arrival period, ordinary capacity resumes once the closure ends.

The notice selector controls two deterministic stress events. A planned closure enters the calendar in advance. A surprise closure becomes known on its first morning, including its duration. Before then the scheduler uses the calendar and comparison deadlines without that closure. An unexpected report delay is learned after booking and affects repeats performed on one selected day. Actual waiting time always compares with the same realized disruptions and no repeats. A surprise can make an existing deadline infeasible. The scheduler stops admitting repeats while that condition persists and the page counts actual violations. The limit applies to additional days per request, not total waiting time. No probabilities are assigned to these events.

The default has no disruptions. To reproduce the notice comparison, reset, remove one staffed slot on even days, close for two days starting on day five and add two report days to scans taken on day four. Toggle notice while inspecting Adaptive. The test suite compares 11,520 constant-capacity and 12,960 disrupted daily decisions against separate scheduling replays.

**Backup during closures** assumes a separately staffed scanner that can serve only competing requests during primary equipment downtime. One slot serves one request. The selected number of slots is available on each closure day, even after day ten if the closure extends past arrivals. Unused capacity expires daily and includes closed days after the queue drains. No backup slots are charged outside a closure. Staffing reductions affect the primary scanner only. The model omits monetary prices and assumes equal-duration scans.

The reserve table replays Adaptive with zero through twelve daily backup slots and every possible closure start from day one through ten. Each row uses a fixed commitment. Each worst value is calculated separately and may come from a different start. The smallest level with zero wait-limit violations is reported only for the selected demand, reporting and closure assumptions. The sweep does not change the scheduler's knowledge of a surprise. Compare added waits against no repeats at the same backup level. Absolute waiting days sum completion day minus arrival day across competing requests. For the two-day surprise example, four daily backup slots avoid violations for all ten starts, but the unexpected report delay still affects previously booked repeats.

**Backup availability** uses four controls. Startup consumes the first selected number of closure days, even with advance notice. A backup equipment failure starts on a selected day relative to the primary closure. Its duration overlaps startup and ends at the closure boundary for accounting purposes. When both machines are offline, no competing requests are served. On operational days, the staffed slot cap limits the committed daily backup. The backup calendar is disclosed with the primary closure. The simulation does not assign event probabilities.

The daily backup ledger counts all closure days, including any after the queue drains. Attribute a lost slot once in order of startup, equipment then staffing. The equipment state is shown even when startup accounts for all lost slots. Committed slots equal these three losses plus used and idle slots. Idle means available but unfilled. The comparison reports no feasible level if none of the thirteen tested commitments prevents all wait-limit violations.

In the two-day surprise example, a one-day activation delay or a three-slot staffing cap makes every tested commitment insufficient across the ten starts. A backup failure confined to closure day two raises the smallest successful commitment to twelve slots. These are deterministic stress results under the example inputs. Run node allocation_queue_test.js and python -B allocation_queue_test.py for the service-calendar replay and browser controls.

**Partner hospital sharing** replays the selected schedule with its local repeat bookings fixed. The partner serves its scheduled arrivals and backlog first in arrival order. On each primary closure day the local queue uses available backup slots first. Remaining requests are considered in queue order for a partner scan exactly one travel interval later. Each accepted request consumes one departure allowance and one otherwise idle partner slot on arrival. A transfer is eligible only if it finishes strictly earlier than the projected local service day assuming no subsequent repeats. Requests already projected to finish by that day stay local. The comparison includes indirect savings for local requests that advance in the queue.

The two-day surprise example uses six partner slots per day, four partner requests per day, one day of travel and a two-transfer daily cap. Four transfers reduce aggregate waiting from 108 to 82 request-days. A four-day journey removes this advantage. These synthetic scheduling results assume exact travel time, advance knowledge of partner demand and no transport cost beyond the departure cap. The comparison does not model individual travel eligibility, clinical outcomes or patient routing. The reserve sweep and original queue ledger remain local-only. The calendar tests cover 9,720 partner scenarios and verify service counts against the partner operating alone.

**Three-hospital network** adds East alongside West, which inherits the single partner controls. Each site offers only slots left after its scheduled local work. The origin considers eligible requests in queue order on primary closure days. It chooses the earliest offered arrival, breaks ties by remaining slots and then favors West. The two sites share one daily departure cap. Transfers must beat the earliest local completion estimate assuming no later repeat bookings. The single-partner comparison, local queue and reserve sweep remain separate.

Select “Try a disrupted network” to replay eight transfers. The origin books against scheduled travel and partner availability, then freezes assignments. Four scenarios test expected travel, extra travel alone and extra travel with a one-day capacity loss at either destination. Each partner clears its own workload first, including backlog, then takes arrived transfers in booking order. Late transfers lose their original appointment and wait for spare capacity. These are deterministic stress tests with no assigned probabilities. There is no return journey, diversion or actual exchange of hospital data.

Net waiting days saved compares every origin request against local service alone. Negative individual savings indicate a longer wait. In the example the West disruption saves 26 days overall while six requests finish later. Run node allocation_network_test.js to check 5,832 settings and four replays per setting. Rebuild the standalone page using python -B allocation_queue_report.py and test with python -B allocation_queue_test.py.

**Guarded transfer comparison** tests both partners before each booking. It uses the declared travel delay and one-day capacity losses as hypothetical stresses. It never receives the realized scenario. A booking must beat the earliest local completion estimate under expected travel. Its worst projected completion across the four displayed scenarios must also stay within the selected zero-to-five-day allowance relative to that estimate. Local estimates use the remaining queue position with no future repeats. The transfer allowance is separate from the local adaptive scheduling limit.

The guard reserves partner capacity for earlier bookings in each stress calendar. It chooses the eligible partner with the earliest worst finish, breaking ties by expected arrival, remaining offer count and West. A deferred request stays in the queue and may be reconsidered on another closure day. The check relies on a common delay across transfers and fixed travel time per destination, so later departures cannot overtake earlier ones. It provides no guarantee for other disruptions. This greedy comparison does not optimize total network savings.

Select Try a disrupted network, then Guarded. In the example, zero extra days permits two transfers, saving at least nine request-days with no later service across the four scenarios. The original eight transfers save at least 26 request-days but delay up to six requests. The policy table compares both schedules with local-only service. Run node allocation_network_test.js and python -B allocation_queue_test.py for the scheduling and browser checks.

**Offline schedule search** uses the frozen local service calendar. Select Try a schedule with competing destinations to compare the guarded dispatcher with daily West and East departure limits. The two limits sum to at most the shared departure cap. Individual bookings still pass the guarded checks. The objective maximizes the minimum request-days saved across four disruption scenarios. Ties favor fewer delayed requests in the worst scenario, smaller maximum individual delay, higher expected-scenario savings and then fewer transfers. The original guarded plan remains eligible.

For each closure day the search extends each retained schedule with every pair of nonnegative integer limits. Unspecified days use the guarded dispatcher. Identical booking histories through that day leave the same queues and are merged. When more than sixteen distinct histories remain, the sixteen highest scoring schedules continue. The page reports when this truncation occurs. Results then describe the best schedule found. Even an exhaustive quota search covers only the fixed dispatcher and displayed scenarios. Full schedule access makes this a retrospective planning comparison.

In the competing destinations example, a one-per-partner limit on day five raises the minimum savings from 13 to 17 request-days with zero extra individual delay. The previous disruption example retains the guarded choice at zero delay. Run node allocation_network_test.js to compare the primary objective with exhaustive enumeration on 72 small schedules. Rebuild with python -B allocation_queue_report.py and run python -B allocation_queue_test.py to check the browser controls.

Day by day freezes each closure day's transfers before the next local arrivals are visible. It tests every permitted West and East quota pair with the guarded dispatcher and the same scoring order as schedule search. It assumes published partner calendars and known staffing capacity, including future outages in that calendar. Local arrivals and repeat service are visible through today only. Upstream repeat scheduling may itself use forecasts. Projections drain existing work without further local arrivals or repeats. Final replay checks that every booking matches its commitment. The implementation rejects projections beyond 1,000 days.

In the schedule search example, the daily policy books three transfers and saves 13 aggregate request-days in its least favorable replay. Full schedule search books four and saves 17. This illustrates the gap under those assumptions. Run node allocation_network_test.js to compare decisions with and without 12 additional day-five arrivals across 216 paired settings, including 38 with transfers. These synthetic results measure queue timing only.

Choose **Try learning from the last shift** to compare adaptive repeat booking under four staffing forecasts. Announced staffing uses the actual scheduled losses. Assume full shifts uses nominal capacity for future ordinary shifts. Last observed even shift starts at nominal capacity and carries forward the most recent ordinary even shift's capacity, including today's once observed. Closure backup never counts as a sample. Average observed even shifts rounds the mean of the same eligible observations to the nearest slot, with ties up. All four know scheduled arrivals. Closure and report notice remain separate controls.

Each decision recalculates the no-repeat reference deadlines and projected service slots using the same forecast. Final wait breaches compare against actual service without repeats. The selected forecast feeds the adaptive plan, backup sweep and transfer comparison. Dispatch has its own notice setting. The example with two slots lost reduces breaches from six to zero while booking four repeats instead of six. Losing all five slots still leaves five breaches with the last-shift rule. The default repeats one loss value. Select **Try alternating shortages** to adjust days 2, 4, 6, 8 and 10 individually. The five values override the single loss setting. Losses cannot reduce usable capacity below zero. Run node allocation_queue_test.js for independent calendar replay.

Forecast error sums absolute differences in slots one day ahead across ordinary even shifts only. It excludes closure days. The queue test enumerates 243 patterns of zero, two or five lost slots twice, with no closure and with an unexpected three-day closure starting on day three. These are equally weighted stress cases, including duplicates where closure masks a loss. Across 486 runs per policy, averaging booked 2,617 repeats with 1,785 requests over the wait limit. Using the last observation booked 2,929 with 2,270 over the limit. Announced staffing still had 109 breaches because closure notice is independent. These totals describe synthetic schedules only.

Select **All staffing scenarios** under Repeat planner staffing forecast to compare a fifth strategy. At each eligible decision it combines full capacity, two fewer slots (floored at zero) and zero capacity independently for each remaining ordinary even shift. Duplicate levels collapse. The planner uses observed slots through today, scheduled arrivals and the current closure notice. It recomputes the no-repeat reference calendar for each combination and limits today's repeats to the smallest allowance, assuming no further repeats. It repeats the calculation tomorrow. A negative allowance means even zero new repeats cannot meet every projected deadline for outstanding jobs. The table counts those calendars separately and includes them in the zero allowance bin. No probabilities or single forecast error are assigned.

For the alternating example, 127 of the initial 243 calendars allow just one repeat, so the planner accepts one on day one. Across the 486 stress runs above it booked 1,437 repeats with zero observed breaches. Averaging booked 1,180 more repeats. The independent replay in allocation_queue_test.js checks the full allowance distribution for 484 distinct observed histories without closure under each notice setting. The closure runs check realized waits and consistency across identical histories. Results do not guarantee protection from an unexpected closure or unmodeled capacity.

Choose **Try an unexpected three-day closure** for the sixth strategy, **Staffing and closure scenarios**. Before an unexpected closure it considers no closure plus every remaining start through day ten. The configured duration and relative backup schedule are known, including activation, staffing and failure days. The backup calendar moves with each hypothetical start, including service beyond day ten. Once a closure begins, or when announced in advance, only its known calendar applies. A zero duration disables closure scenarios.

The example tests 756 calendars on day one. Booking one repeat instead of two keeps all eight repeats over the run and avoids a wait-limit breach. One backup slot per closure day restores both initial bookings. The queue test independently replays 5,940 first-day calendars across six settings. It also crosses 243 staffing patterns with nine unexpected three-day closure starts and checks that decisions before the earlier closure agree for adjacent start dates. With a two-day added wait limit, the joint planner recorded 10,509 repeats without backup and 12,480 with one daily backup slot, with zero observed breaches in either set of 2,187 runs. The staffing-only planner recorded 15,759 and 15,993 repeats with 7,734 and 5,997 requests over the limit respectively. These scenario totals include repeated physical calendars when closures mask staffing differences. They carry no prevalence or clinical interpretation.

Choose **Try eight recovery paths** under Recovery uncertainty to inspect each fictional case on the selected arrival day. This separate experiment always uses adaptive repeats and surprise notice. Before closure, the planner combines staffing scenarios with no closure or any remaining start through day ten, durations of one to four days and either the configured backup profile or complete backup loss. Identical backup profiles for a given duration collapse in planning. Repeat booking stops while closed. Once reopened, the planner assumes no second closure.

The eight realized paths hold the selected start day fixed and cross four durations with both backup states, retaining both labels even when capacities coincide. The engine checks identical pre-closure allowances and booking counts. Cases are matched by day and slot within one synthetic cohort. The example evaluates 6,183 day-one calendars. All eight paths book nine repeats overall, but the sixth and eighth day-five cases receive repeats only for closures lasting one or two days. Reports count as timely through the end of the next day. A new warning means the synthetic screening rule changed to UNKNOWN. Counts carry no probability or clinical interpretation. The recovery experiment runs separately from transfer routing.

Under **Growth projections by report availability**, select a case and review offset from zero to six queue days. The eight paths share synthetic readings and differ in access. The original scanner forecast uses the earlier scan and observed second scan. Once a repeat report arrives, a second fit replaces the second scan with the repeat at the same pregnancy week. No averaging or independent evidence gain is assumed. The table displays both fits in millimetres. The repeat alternative stays UNKNOWN on pending and unbooked paths. This is a sensitivity comparison. Its interval does not include uncertainty about which reading is better. The original queue review remains fixed at the next day.

The page builder runs allocation_recovery.js to regenerate earlier readings from the scanner study and match seeds, original observations and both repeat conditions against the capacity snapshot. The offline file contains all synthetic alternatives. Release gates govern display only. Run node allocation_recovery_test.js after rebuilding to inspect embedded projection pairs and test that unavailable alternatives are never read by the review function. Run python -B allocation_queue_test.py for the interactive delay example.

**Next visit · matched pregnancy weeks** follows the selected recovery path to one additional synthetic scan. The generator verifies that the third simulated size vector matches the scanner study outcome on path zero. It adds fresh reading error with the cohort generator using a separate deterministic stream (case index plus 16). The fit assigns scanner 2 to this visit. The next scan is assumed to occur on schedule, outside the initial queue. The same next reading is used across repeat alternatives and disruption paths for a given case. This experiment changes observation access, not the underlying growth path.

The later review uses its own clock, zero to six days after that scan. Earlier repeat reports are checked again at this later cutoff. Missing or pending next reports leave the original forecast visible with UNKNOWN in the updated column. After release, the table compares the same measurement and target pregnancy week across fits. Negative width changes mean narrower model intervals. In the current snapshot all 3,108 matched original-fit measurement comparisons narrowed. These include repeated cases across injected shifts. Width alone cannot establish accuracy or coverage. Run node allocation_recovery_test.js and python -B allocation_queue_test.py after the page build.

**Withheld synthetic outcomes** scores the same future measurement before and after the third scan. The builder finishes both fits before allocation_recovery_scores.js regenerates the later sizes from simulation path zero. The score table excludes the third scan itself and groups subsequent outcomes by injected shift, reading choice, pregnancy week and measurement. Only grouped scores are embedded alongside forecasts. The table assumes all reports are available for all 80 cases. Booking and delay settings affect the individual view separately.

Each shift and reading choice yields 444 paired measurements across repeated visits. With no added shift and original readings, mean absolute error fell from 9.55 to 7.14 millimetres, while the central 80% interval covered 349 then 344 measurements. Error increased in 157 pairs. The interval score equals width plus ten times the distance beyond the nearer endpoint for misses. Lower scores are better. Cases recur across shifts and reading choices. The outcomes and forecasts share model assumptions, so these results cannot validate clinical accuracy. The recovery test recomputes all 567 grouped summaries from the growth generator and embedded forecasts.

**Interval calibration** compares a width adjustment with the unchanged scanner forecast for the first target after scan three. This separate experiment assumes full reporting and uses original readings. For each measurement it sorts absolute prediction errors divided by the corresponding interval radius on 160 unshifted synthetic cases (blocks 89–92). The multiplier is the 129th ratio, rounding 0.8 times 161 up. Each multiplier is fixed before scoring 160 separate cases (blocks 93–96) under three second-scan shifts. Shifts reuse the same cases.

At zero shift, coverage moved from 383 to 392 of 480 measurements against a target of 384. Mean interval scores worsened for all three measurements. Across the nine measurement and shift combinations, only three scores improved. The adjustment remains experimental. No individual forecasts changed. The generator family and case templates are shared, so separate seeds do not establish generalization to real patients. Run node allocation_interval_calibration_test.js after rebuilding to check seed separation, ranks, coverage, widths and interval scores against the embedded table.

**Calibration stress test** reserves blocks 97–99 for 120 additional cases. It compares unchanged widths with the per-measurement rule, a halfway adjustment toward the original width and a pooled multiplier (385th smallest of 480 training ratios). All rules use blocks 89–92 only. The test shift control affects scan two. The error control doubles each scan-three reading's deviation from its simulated size while the fitted model retains its original noise setting. Cases and targets are paired across these changes.

At original noise the unchanged intervals had the lowest mean interval score for all three shifts. At doubled noise the pooled rule scored lowest for all three shifts but still covered only 247 of 360 measurements at zero shift, below the 288 target. This is a sensitivity analysis on the same generator family. No rule was promoted. Run node allocation_interval_calibration_test.js after rebuilding for comparison against embedded scores, including checks for seed reuse across the calibration and two evaluation cohorts.

**Learning from earlier repeat scans** replays the same stress cases in block, batch and case order. A second reading of scan three uses new draws from the same deterministic error generator. Every eighth, every fourth or every case contributes a pair only after its own forecast. All three measurements contribute squared differences divided by twice their nominal noise variance. The mean of those values over earlier pairs estimates a dimensionless variance ratio. Before the first pair the original width is used.

For ratios above one, the experiment adds the estimated excess reading variance times the sum of squared forecast sensitivities to the forecast variance. Sensitivities use one-millimetre perturbations of the third scan and are reused across cases with the same profile and slot because this fixed-covariance forecast is affine. The mean stays unchanged. The method assumes independent reading errors with a common variance ratio. Shared bias can cancel. This experiment assumes immediate paired reports and does not charge repeats to the access queue. The extra scan count includes a repeat on the last case, which can only inform later cases.

At zero systematic shift and doubled third-scan error, repeating every eighth case raised coverage from 238 to 284 of 360 measurements and lowered mean interval score from 29.15 to 27.98 millimetres. At original noise its score rose from 22.25 to 22.27. This exploratory comparison reuses the 120 stress cases. It has no independent confirmation or clinical validation.

**Try delayed repeats under pressure** connects the 120-case measurement experiment to the selected local schedule before transfers. Twelve additional cases arrive per day with initial readings already available. Requests expire that day. No learning scan can use closure backup. Existing repeat bookings are fixed. Spare uses only idle primary slots after competing requests. Priority uses remaining primary slots before competing requests, which drain in arrival order. The table counts displaced requests and total additional waiting days relative to the same plan without learning scans. The wait limit used for the original adaptive schedule is not enforced on the priority experiment.

A same-day repeat informs subsequent cases only. Delayed reports enter at the beginning of their release day. The scored forecasts remain frozen. The offline page embeds synthetic reading pairs and absolute errors for replay. The estimator accesses pairs only after release and scoring uses error magnitudes after forecasting. The experiment assumes a fixed order and independent reading errors. In the example every eighth priority repeat uses 15 slots, with 12 reports visible before the final case, 280 of 360 measurements covered and 107 added waiting days across 47 requests. The same cadence without delay covers 284. No spare slots are available in this example.

Run node allocation_learning_queue_test.js after the page build. It checks slot and waiting-day accounting over 864 schedules, compares unconstrained replay against the 24 earlier summaries and guards unreleased readings and scoring errors. Run python -B allocation_queue_test.py for browser controls.

The **Wait limit** rows are an offline comparison using the full realized service calendar, future arrivals and report delays. The planner preserves existing repeat bookings and computes a deadline for each competing request from its no-repeat completion day plus the selected adaptive extra wait limit. If the frozen plan already exceeds the limit, its completion day becomes the latest allowed date for that request. Existing breaches remain visible. Each day the algorithm tries the largest number of learning repeats that leaves enough future slots for every remaining request, with no further learning repeats assumed. It skips repeats whose reports cannot reach another case before the experiment ends. This greedy choice does not optimize coverage or interval score.

For every eighth case in the pressure example with a one-day limit, five repeats are booked. Added waiting falls from 107 to 47 request-days compared with priority, and the longest added wait is one day. Coverage rises from 280 to 284 of 360 but the mean interval score worsens from 28.21 to 28.39 millimetres. The learning queue test enumerates admission counts and replays from day zero across 1,296 schedules, including 192 with pre-existing breaches.

The **Online** rows use counts through today to forecast the remaining ten-day arrival window. Rounded daily averages supply future competing demand and existing repeat reservations. Tomorrow alone can add four requests or lose half the nominal slots (remaining capacity rounds down), independently. Beyond day ten the model assumes nominal capacity and no new arrivals. Each branch reconstructs no-repeat deadlines and the fixed schedule, then checks pending and future requests with prior learning commitments. The minimum allowance across branches limits today's bookings. Eligibility uses announced lag. Actual release controls when a reading contributes. Today's upstream reservations can reflect advance knowledge, so only the learning decision has this restricted information boundary.

In the pressure example every eighth online request yields two bookings and 20 added waiting days, with 277 of 360 measurements covered. Setting a three-day closure starting day three causes two requests to exceed the one-day limit. The four projections do not cover a complete closure. The learning queue test checks 324 paired histories for unchanged early bookings and independently enumerates 360 forecast branches. The browser displays planned allowances and realized breaches separately.

Select **Try a surprise closure during learning** to compare the Protected rows with Online. Before the first observed closure, Protected adds every remaining start through day ten and each duration from one day through the selected maximum. For each event it tests zero and nominal backup slots, collapsing duplicate zero levels. It crosses those possibilities with the four online demand and capacity branches. A closed day uses backup only for competing work, including any closure tail after day ten. The earliest daily decision tests 148 branches at zero backup with a four-day maximum. After the first closure, the strategy assumes no recurrence. Learning bookings remain disabled while closed. Unmodeled changes in demand, reservations or staffing can still defeat protection.

In the example the online policy books two repeats before the closure and the protected policy books two after reopening. The latter reduces breaches from two to zero while coverage falls from 277 to 250 of 360 measurements. The learning queue test compares requesting every eighth repeat across 432 scenarios with three demand levels, two limits, two backup levels, nine start days and four durations. Online booked 2,589 scans with 17,875 additional waiting days and 662 breaches. Protected booked 1,718 with 4,803 additional waiting days and zero observed breaches. These are totals across stress settings, not estimated rates. The same test independently enumerates 2,880 closure branches.

**Try two closures and falling demand** starts from the no-repeat calendar, then applies a second complete outage and a change to demand from day six. Overlaps use zero capacity. Service beyond the initial plan retains any remaining backup calendar. The renewed rule checks one possible future closure again each day after reopening. It does not enumerate all pairs of future closures together. The idle sampling variant fills earlier missed sampling targets with different cases using only unused primary slots on later days. Original bookings and competing service dates stay fixed. This changes the sample composition and cannot recover an earlier case's missing observation.

The learning queue test separately replays 432 two-closure scenarios across demand levels, changes, starts and durations. Single-closure protection booked 2,306 scans with 632 requests over the one-day limit. Renewing booked 1,511 with zero observed breaches. Idle sampling recovered 454 scans while preserving competing service dates, but the number of covered measurements fell from 117,940 to 117,706 out of 155,520 repeated comparisons under doubled error. These totals reuse the same 120 cases. More samples did not reliably improve coverage. This comparison excludes pre-existing repeat bookings and transfer routing.

**Who gets sampled at the same cost?** compares two hypothetical selections before booking. The fixed cadence samples every eighth case in a generator that cycles through eight study positions. Idle substitutes can change the mix. The alternative takes the same daily slot counts and selects the least sampled positions among today's twelve cases, breaking ties by arrival order. It keeps the original cases on days with zero announced delay. Position is a synthetic template index, with no clinical interpretation. The selector sees no readings or outcomes.

Across the 432 repeated-disruption schedules with zero added shift, the same 1,965 bookings and release dates produced different estimates. With doubled measurement error, balancing worsened mean interval score from 28.466 to 28.761 millimetres. It lost 288 comparisons and tied 144. At original error, mean scores were 22.257 and 22.252 respectively. These comparisons reuse the same ordered cases. They do not establish which rule generalizes. The alternative remains experimental. Run node allocation_learning_queue_test.js to reproduce the comparisons and daily accounting, then python -B allocation_queue_test.py for the browser example.

**Does case order change the result?** compares 32 deterministic Fisher–Yates permutations within each day and 32 across all 120 cases. Seeds 1 through 32 apply to each scope. Each record travels with its measurement pair, template, forecast and retrospective error. The two strategies use the same ordering, number of daily slots and release dates. A win means a lower mean interval score by at least one billionth of a millimetre. The page reports the current schedule only.

Run node allocation_order_test.js for the 432-schedule comparison at zero systematic shift. Those schedules have 72 distinct booking patterns. With doubled reading error the balanced rule improved the average across schedules for 16 of 32 within-day shuffles and 20 of 32 full shuffles. The balanced minus fixed mean interval score across full shuffles was −0.076 millimetres, with individual order averages ranging from −0.793 to +0.650. At original error the corresponding mean was +0.00016 millimetres. The same cases and patterns recur. The original ordering result is sensitive to permutation and neither strategy is established as preferable.

[Sampling across fresh cohorts](allocation_cohort_replay.html) evaluates 12 additional cohorts of 120 synthetic cases. The same study templates and generator family are retained. Each case receives separate growth and reading stream seeds derived from the recovery-replay-v1 namespace, cohort block, batch and template position. The first two visits use the scanner study correlation. The third scan and its repeat use successive fresh errors. Both strategies use the same realized cases and calendar. Seeds are checked against the streams used in blocks 87–99. Distinct seed identities do not establish statistical independence.

At doubled reading error, balancing won on 4 of 12 cohorts in generator order, 7 of 12 after within-day shuffling and 5 of 12 after full shuffling. Across full shuffles, balanced minus fixed mean interval score was −0.02027 millimetres. The direction varied by cohort. The page exposes differences for each cohort. No strategy was promoted.

Run node allocation_cohort_replay.js to regenerate the seed manifest and paired score totals, then python -B allocation_cohort_replay_report.py to rebuild the standalone comparison. Run node allocation_cohort_replay_test.js to check seed identities, score bounds and exact reproduction of the first cohort. The 432 schedules reuse 72 distinct booking patterns. Counts across shuffles and schedules must not be interpreted as independent observations.

[When growth changes after a scan](allocation_growth_stress.html) holds the first three visits, forecast and booking history fixed across five synthetic fourth-visit outcomes for each of 1,440 cases. The baseline persistence of standardized rate deviations is 0.5. Alternative next-interval correlations are −0.8, 0 and 0.8. The wider-growth case multiplies the next rate deviation by 1.5. The outcome generator recovers the common innovation from the simulated fourth size for retrospective scoring only. No alternative outcome enters fitting or sampling. The two sampling schedules use the original case order and the same 432 weighted schedules as the fresh-cohort comparison.

With original reading error, unadjusted coverage fell from 79.98% to 66.67% under wider growth. With doubled error, wider-growth coverage was 59.03% unadjusted, 65.49% under fixed sampling and 65.87% under balanced sampling. These parameter changes stay within one simulator family. They are hypothetical stress conditions and do not validate clinical use.

Run node allocation_growth_stress.js, python -B allocation_growth_stress_report.py and node allocation_growth_stress_test.js. The test checks 300 paired transitions on 60 cases against direct generator runs and compares all 24 original-order reference summaries with the prior cohort results.

[Adaptive growth mixtures](allocation_growth_mixture.html) compares the original forecast, an equally weighted mixture and sequential weighting of five competing fourth-visit growth rules. Each component propagates the third-visit scanner posterior using its own persistence and rate spread. The mixture uses numerical 10th and 90th percentiles. One case reaches scan three each day. Its noisy fourth reading becomes available after the actual visit spacing in weeks times seven plus a two-day reporting delay. Learning starts from equal weights for each measurement in each cohort. Log likelihoods include measurement error variance. Simulated fourth sizes are reserved for scoring and generating the delayed observations. This experiment assumes unrestricted access and one common underlying growth rule per cohort.

With ordinary reading error, adaptive weighting lowered mean interval score from 31.11 to 17.32 millimetres in the reversal scenario and raised it from 22.21 to 22.60 under original growth. No model was promoted. Simulated growth rules are included in the candidate set, so these results cannot establish generalization outside it. Run node allocation_growth_mixture.js, node allocation_growth_mixture_test.js and python -B allocation_growth_mixture_report.py to regenerate, check and display the experiment.

[Mixed growth populations](allocation_mixed_growth.html) compares four forecast methods across evenly mixed, majority-reference and changing populations. Each scenario reuses 1,440 synthetic cases across 12 cohorts. Three measurements per case give 4,320 correlated observations. The population method starts with one count per growth rule per measurement and divides each additional count according to how well the rules predict a noisy fourth reading, weighted by their current shares. Reports become available two days after that visit. Only the generator and scorer see individual rule assignments.

The population method lowered mean interval score (millimetres, lower is better) against the shared-rule method in six of six settings and against equal weighting in four. With majority-reference assignments and original scan error, its intervals covered 68.75% of wide-variation measurements versus 84.22% of reference measurements. These synthetic comparisons share generator assumptions. No method is approved for clinical use.

The fourth-report selector tests a 21-day additional delay or complete report loss for the wider-growth subgroup. Shuffled comparisons apply the same disruptions to equal counts within each original 15-day arrival window per cohort. Actual days and delayed counts at checkpoints can differ. The simulator uses hidden assignments to impose unequal access. Forecasters see only released readings. All cases remain scored against synthetic truth. With even shares and original scan error, withholding wider-growth reports yielded 68.63% coverage in that subgroup versus 68.87% with shuffled losses and 69.21% at standard timing. The repeated comparison uses 100 schedules with seeds 16000 + cohort number + 100 times the zero-based repeat number. Each shuffle stays paired across measurements. The first reproduces the single-run control. Coverage uses cumulative probability at synthetic truth with a direct interval check near the cutoffs. These ranges describe assignment sensitivity on fixed cases only.

The fresh-case table repeats all 100 schedules using a second 1,440-case manifest with disjoint growth and measurement noise seeds. Calendar, rule assignment, access masks and generator assumptions remain fixed. In the equal-share, original-error setting, selective delays produced lower wider-growth coverage than 70 of 100 controls on new cases versus 100 of 100 originally. Selective losses gave 92 versus 97. This comparison measures sensitivity to synthetic case variation only.

The interval calibration table uses the original equal-share, standard-access cases to fit six sets of multipliers (one per measurement and scan error). Divide absolute error by the forecast distance from the mean to the bound on the same side. For a sample of size n, take the one-based rank given by rounding 0.8 times (n + 1) up. Pooled uses all 1,440 ratios. Worst group takes the largest of five thresholds fitted on 288 cases each. Both apply one multiplier to both sides of every interval within a setting. Neither needs a growth label at prediction time.

On the second set, pooled calibration lowered overall mean interval score in all 15 doubled-error combinations of population and access and one of 15 original-error combinations. These comparisons reuse the same cases. The second set informed the design, so these are exploratory findings. The table leaves original forecasts intact.

The adaptive-width table evaluates a third set of 1,440 cases with new path and noise seeds. Each cohort and measurement starts with 30 unit contributions. On release, add the squared fourth-reading residual minus nominal reading variance, divided by the original forecast mixture variance including between-rule variation. Multiply both original half-widths by the square root of the running mean clipped to [1, 2.25] before taking the root. Predictions use no hidden rule or error selector. Only the synthetic generator and evaluator have those inputs. Calendars, access masks and model assumptions are reused.

The adaptive method reduced mean interval score in 15 of 15 doubled-error combinations and zero of 15 original-error combinations across all phases and measurements. The comparisons share cases. The method remains experimental. Rebuild with `node allocation_adaptive_width.js` before generating the report and check with `node allocation_adaptive_width_test.js`.

The adaptive table also compares guarded widening on the third set and a fourth set with disjoint seeds. Before averaging, subtract 1.5 times the square root of the sum of 2 times (1 + reading variance / forecast variance) squared over released reports from the running total. This heuristic uses a normal reference for squared residual fluctuations. The mixture and dependence between forecasts limit that approximation. No significance level is implied.

On the fourth set, guarded widening lowered interval scores relative to adaptive widening in all 15 original-error settings and none of the 15 doubled-error settings. Relative to the original forecast it lowered scores in one and 15 settings respectively. Keep all three visible. Run `node allocation_guarded_width.js` after generating adaptive results and before building the report. Run `node allocation_guarded_width_test.js` for the paired comparisons and first-cohort replay.

[Repeat scheduling at equal workload](allocation_repeat_budget.html) compares one repeat at the end or middle of each open block with a responsive schedule. The latter advances the next booking to the first day if the latest completed pair and preceding two disagree about exceeding twice nominal variance. No extra slot is created. The change starts on days 50 through 61 across cohorts. Days 61 through 80 are unavailable under the outage condition. Sets 19 through 22 share the equal-growth mixture and use fresh seeds. Each schedule scores the same 60 post-change arrivals per cohort.

Compared with end-of-block bookings, responsive scheduling shortened the mean wait for two usable pairs in seven of eight settings and reduced interval score in three. The schedules can differ in daily load and in how many pairs occur after the change. No clinical or staffing effectiveness is established. After the recovery reset data are available, run `node allocation_repeat_budget.js` (four local worker threads), `node allocation_repeat_budget_test.js` and `python -B allocation_repeat_budget_report.py`.

### Contact windows and attendance

After generating the queue priority data, run `node allocation_contact_access.js`, then `node allocation_contact_access_test.js`, `node allocation_window.js`, and `node allocation_window_test.js`, `node allocation_balance.js`, and `node allocation_balance_test.js`, `node allocation_interval.js` and `node allocation_interval_test.js` and `node allocation_wait_dates_test.js`. Rebuild with `python -B allocation_repeat_budget_report.py`. Open allocation_repeat_budget.html locally.

Hold uses a one-day delay and up to two offers. Group A has even site plus cohort number, group B odd. These invented groups have no demographic meaning. Baseline assumes daily contact and 50 percent attendance. Switch independently to two staggered contact days per week for A and to attendance of 25 percent for A and 75 percent for B. Unreachable requests remain queued without spending capacity or an attempt. A missed offer spends both.

The four-site comparison pools counts within each setting. Timely offers use requests known by day 106 with a full 14-day window. Return fractions use all initially open requests through day 120. With both differences enabled, 464 of 504 settings had eligible group A requests. First improved timely offer counts over Oldest in 187 settings. In 160 of those, fewer group A requests resulted in simulated attendance. These counts describe a parameter grid with overlapping trials. They cannot estimate real-world frequencies or establish individual effects. No clinical use.

Window prioritizes reachable requests unavailable tomorrow, breaking ties with Oldest. It assumes a known calendar. In the combined scenario, across 504 settings, group A gained both timely offers and returns versus Oldest in 209 settings. Only one of those also preserved both group B counts. These are pooled comparisons across four sites. Individual and site-level losses can be hidden. Window remains experimental.

Under Both differences, compare each site with Oldest using the same original bookings and attendance draws. Tie applies Window only to equally old requests. Extra adds a standby slot on days 7, 14 and so on through 119. Combined does both. Across 504 settings, Tie, Extra and Combined respectively improved all four pooled counts with no drop in any site total for those measures in 0, 192 and 166 settings. Counts cover first offers within 14 days and returns by day 120 for each group. A site total can hide losses in individual trials. The experiment does not establish minimum staffing or clinical benefit.

The interval comparison keeps Oldest and adds one slot per site on multiples of 28, 14 or 7 days. Within each trial it matches requests by cohort and planned day, checking uniqueness. Relative to no extra slots, 112, 180 and 192 of 504 settings respectively improved all four pooled counts. No previously timely offer or completed return lost that status in these runs. These binary comparisons do not measure delays within thresholds. The lowest tested capacity with gains need not match weekly gain size or be a true minimum.

Exact event comparisons include every initially open request, even when fewer than 14 days remain. The first logged offer and the accepted visit are tracked separately. Mean days saved equals the sum of baseline day minus intervention day divided by the number observed under both schedules. The counts for new, lost and absent events are excluded from that mean. The 14-day schedule moved 80,980 simulated returns earlier and added 29,812 by day 120. Repeated scenarios share requests and these totals cannot estimate patient counts or clinical effects. Attendance draws follow attempts rather than calendar dates. Changing that assumption could change these results.

Before rebuilding the report also run `node allocation_interval.js --calendar` and `node allocation_calendar_draw_test.js`. Under Both differences the attendance selector affects only the interval and exact event tables. The date model keys attendance by site, trial, cohort, planned day and offer date. Attempt number is ignored. Group probabilities remain fixed. This changes which potential outcomes are shared across schedules without modeling real weekday patterns. Compare against the matching no-extra-slot baseline within each model. Across all repeated settings the date model with 14-day spacing added 39,803 returns and lost 9,731 by day 120. A matched return moving later and a lost return are distinct. The calendar model is a sensitivity test with no empirical calibration.

After calendar generation run `node allocation_protected_offer.js` and `node allocation_protected_offer_test.js` before rebuilding the report. Choose Both differences and By offer date. The protected replay keeps the entire simulated no-extra-slot queue fixed. After normal offers each interval day, one oldest reachable request with no prior offer and known before today can receive a bonus attempt. Failure preserves both baseline attempts. Success suppresses subsequent baseline offers without reallocating their slots. Some suppressed retries depend on simulated future outcomes, so these are counterfactual slot counts. No losses are expected by construction under fixed date draws. This is an offline benchmark with up to three attempts, not a live scheduling guarantee.

Run `node allocation_adaptive_offer.js` then `node allocation_adaptive_offer_test.js` after the protected replay and before rebuilding. Under Both differences and By offer date, daily reuse accepts only today's free capacity and newly eligible requests at each step. The simulator supplies these inputs from the synthetic ledger. Early attendance removes that request immediately. An early miss does not consume either ordinary attempt. The baseline event log is checked against Oldest for each trial. Regular offer change includes downstream retry differences and cannot identify exact reused reservations. At 14-day spacing the simulation recorded 35,741 new and 4,549 lost returns versus no extra slots. Results count repeated scenarios and cannot establish safety for live scheduling.

Run `node allocation_third_queue.js` and `node allocation_third_queue_test.js` after calendar generation and before rebuilding. Under Both differences and By offer date, third offers use only spare capacity after ordinary bookings and optionally one additional slot on each interval multiple. Requests become eligible one day after a second miss. A third miss ends eligibility. This leaves ordinary returns unchanged by construction. Spare slots alone yielded 45,608 additional simulated returns. Adding weekly slots gained 9,526 and lost 2,051 relative to spare alone. Across repeated schedules these are request outcomes, not unique people. Spare booking capacity does not account for outreach costs or staff availability.

After third queue generation run `node allocation_staff_minutes.js` and `node allocation_staff_minutes_test.js` before rebuilding. Under Both differences and By offer date, select 20, 40, 80 or unlimited staff minutes per site per day for third offers. Calls cost 5 minutes even when unreachable. Every offer reserves another 15 minutes regardless of attendance. The team starts a call only with at least 20 minutes and retries unreachable requests on later days in the same order. At 20 minutes one failed call can block everyone else that day. The assumed costs exclude ordinary care and have no empirical calibration. Lost and new returns compare with unlimited time at the same capacity. Across repeated weekly expansion trials 40 minutes yielded 49,922 returns versus 53,083 unlimited, with 1,163 newly observed and 4,324 lost.

After staff minutes generation run `node allocation_outreach_order.js` and `node allocation_outreach_order_test.js` before rebuilding. Under Both differences and By offer date, adjust daily staff minutes to compare keeping unanswered calls in place with moving them behind all other requests, including new second misses, at the end of each day. The comparison holds slot frequency and staff budget fixed and matches requests within trials. With weekly added slots and 20 minutes, rotation changed completed returns by -1,437 for A and +2,623 for B across repeated settings. With spare slots alone at 20 minutes the total fell by 1,831. The default order remains unchanged. These counts are synthetic and aggregate different parameter settings.

After outreach ordering run `node allocation_one_place.js` and `node allocation_one_place_test.js` before rebuilding. Select Both differences and By offer date to compare one-place deferral against keeping the original queue order. End-of-day swaps are disjoint. Only an unanswered request can yield a position and only once during its lifetime. This gives no time guarantee. At 20 minutes with weekly expansion the change was -246 returns for group A and +461 for group B. Even a positive total can hide individual losses. These are synthetic repeated scenarios.

### Four possible futures

Generate the paired score data with `node observation_mixture.js` before `node observation_replay.js`, then run `node observation_mixture_test.js`. Regenerate both artifacts after changing the growth model, seeds, scoring or mixture. The fixed and mixture forecasts assume persistence 0.5 through week 30. The mixture assigns equal weight to four possible final correlations (-0.5, 0, 0.5, 0.9) and computes the combined distribution's 10th and 90th percentiles. Weights are hypothetical. Each forecast is evaluated against all four possible endpoints on shared synthetic paths. No future setting selects a forecast component. Coverage and mean width refer to paired simulations, while the selected case has its own interval. The fixed forecast remains in use for the earlier case cards and gap comparisons.

The weight comparison is rebuilt by `node observation_replay.js`. Run `node observation_weights_test.js` and the replay browser test. Five fresh seed pairs in observation_weights.js each generate 2,000 paths shared across forecasts. For this comparison only, test readings use independent errors of 3 millimetres and persistence starts at 0.5. Case estimates use the selected measurement settings. Reversal and Persistence assign 70 percent to -0.5 and 0.9 respectively and 10 percent to each other outcome. The central 80 percent interval score is width plus ten times the distance outside the interval, in millimetres. Compare scores within one metric. These are illustrative scenarios without fitted probabilities or clinical validation.

The adaptive reversal comparison splits each weight after observing all available scans. Each candidate keeps 75 or 50 percent on its original persistence and places the remainder on the opposite sign after week 30. These fixed assumptions cannot be learned from pre-change scans. Quantiles are calculated from the six-component distribution. Zero persistence is unchanged by a sign flip. The score comparison uses the same five seed pairs as the original adaptive panel and is exploratory. Run `node observation_adaptive_test.js` after rebuilding for direct numerical and future-isolation checks.

### Capacity planner

Open [the capacity comparison](observation_capacity.html). Run `node observation_capacity.js` to regenerate the standalone page and observation_capacity.json using the 24-step cases in observation_deadline.json. Generation checks baseline intake misses, maximum intake wait and total report-steps against the earlier study. Run `node observation_capacity_test.js` and `python observation_capacity_browser_test.py` to check comparisons and controls.

The five upgrade switches enumerate all 32 combinations per schedule, including baseline. Doubling intake preserves equal lendable shares. Processing slots are network-wide per step. Storage and upload limits apply per site. Uninterrupted links remove the modeled communication disruption without restoring unavailable processors. All comparisons use oldest eligible admission and oldest completed uploads. A sufficient combination is listed only if no proper subset succeeds on that target. This is a resource comparison without costs. Switching resources can change the order of work and so more capacity need not improve every metric.

With all five upgrades, all 144 schedules meet the 24-step intake target and 96 meet the same request-to-upload target. Each other schedule requires local processing and has a specific report due during its processor outage. No tested switch restores the processor early. These are model-specific results for synthetic reports.

### Backup activation study

The lower panel of the capacity planner replays the 48 local-only failures separately. Run `node observation_capacity.js` to regenerate observation_backup.json and the page. Use `node observation_backup_test.js` and `python observation_capacity_browser_test.py` to audit individual report timing and controls.

The study crosses two capacity levels, eight combinations and seven activation delays. Baseline keeps the original resources. Expanded applies the first four upgrades. All selected backups start together at step 71 plus the delay. A standby processor restores lost slots through step 110. An independent link ends the connectivity disruption early. Both are modeled by shortening the corresponding interruption with no additional slots or upload capacity. Temporary sharing allows neighboring sites to process eligible work with idle slots until step 191 exclusive, changing the local-only constraint. The three-step minimum age remains in force. There is no setup cost, standby failure or secondary outage after activation.

Baseline processor and link backup covered all 48 schedules at the tested delays of 0, 6 and 12 steps. At 18 steps, 32 met the target, rising to 40 with sharing. At 24 steps even the full backup combination missed at least one report in each baseline schedule. These are discrete experiments with synthetic timing. They establish neither a continuous cutoff nor an operational response time.

### Backup failure experiments

The capacity planner also compares seven standby conditions across both capacity levels, seven activation delays, two sharing policies and 48 local-only schedules. Run `node observation_capacity.js` to regenerate observation_resilience.json and the standalone page. Run `node observation_resilience_test.js` for the timing and transfer audit.

The processor and communication backups are requested together. A failed standby leaves primary recovery unchanged. An available standby restores scheduled capacity at the activation step. Repeated outages interrupt only the backup links at steps 115 through 134 and 155 through 174 inclusive. Primary reconnections remain usable. The combined failure disables both standby types at both affected sites, while temporary sharing can still operate over working primary links. Scenario frequencies are not reliability estimates. The 9,408 comparisons reuse the same synthetic cases. No observed hospital outage data were used.

### Standby failure probabilities

Run `node observation_capacity.js` to generate observation_probability.json and the interactive planner. Run `node observation_probability_test.js` to check probability conservation, marginal failure rates, the uniform case and six earlier activation states. The planner enumerates 16 failure combinations for two processor and two communication backups. Bits from least to most significant indicate failure of processor 19, processor 20, link 19 and link 20. Each state has 48 late-report counts in the order of observation_backup.json. All schedules have equal weight.

The shared draw chance mixes two models. Independent draws use the product of individual state probabilities. For one common uniform draw, the state probability equals the length of the intersection of the four component threshold intervals. The mixing fraction is not a general correlation coefficient. Each backup retains its marginal failure rate. With illustrative processor and link failure rates of 10% and 20%, increasing the shared draw chance from zero to 50% raises simultaneous failure probability from 0.04% to 5.02%. This experiment excludes recurring interruptions. The selected probabilities are hypothetical and do not describe measured hospital risk.

### Duplicate standby equipment

The capacity planner's final comparison applies a second set of standbys to processors, links or both. It retains the selected activation delay and routing. A duplicate supplies exactly the missing function at the original activation step. It adds no throughput or separate switching delay. The shared draw parameter acts within each set. The copy probability acts between sets. When copied, the second set repeats the entire first failure pattern. Otherwise the two patterns are independent draws from the same distribution. A duplicated function fails only if both copies fail. A common activation time and perfect substitution are assumptions. No cost or real failure data are available.

Run `node observation_capacity.js` to regenerate the planner and observation_probability.json. Each state now includes total report-steps and maximum waits in the same order as the late counts. Run `node observation_redundancy_test.js` and `python observation_capacity_browser_test.py`. Mean delay averages the total waiting over 211 reports and then over probability-weighted schedules. The extreme measure sorts schedule maximum waits from highest to lowest and averages the first 5% of probability mass, using partial weight at the boundary. These measures have different denominators. The 256 possible pairs of activation states are combined analytically. No new hospital observations are implied.

### Delayed secondary activation and equipment limits

The capacity planner compares all 16 subsets of four functions at hospitals 19 and 20. Each duplicate consumes one unit of a count budget. Prices, relative equipment costs and installation times are unknown. Secondary backups activate zero, six or eighteen synthetic steps after the first standby attempt. Primary recovery and neighbor sharing retain their original timing. The ranking favors higher all-on-time probability, lower average wait, then fewer units. A lower count than the budget is allowed.

Run `node observation_capacity.js` to regenerate the planner and observation_budget.json. The standalone command `node observation_budget.js` rebuilds the budget data from the earlier study artifacts. Run `node observation_budget_test.js` and `python observation_capacity_browser_test.py` for verification. Each function has three effective states (first standby works, restored later, or unavailable), yielding 81 distinct patterns. Each lookup key is 16 times the initial failure mask plus the subset restored later. Each value begins with the count of schedules meeting the target and total report-steps across 48 schedules. The next value sums the 48 schedule maximum waits. Four more values sum per-schedule mean waits for originating hospitals 19 through 22. Immediate activation replays are checked against the earlier simulation. Delayed states with repairs rerun the routing engine. The planner integrates all 256 first and second failure pattern pairs using the selected dependence assumptions.

### Cost and hospital access

The planner applies both a duplicate count limit and a relative cost limit. All four unit costs are editable assumptions. Zero is permitted. The displayed frontier excludes any design matched or improved on cost, all-on-time probability, mean report wait, average schedule maximum wait and highest hospital mean wait by another affordable design that improves at least one of those measures. Comparisons round to nine decimal places. The table retains excluded options for inspection.

The highest hospital mean is the maximum of the four expected site averages, with reports attributed to the requesting hospital regardless of who processes them. This measure can hide differences within hospitals. The average schedule maximum instead takes the longest individual wait in each outcome before probability weighting. Both include all requests. These quantities describe reporting delays, not health outcomes. Actual costs and the preferred balance between objectives are unknown.

Run `node observation_capacity.js` to rebuild the planner, then `node observation_cost_test.js`, `node observation_budget_test.js` and `python observation_capacity_browser_test.py`. The cost test checks site-weighted mean reconciliation, replays selected report timestamps and compares frontier flags with pairwise dominance checks.

### Will both reports arrive by the encounter deadline?

In [the individual replay](surge.html#individualBloodResult), the timing table compares the current ultrasound and maternal blood count. Review and deadline are hours after the selected encounter arrived. The scan delay control supplies all whole-hour holds from zero through its maximum. A report released exactly at the checkpoint counts. The blood schedule uses the planned finish or the first shipment's pack-constrained finish. A missing pack leaves blood unavailable. Joint losses compare the same scan holds at the deadline. Counts describe possible schedules, not the probability of diagnostic success. A released report can lack a recorded measurement. The current statuses describe the selected replay before extra scan holds.

The projection export stores readiness with the two checkpoints, release counts, earliest joint release and lost scenarios. No measurement values are added to this timing summary. An unassigned encounter has no joint schedule. Run `node individual_blood_test.js` and `python -B individual_blood_browser_test.py`.

### Compare report access by originating hospital

The network table below the individual maternal blood count groups all encounters by origin. A referral means either ultrasound or blood count is scheduled elsewhere. A case referred for both counts once. Unassigned cases contribute to encounter counts only. Each assigned case contributes one scenario per whole hour of extra scan delay, including zero. Each scenario uses the original encounter deadline in network hours and the pack-adjusted blood release. Both reports must be scheduled by that deadline. The numerator counts those scenarios and the denominator is assigned encounters times the number of delay settings. A dash means no assigned scenarios. Counts do not indicate whether a reading was recorded or clinically useful.

In the networkTiming export, origins contains group totals and rows preserves encounter numbers, service locations and network-hour timing where assigned. The individual timing section uses hours since arrival. Run `node individual_blood_test.js` to compare both clocks in a 36-encounter synthetic network with referrals, unassigned cases and missing packs. Run `python -B individual_blood_browser_test.py` for display and download checks.

### Can the same opening stock support more joint reports?

Choose **Compare opening stock placements** below the network timing table. This compares fictional placement before opening. It models no physical transfer in transit. Total opening stock, depot stock, dispatch, routes, lanes and bookings remain fixed. Every candidate reruns the first shipment and queue. A placement at one hospital can change which encounters receive depot packs elsewhere.

The search moves at most eight opening packs across the three sites, with zero to 1,000 packs per site. It identifies when every feasible placement was tested. Rank by most joint deadline scenarios, then fewest encounters losing an on-time blood report, fewest lost joint scenarios and fewest packs moved. Remaining ties follow increasing Harbor then Valley stock. A second comparison requires preserving every previously on-time blood report, even when a scan would miss its deadline. This constraint does not guarantee the same release hour. Each encounter can contribute several scan-delay scenarios. Expand the details for individual deadline changes. No alternative is applied.

The projection export stores placement after running this comparison. Changing schedules or delay assumptions clears the comparison. Run `node individual_blood_test.js` for independent enumeration and a regression where maximizing joint counts displaces a blood report. Run `python -B individual_blood_browser_test.py` for display and export checks.

### Does deadline protection survive additional demand?

**Compare opening stock placements** also replays the configured additional blood requests and burst hour when demand settings are available. The scheduled dispatch for each placement stays fixed as its blood queue changes. Earlier arrivals advance blood eligibility by at most six hours. Scan schedules and original deadlines stay fixed. The placement study tests every subset of hospitals with scheduled blood work, including simultaneous bursts. The configured extra count applies to each affected hospital. With three active sites and positive extra demand this gives eight subsets, each tested at both arrival timings. Zero extra demand gives only the two arrival timings. Other demand panels retain their own scenarios. Additional requests have no scan or modeled deadline and count only as filled or unfilled.

The fourth placement maximizes scheduled joint releases among tested placements that preserve every original on-time blood report and fill at least as many additional requests at each blood site as the current placement in each listed trial. Each comparison uses that trial's current-stock baseline. This is a finite scenario check with no probability or protection guarantee outside those trials. The export stores placement.stress with per-placement ledgers, timely encounter numbers, gains, losses and additional request counts. Each result includes bySite totals grouped by the hospital performing the blood count. Opening stock and shipments are fixed per site, so simultaneous trials combine local queue outcomes without changing dispatch. The 36-encounter fixture in `node individual_blood_test.js` checks all 28 six-pack placements with a separate single-lane queue calculation.

### What if every depot shipment arrives late?

After comparing opening stock, vary the common additional depot delay from 0 through 168 whole hours. The initial six hours are illustrative. This changes arrival times for the first shipment only. Local opening packs, committed quantities, routing, demand, queue order and scan reporting scenarios remain fixed. The placement search used zero extra delay. Its deadline protection can fail at intermediate delays.

Each depot-dependent queue position waits one more hour per full group of lanes after the first shipped pack. For an initially on-time blood report, the first lost hour is the deadline minus reporting duration, original shipment arrival and those lane hours, plus one. Equality at the deadline counts as on time. Delay losses compare each plan to itself at zero delay. Displaced encounters compare to current stock at the selected delay. The expandable list gives inclusive displacement windows for the demand-protected plan.

The export stores selected results in placement.depotDelay and thresholds and displacement windows under placement.stress.rows[].results[]. The test `node individual_blood_test.js` compares all 169 hours against direct queue replay, including a one-hour displacement for encounter 10. This stress test assumes eventual delivery and does not model shipment cancellation or spoilage.

### Protect existing deadlines through shared delays

The fifth placement, **Demand and delays**, searches the same opening stock candidates in scheduled joint-release order. It preserves each blood deadline that current stock meets under the same demand pattern and shared delay. It also preserves the number of additional requests filled at each site. Additional requests have no deadlines and eventual shipment is assumed. The current placement may itself lose on-time reports as delays grow. The objective counts scheduled joint releases without added shipment delay. It does not maximize the worst disrupted total.

For every eligible placement, each encounter's on-time hours form a prefix starting at zero or an empty set. The search rejects a placement if any current-stock prefix extends beyond the candidate's prefix within 0 through 168 hours. This includes isolated one-hour losses. The first passing placement in ranked order is returned as placement.stress.delayProtected. The fourth placement remains the demand-only comparison. Neither is applied automatically. Search limits and tie breaking follow the opening stock comparison.

Run `node individual_blood_test.js` to check against separate queue calculations for all 28 six-pack placements, eight demand patterns and 169 whole-hour delays at both four and 17 depot packs. Run `python -B individual_blood_browser_test.py` for the placement display, slider and export.

### Independent shipment disruptions

In **Compare opening stock placements**, set additional hours separately for Harbor, Valley and Ridge or cancel any shipment. These controls affect the independent route table only. They replace the shared delay in that table. Cancellation removes every shipped pack on that route. Local opening stock remains, and no replacement or diversion is modeled. An unfilled original request has no pack. A late request can still be filled. Displaced encounters lost an on-time blood report compared with current stock under identical disruptions.

The sixth placement, **Including cancellations**, keeps the scheduled joint-release objective and search limit. Each encounter uses one blood site. Queue order, lane capacity and shipment quantities remain fixed. Each site's result therefore depends only on its own route delay or cancellation. The shared-delay comparison checks all 169 possible delay values at every site, and the local-only comparison checks cancellation at each site. Together these tests cover independent combinations under this model. This argument would need revisiting with rerouting, replacement shipments or shared lane resources. Extra requests must retain at least the current number filled at each site, even under cancellation.

The projection export stores the chosen route settings and results in placement.routeStudy with null for cancellation. The candidate is placement.stress.routeProtected. Run `node individual_blood_test.js` for direct queue reconstruction at all combinations of 0, 1, 10 and 168 extra hours and cancellation per site, along with the full shared-hour replay. Run `python -B individual_blood_browser_test.py` for controls and download reproduction.

### Can a backup carrier cover cancelled shipments?

In the individual blood report, cancel one or more routes under current stock. The backup carrier shares 0 to 24 packs of capacity (default 6) across all sites and leaves 0 to 168 whole hours after planned dispatch (default 6). Cancellations are known at dispatch. The carrier uses original travel times. Other routes keep their selected delays. Cancelled stock stays committed. Only spare depot stock can be sent, capped at each cancelled shipment's size.

The experiment sends the maximum feasible quantity even if every delivery is late. It compares every split of that quantity and uses one split across all demand trials. Each encounter contributes one point for each modeled ultrasound delay where both reports meet the deadline. Trials have equal weight. Ties favor more timely blood reports, then more filled requests including extras, then fewer packs to Harbor followed by fewer to Valley. This last ordering is arbitrary. Scores count synthetic scenarios and have no clinical or probability interpretation.

Departure uncertainty compares one fixed split against the best split at each whole departure delay from the chosen hour through up to 24 extra hours (default 6, capped at 168 total). The fixed alternative minimizes the largest joint score shortfall over these hours. Ties use the original ranking. Expand the comparison for hourly scores or inspect placement.backup.uncertainty. The original recovery table stays at the chosen hour. The calculation assumes fixed queue order, one hour between starts per lane and unchanged travel times.

Compare report access by encounter shows the original and alternative splits over the same departure window. Each scheduled encounter has one scenario per combination of demand trial, departure hour and ultrasound delay. A scenario counts when both reports finish by the encounter deadline. The selected encounter appears above the table. A negative change means fewer timely combinations under the alternative even if its network score improves. Unscheduled encounters are excluded. The exported placement.backup.uncertainty.encounters totals reconcile to the hourly scores for each split. These counts describe simulated report timing only.

The preservation comparison keeps each originally timely pair for the same scheduled encounter, demand trial, departure hour and ultrasound delay. It reports the smallest worst hourly shortfall under that constraint at the current capacity. It then searches for the fewest extra transport slots needed to match or beat the unrestricted worst shortfall. The hourly benchmark stays fixed at current capacity. Search stops at 24 packs, spare inventory or cancelled shipment sizes, whichever binds first. Equal-size solutions favor smaller shortfall, then fewer packs to Harbor and Valley in that order.

In this model, each additional pack extends a fixed queue without changing earlier starts. A shorter queue retaining the same paired score at the earliest departure must retain every contributing encounter. Later departures can only remove contributions. This is why the minimum per-site counts in placement.backup.uncertainty.preservation.floors suffice. Reordering requests or changing processing times would invalidate that shortcut. A null minimum means no feasible match within the search limits. The constraint excludes extra requests, single reports and unscheduled encounters.

The download includes placement.backup.splits in score order with allocations in shipment order, tied (number sharing the top three scores), shipments and per-trial rows. Restored encounter numbers refer to blood deadlines. No dispatch occurs. Run node individual_blood_test.js and python -B individual_blood_browser_test.py to check the model and browser replay.

### How did the latest report change one pregnancy forecast?

In [the calendar](surge.html#scanDelays), choose a profile, pair and issue hour under **Possible growth paths after each report**. Pink rings show the preceding report's center at the same future pregnancy week. Gold shows the current center. The revision table subtracts earlier from current before rounding and compares pointwise 80% interval widths in millimetres. Width changes include simulation variation. A late report can add an older reading. Readings released together form one update. The first update has no comparison, and disjoint grids have no matched targets. No interpolation is used. The projection export stores revision under each update in futures.people. Run `node calendar_futures_test.js` and `python -B multi_delay_browser_test.py`. All readings are synthetic.

For logistic histories, open **Retrospective check against the simulated growth curve**. The comparison evaluates both forecast centers against the same noise-free synthetic size at each shared future week. It can score weeks without appointments. The summary counts target weeks across all issued forecasts for the chosen measurement, including later reports than the selected one. These targets can be correlated within pregnancies. The panel is retrospective and should not be read as evidence available at issue time. The export keeps revisionScores separate from futures. Increment histories return null because this check requires a continuous synthetic reference curve.

The example in `calendar_futures_test.js` uses seed 42, four-week spacing, assumed reading spread of two millimetres and simulated reading noise of five millimetres. It compares the score with separate noise-free readings at weeks 36 and 40. Changing the seed or model assumptions can change both the amount of narrowing and the direction of error changes. This checks the simulation against its own generated sizes only.

### Does the 80% interval contain the simulated size?

With logistic histories selected, choose **Compare assumed reading errors**. All issued projections contribute, including first reports. Each profile, pair, issue time and target week counts once per assumption. The same reading values and release times are reused. Assumed standard deviations include 0, 2, 5 and 10 millimetres plus the current assumption and generated noise, with duplicates removed. Coverage includes both endpoints. Lead time is the target week in hours minus the report issue hour. Eight weeks (1,344 hours) is an exploratory split. The export contains curveCoverage after running this comparison. Empty groups have no mean width.

Run `node coverage_replay.js` for seeds 42 through 46 with four-week spacing and five millimetres of simulated noise. Each output line gives pooled coverage and counts by seed. Multiple issues and weeks share a synthetic pregnancy. The spread across seeds is descriptive. The noise choices are hypothetical and do not estimate measurement error for actual scans. Wider intervals alone can raise coverage, so compare the widths too. Run `node calendar_futures_test.js` to check counts against regenerated histories.

### Test interval calibration on separate histories

In the logistic calendar, **Test interval calibration on separate histories** runs a retrospective experiment for the chosen measurement. The selected calendar, forecast spacing, reading noise and assumed spread stay fixed. Seeds 12000 through 12002 fit the intervals. Seeds 13000 through 13002 evaluate them. The main forecast remains unchanged. The export stores bandStudy with fitting counts, multipliers and pooled and per-seed evaluation results.

For each forecast target, divide the distance from the noise-free size to the interval midpoint by the original half-width. Fit the multiplier at the 80th percentile of those ratios, rounding the rank up. Fit separately through eight weeks and beyond eight weeks from report release. Scale the half-width about the original interval midpoint. A missing fitting group leaves the adjustment unavailable. A missing evaluation group has no scores.

The 80% interval score in millimetres equals width plus ten times the distance outside the interval, with zero penalty inside. Lower scores are preferable within a measurement. The comparison counts correlated targets from the same pregnancy, and both sets use the same synthetic growth generator. No coverage guarantee or clinical validation follows. Run `node band_study_test.js` to reproduce the three-measurement experiment with four-week spacing, two millimetres assumed spread and five millimetres generated noise.

The later-reading experiment keeps the fitted multipliers and forecast assumptions fixed. At scan weeks 24 and later, the generated reading error standard deviation switches to zero, the original setting or ten millimetres, skipping duplicates. Week 24 and the noise levels are exploratory settings. The same random draws, underlying sizes and release times are reused. Only forecasts that have received at least one reading taken at week 24 or later enter this comparison. A delayed week-18 reading retains its original noise. Earlier forecasts are checked for unchanged interval radius and absolute midpoint error. The unchanged row can differ from the full evaluation because its denominator excludes earlier forecasts.

The export stores these comparisons under bandStudy.bands[].afterRelease. Each row gives the later noise, target count and original and adjusted results. The experiment does not automatically change the forecast when simulated noise changes. The settings are fictional and do not describe equipment performance.

### Can unexpected readings flag later forecast misses?

The calibration experiment also checks newly released readings against predictions made using reports available strictly before each measurement week. Divide each absolute reading error by its predictive standard deviation. The report score is the largest such unitless value among readings released together. Earlier scores do not carry forward. The exploratory threshold is the 90th percentile rounded up in rank, fitted once per measurement using at least 20 scorable training reports. Each report counts once during fitting regardless of the number of forecast weeks. Only updates with future targets and a released reading from week 24 or later qualify. Missing scores or thresholds remain unclassified.

The table counts reports separately within each horizon. A flag requires a score strictly above the threshold. A miss means any future synthetic size outside the adjusted interval within that horizon. A report may contribute to both horizons. The export records warning settings in bandStudy.warning and the individual flags and outcomes under bands[].afterRelease[].reports. Unchanged noise is a control for the frequency of flags. An unexpected reading does not identify a cause, and an unflagged forecast can still miss. The experiment leaves the primary forecast unchanged.

### Does remembering earlier discrepancies help?

In the calibration experiment, compare the current report rule with the root mean square of all scorable report discrepancies released for that pregnancy through the current issue hour. Each release hour contributes once, using its largest standardized discrepancy. The accumulated score is unitless. Both rules require a scorable current report. They fit separate 90th-percentile thresholds on the same eligible training reports. A first score can therefore trigger different flags even without earlier information. Select **At least two scored reports** to remove those first scores. Thresholds stay fixed when filtering.

Each horizon counts a report once. A newly caught miss was flagged only by the accumulated rule. A lost miss was flagged only by the current rule. The table also shows flags among reports with no later miss. Excluded reports lack a decision or outcome. The export includes both scores and decisions in reports, paired counts for all reports in paired, and the filtered comparison in repeated. The separate thresholds mean the comparison measures the two fitted rules together with their thresholds. The test does not isolate the effect of memory alone. Neither rule changes the underlying forecasts. Run `node band_study_test.js` and `python -B multi_delay_browser_test.py`.

To isolate the score change, select either shared cutoff. Both rules then compare to the same unrounded threshold, using strict greater-than. The first rule uses the current score. The second blends the current and accumulated scores with an accumulated share of 0%, 25%, 50%, 75% or 100%. The accumulated score already includes the current report. At zero share or with only one scored report, both rules agree. The original separate-cutoff comparison remains the default and uses the full accumulated score.

Each afterRelease entry exports shared comparisons under shared[0] for the current cutoff and shared[1] for the accumulated cutoff, in ascending share order. Each entry carries the numeric cutoff, percent and both report subsets. These are exploratory comparisons on the same held-out samples. Selecting the best result here would require fresh evaluation before claiming a repeatable gain.

### Do warning changes repeat on fresh synthetic histories?

The calendar runs the same fitted cutoffs and interval multipliers on seeds 13000 through 13002 and again on seeds 15000 through 15002. Both evaluation sets use the same synthetic growth model and visit schedule. The fit uses only seeds 12000 through 12002. The table responds to the report subset, cutoff and weight selectors. Positive values indicate additional flags relative to the current score, negative values indicate fewer. The denominator is the number of eligible reports with that outcome in that sample. A dash means no eligible reports. Counts for the two samples can differ. A reduction in warnings without a later miss can coincide with fewer detected misses.

The export stores the second evaluation in bandStudy.replication with its seeds and both horizons. The numerical test checks that a separate evaluation using those seeds reproduces all results and rejects overlaps with fitting or original evaluation seeds. The samples share a generator, and exploring weights on these results makes them unsuitable as untouched validation for choosing a winner. No warning changes care or the displayed forecast.

### Do the other measurements help?

The calibration panel compares the current measurement warning with a same-scan contrast. For head circumference, abdominal circumference and femur length, divide the signed reading error by the predicted standard deviation. Subtract the mean of the other two standardized errors from the selected one and take the absolute value. This unitless score measures disagreement. Similar errors across all three measurements can cancel.

Match pregnancy, release hour and scan week across all three measurements. For simultaneous releases, take the maximum contrast across matched weeks. Exclude a report if any required score is unavailable or the released weeks differ. Fit the two 90th-percentile cutoffs separately on the same complete training reports, requiring at least 20. Keep both cutoffs fixed on the original and fresh evaluation samples. The outcome remains a future interval miss for the selected measurement. These counts include first scorable reports and are independent of the history controls.

The export stores the training count and cutoffs in bandStudy.scanRule, report-level values in contrast and matched counts in crossScan under each afterRelease entry. Run `node band_study_test.js` and `python -B multi_delay_browser_test.py`. This synthetic comparison does not diagnose disease or change forecasts.

### Joint forecasts at a common calendar review

Choose a review week and population correlation in [the calendar](surge.html#scanDelays). The review uses the selected elapsed hour on the first Aster calendar. Subtract each pregnancy's offset in weeks times 168 hours per week to obtain its local review time. Reports released exactly at review count. Each schedule contributes only its latest eligible projection. No elapsed points contribute. Each future calendar week pools 2,000 paths per contributing schedule. A path counts when all three measurements lie within their respective pointwise intervals at that week. Membership varies across weeks. These are synthetic forecasts. See population.people and population.groups in the projection export. Run node calendar_population_test.js for a comparison with individual paths.

### Comparing successive population reviews

Choose Compare weekly reviews through this week to replay every adjacent pair through the selected hour. Each target is a pregnancy and a calendar week. Elapsed targets are counted before checking whether a future point disappeared. A new grid can add or remove future targets even if the pregnancy remains represented. Matched targets are separated by whether a newer report was issued.

The three mean absolute shifts in millimetres average over matched targets with a newer issue. One pregnancy can contribute multiple target weeks. A dash means zero matched revisions. Shifts describe model updates, not prediction errors. The projection download includes revisions after running the comparison. Changing the population review or correlation clears that result. Each change records signed differences in head circumference, abdominal circumference and femur length, in that order. Review times are calendar hours and individual issue times are hours from that pregnancy's week zero.

Run node calendar_revisions_test.js for count reconciliation, direct snapshot comparisons and a future-reading perturbation. Run python multi_delay_browser_test.py for mobile controls and export replay.

### Does a simulated forecast improve on a straight line?

In [the encounter replay](encounter.html?case=1&visit=1), advance Clover through week 32 with reports released at hour 11. The projection review extends the slope between the latest two distinct measured weeks available when the forecast was issued. It uses the original scan weeks for that slope and counts hours ahead from actual release to visit start. A missing second reading leaves the comparison unavailable. The target reading enters scoring only after release. Gain equals straight-line absolute error minus simulated mean absolute error, in millimetres. The comparison is reconstructed from saved history and does not change the saved format. One fictional comparison cannot establish predictive accuracy.

Run node forecast_review_test.js and python -B forecast_review_browser_test.py for the comparison and replay checks.

### Scoring forecast changes against later measurements

Compare weekly reviews in the [calendar](surge.html#scanDelays) to see two separate paired comparisons. Grid scores require an exact match on pregnancy and target week for a revised pair of centers. Unmatched weeks and unavailable readings remain excluded. Scheduled scores reconstruct the first and last supported estimates for each measured visit using the existing growth interval model. A scheduled pair needs at least two distinct earlier release hours strictly before that visit. All readings released together enter one update. Display spacing and path correlation do not change this separate comparison.

The selected calendar review must include the target release. Each reported error is the absolute difference between a forecast center and the synthetic reading in millimetres. No pairs gives a null mean. The download stores paired observations, forecasts and exclusions in revisions.scores. Times in individual scores use hours since that pregnancy's week zero.

Run node calendar_revisions_test.js to repeat a sensitivity check across seeds 0 through 49 with 20 weekly pairs, Clover two weeks earlier, review hour 50, hourly delays from zero through six, no extra holds, and a reading spread of two millimetres. Only Clover week 32 supplies two supported earlier predictions in that setup. Repeated draws share synthetic assumptions and provide no independent clinical validation.

### Coupled measurements at a selected release

Choose a profile and report hour in [the calendar](surge.html#scanDelays). The joint table uses the same visible reports to estimate head circumference, abdominal circumference and femur length in millimetres. Each measurement has its own starting uncertainty. The joint projection requires all three latest visible measurement weeks to match. Its independent comparison uses the same draws. The hypothetical unitless correlation applies to growth-rate deviations for every pair of measurements at each step. To obtain equal pairwise correlation r, the remaining abdominal and femur deviations after conditioning on head use correlation r / (1 + r). Starting errors are independent and there is no persistence between steps.

The table counts paths inside all three pointwise intervals at each week. It displays one example path. The projection download stores the selected issue in joint, including visible inputs, twelve example paths and settings for jointGrowth. A null joint means no selected supported projection. Reproduce with node calendar_futures_test.js and python multi_delay_browser_test.py. These synthetic counts do not validate biological correlations.

### Multiple futures after a scan report

In [the calendar](surge.html#scanDelays), choose a future spacing of four, five or six weeks and select a profile, pair and issue hour. Every distinct release hour with a visible reading triggers a new estimate using the readings available then in measurement-week order. Simultaneous readings are combined. A delayed older report may revise the estimate without moving the latest measurement week. The grid starts at that latest week, discards points at or before issue and ends by week 40. A release with no future grid point has no path coverage score.

Each projection generates 2,000 latent size paths in millimetres with starting uncertainty from the combined estimate and independent growth-rate innovations across steps. The chart shows the first twelve paths and the 200th and 1,800th ordered values at each week. The whole-path count requires the same path to stay inside every displayed band. It measures behavior of these draws only. Observed future scan accuracy remains unknown.

The futures export stores the interval, issue hours relative to each pregnancy, input weeks, anchor, seed, point summaries, twelve samples and whole-path count. To reproduce all draws use the same velocity.js scenarios implementation, anchor mean and spread, step, seed and zero correlation. Run node calendar_futures_test.js and python multi_delay_browser_test.py.

### Matched synthetic schedule experiment

Use Compare three synthetic visit schedules in the [calendar](surge.html#scanDelays). The experiment samples logistic curves at weeks 16 and 32 with intermediate visits at weeks 20 and 24, 21 and 26, or 22 and 28. All four visits can generate readings. The same person retains their curve and measurement error at shared weeks. Individual plans apply in order and background bookings remain fixed. Each schedule rebuilds queues. Only people with visible targets and at least two supported pre-visit predictions in all three schedules contribute to matched errors. Run node calendar_schedules_test.js for the matched comparisons.

### Who loses coverage when reserves change?

In [the calendar](surge.html#scanDelays), compare schedules and run adaptive corrections. In the uncertain supply comparison, vary the simulated chance of competing demand separately from the assumed chance. Choose a scenario to compare fixed and adaptive reserves. A missing calibrated threshold leaves this comparison unavailable.

The three-policy table adds an experimental blend. Choose the adaptive share from 0%, 25%, 50%, 75% or 100%. At each dispatch the remaining share comes from the fixed probability. The model rounds cumulative projected demand to whole packs after blending, so distinct weights can give identical coverage. The default of 50% is experimental. The sensitivity table compares all five weights for the selected scenario and detector. The export records adaptivePercent under warningSupply.uncertain and sensitivity on each calibrated row. The detailed on-screen paired table always compares fully adaptive against fixed. All policies use identical simulated demand. Lost counts requests served by the fixed plan that the compared plan missed. The worst site has the highest fraction missed after pooling assigned requests across both types and all runs. Sites without requests are excluded. Ties display the first site in route order. The export stores the summary in strategies and the blended comparison against fixed in blendAudit.

Select **Compare hospital layouts** to replay the current detector and scenario at 25%, 75% and the selected demand chance, dropping duplicates. The rotating layout assigns successive pack requests by visit in chronological order across routes, skipping unassigned visits. Requests for a single visit stay together. Stock, warnings, times and random draws stay fixed across layouts. This is a stress test of fictional inventory. It does not reroute patients or recompute hospital queues. Compare net change and lost requests against each layout's own fixed baseline. The export includes warningSupply.uncertain.stress after running the comparison. Changing the scenario or supply inputs clears it.

After comparing layouts, choose any two adaptive shares under **How often did coverage change?** Each row counts histories where the higher weight filled more, equally many or fewer requests. Equal totals can hide different recipients. Net change sums higher minus lower across histories. The range recomputes that sum with each history omitted in turn. A dash means fewer than two histories. A range including zero means a strict lead is not robust to every single omission. These are descriptive checks within the synthetic sample. No population confidence level is implied. Each exported stress case contains histories keyed by seed with filled counts in sensitivity order, plus comparisons for all ten weight pairs.

Use **Replay two fresh samples** to check the selected weight comparison on synthetic history seeds 10000 through 10099 and 10100 through 10199. The original comparison uses 9000 through 9099 after calibration on 8000 through 8099. Repeated clicks reproduce the same two batches. The calendar, detector thresholds, growth assumptions and stock settings stay fixed. The simulation regenerates measurements, warning times and competing demand together. Each cell is the change in total filled requests over 100 histories. The export stores thresholds, first warnings and matched histories under warningSupply.uncertain.stress.repeats. Disjoint seeds test sensitivity to simulated histories within one model. They establish neither statistical independence nor clinical generalization.

After replaying both fresh samples, choose **Cross all three samples**. Each row reuses the first warnings from one sample, including absent warnings. Each column reuses competing demand from one sample. Pair the first warning history with the first demand history, then the second with the second, and so on. Diagonal cells must reproduce the original histories. Other cells isolate changes in one input while holding the other fixed. The nine cells share inputs and do not represent nine independent samples. The export at warningSupply.uncertain.stress.crossed stores seed lists, weight order and filled counts for each combination. Warning and demand indexes start at zero.

Each run pairs the same assigned visits and demand under both plans. Within a hospital and request type, both + gained + lost + neither equals all requests. Gained means served only under adaptive reserves. Lost means served only under fixed reserves. Unassigned visits are counted separately. Competing requests at a visit are matched in order, so the shorter served prefix is common to both plans. The export includes changed counts by seed, visit, hour, hospital and type under warningSupply.uncertain.rows[].audit. A net increase can hide losses even within one hospital.

Run `node calendar_shift_test.js` for accounting and mismatch checks and `python -B multi_delay_browser_test.py` for browser and download checks. These fictional pack counts measure coverage only. They establish no clinical benefit or treatment priority.

### Selective correction and changing growth assumptions

In the [calendar](surge.html#scanDelays), compare visit schedules and then select Compare adaptive corrections on matched visits. The adaptive study uses the original Clover visit pattern for both generators. It fits a constant on logistic seeds 0 through 49 and evaluates seeds 2000 through 2049. The adaptive offset subtracts the median forecast-minus-reading error times n / (n + 10), where n counts eligible week 32 reports from the same metric and seed released strictly before issue in common calendar hours.

A separate challenge uses seeds 3000 through 3099. The experimental selective rule requires six earlier reports and at least 80 percent of all earlier errors with the same nonzero sign. Otherwise the original prediction stands. These thresholds are illustrative. Each seed compares logistic curves, increments and a switch from logistic to increments after half the weekly pairs, rounded up. The switch is by enrollment pair. It does not change a single pregnancy midway. The rule cannot see generator labels. It can still receive delayed errors from the earlier group.

The table shows all eligible forecasts or just the later pairs. Original, adaptive and selective mean absolute errors in millimetres include unchanged cases. The projection download includes both subsets and individual decisions in adaptiveStudy. No correction is promoted. Run node calendar_bias_test.js and python multi_delay_browser_test.py for timing, thresholds, model assignment, aggregation and export checks.

### Testing a forecast correction on separate histories

After comparing synthetic schedules, select Test forecast corrections on separate histories. For each schedule and measurement, take the median week 32 reading minus last forecast on matched logistic histories from seeds 0 through 49. Freeze that offset and add it to the last prediction for seeds 1000 through 1049. These fixed seeds override the interactive seed. Test means pool eligible errors across seeds. The improved count in the export counts seeds with lower mean absolute error.

Transfer applies each frozen offset to the same eligible original week 32 records generated with growth increments under the original visit templates. Both generator and schedule change, so the comparison cannot isolate either effect. No offset changes the main forecasts. Empty training sets produce no adjustment. The projection download includes biasStudy after running the test. Run node calendar_bias_test.js and python multi_delay_browser_test.py for median reconstruction, held-out error calculations, missing coverage and browser export replay.

### Challenging the growth assumptions

Choose Logistic curves under Calendar growth generator to test a different synthetic trajectory while leaving the increment predictor unchanged. For pregnancy week w the generated size is scale times L divided by (1 + exp(-k times (w - midpoint - shift))). The hypothetical triples (L in millimetres, k per week, midpoint in weeks) are (365, 0.138, 21) for head circumference, (390, 0.128, 24) for abdominal circumference and (83, 0.135, 24) for femur length. Shift is a shared normal draw with standard deviation 0.75 weeks. Log scale adds shared and measurement-specific zero-mean normal draws with dimensionless standard deviations 0.025 and 0.015. These constants are illustrative and uncalibrated.

Generated reading error controls the standard deviation of additive normal errors separately from the forecast's assumed scan spread. Matching seeds preserve schedules, missing visits, release times and reading error draws across generators. The exported histories include generator and noise. Run node calendar_mismatch_test.js to compare both generators across seeds 0 through 49 with assumed spread 2 millimetres and generated error standard deviations 2, 5 and 10 millimetres. Output gives measurement, generator, generated spread, earlier and later mean absolute errors in millimetres and number of seeds with lower later error. Only Clover week 32 supplies paired predictions. These synthetic comparisons cannot establish clinical accuracy.

### Individual synthetic scan histories

The [calendar](surge.html#scanDelays) draws one history for every profile and pair, for each of the three measurements. Change History seed to resample. Keys include profile, pair, week and purpose so expanding the calendar preserves existing random draws. Schedules and missing measurement weeks still come from two templates. The synthetic histories share release times. Growth and reading errors use separate keyed streams. This changes prior seeded abdomen and femur values while preserving head draws.

With the default increments generator the first latent size uses the invented profile value as its mean and an assumed standard deviation of three percent. Later supported gaps use the existing growth increments and variance in velocity.js. Generated reading error defaults to the forecast scan spread in millimetres and can be overridden. Delay draws follow the calendar settings. Growth never changes bookings. The shared hold draw can affect all histories together.

Each forecast uses measurements released strictly before its visit. The table shows supported forecasts even if the target reading is missing. Scoring stops at the last calendar review. In the projection export, histories.until is in hours from Aster's first pregnancy week zero. Each record's release is in hours from that individual's pregnancy week zero. The same growth assumptions generate and forecast these measurements, so observed interval coverage is a software check only. Run node calendar_histories_test.js and python multi_delay_browser_test.py.

### Shared scan calendar

In the [reporting delay panel](surge.html#scanDelays), shift Clover by up to 20 whole weeks relative to Aster. Choose one to twenty pairs of synthetic schedules. Each pair repeats both profiles' eight combined visits one week after the previous pair. These are repeated plans, not independent biological histories. The first Aster schedule defines the calendar. At elapsed hour 168 a review includes arrivals at the next week boundary. Rows span first through last scheduled week.

Shared starts use the hourly site limits. The optional background reserves the selected network schedule once, aligning the chosen encounter's arrival with its counterpart in pair one. Its own network booking is excluded. Other assigned ultrasound starts are fixed and excluded from pending counts. The original local plans still supply earliest start times and may already incorporate local waiting. Each start occupies one hourly slot. Earlier bookings go first, then earlier pairs, then Aster. Reporting time does not occupy a slot.

The separate total omits all added waiting. The projection export includes all waits and reservations, even when the display lists only the first eight delays. Booked and release times are hours from the first Aster pregnancy's week zero. Wait is added time in hours. Release includes this wait.

A report stays pending until its scheduled finish plus its configured hold, an independent uniform whole-hour delay and a possible extra hold. The extra hold occurs half the time, independently per report or jointly for all visits. Each weekly distribution sums independent pending indicators conditional on the shared decision when applicable. The calendar export contains the plans, performing sites, scheduled releases before extra delays and weekly probability mass indexed by pending count. Weekly distributions alone cannot establish the chance of a peak across weeks. No scan values are used. Run node scan_calendar_test.js and python multi_delay_browser_test.py.

### Overlapping reports across pregnancy visits

The [reporting delay panel](surge.html#scanDelays) also follows one pregnancy at the chosen elapsed hour after each visit through the selected week. Earlier visits use their own configured schedules. Only the last visit compares network routes. Each history reuses its earlier hold choices across all reviews, so the peak counts simultaneous pending reports at review times only. A release exactly at review clears the work. Unassigned scans count separately. A released missing reading cannot supply a measurement.

The workload export includes counts indexed by pending reports, latest visible measurement week and peak pending count. Divide each count by workload.total. Every assigned earlier scan participates when the extra hold is positive, even if its reading is missing. This can give more histories than the forecast calculation, which skips holds that cannot change a visible value. Both weight their respective patterns equally. Run node multi_delay_test.js and python multi_delay_browser_test.py.

### Outstanding scan updates by forecast history

The reporting delay panel in [the surge simulator](surge.html#scanDelays) groups histories by the selected encounter's current scan status and latest visible scan week. Each arrived and assigned encounter contributes one outstanding update until its ultrasound report is released. Reports released at the review hour count as released even with a missing measurement. Other encounters contribute only schedule times. Their measurements are never read by this calculation.

The shared scenario enumerates the same extra delay in whole hours for all current reports. The independent scenario convolves the other encounters' pending probabilities while conditioning on the selected history. Both use a uniform delay from zero through the chosen maximum. Earlier holds affect the selected history only. The projection export includes shared counts in backlog.rows[].histogram indexed by outstanding updates. This is simulated reporting workload, with no conversion to diagnostic or treatment demand. Run node report_delay_test.js and python report_delay_browser_test.py.

### Simultaneous site surges

In [the surge simulator](surge.html#demand), set the additional requests per affected site, hour, chance per active site and chance of sharing one draw. The latter mixes independent site events with a single network event at the same marginal probability. Both percentages are fictional whole numbers from zero to 100. These settings apply only to the network misses table. They do not change individual trajectories or the original shipment optimizer.

For each arrival schedule the comparison enumerates every subset of active blood count sites. Frozen routing, local queues and fixed supplies allow the single-site queues to be combined. This would cease to hold with shared staff or dynamic transfers. Expected total misses stay constant under this coupling because misses add across sites. The 95th percentile is the smallest count covering at least 95 percent of probability mass. The fixed shipment export includes each outcome under risk.rows, with probability given by mass divided by risk.scale. Run node demand_test.js and python demand_browser_test.py to check the calculations and export.

### Combined cost, demand and reliability stress

The final capacity panel filters by the original equipment and relative cost limits. It then tests a uniform price increase with the same spending cap. No currency or price distribution is assumed. Four demand groups each include 12 schedules, grouped by the hospital receiving clustered requests. By default, processor and link failure probabilities independently take their selected value or that value plus the selected percentage-point increase, capped at one. The within-set and between-set dependence settings remain fixed. Coincident endpoints count once. The panel reports the lowest all-on-time probability across these discrete cases, with one limiting scenario. The default omits intermediate probabilities. Other demand patterns remain outside the comparison. The displayed ordering puts affordable designs first, then higher minimum success and lower cost. Equipment mask breaks remaining ties.

The optional grid samples five equally spaced levels per failure probability, including the capped endpoints. The dependence search minimizes each group score over sharing and copying probabilities from zero to one at every sampled pair. Copying enters linearly, so its endpoints suffice. Full copying gives a linear score in sharing. With independent sets the score is quadratic in sharing because two affine mask weights multiply. The planner checks endpoints and any interior convex minimum reconstructed from the endpoints and midpoint, ignoring curvature below 1e-14. The scenario count covers distinct rate pairs times four groups. Outcomes between grid points remain unknown.

Run `node observation_capacity.js` to regenerate the planner. The demand field in observation_budget.json holds four success counts per timing pattern in hospital order 19 through 22. Run `node observation_robust_test.js` and `python observation_capacity_browser_test.py` for reconciliation, direct timing checks, spending boundaries and interactive tests.

### Beyond the last scan

Open [the interactive growth stress test](observation_shift.html) locally. Rebuild with `node observation_shift.js`, then run `node observation_shift_test.js` and `python observation_shift_browser_test.py` (Playwright with Edge).

Five seeded cohorts share 211 appointment histories. Each case has a fixed week 36 head circumference forecast using readings available at day 120. Select a queue and reading history to inspect coverage and signed errors. Changing the outcome controls leaves predictions unchanged. At persistence 1 the last standardized deviation carries forward. At zero it comes from a fresh draw. The simulator combines those matched components with weights equal to persistence and the square root of one minus persistence squared. The variation multiplier scales that combined deviation. A final additive shift moves all outcomes equally in millimetres. The histogram rescales vertically to its tallest bar.

The separate earlier-outcomes panel compares four adjacent cohort pairs. Within each pair, the first 10, 50 or 211 available synthetic outcomes in stored order supply the mean signed forecast error. Shift only adds this to the original mean and bounds. Refit also uses the absolute centered error at one-based rank ceiling of 0.8 times (count plus one) as the new half-width. This is an empirical sensitivity comparison with no coverage guarantee. The selected change can persist, end or begin between cohorts. Each pair resets, so a reused cohort can have a different role and scenario across pairs. Growth outcomes are assumed exact and immediately available from the earlier group. The paired experiments share schedules and cannot establish real temporal performance.

The selector reserves 0, 10, 25 or 50 cases from the front of each new cohort in stored order. Those positions are excluded from every scored method even if forecasts are missing. Among usable reserved cases, the selector compares paired interval scores for each historical correction against the original. It chooses the largest positive mean improvement after subtracting the selected multiple (one, two or three) of the sample standard deviation of the paired improvements divided by the square root of the usable count. Fewer than five usable cases or no positive result retains the original. The reading filter applies only to evaluation. This heuristic has no statistical guarantee. With 25 reserved cases under unchanged assumptions, it switched in three of twelve overlapping queue and cohort comparisons and worsened aggregate interval scores in all three queues. Selection remains opt-in.

For a matched evaluation, choose the fixed last 161 cases. Positions between the review cutoff and position 50 are unused. Run `node observation_switch.js` to reproduce `observation_switch.json`, then `node observation_switch_test.js` for checks and summaries. Each line gives scenario, review count and three pairs (number of switches, mean original minus selected interval score in millimetres) ordered by increasing penalty. A positive difference favors selection. The experiment pairs 40 fresh cohorts without reuse, with three queues sharing outcomes within each of 20 pairs. The 60 decisions per setting are correlated. Review counts measure available evidence, not elapsed time.

At 25 reviews, increasing the penalty from one to two reduced unchanged-scenario switches from nine to one but also reduced sustained-shift switches from 54 to 41. Three standard errors missed every increased-variation change at all three checkpoints. No threshold was promoted. Small review sets can show nearly identical paired gains and artificially small estimated uncertainty.

The Gradual row averages corresponding means and endpoints. For each correction, square the positive part of the mean interval score gain. Divide that square by itself plus the squared penalty multiplier times the sum of the squared standard error and one square millimetre divided by the review count. The latter term is an experimental regularizer. Allocate the larger of the two resulting fractions to corrections, split in proportion to their fractions. Keep the remainder on Original. Zero gains or fewer than five usable checks give Original full weight. Averaged endpoints have no guaranteed coverage.

Run `node observation_switch.js --blend` to reproduce `observation_blend.json` with a separate set of 40 seeded cohorts. Run `node observation_blend_test.js` to check the weights, held-out isolation and a replayed pair. The printed columns give scenario, review count and mean interval scores in millimetres for Original, Selected and Gradual at penalty one. This comparison uses the same final 161 cases in each pair. The three queues overlap. Gradual helped under sustained displacement at 10 and 25 reviews but was worse when displacement first appeared. It remains a comparison only.

The sequential panel replays completed outcomes in stored order. The baseline holds until the chosen onset position. Each eligible signed residual in millimetres is divided by ten millimetres. Three cumulative sums add the scaled residual minus 0.5, its negative minus 0.5, or its magnitude minus 1, each floored at zero after each update. These are experimental constants. The first crossing is retained even if later evidence reverses. The detector receives only the next error. Forecasts are fixed before replay and assume access to cohort scan contrasts. The release slider applies only to this panel and models completion order of final outcomes, not real reporting times.

Run `node observation_alarm.js` to reproduce `observation_alarm.json` and `node observation_alarm_test.js` for prefix isolation, counterexamples and a replay of the first seed. Each line reports threshold, scenario, false or premature signals, detections and median eligible outcomes through detection among detected runs for Keep place. Forty fresh cohorts of 211 cases share schedules and the same outcomes across queues. Changed scenarios begin at position 81. No signal under stable conditions counts as quiet. Early signals are excluded from detections. A crossing after onset establishes timing only. The experiment cannot establish a cause, a disease signal or a real-world false alarm rate.

Report arrival experiment. Run `node observation_arrival.js` to reproduce `observation_arrival.json` and `node observation_arrival_test.js` to compare the 7,200 replays. The same 40 seeded cohorts from the sequential panel receive four matched schedules. One event occurs per synthetic step. Reports arrive immediately, ten steps later, after a uniform integer delay from zero through twenty, or with that same variable delay and a 25% chance of loss. Loss and delay draws use the cohort seed plus 47. Ties use event order. Step 231 drains the pending reports. The displayed schedule counts cover all cases, while scoring respects the selected group. Loss counts are simulator knowledge withheld from the detector.

An early crossing precedes receipt of any eligible changed outcome. A mixed crossing occurs on an older report after at least one changed outcome. Neither counts as detected. Elapsed steps are arrival step minus onset step, so immediate detection can take zero steps. The separate changed-report count includes the crossing observation. The test prints schedule, scenario, false alarms, early signals, mixed signals, detections, misses and median elapsed steps among detections for Keep place at threshold six. Changes in which cohorts signal can affect that conditional median.

Hospital outage mode alternates sites 19 through 22 in first-seen order, skipping exhausted sites and retaining the original order within sites. Use No outage within this mode for the matched baseline. Other delivery modes keep the original site-grouped order. The outage starts inclusively and ends just before start plus duration. At each step a new report joins the shared queue if its site is affected. Other sites report immediately. Service then releases the oldest queued reports up to the selected capacity outside the outage. One report-step means one report waiting at the end of one step. Summing those counts equals the sum of arrival delays. The replay extends until all reports arrive.

Run `node observation_outage.js` to reproduce `observation_outage.json` and `node observation_outage_test.js` for checks. The printed columns are affected site count, recovery capacity, clearance step, report-steps, detections and median elapsed steps among detections. The summary uses Keep place, positive displacement and threshold six. Across the original 40 cohorts the outage spans steps 71 through 110 with change at 81. The 6,000 replays share cases and schedules. A step has no assigned real duration. This models report processing only. It does not simulate clinical staffing, physical transport or a real hospital service rate.

Network routing experiment. Choose Hospital outage and recovery, then Local only, Pooled or Neighbor lending. These three policies use identical rotating processing opportunities across all four sites. For example, two slots per step alternate between sites 19 and 20 on odd steps and 21 and 22 on even steps. Offline processors lose their slots. Remote work requires both sites to be connected at processing time. Remote eligibility depends on report age. The minimum age adds no separate transport time and a waiting report can still be processed locally. Pooled processors take the oldest eligible report in slot order, a greedy policy without an optimality guarantee. Neighbors process local work first, then offer unused slots to the oldest eligible reports from adjacent sites on a ring. The ring is illustrative. The original recovery model gives unaffected hospitals immediate service and is excluded from matched comparisons.

Run `node observation_routing.js` to reproduce `observation_routing.json` and `node observation_routing_test.js` to check slot ownership, local priority, handoff timing, adjacency, waiting and report counts. The 135 schedules reuse 40 cohorts under stable and positive displacement scenarios at threshold six with Keep place. The test prints policy, total report-steps, maximum delay, remote report count, detected runs and median elapsed steps for the two-slot scenario with sites 19 and 20 offline and minimum remote age three. Missing local capacity is simulated. No reports are sent to other systems.

Link disruption experiment. In a network policy, choose disconnected hospitals separately from disabled processors. Each disconnected site can still use working local processing slots. Completed reports wait in a per-processor queue. Each connected step releases the oldest completed reports first, including newly completed work if capacity remains. Temporary reconnection opens a single step on every fifth or tenth disrupted step. The detector receives reports only after upload. Total waiting includes both processing and upload delays. Only the upload count contributes to the separate upload report-steps measure.

Run `node observation_links.js` to reproduce `observation_links.json` and `node observation_links_test.js` to check connectivity, capacity, retained reports and delay accounting. The 120 schedules reuse 40 cohorts with unchanged and positive-displacement outcomes. Processing outages cover steps 71 through 110 and link disruptions cover steps 71 through 130. Two slots rotate each step and remote work requires age three. The replay uses Keep place and threshold six. Test output gives schedule identifier (disabled processor count, policy, disconnected site count, reconnection period and upload capacity), total waiting, upload waiting, maximum buffered reports, remote count, detections and conditional median elapsed steps. Simulated transfers are instantaneous when eligible. Storage is unbounded in that comparison. The experiment does not model actual infrastructure or patient data.

Finite storage experiment. The network panel can limit completed reports held per processor. A full buffer at the start of a step prevents processing there even if an upload later frees space. The slot counter includes every scheduled, operational slot excluded for this reason, including slots that might otherwise be idle. Unprocessed work remains in an unbounded input queue. Completed reports upload in oldest or newest completion order. Simultaneous arrivals at the detector retain case order. The displayed peak includes reports immediately before uploads.

Run `node observation_storage.js` to reproduce `observation_storage.json` and `node observation_storage_test.js` to reconstruct the buffers and verify delivery order. The 48 schedules reuse 40 cohorts and three outcome scenarios. Sites 19 and 20 lose connectivity for steps 71 through 190, with optional reconnection every fifth step. There are no processor outages. Two processing slots rotate across hospitals per step, remote work requires age three and each connected site uploads one report per step. The test prints configuration, report-steps, maximum wait, remote processing count and detections under positive displacement for intermittent neighbor lending.

With two completed-report slots per site, oldest-first and newest-first both accumulated 643 report-steps but maximum waits were 14 and 122 steps respectively. Under oldest-first delivery the two-slot policy used eleven remote transfers versus two with unlimited buffers. Changing storage also changes routing opportunities. The model excludes input storage limits, data expiry and transfer costs.

Shared intake experiment. Network policies can limit the number of admitted reports awaiting processing. Origin sites retain deferred requests without a storage bound. At each step, intake fills before processing and vacated places reopen on the next step. Oldest admits in request order. Ready prefers the oldest request with a currently eligible processor, falling back to the oldest request. Eligibility does not reserve a processing slot. Aged restores priority to the oldest waiting request once it has waited twelve steps. This is a priority threshold, not a deadline. The site table includes ongoing waits capped at the current step. Intake and total waits both start at the request step. Received counts refer to uploads.

Run `node observation_intake.js` to reproduce `observation_intake.json` and `node observation_intake_test.js` to verify admission limits, queue accounting and site timings. The 72 configurations share 40 cohorts and three outcome scenarios. Sites 19 and 20 cannot process at steps 71 through 110 and lose connectivity at steps 71 through 190 with optional reconnection every fifth step. Two slots rotate per step. Each site stores two completed reports and uploads one per connected step. With neighbor lending and intermittent links, eight oldest-first intake places reduced total report-steps from 2044 to 1910 versus unlimited intake. The longest waits at sites 21 and 22 increased from one step each to 17 and 16 steps. This comparison concerns synthetic reports only.

Hospital reservations. For an intake of eight or sixteen places, compare shared admission with one reserved place per hospital or an equal four-way split. Strict reservations leave unclaimed protected places empty even when other requests are deferred. Lendable reservations first admit requests from sites below their share, then fill spare places. Borrowed places are never reclaimed by eviction. The admission rule applies within eligible requests. An unused place-step counts an open intake place after admission and before processing while requests remain deferred. This is distinct from idle processing capacity.

Run `node observation_reservation.js` to reproduce `observation_reservation.json` and `node observation_reservation_test.js` to check reservations, individual wait times and the shared baseline. The 60 configurations reuse the intake experiment's scenarios with oldest eligible admission. In the eight-place neighbor comparison with intermittent connectivity, one strict place per hospital raised uploads by step 120 from 99 to 103, but increased total report-steps from 1910 to 2044. Lending produced 102 uploads by step 120 and 1976 report-steps. Final throughput was 211 in all three. These are repeated synthetic schedules, not independent hospital observations.

Adaptive reservations. In a network policy, select a demand cluster and Recent demand with 8 or 16 intake places. A 48-request window moves one site's requests to the front without altering within-site order or overall arrival rate. Each site starts with one target place. For each additional place, maximize the site's count in the last 16 requests divided by its current target plus one (the denominator is target + 1). Ties favor the lower site number. Use the current request and shorter histories during startup. After arrivals end the last window stays fixed. These are lendable admission priorities with no eviction or maximum wait guarantee.

Run `node observation_demand.js` to reproduce `observation_demand.json` and `node observation_demand_test.js` for order, capacity and future-input checks. The 144 matched settings cross four cluster sites, three start positions, three routing policies, two intake limits and two link schedules from the reservation experiment. Each compares shared, equal lendable and adaptive lendable admission. These deterministic logistics comparisons use one schedule per setting because forecast outcomes do not affect routing. Relative to equal lending, adaptive total waiting was lower in 23, higher in 35 and unchanged in 86. Maximum intake delay reached 126 steps under both lendable policies. The cluster changes case ordering in the detector panel. Comparisons of signals across different cluster settings therefore also change which cases experience the simulated shift.

Intake wait audit. Optional long-wait priority admits the oldest eligible request at the next opening once its wait reaches the target. It overrides lendable targets, preserves strict reservations and cannot evict existing work. The display counts waits strictly above the target, including ongoing waits capped at the replay step.

For any step b, examine requests starting at a and due by b. Admission precedes service. Requests meeting the target must have been processed by b minus one or occupy intake at b. For each site, optimistic service from a through b minus one is bounded by scheduled active slots and by completed storage plus possible uploads. Ignore competing work and assume empty storage. Requests restricted to local processing or continuously disconnected from request through b minus one can only use their origin. Take the larger of the network-wide service deficit and the sum of positive origin-specific deficits. If it exceeds intake, the excess is a lower bound on missed admissions. Use the largest single witness without adding overlapping windows. This is a necessary condition only. The calculation assumes the given processing policy and schedule. It cannot determine how much added capacity would suffice.

Run `node observation_deadline.js` to reproduce `observation_deadline.json` and `node observation_deadline_test.js` for 192 small exhaustive local comparisons and checks against both policies. The small solver permits abandoning missed requests, making it optimistic. The 144 demand settings use equal lendable shares at targets of 12, 24 and 48 synthetic steps. At 24 steps, 80 settings had capacity contradictions. The original rule missed the target in 99 settings and long-wait priority in 97. Late request counts increased from 6644 to 8775 across repeated scenarios. The priority rule remains off by default.

These are hypothetical changes after week 30. They establish sensitivity to unobserved changes and cannot identify their causes. The repeated schedules do not represent 1,055 independent hospital histories.

### Held-out interval calibration

Run `node observation_recalibration.js` to regenerate the output in `observation_recalibration.json` and `node observation_recalibration_test.js` for rank, baseline, subgroup and historical checks. This experiment uses the day 120 comparison below with the week 30 reading included. For each queue, 20 fresh cohorts determine a symmetric margin in millimetres. Sort the larger of lower bound minus target and target minus upper bound. Take the one-based rank given by rounding 0.8 times (sample count plus one) upward and floor the selected distance at zero. Freeze the margin before scoring 40 other cohorts. Each fit uses 50 resamples. The known comparator uses the generating measurement error settings directly.

The earlier Keep place sample covered 3316 of 4220 outcomes even with known settings. The fresh evaluation covered 79.76% with the original mixture and 79.98% after widening. Two other queues had slightly worse interval scores after widening. Keep the original forecasts. The repeated schedules and shared calibration data within cohorts limit generalization. No coverage guarantee is implied.

### Synthetic forecast coverage

Run `node observation_coverage.js` for the 500-draw reference run and `node observation_coverage_trials.js` for 20 additional seeded cohorts with 50 resamples per forecast. Their standard outputs are saved in the corresponding .json files. Run `node observation_coverage_test.js` to check scoring, missingness, isolation and totals.

At day 120 all 211 scheduled cases have a hypothetical week 30 reading. The both group also has a week 24 reading, while secondOnly lacks it. Each queue reuses the same generated trajectories, with additive increments from week 18 and two synthetic readers (3 millimetres of error standard deviation, half the variance shared across visits within reader). Each forecast uses the first reader and estimates reliability from other complete pairs. Before and after differ only by access to the selected case's week 30 value. Both use day 120 calibration. This comparison cannot represent an earlier live forecast.

The week 36 target is simulated head circumference. Coverage counts inclusive hits in the central 80% interval. Width, mean absolute error and interval score are in millimetres. The score adds ten times the distance outside the interval to its width. Lower scores are better. Fixed uses one reliability estimate and mixture averages over resamples. Audit counts include repeated fits using overlapping calibration cases. The queue comparisons share outcomes and repeated trials retain the schedule. These simulations do not establish clinical calibration.

Run `node observation_uncertainty.js` to reproduce `observation_uncertainty.json`. This separate sensitivity study uses the head circumference readings of synthetic case index 16 at day 120. The reader generator uses a standard deviation of 3 millimetres and 50% shared variance. Each queue supplies its own complete paired contrasts, excluding the selected case. For a single measurement type, pool the two visit variances equally and constrain the estimated shared fraction to the growth model range of 0 to 0.95. The audit counts lower and upper boundary adjustments as below and above. Any unsupported resample suppresses the mixture.

The fixed estimate uses all eligible pairs. The mixture combines 500 equally weighted forecasts after resampling whole cases with replacement. Values are week 36 millimetres, with low and high at the 10th and 90th percentiles. The withoutSecond comparison withholds only the selected case's week 30 reading while retaining the same calibration cases. These intervals measure sensitivity under synthetic assumptions. Their coverage and usefulness for real decisions are unknown. Run `node observation_uncertainty_test.js` for release, exclusion and resampling checks.

The optional repeat-reading audit generates two hypothetical independent readers with equal error variance per case. Only released visits contribute. Within each visit the difference cancels common size and any bias common to both readers. The estimated single-reader standard deviation in millimetres is the sample standard deviation of differences divided by the square root of two. For cases with both visits, twice the centered cross-product sum divided by the total centered sum of squares estimates the fraction of error variance shared across visits. Negative estimates remain visible. Missing replication or zero paired variation leaves the fraction unknown. The audit never changes forecasts or queue assignments.

Run `node observation_repeats_test.js` for exact examples and a 200-seed synthetic recovery check. With a 50% shared fraction, the 10th and 190th ordered estimates under Keep place were 15.6% and 75.8% across 200 runs with 23 paired cases. These are simulation results only.

The error correction panel runs the same partial-change experiment with the baseline forecast, matching just the measurement standard deviation, matching just the persistent variance fraction, or matching both. These are known generator parameters supplied to the forecast for sensitivity testing. No estimation of measurement quality from actual records is implied. Duplicate settings reuse the same score. Run `node observation_corrections_test.js` after rebuilding. With only one follow-up scan, the persistent fraction must leave results unchanged at fixed total error. Without follow-up scans neither adjustment should affect results.

The partial-change test also varies the fraction of measurement error variance shared between visits (0, 50 or 90 percent). Each metric has its own persistent offset. Independent error is scaled by the square root of the remaining variance fraction. The total variance is fixed for each error scale. The baseline forecast assumes independent 3-millimetre errors. The shared-error scenarios use the same path and error seeds as the independent scenarios. They are paired sensitivity checks. The stress test checks marginal second moments, cross-visit error products and cancellation of the common offset.

The partial-change stress test uses five additional paired seed sets and initial persistence of -0.6 or 0.6. After week 30 persistence stays constant, weakens to one third or changes sign at one third magnitude. All rules are fixed before scoring. The forecast assumes independent 3-millimetre errors. The generator uses 3 or 6 millimetres with the same random draws. Worst mean score takes the maximum over the three outcomes after averaging each over batches. This is a synthetic sensitivity check, with no empirical probabilities. Run `node observation_stress_test.js` after rebuilding the replay.

The adaptive panel is a separate three-pattern experiment with constant persistence -0.8, 0 and 0.8. It begins with equal prior weights and retains all joint likelihood evidence from available scans. Before the week 30 measurement the three likelihoods coincide. Future-only differences cannot be inferred from identical earlier histories. Five new seed pairs in observation_adaptive.js test continued and sign-flipped persistence against the same forecast with independent 3-millimetre errors. Changing the simulated persistence does not change case weights. Rebuild with `node observation_replay.js`, then run `node observation_adaptive_test.js` and the replay browser test. These synthetic checks do not estimate real-world frequencies.

### Individual observation replay

After generating both outreach comparisons run `node observation_replay.js` and `node observation_replay_test.js`. Open [the replay](observation_replay.html). This retrospective example maps one fictional pregnancy per twice-missed request with second miss on or after day 42. A cohort is not a patient identifier. Day zero is week 18. An invented external week 24 report becomes available only after an attended third offer plus the selected delay. A separate optional week 30 scan on day 84 uses invented head circumference, abdominal circumference and femur length of 276, 259 and 56 millimetres before the same case offsets. Its release delay is independent of outreach. This scan consumes no simulated capacity. The application embeds four projection states and displays the one allowed by the review day. Simultaneous releases share one history row. Select Unavailable to reproduce the single-report replay. Run `python -B observation_replay_browser_test.py` with Playwright and Edge for browser checks. The case library uses later events for retrospective selection. Do not use it as a prospective performance sample. Size offsets vary the Clover fixture by up to four millimetres for circumferences and one for femur length. The projection uses the existing individual growth model. No real patient linkage, clinical calibration or diagnostic inference is established.

The replay also embeds the existing maternal blood count and pack supply functions. Run `node observation_blood_test.js` and the browser test after rebuilding. Each trial and each of weeks 24 and 32 starts an independent laboratory workload using only the retrospectively selected requests. Within a trial, sort by site, cohort and planned day before numbering. Assign laboratories by the remainder of site plus cohort divided by three, in Harbor, Valley, Ridge order. Each laboratory starts one job per hour. Assumed reporting durations are 8, 36 and 4 hours respectively. The shared example uses fictional Clover hemoglobin values of 114 and 116 grams per litre. The default varies them by a deterministic offset keyed to site, trial, cohort and planned day (up to 9 grams per litre), plus a wave-specific offset (up to 4 grams per litre). These are invented variations without population calibration. The week 32 supply override can remove all packs or provide 20 opening packs per laboratory. Change is available only after both reports. Its sensitivity range subtracts the extreme allowed reading values in opposite directions and assigns no probabilities. Laboratory supply controls report availability only. They do not update fetal growth. Embedded fixtures are visible in the file and the review clock controls presentation only.

Run `node observation_gaps_test.js` after the replay build. The gap panel covers the two ultrasound and two maternal blood reports only. A case has a gap for a modality when any collection due at review lacks a released report. Collection starts at midnight on the modeled day. Each wait stops at release or review, whichever comes first. Per-case totals add concurrent waits separately. These are accumulated report hours, not elapsed patient time or severity. Future collections and the initial growth anchor are excluded. The retrospective case selection precludes population estimates.

The missing-scan table compares central 80% week 36 interval widths in millimetres. Widths are generated using value-neutral placeholders under the fixed linear Gaussian model. Measured values affect the means, while the observation pattern and assumed covariance determine the widths. A missing report's individual reduction holds other reports fixed. The combined reduction uses all due scans together. Before day 84 this excludes week 30. The library average includes cases with zero reduction. These are model sensitivity estimates without empirical accuracy claims. Recheck value independence if the growth model changes. The replay tests compare every width against all four case-specific projection states for each metric.

Ultrasound reliability controls use error standard deviations of 1, 3 or 6 millimetres per later reading and persistent variance shares of 0, 50 or 90 percent. The same settings apply to all three metrics, with separate persistent offsets per metric. The default is 3 millimetres and zero shared variance. Week 18 starting uncertainty stays fixed. The nine settings reuse the same fictional readings. A persistent offset cancels in differences between readings of the same metric, so larger shared variance can sometimes narrow the projected interval. This does not establish real measurement quality. The generated profiles reuse identical growth inputs by case offset. Regenerate and rerun the replay tests when changing case features.

The coverage panel compares nine assumed error settings with nine generating settings on 2,000 paired synthetic paths. It uses the selected case's released scan pattern with a separate week 18 anchor of 149, 125 and 26 millimetres. Growth seed 73103 and error seed 48571 stay fixed. Each comparison shares growth and error draws. Coverage is the proportion of week 36 outcomes within the central 80% interval. The projection assumes correlation 0.5 between standardized growth-rate deviations in successive six-week intervals. The generator tests -0.5, 0, 0.5 and 0.9 before and after week 30. Four constant scenarios and twelve changes share the same draws. Only the final six-week growth interval responds to the late setting. The unchanged comparison holds the initial persistence through week 36. The fully matched benchmark receives the transition in advance and provides no evidence of change detection. Both matched changes persistence and measurement errors to the generating settings. Matching only measurement errors retains persistence 0.5. All settings reuse the same underlying random draws. This excludes selection effects. It does not validate forecasts against actual pregnancies. Rebuild with `node observation_replay.js` and run `node observation_calibration_test.js` to check all 15,552 coverage cells and reproduce thirteen configurations using direct individual fits.

The queue priority table fixes a one-day delay, two attempts and 50 percent synthetic attendance. Oldest orders by the earliest known miss. First ranks unoffered requests above retries. Rotate moves to the next waiting cohort after each offer and uses oldest first inside a cohort. All preserve the daily standby budget and the same per-request attendance draws. The 14-day first-offer measure includes only misses known by day 106. A request with no offer in that window contributes 14 days to the capped mean. The day-120 totals include later misses. The cohort table pools positions across repeated site runs. The cohort positions carry no demographic meaning.

Generate with `node allocation_queue_priority.js` after the standby simulation and run `node allocation_queue_priority_test.js` before rebuilding the scheduling report. Generation checks the original ledger and first policy totals against the saved standby experiment.

The standby extension adds possible returns for open designated requests. The original ledger remains the baseline. Cancellations become known on the planned date. A moved visit retains its appointment, and a missed opportunity becomes known on attendance or request opening, whichever is later. Daily offers use spare capacity after reservations, original bookings and extra same-day completions. A missed offer consumes its slot. Order is by earliest known miss, then planned date and cohort. The minimum delay applies before each offer. The assumed 50 percent attendance uses deterministic draws keyed by site, trial, cohort, planned day and attempt. The 100 percent scenario is an optimistic comparison. All scenarios assume same-day contact. Open requests on day 120 are partitioned into waiting, next eligible beyond the horizon and out of attempts. The same cases recur across scenarios.

Run `node allocation_standby.js` after generating the individual ledger and `node allocation_standby_test.js` before rebuilding the report. The generator checks that the original ledger is unchanged.

The individual request ledger starts from Early scheduling. Each designated visit opens one request at the start of its planned block. Cohort substitutions leave that request intact. If the designated individual receives a repeat as a substitute in a later block, credit the earlier request without consuming another slot. Additional repeats take remaining daily capacity in planned-date order with cohort number breaking ties. They can increase the number of repeats beyond the earlier per-block limit. These actions preserve original bookings and do not simulate a return after a missed visit. Outstanding requests are split by cancellation, attendance before opening and lack of spare capacity. The substitute count overlaps those categories. Generate with `node allocation_repeat_ledger.js` after eligibility and run `node allocation_repeat_ledger_test.js` before building the scheduling report.

The individual visit table preserves synthetic identities by cohort, planned day and within-day index through moves and cancellations. Designation uses the first planned case on the booked day or the earliest planned case in an unbooked block. Empty blocks have no designation. Designation is a scheduling convention only. Any and Same block allow substitutes, while Designated only never does. Hold accepts the designated case whenever present in the request block and permits substitutes beginning on the planned day. Rules prefer the designated visit when present. A substitute completes a cohort request but never counts as the designated visit. The unrestricted totals replay the earlier attendance experiment. Run `node allocation_eligibility.js` after attendance generation, then `node allocation_eligibility_test.js` before regenerating the report.

The attendance uncertainty section of [Repeat scheduling](allocation_repeat_budget.html) starts from end-of-block preferences and reassigned bookings generated from expected arrivals. Each cohort has 120 expected visits. Deterministic rankings move 20 or 40 percent of visits to another date or cancel them without replacement. The shared variant uses common date and within-day rankings across cohorts. Each site has 12 trial calendars per disruption setting and one unchanged reference. These reuse the same planned bookings.

The operational policies receive actual presence one day at a time. Repeat requests belong to cohorts, so any arriving case in the same cohort can fill a booked slot. Early allows a later booking to be fulfilled today and releases its future slot. The comparison assumes immediate availability of present cases for repeats. The retrospective maximum sees the entire actual block. Counts measure scheduling access only. Run `node allocation_attendance.js` and `node allocation_attendance_test.js` after generating irregular calendars and before rebuilding the report.

The fixed-capacity arrival comparison holds all sites at 120 days and 1,440 cases. In the independent calendar, 120 arrivals per cohort are assigned to days using deterministic hashes of site, cohort and case index. Clustered arrivals share the same site-wide day counts across all 12 cohorts. The simulator assumes known arrival calendars. Each cohort requests one repeat per block. Only the first arriving case on an occupied day is eligible. The matching method can reassign accepted requests to other eligible dates in the same block. It seeks maximum request count without optimizing travel, delay or forecast quality. This comparison reports logistics only. Measurement error changes on the original site day and future bookings use completed pairs only.

After generating the repeat budget and staggered calendars, run `node allocation_irregular.js`, `node allocation_irregular_test.js` and `python -B allocation_repeat_budget_report.py`. The checks include exhaustive small assignments, capacity accounting, searches for remaining augmenting paths and steady calendar replay.

The competing demand comparison in [Repeat scheduling](allocation_repeat_budget.html) starts 12 cohorts together or one day apart. Each cohort runs for 120 days, creating 120 or 131 site days. Other work optionally reserves one slot on days one, three and five of each seven-day cycle. All days are open in this comparison. The extra days also change total capacity. A cohort books its block on its own first day of that block. Other cohorts cannot displace existing reservations. Only completed readings enter subsequent decisions. The calendar shifts arrival streams as a whole. Within a cohort, one case still arrives per day.

After the shared scheduling simulation run `node allocation_staggered.js` and `node allocation_staggered_test.js` before building the repeat budget report. The 576 synchronized plans without competing demand replay the existing open-site scenarios.

The shared staffing section of [Repeat scheduling](allocation_repeat_budget.html) treats each of sets 19 through 22 as a site with 12 concurrent cohorts. Every open block has one request per cohort. Fixed dates discard collisions. Flexible dates use the nearest available day in the block, earlier on ties. Bookings prioritize fewer completed repeats and rotate ties. A moved repeat belongs to the case arriving on the assigned day. The simulator updates future decisions from completed pairs only. Closure removes entire blocks from demand. Daily capacity counts repeat slots exclusively.

The 60-day waiting metric includes cohorts that never receive two usable post-change repeats, assigning them the full 60 days. The report separates these counts from mean forecast scores. Fixed and flexible scheduling assume fully synchronized blocks and interchangeable repeat slots. These are synthetic stress assumptions. Generate with `node allocation_shared_repeats.js` after the repeat budget data and run `node allocation_shared_repeats_test.js` before building the report.

[Changing scan reliability](allocation_reliability_shift.html) reuses the fifth set. Third-scan error doubles or returns to its original level for arrivals from day 61. The simulator keeps fourth reports pending across the change. Compare all completed repeat pairs with the most recent four pairs under uninterrupted access or an outage on days 61 through 80. Both modes retain earlier fourth-report history and skip missed repeats. Only standard fourth-report access is used. The simulator assumes one arrival per day per cohort and immediate repeat results. A repeat comprises three measurements and counts once per case. This is a synthetic sensitivity test.

The switch timing tables count each of the 12 cohorts once. The evaluation assigns guarded widening as the target for original error and adaptive widening for doubled error. These are experimental labels. The selector sees neither. Delay counts days since day 61 to first target selection among switchers only. Always read this alongside misses and mean days off target over the full 60 days. Matched controls preserve the initial error level, repeat schedule and any outage. A departure counts when the selector moves from the control target to the other method. A cohort may start off target, return and later depart again.

Confirmed uses the same last-four estimate but waits for two consecutive completed updates proposing a change. Their windows overlap. A contrary update clears the proposal. An outage leaves it pending. No additional repeats are requested. In the every-tenth recovery scenario without an outage, departures under unchanged doubled error fell from three cohorts to one of twelve. Mean days outside the recovery target increased from 30 to 40.8. With the outage, only three confirmed selectors switched by day 120 versus seven using the last four directly. Across all eight combinations of direction, cadence and availability, confirmation increased mean days outside target. This is a synthetic tradeoff, with no default change.

Confirm rise requires two consecutive completed updates proposing adaptive widening and accepts guarded widening immediately. Confirm fall reverses those requirements. Decisions use only earlier completed pairs. The timeline selector changes the final column only. With every tenth case repeated and no outage, confirming only a rise produced 29.2 mean days off the recovery target and three of twelve cohorts departing the stable high-error target. Confirming only a fall produced 40.8 days and one departure cohort. Neither directional rule lowered the original forecast's mean interval score after recovery in any of the 12 combinations of population, repeat cadence and outage. These combinations reuse the same synthetic cases.

The report age table limits evidence used to widen intervals. Each forecast includes only released reports whose age is strictly below the indicated limit. The 30-report prior, growth model, selection and repeat schedules are unchanged. The 15-day release and 45-day scan limits produced identical aggregate rows under this calendar. With the last-four selector, seven days from release reduced score against full widening history in all 12 rising-error and 12 falling-error settings. Against the original forecast it improved 12 and two respectively. These settings share cases. Expiration also increases the effective influence of the prior.

The matched report counts comparison keeps as many reports as were released in the last seven days. The spaced control takes the midpoint of each equal segment of released history in release order. Fixed prior weight is 30. Scaled prior weight is 30 times retained count divided by total released count, preserving the full-history prior fraction. Empty samples leave the original interval unchanged. The guarded margin still uses the retained reports. With the last-four selector, recent beat spaced in 12 of 12 recovery settings under both weights. Under deteriorating reliability it won three with fixed weight and zero with scaled weight. Fixed beat scaled for recent reports in all 24 comparisons. These results reuse cohorts and one deterministic sampling rule.

The sixth synthetic set uses 1,440 fresh cases with disjoint path and measurement seeds. Trend chooses spaced reports when the last two completed pairs have greater estimated reading variance than the preceding two. It uses recent reports on ties and before four pairs are available. The widening method uses the last four pairs throughout. Only earlier completed pairs inform either choice. Error direction is reserved for generating and scoring scenarios.

With the fixed prior, recent beat spaced during deterioration in 11 of 12 settings on set six compared with three on set five. During recovery the counts were eight versus twelve. Across the fresh recovery scenarios, recent won more often but averaged 0.011 millimetres worse than spaced. Trend beat the original forecast in all 12 deterioration settings and none during recovery. These reused scenarios do not support choosing a universal method. Generate with `node allocation_retention_trend.js` and check with `node allocation_retention_trend_test.js` before rebuilding the report.

Sets 7 through 14 replicate the sixth experiment on eight disjoint seed manifests. Each set has 1,440 synthetic pregnancies. Only arrivals on days 61 through 120 are scored. The primary comparison averages each method's mean interval score over 12 settings within each error direction and population, giving equal weight to each population. The report also offers individual settings. The repeated measurements and settings share cases. The range across populations is descriptive.

Recent scored lower than spaced on four of eight populations during deterioration and six during recovery. Trend scored lower than original on all eight during deterioration and none during recovery. The corresponding average trend minus original scores were -0.0524 and +0.0759 millimetres. No selection rule is promoted. Generate with `node allocation_retention_replication.js` after the sixth set and run `node allocation_retention_replication_test.js` before building the report. The generator uses four local worker threads and saves aggregate scores with seed manifests.

Recovery reset retains Trend until two earlier completed pairs are available. It uses the original interval whenever the variance estimate from the last two pairs is at most twice nominal. Otherwise it uses Trend. This changes the interval for one forecast at a time and preserves all history. The control does not require additional repeats. Sets 7 through 14 informed the design. Sets 15 through 18 use new growth and measurement noise seeds with unchanged simulator assumptions. During recovery, reset lowered interval scores relative to Trend on all four fresh sets but lost to the original on all four. During deterioration it beat the original on all four and beat Trend on one. No default has changed.

After generating the retention replication data, run `node allocation_recovery_reset.js` and `node allocation_recovery_reset_test.js` before building the report. The generator uses four local worker threads. The test checks earlier output preservation and reproduces set 15.

The repeat access audit divides days 61 through 120 by the number of post-change pairs available before each forecast. It uses sets 15 through 18. The forecast rule never sees this retrospective count. A same-day repeat first contributes tomorrow. The four schedules reuse cases. The contribution column divides each stage's total reset minus original interval score by the full number of observations, so stage contributions sum to the overall paired difference before rounding. The earlier stages also occur sooner after the change, so their differences cannot isolate a causal effect of adding a repeat.

After generating reset results run `node allocation_repeat_access_audit.js` and `node allocation_repeat_access_audit_test.js` before rebuilding the report. Four worker threads reproduce all four populations and the test reconciles the stages to the preceding results.

Run `node allocation_reliability_shift.js`, `node allocation_reliability_shift_test.js`, `node allocation_switch_timing.js`, `node allocation_switch_timing_test.js`, `node allocation_width_expiry.js`, `node allocation_width_expiry_test.js`, `node allocation_recency_controls.js`, `node allocation_recency_controls_test.js` and `python -B allocation_reliability_shift_report.py` after generating the fifth set.

The fifth set tests a choice between guarded and adaptive forecasts. Each 120-case cohort contributes 12 or 24 repeat readings at scan three. Before each forecast, estimate relative reading variance using the mean squared paired difference divided by twice the nominal variance across three measurements and earlier pairs. Select adaptive only after at least two earlier pairs and a ratio strictly above two. Otherwise use guarded. The method assumes immediate availability of scheduled pairs, one error setting per cohort and the existing synthetic noise model. Both schedules lowered scores against original in all 15 doubled-error settings and none of the 15 original-error settings. Rebuild with `node allocation_repeat_switch.js` after generating guarded results, before generating the report. Test with `node allocation_repeat_switch_test.js`.

Rebuild with `node allocation_mixed_growth.js`, `node allocation_access_repeats.js`, `node allocation_access_holdout.js`, `node allocation_mixed_calibration.js` then `python -B allocation_mixed_growth_report.py`. Check with `node allocation_mixed_calibration_test.js`, `node allocation_access_holdout_test.js`, `node allocation_access_repeats_test.js`, `node allocation_growth_mixture_test.js` and `node allocation_mixed_growth_test.js`.

Choose **Try a surprise staffing shortage** to compare Day by day with Same-day staffing notice. Both use actual slots through today and published closure backup schedules. Only the second assumes full staffing for future ordinary shifts. This masks future even-day losses in dispatch, while the upstream repeat planner still has its original inputs. In the example, the first day is closed and all five ordinary slots are lost on even days through day ten. With advance notice, three transfers save at least 60 aggregate request-days across four replays. With same-day notice, no transfers are booked. These are synthetic stress settings. The network test compares 144 schedules against a separate reconstruction of full staffing after closure.

The daily control panel updates the summary, daily ledger and case table together. The default positive five-millimetre shift is a stress example. No prevalence, monetary cost, clinical urgency or effect on outcomes is assumed. Rebuild with python -B allocation_queue_report.py after verifying the capacity snapshot. The builder checks the recorded source hashes and embeds the current queue, allocation and screening functions. Run node allocation_queue_test.js and python -B allocation_queue_test.py to check the queue and the offline page.

**Highest minimum timely share** is an optional fourth priority. After protecting initial joint access and the number always served, rank plans by the smallest timely fraction across pregnancies and surge starts. Break ties by more guaranteed timely reports, lower cost and more guaranteed initial readings. Each fraction divides reports ready strictly before the next visit by eligible reports for that pregnancy. Final visits have no next deadline and stay in place. The floor field records one limiting case and surge week.

For each surge the balancing heuristic swaps one timely and one late slot from the same follow-up submission week. It compares sorted fractions from lowest to highest and accepts the best strict improvement until no single swap improves that list. This assumes known future visit schedules and unchanged processing capacity after the initial disruptions. It can reduce access for some cases and change which measurements arrive first. Global optimality and clinical benefit are unknown. The selected replay records swaps using zero-based case and measurement indices. Run node allocation_fair_test.js to check processing slots, final visits, report totals and proportional ranking.

**Balance within error limit** is a retrospective follow-up reporting mode for the selected staffing plan. The limit is a nonnegative increase in mean absolute error in millimetres. For each measurement and visit subtract the original queue error from the balanced error on matching simulated paths. Use the full balanced queue when the largest difference is at or below the limit across all pregnancies, forecast revisions, growth assumptions and timing pairs. Otherwise enumerate subsets of the balancing log in the original order. Apply the same one-based positions to each queue, ignoring positions beyond its log. Reject combinations that need a ticket touched by a skipped swap or fail to improve sorted timely shares in a changed queue. Among passing combinations compare all pregnancy and timing shares from lowest to highest, then prefer the smaller maximum error increase. The search stops with an error above ten logged swaps. Enable **Include other single transfers submitted in the same week** to also consider transfers outside the log when full balancing exceeds the limit. Blank and invalid limits retain the original queue. The default limit is zero. A single decision preserves shared slot assignments. This experiment uses simulated outcomes and cannot establish performance on unseen pregnancies. Staffing rankings and the initial review remain unchanged.

The optional search pairs one timely report with one late report for a different pregnancy from the same submission week. Both must have a subsequent visit. Both tickets must have the same timing classification across all timing pairs. A transfer must strictly improve the sorted individual timely fractions in every queue. The search omits identical logged choices. It can exchange different measurements, which the synthetic model treats as equal workloads. This option alone evaluates the new transfers individually. The original queue remains the fallback. Run python -B allocation_transfer_test.py to check a 20-credit scenario with a 9-millimetre limit.

**Recalculate pairs of transfers sharing a pregnancy** is an optional, slower advance search. Select it before running Plan before disruptions. In Balance within error limit enable additional single transfers to include the joint schedules. The separate-pregnancy checkbox independently enables disjoint combinations. Full balancing still takes precedence when it passes.

The search tries every pair of additional single transfers with a common pregnancy and four distinct report tickets. Each ticket is identified by pregnancy, hospital submission week and measurement. Both swaps apply to the original queue. The resulting sorted timely fractions must improve in every timing. Each changed case uses its joint release schedule to replay the forecasts under all modeled growth assumptions. Identical schedules reuse one calculation. Each pair receives its own error audit. The table retains trade-offs between sorted timely shares and the three error measures defined below. No search over three or more overlapping transfers is performed.

In the export sharedEvaluated counts eligible pairs and shared contains the retained schedules. When replayDecision.queueSource is shared, match replayDecision.shared against each candidate’s two transfer records. The candidate sourceIndex selects the corresponding entry in each path’s prefixSources. Run python -B allocation_shared_test.py for a synthetic example with two transfers from the same case in different weeks.

**Also combine transfers involving separate pregnancies** extends the optional search. Each pregnancy can participate once. For each directed pair the planner compares three maxima before generating combinations. These are the initial forecast error increase, the longitudinal increase under baseline growth and the longitudinal increase across all 22 growth assumptions. All transfers for that directed pair shift one timely reading between the same two pregnancies. With disjoint cases their effects on timely shares are independent and the combined worst increase is the largest constituent increase. These assumptions rely on fixed slots, no shared forecast state between pregnancies and unchanged workload. The planner enumerates disjoint groups of two or more retained transfers. Within each search family the table discards a schedule only when another has equal or better sorted access and no larger increase on any of these three measures. Exact ties retain a single representative. The simulator recalculates each retained combination to check all three maxima. The full balancing sequence still takes precedence if it passes. The search excludes combinations with overlapping pregnancies and mixtures of new transfers with logged swaps.

The export records matchingsEvaluated before filtering and combinations after filtering. For a selected combination match replayDecision.combined to the list on the candidate. Each case reuses its own participating transfer’s forecast or the original forecast if unaffected. Run python -B allocation_matching_test.py for the 20-credit example with two additional scan requests. Run python -B allocation_subset_test.py for the 22-credit fallback and slot checks.

For this option the export records includeTransfers in replayDecision. When queueSource is transfers, match the transfer object against the transfers list. The week is the hospital submission week. The from case gives the earlier slot to the to case. Case and measurement indices start at zero. Use the selected candidate’s sourceIndex with path.prefixSources to retrieve its forecast.

The export under budgetSearch.observed records errorAudit.maximum, a limiting witness and the count of comparisons after identical forecast paths are deduplicated. For full balancing or the original schedule, replayDecision.queueSource selects queues or alternateQueues. These correspond to followups.queued and followups.paired respectively. For partial balancing match replayDecision.cap in prefixes or replayDecision.positions in subsets, according to queueSource. Read path.prefixSources[candidate.sourceIndex] to find that pregnancy’s followups entry. Identical release schedules reuse existing calculations. Run python -B allocation_subset_test.py for a five-swap experiment where only swap two passes a 1.4 millimetre limit. Outside this mode replayDecision is null. Run node allocation_error_audit_test.js and python -B allocation_advance_test.py to exercise direction, invalid comparisons, limits and fallback.

**How does balancing change forecast error?** appears under Continuing hospital queue in the future observation replay. Pick a timing pair, pregnancy, review week, measurement and growth assumption. Each row compares original and balanced follow-up scheduling at the selected staffing level. Both calculations use the same initial readings, simulated growth paths and measurement noise. Change equals balanced minus original mean absolute error in millimetres. Higher error is worse. Errors compare predictions to simulated sizes and do not establish performance on actual pregnancies. This comparison does not affect staffing selection.

The exported followups.queued contains the active schedule. The corresponding followups.paired contains the other schedule's gestational weeks, release weeks and updated errors in the same measurement and visit order. The matching queue's balance field identifies the active schedule. Run python -B allocation_advance_test.py to compare both directions against separate selected runs at the same staffing level for the baseline growth assumption and first timing pair.

**Who receives reports before the next visit?** compares each pregnancy across the displayed winners for one hospital surge week at a time. Each difference subtracts the selected plan's timely count for that same pregnancy and week. A report released in the week of the next visit is too late for that projection. The export stores individual reports under each alternative’s caseStarts, grouped by surge and pregnancy. The visit, release and next fields use gestational weeks. Measurement indices 0, 1 and 2 refer to head circumference, abdominal circumference and femur length respectively. These counts measure report availability only. With 20 credits, zero extra requests, zero pause weeks, immediate scan reports and one week of blood reporting delay, switching from lowest cost to timely follow-ups adds 27 timely readings. Run python -B allocation_advance_test.py to check both directions.

**Plan before disruptions** compares every affordable staffing plan paired with each of the 66 built-in scan queue orders. Every pair is held fixed for all 96 timing combinations below. No readings are exchanged in response to observed timing. By default the search maximizes the minimum number of cases with both results, then the count of individual cases retaining both results at every timing, then minimum scan reading count, then the minimum number of follow-up readings released strictly before the next scheduled visit across surge starts, then minimizes spending. Remaining ties favor higher total joint access over all timing pairs, then enumeration order. The table shows the best order per staffing plan. The follow-up column excludes final visits. The export records each surge count under each plan’s followup.starts. Laboratory pauses do not affect this scan queue. All original submissions precede follow-ups and have identical arrival counts across orders, so each weekly scan capacity needs only one follow-up evaluation per surge start. The export records every order's summary and every timing outcome for each staffing plan's best order.

**Weekly** uses the winning fixed plan's staffing. In each hospital week from zero through seven the queue simulator supplies the scan jobs that could be processed that week under each order still compatible with prior processing. The decision sees those candidate jobs, earlier commitments and which blood results have been released through the current week. It first maximizes newly scanned cases with blood results, then all newly scanned cases. A processed reading counts as a commitment even while its report is pending. Ties prefer the fixed order when available, then catalog order. This is a heuristic. Its final commitments must match an existing order. It cannot exchange earlier readings.

Expand **Inspect weekly scan decisions** to select a timing pair. The trace lists available blood results, scan jobs processed and how many orders remain compatible. The comparison uses the same staffing for all three policies. The main individual forecast panel remains tied to the fixed example. Inside the weekly trace, select a pregnancy and hospital week to inspect that policy’s synthetic readings, pending count and visit-three forecast. Weeks zero through three show observations only. At week four the forecast starts with the available readings and the original anchor. Later reports trigger revisions through week seven. The weekly model intervals are unadjusted. They differ from the separate calibrated widths in the fixed panel. Each outcome’s `paths` array indexes `budgetSearch.observed.paths` by case. Identical case and release schedules share a path. Run `node allocation_forecasts_test.js` for release timing and future-report removal checks. In the export, `budgetSearch.observed` records the weekly trajectories. Run `node allocation_weekly_test.js` to check processing against queue replay and compare actions across identical observation histories. The test uses grouped forward as a fixed reference to stress the tie rule, while the browser selects the best fixed order for the tested workload grid.

**Possible growth paths** appears in the weekly trace from visit two. Each revision samples 1,024 joint paths from the scanner model's conditional distribution of three sizes and their standardized growth rates. The simulation propagates persistent rate deviations with correlated Gaussian innovations at scheduled visits through week 40. The last scheduled week varies with the case. Values represent simulated sizes in millimetres. The chart connects visit estimates and provides no within-visit interpolation model.

Select a measurement and an interval scope. The default shows the 10th and 90th percentiles separately at each visit. The second option fits a band for one measurement over every visit. The third fits simultaneous bounds for all three measurements at every visit. The median and twelve examples stay fixed across the three displays. Shading only applies at the scheduled visits.

For each fitting path the simulator computes its largest absolute distance from an interval midpoint, divided by that interval's half-width, over the selected scope. The 80th percentile of those maxima, floored at one, scales half-widths in that scope. The baseline check uses 1,024 additional draws from the same synthetic model with a separate generator state. It counts paths inside every visit for the selected measurement and inside every visit for all measurements. The target applies to the chosen scope. The check is a model consistency experiment and cannot establish population coverage.

**Future growth assumption** changes the synthetic check paths after visit two. The original fit, released readings, posterior distribution, median and interval bounds stay fixed. Across scenarios, draw indices share the same starting state and future random shocks. The chart shows twelve check paths with a common vertical scale across scenarios. First exits count each missed path at the earliest scheduled visit where any of the three measurements leaves its selected interval.

The baseline uses the configured growth-rate persistence. Alternative dimensionless persistence coefficients of 0 and 0.9 change how much of the previous standardized rate deviation carries forward. The spread scenario multiplies future rate deviations by 1.5. Slower and faster scenarios shift each future interval's mean rate by minus or plus half its reference standard deviation in millimetres per week. These are synthetic sensitivity tests without disease-specific interpretation. Exported `futures.bands.stresses` entries contain parameters, paired examples, first-exit counts and coverage for each scope. Run `node allocation_stress_test.js` to check paired shifts, first exits and coverage across the eight cases.

Choose **All visits and measurements · six assumptions** to fit a common band across the six single scenarios. Each scenario uses the same original interval centers, half-widths and fitting draw indices. The largest of the six fitted whole-path scale factors sets one width multiplier for that revision. The displayed widening compares this band with the original simultaneous band. Check draws are separate from fitting draws. Coverage can fall below the 80 percent target even for a fitted scenario.

The **High persistence + wider spread + slower growth** check is excluded from the six-setting and paired-change fits. It applies persistence 0.9, a 1.5 multiplier to rate deviations and a downward shift of half a reference standard deviation simultaneously. This tests a limitation of fitting each change separately. In the eight-case experiment with 16,384 check paths per case, coverage under combined changes ranged from 64.7 to 86.9 percent. The offline interface uses 1,024 check paths and its values can differ. These stress scenarios have no assigned clinical frequencies.

Choose **All visits and measurements · include paired changes** to add eight two-factor combinations to the original six settings. The grid crosses rate persistence (0, 0.5 or 0.9), spread multiplier (1 or 1.5) and mean shift (−0.5, 0 or +0.5 reference standard deviations). The largest fitted multiplier across 14 settings defines a single band. The width comparison uses the six-setting band as its denominator. The remaining four settings change all three factors and never enter the paired-change fit. These checks share random draws across settings. They are separate from fitting draws, and the previously examined three-way scenario remains exploratory.

For each case, the interface reports the weakest whole-path coverage across the fitted settings and separately across excluded settings. The export stores the two-factor checks in `futures.bands.interactions.pairs`, the three-factor checks in `futures.bands.interactions.excluded` and the expanded bounds in each metric's `pairBand`. The earlier `withheld` entry repeats one excluded scenario for compatibility. Run `node allocation_interactions_test.js` to verify the split, nested widths, exit counts and coverage across eight synthetic cases.

Choose **All visits and measurements · 18 fixed settings** to include all four three-factor combinations. Width is compared with the paired-change fit. The 18 settings remain constant through each simulation. Four additional checks switch parameters after the first projected visit. They test the original model switching to high persistence, wider spread and slower growth, the reverse transition, a reversal from slower to faster growth, and a switch from zero to high persistence. In the latter two checks the other parameters retain their combined values. The simulated sizes and standardized rate deviations carry forward across the change.

All four transitions stay outside every fit. They reuse the same check draws across scenarios to isolate the effect of switching. They are synthetic sensitivity tests. In the eight-case experiment the lowest whole-path coverage for a switch was 71.6 percent despite fitting all fixed settings. Inspect `futures.bands.grid` for scale factors and transition checks, and `gridBand` on each metric for the bounds. Run `node allocation_grid_test.js` to check the fit split, unchanged first visits, rate-shift continuity and whole-path coverage.

**Replay new observations at future visits** compares the original forecast mean with a sequential estimate for each measurement. The default synthetic follow-up experiment assumes immediate release and independent Gaussian reading errors with the configured noise standard deviation in millimetres. It is separate from the preceding queue simulation. The update uses the baseline fitting trajectories to estimate covariance between visits. It treats each measurement separately. At each visit it scores the predicted size against the simulated size before adding the noisy observation's residual times the precomputed gains to later estimates. The fixed forecast and its plotted bands are unchanged.

Errors are mean absolute errors in millimetres. A flag means the absolute difference between the noisy reading and the sequential estimate exceeds two predicted reading standard deviations. Flags occur even under unchanged assumptions. They do not identify a disease or prove a change. Every reading updates the next forecast regardless of flag status. A switch after the first projected visit can first affect the second reading and therefore can only inform the third forecast onward. Two-visit trajectories have no such third forecast.

Use **Follow-up reporting** to compare immediate release with the applied scan reporting delay, a missing first report, or a first report held until one week after the second report. The last two options also apply the scan delay. A forecast at the start of a visit uses only reports released in earlier weeks. A report arriving the same week cannot affect that prediction. The replay reconstructs each forecast from the original fitted covariance and available reports in release order. A late report never rewrites an earlier prediction. Missing reports contribute neither a value nor a flag. Scores use simulated sizes even when a report is unavailable. The flags and example readings are retrospective, with the release week shown separately. These delay-only options do not include new queue congestion.

**Continuing hospital queue** extends the weekly policy's scan queue beyond hospital week seven. Previously submitted jobs remain ahead of new work even when their reports missed the initial review. Processing slots stay fixed and the three weekly background requests continue. Each future visit through gestational week 40 submits three measurement jobs. Within a submission week, background jobs enter first, then one measurement for every attending case in roster order before the next measurement. Processing continues until all follow-up scan jobs have been served. A reporting delay then applies to each result. This can put the release after the final forecast visit. The ledger stops at the last follow-up processing week and may still contain background work.

**Additional limit for late reports plus follow-ups** optionally filters the schedules retained by the first search. Blank leaves the original limit alone. A nonnegative value sets the largest permitted increase in combined mean absolute error in millimetres relative to the original queue. Both limits must pass. The comparison covers the scheduled visits, three measurements and all represented pregnancy and timing combinations under the original growth model by default. Select All 22 growth assumptions to enforce the same limit across 18 fixed settings and four changes after the first projected visit. Repeated pairs of identical replays count once. Both longitudinal scopes participate in screening transfers, shared pairs and combinations before the interactive limits are applied. This does not revisit the choice of staffing or initial ordering. It leaves staffing and the initial review unchanged.

In budgetSearch.observed.rollingSchedules, selected, alternate and original map each queue key to a list of run indices by pregnancy. Each partial candidate has rollingIndices in the same format. Look up these indices in rollingSchedules.runs. Full balancing has fullAudit for baseline and stressAudit for all settings. Each candidate has rollingAudit and rollingStressAudit respectively. The witness identifies one limiting assumption. The export marks the wider scope with rollingScope set to all. Witness indices start at zero. Run node allocation_rolling_test.js to compare the cached results to a separate replay and python -B allocation_rolling_test.py to check the selected schedule and limit in the browser. The latter also enumerates every disjoint group of exported additional single transfers in the 20-credit fixture, checking access and error bounds against the retained combinations.

**Which reports changed forecast error?** in the weekly pregnancy panel compares four baseline forecasts on 1,024 matched synthetic trajectories per case. The first freezes evidence at the initial review. The second adds original reports as they arrive. The third adds new follow-up readings to the frozen evidence. The fourth uses both. Each forecast uses only earlier releases. The scanner model conditions on the original readings available by the cutoff. Each measurement then uses its own earlier follow-up readings with independent simulated noise. A new original report triggers reconditioning from the original scan dates and a fresh replay of available follow-ups. No observation is applied twice.

This retrospective comparison generates future sizes conditional on the complete synthetic original scans. Those outcomes and the follow-up noise are held fixed across all four forecasts. They are separate from the samples used to estimate forecast covariance. Mean absolute errors are in millimetres. By default the comparison uses the staffing winner’s weekly queue. In Balance within error limit mode it follows the selected redistribution schedule. The final columns compare the combined forecast error with the original queue. Future growth assumption changes the displayed longitudinal comparison independently of the additional limit scope. The forecasts use the original growth model while the simulated outcomes vary across assumptions. Each run stores the per-assumption visits under scenarios and keeps visits as the baseline view. In each latePaths record, rolling stores the seeds, release schedule, eligible original indices, follow-up weeks used, first combined prediction and paired errors. Run node allocation_rolling_test.js for equivalence with on-time reports, strict timing, reproducibility and missing follow-up checks. Its mixed timing example is a constructed schedule independent of queue capacity.

**Late reports and follow-up forecasts** under Original reports only compares the original review projection against a rolling projection that includes delayed reports from those visits. Select a pregnancy, timing pair and measurement in the weekly policy panel. The starting review stays fixed at hospital week seven even when inspecting earlier weekly snapshots. For each scheduled projection, the scanner model conditions on original readings released strictly before that visit. Late reports retain their original measurement dates. Reports released on the visit week first become eligible at a later visit. The table isolates late arrivals by excluding all newly collected follow-up measurements. The separate growth ensemble, queue balancing and error limits do not incorporate these revisions.

Each queue's initial array records hospital release weeks by pregnancy, visit and measurement, flattened to six entries per pregnancy. In budgetSearch.observed, each outcome’s latePaths array indexes the shared latePaths records by pregnancy. Each visit lists its gestational week, hospital week, zero-based indices of all used reports and the subset added since review. The frozen and updated projections use millimetres. Run node allocation_late_test.js and python -B allocation_late_test.py for the timing and browser checks.

The weekly replay checks its earlier commitments before projecting follow-up reports. It carries the queue workload forward, but the forecast at initial review remains based on the evidence visible then. Late reports from the original two visits consume capacity without being added as new follow-up observations. Staffing comparisons score follow-up timeliness. Detailed individual forecast replays use the selected staffing plan. The export links each outcome's `queueKey` to `budgetSearch.observed.queues`. Its ledger uses hospital weeks. Each job also records its gestational release week. Run `node allocation_continuation_test.js` to check capacity conservation, unique jobs, timing and forecast inputs.

The scenario export stores delayed modes under `followups` and the corresponding weights in `futures.sequential.schedules`. Run `node allocation_delays_test.js` for immediate parity, same-week exclusion, missing observations, out-of-order replay and delayed forecast error checks.

The export stores the reading noise seed and update coefficients in `futures.sequential` and per-measurement results in each check scenario's `updates`. Run `node allocation_sequential_test.js` to verify a hand-calculated update, future observation exclusion and synthetic forecast error comparisons. Rebuild the browser worker after editing `allocation_sequential.js`.

The export stores each scale factor, the limiting scenario and width ratio in `futures.bands.robust`. The excluded check is in `futures.bands.withheld`. Run `node allocation_robust_test.js` for width, nesting and whole-path coverage checks.

The export stores seeds, sample counts, factors, check counts, visit bounds and the first twelve fitting examples under each revision's `futures`. Examples reuse random numbers across revisions. Run `node allocation_bands_test.js` for path alignment and larger synthetic coverage checks, `node allocation_ensemble_test.js` for comparison with analytical predictions and `node allocation_forecasts_test.js` for future-report removal. Rebuild the offline worker after changing the sampler.

The timing comparison holds staffing fixed for each row and permits the same 66 orders on both sides. One policy chooses one order before any interruption. The other can choose an order for each timing pair with perfect information. Neither uses exchanges. The second policy is a theoretical upper bound because it can use information unavailable at scheduling time.

For the timing-informed calculation, the smallest of the per-timing access maxima sets the attainable minimum. The search checks which subsets of the eight cases can retain access at every timing while meeting that floor. Among the largest feasible subsets it maximizes minimum readings and then total access. Each timing counts once. The export includes the selected orders, cases gaining or losing access and all timing outcomes under `informed` for each staffing plan. The comparison panel uses the fixed winner's staffing. Forecast details still describe the fixed order only. Run `node allocation_informed_test.js` to check the optimization against exhaustive small examples and replay selected orders.

This mode ranks access only. It ignores the exchange widening limit and calculates forecast widths only for a lowest-access example of the selected plan. Comparisons with the adaptive search also change the allowed queue orders and ranking criteria. They cannot isolate the benefit of advance knowledge. Rebuild the browser worker after changing `allocation_advance.js`. Run `node allocation_advance_test.js` for direct access replay and `python allocation_advance_test.py` for browser and export checks.

**Search all start weeks** tests each affordable reservation against all 96 combinations of scan surge start (weeks 0 through 7) and laboratory pause start (weeks −4 through 7). The entered start weeks are replaced by this grid. Workload size, pause length, reporting delays and the widening limit remain fixed. Exchanges are chosen separately for each timing. This assumes the disruption is known when choosing exchanges. The grid counts include equivalent starts when an interruption is disabled. They carry no probability weights.

The plan ranking maximizes minimum joint access, minimizes peak individual widening, maximizes minimum scan readings and then minimizes cost. The displayed minimum blood count may occur at a different timing. The selected example has minimum joint access, breaking ties by greater widening and then fewer readings. Load puts that row's example timing in the draft. A slider change filters only the example. Rerun the timing search to change the limit across the grid. The export includes each row's outcomes and the intersection of case names with both results across its selected schedules. That intersection describes the chosen exchanges and can change under other ties.

Run `node allocation_timing_test.js` for the zero-widening queue comparison and `python allocation_timing_test.py` for the interactive ranking, export and reset.

Reproduce a custom plan with `node allocation_steps.js 4 2 8 2 1 20`. After the two reporting delays, supply scan, laboratory, standby and budget in that order. Explicit reservations use a null choice index and export the plan directly. The saved snapshot retains its original priced choice. Run `node allocation_reservations_test.js` for default queue parity and staffing effects, then `python allocation_resources_test.py` for rejection, recalculation, export and reset.

Rebuild `src/allocation_snapshot.js` with `node src/build_allocation.js` and rebuild the offline worker with `node src/build_allocation_worker.js` after changing simulation sources; `tests/allocation_bundle_current_test.js` fails in the fast tier until both are rebuilt. The browser bundle includes the growth reference data. Run `python tests/allocation_live_test.py` to check cancellation, reset, zero-delay command-line replay and default search agreement with the snapshot. The comparison allows absolute differences below one billionth for widths in millimetres and fractional changes including their aggregate scores. Access, moves, minimum coverage and schedule counts must agree exactly. Run `python tests/allocation_browser_test.py` to check the link, limit boundaries, layout, export and recorded source digests. Digests are taken after converting CRLF line endings to LF, so a Windows and a Linux checkout record the same values; a match establishes identical text for the listed files, not identical bytes.

Run `node allocation_steps.js 4 2` for the exchange search or `node allocation_steps_test.js` for a direct replay check. Arguments give extra laboratory and scan delays in weeks. This uses the second priced choice (index 1) in grouped forward order from the comparison below. The reference is this plan before exchanges, which already serves four cases under the default delays.

An eligible recipient has a blood result but no visible scan reading by review. Restore one reading lost during the surge using a feasible earlier slot. Each displaced reading belongs to a case retaining at least one scan reading. The search checks every combination in that restricted family, including no exchanges. At each joint access count it minimizes the largest individual relative interval widening across the three measurements, then the sum of positive relative increases. Exact ties keep the first schedule encountered. A change of 0.15 means 15 percent wider. These objectives omit within-deadline delays and do not assign clinical value to measurements.

The report gives the unmodified baseline, counts tested and one replayable selection per level. Move fields person and donor index the baseline array from zero. Index and other identify the respective scan readings from zero in visit order. Null weeks indicate readings unavailable by review. Widths use millimetres. The two evaluation blocks are synthetic checks and do not enter selection. The search does not establish optimality across other resource plans, queue orders or unrestricted exchanges.

#### Compare equal-cost resource allocations

Run `node allocation_compare.js 4 2` to generate a report. The two arguments are added laboratory and scan delays in whole weeks from zero through six. Run `node allocation_compare_test.js` for the default regression. This experiment uses the eight cases below with a week-zero scan surge and a two-week laboratory interruption starting that same week. The four original plans each spend 15 fictional credits and reserve six scan slots a week. Each plan replays 65 qualifying queue orders under the added delays. These are the original priced choices, so other allocations may exist.

The summary lists zero-based row indices. Leaders maximize the count with at least one scan reading and a blood result by review. Preserving leaders additionally retain every reading and blood result available by review in row zero and avoid widening any individual measurement interval beyond a numerical tolerance of one billionth of a millimetre. This comparison permits later arrivals within the deadline. Inspect changes for lost and gained readings (indices zero through two for the first visit, three through five for the second, in measurement order). Blood availability affects access counts only. A shared scan forecast is reused only within a run for the same case and visible release weeks. The results describe simulated access and forecast widths only.

#### Compare access across eight synthetic pregnancies

Run `node cohort_calibration.js 82 2 0` for a machine-readable report. Arguments select fitting percentile, number of evaluation blocks and growth branch (zero selects the baseline). Run `node cohort_calibration_test.js` to check the default experiment. The baseline uses the grouped forward queue without exchanges. A second scenario adds 17 scan requests in week zero. A third adds two weeks of reporting delay to that surge. All retain the same reserved capacity. Block 11 fits each case separately in each scenario. Blocks 12 and 13 evaluate the default run.

Check the number of readings before comparing coverage. The groups distinguish zero, one through five, and all six available scan readings. Zero readings means the forecast has no individual scan update. Empty groups have no estimates. Compare widths within the same measurement. Group membership changes with the queue, so inspect matched case names for comparisons. The simulated outcomes share inputs across settings. Treat the counts as stress tests, without interpreting them as independent patient observations or clinical evidence.

Use **Buffered fit** to compare the shared 80% fit with a fitting percentile from 80 through 99 (default 82). Both widths are fixed before evaluation. Choose 1 through 98 successive blocks, wrapping from 99 to 1 and excluding the fitting block. Each measurement's `buffered.blocks` stores both results at all five settings per block. Detailed individual and balanced comparisons cover the first evaluation block only. A wider interval can increase coverage at the expense of precision. The target stays at 80%. These are synthetic sensitivity checks. Reusing evaluation blocks to tune the percentile makes them exploratory.

Each evaluation row exports `initial`, `shared`, `unknown` and five `individual` entries containing counts, width, mean miss and score. The top-level `fitCorrelation` is the displayed choice, with null for matching each row. The complete comparison is exported regardless of the displayed choice.

The next numbered block evaluates the fixed adjustment, wrapping from 99 to 1. Each block uses five batches. A different block can have been explored earlier. The nominal target is not guaranteed on the evaluation block. This diagnostic leaves all schedule rankings and original forecasts unchanged. Use **Export interval experiment** to save the fit and evaluation counts. To reproduce a parsed download named `saved`, run the following in the same simulator version.

```js
const {replay, trial, calibration} = saved;
const steps = calibrateIntervals(sharedPregnancies(replay.inputs), replay, trial,
  calibration.block, calibration.person, calibration.branch,
  calibration.fitPercent, calibration.evaluationBlocks.length);
let step;
do { step = steps.next(); } while (!step.done);
console.log(JSON.stringify(step.value) === JSON.stringify(calibration));
```

Run `node trial_queue_test.js` to generate a two-visit scenario through the hospital queue and compare one case's head circumference errors with direct scanner model calculations. The test uses a synthetic surge at hospital week zero, grouped forward order and review three weeks after the second visit. It does not assign probabilities to the error settings.

**Did the largest gap shrink on new draws?** appears after retesting a seven-scenario trial. The simulator scores the original eligible schedules on the new block and keeps both prior choices fixed. For each growth scenario, the gap is the schedule's maximum error increase minus the lowest such increase among those schedules, in millimetres. The summary compares the largest of seven gaps for each choice. The score difference is the seven-scenario choice minus the single-scenario choice. Negative favors the seven-scenario choice. If the single-scenario choice failed a training constraint under another growth assumption, it still receives a score but its gap is unavailable and it cannot set the benchmark. The export records these values under `retest.gapAudit`. A null audit means the original trial used only one growth scenario.

**Repeat the comparison** runs consecutive blocks when both original choices qualify across all seven growth scenarios. Select at least two blocks within 1 through 99. Each row subtracts the single-scenario choice's largest gap from the seven-scenario choice's largest gap on the same block. The two maxima may come from different scenarios. The summary reports the mean, median, observed range and direction counts using unrounded differences in millimetres. Negative favors the seven-scenario choice. The observed range is descriptive and provides no confidence bound. Stopping a run discards the incomplete comparison.

**Which growth assumptions change the result?** evaluates each scenario alone and then removes it from the seven-scenario comparison. The schedules and eligible candidates remain fixed. Direct is the average score difference within that one scenario. Without is the average difference of maximum gaps over the remaining six scenarios, taking both maxima separately within each block. Both differences are seven-scenario minus single-scenario in millimetres.

The peak columns identify blocks where the scenario reached each schedule's positive maximum gap. Shared maxima count for every matching row. Removing a shared maximum may leave the comparison unchanged. Reversed blocks switch between strictly positive and strictly negative differences. Moving to or from a tie is reported separately. The exported `repeat.influence` contains the underlying per-block values. This describes sensitivity to the particular set of synthetic scenarios and does not estimate their real-world probabilities.

**Export paired comparison** includes the trial, starting replay, each block's scenario scores and the summary. For a parsed download named `saved`, reproduce it with the same simulator version.

```js
const {replay, trial, repeat} = saved;
const steps = repeatGapAudit(sharedPregnancies(replay.inputs), replay, trial, repeat.start, repeat.count);
let step;
do { step = steps.next(); } while (!step.done);
console.log(JSON.stringify(step.value) === JSON.stringify(repeat));
```

Choose **Export fixed schedule retest** to save the original trial, queue replay and retest. Reproduce a parsed download named `saved` using the same simulator version.

```js
const {replay, trial, retest} = saved;
const steps = retestTrial(sharedPregnancies(replay.inputs), replay, trial, retest.block);
let step;
do { step = steps.next(); } while (!step.done);
console.log(JSON.stringify(step.value) === JSON.stringify(retest));
```

Run `node trial_retest_test.js` for the seed checks, fixed selection checks and direct recalculation across four synthetic configurations.

**Export schedule trial** saves all selection scores and the two evaluation results. For a parsed download named `saved`, run the generator below with the same simulator version. Candidate indices begin at zero, with zero denoting the access search result.

```js
const {replay, trial} = saved;
const steps = forecastTrial(sharedPregnancies(replay.inputs), replay, trial.scenario,
  trial.requests, trial.search.protectedMetrics, trial.search.limit, trial.constraint.maxIncrease, trial.constraint.rule, trial.robust);
let step;
do { step = steps.next(); } while (!step.done);
console.log(JSON.stringify(step.value) === JSON.stringify(trial));
```

**Check forecast effects across five batches** compares the interrupted schedule without exchanges, the first feasible match and the highest ranked match examined. It lists cases whose on-time release dates differ, including substitutions that leave reading counts unchanged. Dates use hospital weeks. Results unavailable at review stay hidden. Each batch shares synthetic growth and measurement draws across schedules. The table averages the five mean absolute errors in millimetres and counts batches in which the selected schedule's unrounded error was higher. These counts describe simulation sensitivity only. Forecasts do not influence the search.

**Export forecast effects** includes the replay, search and per-batch errors. Reproduce the audit with the same simulator version and a parsed download named `saved`.

```js
const {replay, audit} = saved;
const steps = searchEffects(sharedPregnancies(replay.inputs), replay, audit.scenario, audit.requests, audit.search.limit, audit.search.protectedMetrics);
let step;
do { step = steps.next(); } while (!step.done);
console.log(JSON.stringify(step.value) === JSON.stringify(audit));
```

To compare alternatives, choose **Pin this schedule**, change the exchanges and choose **Compare schedules**. You can pin the unchanged schedule with zero exchanges. A new interruption scenario clears the pin. The comparison uses the full roster under both schedules, including pregnancies unaffected by either plan. The last row totals readings and cases with joint access. It averages each measurement's mean absolute error in millimetres with equal weight per pregnancy. Equal reading totals can conceal changes in who has access. These synthetic differences do not establish clinical benefit.

**Export comparison** saves both plans, paired forecasts and the starting replay. For a parsed download named `saved`, use `const c = saved.comparison` and replay with `compareExchanges(sharedPregnancies(saved.replay.inputs), saved.replay, c.pinned.scenario, c.pinned.moves, c.current.moves)`.

Choose **Compare affected growth forecasts** to rerun every participating pregnancy once before and once after the full set of exchanges. Both runs include the same disruption and blood reporting schedule. Each uses the case's own review cutoff and the same seeded paths. The table shows mean absolute error in millimetres and counts of simulated outcomes within their own middle 80% ranges. Changing a selection clears the results. **Export affected forecasts** saves the replay, plan and paired results. For a parsed download named `saved`, reproduce `saved.study` with `exchangeForecasts(sharedPregnancies(saved.replay.inputs), saved.replay, saved.study.plan.scenario, saved.study.plan.moves)`. This comparison does not measure clinical benefit.

Select **Export combined schedule** to save the starting replay and the resulting plan. To reproduce it from parsed download `saved`, call `jointExchanges(sharedPregnancies(saved.replay.inputs), saved.replay, saved.plan.scenario, saved.plan.moves)`. Each move uses zero-based case indices `person` and `donor` and zero-based reading indices `index` and `other` in visit order. The plan's release dates are hospital weeks. Each swap preserves the number of slots used each week because all scan tickets share one reporting delay. This models interchangeable slots and excludes chains that reuse a ticket.

The displayed range describes the first simulated path. Coverage counts how many synthetic outcomes fell inside their respective forecast ranges. Neither measure establishes accuracy for a real pregnancy. A case can have both report types available and still lose individual readings.

To reproduce a downloaded comparison, parse it as `saved` and run the following in the pregnancy page console with the same simulator version.

```js
const report = sharedPregnancies(saved.inputs);
const data = compareRoster(report, saved.expanded);
const steps = paidStandby(report, data, saved.prices, saved.settings);
let result;
do { result = steps.next(); } while (!result.done);
const replay = replayDeadline(report, data, result.value, saved.selection);
const rebuilt = deadlineForecast(report, replay, saved.scenario);
console.log(JSON.stringify(rebuilt) === JSON.stringify(saved));
```

### Which reporting delay breaks a deadline?

Under **Replay a priced deadline**, vary the extra ultrasound and laboratory delays independently from zero through six weeks. These hypothetical delays shift all results after processing, including standby results. They leave queue capacity, the selected reservation and its price fixed. A negative service margin means the latest release falls after the deadline. Each missed scenario counts once under scan only, laboratory only or both late. The ordinary-access check is separate and can fail even if the target deadline is met.

For the second-review example, one additional laboratory week causes Aster 4 to miss 18 of 117 combinations under every qualifying order. One additional ultrasound week causes four cases to miss 13 combinations each, with the affected cases changing by order. With both delays, Aster 4 misses either 18 or 29 combinations depending on queue order. In the 29-miss example two combinations have both services late. Counts have no probability weights.

The replay export stores the delays as `selection.scanLag` and `selection.labLag` in weeks. Each case includes service margins and a `late` breakdown. Setting both delays to zero restores the original scenario.

## Does the result persist across simulated batches?

After **Replay paired paths**, choose **Check five batches**. Each batch generates 2,000 paths with different growth and reading error draws. Both schedules within a batch share those draws. The case, release dates, forecast assumptions and experimental settings stay fixed. The five batches include the original run. Their range describes observed simulation variation only.

For Aster 1 in the eight-case example, choose mirrored, head, original review plus three weeks, zero reading error correlation and a change after visit one. Selected minus grouped forward interval scores in millimetres were as follows.

| Persistence | Batch 1 | Batch 2 | Batch 3 | Batch 4 | Batch 5 |
|---|---:|---:|---:|---:|---:|
| −0.8 | −12.387 | −10.545 | −10.998 | −9.918 | −10.454 |
| 0 | 1.168 | 1.383 | 1.058 | 1.528 | 2.412 |

Select a batch number to export its paired paths. The original roster batch stays in `inputs.batch` and the replay batch is in `options.batch`. To reproduce the comparison export, use the iterator instructions below with `repeatRoster` in place of `rosterSweep`.

## Does the average hide an individual tradeoff?

After **Replay paired paths**, select **Compare all cases**. The simulator keeps the same schedule, measurement, review offset, growth switch visit, growth persistence and reading error correlation for every case. Actual gestational weeks can differ. Each row compares against grouped forward. A negative score change means a lower interval score. A negative wait change means fewer accumulated report-weeks through the cutoff. An asterisk means reports remain pending under at least one schedule.

For the eight-case mirrored example below with zero reading error correlation and the growth change after visit one, Aster 1 moved in the opposite direction to the equally weighted mean under both settings.

| Growth persistence | Lower score | Higher score | Tied | Aster 1 score change in millimetres |
|---|---:|---:|---:|---:|
| −0.8 | 1 | 3 | 4 | −12.387 |
| 0 | 3 | 1 | 4 | +1.168 |

Export the comparison before selecting a case to replace the table with its paired replay. To reproduce the export, use the iterator instructions below with `rosterImpact` in place of `rosterSweep`. The counts describe synthetic cases and have no clinical interpretation.

## Does the schedule comparison reverse?

After **Replay paired paths**, choose **Compare 30 settings**. The simulator varies the visit when growth changes, growth persistence and correlation of reading errors. It keeps the case, measurement, review and reporting schedules fixed. Each cell shows the selected schedule's mean interval score minus grouped forward in millimetres. Select a cell to replay that setting or export the entire comparison first. Replaying replaces the grid.

For Aster 1 in the example below, mirrored scored lower in all ten settings with persistence −0.8 and higher in all twenty with persistence 0 or 0.8. Differences ranged from −12.387 to +17.767 millimetres. These settings reuse random draws. Their frequencies do not represent probabilities.

To reproduce the sweep, create the report and schedule comparison as below, then call `rosterSweep(report, comparison, saved.options)`. Call the returned iterator's `next()` until `done` is true. Intermediate values count finished settings and the final value contains the complete comparison.

## Replay one pregnancy under two schedules

In **Compare five schedules**, choose a review, measurement, schedule and simulated reading error correlation. Under **Replay one pregnancy under two schedules**, select a case, switch visit and growth persistence. Persistence is a unitless coefficient applied between model intervals. Both schedules share the same changed growth and reading errors. Each retains its own release dates. The comparison uses grouped forward as the baseline.

**Export paired paths** includes the settings, release dates, 2,000 synthetic outcomes and both forecasts per outcome. In JavaScript, recreate the report with `const report = sharedPregnancies(saved.inputs)` and replay with `pairedRoster(report, compareRoster(report, saved.expanded), saved.options)`. Selection indices start at zero. Changing a control clears the previous replay.

In the eight-case test example, choose Aster 1, head, original review plus three weeks, mirrored, zero error correlation and persistence −0.8 after the first visit. Of 2,000 outcomes, 832 entered the interval and 27 left it relative to grouped forward. The paired replay separates the mean width of the middle 80% interval from the mean penalty for misses. For each path, add ten times the distance outside the nearest boundary to the interval width. An outcome inside or on the boundary adds zero. Lower scores are better for this scoring rule. All three quantities use millimetres.

| Schedule | Mean width | Mean penalty | Mean score |
|---|---:|---:|---:|
| Grouped forward | 13.923 | 20.701 | 34.624 |
| Mirrored | 21.933 | 0.304 | 22.237 |

In this example the mirrored interval widened, but its penalty fell by more than the width increased. The export stores both decompositions under `summary.intervals`. These outcome scores never enter the schedule search. This synthetic comparison cannot establish clinical accuracy.

## Check individual forecast coverage · 0.224.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare five schedules**, a schedule, review and measurement. Under **Do the forecast ranges hold up?**, vary the correlation of simulated reading errors between visits from 0 to 1 in steps of 0.25. This unitless control keeps the forecast assumptions, simulated growth paths and report releases fixed. The default trial uses zero correlation.

Matched and Trial show the percentage of simulated outcomes inside the nominal middle 80% interval. Out and In count paired paths leaving and entering. In the exported comparison, each measurement's `stress` list satisfies `trial.covered = matched.covered - trial.lost + trial.gained`. Schedule ranking ignores these outcome counts.

For the eight-case fixture in `roster_comparison_test.js`, select grouped forward, head and original review plus three weeks. For Aster 1 at gestational week 27, changing generated correlation from 0.8 to 0 moved 257 paths out and 120 in. Coverage fell from 1,607 to 1,470 of 2,000 paths (80.35% to 73.50%). This measures sensitivity within a synthetic model. Clinical calibration remains unknown.

## Search 64 direction patterns · 0.223.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare five schedules**, then **Search 64 direction patterns**. The expanded search shows progress and yields between batches of individual forecasts. **Cancel search** discards partial work and keeps the five original schedules available for inspection and export. Restarting begins a fresh search. A single forecast and the final comparison can still briefly occupy the browser. F means forward and R means reverse roster order. Each group of three letters covers head, abdomen and femur in that order. The slash separates the two visits. Each choice applies across all submission weeks.

The search starts from alternating forward and rearranges only participants sharing a week, visit and measurement. It keeps the original five schedules and skips duplicate additions. The original alternating reverse can also change visit order when visits overlap. This bounded search does not cover every possible queue.

In the eight-case simultaneous example in `roster_comparison_test.js`, 66 schedules produced six ties at the first head review. Each tied schedule assigned every case 24 accumulated report-weeks of waiting across six reports. Mean forecast width was 23.684 millimetres and maximum width was 25.917 millimetres after rounding. Total waiting stayed at 192 report-weeks. These synthetic results establish no clinical benefit.

### Individual histories

Select a schedule and measurement to see weekly differences against grouped forward for each case. The table subtracts the baseline width at the same gestational week before rounding to 0.001 millimetre. Positive cells count toward the wider-range summary. Repeated means at least two reviews, including nonconsecutive ones. The selected review is underlined. The comparison export contains the source widths under `schedules[].cases[].reviews[].metrics[]`.

For each of the six tied orders above, three of eight cases had a wider head range at least once across four reviews. One case had a wider range twice. A width change alone cannot establish a change in accuracy or health.

## Which orders remain competitive? · 0.222.0

Choose **Compare five schedules** in the [pregnancy timeline](pregnancy.html#jointUpdate). Select the review, measurement and order to inspect. The search keeps an order if no other tested order improves at least one objective while doing at least as well on the other three. Ties survive. The four objectives to minimize are maximum accumulated wait, observed waiting gap, average forecast range width and maximum width. Capacity stays fixed. The search excludes outcome scores. Waits stop at the hospital cutoff and widths are rounded to 0.001 millimetre for comparison.

The eight-case example below leaves two orders on this Pareto frontier for head circumference at original review. Mirrored has a zero gap and a widest range of 25.923 millimetres. Alternating reverse has an eight report-week gap and a widest range of 25.917 millimetres. The small width difference is a model calculation with unknown practical significance.

Inspect the changes from grouped forward. With mirrored ordering Aster 1 waits 12 additional report-weeks, while Clover 4 waits 12 fewer. Clover 3 and Aster 4 each wait six fewer report-weeks but have one fewer reading at review. Aggregate objectives can conceal these differences.

The comparison export stores `frontiers` by review offset and measurement index. Each entry includes per-case changes and the names of competing orders that dominate it. Run `node roster_comparison_test.js` for objective, tie and outcome-independence checks, and `python roster_browser_test.py` for the mobile comparison panel and export replay. This search covers five synthetic schedules only.

## Who waits longest across the roster? · 0.221.0

On the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders** and then **Compare five schedules** under **Who waits longest?**. Choose a measurement, review offset and schedule. The bars show accumulated waiting for each fictional pregnancy. The vertical mark on each bar shows the grouped forward result for that case. Export all five schedules to inspect the ticket ranks, weekly capacity ledger, case results and forecasts at every review.

The mirrored schedule starts with alternating forward. For each batch submitted in the same hospital week, it reverses the order of abdominal reports at visit one and head and femur reports at visit two. Each exchange stays within the same visit and measurement. Report timing and forecast outcomes play no role in choosing the order. The same reporting slots serve all five schedules. The capacity totals include background jobs and partner assistance. This assumes interchangeable reporting slots.

A report-week is one report waiting at the end of one hospital week. A case's wait adds that quantity across six reports, including overlapping waits. The gap is the maximum case total minus the minimum. When work remains queued, the panel shows accumulated waits through the cutoff and the export leaves the final gap unknown. A report completed after a case's pregnancy week 40 can count as completed in the shared hospital ledger while remaining unavailable to that case's growth model.

The review selector advances each case by the same number of weeks from its own second follow-up. Visible counts include reports arriving that week. The tables use the original forecast assumptions. Each case has 2,000 paths. Roster averages weight cases equally. The chart and tables are descriptive comparisons of synthetic schedules.

### Same capacity, different distributions

Run `node roster_comparison_test.js`. The eight-case varied fixture uses four weeks between visits, six weekly local reporting slots, six jobs waiting initially and three background arrivals per week. All pairs start together. All schedules use 117 of 126 local slots and accumulate 192 report-weeks. The table shows head circumference at the original review.

| Schedule | Longest case wait in report-weeks | Gap in report-weeks | Average range width in millimetres | Mean absolute error in millimetres |
|---|---|---|---|---|
| Grouped forward | 36 | 24 | 24.435 | 7.545 |
| Grouped reverse | 36 | 24 | 24.435 | 7.573 |
| Alternating forward | 28 | 8 | 23.684 | 7.321 |
| Alternating reverse | 28 | 8 | 23.684 | 7.321 |
| Mirrored | 24 | 0 | 23.684 | 7.321 |

Under mirrored ordering, five cases had three readings available at the original review and three had two. Equal accumulated waits did not ensure equal information. With two weeks between successive pairs, alternating reverse had a gap of 10 report-weeks and mirrored had 12. Changing appointment spacing also changes the observation horizon.

The test reconstructs releases from weekly completions, counts outstanding reports week by week, and compares forecasts against the scanner model. It covers staggered appointments, limited partner support during a closure, zero capacity and immediate service. For a saved comparison, run `compareRoster(sharedPregnancies(saved.inputs), saved.expanded)` using the exports of `shared_pregnancies.js`. The separate comparison export includes optional laboratory access counts and excludes pricing experiments.

## Earlier reporting with fixed capacity · 0.220.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), select **Compare queue orders**, then **Follow one simulated pregnancy**. Choose a case, review week, forecast measurement, simulated scanner correlation and growth switch. Check **Combine growth and scanner changes** and expand **Trace one path with earlier reports**. Choose the queue and use **Move ahead of** under **Exchange two existing reporting slots**. The separate experiment below still allows unconstrained earlier reporting.

The exchange overrides the order of two reports for the same visit and measurement submitted during the same hospital week. The selected report must be late and its counterpart available by review. Both must have known release dates within gestational week 40 for both assignments. The menu lists only eligible exchanges. An empty menu says nothing about other ways to add capacity or change the schedule.

The two reports swap ranks and release weeks. Every other ticket, background job, closure, partner contribution and weekly balance remains fixed. The simulator assumes interchangeable reporting slots and an allowed change in order. It cannot establish whether an actual hospital would permit a swap. Each case is reviewed at the same hospital cutoff translated into its own pregnancy week. Both use the selected synthetic scenario. Path numbers pair original and exchanged forecasts within a pregnancy only.

### Example with two competing reports

Run `node slot_exchange_test.js`. The two-case fixture uses grouped forward order and hospital week 4 for review. Clover's second head circumference report moves from hospital week 5 to 4. Aster's moves from 4 to 5. Both simulations switch growth persistence to −0.8 after the first follow-up and assume independent generated scanner errors. The forecast retains persistence 0.5 and scanner error correlation 0.8. Both parameters are unitless.

| Case | Pregnancy review week | Report week before → after | Inside middle 80% range before → after, out of 2,000 | Mean absolute error before → after in millimetres |
|---|---|---|---|---|
| Clover | 26 | 27 → 26 | 1,944 → 1,169 | 4.201 → 7.159 |
| Aster | 28 | 28 → 29 | 1,142 → 1,590 | 7.665 → 6.198 |

Clover's report arrived earlier while her forecast error increased in this deliberately mismatched simulation. These results describe the model and do not support delaying clinical reports or prioritizing one patient over another.

### Does the result depend on the model?

The final comparison in `slot_exchange_test.js` repeats that exchange in batches 1 through 5. For this comparison the forecast uses persistence 0.8 and scanner error correlation 0.75 throughout. The matched simulation uses those same assumptions. The changed simulation switches persistence to −0.8 after the first follow-up and generates independent scanner errors. Two additional simulations vary only growth or only scanner errors. All four use identical tickets and weekly ledgers for each batch.

| Case | Change in mean absolute error when matched | Change when assumptions differ |
|---|---|---|
| Clover, earlier slot | Decreased by 2.908 to 3.273 millimetres | Increased by 1.803 to 2.105 millimetres |
| Aster, later slot | Increased by 1.907 to 2.113 millimetres | Decreased by 1.885 to 2.346 millimetres |

The ranges are minimum and maximum changes across five synthetic batches. In all five batches, changing only simulated growth reversed the direction of both error changes. Changing only the scanner errors preserved their original directions. This identifies a sensitivity of this synthetic example. It does not establish how real pregnancies respond to a reporting delay.

**Export exchange and both case histories** saves the queue inputs, exchange selection, unchanged weekly ledger, revised tickets, and both original and exchanged forecasts for each path. Use `replayExchange(saved.inputs)` from `shared_pregnancies.js` to regenerate the object. The test independently assigns completion weeks from the weekly slot counts, compares the altered schedules against full scanner studies, and exercises unavailable exchanges, partner help during a closure and an eight-case roster.

## Would earlier reporting have changed this forecast? · 0.219.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders**, then **Follow one simulated pregnancy**. Select the case, measurement and review week. Choose a growth switch and simulated scanner error correlation. Check **Combine growth and scanner changes** and open **Trace one path with earlier reports**.

Choose a queue order and move one dated delay or all dated delays to review. The replay keeps each simulated pregnancy, reading error and final outcome fixed. It assumes that a report from an already performed scan could become available in the review week. A reading with no release date stays unavailable. The experiment leaves other patients and capacity unchanged, so it does not establish that a schedule can deliver the assumed timing.

Use **Show** to find original misses with lower disagreement, outcomes moving inside or outside the original model's middle 80% range, persistent misses, or all paths. Select a path to compare both forecasts and the six release records. When you switch reports, the same path stays selected. If it no longer matches the filter, the view switches to all paths. Changing the main scenario or review clears the replay.

**Export paired paths** saves all 2,000 paired results for the selected scenario and queue in a separate file. The shared queue export remains unchanged by this experiment. The paired file stores the observation schedule, case model inputs and numbered paths. Each path stores the readings visible under the earlier schedule. For the original view, mask every reading whose original release was absent or later than review. The outcome is reserved for scoring. In the saved inputs, measurement indices run from zero to two in head, abdomen and femur order. Report indices run from zero to five in that order across the two visits. Path numbers start at one.

### Reproducing two opposite effects

Run `node earlier_reports_test.js`. The fixture uses a week 26 review to forecast week 30 head circumference. Simulated persistence changes to −0.8 after week 22 and scanner errors are independent. Three reports with original releases in weeks 27, 27 and 30 move to week 26. One undated measurement stays missing.

| Path | Simulated outcome | Original mean | Earlier mean | Original absolute error | Earlier absolute error |
|---|---|---|---|---|---|
| 1 | 291.29 | 285.82 | 277.82 | 5.47 | 13.47 |
| 9 | 286.99 | 271.93 | 284.32 | 15.06 | 2.67 |

All sizes and errors are in millimetres. Among 2,000 paths, 38 moved inside the forecast range and 604 moved outside. The mean came closer on 803 paths and moved farther away on 1,197. These results describe one intentionally mismatched synthetic scenario. They provide no basis for delaying care.

The test compares 6,000 forecasts with direct updates and checks the original groups across 30 combined scenarios at two reviews. The direct update and replay use the same underlying model.

## When small forecast differences hide misses · 0.218.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders**, expand **Follow one simulated pregnancy**, then check **Combine growth and scanner changes**. Choose the simulated scanner error correlation, growth switch and persistence. The four tables under **When did forecasts agree and still miss?** compare lower and higher disagreement for each queue order. The sensitivity panel above still uses its two fixed experiments.

Each simulated path supplies the readings available by review to the seven forecasts described below. The higher group has a span above half the original model's middle 80% range width. A miss occurs when the simulated outcome falls outside that model's range. Each miss rate uses its own group size. A dash marks an empty group. Each combined scenario in the shared queue export stores the two groups, including path counts, counts inside the range and mean absolute errors in millimetres.

### A counterexample

In batch 3, choose Aster, grouped reverse order, abdominal circumference and week 29 review. Use a switch after the second follow-up to persistence 0.8 and scanner error correlation 0.25. The target is week 32. The two-case fixture uses a forecast persistence of 0.5 and scanner error correlation of 0.8. Both correlations are unitless.

| Disagreement | Misses / paths | Miss rate | Mean absolute error in millimetres |
|---|---|---|---|
| Lower | 169 / 923 | 18.3% | 6.025 |
| Higher | 177 / 1,077 | 16.4% | 5.717 |

The lower group had fewer misses in total but a higher miss rate. This example was selected after inspecting the results. The same settings did not reverse both measures in batches 2, 4 or 5.

### Reproduce the audit

Run `node sensitivity_audit.js --grid` for summary counts or add `--json` for all rows. The audit keeps the last available revision and grouped reverse order. It crosses 30 scenarios with two fictional pregnancies, three measurements and four batches. In 694 of 720 comparisons the higher group had greater mean absolute error. In 684 it had a higher miss rate. Both measures reversed in 19 comparisons and moved in opposite directions in 24. All groups had observations.

Of 180 settings, 15 reversed both measures in one batch, two did so in two batches, and none did so in three or four. Scenarios share random draws and measurements share pregnancies. The comparisons are related. These counts cannot establish clinical reliability or identify individual forecasts as safe.

Run `node forecast_sensitivity_test.js` for 56,000 direct updates covering the original simulation and six selected combined scenarios, plus missing-reading and timing checks. The browser test checks group counts, rates and errors against the export across all 30 scenarios and four queues. These checks use the same underlying growth and forecast models.

## Forecast disagreement before the outcome · 0.217.0

On the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders**, then **Follow one simulated pregnancy**. Select the case, measurement, review week and queue order. The disagreement panel compares seven forecast means using the same available readings. The original forecast is one of the seven. The other six combine three assumptions about growth persistence (−0.8, 0 and 0.8) with independent or configured scanner errors. Persistence is the unitless correlation between consecutive deviations from average growth rates. Some settings can produce identical forecasts.

The **span** is the largest mean minus the smallest, in millimetres. The higher group contains paths where this span exceeds half the original middle 80% range width. Equality goes in the lower group. The half-width cutoff is an experimental choice. Agreement with no follow-up readings reflects a shared starting point. A small span does not guarantee accuracy.

Open **Check disagreement against simulated outcomes** to score the groups. Each path uses its own readings and forecast. Matched uses the original assumptions. Changed simulates a switch to −0.8 persistence after the first follow-up and independent scanner errors. This fixed comparison stays separate from the interactive scenarios below. Empty groups show a dash for mean absolute error. The export records the first path's means, span and group plus aggregate counts and errors under each revision metric's `sensitivity` field.

### What the synthetic audit found

For Aster, grouped reverse order, week 29 review and week 32 head circumference target in the two-case fixture, batch 1 gave these results.

| Simulation | Lower group paths | Lower mean absolute error in millimetres | Higher group paths | Higher mean absolute error in millimetres |
|---|---|---|---|---|
| Matched | 950 | 4.598 | 1,050 | 4.861 |
| Changed | 959 | 4.138 | 1,041 | 10.914 |

Run `node sensitivity_audit.js` for batches 2 through 5. Add `--json` for individual rows and settings. The audit takes each case's last available revision before the target in grouped reverse order. Two fictional cases, three measurements and four batches give 24 comparisons per simulation. The higher group had greater mean absolute error in 15 of 24 matched comparisons and 24 of 24 changed comparisons. The higher-minus-lower error difference ranged from −0.386 to 0.315 millimetres when matched and from 1.278 to 9.686 millimetres when changed.

Measurements within each case share paths. The 24 comparisons are related, and only one combined change was tested. These results establish neither a general reliability threshold nor clinical calibration.

Run `node forecast_sensitivity_test.js` for direct replays of 16,000 forecasts, missing observations, unavailable readings and target changes. The calculation shares the forecast model with the direct replay. The browser test compares displayed groups with exported rows and checks rewind.

## Combined growth and scanner changes · 0.216.0

On the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders** and open **Follow one simulated pregnancy**. Pick a measurement and review week. Select a simulated scanner error correlation, a growth switch and a new persistence. Check **Combine growth and scanner changes**. The growth chart and its first table now show the combined forecast. The upper scanner comparison stays separate. Clear the checkbox to return to the growth-only view.

The first table compares original and combined coverage. The second isolates the scanner change on the same changed growth paths. **Out** counts outcomes that leave the middle 80% range. **In** counts outcomes that enter it. For each queue order, growth-only coverage minus Out plus In equals combined coverage. A simulated scanner change has no effect before any second-visit reading is released. The eventual size remains hidden from the forecasting calculation.

### Equal counts can conceal different outcomes

Use Aster in the two-case fixture below. Choose grouped reverse order, head circumference, the week 29 review and a switch to −0.8 persistence after week 24. The forecast still assumes 0.5 growth persistence and 0.8 scanner error correlation. Both are dimensionless. The target is week 32.

| Simulated scanner error correlation | Inside with changed growth only | Out | In | Inside with both changes | Mean absolute error in millimetres |
|---|---|---|---|---|---|
| 0 | 1,213 | 194 | 123 | 1,142 | 7.665 |
| 0.25 | 1,213 | 158 | 87 | 1,142 | 7.480 |
| 0.5 | 1,213 | 105 | 49 | 1,157 | 7.290 |
| 0.75 | 1,213 | 24 | 6 | 1,195 | 7.112 |
| 1 | 1,213 | 135 | 157 | 1,235 | 6.893 |

At week 28, before the second visit's reports arrive, all five settings give 1,952 inside out of 2,000. These are fictional paths. Their coverage depends on the chosen generator and pairing. No diagnostic or treatment conclusions follow.

Each revision metric stores six growth scenarios, each with five `combined` rows. The forecast uses fixed coefficients for the measurements visible at that review. The simulator changes the second-visit measurements for both growth and scanner error, then scores the resulting forecast against the changed outcome. It computes errors and coverage separately on every path. The shared queue export stores all settings regardless of the checkbox.

Run `node combined_forecast_test.js` to compare 72,000 forecasts from direct measurement updates with the combined calculation and its growth-only reference. The test reuses the same underlying forecast model. The browser test checks the controls, chart means, queue comparisons, rewind and exported rows.

## When the simulated growth pattern changes · 0.215.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders**, then expand **Follow one simulated pregnancy**. Under **What if the growth pattern changes?**, select the first or second follow-up and a new persistence. Persistence is the dimensionless correlation between consecutive standardized growth rate deviations from the reference mean. A value of −0.8 tends to reverse deviations, zero makes successive deviations independent, and 0.8 tends to preserve them. These hypothetical settings are not disease categories.

The chart shows one fictional path. The dashed line marks the switch. The points on the right give each queue order's forecast mean at the same target week. Simulated sizes are shown for inspection, including the held-out target. Only readings released by review enter the forecast. The table compares the number of outcomes inside their middle 80% forecast ranges among 2,000 paired paths. Positive mean signed error indicates overprediction on average. Absolute error avoids cancellation between opposite misses.

The growth experiment keeps scanner assumptions and scanner errors fixed. It reuses the same random changes in growth across scenarios and changes how previous deviations influence subsequent intervals. A switch after the second follow-up changes only the outcome at the third visit. A switch after the first can also change second-visit readings. The forecast keeps its original assumptions in both cases.

### Example with delayed reports

Use Aster from the two-case fixture in `shared_pregnancies_test.js`, grouped reverse order, head circumference and the week 32 target. The forecast assumes persistence of 0.5. In the changed simulation, persistence becomes −0.8 after week 24.

| Review week | Range width in millimetres | Inside with original growth | Inside with changed growth | Mean absolute error with changed growth in millimetres |
|---|---|---|---|---|
| 28 | 24.599 | 1,575 | 1,952 | 4.415 |
| 29 | 15.258 | 1,607 | 1,213 | 7.073 |

The second visit's readings arrive in week 29. In this synthetic example the model narrows the range while its mean absolute error increases under the changed growth pattern. The counts depend on the generator, seeds and assumptions. They do not establish clinical calibration or imply that delaying measurements is beneficial.

The shared queue export stores six scenarios per revision metric under `growth`. Each includes the switch week, persistence, coverage count, mean absolute and signed errors in millimetres, and the first simulated path's three sizes, forecast and outcome. Run `node growth_stress_test.js` to replay both reviews with separately generated transition paths and direct forecast updates. The replay shares the underlying growth and forecast models. Run `python joint_update_browser_test.py` to check the controls against the exported scenarios.

## When the scanner assumption is wrong · 0.214.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders**, then **Follow one simulated pregnancy**. Choose a case, review and measurement. Under **What if scanner errors repeat differently?**, vary the simulated error correlation between visits. Zero gives independent errors and one repeats the same error for a given measurement. This correlation is dimensionless. The chart above the control stays on the original example.

The forecast keeps the assumed correlation and the same middle 80% range width. Changing the generated error shifts the forecast centre when affected measurements are visible. The table compares coverage across all 2,000 paths. **Out** counts outcomes that leave their own forecast range and **In** counts outcomes that enter it, relative to the matching scenario. These counts refer to the same simulated pregnancies across scenarios.

For Aster in the two-case example below, grouped reverse order and an assumed correlation of 0.8 give these week 29 forecasts for week 32 head circumference.

| Generated correlation | Inside out of 2,000 | Out | In | Mean absolute error in millimetres |
|---|---|---|---|---|
| 0 | 1,479 | 242 | 114 | 5.439 |
| 0.25 | 1,507 | 191 | 91 | 5.239 |
| 0.5 | 1,545 | 115 | 53 | 5.015 |
| 0.75 | 1,603 | 17 | 13 | 4.784 |
| 0.8 (matching reference) | 1,607 | 0 | 0 | 4.736 |
| 1 | 1,630 | 97 | 120 | 4.508 |

At week 28 only the first visit was visible and all settings gave 1,575 inside. The paths, appointment times and random draws stay paired. For each measurement the second error combines the first error multiplied by the selected correlation and an independent draw multiplied by the square root of one minus the squared correlation. Counts of individual crossings depend on this pairing. The grid is a sensitivity exercise with invented inputs. It supplies no estimate of actual scanner reliability.

The shared queue export stores all five settings under each revision metric's `stress` field. The selection changes only the view. Run `node scanner_stress_test.js` for 12,000 direct forecast replays under switched scanners and additional matched checks. The direct replay uses the same forecast model, with separately constructed observations. It tests the calculation and timing boundaries, without establishing clinical calibration.

## How much does a delayed scan change uncertainty? · 0.213.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), choose **Compare queue orders** and expand **Follow one simulated pregnancy**. Select a case, review week and measurement. Each queue order shows the middle 80% forecast range width at the original and selected reviews alongside the width if all six follow-up readings had arrived immediately. All three refer to the same third follow-up. The count inside the selected range compares each of 2,000 synthetic outcomes with its own forecast.

Expand **Withhold one visible reading at a time**. Each row removes one available measurement, holds the others fixed and reports the resulting width and difference in millimetres. A positive change means removing that reading widened the range. The changes overlap. Adding them double counts shared information. Missing readings and reports arriving on or after the target week cannot enter this table. The immediate comparison uses only the reporting pattern and model assumptions to calculate width.

In the two-case test fixture in `shared_pregnancies_test.js`, Aster under grouped reverse order has three readings at week 28. The week 32 head circumference range spans 24.599 millimetres. Without the week 24 head measurement it spans 28.522. At week 29 the other three readings arrive and the range spans 15.258. The number inside the range changes from 1,575 to 1,607 out of 2,000. On 661 paths the absolute error increases despite the narrower range.

The fixed covariance model makes widths independent of measured values. The simulator evaluates widths once per visible subset using zero-valued inputs. A model with value-dependent uncertainty would require new calculations. Coverage here uses the same assumed scanner correlation as the generated paths. These tests do not establish real-world calibration or the medical value of any measurement.

- `node shared_pregnancies_test.js` checks widths with actual synthetic values, counts outcomes in range, and tests delayed, missing and simultaneous reports.
- `node reading_width_test.js` enumerates all 64 subsets under two configurations and compares each omission with a separate subset run. One configuration removes correlations between growth measurements and switches scanners.
- `python joint_update_browser_test.py` exercises case navigation, changing the review, expanding the table, rewinding and replaying exported data.

## Individual review deadlines · 0.212.0

Select **Aligned calendar test** as described below. Under **Which reports missed review?**, expand a fictional pregnancy. Each changed release shows the path number, pregnancy week when sampled, and hospital weeks when the fixed and calendar rules produced a report. The comparison covers the full run. Pending releases have no observed date by its end. A usable reading counts at review only if it has a finite recorded value and arrives on or before the deadline.

With zero spacing, path 23 moves Aster 3’s pregnancy week 30 report from hospital week 8 to 9. Both dates miss the week 4 deadline. To see a crossing, set spacing to one week, the post-processing hold to zero weeks and the review offset to three weeks. Across 32 paths two usable readings miss review under calendar that reached it under fixed. One is Clover 3 on path 29. Her pregnancy week 32 sample moves from hospital week 9, the deadline, to week 10.

The comparison uses the release order of each case’s samples. It assumes samples are processed in submission order with a constant hold. Out-of-order processing would require explicit sample matching. The test reconstructs the releases from dated laboratory slots and checks that the changes sum to each case’s difference in available readings. This measures information availability only. Maternal readings do not change the ultrasound growth forecast.

## Comparing the same arrivals across appointment calendars · 0.211.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate). In the eight-case example below, use varied profiles, four weeks between visits, twenty weekly credits, one week of notice and no change fee. Under **Plan for unexpected laboratory work**, choose **Aligned calendar test**. Change the spacing between pairs from zero to one or two weeks. Expand **Inspect reserve decisions** to audit each booking.

The calendar rule uses the rolling allowance described below, switching to three when at least three laboratory submissions are scheduled across the target week and its preceding week combined. The threshold is experimental. Scheduled submissions are known in advance. Incoming demand after the booking decision stays hidden.

Seed 211217 generates 32 variable surge paths. Each draws 64 weeks before truncation, preserving visit offsets and incoming counts across the three calendars. The full runs end in weeks 30, 33 and 36. The common comparison stops at week 30 for all three and includes 2,162 incoming cases each. Credits include setup. A pair requires both reports. Each pending case contributes one week of waiting for every week it ends without a pair, starting at arrival.

| Weeks between pairs | Fixed credits | Calendar credits | Fixed pairs ready | Calendar pairs ready | Additional weeks waiting with calendar |
|---|---|---|---|---|---|
| 0 | 17,877 | 17,857 | 1,938 | 1,938 | 13 |
| 1 | 18,357 | 18,305 | 1,938 | 1,938 | 90 |
| 2 | 17,950 | 17,760 | 1,950 | 1,923 | 315 |

Equal completion counts can hide delays. At zero spacing, 13 incoming pairs finished later under the calendar rule and four original case appearances had later laboratory releases across the paths. At two weeks, 315 pairs fell behind fixed, including 27 still pending that fixed completed. The baseline schedule and review horizon also change with spacing. These synthetic comparisons establish no clinical benefit or optimal appointment interval.

Run `node capacity_stress_test.js` to reproduce the paired inputs, independent slot assignments, booking costs and cutoff arithmetic. The browser test checks the calendar table and booking trace.

## Variable surge timing and a minimum reserve allowance · 0.210.0

In the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below, use twenty weekly credits, one week of notice and no change fee. Under **Plan for unexpected laboratory work**, choose **Variable surges**. Select a test path to see arrivals by week and expand **Inspect reserve decisions** for scheduled demand, allowances, slots and costs. The table groups paths by first busy week. Each group contains between two and six paths in this example.

All three rules use the same underlying adaptive reservations. Fixed assumes three incoming cases. Rolling uses the second-highest of four observed weeks, capped at three. Buffered keeps the rolling allowance at or above two. An allowance changes the trigger for buying at most one extra laboratory slot. It does not reserve two extra slots. Each rule starts at three before four observations are available.

The variable stream uses seed 210073. The first quiet period lasts one to nine weeks. Subsequent busy and quiet periods alternate for two to nine weeks each. Quiet weeks draw zero or one arrival and busy weeks draw three to five. The final period is truncated at the observation limit. The duration draws and future arrivals are excluded from booking decisions.

| Across 32 variable paths and 2,126 incoming cases | Fixed | Rolling | Buffered |
|---|---|---|---|
| Additional credits over standard adaptive bookings | 200 | 153 | 181 |
| Incoming pairs earlier than standard | 115 | 37 | 84 |
| Incoming pairs later than fixed | 0 | 78 | 31 |
| Paths with a later incoming pair than fixed | 0 | 9 | 5 |
| Original case appearances with a later laboratory release than fixed | 0 | 6 | 0 |

The buffered allowance cost 28 more credits than rolling and reduced the later-pair count by 47. Compared with fixed, it saved 19 credits and delayed 31 incoming pairs. All 31 later pairs were observed by the horizon. Eleven occurred on paths where the first busy period began in week six and twenty where it began in week seven. Two scheduled submissions in week six and one in week seven overlap this transition. The small groups and shared appointment calendar limit generalization. Fixed remains the reference.

The export records the generated calendar under `phases` for each variable path. Durations are drawn lengths before truncation. The fields `buffered`, `bufferedDelta` and `bufferedVersusFixed` contain bookings and comparisons. Run `node capacity_stress_test.js` for independently reconstructed phases, allowance decisions, fees, queue assignments and release dates. These workloads have no clinical calibration.

## Use recent arrivals for laboratory bookings · 0.209.0

In the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below, set twenty weekly credits, one week of notice and zero change fee. Under **Plan for unexpected laboratory work**, select **Alternating**. Expand **Inspect reserve decisions** to compare each booking with arrivals observed afterward.

Both rules follow the same standard adaptive schedule. The fixed allowance assumes three incoming cases. The rolling allowance starts at three. Once four observations are available it takes the second-highest weekly count from the four weeks ending at the booking decision, capped at three. Each rule can add at most one laboratory slot. Both respect the same notice, switching fees, return feasibility and weekly limit. Neither observes arrivals in the future service week.

| Incoming demand | Fixed extra credits | Rolling extra credits | Incoming pairs later with rolling | Paths with later pairs out of 32 | Original cases with later laboratory reports |
|---|---|---|---|---|---|
| Zero to three | 221 | 183 | 3 | 1 | 0 |
| Zero to five | 155 | 139 | 6 | 2 | 2 |
| Alternating | 217 | 146 | 228 | 32 | 21 |

Extra credits are measured against standard bookings. Each listed pair delay was one observed week. Original cases are counted once per path when at least one laboratory report arrived later. No original review targets were lost in these comparisons.

The third stream uses seed 962041 and alternates six weeks of zero or one arrival with six weeks of three to five arrivals. All paths begin in the quiet phase. At week five the rolling allowance is at most one. In week six two scheduled submissions coincide with the first busy week. All 32 paths omit an extra slot the fixed rule had bought. The rolling rule also skips a slot on 14 paths in week four and 25 paths in week seven. These effects overlap. This synchronized example does not establish the effect of other onset dates.

The fixed allowance remains the reference. The rolling rule saves credits while losing all 228 weeks of incoming pair waiting avoided by the fixed rule in the alternating example. These synthetic outcomes are sensitive to the demand pattern and appointment calendar.

The export stores `rolling`, `rollingDelta` and `versusFixed` alongside each paired trial. Case indices in exported incoming lists start at zero and the display starts at one. Run `node capacity_stress_test.js` to reproduce draws, independently calculate allowances, replay individual tickets, check costs and verify the alternating-demand counterexample.

## Plan for unexpected laboratory work · 0.208.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example with twenty fictional credits per week, one week of notice and zero switching fee. Under **Plan for unexpected laboratory work**, switch between the two arrival ranges and inspect bookings for individual test paths.

The reserve rule follows a separate run of the standard adaptive policy on the same observed arrivals. For each target week it reads the standard decision for that week, the previously purchased slots and the scheduled submission count. It adds at most one laboratory slot when scheduled submissions plus three exceed standard laboratory capacity. The threshold of three comes from the original synthetic intake range. This rule applies only to weeks booked in advance, starting at week zero, when a report can still arrive by observation end. It preserves all scan bookings and checks the sixteen-slot laboratory cap.

The current purchase must fit the weekly limit including its actual change fee. The standard pair plus a change fee must also fit, so the next booking can return to that pair. A different next standard pair already budgets a change. No future realized arrivals or measurement values enter the decision. The reserve does not feed back into the standard queue simulation.

| Across 32 paths per stream | Zero to three arrivals per week | Zero to five arrivals per week |
|---|---|---|
| Incoming cases | 1,482 | 2,546 |
| Pairs completed by observation end under either policy | 1,384 | 2,332 |
| Incoming laboratory reports earlier | 158 | 589 |
| Incoming pairs earlier | 20 | 123 |
| Incoming pairs later | 0 | 0 |
| Weeks of waiting avoided | 20 | 123 |
| Standard credits | 16,253 | 18,104 |
| Credits with reserve | 16,474 | 18,259 |

The extra capacity brought some reports forward without changing the number of original review targets met. In this example, one week of incoming pair waiting avoided cost 11.05 extra credits in the first stream and about 1.26 in the second. Spending differs between policies. These ratios describe synthetic logistics only.

Both streams use the same frozen threshold and continue through 26 weeks after final review. Seeds 208031 and 782913 generate the respective test sets independently of the six retrospective examples. They share the original synthetic cohort and arrival model. They provide no hospital calibration or clinical evidence.

The export stores the paired paths, standard and reserve bookings, service dates and differences under `stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.reserveTrials`. Run `node capacity_stress_test.js` to replay arrival draws and dated service tickets, check fees, and compare coverage and waiting through the observation limit.

## Who waited longer? · 0.207.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), use the matched-spending example below with twenty fictional credits per week, one week of notice and no switching fee. Under **Who waited longer?**, select a demand path and incoming case, then an earlier schedule. Expand **Different bookings through release** to inspect changes to both services. Open **Waiting time distribution** for the counts of completed and pending pairs. The case selector appears only when a later pair was observed.

The twelve later comparisons involve six distinct incoming cases on paths 6, 8, 15, 20, 29 and 32. Each appears twice because two alternative schedules completed its pair earlier. Case numbers start at one in arrival order within each path. They identify synthetic requests and do not link people across paths.

All six entered in week three. Their scans were ready in week five under all three schedules. Their laboratory reports arrived in week six under their own schedule and week five under both alternatives. An isolated replay in `capacity_stress_test.js` adds just one laboratory slot in week three, raising that week's spending from nineteen to twenty credits. Each report then arrives in week five. This counterfactual uses the affected cases identified after the fact and spends an extra credit. It does not establish a prospective booking rule or a benefit under matched spending.

| Completed wait in weeks | Own schedule | Mean across rotations |
|---|---|---|
| 2 | 981 | 912.1 |
| 3 | 244 | 279.0 |
| 4 | 135 | 158.7 |
| 5 | 57 | 64.2 |
| 6 | 3 | 4.0 |

Of the remaining 93 incoming pairs under their own schedule, 56 had been waiting at one week end and 37 at two. These observations are lower bounds. For a pair pending under its own schedule but observed under another, the reported minimum delay runs through the last observed week end. A pair pending under both schedules has unknown ordering.

The export at `stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.matched.distribution` stores histogram counts by week, individual later cases, their schedule shifts and service dates. Rotated counts are pooled over 31 shifts and divided by 31 for display. Run `node capacity_stress_test.js` for independent ticket assignments, waiting-time reconstruction and the isolated slot comparison.

## Same spending, different queues · 0.206.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) sustained demand example below. Under **Same spending, different queues**, change the schedule shift to inspect the results. **Weekly totals across paths** shows the shared resource totals. Selecting a demand path above also shows its comparisons across all shifts.

First record the booking sequence each of 32 workloads generated. Replay each workload under its own sequence, then under each of the other 31 sequences without making new decisions. Shift one gives path one the bookings from path two, wrapping the last path back to the first. Each shift preserves the total scan slots, laboratory slots, fees and spending across the 32 paths in every week. Individual paths can spend different amounts. The shifts reuse observations and cannot be counted as independent samples.

| Weekly limit | Credits across paths per shift | Own pairs | Rotated mean pairs | Own weeks waiting | Rotated mean weeks waiting |
|---|---|---|---|---|---|
| 12 | 12,448 | 1,097 | 1,097.0 | 11,683 | 11,683.0 |
| 15 | 15,468 | 1,391 | 1,384.6 | 7,147 | 7,169.0 |
| 17 | 16,186 | 1,420 | 1,415.8 | 4,547 | 4,658.8 |
| 20 | 16,385 | 1,420 | 1,418.1 | 3,667 | 3,777.7 |

Count one week of waiting for each incoming case missing either report at the end of a week, beginning in its arrival week. Stop at the observation limit. No release date is inferred for unfinished pairs. Earlier and later compare the own schedule against the rotated schedule. Both unfinished means ordering is unknown.

At seventeen credits, all 32 schedule assignments, including the original, meet 204 original review targets in total. The much larger difference against the lower-spending protected schedule cannot be attributed to queue matching alone. At twenty credits, the own schedule still reduces average waiting but delivers an incoming pair later in twelve comparisons across all shifts. Repeated comparisons may involve the same case.

The export records the weekly resource totals, outcomes by shift and comparisons by path in `stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.matched`. Run `node capacity_stress_test.js` for independent service-slot assignment, weekly accounting and waiting-time reconstruction. This tests the value of matching a booking sequence to its own synthetic workload. It does not establish an optimal policy or real-world performance.

## Respond to sustained demand · 0.205.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below with seventeen fictional credits a week, one week of notice and no switching fee. Under **Respond to sustained demand**, choose a path and expand **Inspect weekly commitments**. The separate generator starts at seed 205031 and runs 32 paths through week thirty, 26 weeks after final review. The attendance and arrival distributions match the earlier continuing admissions experiment. Both plans see identical tickets on each path.

| Across 32 paths | Protected | Adaptive |
|---|---|---|
| Original targets met by review out of 256 | 181 | 204 |
| Incoming report pairs observed out of 1,513 | 1,097 | 1,420 |
| Scan jobs waiting at observation end | 1,197 | 14 |
| Laboratory jobs waiting for processing at observation end | 0 | 0 |
| Mean credits per path through observation end | 423.00 | 505.81 |

Of the incoming pairs, 1,419 were earlier with adaptive bookings, one was observed at the same time and 93 were unfinished under both. A processing queue can be empty while reports await release. No original coverage was lost on these paths. The adaptive plan spent more within the weekly ceiling. This comparison alone cannot separate the effects of extra spending and timing.

The initial notice weeks remain locked. After observing arrivals and partner availability, project remaining work through previously booked weeks. Include routine background scans and the opening backlog, assuming no other unseen arrivals or future partner help during the projection. Preserve at least the protected scan and laboratory slots every week. Each choice must afford its own change fee and allow a switch back to the next protected pair within the modeled horizon. The rule minimizes the sum of squared remaining job counts across both queues, then cost, then laboratory slots. If still tied it prefers the unchanged pair. It uses no diagnostic priorities.

The export at `stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained` includes the shared arrival paths, dated bookings and service ledgers. Change in queue size means jobs waiting at observation end minus jobs waiting at final review. A negative change means fewer jobs waiting. Run `node capacity_stress_test.js` to enumerate affordable alternatives, reconstruct forecasts and assign individual tickets independently to dated slots. The horizon is finite. Results do not establish long-term stability, real-world staffing performance or clinical benefit.

## Keep admissions open · 0.204.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below at seventeen weekly credits, one week of notice and zero switching fee. Under **Keep admissions open**, choose an arrival path. Expand **Weekly waiting jobs** for queue sizes and **Incoming report pairs** for individual completion weeks. The first path with a coverage loss is selected when available.

After both plans are frozen, a separate generator creates 32 paired paths. Each original first visit has six on-time outcomes, one missed outcome and one next-week outcome among eight equally weighted synthetic draws. Review visits and laboratory submissions stay on the original calendar. From week zero through twelve weeks past the last review, zero to three additional cases enter each week, each requiring one scan and one laboratory report. They queue after previously scheduled work arriving that week. Routine local and partner demand continues. These assumptions are illustrative and have no clinical calibration.

| Measure across 32 paths | Protected | Both queues |
|---|---|---|
| Original targets met by review out of 256 case appearances | 173 | 187 |
| Incoming pairs observed by week sixteen out of 782 | 330 | 427 |
| Booking cost per path through week sixteen in fictional credits | 241 | 253 |

The joint plan gained original coverage in 15 paths and lost it in seven. Two paths had both gains and losses. All 32 paths had at least one original laboratory release later or missing under the joint plan. Its earlier protection applied to the closed workloads used for selection.

Among incoming cases, the joint schedule produced 415 earlier pairs, two later pairs and ten pairs at the same observed week. The other 355 were unfinished under both schedules. When only one schedule has completed a pair by observation end, it is earlier. When neither has, their ordering is unknown. Processing queues exclude jobs already processed but still awaiting release. Only observed pairs enter the completion totals. Incoming cases have no assigned review deadline.

The export stores the shared draws and both results in `stress.adaptive.protectedPlan.holdout.recovery.arrivals`. Within that object `fixed` denotes the frozen protected schedule. The deterministic generator starts from 204031 and multiplies by 16807 modulo 2147483647 per draw. Each path draws attendance in roster order before weekly arrival counts. After review the fixed reservation pair resumes if affordable including the switch, otherwise the last booking continues. Both services are charged every week through observation end. Without a qualifying joint plan, only protected results are shown.

Run `node capacity_stress_test.js` to reproduce the draws with integer arithmetic and compare dated service tickets, individual deadlines, queues and charges. The paths are excluded from this version's schedule search. They share the same synthetic cohort and service assumptions, so external validity and long-term queue stability remain unknown.

## Clear both queues · 0.203.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below with seventeen weekly credits, one week of notice and zero change fee. Under **Clear both queues**, change the attendance and scan load and inspect each case's scan weeks. Select **Both queues / within limit** under prebooked capacity for weekly bookings and paired return results.

The search tests the timed windows and up to three additional schedules. These try to add up to one, two or three scans per open week while keeping at least the most laboratory jobs processed that week under protected bookings across the three intake levels. Greedy additions that cannot afford a later change are discarded. This is a bounded search.

Qualifying schedules must clear both queues, preserve at least the protected scan capacity through clearance and release each laboratory job no later than protected bookings for each modeled burst. Every scan ticket, including background work, is checked against protected service dates for the chosen schedule under the same arrival pattern. The search favors more returning cases covered, fewer trials affecting other cases, lower worst spending through processing, then lower spending through review. All modeled workloads participate in selection. The separate timed comparison retains its original routine-only selection.

| Weekly limit | Eligible / tested | Covered returns out of 48 | Routine scans waiting at review | Last routine scan week | Worst total credits through processing |
|---|---|---|---|---|---|
| 12 | 1 / 16 | 0 | 44 | 13 | 209 |
| 16 | 23 / 47 | 0 | 40 | 12 | 221 |
| 17 | 38 / 47 | 21 | 35 | 11 | 214 |

At seventeen credits the selected plan books eight scans and one laboratory slot in weeks one through three. It spends 97 credits through review. With everyone on time and routine demand, the protected schedule has 44 scan jobs waiting and finishes in week thirteen. The selected plan has 35 waiting, spends 91 more credits through week eleven and finishes with 188 credits spent. The worst workload costs 214 credits overall. No modeled laboratory release moves later. Every return comparison uses identical capacity on both sides.

After review the model stops new scan arrivals at both hospitals. Partner work already waiting takes priority over spare service for local requests. Laboratory submissions already on the calendar continue. The same booking pair serves both queues, so spending is charged once through the later of the last scan and final laboratory processing week. Reporting hold time adds no booking charge. Unresolved work yields unknown clearance and spending. The laboratory-only follow-up below uses a shorter cost horizon and must not be added to joint costs.

The export stores the selected schedule and laboratory comparisons under `stress.adaptive.protectedPlan.holdout.recovery.joint` and scan dates under the sibling `scanTrials`. Run `node capacity_stress_test.js` to reproduce independent dated-slot comparisons and joint spending checks. The evidence covers synthetic closed workloads. Continuing admissions, clinical outcomes and performance on independent workloads remain unknown.

## Follow laboratory work past review · 0.202.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below with sixteen weekly credits, one week of notice and zero switching fee. In **After final review**, choose zero extra laboratory jobs, then open **Inspect release weeks**. Select **Guard laboratory dates** under prebooked capacity for the alternative bookings.

The original timed search scores coverage through review. The guarded search also requires every scheduled laboratory job to clear and every routine release to occur no later than under protected bookings. It uses the same window candidates and ranking, then evaluates initial laboratory bursts separately. A schedule with no laboratory capacity and outstanding work reports unknown clearance and cost. A guarded option is omitted if no candidate qualifies.

| Routine workload | Protected | Timed | Guarded |
|---|---|---|---|
| Returning cases covered out of eight | 0 | 7 | 0 |
| Waiting for processing at week four | 0 | 5 | 0 |
| Processed but still awaiting release | 4 | 0 | 4 |
| Scheduled submissions after review | 3 | 3 | 3 |
| Later releases relative to protected | 0 | 6 | 0 |
| Last release week | 9 | 9 | 9 |
| Credits through review | 85 | 94 | 85 |
| Further booking credits through final processing | 39 | 39 | 39 |

The timed plan delays six jobs across five cases. For example, the Aster 3 submission in hospital week two moves from release week four to week seven. A second Aster 3 submission in week six moves from week eight to week nine. A shared final release week hides both delays.

The model schedules a return to the original fixed pair immediately after review. If that change would exceed the weekly limit, the last pair continues. Both services are charged through the last laboratory processing week, including any applicable change fee. Release follows processing by the configured hold without further booking charges. A schedule with no work left to process incurs no further charge. This is a closed workload with the existing scheduled submissions and initial burst only. It excludes later unrelated arrivals, scan backlog clearance and clinical outcomes. Job release does not establish that the underlying measurement is usable.

The export stores hospital-week job records under `stress.adaptive.protectedPlan.holdout.recovery.followup`. Run `node capacity_stress_test.js` to compare the queue against independently dated service slots, including zero capacity and fees. The guarded search protects routine release dates only. Burst results are separate comparisons.

## Time the reserve within budget · 0.201.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), repeat the eight-case example below with one week of notice and zero switching fee. Set the weekly limit to twelve, fifteen or sixteen credits. Under **Prebooked capacity**, select **Timed reserve / within limit**. Inspect the weekly slots and choose a missed case to compare a return one week later with no return under those same bookings.

The search starts from the protected schedule for the selected budget. It tests a single block of one to four open weeks, or a block extending through final review, starting after locked bookings. Each block adds one, two or three scan slots per week and retains as many original laboratory slots as the weekly budget permits. It charges booking changes, including the switch back. It excludes schedules above the weekly limit or fifty scan slots. It does not search arbitrary combinations of windows.

Selection uses routine arrivals with no added laboratory work, repeated surge or pause. The eight-case example includes one on-time control, eight missed visits and eight next-week returns. A candidate must preserve every case covered by protected bookings in each of those 17 trials. Among eligible candidates, maximize returning cases covered, then minimize later or missing first report pairs across all 17 trials, then minimize spending. Exact ties retain the first candidate tested, starting with protected bookings.

| Weekly limit | Affordable schedules | Selected extra scans | Total credits over nine weeks | Routine returns covered | Additional trials with losses | Additional trials with gains | Additional trials with later or missing pairs |
|---|---|---|---|---|---|---|---|
| 12 | 16 | None | 77 | 0 of 8 | 0 | 0 | 0 |
| 15 | 31 | Two in weeks 0 through 4 | 95 | 7 of 8 | 30 | 13 | 79 |
| 16 | 46 | Three in weeks 2 through 4 | 94 | 7 of 8 | 0 | 14 | 0 |

The last three columns compare the selected schedule with the protected schedule at the same limit under identical attendance. They count 85 additional trials with repeated scan demand, an initial laboratory burst or both. Counts can overlap. These workloads are excluded from window selection. The underlying protected plan still comes from the original disruption grid. These are synthetic comparisons with no estimated real-world probabilities.

At sixteen credits, the window removes laboratory bookings in weeks two through four. Work remaining after the final review is outside this score. At fifteen credits, the longer window leaves fewer laboratory slots earlier and the routine result fails to generalize. Neither schedule is qualified for care decisions.

Exported scores, the chosen window and individual comparisons are under `stress.adaptive.protectedPlan.holdout.recovery.timed.search`. Run `node capacity_stress_test.js` for independent enumeration of affordable pairs, queue reconstruction and selection checks.

## Rebook missed visits and compare reserve capacity · 0.200.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) eight-case example below with one week of advance notice, no switching fee and twelve weekly credits. Open **Can a missed visit be recovered?** and compare **Prebooked capacity** options. Select a missed case and workload to see first paired report weeks with and without rebooking.

Each trial omits one first scan visit. The comparison assumes a successful return one week later with all three scan jobs joining the ordinary queue. Both sides use identical slots and review dates. The return does not displace anyone by priority, but the extra work can delay other cases. Each of eight synthetic cases is tested under six workload combinations, giving 48 comparisons per option.

| Additional scans per open week | Laboratory slots | Total credits | Peak weekly credits | Newly covered on return | Trials affecting other cases |
|---|---|---|---|---|---|
| 0 | Protected | 77 | 12 | 0 | 0 |
| 1 | Protected | 87 | 14 | 0 | 0 |
| 2 | Protected | 97 | 16 | 20 | 0 |
| 3 | Protected | 107 | 18 | 20 | 0 |
| 2 | Fixed | 98 | 16 | 21 | 0 |

The weekly limit applies independently each week. Options above twelve credits are hypothetical in this example. The second extra scan slot helps, while the third adds spending without further recoveries here. The simulator also tests converting unlocked laboratory slots after the latest processing week that could still produce a report by review. This comparison ignores downstream work after review. Duplicate schedules and reservations above fifty scan slots are omitted.

A case counts as recovered only if it meets the selected target after returning and would miss that target without returning under those same reservations. Compare total cases covered after return as well. A larger reservation can reduce the number needing recovery. The other-case count includes any lost coverage, loss of a first report pair by review, or a later first pair. Trials have no probability weights.

For a counterexample, the four-case partner fixture in `capacity_stress_test.js` with one week of notice, two credits per change and review offset two recovers Clover 1 under protected slots with ordinary demand and no extra laboratory work. Aster 2 moves from week six to seven and Clover 2 from week four to five. All four still meet the reporting target.

Exported schedules and trial pairs are in `stress.adaptive.protectedPlan.holdout.recovery.options`. Run `node capacity_stress_test.js` to check pricing, notice, paired attendance and independently assigned service times. These estimates assume the return occurs and do not measure real attendance, clinical urgency or health effects.

## Test changed appointments with frozen reservations · 0.199.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), use the eight-case fixed reservation example with twelve weekly credits, one week of notice, no switching fee and five extra scan jobs. Under **What if appointments change?**, choose a trial to compare each case's first week with both report types available. The original fixed and protected schedules stay frozen throughout this evaluation.

The control keeps all appointments and adds no work. Each of eight cases can instead have its first scan visit delayed one week or missed, one case at a time. The three scan jobs move together. Review visits, deadlines and scheduled blood submissions stay unchanged. Cross these 17 attendance patterns with usual scan arrivals or five extra scan jobs in each of weeks zero and one, and with zero, five or six extra laboratory jobs ahead of initial intake. Laboratory processing stays open. This gives one control and 101 additional trials. These are synthetic sensitivity tests with no probability weights.

| Additional laboratory jobs | Additional trials | Protected plan lost a fixed case | First pair later under protected plan |
|---|---|---|---|
| 0 | 33 | 0 | 0 |
| 5 | 34 | 0 | 15 |
| 6 | 34 | 30 | 32 |

Each count records trials with at least one affected case. The last two columns can overlap. A delay compares cases with both report types by review under both plans. The complete-report target also requires all six scan jobs and all due laboratory values. A missing visit does not lower that target.

With six extra laboratory jobs, usual scan arrivals and everyone on time, Clover 2 has both reports by week four under fixed reservations and misses review under protected reservations. Aster 1 moves from week three to week four. The protected schedule bought one laboratory slot in week minus three where fixed bookings bought two. The original 60 planning schedules never included this intake surge.

Attendance alone also matters. In 14 of the 16 attendance-only trials, at least one case covered in the control missed review under both plans. Agreement between plans can coexist with lost access.

Exported results live in `stress.adaptive.protectedPlan.holdout`. The `names` array gives the order for `firstBoth`, where a null entry means the pair was unavailable by review. Run `node capacity_stress_test.js` to check both schedules against a separate assignment of tickets to dated service slots. The test does not establish accuracy for real attendance or clinical outcomes.

## Protect fixed coverage · 0.198.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), use the fixed reservation example below with **Advance booking in weeks** set to one. Under **Protect fixed coverage**, expand **Inspect protected reservations** to see each week's minimum and purchased slots. In **Inspect weekly decisions**, select a surge and pause to compare individual cases with calendar bookings. With zero notice and a positive switching fee the comparison uses the persistence rule. Setting both controls to zero hides the protected comparison.

One schedule is chosen before the disruption is known. For each week, replay the first winning fixed pair across all modeled disruptions. Record the maximum local scan work after available partner help and the maximum laboratory work actually processed. These two maxima form the weekly floor, even if they occurred in different scenarios. The schedule may reserve any integer pair from that floor through the fixed pair, with the initial notice weeks locked to the fixed pair. Switching fees count toward the service week's budget.

A forward search minimizes the sum of weekly credits, then the number of changes. Since every change has the same fee, each pair needs just two predecessor choices. It can keep the same pair or follow the cheapest preceding schedule. This cost minimum is limited to the stated floors and bounds. A plan that changes service timing might cost less and still meet some deadlines.

| Weekly limit | Change fee | Fixed cost over nine weeks | Protected cost | Credits saved | Changes | Minimum cases under both plans |
|---|---|---|---|---|---|---|
| 10 | 0 | 90 | 65 | 25 | 3 | 5 |
| 10 | 2 | 90 | 90 | 0 | 0 | 5 |
| 12 | 0 | 108 | 77 | 31 | 3 | 6 |
| 12 | 2 | 108 | 108 | 0 | 0 | 6 |
| 15 | 2 | 117 | 91 | 26 | 2 | 6 |

The fifteen-credit example spends thirteen credits per week under fixed bookings. The spare two credits allow the schedule to restore those slots after paying the change fee. The ten-credit example has no such margin.

The export stores the common schedule, floors and 60 scenario rosters in `stress.adaptive.protectedPlan`. Simulation stops on a roster mismatch. Run `node capacity_stress_test.js` for independent queue reconstruction and a backward search over feasible transitions. The comparison covers synthetic report availability by review within the tested grid. It does not establish performance outside that grid, clinical benefit or real-world savings.

## Book from the appointment calendar · 0.197.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) fixed reservation example below and set **Advance booking in weeks** to one. Compare the same 60 schedules and eight synthetic cases under two advance rules. The persistence rule carries today's serviceable demand forward. The calendar rule projects the waiting queues through already reserved slots, scheduled visits and laboratory submissions, routine arrivals, known closures and partner capacity. Both start with the same fixed winner and pay the same change fee.

| Weekly credits | Change fee | Fixed minimum | Persistence minimum | Calendar minimum | Calendar beats persistence | Calendar falls below fixed | Calendar mean weekly credits |
|---|---|---|---|---|---|---|---|
| 10 | 0 | 5 | 2 | 5 | 45 of 60 | 0 of 60 | 6.92 |
| 10 | 2 | 5 | 0 | 1 | 60 of 60 | 60 of 60 | 6.99 |
| 12 | 0 | 6 | 4 | 6 | 23 of 60 | 0 of 60 | 8.26 |
| 12 | 2 | 6 | 2 | 5 | 45 of 60 | 10 of 60 | 8.32 |

Minimum means the smallest number of cases with both report types by review. These comparisons count schedules equally and do not estimate probabilities. The calendar assumes all scheduled visits and submissions occur on time and the length of an ongoing pause is known. The fixed reference is chosen across the stress grid. Weekly decisions do not receive the realized future surge or pause.

Open **Inspect weekly decisions** and choose surge week zero with no pause. With ten credits and a fee of two, the week before the surge projects 33 scan jobs and two laboratory jobs. The surge brings actual scan demand to 38. The calendar reserves three scans and two laboratory slots. One case meets the reporting target, compared with zero under persistence and six under fixed reservations. Savings before the first scan expire each week and cannot fund later switches.

Run `node capacity_stress_test.js` to check booked pairs against exhaustive pricing and replay the queues. For every calendar decision tested, a paired schedule removes disruptions starting after the booking week. Its realized serviceable demand must equal the original forecast and both bookings must match. This checks the modeled information boundary under the tested settings. Real appointment adherence, hospital costs and clinical outcomes remain unknown.

## Advance reservations · 0.196.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), use the fixed reservation example below. Select **Advance booking in weeks** and **Credits per booking change**. Zero for both restores the immediate comparison. Open **Inspect weekly decisions** to compare case names and service weeks. Export includes the decision week, reserved slots, fee and total weekly cost.

The initial reservation uses the first fixed winner. The alternative assumes the current serviceable queues persist for up to three weeks. It observes arrivals, closures and partner availability before processing. It maximizes jobs retained from the fixed reservation, then total jobs, then prefers lower spending and fewer laboratory slots. A changed pair incurs one fee in the service week. Unused slots still cost credits during a pause. This rule ignores known future appointment dates, a limitation exposed by the first surge.

Eight synthetic cases, alternating forward order, both report types required, ten fictional credits each week, two per scan and one per laboratory slot. Across 60 equally counted schedules the fixed minimum was five cases.

| Notice in weeks | Change fee | Minimum cases | Schedules below fixed | Mean weekly credits |
|---|---|---|---|---|
| 0 | 0 | 6 | 0 | 5.90 |
| 1 | 0 | 2 | 45 | 6.03 |
| 0 | 2 | 1 | 40 | 5.93 |
| 1 | 2 | 0 | 60 | 6.16 |

For a week-zero surge without a laboratory pause, one week of notice and a two-credit fee leave zero scan slots for 38 waiting jobs. The next week buys three scans and two laboratory slots plus the fee. Six cases meet the fixed reporting target and zero meet it under delayed purchasing. These counts measure report availability by synthetic deadlines. They carry no clinical interpretation or estimated real-world probabilities. Run `node capacity_stress_test.js` to reproduce the queue and pricing checks.

## Reassign unused credits weekly · 0.195.0

Run the [pregnancy timeline](pregnancy.html#jointUpdate) fixed reservation example below. Under **Reassign unused credits weekly**, open **Inspect weekly decisions** and select a surge and laboratory pause. Repeat with ten and twelve fictional weekly credits. Both comparisons use alternating forward order and the same 60 disruption combinations.

| Weekly limit | Fixed ultrasound + laboratory slots | Lowest case count with fixed bookings | Lowest case count with weekly decisions | Schedules with a higher count | Schedules with a lower count |
|---|---|---:|---:|---:|---:|
| 10 | 4 + 2 | 5 | 6 | 4 | 0 |
| 12 | 5 + 2 | 6 | 6 | 0 | 0 |

The starting reservation is the highest ranked fixed plan across the modeled schedules. Ties use the fewest ultrasound slots. The reference is chosen once using the simulated scenario set. The comparison is in-sample. The weekly rule sees only the current queues after arrivals, current service availability, spare partner capacity and prices. It receives no future event dates or measurement results.

The rule retains the work each service could process under the reference reservation. It spends remaining credits to process as many additional waiting reports as possible, including background work. Ties favor lower spending, then fewer laboratory slots. Unused credits expire each week. The experiment assumes immediate reassignment without switching costs. It does not establish that staff or equipment can be exchanged this way.

In the twelve-credit example, mean adaptive spending was 7.01 credits per week over nine weeks. The four weeks before ultrasound follow-up started averaged 1.15 credits. The five weeks from the first ultrasound follow-up through review averaged 11.70. The fixed plan charges twelve credits every week, including weeks before ultrasound demand begins. Most of the apparent savings come from this booking assumption.

The export under `stress.adaptive` includes the reference pair, weekly decisions, waiting counts, spending and named cases meeting the selected definition under both approaches. The summary distinguishes cases present in every schedule from the lowest count across schedules. Run `node capacity_stress_test.js` to compare against explicit queue processing and exhaustive affordable weekly choices. The test also compares decisions across event schedules that share the same history through the decision week.

## Stress-test fixed reservations · 0.194.0

Run the [pregnancy timeline](pregnancy.html#jointUpdate) weekly budget example below. Choose **Alternating · forward**, the original review and **Both types**. Enable **Stress-test fixed reservations**. Use five extra local ultrasound reports for one week and a two-week laboratory processing pause.

All 49 affordable reservations face the same 60 combinations. The simulator fixes weekly capacity before the event dates are known. Each result counts cases with at least one follow-up ultrasound measurement and one recorded maternal blood value by their own review.

| Weekly reservation | Fictional credits per week | Baseline | Lowest count | Average count | Same cases as baseline |
|---|---:|---:|---:|---:|---:|
| 4 ultrasound, 2 laboratory | 10 | 7 | 5 | 6.63 | 40 of 60 |
| 5 ultrasound, 2 laboratory | 12 | 7 | 6 | 6.80 | 48 of 60 |

For this example the extra weekly ultrasound slot increases the minimum count by one. Six specific cases meet the definition throughout all scenarios with the twelve-credit plan. In general, the minimum count and the number of cases present in every scenario can differ. Inspect the named cases alongside the count.

The ultrasound surge can start in any hospital week from zero through the last selected review. It adds local background work ahead of that week’s case reports. Partner workload stays fixed. A laboratory pause can start from the earliest starting scan through that same final review. It stops processing new work while already processed reports continue through their release delay. In this example the start windows are weeks 0 through 4 and −4 through 4 respectively. Each event can also be absent. The six surge options crossed with ten pause options include the undisrupted baseline.

The comparison ranks plans by highest minimum count, then highest average count across equally weighted scenarios, then lowest weekly cost. It retains ties. These event weights are experimental choices and do not estimate real disruption probabilities. Prices charge for reservations even while work is paused. This experiment measures information availability only.

The shared export stores the chosen order, review offset, measure, extra demand and pause duration under `inputs.stress`. Under `stress`, each affordable plan includes its minimum, total across scenarios, unchanged case-set count, cases present throughout and first worst schedule. A null event start means absent. Run `node capacity_stress_test.js` for the independent ticket replay, case-set and ranking checks.

## Weekly reporting budgets · 0.193.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), run the eight-case example below. Open **Compare combined capacity** and enable **Compare weekly spending limits**. At the original review, select **Both types**, a weekly budget of 12 fictional credits, two credits per reserved ultrasound slot and one per laboratory slot.

| Queue order | Cases with both types out of eight | Ultrasound slots | Laboratory slots | Weekly spend | Weekly credits left |
|---|---:|---:|---:|---:|---:|
| Grouped forward | 6 | 5 | 2 | 12 | 0 |
| Grouped reverse | 5 | 5 | 2 | 12 | 0 |
| Alternating forward | 7 | 4 | 2 | 10 | 2 |
| Alternating reverse | 7 | 4 | 2 | 10 | 2 |

The simulation compares 867 combinations for each order and review offset. Of these, 49 fit this budget. Grouped forward first reaches seven cases at 16 credits. Alternating forward reaches seven at ten credits and cannot reach eight under these timing assumptions. Switch to **Complete** and no order reaches even one case at 12 credits. The first complete case under grouped forward requires 21 credits.

Cost is the weekly reservation for all local capacity, including unused slots. Partner support stays fixed outside the comparison. Prices are arbitrary whole numbers from one to ten. The budget ranges from zero through 660 credits, enough for the highest priced combination. These fictional costs are separate from the one-time outage recovery prices. Neither represents a hospital cost estimate.

The heatmap dims combinations above budget. The gold outline tracks the combination being inspected, even when unaffordable. The spending panel maximizes the count within budget and then minimizes weekly cost. It retains all equal-cost ties and reports the cost of the next attainable increase. Repricing keeps the original forecasts, calendars and case details unchanged. Invalid budgets disable export until corrected or pricing is switched off.

With pricing enabled, **Export shared queue** records `inputs.capacityPrices` and `spending.orders` for every order, review offset and availability definition. Each `frontier` starts at zero credits and lists each increase in attainable count. A null `next` means no higher count in the tested grid. Run `node shared_blood_test.js` for independent enumeration, boundary, tie and replay checks.

## Compare combined reporting capacity · 0.192.0

Use the eight-case [pregnancy timeline](pregnancy.html#jointUpdate) example below with one weekly laboratory slot and a two-week reporting delay. Under **Ultrasound and blood at the same review**, open **Compare combined capacity**. Each cell counts cases meeting the selected definition at the selected offset from their own original review. Use the two weekly slot selectors to move the gold outline. The original case histories, growth forecasts and timeliness scores stay fixed.

With the review offset at zero and the count set to **Both types**, the example yields these counts out of eight cases.

| Weekly local ultrasound slots | Weekly laboratory slots | Grouped forward | Alternating forward |
|---|---:|---:|---:|
| 6 | 1 | 5 | 6 |
| 7 | 1 | 6 | 6 |
| 6 | 2 | 6 | 7 |
| 7 | 2 | 7 | 7 |

The maximum at the original review is seven cases with both types. Grouped forward reaches seven with seven ultrasound slots and two laboratory slots. Alternating forward reaches seven with four and two. Selecting **Complete** changes the maximum to three cases. Grouped forward first reaches three with 21 and two, alternating forward with 25 and two. These outcomes illustrate why the definition matters. The comparison makes no assumption that a slot in one queue costs the same as a slot in the other.

The sweep varies local ultrasound capacity from zero through 50 and laboratory capacity from zero through 16. Each combination replays the same case calendar, workload, closures, partner support and laboratory hold. The scan and laboratory queues are independent. The comparison matches releases by case before counting availability. It does not recompute forecast accuracy for alternative capacities. Zero local ultrasound slots can still yield reports with partner support.

In the shared export, `capacityGrid.orders` contains reviews in offset order. Both `both` and `complete` contain a grid indexed first by weekly local ultrasound slots and then by weekly laboratory slots. For a positive maximum, `minimumPairs` lists each combination attaining that count for which no other such combination uses less of one resource and no more of the other. The list is empty for a maximum of zero.

Run `node shared_blood_test.js` to compare 104,040 counts against independently reconstructed schedules across three synthetic configurations. This checks computational consistency only.

## Information available at the same review · 0.191.0

Run the eight-case [pregnancy timeline](pregnancy.html#jointUpdate) experiment below with one weekly laboratory slot and two weeks of reporting delay. In **Ultrasound and blood at the same review**, compare the original reviews with one week later. **Inspect individual cases** shows each gestational week and hospital week. The offset advances each case from its own review date, so staggered cases can be at different hospital weeks.

| Original review | Both types | Ultrasound only | Blood only | Neither | Complete |
|---|---:|---:|---:|---:|---:|
| Grouped, either order | 5 | 2 | 1 | 0 | 0 |
| Alternating, either order | 6 | 2 | 0 | 0 | 0 |

One week later, seven cases had both types and one had ultrasound only under all four orders. None had complete information. These counts measure availability at review, including reports that missed earlier deadlines. They leave the original timeliness scores unchanged.

**Both** requires at least one of the six follow-up ultrasound measurements and one recorded maternal blood value. The starting scan is excluded. **Complete** is a subset of both and requires all six follow-up measurements plus recorded values for every sample collected so far, with at least one sample. New samples can change that denominator. A case without a sample yet falls under ultrasound only or neither. A pending report and a released report with no value are tracked separately.

To reproduce a missing-value case, keep eight varied profiles and use six-week spacing, two weeks between pairs, Clover six weeks later, 50 weekly ultrasound slots, 16 weekly laboratory slots and no laboratory delay. At original review, all eight cases have both types and no pending blood reports. Only four are complete because the Aster fixture has no recorded maternal hemoglobin value at week 26. The simulator never substitutes a value for that absence.

The shared export includes `availability.orders` only when blood reporting is enabled. Each order has `reviews` with counts and individual cases. Run `node shared_blood_test.js` to compare the combined view with raw hospital release times, reordered records and missing-value cases. This is a synthetic logistics comparison. It does not assess whether the information is sufficient for diagnosis.

## Maternal blood reports alongside ultrasound · 0.190.0

In the eight-case varied profile [pregnancy timeline](pregnancy.html#jointUpdate) example below, enable **Include fictional maternal blood reports**. Choose one laboratory slot per week and two weeks of reporting delay. Run **Compare queue orders**. Open **Follow one simulated pregnancy**, select Clover 1 and move **Review** from week 25 to week 28. The fictional week 24 maternal hemoglobin sample changes from pending to 114 grams per litre. Rewinding hides that value again.

**Compare laboratory capacity** counts reports released by each case’s original review among those collected by that review. In this example there are 13 such reports across eight cases. Later review selections leave this comparison unchanged.

| Delay after processing in weeks | One slot per week | Two slots per week | Sixteen slots per week |
|---|---:|---:|---:|
| 0 | 9 | 12 | 13 |
| 1 | 8 | 10 | 10 |
| 2 | 7 | 9 | 9 |

With no delay, three weekly slots were sufficient for all 13 releases. With a two-week delay, even immediate processing leaves four reports past review. These results depend on the fictional sample calendar and chosen delays.

Each Aster or Clover replica reuses the named maternal case’s encounter weeks and invented hemoglobin values from `trajectory.js` and `maternal.js`. The laboratory window begins at the case’s starting scan and ends before its forecast target. The independent laboratory queue processes older samples first, breaking ties by roster order. It has no other workload, inventory constraints or transport model. The hold begins after processing. Negative hospital weeks precede the earliest first follow-up. Lab results have no effect on the ultrasound forecasts and carry no diagnostic interpretation.

The shared export adds `blood.histories` with one snapshot per selectable review. Pending rows have no observed value or release date. A released report without a value is marked separately. The full simulation export includes later snapshots, the work schedule and the capacity comparison, so it is retrospective. In `blood.work`, submission and processing use hospital weeks. Collection and release use gestational weeks. A null minimum means no tested capacity released all due reports or there were no reports due. Run `node shared_blood_test.js` to check the laboratory calendar, review cutoffs and unchanged ultrasound forecasts.

## Revisit a forecast as reports arrive · 0.189.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate) and use the eight-case varied profile example below. In **Follow one simulated pregnancy**, choose Aster 1 and head circumference. Move **Review** from week 24 to week 27, then back. The week 28 target and chart scale stay fixed. The original queue deadline counts stay fixed too.

For grouped forward order, the week 24 measurements arrive in week 27. The first simulated path and the average across 2,000 paths tell different stories. Lengths and errors are in millimetres.

| Review week | First path predicted mean | First path absolute error | Mean absolute error across paths |
|---|---:|---:|---:|
| 24 through 26 | 266.5 | 1.8 | 6.907 |
| 27 | 262.8 | 5.5 | 4.324 |

The held-out size on path zero is 268.3 millimetres. The update reduced error on 1,320 paths and increased it on 680. Counts compare each selected forecast to the original forecast on the same path. They describe this synthetic batch under matching scanner correlation. They cannot establish how an individual pregnancy will develop.

The review selector starts at the second follow-up and ends one week before the third. Reports received together produce one snapshot. Weeks without arrivals reuse the last snapshot. Reports received in or after the target week never enter the forecast. Changing cases resets the review to that case’s second visit.

The shared export preserves the original example and adds `example.revisions` in week order. Each snapshot includes the readings visible on path zero, its scanner forecast, and paired accuracy counts across all paths for each measurement. The held-out outcome is stored separately. Run `node shared_pregnancies_test.js` for direct replays and checks that changing later report dates leaves earlier snapshots unchanged.

## Follow one simulated pregnancy · 0.188.0

Use the eight-case [pregnancy timeline](pregnancy.html#jointUpdate) example below with batch 1. Select **Varied reference sizes** under **Starting profiles**, run **Compare queue orders** and open **Follow one simulated pregnancy**. Change the case or chart measurement to compare the four forecasts. Dots mark predicted means, bars span the middle 80% ranges and the dashed line marks a held-out simulated size. All lengths are in millimetres.

The first example starts Aster 1 in week 16. Review occurs at week 24. The same simulated week 28 head circumference of 268.3 millimetres is held out across all four queue orders.

| Queue order | Week 20 reports available by review | Week 28 mean | Middle 80% range |
|---|---:|---:|---:|
| Grouped, forward | 3 | 266.5 | 255.5 to 277.4 |
| Grouped, reverse | 0 | 252.1 | 238.1 to 266.1 |
| Alternating, forward | 3 | 266.5 | 255.5 to 277.4 |
| Alternating, reverse | 2 | 266.7 | 255.8 to 277.7 |

The detail view uses the first of 2,000 paths under the matching scanner correlation assumption. No week 24 readings reached review in this example. A dash in a reading row means unavailable at review. The forecast uses only available measurements. The example outcome is displayed for retrospective scoring. The main queue tables still summarize all paths.

Varied profiles cycle starting weeks 16 through 22 and percentiles 10, 50 and 90 in roster order. Each starting measurement uses the same percentile column for that week in the local reference extract. These combinations are deliberately constructed for testing. They do not establish how often the measurements occur together, population diversity or clinical accuracy. Original fixtures remain the default. Both modes use the same growth assumptions.

**Export shared queue** includes each starting week, size and selected percentile, plus reference source locations and stored document digests for varied profiles. In each shared study, `example.visible` stores the two visits as available at review, `example.forecast` stores each predicted mean and range, and `example.outcome` holds the later simulated sizes. Run `node shared_pregnancies_test.js` to compare 192 individual histories to direct forecasts and check the local starting rows. The test does not revalidate external documents.

## Shared reporting for up to 16 pregnancies · 0.187.0

Follow the [pregnancy timeline](pregnancy.html#jointUpdate) example below. Select eight pregnancies, zero weeks between pairs and **Same week** for Clover’s offset. Press **Compare queue orders**. Six weekly local slots serve the initial backlog, other weekly demand and the reports for all eight cases.

| Order | Timely reports out of 48 | Cases with no timely reports | Lowest to highest timely count |
|---|---:|---:|---:|
| Grouped, forward | 15 | 3 | 0 to 3 |
| Grouped, reverse | 15 | 3 | 0 to 3 |
| Alternating, forward | 15 | 0 | 1 to 2 |
| Alternating, reverse | 15 | 0 | 1 to 2 |

Reversing the roster changes which cases receive reports first. Alternating spreads the available reports across more cases in this example. No case received all six reports on time. Timely counts do not establish the clinical value of a measurement or a preferred queue policy.

Select two through sixteen pregnancies in pairs. Each pair repeats the two fictional starting profiles with distinct random seeds for growth and measurement error. These are synthetic replicas, with no claim to represent population diversity. Seeds stay fixed across queue orders. Earlier versions reused one measurement error sequence for both cases. The two-case table below uses the updated sequences.

Set one or two weeks between successive pairs for rolling arrivals. The offset within each pair still applies. A later pair’s first visit can coincide with an earlier pair’s review. A hospital slot is used once regardless of which visit is served. Each case uses its own review deadline. The export records the pair count, interval, case seeds, ticket history and a distribution indexed by timely report count from zero to six. Run `node shared_pregnancies_test.js` for queue and replay checks.

## Two pregnancies sharing one queue · example updated for 0.187.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate) with the Clover settings under **When does scanner history help?**. Enable **Simulate a shared reporting queue**. Set six local reporting slots per week, six readings already waiting, three other readings per week, no initial closure and no partner. Choose batch 1 and **Same week** under **Pregnancies sharing one queue**. Press **Compare queue orders**.

Aster starts from the fictional week 20 scan and Clover from week 18. With four-week visit spacing, their first follow-ups occur in gestational weeks 24 and 22 respectively. Both arrive in hospital week zero. Each case contributes three measurements at each of two visits. The same twelve reports compete for slots in all four comparisons. Each pregnancy has 2,000 alternative growth paths under its assigned release calendar. The paths do not consume additional slots.

| Order within simultaneous visits | Aster timely out of six | Clover timely out of six | Aster week 32 head error | Clover week 30 head error |
|---|---:|---:|---:|---:|
| Grouped, Aster first | 6 | 3 | 4.736 | 7.258 |
| Grouped, Clover first | 3 | 6 | 7.759 | 4.575 |
| Alternating, Aster first | 5 | 4 | 4.737 | 4.627 |
| Alternating, Clover first | 4 | 5 | 4.788 | 4.575 |

Errors are mean absolute errors in millimetres for the scanner model with matching correlation. First reports must arrive before the second visit, and second reports by that visit. Older work precedes new work. Background arrivals precede both cases. Grouped order finishes one case’s head, abdomen and femur readings before starting the other. Alternating order takes both head readings first, then both abdominal readings and both femur readings. The gap measures only the difference in timely report counts. A smaller gap cannot establish clinical benefit.

Change the offset to move Clover’s first follow-up by up to one visit interval in either direction. Hospital week zero follows whichever case starts earlier. The comparison uses baseline local and optional partner capacity. It excludes surge, outage, recovery and pricing settings. It uses the first two scanner choices for both cases and ignores later fictional observations.

**Export shared queue** saves the weekly workload ledger, individual tickets in hospital weeks, and separate forecast studies in gestational weeks. Ticket index `i` is zero for Aster and one for Clover. Index `m` selects head, abdomen or femur starting at zero. A release after a case’s week 40 remains visible in the hospital ledger but is omitted from that case’s forecast calendar. Run `node shared_pregnancies_test.js` to check release dates and deadlines against a separate queue implementation.

## Recovery under equal spending limits · 0.185.0

On the [pregnancy timeline](pregnancy.html#jointUpdate), use the four-slot recovery example below. Enable **Compare equal spending limits** with four fictional credits per outage, one credit per reserved slot and one extra credit per flexible slot. Run **Compare 2,000 paths**. Each rule reserves as many whole slots as its credit and slot limits allow. Unused bookings still cost credits.

| Rule | Slots booked | Credits spent | Schedules missing a deadline out of 25 | Additional timely reports per credit | Week 30 head circumference mean absolute error in millimetres |
|---|---:|---:|---:|---:|---:|
| Onset | 4 | 4 | 13 | 0.220 | 5.601 |
| Return | 4 | 4 | 17 | 0.120 | 6.037 |
| Flexible | 2 | 4 | 16 | 0.130 | 5.930 |

With four slots each, Flexible missed fewer deadlines than Onset. At these prices the same spending limit bought only two flexible slots, and Onset missed fewer deadlines. This comparison uses batch 1 with the assumed scanner correlation present. It describes synthetic schedules and fictional prices.

Each case report counts once. The first three must arrive before week 26 and the second three by week 26. Without recovery, 95 of 150 reports were timely. Onset raised this to 117. Dividing the 22 additional timely reports by 25 schedules and four credits per schedule gives 0.220 reports per credit. Zero spending produces a dash in the display and null in the export. Report count measures availability. It does not measure diagnostic value.

In the export, each rule under `reporting.disruptions.recovery.rules` has a `priced` entry when pricing is enabled. It includes the selected curve point, per-schedule arrivals and work, spending, mean unused reservations through week 40 and gain per credit. The least cost matches or improves the number of missed schedules under the same rule. It does not guarantee the same forecast accuracy. Run `node scanner_cohort_test.js` to compare bookings and releases against the separate ticket queue.

## Timing extra reporting capacity · 0.184.0

On the [pregnancy timeline](pregnancy.html#jointUpdate), use the surge and partner outage example below. Set **Extra local slots per outage** to four and run **Compare 2,000 paths**. The recovery comparison holds local capacity at six weekly slots and reuses the same 25 disruption schedules and simulated growth paths.

Each slot processes one queued reading. Onset offers the whole limit once when the outage starts. Return offers it once when the connection returns. Flexible carries unused slots forward from onset through week 40. All three require open local service and process waiting work after regular slots. Work includes other cases in the queue. The same limit can lead to different actual use. Pricing controls leave this full-slot comparison unchanged and add a separate spending comparison.

| Rule | Schedules missing a deadline out of 25 | Mean extra slots used through week 26 | Mean extra slots used after week 26 | Week 30 head circumference mean absolute error in millimetres |
|---|---:|---:|---:|---:|
| None | 21 | 0 | 0 | 6.368 |
| Onset | 13 | 2.60 | 0 | 5.601 |
| Return | 17 | 1.40 | 0.32 | 6.037 |
| Flexible | 12 | 3.72 | 0 | 5.271 |

Errors use the scanner model with matching correlation in batch 1. Work after review cannot change the week 26 information available to the forecast. Each schedule receives equal weight. These synthetic results do not establish staffing needs.

Set the limit to 50 and expand **Compare smaller slot budgets**. Flexible first meets both deadlines across all 25 schedules at 13 slots. Onset and Return still miss deadlines in 10 and 14 schedules respectively at 50 slots.

The export under `reporting.disruptions.recovery.rules` contains each rule’s `curve` from zero through the chosen limit. Each point includes missed schedule count, mean slot use through and after review, and mean absolute errors in head, abdomen and femur order. A null `minimumForAll` means no tested limit met both deadlines for every schedule. At the selected limit, `rows` records release dates and actual work by week. Each row’s pattern selects the corresponding forecasts from `recovery.patterns`. Run `node scanner_cohort_test.js` to compare against the independent ticket queue.

## Reporting surges and partner outages · 0.183.0

Start with the [pregnancy timeline](pregnancy.html#jointUpdate) and the hospital example below. Set six local slots per week. Add five extra readings per week for two weeks. Enable spare slots at a second hospital with eight slots per week, four other readings per week, no initial backlog and a remote limit of four readings per week. Apply the same surge to both hospitals. Select a two-week remote outage. Run **Compare 2,000 paths** and open **Inspect start weeks**.

A surge adds demand before the case’s readings. An outage stops remote help while both hospitals continue their own work. Each enabled event starts once in weeks 22 through 26 inclusive. The experiment crosses all five surge starts with all five outage starts, including simultaneous events. Each schedule receives the same weight. All schedules reuse the same simulated pregnancies. These counts measure sensitivity to event timing and cannot estimate the probability of a disruption. The disruption baseline excludes extra recovery slots.

A schedule misses a deadline if any first-visit reading arrives in week 26 or later, or any second-visit reading is unavailable through week 26. Unreleased readings count as missed. The baseline meets both deadlines at six local slots per week. With both events enabled, 21 of 25 schedules miss at least one deadline at that capacity.

| Local slots per week | Schedules missing either deadline out of 25 |
|---|---:|
| 0–5 | 25 |
| 6 | 21 |
| 7 | 12 |
| 8–10 | 10 |
| 11–50 | 0 |

For batch 1 at six slots per week, the scanner model produced these week 30 mean absolute errors in millimetres when its assumed correlation held.

| Size | Baseline | Average across disrupted schedules |
|---|---:|---:|
| Head circumference | 4.612 | 6.368 |
| Abdominal circumference | 5.922 | 8.535 |
| Femur length | 2.068 | 2.378 |

The export stores start weeks, arrival dates and a visibility pattern for each selected-capacity scenario in `reporting.disruptions.scenarios`. Look up that pattern in `patterns` for results from both scanner assumptions and forecast models. The six positions follow head, abdomen and femur order at each visit. E means received before review, R means received during review week and a dash means unavailable at review. The `capacityCounts` array is indexed by local slots per week. A null `minimumForAll` means no tested capacity met both deadlines for every schedule. Run `node scanner_cohort_test.js` for the separate ticket queue comparison.

## Hospital reporting capacity · 0.182.0

On the [pregnancy timeline](pregnancy.html#jointUpdate), use the Clover settings under **When does scanner history help?** below. Enable **Simulate a shared reporting queue**. Set four local slots per week, six readings already waiting, three other readings per week and zero initial weeks without service. Leave partner support off. Run **Compare 2,000 paths** with batch 1 and open **Compare local capacity**.

Each path represents an alternative future for one pregnancy. The 2,000 paths do not enter the queue together. The queue starts at the first simulated follow-up in week 22. Each slot releases one measurement. Older work precedes new arrivals, then other readings precede the case’s head, abdomen and femur measurements in that order. At four slots per week, reports from weeks 22 and 26 arrive in weeks 24 and 28. Review is in week 26 on this simulated calendar, even if the original case is open at week 32.

| Local slots per week | Case reports before week 26 | Case reports through week 26 | Week 30 head circumference mean absolute error in millimetres |
|---|---:|---:|---:|
| 0–1 | 0 | 0 | 9.322 |
| 2 | 0 | 1 | 7.559 |
| 3–4 | 3 | 3 | 7.352 |
| 5 | 3 | 4 | 4.648 |
| 6–50 | 3 | 6 | 4.612 |

The table uses the scanner model with its assumed correlation present. Capacities are grouped only when exactly the same readings are available at both cutoffs. Six is the first capacity here that delivers all three earlier reports before review and all six through review. This threshold describes report availability for these synthetic inputs. It cannot establish a staffing requirement. A four-week local closure without support prevents the first three reports from arriving before review at every tested capacity.

The queue uses baseline local and optional partner settings. The partner serves its own queue before sharing spare slots. The baseline excludes surges, outages and recovery slots. The disruption comparison above uses surge and outage settings. Disable the queue to resume manual report dates. The export stores the workload in `inputs.hospital`, selected release weeks and weekly ledger in `reporting`, and both forecast models under `reporting.bands` for each capacity range. A null release means still pending through week 40. A null minimum means no capacity tested met both cutoffs. Run `node scanner_cohort_test.js` to compare 255 schedules against a separate queue that tracks individual tickets.

## Delayed and missing reports · 0.181.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) and the Clover settings in the next section. Change the week 22 head report to week 26 and the week 26 abdominal report to **Missing**. Keep the other four reports immediate. Choose batch 1, press **Compare 2,000 paths**, then expand **Effect of report timing**.

Review takes place in week 26. Only reports received before week 26 can inform the prediction of that visit’s readings. Reports received during week 26 can inform the prediction of underlying week 30 sizes. Later reports and missing measurements remain hidden from both forecasts. The simulator retains generated outcomes separately to score even withheld readings. No later review occurs within this experiment.

With the assumed scanner correlation of 0.8 present, the scanner model produced the following mean absolute errors. All values are millimetres. Each comparison reuses the same growth paths and measurement errors.

| Target | Immediate reports | Selected schedule | Paired increase | Standard error of increase |
|---|---:|---:|---:|---:|
| Week 26 head circumference reading | 3.961 | 6.355 | 2.395 | 0.105 |
| Week 30 underlying abdominal circumference | 5.922 | 7.818 | 1.895 | 0.114 |

Differences use unrounded values. Both increases persisted across batches 1 through 5. These are synthetic results for a fixed schedule shared by all paths. The schedule does not model why a report is missing or estimate the effect of a hospital staffing change.

The export stores `inputs.reportWeeks` as two rows in visit order, each containing head, abdomen and femur arrival weeks. A null entry means missing. Omitting the field selects immediate reports. Each model’s `timingChange` averages selected minus immediate absolute error across paths. The paired standard error `timingStandardError` measures sampling variation in that average. Run `node scanner_cohort_test.js` for direct replay and cutoff checks.

## When does scanner history help? · 0.180.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate) and use the Clover settings under **Forecasts using scanner history** below. Select 80% shared error variance and scanner 1 for both later visits. Under **Does scanner history help across pregnancies?**, choose batch 1 and press **Compare 2,000 paths**.

The experiment starts with Clover’s week 18 sizes and random seed 73. It replaces the remaining calendar with synthetic scans four weeks apart. Both models predict the recorded week 26 reading from the week 22 report, then use both reports to predict the underlying week 30 size. All three measurements arrive immediately. Later case values, hospital queues and delays play no role.

Each row compares the same 2,000 growth paths under two assumptions about errors in the week 22 and 26 readings. Values are week 30 mean absolute errors in millimetres. Lower is better.

| Underlying size | Correlation 0.8, independent model | Correlation 0.8, scanner model | Independent errors, independent model | Independent errors, scanner model |
|---|---:|---:|---:|---:|
| Head circumference | 4.874 | 4.612 | 4.812 | 5.189 |
| Abdominal circumference | 6.180 | 5.922 | 6.274 | 6.598 |
| Femur length | 2.167 | 2.068 | 1.870 | 2.029 |

The scanner model assumes a dimensionless correlation of 0.8 in both scenarios. It had lower average error for all three sizes when this held and higher error for all three when the errors were independent. The directions held across batches 1 through 5 with these settings. They provide no estimate of real scanner correlation or clinical accuracy.

**Export comparison** saves model inputs, random seeds, target weeks, paired counts and scores. Change is scanner minus independent absolute error averaged over paths. Its standard error measures sampling variation across simulated paths in millimetres. Coverage is the fraction inside the middle 80% range. The interval score is defined below. Run `node scanner_cohort_test.js` to check the accelerated calculation against direct forecasts.

## Scoring pre-scan predictions · 0.179.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) with Clover and the week 32 settings below. Assign scanner 1 to both later visits. Under **How close were the pre-scan predictions?** expand either week to see the actual fictional readings beside each model’s predicted means and middle 80% reading ranges.

| Model | Mean absolute error in millimetres | Mean interval score in millimetres |
|---|---:|---:|
| Independent | 2.242 | 21.204 |
| Scanner | 2.250 | 19.849 |

These six readings come from two visits in one fictional pregnancy. The first three predictions share the same starting information. On the remaining visit, the scanner model can use the earlier readings to estimate a persistent equipment offset. Its predictions include that offset and the remaining reading error. The separate future growth panel targets underlying sizes.

For each reading, absolute error is the distance between the predicted mean and the recorded value. The interval score is the range width plus ten times the distance outside it, with no penalty inside. Lower scores are better. The table gives equal weight to each reading available for both models. A small difference in this example cannot establish which model predicts better in general.

Set the week 24 head report to arrive in week 33. At review in week 32 only five readings are scored. Advancing review to week 33 adds the sixth score. The week 32 pre-scan predictions stay fixed because they use only reports that arrived strictly before that week. The current growth projections can still update. The export stores the paired count, averages and visit details under `scannerScores`. No scored pairs means null averages.

## Forecasts using scanner history · 0.178.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), select Clover at week 32 and use four-week spacing. Set starting spread and later scan error to 3 millimetres each. Set growth persistence to 0.5, head–abdomen correlation to 0.8, head–femur correlation to 0.6 and residual correlation to 0.5. These four parameters are dimensionless. Leave all reports available and the queue off. Set **Shared error variance across visits** to 80% and **Persistent variance common to all scanners** to 50%.

**How does scanner history change the forecast?** compares the same available readings under two assumptions. The original model treats later reading errors as independent. The alternate model estimates a persistent offset for each size on each scanner alongside size and growth rate. The first scan supplies the starting distribution. The two forecasts below use the same fictional week 24 and week 32 observations.

| Week 36 head circumference model | Mean in millimetres | Middle 80% range in millimetres |
|---|---:|---:|
| Independent | 319.98 | 311.27–328.70 |
| Scanner 1 both times | 320.85 | 312.49–329.21 |
| Scanner 1 then scanner 2 | 320.39 | 311.77–329.02 |

The scanner comparison uses the selected review week and the open-link reporting schedule when a queue is enabled. Delayed or withheld values remain excluded. The scanner forecast and its pre-scan scoring use persistent offsets for inference. The other coverage experiments still evaluate the independent model. Changing the hypothetical test noise or constant offsets does not change the side-by-side forecasts. Set the shared fraction to zero to hide the comparison.

The export contains `inputs.scannerModel` and `scannerForecast`. Its posterior records the size and growth-rate state at the latest scan using reports available by review. If a reading has effectively zero conditional variance, the alternative returns `UNAVAILABLE` and the original forecast stays available. The browser regression independently conditions the joint distribution on all available readings at once. Agreement checks the calculation under the assumed model. No evidence here establishes clinical accuracy or which model performs better on real data.

## Scanner changes and return visits · 0.177.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) with the 80% shared-error example below. Keep scanner 1 at week 24, choose scanner 2 at week 32 and set **Persistent variance common to all scanners** to 50%. The initial anchor stays outside this experiment. The scanner records where each measurement was acquired, independently of the hospital processing its report.

Each size has a separate random component common to all scanners, one specific to each scanner and one unique to the reading. In this example their shares of total error variance are 40%, 40% and 20%. Repeated errors for the same size have correlation 0.8 on the same scanner and 0.4 on different scanners. Total variance stays fixed. Returning to a previously used scanner restores the shared component with its earlier readings. These are hypothetical devices.

For Clover’s week 36 forecasts under flexible recovery at double price, the table compares the switch with using one scanner throughout. The first two columns give coverage changes in percentage points across 90 settings.

| Size | Lowest change | Highest change | Lower | Higher | Unchanged |
|---|---:|---:|---:|---:|---:|
| Head circumference | −0.45 | 0.00 | 57 | 0 | 33 |
| Abdominal circumference | −0.87 | 0.00 | 57 | 0 | 33 |
| Femur length | −0.22 | +2.72 | 5 | 52 | 33 |

**What changes with the scanner?** holds reporting dates, growth assumptions and total reading error fixed. Coverage changes describe the synthetic error experiment. They cannot establish which scanner to use. The displayed case forecast remains unchanged.

The exported `scanners` array lists scanner numbers 1 through 8 in acquisition order after the anchor. The dimensionless fraction `commonShare` multiplies `sharedError` to give the cross-scanner correlation. Each scenario includes `singleScannerCoverage` alongside the selected and independent comparisons. The summary records probability differences under `switchEffect`. Omitted scanner assignments use scanner 1 throughout. The browser example has two post-anchor visits. The numerical tests also exercise three post-anchor visits, including a return to the first scanner.

## Persistent errors across visits · 0.176.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate) with the four-credit example under **Forecast uncertainty under reporting delays** below. Choose **Match forecast** for test reading error, leave the three constant offsets at zero and set **Shared error variance across visits** to 80%.

Each size has its own random error component that persists across later visits in a simulated pregnancy. The remaining variance comes from independent reading errors. The first scan stays unchanged. A shared fraction of 0.8 means that two later errors for the same size have correlation 0.8. The total standard deviation of each reading stays at 3 millimetres in this example. This hypothetical mechanism could represent persistent equipment error. No equipment data were used.

For Clover's week 36 forecasts under flexible recovery at double price, the following changes are relative to independent errors with identical reporting schedules. Each entry counts settings or measures percentage points of coverage change across the same 90 settings.

| Size | Lowest change | Highest change | Lower | Higher | Unchanged |
|---|---:|---:|---:|---:|---:|
| Head circumference | 0.00 | +0.90 | 0 | 57 | 33 |
| Abdominal circumference | 0.00 | +1.72 | 0 | 57 | 33 |
| Femur length | −5.71 | +0.44 | 52 | 5 | 33 |

The forecast still assumes independent errors. Earlier and later readings can contribute with opposite signs when estimating growth rates. Persistent error can therefore increase or decrease the variance of forecast errors. Higher coverage alone does not establish better calibration. The target is 80%.

The export records the dimensionless fraction as `sharedError` under `reporting.interruptions.uncertainty`. Each scenario pairs `coverage` with `independentCoverage` at the same noise level, offsets and report availability. Summary `paired` changes are probability differences. Multiply by 100 for percentage points. The browser test compares the calculation with a joint error covariance matrix and 60,000 synthetic paths. A separate test perturbs individual readings over three later visits.

## Systematic reading offsets · 0.175.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) and the four-credit example under **Forecast uncertainty under reporting delays** below. Set **Test reading error** to **Match forecast**, keeping the forecast standard deviation at 3 millimetres. Set **Head offset** to +5 millimetres and leave both other offsets at zero. The offset applies to every available reading of that type after the first scan. The forecasting model assumes zero offset.

For Clover at week 32, flexible reporting at double the standard price produces the following week 36 results across 90 synthetic settings. Bias is the expected forecast minus simulated size. Each column reports its own extreme across the settings.

| Measurement | Lowest bias in millimetres | Highest bias in millimetres |
|---|---:|---:|
| Head circumference | +5.14 | +5.78 |
| Abdominal circumference | −0.15 | +1.42 |
| Femur length | +0.002 | +0.21 |

The head circumference range has a nominal coverage of 80%. Its modeled coverage falls to 67.89–75.97% with this offset. The model updates both size and growth rate from readings, so the projected shift can exceed the input offset. The assumed correlations also carry the offset to other measurements. Setting the three correlation controls to zero removes that transfer.

The experiment holds the displayed case forecast, reporting schedule and range widths fixed. It propagates the signed mean error separately from random error variance, then integrates the shifted Gaussian error over each forecast range. The export records offsets in `inputs.queue.testBias` when configured and the expected shifts in `biases` by future week and measurement. A missing case projection stays unavailable. The model-level shift is not an estimate of an individual baby's measurement error.

## Synthetic coverage under measurement error · 0.174.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) and the equal-spending example below. Keep **Later scan error** at 3 millimetres and set **Test reading error** to 6 millimetres. Both are standard deviations. Leave all three offsets at zero for this example. The test changes only the hypothetical measurement error after the first scan. The forecast, staffing rules, growth dynamics and report dates stay fixed.

For Clover’s week 36 head circumference, the nominal 80% range covers the simulated future size with probability 66.47% to 75.62% across the tested settings. With flexible recovery the range narrows in 17 of 90 settings relative to no extra slots. In five of those settings coverage also falls. The counts assign no probability to any outage or surge. Choosing **Match forecast** returns coverage to 80% under the model assumptions.

The calculation follows the error of the original forecast through each available reading, keeping its update weights fixed while varying the variance of independent, zero-mean Gaussian reading errors. Coverage integrates over synthetic paths and measurements for each fixed availability pattern. It concerns future size before any future reading error. It does not estimate a particular baby's outcome. The experiment assumes the reporting schedule is independent of growth and all other model assumptions hold. Real-world calibration remains unknown.

The export contains `coverage` probabilities ordered by week and measurement alongside `widths`. Under `reporting.interruptions.uncertainty`, `low` and `high` are the extrema across settings and `narrowerLessCoverage` counts simultaneous decreases in width and coverage. Missing readings still prevent individual mean projections. The browser regression checks the example against joint Gaussian conditioning and 60,000 seeded synthetic paths over four availability patterns.

## Forecast uncertainty under reporting delays · 0.173.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate) and use the four-credit example below with one extra credit per flexible slot. Select Clover at week 32 with four-week spacing. Set the starting spread and later reading error to 3 millimetres each. Use growth persistence 0.5, head–abdomen correlation 0.8, head–femur correlation 0.6 and residual correlation 0.5. These last four inputs are dimensionless.

**How much uncertainty remains?** compares each strategy with no extra slots for the same outage and demand. For the week 36 head circumference projection across 90 synthetic settings, the middle 80% model range changed as follows.

| Strategy | Deadlines met | Narrower ranges | Wider ranges | Widest range in millimetres |
|---|---:|---:|---:|---:|
| No extra slots | 40 | 0 | 0 | 34.65 |
| At outage onset | 49 | 11 | 0 | 34.65 |
| At reconnection | 45 | 6 | 0 | 34.65 |
| Flexible | 52 | 17 | 0 | 34.65 |

Partial results can narrow a range even if other readings remain pending. Under this linear Gaussian model, the reporting calendar and fixed covariance assumptions determine range width independently of measurement values. The simulator propagates covariance alone for these comparisons. When a measurement needed for the mean is unavailable, the mean and endpoints remain unavailable. Range width alone cannot establish forecast accuracy.

The export records full widths in millimetres under `widths` on each interruption and strategy result, ordered by the weeks and measurements in `reporting.interruptions.uncertainty`. Narrower and wider counts treat differences within one billionth of a millimetre as ties. The interface shows equal spending when enabled and equal slot limits otherwise. The export retains both comparisons when pricing is enabled.

## Recovery under equal spending limits · 0.172.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) with the four-slot recovery example below. Check **Compare equal spending limits**. Set four fictional credits per outage and one credit per reserved slot. Change **Extra credits per flexible slot** to test the price of keeping a slot available across weeks.

| Extra credits per flexible slot | Flexible slots booked | Flexible deadlines met | At outage onset | At reconnection |
|---|---:|---:|---:|---:|
| 0 | 4 | 57 | 49 | 45 |
| 1 | 2 | 52 | 49 | 45 |
| 2 | 1 | 41 | 49 | 45 |

Counts cover 90 synthetic settings with no assigned probabilities. Without extra slots, 40 met the deadline. Each strategy books the largest whole number of slots allowed by the spending and physical limits before the outage timing is known. All reserved slots cost credits even if unused. An unaffordable slot leaves the remaining credits unspent. The original equal-slot comparison stays visible.

**Export scan replay** records the price assumptions in `inputs.queue.pricing`. Under `reporting.interruptions.priced`, each rule includes a curve for every booking quantity from zero to the physical limit, including unaffordable quantities. Least cost is the smallest reservation cost matching that rule’s deadline count. It does not guarantee identical release times or projections. Each scenario’s `priced` record preserves its selected plan and the minimum slots needed to meet review, with null indicating the physical limit is insufficient. These are hypothetical reservation prices only.

## Limited recovery capacity · 0.171.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) with the week 32 interruption example below. Set **Extra local slots per outage** to four. Each strategy has the same maximum number of extra readings it can process. The model serves the ordinary queue first, including available remote help. Extra slots then process remaining work in queue order, including other cases. They cannot operate during a local closure.

| Strategy | Settings with every selected reading by review | Most selected readings still pending |
|---|---:|---:|
| No extra slots | 40 of 90 | 3 |
| Offer once at outage onset | 49 of 90 | 3 |
| Offer once at reconnection | 45 of 90 | 3 |
| Carry unused slots forward from outage onset | 57 of 90 | 3 |

The two one-week offers expire even if the local service is closed. Flexible use spends available slots on waiting work each week until exhausted or the calendar ends. The example assumes spare capacity can be reserved without a cost for flexibility. These counts describe the tested settings, with no probability assigned. Every strategy still leaves three readings pending in at least one setting.

**Export scan replay** includes summary counts under `reporting.interruptions.recovery`. Each interruption row has a `recovery` entry for each active rule. Its `work` and `used` count extra work through review. The release schedule continues through week 40. When a strategy brings forward a reading that was absent at baseline review, the schedule remains available but `projections` is null and `unavailable` counts the missing values. An empty projection list means no future visit fits. The other panels retain their original capacity assumptions.

## Remote reporting interruptions · 0.170.0

Use the [pregnancy timeline](pregnancy.html#jointUpdate) with the two-hospital settings below, including the simultaneous surge. Set **Test remote outage · weeks** to 2. Each alternative suspends remote help for two consecutive weeks. Both hospitals continue their own local work subject to the configured local closure. Work stays in queue order. Spare remote capacity becomes available again when the link reopens.

At Clover’s week 32 review the simulator compares nine outage starts with ten demand patterns each, including no surge. One example has a shared surge starting in week 28 and an outage in weeks 30 and 31. With uninterrupted help all three week 32 readings arrive by review. With the interruption the link reopens in week 32, but the readings arrive in week 33. Five local slots per week would meet this particular deadline under the interruption. Eleven are needed to cover every tested combination, including other surge timings.

**Extra pending** compares the same workload and review week with and without the outage. The displayed example uses the first largest increase, in order of outage start and then demand pattern, with no surge first. The forecast comparison uses only measurements available in each alternative by review. These synthetic examples assign no probabilities to outages and provide no clinical predictions.

**Export scan replay** includes the open-link baseline and all alternatives in `reporting.interruptions.rows`. Each row records the outage start, surge start (null for none), release weeks, pending counts, minimum local slots and future size projections. A null minimum means the deadline cannot be met within the tested 0–50 local slots per week. A null release means pending beyond week 40. Reproduce with `jointUpdate(report.inputs)`. Other panels retain the open-link baseline.

## Remote reporting between two hospitals · 0.169.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), select Clover at week 32 and enable the shared reporting queue. Use four local slots per week, six readings already waiting, three other readings per week and no initial closure. Add five extra readings per week for two weeks. Enable **Use spare slots at a second hospital** with eight partner slots, four partner readings per week, zero partner backlog and a remote limit of four per week.

| Demand scenario | Minimum local slots per week alone | Minimum local slots per week with help |
|---|---:|---:|
| No surge | 6 | 2 |
| Surge at the first hospital only | 11 | 7 |
| Same surge at both hospitals | 11 | 11 |

Toggle **Apply the same surge to both hospitals** to compare the last two rows. Each threshold is the smallest constant local capacity from zero through 50 that delivers every selected reading by the end of week 32 across all tested start weeks. Other cases can still be waiting. With the four local slots above and no surge, the selected case has three readings pending alone and none with help.

The partner clears its own work first and offers only unused capacity up to the remote limit. One remote slot completes one reading from the front of the first hospital's remaining queue. Work is processed in the same week, including during a local processing closure. This fictional exercise assumes uninterrupted remote access and compatible reporting services. It does not simulate patient transfers, real hospital connections or clinical decisions.

**Export scan replay** includes the assisted replay, the comparison without help under `reporting.isolated`, and partner work under `support` in each weekly ledger. The comparison without help masks measurements that only arrived on time with help. Future ledger entries are scenario projections. A surge can consume the partner's spare capacity and leave its own jobs waiting. No probability is assigned to this coincidence.

## Comparing workload surges · 0.168.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate). Choose Clover at week 32, enable the shared reporting queue and set six weekly slots, six readings already waiting, three other readings per week and zero weeks without service. Set the surge to five extra readings per week for two weeks. Keep review at week 32.

| Surge starts in week | Selected readings pending at review | Minimum weekly slots to finish by review |
|---|---:|---:|
| No surge | 0 | 6 |
| 24 through 28 | 0 | 6 |
| 29 | 1 | 7 |
| 30 | 3 | 8 |
| 31 or 32 | 3 | 11 |

Each row tests a single surge beginning between the second scan and review. The simulation ends at week 40. It assigns no likelihood to start weeks. The minimum for all starts is the smallest constant weekly capacity that meets the selected case's deadline in every tested scenario. It says nothing about clearing every other case. The table of projected sizes compares the same next visit across scenarios when a future visit exists. The main replay remains the baseline.

**Export scan replay** includes all start weeks together in `reporting.surge.rows`, with reading release dates, counts pending, capacity thresholds and future size projections. The surge adds competing work only. Each comparison uses the baseline readings available by review and removes any delayed beyond review. Use `jointUpdate(report.inputs)` to reproduce the bundle. Set extra readings to zero to turn off the comparison. All examples use fictional workloads.

## Shared reporting workload · 0.167.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), select Clover at week 32 and turn on **Simulate a shared reporting queue**. This simulates work after a scan. It leaves appointment availability unchanged. The first scan is already reported. Starting at the second scan, each reading uses one reporting slot. Older jobs go first. Other cases arriving that week enter before the selected scan's head, abdomen and femur readings, in that order. Unused slots expire each week. Initial weeks without service still accumulate work. All assumptions are fictional.

With six readings already waiting, three other readings per week and four weekly slots, the week 24 results arrive in week 26 and the week 32 results arrive in week 33. Six slots per week is the lowest constant capacity that delivers every selected result by week 32. This threshold counts only the selected case. It does not guarantee the whole queue clears. A release in the review week counts as available by the end of that week. The forecast made before that week's scan stays fixed.

**Weekly workload through week 40** shows totals including other cases. A dash in the release table means still pending beyond the simulation. The export records controls in `inputs.queue`, release weeks in `reporting.arrivals` and weekly counts in `reporting.ledger`. Rows after review are simulated future workloads. Only received measurements are included. Replay with `jointUpdate(report.inputs)`. Turn off the queue to restore manual report choices.

## Report timing and forecast revisions · 0.166.0

In the [pregnancy timeline](pregnancy.html#jointUpdate), select Clover at week 32. Use the settings in the partial scan example below. Set the **Head** report week for the week 32 scan to 33. Advance **Review week** from 32 to 33. The week 36 head circumference mean changes from 321.89 to 319.98 millimetres. The revision table holds the projection week fixed so you can compare the same forecast before and after each report batch.

Each fictional visit starts with a forecast based on reports from strictly earlier weeks. Reports arriving in that week enter together after the forecast. Errors become available once the corresponding reading arrives. The model reprocesses measurements in scan order even if an older result arrives last. The initial scan stays complete. Review can advance through week 40 without adding visits. Changing the selected visit history resets the report schedule.

The timed export records report weeks in `inputs.arrivals` in head, abdomen and femur order. Withheld reports have a null arrival. Both pending and withheld sizes are null. Replay the export with `jointUpdate(report.inputs)` at the exported review week. A redacted export cannot recover future readings. Each visit's `posterior` uses reports received through that visit week. The top-level `state` is the estimate at the last scan revised through review. The `revisions` array preserves projections at the last scan and each subsequent report week. Only this replay uses the report controls. No hospital feed, clinical decisions or care outcomes are simulated here.

## Partial scan replay · 0.165.0

Open the [pregnancy timeline](pregnancy.html#jointUpdate), select Clover at week 32 and find **Which readings have arrived?** Uncheck any combination of head circumference, abdominal circumference and femur length after the initial complete scan. Check a reading again to replay its arrival at the original measurement week. The original checkbox-only comparison assumes immediate reporting. Use the report week controls above to introduce delays.

Only **What changed after the next scan?** and **Export scan replay** use these selections. Changing the visit history resets the checkboxes. Other panels still use their own inputs. Unavailable readings are exported as null and receive no error score. A completely withheld visit advances the model clock without updating from measurements. Restart requires all three readings at its starting visit. The history model can still project all three sizes using earlier data and the assumed correlations.

For a reproducible fictional example, use four-week spacing, starting spread and later reading error of 3 millimetres each, growth persistence 0.5, head–abdomen correlation 0.8, head–femur correlation 0.6 and residual correlation 0.5. The last four controls are dimensionless. With all readings, the week 36 head circumference projection has a middle 80% model range of 311.3–328.7 millimetres. Withhold only the week 32 head reading and the range widens to 308.7–335.1 millimetres. These are uncalibrated model outputs.

## Intermediate failure probabilities · 0.164.0

In the [weekly supply simulator](index.html#readiness), follow the example below and choose **Include intermediate probabilities** after comparing hospitals. This adds the midpoint of each original and entered probability, rounding halves up to whole percentages and skipping duplicates. The eight-week example grows from 57 to 209 settings. The export keeps endpoint rows first, their scores under `endpointOnly`, and the tested percentages under `axes`. Each setting uses the same demand calendar. Outcomes between sampled values remain unknown.

### A tie that disappears

Run this from the project directory with Node.js.

```js
const {policyRobustness} = require('./readiness');
const calendar = {intake:4,weeks:5,offset:3,advance:3,moved:3,groups:3,
  stock:7,capacity:8,life:4,reserve:4,lead:2,outage:-1};
const pair = {secondStock:3,start:0,persist:0,shared:0,delay:1,protect:0,transfer:4};
const result = policyRobustness(calendar,pair,{start:100,persist:100,shared:100},true);
console.log(result.endpointOnly, result.summary, result.rows[result.summary.average.regret.at]);
```

All four rules tie at zero regret across the 36 endpoint settings. Across 131 settings, **Mean receipts and adjusted demand** has maximum regret of 0.125 fictional packs compared with 0.25 for each other rule. One difference appears starting in week 5 with 100% failure after normal supply, 50% after failure and independent draws. Expected combined shortage is 9.25 packs with adjusted demand and 9.5 for the other rules. Worst mean shortage remains 32 packs for every rule. These figures describe synthetic inventory behavior only.

## Worst outcomes across environments · 0.163.0

Use the [weekly supply simulator](index.html#readiness) with the **Changing failure conditions** example below. After **Compare hospital shortages**, choose **Compare all change weeks**. The simulator tests 57 settings. It keeps the original setting once and tests seven other combinations of the three probabilities at each of eight possible change weeks. The single change week entered above applies only to **Test original choice**.

For each rule, **worst mean** is the largest expected combined shortfall across those settings. **Largest regret** is the largest gap between the rule's expected shortfall and the lowest expected shortfall among all four rules in the same setting. Both measures count fictional packs across the full calendar. Probabilities weight failure histories within each setting. The settings themselves have no assigned likelihood. Only the original and entered values for each probability are tested. An intermediate probability or another calendar could produce worse outcomes.

### A case where the rankings differ

In the standalone example, use four histories per week for five intake weeks, a three-week offset, and three histories moving three weeks earlier in each of the final three groups. Set weekly fresh supply to seven, route capacity to eight, reserve to four packs and reserve lead to two weeks. Disable road closure with −1. Use three packs per week at the second depot, a four-pack transfer limit, zero donor minimum and one open week of travel. Set the original percentages for failure after normal supply, failure after failure and shared draws to 10, 40 and 20. Set their changed values to 55, 85 and 80. Leave other controls at their defaults.

| Method | Worst mean shortfall | Largest regret |
|---|---:|---:|
| Latest receipt | 22.4659 | 0.0567 |
| Mean receipts | 22.4685 | 0.0448 |
| Mean receipts and adjusted demand | 22.4665 | 0.0421 |
| Selected from past errors | 22.4659 | 0.0567 |

The latest receipt and adaptive methods tie on worst mean. Adjusted demand has the smallest maximum regret. The differences are small, and the displayed precision describes model arithmetic only. This example was selected to illustrate disagreement between the criteria.

Expand **Inspect a setting for each maximum** for an example of each extreme. The export's `pair.grid` contains the settings and results. Each `at` index starts at zero and identifies a row attaining the maximum within one billionth of a pack. The `newMass` field gives the probability of failure histories that were impossible under the original settings. Changing any probability clears the grid. Changing only the single test week leaves the grid intact.

Run `node readiness_test.js` to check every setting in the 36-setting example against separate replays, plus ties and newly possible histories. Use `python readiness_browser_test.py` for mobile display, export and invalidation.

## Changing failure conditions · 0.162.0

Open [Weekly newborn supply](index.html#readiness). Set second depot supply to eight packs per week, transfer limit to ten, donor minimum to zero and transfer travel to two open weeks. Keep the remaining defaults. Choose **Compare hospital shortages** and then **Test original choice**.

After four scheduled weeks, starting in week 24, the chance of a depot failure following normal supply changes from 15% to 55%. Following a failure it changes from 60% to 90%. The chance of a shared draw changes from 75% to 25%. Each depot retains its previous state at the transition. All policies carry their inventory, shipments and prior observations forward.

| Mean combined shortfall in fictional packs | Original | Changed |
|---|---|---|
| Latest receipt | 52.52 | 86.24 |
| Mean receipts | 50.19 | 84.49 |
| Mean receipts and adjusted demand | 50.19 | 84.49 |
| Adaptive selection | 52.44 | 86.22 |

Mean receipts wins the original tie by table order and remains tied for the lowest fixed mean after the change. The increase in overall shortage is distinct from the extra shortage attributable to retaining that choice, which is zero here. The fixed choice uses only the original distribution. The changed benchmark compares entire fixed rules using the changed distribution. It is evaluated after the choice and never controls a shipment.

The failure window spans up to eight scheduled demand weeks. The change may start in any of those weeks. Both evaluations cover the full calendar. Only the probabilities of disruption histories change. The simulator reuses outcomes for identical histories because shipment decisions cannot see the probability settings. The separate adaptive selector continues learning from observations.

Export after testing. Under `pair.shift`, `locked` identifies the original fixed choice and `excess` is its additional expected shortfall over the changed fixed benchmark, treating differences below one billionth of a pack as ties. The fraction `changed.newMass` counts the probability of histories impossible under the original assumptions. The default example only reweights existing possibilities. Setting the original chance of failure after normal supply to zero allows a later positive chance to introduce previously impossible histories. These are synthetic stress tests, with no independent clinical data.

Run `node readiness_test.js` for state carryover, selection isolation, newly possible paths and boundary checks. Run `python readiness_browser_test.py` for display and export checks.

## Separate policy replays · 0.161.0

In [Weekly newborn supply](index.html#readiness) set the second depot to eight fresh packs per week, weekly transfer limit to ten, donor minimum to zero and travel to two open weeks. Leave the other standalone defaults unchanged. Choose **Compare hospital shortages** and inspect **Separate policy replays**.

| Weighted means in fictional packs | Sent | First short | Second short | Combined short |
|---|---|---|---|---|
| Latest receipt | 5.50 | 19.23 | 33.29 | 52.52 |
| Mean receipts | 8.49 | 19.30 | 30.89 | 50.19 |
| Mean receipts and adjusted demand | 8.49 | 19.30 | 30.89 | 50.19 |
| Selected from past errors | 6.69 | 19.43 | 33.01 | 52.44 |

Every policy encounters the same demand and disruption histories. Each fixed policy uses one method at both hospitals throughout a replay. Each site in the adaptive replay selects its own method. Transfers, local inventory, expiration, orders and subsequent receipts evolve separately for each rule. The comparison uses rounded whole-pack requests and includes histories where no transfer occurs.

Relative to the adaptive selector, using mean receipts reduces combined shortages in 56.86% of weighted histories and increases them in 2.05%. At least one hospital experiences a larger total shortfall in 35.05%. A combined improvement and an individual loss can occur together. No actual patient or hospital data enter the example.

Export after running the comparison. Under each of `pair.independent` and `pair.selected`, the `policies.fixed` rows compare each fixed rule against the selector. The older `learning` row compares the selector against the latest receipt rule, so the direction reverses. The lowest mean among whole fixed rules is `minimum`. The `leaders` list includes ties within one billionth of a pack. The `hindsight` value of 50.12 packs averages each history's lowest combined fixed-policy shortfall. It requires future knowledge and cannot be used to choose a rule in advance.

Run `node readiness_test.js` to compare with an independent pack replay of 1,024 paired failure histories for each of two demand schedules. Run `python readiness_browser_test.py` for mobile layout, comparison direction and export checks.

## Selecting forecasts from past errors · 0.160.0

Open [Weekly newborn supply](index.html#readiness). Set second depot supply to eight packs per week, transfer limit to ten packs, donor minimum to zero and transfer travel to two open weeks. Leave the other standalone defaults unchanged. Choose **Compare hospital shortages**.

| Weighted means under selected sharing | Latest receipt | Selected from past errors |
|---|---|---|
| Local shortfall error at the second hospital, packs per forecast | 3.73 | 4.19 |
| Packs sent between hospitals | 5.50 | 6.69 |
| First hospital shortfall in packs | 19.23 | 19.43 |
| Second hospital shortfall in packs | 33.29 | 33.01 |
| Combined shortfall in packs | 52.52 | 52.44 |

Each hospital starts with the latest receipt method. At the end of each week, it scores forecasts due that week against observed unmet demand, then chooses the method with the lowest cumulative absolute shortfall error. Ties within 0.0000000001 packs favor latest receipt, then mean receipts, then the adjusted method. Pending forecasts contribute nothing until their target week. Each history starts fresh.

**Forecast accuracy at nominal arrival** scores the selection rule on the same local histories as the three individual methods. **Transfer decisions from past errors** runs a separate comparison against the latest receipt arrival rule. Here forecasts include known incoming stock. A forecast is issued when exactly one hospital is short, the link is open and nominal arrival is in the calendar. The chosen shortfall estimate is rounded to the nearest whole pack before donor and transfer limits apply. Zero travel uses the observed shortage.

The transfer replay scores all three estimates against the shortfall that actually occurs under the selected policy. Earlier transfers can change that outcome. The errors do not establish how each competing policy would have performed had it controlled earlier shipments. In this synthetic example, selection lowers combined shortfall in 6.46% of weighted histories and raises it in 3.35%. At least one hospital is worse off in 7.50%.

The export places local selection scores under `pair.forecastCheck` in each site's `scores.selected`. Under each failure model, `learning` compares the selection rule to `arrival`. Run `node readiness_test.js` for independent selection checks across three delays and 1,024 five-week paired transfer histories. Run `python readiness_browser_test.py` for display and export checks.

## Forecast accuracy at nominal arrival · 0.159.0

In [Weekly newborn supply](index.html#readiness) set second depot supply to five packs per week and transfer travel to two open weeks. Leave the other standalone defaults unchanged. Choose **Compare hospital shortages**. Under **Forecast accuracy at nominal arrival**, compare each method against later simulated demand and unmet requests at each hospital.

| Mean absolute error in packs per forecast | First hospital demand | First hospital shortfall | Second hospital demand | Second hospital shortfall |
|---|---|---|---|---|
| Latest receipt | 2.19 | 6.23 | 1.94 | 2.68 |
| Mean receipts | 2.19 | 5.51 | 1.94 | 3.35 |
| Mean receipts and adjusted demand | 2.52 | 5.83 | 2.27 | 3.67 |

The first two methods use the original schedule. The third adds the mean observed demand deviation from schedule and floors demand at zero. Receipt and deviation averages use up to three weeks through the shortage week. Each method repeats its projected weekly depot receipt through nominal arrival. A shortage means there is no usable stock left at departure. Forecasts allow fractional packs. Positive shortfall bias means the method predicted more unmet requests than occurred on average.

All three methods use the same adaptive local histories without transfers. Each shortage week with an open link and an in-calendar future nominal arrival counts, even if no donor has surplus. The target week is the departure week plus the entered delay. Subsequent link interruptions do not change that target. The comparison scores forecasting assumptions separately from transfer decisions. It does not switch the active transfer rule.

Each eligible forecast contributes its history probability to the denominator, so histories with more eligible weeks contribute more. No eligible forecast gives a null score, including for immediate transfers. Each hospital's own failure probabilities are unchanged by the shared-draw setting. Export after running the comparison to inspect `pair.forecastCheck`, including the expected eligible count, scores and an example input history with its later outcome when available. Examples illustrate one path and are not estimates of typical performance.

Run `node readiness_test.js` for independent probability enumeration and future-closure checks. Run `python readiness_browser_test.py` for score display, missing results and export.

## Demand at arrival · 0.158.0

Open [Weekly newborn supply](index.html#readiness). Set second depot supply to 8 packs per week, transfer limit to 10 packs, donor minimum to zero and transfer travel to two open weeks. Keep other standalone defaults. Choose **Compare hospital shortages** and inspect **Incoming transfers**.

| Mean packs under selected sharing | Repeat requests | Count incoming | Project to arrival |
|---|---|---|---|
| Sent | 6.90 | 5.68 | 5.50 |
| First hospital shortfall | 19.48 | 18.25 | 19.23 |
| Second hospital shortfall | 32.96 | 33.58 | 33.29 |
| Combined shortfall | 52.44 | 51.83 | 52.52 |

The third rule triggers only when a hospital already has unmet demand. The recipient starts the projection with no usable stock. Each future week through nominal arrival, assume the latest observed depot receipt repeats. Include shipments already in transit when due, preserving expiry dates. Remove expired packs and use the oldest remaining packs for originally scheduled demand. Missed demand does not accumulate. Request the projected gap in the arrival week subject to the same donor, transfer and expiry limits. Immediate transfers use the actual gap.

The projection assumes uninterrupted future travel. It does not read later failures or actual shifted demand. Repeating a zero receipt can overstate shortages after recovery. Repeating a large receipt can understate them after a new disruption. This example illustrates why reduced shipments alone cannot establish a benefit.

The export adds `arrival` under both failure models. Its changes are relative to `aid`, the repeat rule. The donor comparison continues to use repeat requests. Test with `node readiness_test.js` and `python readiness_browser_test.py`.

## Incoming transfers · 0.157.0

Open [Weekly newborn supply](index.html#readiness). Set **Second depot packs per week** to 5 and **Transfer travel in open weeks** to 2. Keep the other standalone defaults. Select **Compare hospital shortages** and inspect **Incoming transfers**.

| Mean across the selected failure histories | Repeat requests | Count incoming |
|---|---|---|
| Packs sent between hospitals | 6.94 | 4.07 |
| First hospital shortfall in packs | 20.42 | 17.55 |
| Second hospital shortfall in packs | 41.55 | 44.42 |
| Combined shortfall in packs | 61.97 | 61.97 |

Counting incoming packs reduced shipments in 57.34% of weighted histories. In every one of those histories at least one hospital had a larger total shortfall. The unchanged combined mean conceals how shortages moved between hospitals.

After local demand, the alternative rule subtracts shipments already heading to the requester from its current gap before applying transfer and donor limits. It counts only packs whose expiry is strictly later than the earliest possible arrival given remaining travel. It assumes no further interruption. A current shortage still counts as missed. A shipment intended for one week may be needed again the next week, so counting it against a new request can suppress a useful transfer. Depot orders continue to use only stock on hand. With zero or one open week of travel, both transfer rules coincide.

The export compares `incoming` against `aid` within each failure model. The `fewerWithoutSiteLoss` fraction counts histories with fewer packs sent and no increase in either hospital's total shortage. The donor minimum comparison still uses repeat requests. Run `node readiness_test.js` for the independent four-week and six-week replays and `python readiness_browser_test.py` for the mobile comparison and export.

## Transfer delays and donor minimums · 0.156.0

In [Weekly newborn supply](index.html#readiness), set transfer travel to one open week, the first blocked transfer week to 24 and blocked transfer weeks to two. Keep the other standalone defaults and choose **Compare hospital shortages**. The donor comparison uses the selected failure sharing percentage. It compares zero, the entered donor minimum and the fixed reserve target as separate minimums, removing duplicates.

| Donor minimum in packs | Mean packs sent | Mean combined packs short | Both short in the same week | Either hospital worse than local inventory |
|---|---|---|---|---|
| 0 | 1.80 | 32.40 | 58.71% | 11.18% |
| 5 | 1.07 | 32.50 | 58.71% | 5.83% |
| 10 | 0 | 33.10 | 56.24% | 0% |

A current shortage triggers a request after local use. A delayed transfer cannot fill that missed request. Travel counts subsequent open weeks. Arrivals retain their original expiry dates and enter inventory before new orders. The sender chooses the oldest packs that would survive the nominal journey without anticipating future interruptions. A blocked link prevents new departures and pauses travel. Packs can expire during a delay. The simulation skips departures whose nominal arrival would fall beyond the horizon. Trips delayed past the horizon remain pending. Repeated requests do not deduct outstanding shipments. This is a fictional planning exercise with two sites and one transfer link.

In the export, `pair.donorComparison` contains the selected-sharing outcomes by donor minimum. Within each row, mean sent equals mean arrived plus mean expired in transit plus mean pending, up to rounding. Run `node readiness_test.js` to check 41,472 paired histories against individual-pack accounting across six transport settings.

## Mutual assistance · 0.155.0

Open [Weekly newborn supply](index.html#readiness) with the standalone defaults and choose **Compare hospital shortages**. The first table keeps inventory local. **Mutual assistance** replays the same failure histories with a weekly transfer limit of five fictional packs and a donor minimum of five. Set the limit to zero to disable transfers.

| Full calendar outcome | Independent failures | Shared draw in 75% of weeks on average |
|---|---|---|
| Mean combined packs short, local only | 33.10 | 33.10 |
| Mean combined packs short, with assistance | 29.14 | 31.91 |
| Both short in the same week at least once, local only | 26.03% | 56.24% |
| Both short in the same week at least once, with assistance | 40.59% | 58.71% |
| At least one hospital has a larger total shortfall with assistance | 19.24% | 5.72% |

A transfer covers a current gap after both hospitals use their own stock. The donor gives the earliest expiring packs first and keeps at least the configured minimum when sending. The recipient uses transferred packs immediately. The default transfer link remains open and delivers in the same week, even during a depot road closure. Transport costs are omitted. Both sites reorder against their revised inventory in subsequent weeks. A donor may then have less stock when both depots fail. The comparison measures this tradeoff over the full calendar without using future failures to decide a transfer.

The export includes `aid` under each of `pair.independent` and `pair.selected`. The fields `improved` and `worse` compare combined shortfall against local inventory. The field `siteWorse` counts histories in which either site's total shortfall rises. This can overlap with a combined improvement. Probabilities are fractions, and mean shipments and shortages count packs. The synthetic example provides no basis for a hospital transfer policy.

Run `node readiness_test.js` for comparison against an independent individual-pack replay of 6,912 paired histories per transport setting across three shelf lives, three donor minimums and three transfer limits.

## Two hospitals under repeated supply failures · 0.154.0

Open [Weekly newborn supply](index.html#readiness) with the standalone defaults. Select **Compare hospital shortages**. Each hospital has its own depot and adaptive inventory. The hospitals share the configured demand schedule, temporary reduction and road closure. The separate event probability controls and uncertain reopening exercise do not enter this comparison.

| Full calendar measure | Independent draws | Shared draw in 75% of weeks on average |
|---|---|---|
| First hospital ever short | 65.28% | 65.28% |
| Second hospital ever short | 65.28% | 65.28% |
| At least one hospital ever short | 87.95% | 73.10% |
| Both short in the same week at least once | 26.03% | 56.24% |
| Mean combined packs short | 33.10 | 33.10 |

The model starts each depot in the normal state. Failure removes fresh stock for one week. The chance of failure is 15% following normal supply and 60% following a failure. These are illustrative percentages. A new draw each week determines whether both depots use one common uniform random number or two independent numbers. Each depot compares its number to its own current failure probability. With a common number, the chance of both failing equals the smaller probability. With independent numbers, it equals their product. Sharing changes the timing of joint shortages while preserving each hospital's own distribution. This first comparison keeps inventory local.

The simulation enumerates every positive-probability pair of failure histories over the first eight scheduled demand weeks, or fewer if the intake is shorter. The default has 65,536 paired histories. The cap bounds enumeration cost. Subsequent weeks use the configured supply schedule. Inventory, expiration and shortages continue through the full calendar. The export's `pair` section reports the settings, active span in weeks, path counts, summed probability mass and outcomes. Floating-point summation can cause small rounding differences.

Run `node readiness_test.js` for the independent three-week check using 32,768 equally weighted draw sequences per sharing mode. Run `python readiness_browser_test.py` for controls, mobile layout, export and invalidation.

## Temporary supply loss and uncertain reopening · 0.153.0

In [Weekly newborn supply](index.html#readiness) use the example under **Adaptive replenishment** below. Choose **Compare reopening times** with a 50% chance of staying closed each week. Repeat after setting the first reduced stock week to 23, the duration to two weeks and the reduction to 15 packs.

| Weekly depot supply | Fixed mean shortfall | Adaptive mean shortfall | Fixed chance short | Adaptive chance short |
|---|---|---|---|---|
| 25 packs throughout | 1.925 | 1.325 | 19% | 13% |
| 10 packs in weeks 23 and 24, otherwise 25 | 4.025 | 4.025 | 37% | 37% |

The temporary reduction affects all calendars and comparisons. Supply cannot fall below zero. The order rule learns about lower receipts through inventory carried into the next week. A stock reduction alone does not trigger an adaptive increase. Inspect **Weekly fresh supply and receipts** to see how a return to 25 packs in week 25 can coincide with a road closure. The stress test applies its route ceiling independently of the temporary reduction.

Only the reopening comparison replaces the configured closure duration. The example has an 81% chance of no closure, 9.5% chance of one closed week, 4.75% chance of two and 4.75% chance of three or more. A closure starts in the selected week with the existing conditional probabilities. After each closed week it continues with the same assumed chance regardless of demand. The remaining probability is grouped at the last observed week. The model makes no estimate of shipments beyond that point.

The export includes fresh packs as `available` on each ledger row and the separate `duration` comparison after it runs. Durations are weeks, probabilities are fractions and shortfalls count fictional packs. Floating-point rounding can affect the final digits. Reproduce with `node readiness_test.js` and `python readiness_browser_test.py`.

## Stress test the current response · 0.152.0

Open [Weekly newborn supply](index.html#readiness) and enter the example under **Adaptive replenishment** below, keeping the two-week response. Select **Test response under uncertainty**. The test uses the active controls. To test a different comparison row, apply it first.

With a variation of 10 percentage points and zero supply reduction, the open-road limit stays at 25 packs per week. Adaptive orders reduce mean shortage by 0.3 to 1 pack across the specified probability ranges. Allow a reduction of up to 10 packs per week and the lower bound falls to zero at 15 packs. Across these settings the change in mean receipts ranges from zero to 2.6 packs. Different settings may produce the extremes of different measures.

The three probabilities vary independently within the entered distance of their original values, clipped to 0% through 100%. The conditional road probabilities still depend on whether demand shifts. At a fixed supply limit each expected difference is linear plus a constant in each probability when the other two are held fixed. Taking an endpoint for one coordinate at a time therefore suffices to find both extremes. Even a calendar with zero initial weight can become relevant. The test evaluates every integer weekly limit from the smaller of stock and route capacity down by the specified reduction (maximum 100 packs), stopping at zero. This equivalence assumes one fresh lot and one route. Each route ceiling stays fixed throughout a replay. Temporary depot reductions can further limit supply and closures block all shipments.

Export after running to retain the `stress` section. It records each endpoint row and a setting attaining each bound. The `saved` field subtracts adaptive shortfall from fixed shortfall. The `received` and `expired` fields subtract fixed totals from adaptive totals. All differences are means in fictional packs across the calendar. These ranges describe alternative assumptions without assigning likelihoods to them. This stress test keeps the temporary stock schedule and closure duration fixed.

## Compare adaptive responses · 0.151.0

In [Weekly newborn supply](index.html#readiness), use the exercise under **Adaptive replenishment** below and set the duration to six weeks. Choose **Compare adaptive responses**. The comparison holds the fixed reserve constant and tests 31 settings, including fixed orders. Six distinct tradeoffs remain. For the five-pack increase the result depends on duration.

| Duration | Mean shortfall | Mean receipts | Chance of extra receipts with unchanged shortfall | Mean extra packs on that measure |
|---|---|---|---|---|
| 1–3 weeks | 1.65 | 85.8 | 7% | 0.35 |
| 4–6 weeks | 1.65 | 86.7 | 25% | 1.25 |

Each calendar is paired with its fixed-order replay. Count the increase in total receipts only if it is positive and total shortfall is unchanged. Assign zero to every other calendar before taking the weighted mean. Totals may conceal differences in timing. Extra packs can remain usable when the simulation ends. There is no price or post-horizon valuation.

The comparison minimizes these two measures alongside the six reserve measures below. Each displayed choice represents a distinct result that no tested alternative improves without worsening another measure. Ties favor the smallest increase and then shortest duration. The entered increase is the ceiling for the reserve sampling method below. Each positive increase is tested for every whole duration from one week to the entered duration. Fixed orders use zero increase and a nominal one-week duration.

Export before editing or applying a choice. The `responses` section contains every tested pair with `chanceExtraSameShort` as a probability fraction and `meanExtraSameShort` in packs. The separate `strategies` section appears if the fixed reserve comparison has also run.

## Adaptive replenishment · 0.150.0

Open [Weekly newborn supply](index.html#readiness). **Adaptive extra packs** defaults to five and **Adaptive duration in weeks** defaults to two. The simulation assumes the hospital observes each road closure and total demand including missed requests at the end of each week. Either a closure or demand above schedule starts a temporary reserve increase the following week. Repeated signals restart the duration without stacking increases. Extra packs can be requested before the fixed reserve begins. The combined target is capped at 90,000 packs. The usual dispatch and expiry constraints still apply. Set extra packs to zero to reproduce fixed orders.

For a reproducible exercise set weekly fresh stock and route capacity to 25 packs each, reserve to five, lead to zero, first closed week to 25, consecutive closed weeks to two and affected groups to four. Leave other controls at their defaults. Under **Inspect a calendar**, choose **Both** and expand **Adaptive orders**. Extra demand in week 22 changes the week 23 order. That order is 20 packs, including five extra. The week 25 order is placed before learning about the closure.

Across the four weighted calendars the fixed and adaptive rules both encounter shortages with 19% probability. Mean shortfall falls from 2.25 to 1.65 packs while mean receipts rise from 84.25 to 85.8 packs. Reducing route capacity alone to 15 removes the shortfall benefit. These synthetic examples establish no real-world advantage.

The export includes the adaptive ledger with the most recent active signal week (`signalWeek`, null if inactive) and actual additional target (`extra`, in packs). The risk section compares total shortages on the same calendars under `adaptiveVsFixed`. Fixed reserve strategy comparisons remain separate.

## Sustained interruptions and overlapping demand · 0.149.0

Open [Weekly newborn supply](index.html#readiness). Set **Consecutive closed weeks** to 3 and **Final intake groups affected** to 4. Leave other controls at their defaults. Choose **Both** under **Inspect a calendar** and expand the event summary. Week 24 has five early arrivals and five histories whose demand already occurred. The total remains ten. The road is closed in weeks 23 through 25 and reopens in week 26.

| Reserve target in packs | Lead in weeks | Chance of any shortage | Mean short | Worst short | Mean expired | Mean received |
|---|---|---|---|---|---|---|
| 0 | 0 | 37% | 8.7 | 40 | 0 | 72.8 |
| 10 | 20 | 19% | 5 | 30 | 50 | 136.5 |
| 40 | 2 | 0% | 0 | 0 | 8.8 | 125.2 |

Values are fictional packs over the calendar. Set the target to 40 to include the third example in the comparison. The four calendars use the same illustrative event probabilities as before. A shift applies once to all selected groups, moving the same number per group. A closure applies once for its full duration. Neither event is redrawn weekly. The order rule keeps using scheduled demand even after the first disruption.

The weekly export adds `advancedIn` for early arrivals, `advancedOut` for previously due demand and `closed` for blocked shipments. Both `groups` and `closureWeeks` default to one when omitted. The calendar ends after the last originally scheduled week, so any remaining closure is outside the simulation. No recovery beyond that point is inferred.

## Reserve tradeoffs · 0.148.0

Open [Weekly newborn supply](index.html#readiness) and choose **Compare reserve strategies**. Each strategy uses the same weighted calendars. The comparison minimizes six measures separately. These are the chance of any shortage, mean shortfall, 95th percentile shortfall, worst shortfall, mean expiry and mean receipts. All quantities count fictional packs across the horizon. Receipts measure shipment volume. No prices, holding costs or value for leftover inventory are assumed.

The selectable list retains each distinct result for which no tested strategy does at least as well on all six measures and strictly better on one. Ties show the smallest target and then the shortest lead. **Use in simulation** changes both controls and refreshes the weekly replay. Export first to retain the full candidate list under `strategies` in `weekly-supply.json`. Changing inputs discards the previous comparison. Inspecting a calendar preserves it.

The entered target sets the ceiling. For each of the ceiling, weekly intake, shifted count and their combined demand (intake plus shifted count), cap at the ceiling and divide the range from zero into 20 equal intervals. Round endpoints to whole packs and combine distinct values. This covers every integer through a ceiling of 20. Larger ranges may skip better options. Test every lead from zero through the demand offset. Longer leads also start at week zero. Zero reserve has one distinct schedule.

Default inputs give 211 strategies and 11 distinct tradeoffs. At a 10-pack target, reducing the lead from 20 weeks to zero changes mean receipts from 141.5 to 91.5 and mean expired packs from 50 to zero. Both have zero shortages in the four hypothetical calendars. Other event timing, replenishment limits or shelf life can change this result. It provides no evidence for a hospital stocking policy.

Run `node readiness_test.js` for direct replay comparisons and `python readiness_browser_test.py` for selection, application, export and invalidation checks with Playwright and Edge.

## Uncertain demand and road access · 0.147.0

Open [Weekly newborn supply](index.html#readiness). Under **Uncertain demand and road access**, set the chance that demand shifts earlier and the chance of a road closure separately for each demand condition. These are whole percentages and illustrative assumptions. The event sizes and weeks come from the controls above. The road stays open if the closure week is disabled or past the last demand week. If zero histories move or the advance is zero, only the on-time closure chance applies.

The simulator enumerates every positive-probability combination. Both reserve policies face the same calendar in each comparison. For each demand condition, multiply its probability by the conditional probability of closure or of an open road. The weekly ordering rule does not use the event probabilities or see future demand. No random draws are needed.

| Standalone example | Probability | Packs short without reserve | Packs short with ten in reserve |
|---|---:|---:|---:|
| Neither event | 63% | 0 | 0 |
| Closure only | 7% | 10 | 0 |
| Earlier demand only | 18% | 5 | 0 |
| Both | 12% | 15 | 0 |

In this example, the chance of earlier demand is 30%. The chance of closure is 10% with on-time demand and 40% with earlier demand. Without a reserve, the probability of any shortage is 37%, the mean shortfall is 3.40 packs and the 95th percentile is 15 packs. Starting a ten-pack reserve at week zero eliminates shortfalls across these four calendars but costs 50 expired packs on average. This is a conditional exercise, with no empirical probability calibration.

**Inspect a calendar** switches the weekly ledger without changing the probability model. **Configured events** keeps the original deterministic comparison available even if one event is assigned zero probability. Exports retain this comparison at the top level. The `risk` object includes the input percentages, effective event availability, weighted summaries and complete ledgers for all positive-probability cases. Each case weight is an integer out of 10,000. The 95th percentile is the smallest total shortfall whose cumulative weight reaches 9,500.

Run `node readiness_test.js` to check the weighted model against 80 independent enumerations of 10,000 equally weighted outcomes, plus inventory, edge-case and percentile checks. Run `python readiness_browser_test.py` for the selector, invalid inputs and export.

## Weekly newborn supply · 0.146.0

Open [Weekly newborn supply](index.html#readiness) directly or use **Compare weekly newborn supply** in the [pregnancy timeline](pregnancy.html#jointModels) under **Shared hospital calendar**. The link opens a separate exercise and transfers three numbers only. These are histories per intake week, intake duration in weeks and time from anchor to forecast target in weeks. The last number initializes an editable demand offset. It is not a prediction of birth timing. The linked exercise starts with no moved demand and no road closure. Subsequent edits in either tab are independent.

The exercise assumes one fictional sealed pack per history. Weekly intake starts at calendar week zero. Each group requests its packs after the demand offset. Moving some of the final group's requests earlier preserves the total. A zero advance leaves demand unchanged. The timeline ends after the last scheduled demand week.

Compare ordering for scheduled demand alone with adding a target reserve. Reserve lead is the number of weeks before the first scheduled demand that the hospital begins targeting that reserve. It cannot start before week zero. Each week the hospital removes expired packs, then requests scheduled demand plus the active reserve minus usable stock, floored at zero. The order cannot see shifted demand. A separate weekly call to the existing supply solver uses a fresh depot lot, one road with a weekly capacity, 12 hours in transit and a 24-hour deadline. A closure blocks that week's shipment. Unshipped depot stock does not carry over. The hospital uses earliest-expiring packs first and retains unused inventory until expiry. Unfilled demand does not roll forward.

In the standalone example, 80 histories enter over eight weeks. Scheduled demand starts in week 20. Five pack requests move from week 27 to week 25. The road closes in week 23. Each fresh lot lasts four weeks.

| Reserve strategy | Received | Used | Expired | Short | Remaining |
|---|---:|---:|---:|---:|---:|
| None | 70 | 65 | 0 | 15 | 5 |
| Ten packs from week 0 | 145 | 80 | 50 | 0 | 15 |
| Ten packs from week 19 | 95 | 80 | 0 | 0 | 15 |

These counts are packs. The later start avoids expiry in this particular calendar. It may leave less protection against earlier demand or earlier road closures. Each strategy has its own inventory. The comparison is independent of the single-departure editor. No live supply, medical need, treatment selection or dispatch is modeled.

**Export weekly comparison** saves both weekly ledgers and the effective inputs in `weekly-supply.json`. Run `node readiness_test.js` for 2,592 paired scenarios checked against an individual-pack inventory. Run `python readiness_browser_test.py` for the standalone display, editing, invalid inputs and download, and `python joint_models_browser_test.py` for the calendar link.

## Calibration by appointment history · 0.145.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy** and choose **Compare reading schedules**. Set **Change after** to **Unknown · weighted**, select a schedule under **Weekly demand** and choose **Replay 10,000 synthetic histories**. Under **Calibration conditions**, select **By attendance, current noise** or **By attendance, baseline noise**. The tables compare pooled and separate adjustments at the same noise level. Use **Appointment history** to view each group or the combined evaluation.

The pooled calculation learns one multiplier per order and measurement. The separate calculation splits the same 4,000 training histories within each order into those receiving every visit on time and those with at least one late or missed visit. It fits a multiplier in each group before scoring the 10,000 separate evaluation histories. Group membership uses the realized appointment record for that order. This comparison assumes attendance is known when making the final forecast. It cannot determine future attendance at intake.

In the fixed-order head circumference example with no waiting allowed, 6,875 evaluation histories received all visits on time and 3,125 had a missed visit. The generator used a reading error standard deviation of 6 millimetres. The following comparison uses current noise for both fits. Widths are means in millimetres.

| Evaluation histories | Pooled coverage | Separate coverage | Pooled width | Separate width |
|---|---:|---:|---:|---:|
| On time | 74.44% | 80.79% | 27.73 | 31.55 |
| Late or missed | 91.68% | 80.51% | 42.49 | 29.33 |
| All | 79.83% | 80.70% | 32.34 | 30.86 |

With training noise reduced to 3 millimetres and evaluation unchanged, the separate adjustment covered 72.00% overall. Matching attendance categories alone did not restore the 80% target. These fixed-seed results describe one synthetic experiment.

For a training group of size n, the required rank is the ceiling of 0.8 times (n + 1). It exceeds the sample size for fewer than four histories. In that case the multiplier is unavailable. Any evaluation including an unsupported history has a null result for that separate adjustment. Empty evaluation groups appear as **No histories**. Four examples make the rank computable and give no assurance of stability.

The replay export includes each measurement's `byAttendance` training counts, ranks and multipliers. The `groupCurrent` and `groupBaseline` results appear alongside the pooled results. Run `node calendar_uncertainty_test.js` for the example and tests covering zero, three and four training histories.

## Testing calibration after conditions change · 0.144.0

In the [shared hospital calendar](pregnancy.html#jointModels), choose a schedule under **Weekly demand**. Set the baseline reading error standard deviation between 0.5 and 10 millimetres, then choose **Replay 10,000 synthetic histories**. Under **Calibration conditions**, compare four ways of learning the interval multiplier. Each row of the results still uses its own evaluation order.

| Training visits | Training measurement noise | Export field |
|---|---|---|
| All on time | Baseline | `plannedBaseline` |
| All on time | Current | `plannedCurrent` |
| Selected order including disruptions | Baseline | `orderBaseline` |
| Selected order including disruptions | Current | `adjusted` |

The starting baseline is 3 millimetres. Current noise is the simulated reading error standard deviation from the growth experiment. Changing the baseline clears the replay. Within the same schedule comparison, calendar edits retain the baseline. The forecast's assumed noise, simulated persistence, persistent error fraction and planned measurement types stay fixed across training conditions.

The replay reuses the same 4,000 training histories across conditions, scaling their error draws and changing which appointments are observed. It freezes all multipliers before evaluating the same 10,000 separate histories at current noise with the simulated schedules. The current-condition adjustment is a comparison that assumes training data representative of the new conditions are available. It cannot be estimated from the old conditions alone.

For the rotating head circumference example below with baseline noise 3 and current noise 6 millimetres, `node calendar_uncertainty_test.js` produces the following results. Width and interval score are in millimetres.

| Training conditions | Coverage | Mean width | Mean score |
|---|---:|---:|---:|
| No adjustment | 41.74% | 9.94 | 41.68 |
| On time, baseline noise | 60.58% | 15.28 | 34.46 |
| On time, current noise | 69.79% | 18.38 | 32.41 |
| Rotating, baseline noise | 59.63% | 15.03 | 34.69 |
| Rotating, current noise | 80.89% | 23.70 | 31.67 |

Matching only the appointment pattern left coverage well below the 80% target in this example. Export includes all four multipliers under each measurement's `scales` and the corresponding interval results for each attendance group. The older `scale` and `adjusted` fields retain their current-condition meanings. These results describe a controlled synthetic comparison, with no demonstrated transfer to hospital data.

## Checking interval calibration · 0.143.0

Use **Replay 10,000 synthetic histories** in the [shared calendar](pregnancy.html#jointModels) as described below. The new **Interval calibration** tables compare original and adjusted intervals on the same 10,000 evaluation trajectories. Switch **Appointment history** between all histories, histories with any late or missed appointment, and those with every appointment on time. Each order defines its own groups. The same people need not appear in the same group across orders. Empty groups have no score.

Two additional batches supply 4,000 calibration histories. In the pooled comparison, each order and measurement gets a single multiplier. Divide the absolute forecast error by the original interval half-width for each calibration history and sort the ratios. Take rank 3,201, counting from one, corresponding to the ceiling of 0.8 times 4,001. Multiply both sides of the original interval around its unchanged centre by that factor. The multiplier stays fixed across attendance groups. The calculation uses separate seed streams and samples calendar ranks across the entire roster in each phase.

**Coverage** is the percentage of simulated target sizes inside the interval. **Width** is the mean distance between the lower and upper limits. The **interval score** adds ten times the distance outside the interval to its width, with zero added for an outcome inside. Both width and score are in millimetres. Smaller scores reward combining narrow intervals with small penalties for missed targets.

In the mismatched head circumference example below, the rotating order's coverage rose from 41.74% to 80.89%. Average width rose from 9.94 to 23.70 millimetres. Mean interval score fell from 41.68 to 31.67 millimetres. The adjustment leaves the predicted centre and its absolute error unchanged.

With zero waiting allowed in the same example, fixed order produced 79.83% adjusted coverage overall. Coverage was 74.44% for 6,875 on-time histories and 91.68% for 3,125 histories with missed visits. Overall calibration does not guarantee calibration within either group. These tests use the same synthetic assumptions for fitting and evaluation. They do not establish performance after conditions change or for actual pregnancies.

The export stores calibration seeds and rank under `sharedCalendar.replay.calibration`. Each measurement in `totals` includes its multiplier in `scale` and original and adjusted results in `all`, `onTime` and `disrupted`. Coverage is stored as a fraction. Reproduce the examples with `node calendar_uncertainty_test.js`.

## Replay 10,000 synthetic histories · 0.142.0

In [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy**, choose **Compare reading schedules** and set **Change after** to **Unknown · weighted**. Choose a schedule under **Weekly demand**. Below its expected error and coverage tables, select **Replay 10,000 synthetic histories**. The replay uses the calendar as configured, including missed and delayed visits.

Five fixed batches of 2,000 trajectories use the existing synthetic growth and measurement generator. Within each trajectory the planned, fixed and rotating schedules share the same underlying sizes and reading error draws. For a delayed visit the simulator linearly interpolates the latent size at the service week and carries over the scheduled slot's error. Expired readings and readings at or after the target are excluded. For each set of observed dates the forecaster solves the joint Gaussian conditioning equations by Cholesky decomposition. This calculation shares the prior covariance and interpolation assumptions with the analytic model but does not use its predicted error or coverage.

Each trajectory is paired with a calendar rank at the midpoint of one of 10,000 equal portions of the ordered roster. A small roster reuses appointment patterns with different growth trajectories. Very large rosters may have rare patterns that are skipped. The sample is deterministic for unchanged inputs and fixed seeds. It is a simulation check, with no patient data or clinical validation.

For the mismatched assumptions in the next section, `node calendar_uncertainty_test.js` gives the following week 38 head circumference results. Errors are in millimetres.

| Schedule | Expected error | Sampled error | Expected coverage | Sampled coverage |
|---|---:|---:|---:|---:|
| Planned | 9.78 | 9.69 | 51.30% | 51.78% |
| Fixed | 7.28 | 7.23 | 42.18% | 42.14% |
| Rotating | 7.09 | 7.04 | 41.83% | 41.74% |

Export before changing settings or schedules to retain `sharedCalendar.replay`. It includes the selected schedule, batch seeds, trajectory count, metric order, mean absolute errors and counts and fractions inside nominal 80% intervals. Repeating the same replay reproduces the same sample.

## Expected error and coverage under disrupted appointments · 0.141.0

In the [shared hospital calendar](pregnancy.html#jointModels), follow the forecast uncertainty steps below. **Forecast check against the synthetic generator** shows two expectations for each target measurement and schedule.

- **Expected absolute error** is the mean absolute difference in millimetres between the predicted size and the simulated latent size.
- **Expected coverage** is the probability that the forecast's nominal 80% interval contains that latent size. It excludes measurement error on a future scan.

The forecast uses the assumed persistence, measurement uncertainty and bias share. The calculation separately tracks the covariance of its errors under the generator's persistence, optional change, reading noise and persistent error share. At each available reading the generator error calculation applies the forecast's update coefficients. Each history's zero-mean Gaussian residual then gives an expected absolute error and coverage probability. These results are averaged by history count, including histories without readings. The detector's change-date weights do not alter this calculation.

The calculation assumes the same growth means, starting uncertainty, correlations and linear interpolation in both models. Appointment availability depends on the calendar and queue alone. The results are model expectations. Real-world accuracy, clinical usefulness and calibration remain unknown.

Run `node calendar_uncertainty_test.js` for an example with 80 histories, a two-week wait limit, a closure in calendar week 23 and all readings selected. The forecast assumes persistence 0.5, reading standard deviation 3 millimetres and persistent variance share 80%. When those assumptions match, the expected coverage is 80%. With generator persistence −0.8, reading standard deviation 6 millimetres and persistent share 20%, the week 38 head circumference results are as follows.

| Schedule | Expected absolute error in millimetres | Expected coverage |
|---|---:|---:|
| Planned | 9.78 | 51.30% |
| Fixed | 7.28 | 42.18% |
| Rotating | 7.09 | 41.83% |

In this stress case, the lowest expected error coincides with the lowest coverage. Neither measure alone describes forecast performance. The weighted export records the generator assumptions under `sharedCalendar.uncertainty.generator` and each plan's `performance` in measurement order. Coverage is stored as a fraction. With no generator settings, the calculation returns null performance and retains the interval widths.

## Forecast uncertainty under appointment disruptions · 0.140.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy**, choose **Compare reading schedules**, then **Unknown · weighted**. Under **Shared hospital calendar**, change capacity or close a week and select a schedule under **Weekly demand**. The forecast comparison shows the mean width of individual 80% forecast intervals at the withheld target week, in millimetres. Each history carries equal weight, including histories with no readings.

**Planned** uses all scheduled readings on time. **Fixed** and **Rotating** use the measurement types assigned to each visit at its simulated service week. Expired visits and readings at or after the target provide no information. The second table counts histories with narrower, unchanged or wider intervals under rotation. The comparison tolerance is 0.00000001 millimetres.

This calculation uses the existing joint Gaussian size model with the assumed constant growth persistence, metric-specific reading uncertainty and persistent measurement offsets. Between model steps it assumes each latent size path is linear. For example, a reading one week into a four-week step measures three quarters of the starting size plus one quarter of the ending size, with observation error added once. The covariance update uses both endpoints and their correlations. Interval width depends on which readings are available and when, so no measurement values are imputed. Change-date weights affect the separate change detector comparison only.

The example in `node calendar_uncertainty_test.js` uses the week 30 follow-up, 80 histories, zero wait and 15 weekly slots. At week 38, the mean head circumference interval width is 26.83 millimetres as planned, 27.13 under fixed order and 26.95 under rotation. Rotation narrows the interval for 20 histories, widens it for 20 and leaves 40 unchanged. A narrower model interval cannot establish accuracy, empirical coverage or clinical benefit.

The weighted export stores the target week, widths without readings, per-schedule means and paired counts under `sharedCalendar.uncertainty`. The test compares on-time and missing readings against direct individual forecasts, and 16 pairs of reading dates against a separate two-observation calculation.

## Fixed or rotating appointment order · 0.139.0

In [sequential forecasts](pregnancy.html#jointModels), follow the steps under **Follow-up by pregnancy** below. Select **Weekly demand** to compare two ways to assign the same appointments within each weekly intake. The comparison holds weekly staffing, readings, funding, delays and closures fixed.

- **Fixed** starts at rank one on every visit.
- **Rotating** starts at rank one on the first visit. After each served appointment, move that history to the back of its intake's line. If nobody receives a visit, the starting rank stays unchanged.

Ranks are synthetic. The model assumes every history in the same intake requests the same readings on each scheduled date, so assignments can change without changing resource use. The maximum permitted wait is shorter than the interval between appointments. No future attendance information is needed to set the next starting rank.

**Repeated misses** counts histories with at least two missed visits, including histories with no visits when at least two were planned. It overlaps the other columns. The second table compares the same histories across both orders. Gain and lose count changes in access to at least one reading strictly after the change and before the forecast target. Earlier and later compare the first qualifying week for histories observed in both orders.

In the example below, use the week 30 alternative, eight weekly intakes of ten, 15 weekly visit slots, 60 weekly readings, a closure in calendar week 23 and zero wait. Across 80 histories, fixed order leaves 20 histories missing two visits each. Rotation leaves 40 histories missing one visit each. Both have 40 missed visits. The number receiving every visit falls from 60 to 40.

For a different example, select all four visits at pregnancy weeks 22, 26, 30 and 34. Use one intake of ten with five slots per week, no closure and zero wait. After week 30, each order gives five histories a later reading. All five recipients change under rotation. Equal totals can conceal gains and losses.

The weighted export retains the fixed results in `access`, the alternative in `rotating` and paired counts in `rotationEffect` for each plan. The paired counts include histories with the same first week and those with neither observation. Grouped paths use shared rank boundaries for matching. Run `node shared_calendar_test.js` to compare with an explicit rotating roster. These comparisons measure simulated access and do not establish a preferred clinical policy.

## Follow-up by pregnancy · 0.138.0

In [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy**, choose **Compare reading schedules** and set **Change after** to **Unknown · weighted**. Choose a schedule under **Weekly demand** in the shared hospital calendar. **Follow-up by pregnancy** counts histories with all, some or none of their scheduled visits. A delayed visit counts as received.

For each possible change week, **Planned** counts histories originally scheduled for a later reading before the forecast target. **Observed** uses the actual simulated visit weeks. **Without** counts all histories lacking such a reading. **Mean wait** measures weeks from the change to the first qualifying observation among histories that have one. A dash means none qualified. A visit exactly on the change week or forecast target is excluded. A delayed reading may cross a boundary. Crossing it provides an observation opportunity and does not establish detection or clinical benefit.

Under the week 34 alternative and calendar week 23 closure described below, 30 expired appointments affect 25 of 80 histories with no rescheduling. Allowing one week of waiting leaves five histories missing a visit. The following counts use a hypothetical change after pregnancy week 30.

| Maximum wait in weeks | All visits received | Partial history | Later observation | Mean wait for observed histories in weeks |
|---|---:|---:|---:|---:|
| 0 | 55 | 25 | 70 | 4 |
| 1 | 75 | 5 | 80 | 4.125 |
| 2 | 80 | 0 | 80 | 4.125 |

**Fixed-order baseline.** Each intake uses the same ascending synthetic rank for every visit. This can concentrate missed appointments. The weighted export records each plan's `access.paths` as groups with identical service histories. Each group has an intake start week, first rank starting at one, count and actual pregnancy weeks aligned to `access.scheduled`. A null week means the appointment expired. Ranks are local to the intake and independent of any biological forecast. The export also includes losses and gains against the planned calendar at each change week. The simulator does not recompute detection or biological outcomes from these paths.

Run `node shared_calendar_test.js` to compare grouped histories against individual appointments, including mixed reading counts and closure dates.

## Appointment queue and one-week closure · 0.137.0

In the [shared hospital calendar](pregnancy.html#jointModels) described below, use **Appointment queue stress test**. Enter a calendar week to close the site or −1 for no closure. Choose a maximum wait from zero through three weeks. The interface starts at one week with no closure. The programmatic calendar defaults to zero wait for compatibility. These are synthetic stress assumptions, with waiting kept shorter than the model's minimum four-week spacing. No clinical timing recommendation is implied.

The **Original schedule** table keeps the original demand and funding assumptions. The **Capacity after rescheduling** table tests physical capacity alone, even when the original schedule has a funding deficit. Each week, appointments compete for one visit slot and all associated readings. The queue serves the oldest appointment that fits, breaking ties by earlier intake. A smaller bundle can use capacity left over when an older bundle cannot fit. Appointments can still be served in the last allowed week. Any remaining appointments at their deadline expire. The simulation continues through the last deadline, including weeks after the final requested visit.

Every appointment finishes on time, late or unserved. Peak waiting is the largest number still queued at the end of a week. Choosing **Weekly demand** displays both the original requests and the queue for one schedule. The export records weekly activity under `sharedCalendar.plans[].queue.timeline`. Entry zero of `servedByDelay` counts on-time visits, entry one counts visits one week late and so on.

For the week 34 alternative below with 80 histories, 15 weekly slots and 60 weekly readings, close calendar week 23. Running `node shared_calendar_test.js` gives the following results for 240 appointments.

| Maximum wait in weeks | On time | Late | Unserved | Peak waiting |
|---|---:|---:|---:|---:|
| 0 | 210 | 0 | 30 | 0 |
| 1 | 165 | 70 | 5 | 20 |
| 2 | 155 | 85 | 0 | 20 |
| 3 | 155 | 85 | 0 | 20 |

Allowing delayed visits can displace appointments that would otherwise be on time. Later requested dates stay fixed. This queue counts appointments in groups and does not estimate individual outcomes, revise detection scores or reprice delivered care.

## Shared hospital calendar · 0.136.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy**, choose **Compare reading schedules** and set **Change after** to **Unknown · weighted**. Under **Shared hospital calendar**, enter how many histories start each week, the number of intake weeks, weekly visit slots, weekly reading capacity and total funding in fictional cost units. Select a schedule under **Weekly demand** to inspect each week with appointments.

Each row is a separate scenario in which every history uses that schedule. The planner first applies the per-history limits. It then starts a new group every week at the same pregnancy stage. Calendar week zero is the first group's anchor. Each reading falls at its pregnancy week minus the anchor week plus the group's start week. Multiple readings in one visit use one slot. The calendar extends through the last group's final selected reading.

Weekly visit and reading capacities reset independently. Funding spans the entire calendar. Extra slots and extra readings sum the positive deficits across weeks. The two shortages may overlap and cannot be added as a count of unserved people. Maximum intake is the largest whole number of new histories per week that fits all three limits for the specified intake duration. The planner models demand without moving appointments, sharing across sites or estimating outcomes after missed visits. Capture scores assume the full schedule was delivered.

For the four-week spacing example with an anchor at pregnancy week 18, start ten histories per week for eight weeks. Give the site 15 slots and 60 readings per week and 2,500 total cost units. With the default charges and all measurements selected, both three-visit alternatives cost 1,680 units across 80 histories. Visits at pregnancy weeks 22, 26 and 30 require 40 additional slots across the calendar. Moving the third visit to week 34 reduces this to 20. Both still reach 20 visits in a peak week.

The weighted export stores all available plans under `sharedCalendar`, including zero-demand weeks, weekly deficits, total costs and maximum intake. Reproduce the calendar arithmetic with `node shared_calendar_test.js`. All starting values are illustrative.

## Cost of a reading schedule · 0.135.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings in **One pregnancy**, then choose **Compare reading schedules** and **Unknown · weighted**. Set the visit and reading limits and edit the charges under **Resource limits per history**.

Each distinct visit week incurs one charge shared by all readings that week. Each selected head, abdomen or femur reading adds its own charge. The anchor and withheld target remain excluded. The starting assumptions are four fictional units per visit and one per reading. The initial budget covers the selected schedule at those prices. It stays fixed when you edit a price. Values in the interface must be whole numbers from zero through one million. These units have no conversion to currency, hospital budgets or patient charges.

The table filters schedules before computing the largest gap. When no schedule fits, the panel distinguishes a cost shortfall from a failure to meet the visit or reading limits. The minimum cost covers only tested schedules satisfying both count limits. A zero gap can mean there is only one feasible schedule.

For the full-reading example in `node change_detection_test.js`, allow four visits and twelve readings. Set charges of four units per visit, two per head reading, five per abdomen reading and one per femur reading. The four-visit femur-only schedule costs 20 units. Each three-visit timing alternative costs 36 units. With a three-visit cap the minimum rises to 36 units because the four-visit schedules no longer qualify.

The weighted export includes `sensitivity.costs` with the unit charges, budget, minimum and a ledger for every tested schedule. Each entry records category totals, cost, excess visits, excess readings, funding shortfall and whether the schedule fits. A null minimum means no schedule meets the count limits. Calling `scheduleSensitivity` without pricing retains count-only comparisons.

## Resource limits and timing sensitivity · 0.134.0

In [sequential forecasts](pregnancy.html#jointModels), follow the weighted comparison below. Set maximum visits and total readings per history. The anchor and withheld forecast target are excluded. Each distinct week with at least one selected reading counts once. A schedule can lose a visit when its last reading at that week is removed. Both caps apply together. The comparison includes only tested schedules that fit. The full table stays available underneath.

**Share of timing mix to replace** is a stress assumption. At 25%, three quarters of each starting weight stays in place and the remaining quarter can move to any combination of listed dates. This includes dates initially weighted zero. Each comparison uses one common timing mix for both schedules. A date without a later reading contributes zero captured changes.

**Largest gap** is the greatest advantage in percentage points that any feasible competitor could have over that row in captured changes. For each competitor the difference is linear in the replacement shares, so putting the replacement share on one date attains the maximum. The calculation checks every date and competitor separately for each direction. Zero means no tested competitor can do better on capture under that stress assumption, including when only one schedule fits. False alarms are shown alongside capture and are excluded from the gap. The calculation does not bound sampling error or establish clinical performance.

In the full-reading example from `node change_detection_test.js`, set three visits, nine readings, equal timing weights, a 5% false-alarm target, the Bayes factor and persistence changing from +0.8 to −0.8.

| Timing share replaced | Largest gap for week 30 follow-up | Largest gap for week 34 follow-up |
|---|---:|---:|
| 0% | 3.63 points | 0.00 points |
| 25% | 7.26 points | 0.00 points |
| 100% | 18.12 points | 7.22 points |

In weighted mode the export adds `sensitivity` with caps, detector, target and replacement share. Each row records capture by date in boundary order, the gap as a fraction and one maximizing competitor and replacement date for positive gaps. At zero replacement the date is null. An empty row list means no schedule fits.

## Unknown change dates · 0.133.0

In [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy**, then use **Compare reading schedules** and choose **Unknown · weighted** under **Change after**. The sliders assign relative weights to dates assuming exactly one switch. Equal weights are a starting assumption. They have no empirical calibration. Changing weights reuses the fixed held-out scores without retraining or simulating additional histories.

**Captured** averages detection over every weighted date. **With follow-up** divides captured by the share with a later reading. A dash means that share is zero. **No follow-up** includes all histories without a later reading, even those flagged early. The export records these outcomes under `unknownTiming`, including early and unflagged fractions among the full mix, relative weights and normalized shares in boundary order. False alarms stay on the constant histories. Zero total weight disables export until a weight is raised or leaving the weighted view restores equal weights.

For the example in `node change_detection_test.js`, persistence reverses from +0.8 to −0.8 after week 26, 30 or 34 with equal weight. At the 5% false-alarm target using the Bayes factor, both schedules use visits at weeks 22 and 26 plus one more visit.

| Last reading | No follow-up | Captured across all dates | Detection with follow-up |
|---|---:|---:|---:|
| Week 30 | 66.67% | 8.70% | 26.09% |
| Week 34 | 33.33% | 12.33% | 18.50% |

The ranking changes with the denominator. The later schedule covers another possible date. These are synthetic growth simulations. They establish neither disease detection performance nor an appropriate clinical visit schedule.

## Changing the simulated switch date · 0.132.0

In [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, reveal readings under **One pregnancy** and select **Compare reading schedules**. Use **Change after** to compare dates without changing the schedules, detector or cutoff rules. A change after week 30 affects the growth step that starts at week 30. A measurement taken at week 30 therefore cannot detect it.

The benchmark starts at the second growth step and includes every later model boundary before the final target. Each schedule keeps exactly the same visits and measurements across all dates. For each schedule, direction and detector, thresholds come from constant histories in the other four batches and stay fixed across change dates. Each simulation reuses the growth and measurement random draws. The prediction receives the readings and calendar without the simulated date.

- **Early** is the fraction of switching histories whose first flag occurs at or before the change boundary.
- **Detected** is the fraction of all switching histories whose first flag occurs strictly after that boundary. A later flag does not earn credit for a history already flagged early.
- **False alarms** is the fraction of constant histories ever flagged at the same cutoff.
- **No follow-up** means no selected reading falls after the boundary. Detection is unavailable. The withheld final target is never used as a reading.

At a tied cutoff the calculation uses one shared fractional tie decision per history across visits. If an early tie gets one quarter credit and a later score exceeds the threshold, the history contributes one quarter early and three quarters detected. Repeated ties alone earn no additional credit.

### Paired timing example

Run `node change_detection_test.js`. For the twelve-reading example below, the Bayes factor detector targets 5% false alarms. Each direction uses 10,000 switching histories and 10,000 paired constant histories. Results show first detections and early flags as percentages of all switching histories. The arrows indicate changes in growth persistence, the dimensionless correlation between consecutive modeled growth rate deviations.

| Schedule | Change after | +0.8 → −0.8 detected | Early | −0.8 → +0.8 detected | Early |
|---|---:|---:|---:|---:|---:|
| All four visits | Week 26 | 22.69% | 0% | 26.93% | 0% |
| All four visits | Week 30 | 28.17% | 2.94% | 28.95% | 3.37% |
| Three visits ending at week 30 | Week 26 | 26.09% | 0% | 27.67% | 0% |
| Three visits ending at week 30 | Week 30 | No follow-up | — | No follow-up | — |
| Three visits ending at week 34 | Week 26 | 18.87% | 0% | 21.20% | 0% |
| Three visits ending at week 34 | Week 30 | 18.12% | 0% | 34.26% | 0% |

The week 30 follow-up wins the equal-resource comparison for a week 26 switch in this example. It leaves a later switch unobserved. After week 34 every schedule lacks follow-up. These experiments cannot identify a preferred clinical schedule. They test specific synthetic growth and measurement assumptions.

The schedule export includes `boundaries` and a `byBoundary` array per direction. Each entry records the boundary, subsequent visit weeks and scores for each target and detector. Scores are fractions or null when no follow-up exists. The original `matched` records retain the earliest-boundary results and the cutoff rules reused across dates. The separate **Check detections and false alarms** experiment continues to use the earliest boundary.

## Measurement availability and visit timing · 0.131.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, and choose a reading cutoff and measurement checkboxes in **One pregnancy**. Select **Compare reading schedules**. Switch between the Bayes factor and the weight assigned to a past change, then choose a false-alarm target. **Inspect visits and reading counts** shows the weeks and number of each measurement per history. These counts exclude the starting scan. The model assigns no monetary value to a visit or reading.

The experiment uses the paired detection benchmark below. The simulated switch always follows the second growth step. Every alternative uses a subset of exactly the same selected readings, including the same measurement errors. The forecast receives no readings beyond the selected cutoff. Two schedules compare the first and last eligible visits. Both keep all selected readings through the change boundary, then use only measurements available at both candidate visits. Where there is no common measurement or only one eligible visit, that contrast is unavailable. Other schedules omit one measurement type or keep just one. Duplicate schedules and schedules without an eligible reading are omitted.

### Example at a 5% false-alarm target

Run `node change_detection_test.js`. The twelve-reading example uses week 18 as the anchor, a switch after week 26 and selected measurements at weeks 22, 26, 30 and 34. Each column pair compares a change in growth persistence with a constant history starting at the same value. Growth persistence is the dimensionless correlation of successive growth rate deviations. Rates below use the Bayes factor and held-out thresholds. Each schedule is calibrated separately on four batches, then scored on the remaining batch, rotating across all five.

| Schedule | Visits | Readings | +0.8 to −0.8 detected | False alarms | −0.8 to +0.8 detected | False alarms |
|---|---:|---:|---:|---:|---:|---:|
| Selected | 4 | 12 | 22.69% | 5.01% | 26.93% | 5.00% |
| Follow-up at week 30 | 3 | 9 | 26.09% | 4.95% | 27.67% | 5.04% |
| Follow-up at week 34 | 3 | 9 | 18.87% | 5.01% | 21.20% | 5.09% |
| Omit head circumference | 4 | 8 | 18.21% | 4.99% | 22.66% | 4.98% |
| Omit abdominal circumference | 4 | 8 | 13.37% | 5.00% | 18.26% | 5.04% |
| Omit femur length | 4 | 8 | 22.89% | 5.01% | 27.09% | 5.00% |
| Head circumference only | 4 | 4 | 12.65% | 5.04% | 17.90% | 4.96% |
| Abdominal circumference only | 4 | 4 | 18.29% | 5.01% | 22.62% | 4.99% |
| Femur length only | 4 | 4 | 5.27% | 5.00% | 5.75% | 5.01% |

For this particular switch timing the week 30 schedule yielded more detections than week 34. The four-visit detector also has two chances to flag a history and uses a separately calibrated cutoff on the maximum score. Its detection rate need not increase with the extra visit. The measurement assumptions use the same absolute error scale for three differently sized quantities. Changing that assumption or the switch timing can change the ranking. These results do not establish the value of a real examination or guide patient scheduling.

**Export batch results** writes `growth-schedules.json`. It includes frozen settings, seed pairs, the index of each included reading in the selected pattern, visit weeks, per-measure counts, direction-specific scores, cutoff rules and held-out counts. Rates are fractions. The tests compare the selected and earlier schedules to standalone detection runs, check partial availability and verify the exported results against the mobile display.

## Comparing detectors at equal false-alarm rates · 0.130.0

In [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, select readings beyond the first possible change and choose **Check detections and false alarms**. The two scores are the weight assigned to past changes after observing the readings and the Bayes factor, a dimensionless ratio of how well past changes and constant persistence explain those readings. Each history is ranked by its highest eligible score across visits. This corresponds to flagging the history if it ever crosses a fixed threshold.

**Detections at equal false-alarm rates** uses all 10,000 constant histories in each direction to set a separate cutoff for each score at each target. This is a descriptive comparison. **Thresholds tested on held-out batches** sets the cutoffs on 8,000 constant histories and applies them to the remaining 2,000 constant and 2,000 switching histories. Each of the five batches is held out once with both members of every pair kept together. The results pool these five evaluations. Neither method uses switching histories to choose a cutoff.

A score above the cutoff counts fully. For scores equal to it, the expected fraction flagged is the remaining false-alarm allowance divided by the number of tied controls. No random flags are generated. This handles uninformative scores, including a zero starting weight where every weight score ties. A tied method can therefore show a nonzero expected detection rate without identifying any particular history.

### Results on the twelve-reading example

Run `node change_detection_test.js` to reproduce these pooled detection rates. The target is the fraction of constant histories flagged at least once. Arrows show the direction of the simulated change in growth persistence, the dimensionless correlation of successive growth rate deviations.

| Target false alarms | +0.8 → −0.8 weight | +0.8 → −0.8 factor | −0.8 → +0.8 weight | −0.8 → +0.8 factor |
|---|---:|---:|---:|---:|
| 1% | 11.83% | 13.07% | 12.95% | 13.74% |
| 2.5% | 16.02% | 17.54% | 18.56% | 19.47% |
| 5% | 21.38% | 22.62% | 25.49% | 26.91% |
| 10% | 28.76% | 31.01% | 35.07% | 37.07% |

At the 5% target, the held-out results were as follows.

| Direction | Method | Observed false alarms | Detected |
|---|---|---:|---:|
| +0.8 → −0.8 | Weight | 5.00% | 21.33% |
| +0.8 → −0.8 | Factor | 5.01% | 22.69% |
| −0.8 → +0.8 | Weight | 5.01% | 25.56% |
| −0.8 → +0.8 | Factor | 5.00% | 26.93% |

With one eligible visit and a nonzero starting weight in this example, the scores are monotone transformations and yield identical rankings. With multiple visits, the prior weight assigned to a past change grows as more boundaries pass. The two maxima can then rank histories differently. Both methods missed most switches. The same synthetic seed sets have been used in earlier experiments. These results do not establish general superiority, statistical significance or a clinical operating threshold.

The detection export stores the comparison in `summary[].matched`. Each method records its pooled rule and the five `heldOut` rules with test batch indices, counts and expected flags. The `weight` cutoff is a fraction. The `logBayesFactor` cutoff is the natural logarithm of the likelihood ratio. Tests cover ties, row order, a separate rank-counting calculation and changes to the excluded batch.

## Evidence for a past change · 0.129.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, then reveal readings in **One pregnancy**. Under **What do the readings support?**, compare the weight assigned to a past change with the **Bayes factor**. The latter is a dimensionless likelihood ratio. A factor of 2 means the readings through that visit are twice as likely under the specified mixture of past changes as under the mixture of constant growth persistence models. It does not mean a change is twice as probable.

At each visit the numerator averages the joint likelihood across all candidate switches strictly before that visit. The denominator averages across the three constant persistence candidates. Equal weights within each group keep the number of possible switch dates from multiplying the evidence by itself. The calculation retains the assumed measurement uncertainties, correlations and persistent offsets. It excludes future dates, later readings and the starting weight assigned to change. The ratio still depends on which candidate models and within-group weights were chosen.

Changing **Starting weight for one change** shifts the forecast's model weights while leaving this evidence comparison intact, including at 0% and 100%. Before a switch can affect an included reading, the comparison is unavailable. Individual exports store the natural logarithm of the ratio in `change.visits[].logBayesFactor`, with `null` for unavailable visits. The detection export adds `evidenceThresholds` and `evidenceCounts` alongside the weight thresholds and counts. Both methods count only the first crossing for each history and threshold.

### Same paired benchmark, different threshold scale

Run `node change_detection_test.js` for the twelve-reading scenario described below. The five batches provide 10,000 paired histories per direction. These thresholds are illustrative.

| Bayes factor | +0.8 to −0.8 detected | Constant +0.8 false alarms | −0.8 to +0.8 detected | Constant −0.8 false alarms |
|---|---:|---:|---:|---:|
| 1.5× | 28.96% | 8.64% | 30.08% | 6.48% |
| 2× | 19.12% | 3.27% | 19.03% | 2.39% |
| 3× | 12.51% | 0.92% | 11.74% | 0.62% |
| 10× | 4.25% | 0.03% | 3.61% | 0.02% |

At 2×, more than four fifths of simulated switches went undetected. The ratio separates likelihood evidence from the overall starting weight. These thresholds do not match the false-alarm rates of the weight thresholds below, so the tables alone cannot establish which detector is more effective. No threshold has been validated for clinical use.

The browser test independently integrates the joint reading likelihood over the candidate models for each eligible visit of a partial history. The numerical test checks against changes in odds, edits to later observations, five different starting weights and paired detection counts.

## Detections, misses and false alarms · 0.128.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths** and select follow-up readings in **One pregnancy**. Choose **Check detections and false alarms**. The benchmark fixes the simulated growth persistence, the dimensionless correlation between successive growth rate deviations, to either +0.8 or −0.8. Each constant history is paired with a history that starts at the same value and reverses after the second growth step. The two histories share random draws for growth and measurements. This benchmark overrides the simulated persistence schedule while preserving the selected measurement pattern, error assumptions and starting weight for change.

At each included visit the score sums the model weights of changes strictly before that visit. The computation uses only the reading likelihoods through that visit. Each threshold counts a history once, at the first visit when the score reaches or exceeds it. A flag on a reversing history is a detection. A flag on a constant history is a false alarm. A reversing history without a flag is a miss. The test measures whether any eligible change is flagged. It does not require the model to recover the correct direction or date.

**First flags by week** shows raw counts. **Export batch results** saves `growth-detection.json` with the frozen settings, effective benchmark schedules, seed pairs, counts and first-flag timing. Each direction uses 10,000 reversing and 10,000 constant histories. The five sets of seeds are reused across directions. With no measurement after an eligible boundary, the comparison is unavailable and export is disabled. The final forecast visit is always withheld.

### Reproduce the threshold comparison

Run `node change_detection_test.js`. The week 18 anchor, four-week spacing and twelve selected readings allow scoring at weeks 30 and 34 following a switch after week 26. Simulated and assumed reading standard deviations are 6 millimetres, with 80% persistent variance. Starting weight for a change is 50%.

| Threshold | +0.8 to −0.8 detected | Constant +0.8 false alarms | −0.8 to +0.8 detected | Constant −0.8 false alarms |
|---|---:|---:|---:|---:|
| 25% | 93.50% | 68.53% | 92.96% | 73.06% |
| 50% | 15.19% | 2.16% | 14.80% | 1.47% |
| 75% | 5.60% | 0.14% | 4.90% | 0.10% |
| 90% | 2.31% | 0.00% | 1.86% | 0.02% |

**Why the jump at 25%?** The starting change weight is split equally across three possible boundaries. If all candidates fit the readings equally well, one eligible boundary at week 30 gives 16.67% and two at week 34 give 33.33%. The 25% threshold can therefore be crossed simply because another boundary has passed. The interface shows this baseline for the selected calendar. Zero observed false alarms in one batch set cannot establish a zero underlying rate. These are exploratory synthetic comparisons with no validated clinical threshold.

## Allow one change in growth persistence · 0.127.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths** and find **One pregnancy**. Move **Starting weight for one change** and compare **Allow change** with **Adaptive**. Both use all included readings. Moving the retention control affects the separate discounted forecast. The chart and sample paths still use the fixed model.

The starting weight is a hypothetical prior probability for exactly one change across the entire forecast calendar. I chose 50% as an exploratory default. Zero reproduces the three constant candidates. At 100%, every candidate changes once. The model has no access to the simulator's actual switch setting when predicting from a given history.

Growth persistence is the dimensionless correlation between successive growth rate deviations. The candidates use −0.8, 0 and 0.8. Constant models divide the remaining prior weight equally. Change models divide the change weight equally among allowed boundaries and six ordered pairs of distinct persistence values. Each side needs at least one link between successive growth rates. With an anchor at week 18, four-week spacing and a final target at week 38, the possible changes occur after weeks 26, 30 and 34. This yields three constant and eighteen changing models.

Each model uses the product of intervening persistence coefficients for correlations across multiple steps. Its weight is proportional to its starting weight times the likelihood of all included readings under that model. The forecast averages conditional means and takes the 10th and 90th percentiles of the combined distribution. The timing table includes future changes. A week 34 reading cannot provide direct evidence about the rate after week 34. A weight on a boundary does not establish that a change happened there.

### Paired results

Run `node bias_study_test.js` to reproduce the comparisons below. Each row uses five batches of 2,000 synthetic histories and a starting change weight of 50%. The switch scenarios change after week 26. The target is week 38 head circumference. Errors are mean absolute errors in millimetres. Coverage is the fraction of simulated targets inside the central 80% interval.

| Scenario | Adaptive error | Allow change error | Adaptive coverage | Allow change coverage |
|---|---:|---:|---:|---:|
| Matched, twelve readings | 6.598 | 6.518 | 76.04% | 78.10% |
| Mismatched, four readings | 5.562 | 5.576 | 95.25% | 96.03% |
| +0.8 to −0.8 | 5.018 | 4.839 | 85.01% | 86.50% |
| −0.8 to +0.8 | 5.782 | 5.610 | 83.00% | 84.06% |

Allowing a change lowered mean error in both switching examples while moving coverage farther from 80%. In the four-reading scenario, the latest reading is at the first possible boundary. The history cannot distinguish a subsequent change from continuing with the same initial persistence. The assumed prior therefore matters even without direct evidence of a switch.

Individual exports contain `change.models` with starting and updated weights, `change.timing` with weights grouped by boundary, and `change.intervals` with final bounds. A null boundary means constant persistence. The five-batch report includes separate `changeStudy` scores. In the four-factor report this study is computed for the current settings only. The other fifteen combinations retain their original comparisons and carry a null change study. Run `python -u joint_models_browser_test.py` for the independent covariance, likelihood, interval and interface checks. All results are synthetic.

## Discounting older evidence · 0.126.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths** and choose **One pregnancy**. Set **Readings through** to include at least three follow-up visits for the example below. **Older evidence retained per included visit** starts at the retention setting from the full-scan comparison. Adjust it locally to compare **Adaptive** with **Discounted**. The control changes model weights without regenerating measurements or altering the fixed trajectories. **Check 10,000 histories** compares errors and interval performance.

At the first included reading of each new visit, the discounted comparison multiplies each candidate's accumulated log likelihood by the retention fraction. It then adds the new conditional log likelihoods. Measurements in a single visit receive the same age. A visit with no included readings has no effect. The fraction is dimensionless. At 50%, evidence from two included visits ago retains one quarter of its weight in the log likelihood. At 100%, the result equals Adaptive. At zero, only the latest included visit contributes directly to model comparison. Each candidate still conditions its predictions on all included readings and assumes a constant growth persistence.

If the first visit occurs one model step after the anchor, all three candidates give that visit the same likelihood. With only one further visit, discounting that shared contribution leaves the relative weights unchanged. The discounted comparison cannot establish that an underlying change occurred or identify its timing.

### Test both directions of a change

Run `node bias_study_test.js`. Both scenarios use the twelve-reading example, with a switch after week 26 and five paired batches of 2,000 synthetic histories each. Growth persistence is the dimensionless correlation between successive growth rate deviations. The target is week 38 head circumference. Mean absolute errors and interval scores are in millimetres.

| Simulated persistence | Evidence retained | Mean absolute error | Coverage of 80% interval | Mean interval score |
|---|---:|---:|---:|---:|
| +0.8 to −0.8 | 100% | 5.018 | 85.01% | 22.688 |
| +0.8 to −0.8 | 50% | 4.930 | 85.92% | 22.372 |
| +0.8 to −0.8 | 0% | 4.936 | 86.35% | 22.432 |
| −0.8 to +0.8 | 100% | 5.782 | 83.00% | 25.700 |
| −0.8 to +0.8 | 50% | 5.651 | 83.81% | 25.243 |

At 50% retention, mean absolute error fell in each of the five batches in both directions. The average interval score improved, while coverage moved farther from 80% in both scenarios. These fixed examples do not establish an optimal retention setting or demonstrate clinical calibration.

The individual export stores the fraction in `adaptive.retention`, discounted weights in `adaptive.recentWeights` and each history entry's `recentWeights`, and estimates and bounds in `adaptive.discounted`. The five-batch and factor reports include the fraction in `settings.inputs.retention`, mean absolute error in `persistenceErrors.discounted` and interval results in `persistenceErrors.intervals.discounted`. The factor attribution continues to compare fixed forecasts with different assumptions about measurement bias. Run `python -u joint_models_browser_test.py` to check weights, means and interval probabilities against independent multivariate calculations.

## Uncertainty across competing growth forecasts · 0.125.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, then choose a measurement and a history under **One pregnancy**. Under **Does the growth pattern fit?**, compare the 10th and 90th percentiles for the final modeled size or growth rate. The chart still shows the fixed model. **Check 10,000 histories** scores the combined intervals on five fixed synthetic batches.

Each candidate supplies a conditional Gaussian distribution. At any proposed endpoint, the simulator sums the candidates' probabilities of falling below it, using equal or adaptive weights. It numerically finds the two endpoints where this sum reaches 0.1 and 0.9. This accounts for disagreement in the forecasts as well as uncertainty within each candidate. The interval describes a single modeled outcome and excludes fresh measurement noise. It does not cover the entire trajectory jointly.

### Week 38 head circumference

Run `node bias_study_test.js` for these scenarios. Each uses the same five sets of seeds. The switch scenario uses the twelve-reading example below with simulated growth persistence 0.8 through week 26 and −0.8 thereafter. Forecast candidates remain constant over time. Their weights can change as new readings arrive.

| Scenario | Weights | Coverage | Mean width in millimetres | Mean interval score in millimetres |
|---|---|---:|---:|---:|
| Matched | Equal | 78.77% | 22.36 | 30.78 |
| Matched | Adaptive | 76.04% | 19.74 | 29.28 |
| Mismatched | Equal | 96.21% | 30.96 | 31.99 |
| Mismatched | Adaptive | 95.25% | 28.80 | 30.10 |
| Switch | Equal | 87.75% | 20.25 | 23.48 |
| Switch | Adaptive | 85.01% | 18.52 | 22.69 |

The interval score adds ten times the distance outside the interval to its width. The penalty is zero for outcomes on or between the bounds. Lower scores are better. Adaptive weighting reduced the score in all three examples, yet coverage varied substantially around the 80% target. These results do not establish calibration in new simulations or clinical populations.

Individual exports store bounds under `adaptive.equal.intervals` and `adaptive.adaptive.intervals`. Five-batch and factor exports store scores under `persistenceErrors.intervals`. Batch records give counts inside the bounds. Summaries give coverage fractions. Rate widths and scores are in millimetres per week. Run `python -u joint_models_browser_test.py` to compare exported endpoints against independently conditioned distributions using Python's normal distribution function.

## Learning from partial growth histories · 0.124.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths** and choose a fictional history under **One pregnancy**. Move **Readings through** or omit individual measurements. **Does the growth pattern fit?** displays three weights and final point forecasts for the selected measurement. Switch between size and growth rate. **Check 10,000 histories** compares mean absolute errors on the five fixed synthetic batches.

- **Fixed** uses your chosen growth persistence, the dimensionless correlation between consecutive growth rate deviations.
- **Equal** averages conditional means for persistence −0.8, 0 and 0.8. These are the same three candidates used by the full-scan comparison.
- **Adaptive** starts at equal weights and adjusts them by how well each model predicted the included readings. It averages conditional means with those updated weights. It retains all included evidence and assumes each candidate's persistence is constant throughout the history.

All three use the selected reading uncertainties and persistent error share. The separate **Independent** comparison fixes the persistent measurement share at zero. The chart and sampled trajectories remain tied to **Fixed**. The final comparison table also shows the combined intervals introduced in version 0.125.0.

### What changed in the synthetic experiments?

Run `node bias_study_test.js` for the matched and mismatched examples described below. These are week 38 head circumference mean absolute errors in millimetres over five batches of 2,000 histories each.

| Scenario | Fixed | Equal | Adaptive |
|---|---:|---:|---:|
| Matched, twelve readings | 6.215 | 7.119 | 6.598 |
| Mismatched, four readings | 6.493 | 5.693 | 5.562 |

Adaptive improved on equal averaging by 0.131 millimetres in the mismatched example. Fixed performed better than adaptive in every matched batch. The matched simulation uses persistence 0.5, absent from the mixture. The mismatched simulation uses −0.8, present in the mixture. Several other inputs differ too. The comparison cannot establish a general advantage or identify a true biological growth process. The separate fixed forecast assuming independent errors reached 5.463 millimetres in the mismatched example.

### Evidence and export

Each candidate calculates the Gaussian likelihood of a reading given all earlier included readings, with its conditional variance including the unknown constant measurement offset and independent noise. Log likelihoods accumulate before normalization. Weights are relative to the supplied candidates. All three predict the same distribution at the first one-step follow-up, so those readings alone cannot distinguish them. The observation pattern itself supplies no evidence.

The individual export includes `adaptive.history` with weights after each reading, the candidate order and both mixtures' final means. Batch and four-factor exports include `persistenceErrors` for sizes in millimetres and rates in millimetres per week. The browser test checks three partial histories against joint multivariate Gaussian calculations. Neither these checks nor synthetic performance demonstrate clinical validity.

## Which assumptions reverse the comparison? · 0.123.0

In [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, set up **One pregnancy** and choose **Compare four factors**. The experiment reruns five fixed batches for each of 16 combinations. Every combination uses the same underlying random draws. These are paired comparisons across 10,000 simulated histories. The 80 batch results overlap by design.

The **gap** is the mean absolute error of the forecast using your assumed persistent share minus that of the forecast assuming independent measurement errors. Negative gaps favor the selected forecast. Both forecasts receive the same readings within a combination.

| Factor | Reference | Current in the example |
|---|---|---|
| Readings | All measurements before the final visit | Head and femur at week 22, head and abdomen at week 26 |
| Simulated error standard deviation | 6 millimetres | 3 millimetres |
| Assumed error standard deviations | 6 millimetres for each | 10, 5 and 0.5 millimetres for head, abdomen and femur |
| Simulated growth persistence | Fixed at forecast persistence, here 0.5 | −0.8 with no switch |

Growth persistence is the dimensionless correlation between successive modeled growth rate deviations. If you configure a switch, the current persistence factor includes that schedule. The 6 millimetre reference reproduces the earlier matched experiment. It has no established clinical meaning. The anchor, simulated and assumed persistent variance shares, forecast persistence and other settings stay fixed across the 16 combinations.

### Example and interpretation

Run `node bias_study_test.js` or use the four-reading example below with both persistent shares set to 80%. For week 38 head circumference, the gap moved from −0.973 to +1.030 millimetres. With simulated growth persistence 0.5, all 40 individual batch gaps were negative. With persistence −0.8, all 40 were positive. Other targets, assumptions and seed sets can produce different results.

| Factor switched | Change alone | Change last | Average contribution |
|---|---:|---:|---:|
| Readings | +0.571 | −0.435 | +0.210 |
| Simulated error | +0.476 | +0.199 | +0.372 |
| Assumed error | −0.084 | −0.736 | −0.256 |
| Growth persistence | +1.883 | +1.221 | +1.676 |

Values are changes in the gap in millimetres. **Alone** switches only that factor from reference. **Last** switches it after the other three. **Average** gives equal weight to all 24 switching orders. These four contributions sum to the overall change before rounding. Their allocation depends on the reference. The sign change for readings shows why a single switching order can mislead. These are model sensitivities and do not establish biological effects.

**Inspect all 16 combinations** shows the gap for each setting. **Export batch results** saves `growth-factors.json` with all settings, per-batch scores and eight paired contrasts per factor for each target. The top-level summary retains the current settings for comparison with the five-batch check. Identical factor settings repeat a scenario. If the assumed persistent share is zero the two forecasts coincide.

## Check five additional batches · 0.122.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths**, then choose the reading pattern, simulated errors and assumed errors under **One pregnancy**. Select **Check 10,000 histories**. The check freezes the settings and scores five additional batches of 2,000 histories. It uses the chosen measurement pattern across all histories and never fits to the displayed history's values. Changing the measurement or switching between size and rate displays another part of the same report. Changing assumptions or the observation selection clears the report. Cancellation discards partial results.

**Export batch results** saves `growth-batches.json` with frozen settings, per-batch growth and noise seeds, aggregate errors, interval widths, counts inside the intervals and summary statistics for all sizes, rates and offsets. The independent forecast assumes no persistent variance. The selected forecast uses the chosen fraction. Both forecasts see the same readings in each comparison. Change is selected minus independent mean absolute error. Negative values favor the selected forecast. Summary coverage is the fraction inside the central 80% interval. Batch ranges are descriptive extrema.

The evaluation seeds are fixed and checked for collisions with the starting seeds used by all five exploration batches, including derived measurement, starting spread and constant offset seeds. Distinct starting seeds do not prove statistical independence. Each rerun uses the same draws. Once used for tuning, these batches are exploratory. Clinical performance remains unknown.

### A result that reverses across scenarios

Run `node bias_study_test.js` to reproduce both scenarios. Both simulate 80% persistent measurement variance and compare an assumed share of 80% with zero. The target is week 38 head circumference. All errors and changes in this table are in millimetres.

| Scenario | Independent error | Selected error | Range of five batch changes | Selected coverage |
|---|---:|---:|---:|---:|
| Matched assumptions, twelve readings | 7.187 | 6.215 | −1.127 to −0.802 | 79.70% |
| Mismatched assumptions, four readings | 5.463 | 6.493 | +0.937 to +1.123 | 98.64% |

The matched scenario uses the example below. The second uses the partial history through week 26 described later, simulated rate persistence −0.8, forecast rate persistence 0.5, simulated reading standard deviation 3 millimetres and assumed standard deviations 10, 5 and 0.5 millimetres in head, abdomen and femur order. Several inputs change together. The reversal alone cannot identify which one caused it. In the second scenario the selected interval spans 40.08 millimetres on average. Its high coverage accompanies higher error than the independent forecast.

## Generated bias and withheld outcomes · 0.121.0

Open [sequential forecasts](pregnancy.html#jointModels) and run **Compare 2,000 paths**. Under **One pregnancy**, select a reading cutoff and the measurements to include. Two different controls now govern persistence.

- **Simulated persistent share** changes the synthetic follow-up readings in this experiment. Zero restores the original readings exactly. At 100% each measurement keeps one fixed additive error throughout that history.
- **Assumed persistent share** changes how the forecast interprets those readings. **Restore independent errors** resets the forecast assumptions and keeps the simulated readings intact.

Each history receives a separate, normally distributed constant offset per measurement. For a simulated share of 80%, the generator multiplies the original visit error by the square root of 0.2 and adds an offset with standard deviation equal to the simulated reading standard deviation times the square root of 0.8. This preserves total variance in expectation. The anchor, underlying growth, other experiments and hospital scheduling remain unchanged.

**Withheld outcomes** applies the selected visit and measurement pattern across all 2,000 histories. Both forecasts use the same observations and assumed standard deviations. The independent forecast fixes every offset at zero. For each measurement, compare mean absolute error, central 80% interval width and empirical coverage for the final size or growth rate and the injected offset. Width and coverage must be read together. A wide interval can cover nearly every target. A zero-width offset interval represents a fixed assumption. The comparison does not establish clinical accuracy.

The forecast uses only included readings. Fixed Gaussian update weights and interval widths depend on the observation pattern and assumptions, so the batch calculation reuses them while recomputing each history's predicted means. Scoring compares those means and intervals to the final latent sizes, final step rates and injected offsets. Switching the displayed history leaves the batch scores unchanged. Repeatedly tuning against this batch makes it exploratory. Independent batches are needed to evaluate any chosen settings.

### Reproduce a matched example

Run `node bias_study_test.js`. This uses a week 18 anchor, four-week steps, all twelve readings through week 34, simulated and assumed growth persistence of 0.5, reading standard deviation of 6 millimetres, and 80% persistent variance. Growth seed 73 and reading seed 39713 identify the draws. The two forecasts differ only in their assumed persistent variance.

| Week 38 head circumference | Mean absolute error in millimetres | Interval width in millimetres | Covered out of 2,000 |
|---|---:|---:|---:|
| Independent errors | 7.17 | 21.65 | 1,551 |
| 80% persistent variance | 6.13 | 20.06 | 1,617 |

The test checks generated error moments, compares four batch predictions with full individual calculations and changes hidden outcomes to check that the generated readings stay unchanged. The individual export includes `generatedShare` as a fraction, `noiseSeed`, simulated growth settings and aggregate `study` scores. It excludes the individual latent outcomes and injected offsets.

## Persistent reading errors across visits · 0.120.0

Open [sequential forecasts](pregnancy.html#jointModels), run **Compare 2,000 paths** and find **One pregnancy**. Use **Persistent share of error variance** to explore a constant measurement offset. The default is zero. The maximum is 95% to retain some independent error even in degenerate growth scenarios. The same percentage applies to all three measurements, each with a separate unknown offset. The anchor remains independent. Use zero simulated persistent share to reproduce this sensitivity experiment on fixed fictional readings.

Try the partial history below with standard deviations of 10, 5 and 0.5 millimetres for head, abdomen and femur. Set the persistent share to 80%. Compare **Selected** with **Same settings, no offset** to isolate persistence. **Shared** also resets the standard deviations for its comparison.

| Week 38 head circumference | Mean in millimetres | Central 80% interval in millimetres |
|---|---:|---:|
| Independent errors | 329.79 | 309.58 to 350.00 |
| 80% persistent variance | 328.44 | 308.40 to 348.48 |

The estimated head reading offset is +5.95 millimetres with an 80% interval from −0.33 to +12.23 millimetres. Zero remains inside this interval. The offset depends on assumptions about growth and cannot calibrate an instrument. A constant offset cancels in the difference between two readings. Persistent error can therefore change the inferred rate and can narrow some projected intervals.

### Calculation and export

Each follow-up reading equals modeled size plus a constant offset plus visit-specific noise. Both error terms start as independent, zero-mean Gaussian variables. For a total error variance of 100 square millimetres at an 80% share, the offset variance is 80 square millimetres and the visit-specific variance is 20 square millimetres. Only repeated observations of the same metric share the offset. The model updates the entire size history and all three offsets together. The ledger weight is the conditional covariance of size and predicted reading divided by the predicted reading variance. Its sign and magnitude can vary.

The conditional export adds the dimensionless fraction `biasShare`, the three `offsets` in millimetres, each pre-update reading `prediction` in millimetres and `independentUpdated` for the same standard deviations with zero persistence. **Restore independent errors** also resets the three standard deviations. The browser test compares both scenarios against simultaneous conditioning of all four readings. The individual growth test checks single-reading invariance and sampled size and rate moments.

## Measurement uncertainty in one pregnancy · 0.119.0

Open [sequential forecasts](pregnancy.html#jointModels) and run **Compare 2,000 paths**. In **One pregnancy**, adjust the error standard deviations for head circumference, abdominal circumference and femur length separately. The controls range from 0.5 to 10 millimetres. These are hypothetical settings for exploring model sensitivity. They have no established clinical interpretation.

**Shared** applies the original assumed error to all readings. **Selected** uses the three sliders. Both use the same fictional measurements, starting uncertainty and growth model. Compare the final mean and width of the central 80% interval for a size or a growth rate. The reset button restores the shared assumption. This experiment leaves scheduling and the other simulations unchanged.

Using the partial-reading example below, set head to 10, abdomen to 5 and femur to 0.5 millimetres. The week 38 head circumference mean moves from 335.47 to 329.79 millimetres. The interval widens from 36.77 to 40.42 millimetres. This comparison cannot establish which assumption is more accurate.

Each reading gets a dimensionless weight equal to the current modeled variance at that measurement divided by the sum of that variance and its assumed error variance, both in square millimetres. The percentage in the ledger applies to the discrepancy at the observed visit. Cross-measurement and future changes depend on covariance. At zero persistent share, reading errors are independent across visits and measurements. Time-varying drift remains outside this model.

The conditional export records the simulated error standard deviation in `actualNoise`, the shared assumption in `noise`, the three selected assumptions in `readingNoise` in measurement order, and the comparison estimates in `sharedUpdated`. Each update includes its assumed `deviation` in millimetres and `weight` as a fraction. Only the selected trajectories are exported.

Run `node individual_growth_test.js` for formula and sampling checks. Run `python -u joint_models_browser_test.py` with Playwright, Microsoft Edge and NumPy installed for the interface and a simultaneous matrix calculation of the mixed-error example.

## Individual conditional growth trajectories · 0.118.0

Open [sequential forecasts](pregnancy.html#jointModels), select an early fictional scan and run **Compare 2,000 paths**. Under **One pregnancy**, choose a history and move **Readings through** forward or backward. Include any combination of head circumference, abdominal circumference and femur length at each visible visit. The last projected visit is always withheld. Change **Show** to growth rate to inspect change in millimetres per week. The orange trajectory selector follows the same draw across measurements. This experiment is independent of hospital scheduling.

The original curve uses the anchor and fixed growth settings. The updated curve conditions the whole trajectory on the selected readings. Earlier points are retrospective estimates using all included information. To reproduce the prediction available before a specific visit, move the cutoff back before that visit. The shaded band is an 80% pointwise interval for a modeled size or rate. It excludes measurement noise and does not cover the entire trajectory with a claimed probability. Lines connect discrete estimates. Rates average the preceding model step.

**What moved the final estimate?** shows the result after each reading in chronological order, processing head, abdomen and femur in that order within a visit. Individual increments depend on this order. They are not causal effects. An unmeasured size can change when a correlated measurement is included.

### Reproduce the partial-reading example

Choose Clover at week 18, four-week steps, batch 1 and history 1. Use fixed persistence 0.5, simulated persistence −0.8, head-to-abdomen correlation 0.8, head-to-femur correlation 0.6 and residual correlation 0.5. Use 3 millimetres for starting spread, simulated reading noise and assumed reading noise. Reveal readings through week 26. Uncheck abdomen at week 22 and femur at week 26.

| Week 38 head circumference | Mean in millimetres | 80% interval in millimetres |
|---|---:|---:|
| Anchor alone | 328.27 | 304.35–352.19 |
| Four readings | 335.47 | 317.09–353.85 |

The calculation builds a joint Gaussian distribution over sizes at all modeled visits. Cross-time covariance accumulates rate correlations with persistence raised to the separation in steps. Each reading updates the mean and covariance and adjusts 2,000 simulated trajectories using independently simulated measurement errors. Model parameters are hypothetical. These outputs have no established clinical or molecular validity.

**Export conditional trajectories** saves the anchor, selected readings and their intermediate updates, model settings, original and conditioned summaries and 2,000 size paths. Each path lists the anchor and subsequent weeks in the order of the updated rows. Each row follows the measurement order in `metrics`. No withheld reading or hidden simulated truth is exported by this control. Run `node individual_growth_test.js` and `python -u joint_models_browser_test.py` for numerical and browser checks.

## Adaptive release of recovery resources · 0.117.0

Open [sequential forecasts](pregnancy.html#jointModels). Reproduce the two-hospital outage example below and select **All four · shared pool**. Use a maximum of 50 scans per restored visit, a minimum of 25 per eligible hospital, 120 extra credits, one shift and 100 extra slots. Hold 60 credits until week 34. Run **Replay five batches** and choose **Adaptive release** under **Inspect rule**.

At each visit, Adaptive checks the current eligible requests and available resources. It calculates the highest common minimum attainable if all reserves were unlocked, capped by the requested minimum. It releases only the credits, whole shifts and slots needed to reach that level. It unlocks the remaining balance on the scheduled date. The booking order then follows the minimum-then-price rule. Future outages, simulated growth measurements and final forecast errors do not enter the release decision.

### Example with 150 missed appointments

| Allocation | Week 30 recovered | Week 34 recovered | Credits spent | Still pending |
|---|---:|---:|---:|---:|
| Floor · immediate | 70 | 0 | 120 | 80 |
| Hold · fixed date | 30 | 20 | 120 | 100 |
| Adaptive | 50 | 6 | 118 | 94 |

In week 30 the available common minimum was 15. Releasing 40 of the 60 held credits raised it to 25. The remaining 20 credits unlocked in week 34. Hospital 3 had already used its supplemental shift, so only hospital 1 could serve additional requests, at three credits each. Two credits remained.

In the persistent disruption scenario below, Adaptive released early and produced less total waiting than Hold in 75% of the modeled probability mass. Waiting tied in the remaining 25%. Expected pending counts were 168.10 for Floor, 177.40 for Adaptive and 181.90 for Hold. In a separate test with just three credits, Adaptive covered one earlier appointment while Hold covered three later appointments. Meeting today's minimum can consume resources needed later. These fictional cases do not establish an optimal policy or clinical benefit.

**Export local comparison** records the adaptive plan under `study.visits.recovery.selected.adaptive`. Each row's `budget.decision` contains the common minimum before unlocking, attainable minimum, target, released quantities and reason. `selected.earlyRelease` compares appointment identities against Hold. The uncertainty report includes adaptive outcomes for every calendar and `adaptiveVsHold` fractions for early release and relative waiting. Run `node visit_recovery_test.js`, `node visit_uncertainty_test.js` and `python -u joint_models_browser_test.py` for accounting, timing, forecast and browser checks.

## Persistent disruptions across visits · 0.116.0

In [sequential forecasts](pregnancy.html#jointModels), reproduce the paired hospital example below. Set **Chance of repeating the prior pattern in percent** to 75 and choose **Compare future calendars**. The comparison uses the same 2,000 fictional paths, appointment calendar, recovery resources and 50% chance of sharing an outage draw at hospitals 1 and 3. The individual outage probability remains 25% per eligible visit.

The first uncertain visit draws a fresh pattern. Each later visit either copies the entire prior pattern, including normal service, or draws again. A 75% repeat setting is the chance of copying the pattern. The chance of an outage following an outage at one hospital is 75% plus 25% of 25%, or 81.25%, when that hospital has scheduled capacity at both visits. Transitions happen per scheduled visit regardless of weeks between visits. The model does not infer prior outage states from the known calendar.

A scheduled closure hides the underlying state at that hospital. The calculation sums the probabilities of all hidden sequences consistent with the visible calendar. A masked week does not count as an additional outage or bridge two visible outages for the consecutive-outage statistic.

### Browser example with weeks 30 and 34 uncertain

The probability of at least one hospital experiencing additional outages at both visits increased from 10.06% to 28.30%. The 95th percentile is the smallest final pending count covering at least 95% of the modeled probability.

| Rule | Repeat chance | Expected pending | Expected waiting in appointment-weeks | 95th percentile pending |
|---|---:|---:|---:|---:|
| Minimum then price | 0% | 160.51 | 1,774.55 | 350 |
| Minimum then price | 75% | 168.10 | 1,804.89 | 450 |
| Reserve for later | 0% | 176.33 | 1,950.33 | 350 |
| Reserve for later | 75% | 181.90 | 1,972.58 | 450 |

The chart compares the selected repeat chance against fresh draws with the same hospital sharing setting. The separate hospital comparison uses fresh draws for both cases. These synthetic probabilities have no calibration to real hospital disruptions.

In **Export local comparison**, the selected distribution is under `study.visits.recovery.uncertainty`. When persistence is positive, `fresh` and `paths[].freshWeight` provide the matched zero-persistence reference. The two-hospital `independent` reference also disables sharing between hospitals. Each summary's `consecutive` value is a probability from zero to one. Run `node visit_uncertainty_test.js` for independent hidden-sequence enumeration and `python -u joint_models_browser_test.py` for browser checks.

## Correlated disruptions at two hospitals · 0.115.0

Follow the [sequential forecast](pregnancy.html#jointModels) example below through the shared recovery replay. Under **Uncertain future access**, select hospitals 1 and 3, known through week 26, with a 25% outage chance and a 50% chance of sharing the draw. Choose **Compare future calendars**.

At each future visit when both hospitals have scheduled capacity, the simulator uses one common outage draw with the selected frequency. Otherwise each hospital draws separately. Both retain the same individual outage probability. Different weeks remain independent. When only one hospital is scheduled, only that hospital draws. Choosing **None** for the second hospital restores the single-hospital experiment.

In the example, the probability that both hospitals lose their slots in a given week is 6.25% with independent draws. With a shared draw half the time, it is the average of 6.25% and 25%, or 15.625%. Over weeks 30 and 34 the probability of at least one simultaneous outage increases from 12.11% to 28.81%.

| Allocation | Draws | Expected pending | 95th percentile pending |
|---|---|---:|---:|
| Minimum then price | Independent | 162.00 | 310 |
| Minimum then price | Selected mix | 160.51 | 350 |
| Reserve for later | Independent | 174.19 | 310 |
| Reserve for later | Selected mix | 176.33 | 350 |

The average backlog under minimum then price falls slightly even though its 95th percentile rises. The chart shows the probability of strictly exceeding each pending appointment count at the final forecast. The 95th percentile is the smallest count covering at least 95% of the probability mass. These are synthetic scenario results. There is no calibration to hospital data.

**Export local comparison** stores both sets of weights in `study.visits.recovery.uncertainty.paths`. Each calendar has a selected `weight` and, for a pair, an `independentWeight`. A calendar can have zero selected weight and still contribute to the independent reference. The display lists at most 16 positive-weight calendars. The export includes all calendars needed for both calculations. The `independent` object contains the reference summary. Each policy's `exceedance` entries pair a pending count with the fraction above it. Run `node visit_uncertainty_test.js` and `python joint_models_browser_test.py` to check probabilities, forecast reuse, display and exports.

## Uncertain future access · 0.114.0

Open [sequential forecasts](pregnancy.html#jointModels) and run **All four · shared pool** with the reservation example below. Under **Uncertain future access**, select hospital 1, known through week 26, and an outage chance of 25 percent. Select **Compare future calendars**. Changing the measurement updates the forecast table. Editing outage assumptions clears the uncertainty results. Editing the shared recovery settings clears the parent replay too.

This experiment models uncertain demand for catch-up scans caused by additional service interruptions. The original appointment roster and growth paths stay fixed. Each remaining editable visit at the selected hospital independently keeps its scheduled slots or loses them all. Already closed visits stay closed. Other hospitals retain their edited calendars. The final week remains reserved for scoring. Probabilities are hypothetical inputs.

The simulator enumerates every positive-probability calendar and runs Floor and Hold against precisely the same disruption sequence. Neither rule receives the outage probability. The known history applies to the calendar. Each policy follows its own resource commitments from the start of the replay. Scores use the selected batch of 2,000 fictional paths, with readings available only after the corresponding visit. The probability-weighted means can be fractional.

### Browser example with 60 credits held until week 34

| Additional outages | Probability | Pending under Floor | Pending under Hold |
|---|---:|---:|---:|
| None | 56.25% | 80 | 100 |
| Week 34 only | 18.75% | 180 | 220 |
| Week 30 only | 18.75% | 177 | 177 |
| Both weeks | 6.25% | 300 | 300 |

| Rule | Expected pending | Expected waiting in appointment-weeks | Mean absolute head circumference error in millimetres | Inside nominal 80% interval |
|---|---:|---:|---:|---:|
| Floor | 130.69 | 1,562.75 | 13.43 | 79.54% |
| Hold | 149.44 | 1,757.75 | 13.47 | 79.60% |

Floor produced less total waiting with probability 75% and tied otherwise in this example. Both policies had a worst-case backlog of 300. This calculation does not predict hospital outages or patient outcomes. It assumes independent disruptions at one hospital and excludes new patient arrivals.

**Export local comparison** stores the assumptions, per-calendar weights and weekly service totals, forecast scores and weighted summaries at `study.visits.recovery.uncertainty`. The input chance is a percentage. Exported calendar weights and probabilities of less waiting are fractions. Run `node visit_uncertainty_test.js` and `python joint_models_browser_test.py` for distribution, timing, forecast and browser checks.

## Reserve resources for later visits · 0.113.0

Open [sequential forecasts](pregnancy.html#jointModels) and reproduce the four-hospital outage below. Choose **All four · shared pool**, maximum 50 and minimum 25, with 120 extra credits, one extra shift and 100 extra slots. Set **Release week** to 34 and **Credits held** to 60. Leave held shifts and slots at zero. Press **Replay five batches** and inspect **Reserve for later**.

The Hold rule uses the same allocation order as Floor. Hold sets aside the specified portion of each supplemental resource before the first visit and releases it once at the start of the chosen visit. The ordinary resources renew as before. The final forecast week cannot be used for recovery. A release during an outage still makes the balance available for later visits. Zero held resources reproduce Floor.

| Same outage and budget | Week 30 recovered | Week 34 recovered | Still pending | Total waiting in appointment-weeks |
|---|---:|---:|---:|---:|
| Floor | 70 | 0 | 80 | 1,240 |
| Hold | 30 | 20 | 100 | 1,480 |

At week 30 the spendable balance supported a minimum of 15 per eligible hospital. Releasing the held credits that week would have supported 30. The early-release calculation uses that visit's actual queues and opening balances only. It does not change the replay or project later consequences.

The two schedules spent 120 credits each. Compared with Floor, Hold recovered ten appointments that Floor left unresolved, lost thirty recoveries, delayed ten and kept thirty at the same week. Each appointment is identified by its path number and original due week. A path can have several missed appointments. In a separate small test, reserving three credits for later demand allowed three lower-priced recoveries in place of one earlier recovery. Neither example establishes a universally preferable timing rule.

Across five fictional batches, final head circumference mean absolute error was 13.177 millimetres under Floor and 13.201 under Hold. The nominal 80% intervals contained 7,940 and 7,948 simulated sizes respectively out of 10,000. These are simulation results only.

**Export local comparison** stores release inputs under `study.visits.recovery.hold`, the selected batch's paired changes under `selected.reservation` and the delayed-spending plan under `selected.hold`. Each Hold row's budget records spendable supplemental opening and remaining balances, held amounts, the release flag and total left including held resources. Before release, `floor.ifReleased` reports feasibility for the same visit with the full balance. Run `node visit_recovery_test.js` and `python joint_models_browser_test.py` for resource conservation, timing and browser checks.

## Minimum recovery access · 0.112.0

In [sequential forecasts](pregnancy.html#jointModels), reproduce the four-hospital example below, choose **All four · shared pool** and set **Minimum catch-up scans per eligible hospital** to 25. Run **Replay five batches**. Switch **Inspect rule** between **Lowest price** and **Minimum then price**. The original three policies retain their ordering. All four show the target gaps for the inspected visit.

### What the minimum covers

Each fully restored hospital requests up to its catch-up limit from its outstanding queue after replacement bookings are removed. Each site's target is the smaller of its request and the specified minimum. At each visit the simulator finds the highest common minimum that fits the current staff, credits and slots, capped by the largest request. Sites with fewer requests need only cover those requests. A visit without eligible requests has no allocation to evaluate.

**Floor** serves the requested minimum when feasible. Otherwise it covers the highest feasible common minimum. It then assigns remaining affordable scans by lowest price. Zero reproduces the price rule. The calculation uses only opening balances for that visit. It does not reserve resources for future demand.

### Example with 120 supplemental credits, one shift and 100 slots

At week 30 the highest feasible minimum was 30. The table compares a target of 25 for each of hospitals 1 and 3.

| Rule | Hospital 1 | Hospital 3 | Total recovered | Week 30 gap | Still waiting after week 34 |
|---|---:|---:|---:|---:|---:|
| Rotating turns | 30 | 30 | 60 | 0 | 90 |
| Oldest request | 30 | 30 | 60 | 0 | 90 |
| Lowest price | 23 | 50 | 73 | 2 | 77 |
| Minimum then price | 25 | 45 | 70 | 0 | 80 |

The price rule missed a feasible target at hospital 1. The minimum rule met it by shifting two additional scans to hospital 1, which costs three credits per scan. At week 34, the minimum rule had exhausted the credits and supplemental shift. Its targets were 25 and 5. Meeting them from the opening balances that week required 80 additional credits, one shift and no extra slots. Adding those resources earlier can change earlier bookings, so this shortfall applies only to that visit and history.

Across five fictional batches the mean absolute head circumference errors for price and minimum then price both rounded to 13.177 millimetres. The nominal 80% intervals contained 7,934 and 7,940 simulated sizes out of 10,000 respectively. These results do not establish clinical effectiveness.

The local export records the configured minimum in `study.visits.recovery.minimum`. The fourth replay is in `selected.floor`. Each shared replay records its own `rows[].budget.floor` with targets, maximum, feasibility, resource shortages and resulting gaps. Site arrays follow hospital order 1 through 4. Run `node visit_recovery_test.js` for exhaustive small-allocation comparisons and `python joint_models_browser_test.py` for the integrated example.

## Compare recovery policies · 0.111.0

Open [sequential forecasts](pregnancy.html#jointModels), reproduce the four-hospital example below and select **All four · shared pool**. Run **Replay five batches** once. Under **Matched recovery policies**, switch **Inspect rule** to see each allocation, hospital balances and individual delayed appointments. Select head circumference for the figures below.

The same bookings, disruption calendar, resources, hidden paths and noisy readings are used for each rule within a batch. **Turns** rotates between hospitals. **Oldest** prioritizes the earliest original due week among eligible requests. **Price** prioritizes the lowest local scan price in credits. Ties favor the hospital with fewer catch-up scans so far this visit, then the rotating hospital order. The simulation skips unaffordable requests and rechecks the queue after each booking. Neither alternative consults future arrivals or measurements.

| Rule | Hospital 1 recovered | Hospital 3 recovered | Pending | Total waiting in appointment-weeks | Credits spent |
|---|---:|---:|---:|---:|---:|
| Turns | 30 | 30 | 90 | 1,320 | 120 |
| Oldest | 30 | 30 | 90 | 1,320 | 120 |
| Price | 23 | 50 | 77 | 1,216 | 119 |

One appointment-week means one missed appointment outstanding for one week. Waiting accrues until recovery, replacement by another scheduled visit or the held-out forecast. For Turns, 60 recovered appointments waited four weeks each and 90 unresolved appointments waited twelve weeks each. The mean completed delay alone is four weeks for every rule. All requests share the same due week here, so Oldest follows the tie rule. The staggered outage in `visit_recovery_test.js` exercises different due weeks.

| Rule | Mean absolute error in millimetres | Mean interval width in millimetres | Simulated sizes inside nominal 80% interval out of 10,000 |
|---|---:|---:|---:|
| Turns | 13.210 | 41.332 | 7,944 |
| Oldest | 13.210 | 41.332 | 7,944 |
| Price | 13.177 | 41.208 | 7,934 |

These week 38 results pool five fictional batches of 2,000 paths. Price recovered 13 more appointments overall while hospital 1 received seven fewer. The smaller average error coincided with fewer simulated sizes inside the intervals. These scenarios establish neither optimality nor clinical benefit.

**Export local comparison** preserves the rotating plan in `study.visits.recovery.selected.plan` and adds `selected.oldest` and `selected.cheapest`. The rotating scores remain at the top of each batch, with the others in `alternatives`. Each rule's `outcomes` includes distinct paths reached, mean completed delay, unresolved and replaced waiting time, total waiting and spending. A null mean indicates no completed recoveries. A null spending total indicates an unpriced legacy calculation. The selected individual example records its policy. Run `node visit_recovery_test.js` and `python joint_models_browser_test.py` for the accounting and browser checks.

## Four hospitals sharing recovery resources · 0.110.0

Open [sequential forecasts](pregnancy.html#jointModels). Use the adaptive routing example below with regular on-time counts of 100, 10, 50 and 50. In the weekly calendar set week 26 to zero for hospitals 1 and 3 only. Run **Compare repeated visits**. In **Recover missed appointments**, choose **All four · shared pool**, set a maximum of 50 catch-up scans per hospital per restored visit and add 120 credits, one shift and 100 slots. Press **Replay five batches**.

| Hospital | Missed in week 26 | Recovered in week 30 | Recovery credits spent | Still waiting after week 34 |
|---|---:|---:|---:|---:|
| 1 | 100 | 30 | 90 | 70 |
| 2 | 0 | 0 | 0 | 0 |
| 3 | 50 | 30 | 30 | 20 |
| 4 | 0 | 0 | 0 | 0 |

Hospital 1 uses spare staff time and 30 supplemental slots because it already committed its regular site allowance. Hospital 3 uses one supplemental shift and 30 regular slots. Both draw on the same credits. The remaining 70 supplemental slots cannot fund another scan. In batch 1, final mean absolute head circumference error across 2,000 fictional paths changed from 13.435 to 13.275 millimetres. The number of simulated sizes inside the nominal 80% forecast interval changed from 1,594 to 1,593.

### How allocation works

All four queues advance to the same visit before any recovery resources are assigned. Hospital 1 starts at the first projected visit, hospital 2 at the second and so on, wrapping after hospital 4. Each turn books one affordable appointment from that site's waiting list. Passes continue until no hospital can book another scan. The order is a modeling choice. It does not guarantee maximum throughput or clinical benefit.

Regular credits and network slots renew once per visit. Regular staff and site slots stay local. One finite supplemental pool covers all four hospitals throughout a batch. Starting an extra shift commits it to one hospital for that visit. A supplemental slot covers a scan when either the site or network has exhausted its regular allowance. The same pool starts fresh for each synthetic batch. Original dispatch costs remain committed even for late or missed appointments.

**Export local comparison** uses `study.visits.recovery.site` equal to zero for the network. The four `resources` entries repeat the same opening grant for provenance. Count it once. Each selected plan row records the starting hospital in `first`, site queues in `sites`, per-site spending in `budget.sites`, unused regular resources in `budget.regularLeft` and the shared closing balance in `budget.remaining`. Each batch includes scores for 500 paths at each site and 2,000 across the network. Run `node visit_recovery_test.js` and `python joint_models_browser_test.py` for scheduling, conservation, browser and export checks.

## Staffing and funding for delayed scans · 0.109.0

In [sequential forecasts](pregnancy.html#jointModels), reproduce the week 26 outage below and select hospital 1 in **Recover missed appointments**. Set the maximum to 50 catch-up scans per restored visit. Keep extra shifts at zero. Vary extra credits and slots as shown, pressing **Replay five batches** after each change.

| Extra credits | Extra slots | Week 30 recovered | Week 34 recovered | Still waiting | Batch 1 head circumference mean absolute error at week 38 in millimetres |
|---:|---:|---:|---:|---:|---:|
| 0 | 0 | 0 | 0 | 100 | 12.256 |
| 225 | 100 | 50 | 25 | 25 | 11.479 |
| 300 | 100 | 50 | 50 | 0 | 10.956 |

In this fictional scenario the original plan commits all 500 credits and all 100 regular slots at hospital 1. After 100 local bookings and 50 outgoing transfers, the hospital still has staff time for 150 scans per visit. Each recovered scan costs three credits. The middle scenario leaves 25 extra slots unused because the credits run out. These figures describe simulated forecasts only.

### Accounting assumptions

- The selected network plan renews each visit. Every originally scheduled scan and transfer remains committed, including late transfers and disrupted bookings. Local spare staff time comes from the dispatch ledger after outgoing transfers. Recovery uses no additional transfers.
- Regular unspent credits and unused hospital and network slots are available again each visit. Separate single-hospital experiments can draw on the same unused network resources and cannot be added together. Choose the shared pool for concurrent demand.
- Extra credits, shifts and slots form a finite pool across the entire calendar, starting fresh for each matched synthetic batch. Each extra slot extends both slot ceilings for a single scan. Extra shifts use the selected throughput and are consumed whole. Unused time in a started shift expires. Staffing and slots have no separate purchase price.
- Only fully restored visits serve the queue. The simulation uses regular resources first and serves as many outstanding requests as the current limits allow. It does not optimize future spending. The comparison column without recovery keeps all original bookings and provides zero catch-up scans.

**Export local comparison** includes `study.visits.recovery.resources` with limits and supplemental inputs. Each row of `selected.plan.rows` stores a `budget` containing requested and served counts, spending, limiting resources, supplemental usage and balances. The browser always supplies a resource account. Calling the calculation directly without that optional argument preserves the older unpriced experiment. Run `node visit_recovery_test.js` and `python joint_models_browser_test.py` to reproduce the checks.

## Recover missed appointments · 0.108.0

Open [sequential forecasts](pregnancy.html#jointModels) and reproduce the week 26 outage below. After **Compare repeated visits**, choose hospital 1 under **Recover missed appointments**, set the maximum to 50 scans per restored visit, add 300 credits and 100 slots in version 0.109.0 and select **Replay five batches**. Choose a recovered appointment to compare individual pre-scan forecasts with and without extra capacity. Change the measurement above to inspect each of the three growth measures.

This separate experiment holds the original rotating bookings fixed. The rotation advances by the full site limit even during disruptions. The first available appointments in that order proceed, and the rest join a local waiting list. A new booking for the same path replaces the older request even if the new booking is missed. The ledger records replacements separately. When regular capacity is fully restored, additional slots serve outstanding requests oldest first. Unused extra slots expire. Each path receives at most one reading per week. The final visit remains withheld, and any remaining requests stay unresolved.

The comparison uses the same planned bookings and weekly reductions on both sides. The baseline has zero extra slots. The original 0.108.0 experiment assumed unpriced local resources. The 0.109.0 settings above fund the same schedule. Delayed observations use the simulated reading at the actual service week. Earlier forecasts remain unchanged. Each batch redraws growth, measurement noise and the appointment order while keeping hospital capacities fixed.

### Example from the browser replay

At hospital 1, 100 missed appointments at week 26 split evenly between weeks 30 and 34, for a mean delay of six weeks. All 100 remained pending without extra slots. The table shows mean absolute head circumference error in millimetres at week 38 for 500 paths per batch.

| Batch | Without extra slots | With extra slots |
|---|---:|---:|
| 1 | 12.256 | 10.956 |
| 2 | 12.118 | 10.889 |
| 3 | 12.233 | 10.612 |
| 4 | 13.002 | 11.220 |
| 5 | 11.910 | 10.676 |

This result describes one fictional disruption under fixed assumptions. It provides no evidence of patient benefit or an appropriate rescheduling policy.

**Export local comparison** stores the selected batch's two queue histories and observation flags under `study.visits.recovery.selected`. The five sets of seeds and scores are in `batches`. The chosen delayed appointment and its paired forecasts appear in `example` when any appointment was recovered. Run `node visit_recovery_test.js` and `python joint_models_browser_test.py` for queue, timing and integrated replay checks.

## Weekly hospital capacity · 0.107.0

Open [sequential forecasts](pregnancy.html#jointModels) and follow the staffing and route examples below. Under **Access across pregnancy**, edit the number of scan slots at each hospital before the held-out week. The maximum in each cell is the site's on-time count under the selected road policy. **Restore all slots** reinstates that ceiling for every week. Changing the upstream plan or road replay resets the grid. Any edit clears the previous comparison, including an unfinished replay.

The calendar represents local reductions after dispatch. Lost slots expire. The simulator does not refund costs, reschedule missed appointments or recompute travel. Repeat always takes the first available number in each site's seeded order. Rotate advances by the actual number served at that site, wrapping after 500 and holding position during an outage. Both policies replay the same latent paths and noisy readings against the unchanged calendar. The example chart shows edited forecasts. The tables compare them to the reference with every on-time slot available.

### Reproduce the week 26 outage

Use the adaptive example below with site limits of 100, 10, 50 and 50. Set only site 1 at week 26 to zero. Run **Compare repeated visits**, choose path 1 for site 1 and select head circumference. The table scores all 500 paths at that site at week 38 under rotation.

| Measure | Unchanged | Outage |
|---|---:|---:|
| Paths with at least one follow-up | 400 | 300 |
| Mean absolute error in millimetres | 12.087 | 12.208 |
| Mean 80% interval width in millimetres | 34.948 | 37.162 |

The outage changes 300 histories because the next two rosters shift. Among those paths, 170 forecasts moved closer by an average 5.95 millimetres and 130 moved farther away by 8.24 millimetres. The larger increases outweighed the reductions in this fictional batch. Counts alone would miss that effect. This example cannot establish clinical benefit or harm.

In **Export local comparison**, `study.visits.calendar` has one row per editable week and one column per site. `counts` holds the ceilings. `reference` and `masks` hold the original and edited observation flags. Each policy's `sites` array records paired results. `example.original` and `example.traces` preserve the selected path's two histories. Run `node visit_access_test.js` and `python joint_models_browser_test.py` to exercise the scheduling and export checks.

## Access across pregnancy · 0.106.0

Open [sequential forecasts](pregnancy.html#jointModels), run the fictional cohort and select a feasible staffing cell. Under **Access across pregnancy**, choose fixed or adaptive road capacity and press **Compare repeated visits**. Inspect any of the 2,000 paths and switch between head circumference, abdominal circumference and femur length. The chart plots predicted size minus the hidden simulated size in millimetres. An interval crossing zero includes the simulated size.

This separate experiment treats the on-time scan count at each hospital as a constant supply at every projected visit before the last. It assumes the same resources are renewed each round. It uses only the counts from the road replay. The original single-visit priority ranking would use information from later weeks, so the experiment assigns paths to a seeded random order within each hospital. **Repeat** starts at the same position every round. **Rotate** continues from the next position and wraps around. Neither roster reads future observations or hidden sizes.

Each path starts from the same anchor under both policies. The fixed persistence model advances through each scheduled growth step, including missed visits. A scan updates the joint estimate only after that week's forecast. The final measurement is always withheld. Intervals describe latent simulated size, excluding added reading noise. The nominal 80% level is a model assumption. The observed fraction inside can differ.

### Example from the mobile browser test

In the adaptive routing example below, the simulation switches persistence from −0.8 to +0.8 after week 26. The forecasting model keeps persistence at 0.5. Each roster has 210 slots in each of weeks 22, 26, 30 and 34. The table scores head circumference at week 38 across 2,000 fictional paths.

| Roster | Distinct paths scanned | Mean absolute error in millimetres | Mean interval width in millimetres | Inside interval |
|---|---:|---:|---:|---:|
| Repeat | 210 | 13.618 | 44.702 | 1,637 |
| Rotate | 840 | 13.358 | 41.073 | 1,589 |

Rotation reached more paths and narrowed intervals in this batch. Its intervals also missed more simulated sizes. This comparison supplies no evidence about patient benefit or an appropriate clinical schedule.

**Export local comparison** includes `study.visits` after a run. It records the capacity source, site counts, weeks, per-path observation masks in path number order, weekly scores and the selected path's forecasts and hidden sizes. Changing capacity inputs or route policy clears the comparison. Run `node visit_access_test.js` for schedule and information isolation checks and `python joint_models_browser_test.py` for the integrated example.

## Adaptive routes · 0.105.0

In [sequential forecasts](pregnancy.html#jointModels), use the staffing example below with shifts 6, 0, 1, 1 and all roads open. Set a 60-minute deadline, a 60-kilometre limit and 10 minutes of preparation. Select road 1–2, five units per road every five minutes and 50 competing units.

| Synthetic replay | Scans completed out of 250 | Late units | Credits committed |
|---|---:|---:|---:|
| Fixed | 200 | 50 | 500 |
| Adaptive | 210 | 40 | 500 |

Of 50 transferred units, 30 take the route through site 3. Five arrive at minute 55 and five at minute 60. The rest arrive late. These are fictional units of scan capacity. The model does not simulate patient transport, biological outcomes, medicines or treatment.

The two policies share the same planned selections, senders, recipients and per-unit fees. Adaptive routing checks every open path without repeated sites within the remaining distance limit. It projects arrival using existing road reservations, prefers shorter paths on ties, then uses road enumeration order. Only the next road is reserved. Each unit checks again at every junction. The deadline scores arrivals, including units that were already projected to be late at departure.

**A diversion can reduce total coverage.** With one unit per five minutes, no competing background load, a 70-minute deadline and the same preparation and distance limits, send nine units from 1 to 2 followed at the same time by eight from 1 to 3. Fixed routes deliver all 17 on time. Adaptive routes deliver 16. This local rule cannot anticipate subsequent reservations.

The local export includes fixed results in `traffic` and the comparison in `adaptiveTraffic`. Adaptive summaries group realized paths by original transfer. Each `transfer` number indexes the original network transfer list starting at zero. A null ledger transfer denotes competing traffic. Both results are null for an infeasible plan. Run `node staff_traffic_test.js` and `python joint_models_browser_test.py` to check the examples.

## Shared road capacity and competing requests · 0.104.0

Open [sequential forecasts](pregnancy.html#jointModels), then follow the disruption replay below. Close road 1–2, use the 55-minute deadline and select road 1–3 for competing traffic. The original network comparison plans against uncongested travel times. **Shared road capacity** replays those exact routes and selections. It keeps spending fixed, including transfers that arrive late.

All roads admit a configurable number of units every five minutes starting when preparation finishes. Each road shares its limit across both directions. Competing units queue first on one open road and exit after that road. They do not consume hospital credits. Hospital transfers queue in arrival order, breaking simultaneous ties by transfer order in the export. Each road takes one minute per kilometre after entry. The fictional road lengths are all multiples of five kilometres. A unit arriving exactly at the deadline counts. Movement continues after the deadline to measure lateness.

### Reference replay

With shifts distributed 6, 0, 1 and 1, the 50-unit detour from hospital 1 through 3 to 2 takes 55 minutes without waiting. The plan commits 500 credits to 250 scans including the transfers. Hospital 2 needs 50 transferred units to meet its minimum.

| Road entries per five minutes | Competing units | Hospital 2 on time | Network scans completed | Hospital 2 shortfall |
|---:|---:|---:|---:|---:|
| 50 | 0 | 50 | 250 | 0 |
| 25 | 0 | 25 | 225 | 25 |
| 25 | 10 | 15 | 215 | 35 |

When capacity arrives late, each hospital keeps its earliest selections in the original allocation order. The simulator scores the remaining paths using their forecasts without the optional scan. In batch 1 with ten competing units the network mean absolute errors were 8.521, 12.615 and 2.726 millimetres for head circumference, abdominal circumference and femur length respectively. These are synthetic forecasts. This replay assumes no refunds, rerouting or reassignment after dispatch.

**Export local comparison** includes the planned path numbers in `study.network.current.selected` and the queue replay in `study.traffic`. Road entry records contain ready and entry minutes, units and zero-based transfer index. A null index identifies competing traffic. A null replay means the uncongested plan was infeasible. Run `node staff_traffic_test.js` to compare batch scheduling with individual unit movement and `python joint_models_browser_test.py` for browser controls, closures, forecast scores and exported results.

## Alternative routes and closures · 0.103.0

Open [sequential forecasts](pregnancy.html#jointModels) and run the batch 1 setup below. In local staffing, distribute the eight shifts as 6, 0, 1 and 1 for hospitals 1 through 4. Keep the 50-unit sharing cap and 50-scan minimum. Under **Alternative routes and road closures**, select roads to close in both directions. The original single-road exercise stays separate. **Export local comparison** includes both the open network and the selected closures under `study.network`.

The network has five roads. Lengths are 10 kilometres between 1 and 2, 20 between 2 and 3, 30 between 3 and 4, 25 between 1 and 3 and 35 between 2 and 4. The map is schematic. Each donor and recipient pair uses its shortest available path, with the distance limit applied to the whole path and preparation charged once. Intermediate sites do not provide work capacity. The matcher can reassign spare donor capacity to fill more deficits. It does not minimize total travel or account for congestion, competing traffic or edge capacity.

### Reference disruption replay

Use the 60-kilometre limit, ten minutes of preparation and one fictional credit per shared scan. The direct route from 1 to 2 takes 20 minutes. With that road closed, the alternative through hospital 3 takes 55 minutes. At a 55-minute deadline the 50-unit transfer succeeds and the network delivers 250 scans. At 54 minutes the requested minimum becomes infeasible. No forecast error is scored for an infeasible allocation.

At a 60-minute deadline, closing both roads from hospital 1 leaves 100 units among hospitals 2, 3 and 4, permitting a common minimum of 33. Isolating hospital 2 instead forces the common minimum to zero because it has no shifts in this example. These results describe fictional constraints and have no established clinical applicability.

Run `node staff_network_test.js` to compare shortest paths with an independent path search and maximum transfers with exhaustive assignments across all 32 closure sets on small cases. Run `python joint_models_browser_test.py` for map controls, local export, isolation, deadline boundaries and reopening.

## Travel limits and sharing costs · 0.102.0

Open [sequential forecasts](pregnancy.html#jointModels) and follow the local staffing setup below. Use **Travel limits and sharing costs** to compare the limited-sharing allocation with a road-constrained allocation using the same fictional paths, shifts, minimum, sharing cap and credit budget. **Export local comparison** includes the settings and transfer ledger under `study.road`. The earlier grid and local comparison remain unchanged.

The four hospitals sit at 0, 10, 30 and 60 kilometres along a fictional road. A unit of spare work capacity covers one scan. Preparation starts at the same time everywhere. Each direct transfer takes the preparation delay plus one minute per kilometre. Both the distance limit and the arrival deadline are inclusive. Each shared unit consumes a fixed surcharge from the same credits used for scans. This exercise models no relay, traffic, return trip, physical staff roster or clinical outcome.

### Reference replay

Batch 1, 500 facility slots, 500 credits, 50 scans guaranteed per hospital, 50 shared units allowed, 50 scans per shift and shifts split 1, 1, 2, 4. Hospital 1 scans cost three credits with a limit of 100. All other scans cost one credit. The road settings are 60 kilometres, a 60-minute deadline, 10 minutes of preparation and one extra credit per shared unit.

| Comparison | Scans by hospital | Total scans | Transfer credits | Total credits |
|---|---|---:|---:|---:|
| Instant limited sharing | 50, 100, 100, 150 | 400 | 0 | 500 |
| Road | 50, 100, 79, 121 | 350 | 50 | 500 |

Hospital 3 supplied 21 units to hospital 2 in 30 minutes. Hospital 4 supplied 29 in 60 minutes. The route ledger is one feasible assignment. The simulator keeps the existing order by disagreement per base scan credit and checks route feasibility and total cost before accepting another case. It can reassign donors as counts change. It does not optimize travel distance or total throughput.

For a common reach on a line, serving recipients in geographic order from the leftmost available reachable donors allows crossing assignments to be uncrossed. The same procedure would need revalidation for arbitrary routes. A failed minimum produces no allocation. The reported deficits can overlap, and credit shortfall includes the fee for all required shared units even if some cannot arrive.

Run `node staff_routes_test.js` for exhaustive small-case comparisons, deadline boundaries, spending and parity with instant sharing. Run `python joint_models_browser_test.py` for the browser controls, reference allocation and exported transfers.

## Local staffing and shared capacity · 0.101.0

Run the [staffing grid](pregnancy.html#jointModels) setup below. Select the eight-shift, 500-credit cell with 50 scans per shift and a minimum of 50 scans per hospital. Under **Local staffing and shared capacity**, transfer whole shifts between hospitals or adjust how many scans can draw on spare capacity elsewhere. The first eight shifts go to hospitals 4, 3, 2, 1, 4, 3, 4, 4 in order. This cycle repeats. Changing the total or rebuilding the hospital settings resets the split.

The local, limited and pooled comparisons use identical work output, facility capacity, costs, cases and pre-visit priorities. Each shared unit covers one scan beyond a recipient's local capacity. The simulation assumes any hospital can supply spare output without travel, delays or extra cost. The transfer ledger assigns unused capacity in hospital-number order after selection. It is one feasible accounting of the work. No physical transfer is simulated.

### Batch 1 comparison

With the default shift split of 1, 1, 2 and 4, the following allocations all completed 400 week 34 scans. The final column shows week 38 network mean absolute error in abdominal circumference, in millimetres.

| Sharing | Hospital 1 | Hospital 2 | Hospital 3 | Hospital 4 | Shared units | Error |
|---|---:|---:|---:|---:|---:|---:|
| Local only | 50 | 50 | 100 | 200 | 0 | 11.940 |
| Up to 50 | 50 | 100 | 100 | 150 | 50 | 11.900 |
| Pooled | 50 | 133 | 86 | 131 | 83 | 11.821 |

With a split of 6, 0, 1 and 1, local staffing alone cannot meet the guarantee. Sharing 50 units meets it and completes 250 scans. Hospital 1 can use only 100 of its 300 units locally. After sharing 50 units, 150 remain idle. Full pooling restores 400 scans. A dash indicates an infeasible guarantee, so no forecast error is reported for that allocation.

The local export includes the original simulation inputs and selected cell settings under `study`, along with the local capacities, deficits, plans, transfers and remaining work capacity. Run `node local_staff_test.js` for independent allocation and conservation checks and `python joint_models_browser_test.py` for local controls, shortages, exports and pooled parity. The exercise uses synthetic cases and cannot establish real staffing or clinical needs.

## Staffing, funding and minimum access together · 0.100.0

Open [sequential forecasts](pregnancy.html#jointModels) and run the batch 1 setup below with 500 facility slots, 500 credits, hospital 1 cost of three credits, hospital 1 limit of 100 and minimum of 50. In **Staffing and funding together**, start with eight team shifts and 50 scans per shift. Every cell reuses the same 2,000 synthetic paths. The staffing exercise is separate from the earlier tables and one-dimensional sweeps.

A team shift is an invented unit of pooled work. Teams can serve any hospital, each scan uses one unit of output and credits only cover scan costs. Staffed slots equal the smaller of facility slots and shifts times scans per shift. The model has no shift duration, wages, skill requirements or transfer delays. It cannot establish clinical staffing needs.

The grid varies team shifts by up to two in either direction and network credits by up to 200 in steps of 100. The minimum selector compares the configured guarantee with values 25 lower and higher. Values are clipped to the simulator ranges and duplicates removed. A dash indicates an infeasible guarantee. Select a cell to inspect the shortfalls or compare three separate increases under the same minimum. Comparisons outside the supported ranges and gains for infeasible cells are unavailable. A zero gain describes that specific change only.

### Combined constraints in batch 1

| Team shifts | Credits | Staffed slots | Completed scans | Change from first row |
|---:|---:|---:|---:|---:|
| 8 | 500 | 400 | 400 | 0 |
| 9 | 500 | 450 | 400 | 0 |
| 8 | 600 | 400 | 400 | 0 |
| 9 | 600 | 450 | 450 | +50 |
| 10 | 600 | 500 | 500 | +100 |

The first row assigned 50, 133, 86 and 131 scans to hospitals 1 through 4. At ten shifts and 600 credits all 500 facility slots were occupied. The grid export contains every layer, constraints, feasibility, staffed capacity, gains, counts, spending and mean absolute forecast errors in millimetres. Error rows start with the network followed by hospitals 1 through 4.

Run `node staffing_grid_test.js` for direct allocation comparisons, `node access_sweep_test.js` for the shared calculation and `python joint_models_browser_test.py` for mobile layout, interaction and export.

## Mapping access and forecast tradeoffs · 0.99.0

Open [sequential forecasts](pregnancy.html#jointModels). Use the four-hospital setup below with 500 slots, 500 fictional credits, hospital 1 cost of three, hospital 1 limit of 100, and minimum of 50. Choose batch 1 and a switch after week 26 to +0.8. After **Compare 2,000 paths**, find **Access and forecast tradeoffs**.

Choose minimum per hospital or network credits and select **Map feasible settings**. Each sweep varies one constraint and holds the others fixed. Minimum runs from zero through the largest feasible guarantee. Credits run from the cost of the reservation through 4,000, the simulator's cap. If slots or hospital capacity prevent that guarantee at any budget, the credit sweep reports no feasible settings.

The chart plots network and hospital 1 errors for the selected measurement. The shaded tail marks settings where spending, counts and all forecast errors remain unchanged through the end of the range, allowing 0.0000000001 millimetres of numerical error. Inspect a point for all four hospitals. **Apply inspected setting** reruns the direct allocation and clears the old chart. **Export sweep** saves the original simulation inputs, axis and all feasible rows including counts, spending and errors for the network and hospitals 1 through 4. Errors are ordered by head circumference, abdominal circumference and femur length.

### Batch 1 reference replay

The minimum sweep contained 84 settings from zero through 83. The credit sweep contained 3,701 settings. With a 50-scan minimum per hospital, the week 34 allocation filled all 500 slots at 600 credits. Additional credits through 4,000 changed neither counts nor errors. Week 38 mean absolute errors below use abdominal circumference in millimetres.

| Available credits | Spent | Scans | Network error | Hospital 1 error |
|---:|---:|---:|---:|---:|
| 300 | 300 | 200 | 12.669 | 12.260 |
| 500 | 500 | 400 | 11.821 | 12.260 |
| 600 | 600 | 500 | 11.454 | 12.260 |
| 4,000 | 600 | 500 | 11.454 | 12.260 |

This is a sensitivity analysis of one synthetic allocation rule. It does not estimate actual hospital costs or clinical benefits. Run `node access_sweep_test.js` to compare the accelerated sweep with direct allocation at every reference setting on deterministic test cases. Run `python joint_models_browser_test.py` to check the simulated case, mobile layout, export, an applied 501-credit setting and infeasibility.

## Minimum scan access across four hospitals · 0.98.0

Open [sequential forecasts](pregnancy.html#jointModels) and run the four-hospital comparison below. Under **Unequal access across four hospitals**, change **Minimum scans per hospital**. The minimum applies only to the new allocation order. The four earlier orders remain available for comparison on the same fictional cases.

The new order reserves each hospital’s highest-disagreement cases up to the requested minimum. It then spends the remaining credits on unselected cases ranked by disagreement per credit. Each path receives at most one optional scan. Zero reproduces the existing per-credit selection. Scores are computed before the optional reading.

With four equal groups of 500 cases, one reservation at every hospital uses four slots and the cost of hospital 1 plus three credits. The largest feasible common minimum is the smallest of the hospital 1 limit, whole groups of four slots, and whole groups affordable with available credits. Infeasible requests show all shortfalls. The export records the requested minimum, maximum, requirements and deficits, and omits the guaranteed allocation when infeasible. **Use largest feasible minimum** explicitly changes the requested value.

### Matched comparison

Use the setup below with 500 slots, 500 fictional credits, hospital 1 cost of three credits, hospital 1 limit of 100 scans and minimum of 50. The feasible maximum is 83. Across five batches of 2,000 paths, hospital 1 received 50 scans with the minimum and zero to two under unconstrained per-credit ranking. Total scans fell from 496–500 to 400. Both strategies spent all 500 credits.

The ranges show the change in week 38 mean absolute error, in millimetres, for the minimum allocation minus the per-credit allocation. Negative changes indicate lower error with the minimum.

| Size | Network | Hospital 1 |
|---|---:|---:|
| Head circumference | +0.0164 to +0.1453 | −1.1646 to −0.5768 |
| Abdominal circumference | +0.0452 to +0.2670 | −1.5298 to −1.1245 |
| Femur length | +0.0144 to +0.0309 | −0.1445 to −0.0681 |

This synthetic tradeoff depends on the assumed cost disparity, shared starting scan, simulated change and assignment of cases. It provides no clinical allocation guidance. Run `node joint_minimum_test.js` for feasibility boundaries, independent allocation reconstruction, unchanged comparison policies and five batches. Run `python joint_models_browser_test.py` for mobile controls and replay of feasible and infeasible exports.

## Comparing costs and access across four fictional hospitals · 0.97.0

Open [sequential forecasts](pregnancy.html#jointModels). Use the week 18 Clover setup below with the switch after week 26 to +0.8 and 500 slots. After **Compare 2,000 paths**, change network credits, hospital 1 cost or its local scan limit. The hospital tables immediately reuse the existing paths. The preceding slot-only comparison stays fixed. Select a hospital to see its errors. The export captures the latest settings, spending, selected paths, site counts and errors.

Path numbers 1 through 4 belong to hospitals 1 through 4, then assignment repeats. Each hospital has 500 paths. One scan costs one fictional credit at hospitals 2 through 4. Hospital 1 has a separate cost and maximum scan count. All policies share the global slot and credit ceilings. Unaffordable or locally unavailable cases are skipped. Exported numbers are one-based path identifiers. Error rows give the network followed by hospitals 1 through 4. Each row contains mean absolute errors for head circumference, abdominal circumference and femur length, including all paths without a slot.

- Lottery uses the existing seeded shuffle.
- Ranked orders by pre-visit disagreement.
- Per credit divides disagreement by the hospital scan cost. This is a heuristic with no optimality guarantee.
- Rounds visits each hospital in cyclic order, starting at a batch-dependent offset and taking the largest remaining disagreement within each hospital. Ties use the lottery order.

### Five matched batches

With 500 credits, three credits per scan at hospital 1 and its limit set to 100 scans, the week 34 allocations and week 38 abdominal circumference errors had the following ranges across five batches of 2,000 cases. Errors are in millimetres.

| Order | Total scans | Hospital 1 scans | Network error | Hospital 1 error |
|---|---:|---:|---:|---:|
| Per credit | 496–500 | 0–2 | 11.433–11.841 | 13.435–14.431 |
| Rounds | 334 | 83 | 11.706–12.181 | 11.512–12.551 |
| Ranked | 328–340 | 80–86 | 11.702–12.180 | 11.510–12.561 |

In each matched batch, per-credit ranking lowered network abdominal error compared with rounds and increased it at hospital 1. These are hypothetical access constraints on cases derived from one fictional starting scan. They do not establish real hospital costs, health outcomes or a clinical allocation policy.

Run `node joint_sites_test.js` for accounting, ties, limits, error aggregation and batch replay. Run `python joint_models_browser_test.py` for mobile layout, live repricing, zero capacity, exports and invalidation.

## Limited observation capacity · 0.96.0

Open [sequential forecasts](pregnancy.html#jointModels). Choose Clover at week 18, four-week spacing, starting spread and both reading errors of three millimetres, forecast persistence 0.5, and growth relationship controls 0.8, 0.6 and 0.5 in order. Set simulated persistence to −0.8 and capacity to 500. Compare no switch with a switch after week 26 to +0.8, keeping the batch fixed.

Treat the 2,000 paths as synthetic cases competing for slots at the second-to-last projected visit, week 34 in this example. One slot reveals all three readings. Every path has the same earlier access. Compare automatic forecasts against hidden week 38 sizes, with the same underlying trajectories and noise across allocations. The limited-capacity table always scores the final week. The forecast week selector below it explores the separate all-access replay.

Each priority is the sum across measurements of the range of the three model means before the optional scan. Larger sums rank first. This assigns equal weight per millimetre, so measurements with larger absolute ranges can dominate. A seeded shuffle supplies both the lottery and tie order. The average lottery error is exact for uniform sampling without replacement on this simulated batch. Each path has probability equal to slots divided by 2,000 of receiving the scan, so its expected error is the same fraction of its with-scan error plus the remaining fraction of its no-scan error.

### Week 38 error at 500 slots

Ranges across five batches of 2,000 paths show the mean absolute error under disagreement ranking minus the lottery mean in millimetres. Negative values favor ranking in this experiment.

| Size | Stable persistence −0.8 | Switch after week 26 to +0.8 |
|---|---:|---:|
| Head circumference | −0.1278 to −0.0766 | −0.5831 to −0.4986 |
| Abdominal circumference | −0.1724 to −0.1031 | −1.0778 to −0.9395 |
| Femur length | −0.0214 to −0.0105 | −0.0628 to −0.0491 |

The all-slot and zero-slot comparisons answer a different question. Under stable persistence, adding the week 34 scan to every path increased average head and abdominal error in all five batches while reducing femur error. After the switch, all three errors fell with full access. This compares a particular forecast algorithm on simulated trajectories from one fictional starting scan. It measures neither health outcomes nor the clinical value of a visit. It cannot guide real scan allocation.

The model comparison export records capacity, optional and scored weeks, selected one-based path numbers in allocation order and per-measurement means. Run `node joint_capacity_test.js` for the five-batch experiment, ranking and tie checks, and reconstruction of switched batch 1 using two-step predictions from earlier scans. Run `python joint_models_browser_test.py` for mobile layout, zero slots, replay and invalidation.

## Automatic weighting of retention rules · 0.95.0

Open [sequential forecasts](pregnancy.html#jointModels) and use the switch comparison below. The automatic forecast blends three rules that retain 0%, 50% or 100% of earlier log likelihood ratios. The uniform comparison always averages these same three forecasts equally. The retention slider controls a separate manual comparison.

Each path starts with equal support for each retention rule. Each rule makes a prediction from its own current weights on the three growth models. On receipt of the next scan, the rule earns the weighted sum of its models' joint predictive densities for the observed triple, using the weights from before the scan. Multiply the rule's previous support by that density and normalize across rules. The calculation uses logarithms for stability. The scan also updates each rule's model weights for the next forecast. This method receives neither the hidden sizes nor the switch schedule.

For Clover starting at week 18 with four-week spacing, the initial rate distribution is shared. The week 26 scan first differentiates growth models. The week 30 scan first gives the rules different amounts of older evidence to carry forward. Their forecasts first differ for week 34. Only after scoring that reading can their relative support change for the week 38 forecast. Shorter schedules can end before automatic weighting has an effect.

### Week 38 comparison

These ranges span five batches of 2,000 synthetic paths each. The quantity is mean absolute error for automatic minus uniform weighting, in millimetres. Negative values favor automatic weighting.

| Size | Stable persistence −0.8 | Switch after week 26 to +0.8 |
|---|---:|---:|
| Head circumference | −0.00181 to +0.00026 | −0.04381 to −0.02317 |
| Abdominal circumference | −0.00484 to −0.00048 | −0.07904 to −0.04994 |
| Femur length | −0.00034 to +0.00004 | −0.00367 to −0.00189 |

The gains over uniform weighting after the switch did not establish superiority over individual rules. In batch 1, manual 50% retention had lower errors across all three measurements after the switch. Full retention had lower errors under stable persistence. The five batches share one fictional starting scan and provide no clinical validation.

The export includes mean rule weights, first-path rule forecasts and joint predictive log densities, plus paired error differences and their standard errors. The standard error uses the sample standard deviation of within-path differences divided by the square root of the path count. It describes sampling variation under the simulation assumptions. Run `node joint_retention_test.js` for paired replay and `python joint_models_browser_test.py` for independent probability-space reconstruction, mobile layout and export checks.

## Changing growth persistence during a pregnancy · 0.94.0

Open [sequential forecasts](pregnancy.html#jointModels) and use the week 18 Clover settings below. Set simulated persistence to −0.8 and older evidence retained to 50%. Compare **No switch** with a switch after week 26 to +0.8, keeping the batch fixed. The change applies to standardized growth rates in the next interval. It preserves simulated sizes, previous rate deviations and future random draws. The switch is hidden from all predictors.

Each model retains its full scan history. The discounted comparison multiplies the previous log likelihood ratios by the retention fraction before adding the newest log likelihood ratios. The first candidate is the reference. Normalizing the exponentials gives each path's next forecast weights. A setting of 100% reproduces the cumulative adaptive rule. Zero weights models by the most recent conditional scan likelihood alone. This is a heuristic sensitivity experiment.

### Week 38 change in mean absolute error

Ranges below span five matched batches of 2,000 paths. Each value is discounted minus cumulative adaptive error in millimetres. Negative values favor discounting. The same underlying draws are reused across the two scenarios.

| Measurement | Stable at −0.8 | Switch to +0.8 after week 26 |
|---|---:|---:|
| Head circumference | +0.095 to +0.144 | −0.395 to −0.312 |
| Abdominal circumference | +0.164 to +0.213 | −0.711 to −0.644 |
| Femur length | +0.015 to +0.022 | −0.046 to −0.039 |

The first changed reading arrives at week 30. Forecasts through week 30 therefore coincide between scenarios, even though the week 30 errors can differ. Week 34 is the first opportunity to use that reading. The experiment uses a single fictional starting scan and does not establish which rule to use in real pregnancies.

Run `node joint_transition_test.js` for transition timing, paired growth draws, retention endpoints and the five-batch comparison. Run `python joint_models_browser_test.py` for mobile controls, independent likelihood reconstruction, invalidation and export replay. The export includes the switch, retention, both weight histories for the first path, population mean weights and paired error counts.

## Updating model weights after each fictional scan · 0.93.0

Open [sequential forecasts](pregnancy.html#jointModels). Use Clover at week 18 with four-week spacing, starting spread and both reading errors of three millimetres, forecast persistence 0.5, and growth relationship controls 0.8, 0.6 and 0.5 in order. Select batch 1. In the paired simulation controls set simulated persistence to −0.8, then choose **Compare 2,000 paths**. Repeat with simulated persistence zero.

Each path starts with equal weights on three unitless rate correlations across intervals (−0.8, 0, +0.8). Before each visit the simulator compares the selected fixed model, an equal average and a weighted average of the three candidate means against hidden simulated sizes. Every method conditions its growth estimates on the same prior scans. After scoring, each model receives the noisy reading. Conditional Gaussian densities for all three sizes give the joint predictive density. Accumulated log densities are normalized after subtracting their maximum. Weights are specific to each path. The displayed mean weights summarize those individual choices.

A single initial interval has the same rate distribution across candidates. In this example week 22 cannot distinguish the models. Week 26 readings can first change the weights used for week 30. At least three projected visits are required. The earlier paired study freezes after one follow-up. This study keeps updating. Both use the same first noisy follow-up.

### Week 38 mean absolute error in millimetres

| Simulated persistence | Size | Fixed | Equal | Adaptive |
|---|---|---:|---:|---:|
| −0.8 | Head circumference | 6.754 | 4.838 | 3.887 |
| −0.8 | Abdominal circumference | 11.224 | 7.864 | 6.127 |
| −0.8 | Femur length | 1.844 | 1.562 | 1.438 |
| 0 | Head circumference | 5.988 | 5.573 | 5.861 |
| 0 | Abdominal circumference | 9.691 | 9.003 | 9.457 |
| 0 | Femur length | 1.901 | 1.854 | 1.883 |

This one batch shows a reversal in the comparison with equal weights. The evidence update uses predictive density and the evaluation uses absolute error. The models share assumptions and one fictional starting scan. The results have no demonstrated clinical validity.

The export includes inputs, per-week scores, counts relative to equal weights and the first path's scan sequence, component predictions, log densities and weights before and after each visit. Run `node joint_models_test.js` for timing and matched comparisons and `python joint_models_browser_test.py` for cancellation, mobile controls, export replay and an independent reconstruction of first-path weights from the full covariance across visits.

## Testing retained scan history across simulated paths · 0.141.0

In [the pregnancy study](pregnancy.html), the joint cohort comparison also extends a straight line through the starting scan and first noisy follow-up. The slope uses the actual elapsed weeks, including delays. All later targets use the same two inputs. Each exported horizon reports leadWeeks from that follow-up. Each measurement includes trend.error (mean absolute error in millimetres), trend.gain (straight-line error minus history error in millimetres) and counts of paths where the history forecast is closer, farther or tied. The target is simulated underlying size. The separate encounter replay scores released measurements.

Run node joint_cohort_test.js and python -B joint_cohort_browser_test.py. With seed 73 and reading noise seed 39713, the matched example favors history on average at 16 weeks for all three measurements. Changing the generating correlation between consecutive growth deviations to 1, the assumed correlation to -0.8 and the generated reading noise standard deviation to 0.5 millimetres favors the straight line for abdominal circumference at every tested horizon. These unitless correlations are experimental settings. The generator and estimator share growth assumptions, so the comparison tests model sensitivity only.

Open the [paired simulation](pregnancy.html#jointCohort). Choose Clover at week 18, four-week spacing, starting spread and later reading error of three millimetres each, rate persistence 0.5 and relationship sliders 0.8, 0.6 and 0.5 in order. Select **Match forecast assumptions**, then **Run 2,000 paths**. Keep the batch fixed and change only simulated rate persistence to −0.8 for the second run. Each persistence value is a unitless correlation between adjacent standardized growth rate deviations.

Each path starts at the latest visible complete scan with a random starting offset. One synthetic follow-up at week 22 adds independent Gaussian reading errors. History conditions on this scan while restart initializes from its measured sizes with the chosen starting spread. Both freeze their information at week 22. Scores compare their forecasts against hidden simulated sizes at weeks 26, 30, 34 and 38. No later observations enter either forecast. A missing current scan skips elapsed projections. Two future visits must fit by week 40.

The second table for each measurement scores the same predictions against a synthetic later scan. Reading errors default to independent Gaussian draws. The unitless readingCorrelation control ranges from -1 to 1 and applies separately to each path and measurement. The first block of draws still generates the follow-up inputs. Each later week consumes one additional block in path and measurement order. Actual reading noise generates these targets. Assumed reading noise widens the forecast intervals by adding its variance to the underlying size variance before forming the middle 80% range. Later measurements never update the predictions.

Each later error equals the selected correlation times the previous error plus a fresh Gaussian error scaled by the square root of one minus the squared correlation. This keeps the marginal variance fixed. At 1 the first error repeats. At -1 it changes sign on each visit, producing the same scoring readings as 1 after an even number of steps. The setting affects only the joint cohort scoring targets. The original forecasts continue to assume independent reading errors. Match forecast assumptions resets both correlation controls to zero.

The separate forecastCorrelation control sets the assumed correlation between consecutive reading errors for the adjusted history comparison. It is unitless and ranges from -1 to 1. At each later visit, raise that correlation to the number of steps since the first follow-up. Multiply the resulting weight by the difference between the first follow-up reading and its estimated underlying size, then add this correction to the projected size. The variance includes the uncertainty of that estimated offset, its covariance with future size and fresh reading error. This adjustment affects predictions of later readings only. It cannot improve the simulated underlying size by construction. No later reading enters the forecast.

Each measurement exports reading.adjusted with the same fields as reading.updated plus gain, the reduction in mean absolute error in millimetres relative to unadjusted history. Negative values indicate higher error. The browser test independently conditions the future reading on the first follow-up using their joint covariance, including a deliberately incorrect sign. These controls test sensitivity to stated assumptions and do not estimate measurement correlations from data.

The export adds reading.baseline and reading.updated for restart and history, with inside counts, mean absolute error, mean width and mean interval score. The latter three use millimetres. reading.trendError uses the same later readings for the straight line. reading.reversals counts paths where the strictly closer method switches between restart and history when the target changes from underlying size to noisy reading. Ties do not count. This count measures sensitivity to simulated noise, with no clinical interpretation.

### Fitting a reading correction on separate simulated histories

The joint cohort export includes fit alongside the full-cohort scores. The first 500 paths provide training examples at the first scoring visit only. For each measurement, the predictor is the first follow-up reading minus its estimated underlying size. The response is the next noisy reading minus its forecast from unadjusted history. One least-squares slope through zero pools all three measurements and is constrained to [-1, 1]. It is a unitless predictive coefficient. It can absorb errors in the assumed growth model.

Freeze that coefficient and raise it to the number of visits ahead when correcting the reading forecast. The remaining 1,500 paths supply all fit.horizons scores. Compare history, manual and fitted mean absolute errors within this subset. Gain is history error minus fitted error in millimetres. The paired standard error in millimetres describes test-path variation conditional on this one fit. It excludes training uncertainty. All paths share the same synthetic generator and starting profile. The split does not establish performance on independent populations.

The second test on withheld histories changes the unitless correlation of consecutive reading errors from the first follow-up onward. It keeps the same starting measurements, growth trajectories, random draws, forecast assumptions and fitted coefficient. The browser slider starts at zero. Programmatic calls omitting testCorrelation reuse readingCorrelation so both tests coincide. Each fit metric exports shifted scores and contrast.change (second gain minus original gain in millimetres). contrast.standardError uses the paired changes across the 1,500 histories and conditions on the single training fit. A negative gain means the correction increased mean absolute error. A negative change means it helped less or hurt more in the second test.

### Recalibration after a change in reading errors

The joint cohort panel compares five new fits under the second error pattern. The original coefficient uses paths 1 through 500. Starting with path 501, nested groups of 10, 50, 100, 250 and 500 paths supply new fits using only the first scoring visit. Every fit is frozen before scoring paths 1001 through 2000. The earlier 1,500-path comparison includes these same histories, so its aggregate cannot serve as an independent replication.

The adaptation export records each coefficient and the comparison at every horizon. History uses no correction. Frozen uses the original coefficient. Gain is frozen minus refitted mean absolute error in millimetres. The paired standard error describes variation across the final 1,000 test paths conditional on these fits. The five group sizes share training data and test paths. Choosing a size from these results would require a fresh evaluation. Run node joint_cohort_test.js for the five-batch comparison and python -B joint_cohort_browser_test.py for independent numerical reconstruction.

### Selecting a correction before evaluation

The joint cohort panel also runs a separate selection experiment. It uses the original and refitted coefficients above, plus a zero coefficient for unadjusted history. Under the second error pattern, paths 1001 through 1250 provide selection data at the first scoring visit only. The choice minimizes mean absolute error pooled across all three measurements in millimetres. Exact ties favor no correction, then the original frozen correction, then smaller refits. A single choice applies to every later horizon. It can increase later errors or worsen a particular measurement.

The selection export records the seven candidate scores, chosen coefficient and results on paths 1251 through 2000. Those final 750 paths are excluded from fitting and selection but overlap earlier descriptive comparisons. Each measurement reports mean absolute errors for history, frozen and selected forecasts. Gain subtracts selected error from frozen error. The paired standard error conditions on this selection and excludes variability from repeating the selection process. All errors and gains use millimetres. This experiment changes no saved forecast or default setting.

The horizon comparison repeats selection separately at each target week using that week's readings from the same 250 historical selection paths. It requires those histories to be complete through the chosen target week. The coefficients stay fixed. Only candidate choice varies by horizon. Each selection.horizons entry exports its candidates and choice. Each measurement's matched.error is the mean absolute error on the final 750 paths. matched.gain subtracts that error from the first-visit selector's error. matched.standardError uses paired differences conditional on the two choices. All three quantities use millimetres. At the first scoring visit both rules coincide by construction.

Run node joint_cohort_test.js for the five-batch comparison with reading correlation changing from 0.7 to -0.7. At week 38 the horizon-specific rule reduced error in four measurement comparisons, raised it in five and tied in six. Measurements within a batch share histories. These comparisons do not establish a preferred rule.

### How sensitive is selection to missing histories?

Expand the omission tests in the horizon comparison. Each test removes one consecutive group of 25 selection paths, including every measurement for those paths, and repeats the choice on the other 225. The ten groups partition paths 1001 through 1250. The fitted coefficients and final 750 evaluation paths stay fixed. The export records one-based inclusive path numbers, mean absolute errors in candidate order, the selected label and the effective weight for each omission.

The unitless weight is the selected coefficient raised to the number of visits ahead. Stability counts changes in this weight because opposite coefficients give identical predictions at even steps. For each evaluation path, the span in millimetres is the largest predicted reading minus the smallest across the original choice and ten alternatives. Each measurement reports the mean and maximum of these spans. This sensitivity check does not measure total forecast uncertainty. The selection subsets overlap, so changes across omissions cannot be interpreted as independent events.

### Missing follow-ups after unexpected first readings

The systematic omission test ranks paths 1001 through 1250 by the mean absolute difference in millimetres between the first follow-up readings and the common forecast made before seeing those readings. The three measurements receive equal weight in millimetres. Ties favor lower path numbers. The 25 largest discrepancies are excluded from selection at every horizon. Fitting and evaluation paths stay unchanged. This hypothetical pattern does not estimate why follow-ups are missing.

The export records selection.missing with the forecast means, one-based excluded paths, threshold and number of evaluation paths meeting that threshold. Each horizon's systematic results compare the reduced selection with the full horizon-specific selection. A positive change means larger mean absolute error across the same 750 evaluation histories. highChange restricts that paired comparison to histories at or above the selection threshold and is null for an empty subgroup. The cutoff is a property of this simulation only.

### Restoring some missing follow-ups

The recovery slider shows 0 through 25 attempts. A separate whole percentage from 0 to 100 sets the simulated chance that an attempt returns a complete history. It defaults to 100. Within the omitted group, compare restoring the largest discrepancies first with restoring the smallest first. Ordering uses only the first follow-up discrepancy. Each restored path supplies all three readings at the target week. The horizon selector compares the same seven fixed candidates on the 225 retained paths plus the restored subset. The original threshold, fitted coefficients and 750 evaluation paths stay fixed.

Each selection horizon exports recovery for both orders and all counts. Positive changes indicate higher mean absolute error in millimetres compared with the full selection. The slider filters this comparison without changing the export. Zero attempts reproduce systematic omission. By default each missing path receives one deterministic pseudorandom draw from its path number and the batch reading seed. Both orders and all weeks reuse that outcome. Failures consume a slot and are never retried. After 25 attempts both orders have the same successful histories. Complete recovery reproduces the original selection. The export records the recoverable paths and each plan's attempts, restored count and recovered path numbers. A single draw per path describes one fictional scenario. It cannot estimate expected performance or real-world recovery rates.

### Repeated recovery outcomes

For each horizon and budget, the simulator repeats the recovery draw 256 times with the same fitted coefficients, selection histories and evaluation paths. Trial zero supplies the single example. Within a trial each path has the same outcome across both orders, all budgets and all weeks. Each successful history contributes all three measurements to the selection loss. Failed attempts consume a slot. At 25 attempts both orders use identical histories and share the selection result.

Each selection horizon exports repeated.rows indexed by attempts. For each order, counts is a histogram indexed by successful recoveries and choices counts wins in candidate order. The displayed changes average the paired error differences against complete selection on the same 750 histories and the same fixed subgroup. The different count compares effective forecast weights across orders. Repeated draws quantify variation from the fictional recovery process only. They do not provide new independent pregnancies or establish real-world probabilities.

### Shared recovery disruptions

The shared outcome control sets the percentage of trials in which every attempted history has one common success or failure. Other trials use separate draws. This is an illustrative dependence model. The default is zero percent shared. Both orders and all budgets use the same mode and outcomes in each trial.

For a positive number of attempts, the modeled zero-recovery probability averages two cases using the shared and separate trial proportions. In the shared case it equals the failure probability for one attempt. In the separate case raise that probability to the number of attempts. With zero attempts the probability is one. Expected recoveries equal attempts times individual success probability throughout. The exported zeroProbability is a fraction, expectedRecovered is a count and each order's counts[0] is the observed number of zero-recovery trials among 256 draws. Finite counts can differ from the model probabilities.

### Splitting follow-up attempts across teams

The recovery target slider compares one through four independent teams with a fixed total attempt budget. Assign attempts evenly, giving each spare attempt to a different team. Within a team, the shared-outcome percentage selects between one outcome for all its attempts and independent outcomes per attempt. Teams draw both the mode and the outcomes independently. Empty teams recover zero histories. This hypothetical calculation assumes no coordination costs or common disruptions between teams. It leaves the single-team forecast trials unchanged.

For each team, combine the binomial recovery count distribution with the shared branch that puts all probability on zero or full recovery. Convolve the team distributions and sum the upper tail to obtain the chance of meeting the selected minimum. The selection.teams export is indexed by attempt count, then team count minus one. Each plan gives loads, probabilities by exact count and atLeast by minimum count. A target above the budget has probability zero.

For 13 attempts, 60% individual success and a 50% shared branch, splitting attempts across four teams reduces the probability of both extremes. Recovering at least five histories becomes more likely while recovering all thirteen becomes less likely. The expected total remains 7.8 under every split.

### Coordination and network outages

The second team table reserves a configurable number of attempt slots for each team after the first. Setup consumes capacity before the remaining attempts are divided evenly. Setup exceeding the budget produces an unavailable plan with null probabilities. Setup exactly equal to the budget leaves zero attempts and therefore zero recoveries with certainty.

A network outage stops every team. Otherwise the independent team calculation applies to the remaining attempts. Multiply each positive count probability by the network availability and add the outage probability to the availability-weighted probability of zero. Both controls default to zero. They apply only to this comparison and leave the forecast trials unchanged. The export includes selection.constrained indexed by budget and team count minus one, with setup cost, usable attempts, team loads, expected recoveries and count probabilities for feasible plans.

For 13 slots, 60% success, a 50% shared branch within each team, one setup slot per additional team and a 10% outage chance, two teams have the highest modeled probability of recovering at least five histories among the four splits. Four teams have the lowest probability of recovering none. These are synthetic assumptions.

### Unequal team capacity

Four attempt limits from 0 to 25 apply to the allocation search. The other tables retain their equal-split assumptions. Only teams with positive loads count toward setup. For each active team subset considered, the search uses every feasible attempt up to the remaining budget and the capacity of that subset. Adding another attempt within an active team cannot decrease the chance of meeting a minimum count under this model.

By default the teams share one success percentage. When rates match, assigning descending loads to descending limits covers every feasible load pattern up to equivalent permutations. The search compares the resulting target probabilities after network outage risk. For probabilities within 1e-14 it prefers more attempts, then the first enumerated split. Enable separate team rates to assign each team its own whole percentage between 0 and 100. When rates differ, the search enumerates labeled active subsets and feasible full-load assignments within each subset. Each team uses its own rate in both its shared and independent branches. Teams remain independent conditional on network availability. These overrides affect only the allocation search. The other comparisons keep the common rate. Disabling overrides resets all four rates to the common rate.

For limits 3, 8, 0 and 5 and fictional success rates 95%, 10%, 50% and 90%, the week-independent count model assigns 3, 3, 0 and 5 attempts respectively to reach at least five recoveries with 13 slots, one setup slot per additional team, 50% shared outcomes and 10% outage probability. No real performance data were used.

The export stores limits and capacity under selection. Index capacity by budget and targets by the positive minimum requested. Loads follow original team order. Null means the target exceeds feasible attempts. A feasible plan can still have zero success probability. The browser test compares all budgets and targets for limits 3, 8, 0 and 5 against an exhaustive enumeration of labeled assignments, including assignments with unused slots.

### When teams fall short together

The rateDrop control subtracts a whole number of percentage points from each affected team's success rate, with a floor of zero. Zero is the default. The affectedTeams control sets the maximum simultaneous count from one (default) to four. Every assignment is fixed before the affected group is known. Capacity, setup, the within-team shared outcome probability and the network outage probability stay unchanged. No probability is assigned to the identity of the affected team.

For each budget and positive target, targets gives the assignment selected at original rates. The robust entry maximizes the lowest target probability across all groups up to the selected maximum and the original rates. Ties within 1e-14 favor higher original probability, then more attempts, then enumeration order. Both entries export probability at original rates, byTeam in team order and worst. Missing capacity still gives null. The groups array lists one-based team numbers. Each plan's byGroup probabilities follow that order. At the maximum setting this covers 15 nonempty groups. Affected teams receive the same percentage-point reduction. Unused teams have no effect. The calculation assumes no reassignment after disruption.

With the unequal rates and limits above, seven slots, a target of four and a 50 percentage point drop, teams 1 and 4 receive one and five attempts under the original criterion. When only one team can fall short, the alternative gives each three attempts and has a worst-case probability of 50.51%. Allowing two simultaneous reductions changes the alternative to two and four attempts and its worst-case probability to 28.19%. One slot pays for coordination. The browser test enumerates all labeled assignments including unused capacity and independently checks the 15 disruption probabilities and optimal worst case across budgets and targets at the maximum setting.

### How team allocations affect later scan forecasts

The affected teams menu compares the two fixed assignments under the same disruption. It uses 256 paired trials with a network outage draw, one shared-mode draw per team and a common outcome per team or separate outcomes per history. Histories are ordered by descending initial discrepancy. Assign one per team in numerical order each round until all assigned attempts are used. An unsuccessful attempt consumes its slot. The modeled target probability is analytical. The count of trials meeting the target is a finite simulation.

Each trial uses the retained 225 selection histories plus successfully recovered histories to choose a correction at the displayed week. Fitted coefficients remain fixed. The displayed changes compare mean absolute reading errors with complete selection on the same 750 evaluation histories and the original subgroup. A higher recovery count need not improve that comparison. No prediction is used to direct care.

The cohort export includes recoveryData for each selection horizon. Replay with allocationImpact(result, week, budget, target, group) from joint_cohort.js. Group zero means original rates. Positive group numbers index the exported affected groups starting at one. For each candidate, base sums the retained selection errors and loss gives the individual omitted contributions in discrepancy order. Effects sum evaluation error changes for each measurement. Only selection losses determine the winning correction. A null comparison indicates insufficient capacity.

### Does assignment order affect the forecast?

Expand the order comparison for either fixed allocation. The original queue cycles through teams by number. The alternative sorts the same slots by descending original success rate before any disruption, preserving the original order for ties. Both assign histories in descending order of initial scan discrepancy. The number of slots per team and the analytical probability of meeting the recovery count target stay fixed because the model assigns success probabilities by team alone.

The replay shares outage, team and history draws between orders. Different histories can therefore be recovered, and finite trial counts can differ. The ranked result includes its queue, recovery count summary, candidate frequencies and error changes relative to complete selection. The different count records trials selecting different candidate labels. Each paired change is the ranked order's mean absolute reading error minus the original order's error, in millimetres. Its standard error describes variation over the 256 paired recovery draws conditional on the same 750 evaluation histories and fixed fits. The test compares both queues against reconstructed readings for four disruption scenarios. No ordering is applied to real assignments.

### Following one evaluation path across forecast weeks

The evaluation path slider selects a fictional pregnancy numbered 1251 through 2000 in the current batch. Changing the scored week keeps that path selected. Changing the batch or generator settings can change the underlying trajectory. These are evaluation histories, separate from the missing selection histories that the teams attempt to recover.

For each assignment and measurement, allocationImpact returns individual errors for both orders averaged over 256 recovery trials. The ranked error minus the round-robin error gives the signed change in millimetres. The sensitivity summary counts changes within one billionth of a millimetre of zero as ties for numerical comparison. It reports the minimum and maximum signed changes. This tolerance has no clinical interpretation. Each cohort mean must reconcile with the mean of its individual changes.

The cohort download stores evaluation path numbers, estimated starting errors and later reading residuals under each horizon's recoveryData.evaluation. Replay uses these values after choosing corrections. They do not enter fitting, selection or assignment. The browser test reconstructs all individual errors at week 26 across four disruption scenarios and checks that the path selector persists across weeks and clears its display when the target is infeasible.

### Follow one fictional pregnancy

After running 2,000 paths, choose an evaluation path (1251 through 2000) and measurement. The chart and expandable table follow that same simulated history across forecast weeks, even with zero allocation budget. The default forecast uses the first follow-up scan. Choose **Forecast after week** to recompute remaining visits using all three readings at each follow-up through that week, including the gold readings from the second error pattern. The revised table preserves the original mean for comparison. Switching back restores the original forecast. The original cohort benchmarks stay frozen at the first follow-up.

### Compare a single visit under a fictional budget

After running the study, choose a forecast week and target measurement. Under **Visit budget**, change the three individual costs, shared setup cost and budget. A nonempty combination incurs setup once. No new readings costs zero and advances the model using earlier history alone. Earlier observations stay fixed and their costs are excluded. Costs are whole fictional units from 0 to 10, and the budget ranges from 0 to 40. The defaults are one per reading, zero setup and a budget of two.

### Cumulative budget across visits

The **Budget across all follow-ups** control sets a total of 0 to 240 fictional units (default six) alongside the existing per-visit cap. The schedule begins after the anchor and ends with the last visit that can forecast a subsequent scan. The final target reading is excluded. Each nonempty visit pays setup once. Earlier missing measurements remain missing throughout the replay.

Planning starts with no follow-ups. At each iteration it considers adding one or more readings at any one visit, keeping existing readings and both spending limits. The objective is the average width in millimetres of the model's middle 80% next-reading intervals over visits and measurements. The largest reduction per additional unit wins. Free improvements take priority, then larger reductions break rate ties. The search stops when no affordable addition reduces width by more than 0.0000000001 millimetres. This greedy procedure can miss the best schedule. It assumes independent reading errors and uses no measured values, simulated outcomes or stress penalties to choose the schedule.

The export's `sequence` contains the schedule, remaining units, model widths and next-visit mean absolute size errors on the 375 test paths. Gains compare against retaining the anchor alone, using simulated readings under the second error pattern. A narrower interval can accompany worse prediction. The controls for a single issue week and target measurement leave this whole schedule unchanged. The anchor, final evaluation and earlier completed care have no modeled price.

### Exhaustive schedule comparison

The second schedule minimizes the same average predicted next-reading interval width by enumerating every affordable combination of visits. The search reconstructs the joint covariance of readings from the model's unobserved states and single-reading regression slopes. It conditions that covariance on the selected readings in chronological order. Each next visit is scored before its readings enter the model. Width ties within 0.0000000001 millimetres favor lower spending, then the first schedule in ascending mask order. The winning schedule is replayed through the original forecast model. A width mismatch above 0.0000001 millimetres stops the comparison.

In the export, `sequence.evaluated` counts feasible schedules, `sequence.optimal` contains the minimum-width plan and `sequence.widthGap` is greedy width minus replayed optimal width in millimetres. Both plans are scored on the same test histories. The search uses no test outcomes. Optimality is limited to the stated discrete options, budget constraints and model objective.

With the first batch from `visit_penalty_study.js`, a ten-unit total and six-unit visit cap allow 111 schedules. The greedy and exhaustive widths are 22.5359 and 21.8401 millimetres respectively. At nine units, predicted width also falls but mean absolute size error rises from 6.2449 to 6.2990 millimetres. Narrower intervals do not guarantee smaller errors.

### Selecting a schedule by forecast error

The third table in the cumulative budget panel scores all feasible schedules on paths 1251 through 1625. For each visit, it updates the predicted means using only scheduled readings available by that week. It minimizes the mean absolute error against next-visit simulated underlying sizes, weighting each measurement, visit and selection history equally. The width search and error search share the same enumeration and tie rule. The selected schedule is replayed with the original forecast model. The export stores it in `sequence.accuracy`, with `selectionError` in millimetres. Each schedule's per-measurement `error` is computed separately on paths 1626 through 2000. The accuracy objective requires synthetic underlying sizes and ignores the stress penalty controls.

Run `node sequence_accuracy_study.js` to compare the two searches on blocks 77 and 78. Each of ten batches evaluates 111 schedules at a ten-unit total and six-unit visit cap. Accuracy selection improved test error in one batch, worsened it in four and tied in five within 0.0000000001 millimetres. Across batches, average test error was 6.3597 millimetres for accuracy selection and 6.3276 for width selection. These blocks have now been examined. Neither objective guarantees a better forecast on new histories.

### Independent schedule check

After both searches, compare the two fixed schedules on paths 1001–1250. These paths also appear in a separate recovery experiment. They are excluded from schedule selection (1251–1625) and final testing (1626–2000). The export includes their generated readings and sizes in `sequenceValidation`. For each validation history, average absolute errors over all next-visit sizes, then subtract accuracy-schedule error from width-schedule error. The estimated standard error is the sample standard deviation of the 250 paired differences divided by the square root of 250.

The exploratory rule switches to accuracy selection when the average gain exceeds one paired standard error plus 0.0000000001 millimetres. Otherwise it retains the width schedule, including exact ties. This threshold carries no confidence guarantee. The export records the validation errors, gain, standard error and choice in `sequence.gate`. The choice names the existing `accuracy` or `optimal` schedule.

Run `node sequence_accuracy_study.js --validate` for blocks 79 and 80. At ten units the rule switched once in ten batches. Mean test error was 6.2664 millimetres for the rule, 6.2722 for width selection and 6.2835 for direct accuracy selection. The small difference comes from a single switch and does not establish reliable improvement. These batches have now been examined.

### Disruptions after schedule selection

Under **What if a visit is missed?**, each row uses the same selected schedule and 375 test paths. A missed visit cancels only the readings at the onset week, before setup or measurement costs. The fixed comparison leaves later visits unchanged and retains unused resources. The noise scenario changes the reading error standard deviation from the onset week through all remaining visits using the budget stress noise setting. It rescales the same simulated reading residuals around their underlying sizes. Growth, forecast assumptions and earlier readings remain unchanged. The combined case applies both changes. If there were no planned readings that week, the missed visit alone has no effect.

The export stores `sequence.disruptions` with mean absolute size errors for each target week and for the whole sequence in millimetres. Expand the row to see when errors change. The forecast targeting the onset week was issued earlier and is unaffected. The cost columns assume cancellation. The noise-only case retains the selected schedule's original cost.

For the first batch in `visit_penalty_study.js` with ten total units, increasing noise from three to seven millimetres and missing week 26 raises mean absolute size error from 6.1222 to 7.4488 millimetres. Week 30 alone is the most costly missed visit in terms of prediction error in that example. These are retrospective synthetic comparisons and cannot establish which visits are medically necessary.

### Replanning after a cancellation

The recovery table considers each planned follow-up as a separate possible cancellation. The exhaustive search retains the minimum-width continuation for every sequence of earlier decisions ending with no readings. After cancellation, the planner uses the continuation matching all completed visits and an empty canceled visit. It can change later measurements within the remaining total and per-visit budgets. No resources are charged for the missed visit. A week without planned readings triggers no changes. The model assumes a single cancellation and uses the original noise assumption to plan.

The export records `recovery` under each disruption, including the full schedule and rolling balance. The two gains compare against cancellation without replanning, with and without the changed reading noise. The same 375 test histories and unchanged simulated growth are used for both plans. A change in later readings cannot affect forecasts issued before those readings. The table averages across all forecast weeks, including unchanged weeks. Predicted interval width and test accuracy can move in opposite directions.

For the ten-unit example, canceling week 30 and replanning retains the week 26 head measurement, uses head and abdominal measurements at week 34 and leaves one unit. Mean absolute size error falls by 0.5329 millimetres under the original noise and 0.5304 millimetres with increased noise. The week 34 cancellation leaves no later opportunity to reallocate.

### Repeated disruptions and temporary capacity

Under **Repeated disruptions**, choose Normal, Closed or a temporary spending limit for each visit. The export stores changes as `inputs.visitCaps` in chronological order. A missing array or a null entry retains the normal limit. A value of −1 closes the visit even for free readings. Whole numbers from 0 through 40 cap that visit without increasing the usual limit. The original total budget still applies.

The planner starts from the schedule chosen by the independent check. At each visit it learns only the current limit. If planned readings still fit, it keeps them. Otherwise it searches all feasible continuations with the completed history fixed, including alternative readings at the current visit. It assumes normal capacity later and minimizes predicted interval width. Earlier spending cannot be reclaimed. This replay uses the original noise setting. It models a sequence of temporary limits, without permanent capacity changes.

The export's `sequence.repeated.decisions` records the expected combination and the schedule after each decision. The `adaptive` schedule is compared with `unchanged`, which drops the entire original combination when it cannot fit and never reallocates resources. Positive gain means lower average absolute size error on the same 375 test histories. Spending can differ between strategies.

In the first ten-unit example, close week 26 and limit week 30 to four units. Replanning spends ten units versus seven and reduces average error by 0.3222 millimetres. Closing week 34 as well leaves earlier decisions intact. Both strategies then spend four units with identical errors.

### Shared hospital capacity across fictional pregnancies

After running the cohort, adjust **Slots per visit week** from 0 to 375 (default 250). The 375 test paths share one synthetic hospital. Their first follow-ups coincide by default. Each starts with the schedule selected by the independent check. Temporary visit limits apply before each request. Each nonempty combination consumes one slot even if its resource cost is zero. Hospital slots expire after each week. Each pregnancy retains its individual budget. Both allocation orders also start with the same hospital-wide budget, whose unused units carry forward.

Compare a fixed ascending path order with a rule giving priority to paths with more previous slot denials. Equal counts rotate from the path after the last one served. A denied request incurs no charge. The planner fixes the missed visit at zero readings and searches the feasible remaining schedule for that path. Either order can change future demand. A closed visit is excluded before queuing and does not count as a slot denial. Neither rule uses measured values or clinical urgency.

Set **Hospital budget across all weeks** to a whole number from zero to 90,000 fictional units and leave the field to apply it. The default of 90,000 covers the maximum 240 units for each of 375 paths. The setting is exported as `inputs.hospitalBudget` when changed. The scheduler checks the entire requested combination against both the remaining balance and this week's slots. An unaffordable request releases its slot for later affordable requests. No units are charged for denials. Free requests still need a slot. A denial records whether slots, budget or both were binding at that moment. Rotation advances from the last actual service.

With a ten-unit individual budget, 250 slots per week, the first study batch and a hospital cap of 2,500 units, fixed order completes 750 visits and leaves 125 requesting paths unserved. Prior misses first completes 583 visits, serves every requesting path at least once and spends 2,498 units. The final two units cannot cover another requested combination. Mean errors are 7.1739 and 6.9073 millimetres respectively. Equal limits need not produce equal expenditure.

The export stores both orders in `sequence.hospital`, including weekly requests, slots served, denials and spending, and each path's requests, performed measurements, costs and forecast errors. The summary counts paths with at least two denials and requesting paths never served. Errors use each path's own simulated readings, averaging absolute size error equally over the three measurements, forecast weeks and test histories.

With the first batch from `visit_penalty_study.js`, a ten-unit total, a six-unit visit cap, the default hospital budget and 250 slots per week, both orders serve 750 requests over three active weeks. Fixed order leaves 125 requesting paths never served and spends 2,500 units. Prior misses first leaves none unserved and spends 3,250 units. Mean errors are 7.1739 and 6.5158 millimetres respectively. This example does not compare the policies under equal total hospital expenditure. This example uses aligned arrivals. The simulation has no clinical triage model.

### Staggered follow-ups on the hospital calendar

Set **First follow-up window in weeks** from 1 to 26. Hospital week 1 is the earliest first follow-up. For test path index i from 0 through 374, multiply i by 137, take the remainder after division by 375, multiply by the window length, divide by 375 and round down. This gives the starting offset in weeks. The deterministic distribution keeps arrivals per starting week within one of each other. It is an illustrative assumption, not an estimate of local demand. Later appointments retain their original gestational spacing.

Each hospital week pools requests from every gestational stage due that week. The queue order, shared balance and prior denials carry forward. Slots reset once per hospital week. Temporary capacity controls still apply by gestational week. The export records each path's `calendarWeeks` and each round's `calendarWeek` and `groups`. A group's `due` includes paths with no planned readings. The round's legacy `week` field is the gestational week for a single group and null for mixed groups. Hospital weeks without scheduled visits are omitted. A wider arrival window can add service weeks and therefore increase total available slots.

For the first study batch, set a ten-unit individual total, six-unit visit cap, 2,500 hospital units, 65 weekly slots and six arrival weeks. In hospital week 9, the prior-misses order serves 34 of 63 requests at gestational week 26 and 31 of 63 at week 30. Both groups share one pool of 65 slots.

### Temporary hospital slot changes

Expand **Change slots by hospital week**. A blank field uses the usual slot count. Enter a whole number from 0 through 375 and leave the field to apply a weekly replacement. Zero closes the hospital to simulated appointments for that week. Larger values can represent temporary extra capacity. **Restore usual capacity** clears all overrides. Changes apply by hospital calendar week to both allocation orders across all gestational groups. Earlier decisions use only earlier capacity. A hospital closure counts as a slot denial for each submitted request, whereas a gestational visit closure prevents a request from entering the queue.

The export records edited limits in `inputs.weeklySlots` using one-based hospital week numbers. The calendar tables report available and unused slots in each round. Unused slots expire. Overrides outside the current arrival window remain labeled inactive until those calendar weeks have visits again or the overrides are cleared. Starting a new run resets them.

In the six-week arrival example, replace 65 usual slots with 20, 0 and 95 in hospital weeks 7, 8 and 9. Both orders serve 20 of 63, 0 of 62 and 95 of 126 requests respectively. Week 10 returns to 65 slots. Both orders eventually spend 2,500 fictional units. These capacity values are direct scenario inputs. No staff-to-slot conversion or real hospital throughput has been validated.

### Deriving hospital capacity from operating resources

Enable **Limit slots by operators, scanners and opening time** to add an operating constraint. It defaults to off. The usual settings apply to all hospital weeks. In the temporary changes table, edit just the fields that differ, then leave the field to apply. Clear a weekly value to inherit the usual one. The export stores enabled settings in `inputs.operatingResources` under `usual` and `weeks`. Each allocation round records its effective settings and limiting resources.

The model assumes an operator and a working scanner are simultaneously available for every full appointment. Concurrent pairs equal the smaller of on-duty operators and working scanners. Divide daily opening minutes by appointment minutes including turnover and round down before multiplying by pairs and open days. Partial appointments cannot carry into another day. The manual weekly limit caps the resulting slots. The limiting column reports the smaller resource count, a tied count, opening time when no session fits, or a binding manual limit. The spending cap is checked separately when allocating requests.

For example, two operators, two scanners, five eight-hour days and 30-minute appointments yield 160 potential slots. A manual limit of 65 permits 65. One scanner and four-hour days permit 40. Restoring two scanners and eight hours but changing to 70-minute appointments permits 60. These are fictional assumptions. The example uses the default full-day shifts with no break or extra measurement time.

### Shift calendars and appointment lengths

With operating limits enabled, each numbered pair reserves one operator and one scanner for its entire shift. Odd pairs start at opening. Even pairs start after the specified delay. Each shift ends at the earlier of closing and the shift length measured from its own start. A break splits the available working minutes evenly, with any odd minute after the break. A break covering the entire shift leaves no availability. Settings apply to each open day and can be overridden by hospital week.

The appointment length equals base minutes including turnover plus extra minutes for each measurement after the first. The scheduler takes the earliest remaining uninterrupted time that fits, breaking ties by pair number. A request that cannot fit leaves its time available for shorter requests. The algorithm does not rearrange earlier bookings. Base slots assume single measurements. Unused count is the base count minus completed bookings, so it can overstate remaining usable time. **No time fit** counts denials with base slots remaining but no suitable window. These denials are already included in the slot or combined denial counts.

Expand each order's booking table for day, pair, start and end in minutes after opening, path number and gestational week. The same records appear under each round's `bookings` in the export. With operating limits off the simulator allocates counts only. Previous operating configurations default to a 1,440-minute shift clipped to closing and zero stagger, break and extra minutes.

For the six-week arrival example, use 65 slots, 2,500 hospital units, two pairs, five eight-hour days, 360-minute shifts, 180-minute stagger, a 30-minute break and 30 base minutes plus 45 per additional measurement. With no weekly overrides, prior misses first fills 50 appointments in hospital week 13, including 30 longer appointments. This illustrative model keeps pairs fixed within each week and excludes room changes, staff handoffs and late arrivals.

### Compare appointment placement

When operating limits are enabled, **Appointment placement** compares the original earliest available start with the shortest remaining uninterrupted window that fits each request. Equal lengths favor earlier days, earlier starts and then lower pair numbers. Each strategy keeps previously booked times fixed. Both queue rules run separately under identical initial capacity and budgets. A denial can affect later scheduling, so subsequent requests can differ. Neither placement rule establishes global optimality.

The export adds `hospital.tightest` within `sequence`, including both allocation orders and their bookings. Each round records `shortMinutes`, the sum of unused minutes in working windows shorter than a base appointment. These are paired operator and scanner minutes, counted once per pair. The measure excludes larger gaps and does not imply that saved minutes can be combined across days or pairs.

Run `node placement_study.js` to reproduce 48 comparisons on one synthetic cohort. The initial 24 combinations (start delays 0, 90 and 180 minutes) all tied on completed appointments. The exploratory extension added delays of 240, 300 and 360 minutes. Only the 360-minute delay with 15 extra minutes per additional measurement and priority for prior misses changed throughput. Smallest fit served 677 versus 675 requests, with 25 requesting paths never served under both rules. The selected example provides no general performance guarantee.

### Rearranging provisional bookings

With resource calendars enabled, each queue order also tries a provisional schedule. If an affordable request has no suitable opening below the weekly visit limit, rebuild that week from the longest appointment down, breaking ties by acceptance order and choosing the smallest fitting opening. Keep the revision only when all earlier bookings and the new request fit. Failure leaves the earlier calendar untouched. This heuristic can miss feasible schedules. It assumes every appointment can move within the week before confirmation.

The exported sequence.hospital.repacked rounds record each admission and each move as day, operator and scanner pair number, and minutes from opening. Repeated moves count separately. The original schedules remain available. A local admission can change later access as the shared budget runs down.

In the same 48 comparisons above, only the 360-minute delay, 15-minute increment, prior-misses-first case triggered a revision. It moved 33 bookings to admit one request. Over the full run, visits fell from 677 to 676, requesting paths never served fell from 25 to 24, and spending increased from 2498 to 2500 fictional units. These are different objectives. No clinical benefit or real-world cost is established.

The study also checks alternatives at the moment of revision. Keeping identical time slots for bookings of matching length reduces the required moves to three for that placement. A separate one-move search finds a different placement in calendar week 14. Moving fictional path 1966 from day 4, pair 2, minutes 435–465 to day 1, pair 1, minutes 135–165 opens minutes 435–480 for path 1687 on the original pair. This assumes the whole week remains provisional. The dashboard now replays this alternative independently under sequence.hospital.single. Each admission can move at most one earlier booking. Search in acceptance order for a booking immediately before a free interval, then move it to the smallest other opening that fits. Leave the schedule unchanged if no such move works.

Full replay also moved path 1969 to accommodate path 1694. The two moves yielded the same exported case records as the 33-move strategy. All 48 comparisons matched on case records across these two strategies, with no revisions in 47 comparisons. Calendar times can differ. This narrow sample cannot establish equivalence on other workloads. Run `node placement_study.js` and inspect sameCases, changes and single for the full replay, and singleMoves for the isolated first move.

### Access across different workloads

Run `node workload_study.js` to compare five synthetic batches from block 1, three arrival periods, two shared budgets, four shift and measurement configurations and two queue orders. Each row includes the inputs for replay with `jointCohort(row.config)`. Comparisons share simulated paths and are dependent. Path numbers only identify a fictional history within its own batch.

The dashboard and exported sequence.hospital.accessChanges compare one move per admission against longest-first rearrangement within each queue order. Gained and lost lists identify paths crossing between zero and at least one completed visit. Changed paths have a different set of measurements in at least one week. Moving an appointment within a week alone does not count.

Of 240 paired comparisons, 30 involved moves. All 30 used fewer moves under the single-move rule and changed measurement histories. Six reached fewer paths, all under fixed order. None reached more. In one workload 336 paths received visits versus 341 with longest-first rearrangement. These results depend on fictional scheduling assumptions. They establish no clinical preference.

### Preserving appointment times during rearrangement

The dashboard compares longest-first rearrangement with a variant exported under sequence.hospital.retained. After each successful rearrangement, reserve every exact day, operator and scanner pair, start and end that still fits its previous occupant. Assign the remaining appointments to slots of identical duration. This preserves the free intervals for later arrivals. When capabilities differ, matching also requires identical eligible pair groups. This conservative rule may miss other valid exchanges. Later revisions can move a booking again. The original policy remains available.

Run `node workload_study.js 1` and `node workload_study.js 2`. Each block uses five synthetic batches and 240 comparisons, including 30 with moves. Matching reduced moves from 2,225 to 1,335 in block 1 and from 1,970 to 1,210 in block 2. These sums count repeated moves across alternative scenarios. The study compares case records, admitted paths, durations and occupied slots against longest-first scheduling. For revised weeks it reverses move records and checks calendar feasibility and the placement of ordinary admissions. These checks cover the simulated calendars only.

### Operator and scanner capabilities

Under operating resources, oddSkills and evenSkills apply to odd and even pair numbers. These dimensionless codes sum the supported measurements (head 1, abdomen 2, femur 4). Zero disables a group and the default 7 supports all. Weekly overrides replace each supplied code for that week only. A single pair must cover the full requested set. These fictional group limits apply alongside individual profiles. No staff credentials or equipment capabilities are verified against real sources. Base slots remain a time ceiling. No compatible time includes both inadequate time and missing capabilities.

Run `node workload_study.js 1 restricted` and `node workload_study.js 2 restricted`. Odd pairs support all measurements. Even pairs support head only in odd batches and head plus abdomen in even batches. Across 480 paired comparisons, 103 involved moves. Matching retained every longest-first case record and reduced moves from 6,257 to 3,585. Separately, limiting each admission to one move changed who received visits in 26 comparisons. In three of those, total reach stayed constant despite changes in individual access. The study checks every final booking across five strategies and both queue orders against the configured capabilities.

### Individual profiles and weekly assignments

The operatorSkills and scannerSkills lists use the same dimensionless measurement codes as the group controls. Enter comma-separated integers from 0 through 7 in resource number order, up to 375 entries. By default pair 1 uses operator 1 and scanner 1. Each requested measurement must be supported by both individual profiles and the group. A weekly list replaces its usual list for that week only. Blank weekly fields inherit the usual list. Missing positions allow all measurements, so use explicit zeros to disable unavailable resources. Pairings stay fixed within a week.

Use operatorOrder and scannerOrder to assign resources to pair positions. Each list starts with distinct resource numbers from 1 through 375. The simulator skips numbers above the active count and appends unlisted active resources in ascending order. For example, scanner order 2, 1 exchanges the first two scanners when both are active. Weekly overrides replace the corresponding usual list. Pair shifts and odd or even group restrictions remain attached to positions. The appointment table shows the assigned operator and scanner. Exported rounds resolve the orders under resources, with natural order when absent.

Run `node outage_study.js` to reproduce a manual reassignment during weeks 5 and 6. Operator 1 and scanner 2 are unavailable, so the default pairing leaves no usable combination. Exchanging scanners pairs operator 2 with scanner 1. Across five synthetic batches from block 2, two queue orders and two budgets, the matched schedules served 125 visits during the outage with the exchange. Full-run gains ranged from 66 to 125 visits. With 1,800 fictional units and priority for prior misses, 56 paths gained access and three lost it in each batch. These scenarios share scheduling assumptions and repeated results. The model does not account for reassignment costs or credential checks.

Run `node workload_study.js 1 profiles` and `node workload_study.js 2 profiles`. Each scenario uses three open days, operator codes 7, 3, 6 and scanner codes 7, 5, 7. The effective pair codes are 7, 1, 6. Across 480 paired comparisons, retaining compatible slots reduced repeated moves from 88,905 to 20,778 while preserving the longest-first case records. This measures rearrangements across alternative synthetic workloads. It does not measure actual hospital disruption. The study checks final bookings and reverses revised schedules to check intermediate assignments.

### First visits and later congestion

With calendars enabled, sequence.hospital.firstAccess runs both queue orders with the same matching and budget rules. Each week, requests from paths with no earlier completed visit precede repeat requests. Prior completions count even when free. Queue order breaks ties within each group. The dashboard compares each result to its matched counterpart. This experimental rule uses past access only. It has no clinical urgency information.

The outage study also compares a retrospective transfer of seven manual slots from week 1 to week 10. Both experiments start with the scanner swap. In the first batch with 1,800 units and prior misses first, the transfer restored access for three paths and displaced two others. First-visit priority gained 51 paths, lost none and served ten additional visits at unchanged spending. However, 44 paths received fewer visits. Across all 20 outage comparisons, everyone reached by either original or swapped scheduling retained at least one visit under first-visit priority. The output field missedUnion lists exceptions to that check. This result does not establish equivalent follow-up or generalize beyond the simulated workloads.

### Second-visit coverage

With calendars enabled, sequence.hospital.followUp ranks requests by zero, one, or at least two previous completed visits. The existing queue breaks ties. Each completion counts once regardless of price or number of measurements. The dashboard compares both orders against first-visit priority. Each run exports coverageChanges with fictional path numbers. The lists gained and lost track crossing two visits. The firstGained, firstLost, thirdGained and thirdLost lists track the other two thresholds. No time interval or clinical urgency is inferred from these counts.

Run `node outage_study.js` for the 20 outage comparisons. No path lost first-visit access. Under fixed order, one or two paths per run gained a second visit. Some paths lost a third visit.

Run `node workload_study.js 1 profiles` and `node workload_study.js 2 profiles` for 480 comparisons with three equipment profiles. Second-visit totals increased in 216 comparisons and tied in the others. Individual paths lost a second visit in 81 comparisons and lost all access in nine. Weekly ordering cannot guarantee access across the entire schedule. Mean absolute forecast error increased in 105 comparisons and decreased in 165. These dependent simulations provide no basis for clinical prioritization. The alternative remains a comparison only.

### Checking coverage across the full calendar

For each queue order, sequence.hospital.coveragePlan selects between two already simulated schedules. Its selected field names firstAccess or followUp under sequence.hospital. The latter qualifies only when at least one path gains a first or second visit and every previously covered path keeps each of its first two visits by the original hospital week. The delayed list records later visits with both weeks. Missing visits appear in followUp coverageChanges. The selection uses the complete fictional schedule. It does not use realized forecast errors. It cannot guarantee measurement content, within-week timing, later visits or performance during live care.

The two profile workload runs above independently reconstruct coverage from bookings at every week. Of 480 comparisons, 153 selected followUp and 327 kept firstAccess. All 153 selected alternatives gained second visits and lost third visits for some paths. Summing across repeated scenarios gives 2,259 second visits gained, 4,221 third visits lost and 477 third visits gained. These are threshold crossings across scenarios, not distinct people. Mean absolute forecast error fell in 103 selected scenarios and rose in 50. Protecting the first two visits is an exploratory scheduling objective and leaves substantial tradeoffs.

### Contribution of each scheduled measurement

In the hospital dashboard, expand a measurement history to inspect the contribution of each reading. Each code records the measurements performed at one visit opportunity. Weekly codes start at the update week. A history is shared by paths with identical measurement schedules because the model's interval widths depend on which readings are present, independently of their values.

The export sequence.hospital.measurementHistories uses comma-separated codes as keys. Its widths array lists predicted reading interval widths in millimetres in forecast-week order, with head, abdomen and femur at each week. Each omissions entry removes exactly one reading while leaving every other reading scheduled. The increase array subtracts the original widths from the recalculated widths. The meanLater field averages those differences over all three measurements strictly after the omitted reading. Contributions overlap. They cannot be summed to predict the effect of removing multiple readings. This calculation holds later bookings fixed and does not reallocate saved resources.

The wider and narrower path lists in coveragePlan compare second-visit priority against first-visit priority before selection. A path can enter both lists if changes differ across metrics or weeks. Differences of at most one billionth of a millimetre are ignored. In the two profile runs above, all 153 selected alternatives widened at least one forecast interval and narrowed at least one. This is model uncertainty under fictional assumptions. Forecast accuracy, clinical importance and diagnostic value are separate questions.

### Extra readings using residual capacity

The offline comparison sequence.hospital.additions starts with each firstAccess schedule. Its chosen entries describe proposed changes to existing bookings. The original calendar stays available. Each addition preserves the assigned pair, day, start and all original readings. An extension must fit before the next booking, break or close. The pair must support the expanded set. The simulation enforces visit costs, limits at each gestational visit, individual sequence budgets and the hospital budget.

For each candidate, gain is the decrease in average predicted interval width in millimetres across the path's entire forecast grid. The comparison rejects any interval widening above one billionth of a millimetre. It greedily ranks free additions first and others by gain per fictional unit. At most one addition per path avoids combining overlapping estimates. This is a heuristic using the full calendar. No clinical benefit or optimal allocation is established.

Run `node workload_study.js 1 profiles` and `node workload_study.js 2 profiles`. Of 480 comparisons, 117 had additions. The study checks time, capabilities, budgets and forecast widths, then replays the simulated readings after selection. Among 1,512 additions across repeated scenarios, mean absolute error against underlying simulated sizes fell for 1,040 and rose for 472. Each realized entry is the signed change in that path's mean absolute error in millimetres, aligned with the chosen list. These observations are dependent and measure a different outcome from predicted interval width.

### Calibration when simulated reading noise changes

Run `node calibration_study.js` to replay ten batches at seven noise levels. Four example levels appear below. The dashboard and sequence.calibration use the fixed greedy schedule. The first scan stays unchanged. For later measurements, scale each simulated reading error by the ratio of changed to original standard deviation. Keep underlying sizes, temporal error correlation and model assumptions fixed. A prediction only uses readings scheduled before its target. The target is the next noisy reading.

For each measurement and forecast week, fit the radius as the 151st smallest absolute forecast residual on paths 1626 through 1812. Evaluate the resulting symmetric interval on paths 1813 through 2000. The original model uses its nominal 80% interval. The old fit uses original residuals. The new fit requires examples under the changed noise level. These are retrospective comparisons, with no live drift detection. The score in millimetres is interval width plus ten times the distance outside the interval, averaged over predictions. Lower scores are better. Repeated observations within each path and repeated scenarios are dependent. Average coverage does not establish individual or simultaneous coverage.

| Later noise standard deviation in millimetres | Model coverage | Old fit coverage | New fit coverage | New fit mean width in millimetres |
|---|---|---|---|---|
| 1 | 85.24% | 85.20% | 80.02% | 20.33 |
| 3 | 79.95% | 79.71% | 79.71% | 22.55 |
| 7 | 62.93% | 63.01% | 79.19% | 30.66 |
| 10 | 52.34% | 52.15% | 79.42% | 38.60 |

At unchanged noise the model scored 30.86 versus 30.98 after refitting. At 10 millimetres the model scored 64.25 versus 53.58 after refitting. The refit only changes interval widths. It leaves the forecast centres and booking decisions untouched.

### Monitoring coverage without a change label

The separate sequence.calibration.monitor replay uses the original fitted radii and the 188 evaluation histories in path order. The first 64 retain their original readings. For the last 124, the first scan remains unchanged and later simulated errors use the configured noise level. The detector sees only absolute forecast errors for completed fictional histories. It assumes a complete panel of subsequent readings for scoring, including measurements outside the greedy plan. This simulation does not ingest hospital data or detect changes within an ongoing pregnancy.

After each completed history, compute the fraction of readings inside the original fitted intervals over the latest 32 histories. The first value below 68% triggers an alert. Beginning with the next history, use the 27th smallest absolute residual among the preceding 32 histories for each forecast week and measurement. The alert stays active. These exploratory settings target falling coverage only. They do not identify the cause of a change. Delays count completed histories rather than weeks.

Run `node calibration_study.js` and inspect detection. The table averages the final 124 histories including any delay. The starting noise standard deviation was 3 millimetres. Scores are in millimetres, with lower values preferred.

| Later noise in millimetres | Alerts in ten batches | Frozen coverage | Adaptive coverage | Frozen score | Adaptive score |
|---|---|---|---|---|---|
| 1 | 0 | 85.15% | 85.15% | 28.36 | 28.36 |
| 3 | 0 | 79.60% | 79.60% | 31.00 | 31.00 |
| 4 | 2 | 75.24% | 76.20% | 33.61 | 33.70 |
| 5 | 8 | 70.91% | 76.36% | 37.13 | 37.03 |
| 6 | 10 | 66.64% | 77.53% | 41.45 | 40.41 |
| 7 | 10 | 62.73% | 77.84% | 46.45 | 44.04 |
| 10 | 10 | 52.10% | 77.55% | 64.83 | 55.94 |

The 4 millimetre shift illustrates missed changes and slightly worse average scores despite higher coverage. No false alerts occurred in the ten unchanged runs. The short replay and shared random draws do not establish a long-run false alarm rate.

### Monitoring delayed and incomplete reports

The delayed replay in sequence.calibration.monitor.delayed starts eight fictional histories each calendar week. The first 64 use original noise. Later entrants use the changed noise level for scans after their first scan. Only the monitoring copies of outcomes are delayed or missing. Predictor inputs still arrive on schedule. This distinction isolates feedback delay. The separate input replay below changes predictor inputs.

Using zero-based evaluation history index i and forecast component index k, omit reports when (7i + 3k) is divisible by five. Other reports arrive zero through three weeks after their target week, using the remainder of (3i + k) divided by four. Forecasts are frozen before any reports from the same calendar week arrive. Process ties by issue week, history and component. The first calendar week ending below 68% coverage across the last 128 returned reports triggers an alert. Subsequent forecasts use the 27th smallest absolute error from the last 32 available reports for that measurement and forecast week, retaining the original fit until 32 are available. The alert does not reset. The timeline counts refitted forecasts among returned reports only.

Run `node calibration_study.js` and inspect delayed. Each replay received 1,804 reports and omitted 452. Scores cover 1,190 returned reports from later entrants, including forecasts issued before detection. One of ten unchanged runs triggered a false alert. The first changed report arrived in replay week 13. With later noise standard deviation of 10 millimetres, alerts came two to eight weeks later. Mean coverage rose from 52.08% to 65.54%, below the 80% target. At 5 millimetres coverage rose from 70.97% to 74.07% while mean interval score worsened from 37.10 to 37.15 millimetres. These are dependent synthetic replays with deterministic omissions. They do not establish reliability on hospital data.

### Missing and late inputs to developmental forecasts

The dashboard and sequence.calibration.inputReplay compare the same fixed greedy plan on 188 fictional histories. The timely scenario receives all scheduled measurements. The discard scenario only uses readings delivered at collection. The delayed scenario uses each reading at its original collection week once it becomes available, recomputing the next prediction without altering earlier forecasts. The starting anchor always remains available. For all 188 paths, simulated noise changes after the first scan. This experiment does not feed the separate monitoring replay.

Using zero-based evaluation index i, scheduled visit t and measurement d (head 0, abdomen 1, femur 2), set k = 3t + d. If 7i + 3k is divisible by five the reading never arrives. Otherwise the delay in weeks is the remainder of (3i + k) divided by four. Inputs arriving at the issue week are available. The export records available weeks, codes used, predicted means and interval widths for each delayed forecast. Complete simulated outcomes remain available for scoring only. Score size error against latent sizes and coverage against noisy readings.

Run `node calibration_study.js` and inspect inputResults. The study varies noise across ten shared batches. It also perturbs a late reading and checks that predictions before its arrival stay identical while later predictions change. Example mean absolute size errors in millimetres follow.

| Noise standard deviation in millimetres | All timely | Discard late | Use when available | Delayed coverage |
|---|---|---|---|---|
| 3 | 6.494 | 8.844 | 7.840 | 79.53% |
| 7 | 7.504 | 9.167 | 8.468 | 66.47% |
| 10 | 8.553 | 9.512 | 9.150 | 57.27% |

The predictor retains its original noise assumption. The deterministic omissions and delays are illustrative and do not model actual hospital reporting patterns.

### Feedback from scheduled readings

The delayed-input replay now exports feedback and adaptiveWidths. Eight paths enter each replay week. Only returned scheduled readings with an earlier forecast enter the monitor. Forecasts use available scan inputs at issue time, but interval adjustments use feedback through the preceding week only. At the end of each week, reports enter in path, visit and measurement order. The first week with coverage below 68% over the latest 128 reports activates feedback for subsequent weeks. With fewer than 128 reports the monitor reports insufficient evidence.

Divide each absolute reading error by the original predicted half-width. For each measurement separately, pool the last 32 returned ratios across forecast weeks. Once active and supplied with 32 ratios, multiply each new interval width by the larger of one and the 27th smallest ratio. Otherwise retain its original width. This experimental rule can only widen intervals. Centres and appointments are unchanged. An alert indicates undercoverage in this sample and does not establish its cause.

Run `node calibration_study.js` and inspect feedbackResults. Coverage and interval scores use all simulated outcomes, including unreturned results held back from the monitor. The study changes one missing result and verifies that retrospective scoring changes while forecasts and monitoring remain identical. A zero-budget scenario verifies the no-report fallback.

| Noise standard deviation in millimetres | Alerts in ten runs | Original coverage | With feedback | Original score in millimetres | Feedback score in millimetres |
|---|---|---|---|---|---|
| 3 | 2 | 79.53% | 80.00% | 36.58 | 36.70 |
| 5 | 3 | 73.33% | 74.17% | 41.28 | 41.43 |
| 7 | 8 | 66.47% | 69.41% | 48.45 | 48.44 |
| 10 | 10 | 57.27% | 63.95% | 63.09 | 61.48 |

Higher coverage alone cannot establish improvement because widening is one-sided. Performance depends on which measurements are scheduled and returned. This experiment provides no individual coverage guarantee.

### Estimating measurement noise from earlier reports

The delayed-input replay includes a separate model comparison. It recalculates forecast centres and intervals using a common reading error standard deviation for the available scan history. Candidate values in millimetres are the configured assumption followed by 1, 3, 5, 7 and 10, removing duplicates. Each candidate uses only readings available at the original forecast issue time. Returning reports provide the absolute forecast errors used for comparison. For a candidate predictive standard deviation s and error e, its loss is log(s) + 0.5 × (e/s)² with both quantities expressed in millimetres. This is Gaussian negative log likelihood up to a shared constant.

Until 64 scheduled results with prior predictions have returned, keep the configured assumption. At the start of each subsequent replay week, use the candidate with lowest summed loss on the latest 128 available reports or all earlier reports if fewer. Ties favor earlier candidates. Reports arriving that week cannot influence the choice until the following week. The same setting applies to all paths for that week. This is a predictive comparison. Correlated errors, missing observations and model mismatch can affect the selected value.

Inspect sequence.calibration.inputReplay.feedback.timeline for weekly noise settings and priorCount. Each path forecast exports learned.means and learned.widths. The model comparison leaves the original forecast and the separate interval-only adjustment available. The changed counter counts forecast occasions using a different assumption, even if the centre stays the same.

Run `node calibration_study.js` and inspect modelResults. Mean absolute errors are measured against simulated sizes and coverage against simulated readings. Batches share draws across scenarios.

| Later noise in millimetres | Fixed error in millimetres | Estimated error in millimetres | Estimated coverage | Batches with lower error out of ten |
|---|---|---|---|---|
| 1 | 7.703 | 7.695 | 82.06% | 5 |
| 3 | 7.840 | 7.871 | 80.13% | 3 |
| 4 | 7.958 | 7.987 | 79.21% | 3 |
| 5 | 8.104 | 8.108 | 77.95% | 5 |
| 6 | 8.274 | 8.237 | 77.07% | 8 |
| 7 | 8.468 | 8.343 | 75.98% | 10 |
| 10 | 9.150 | 8.667 | 72.85% | 10 |

The comparison improved average accuracy at high simulated noise but worsened it at 3, 4 and 5 millimetres. It is an experimental alternative with no clinical validation.

### Requiring evidence before switching noise settings

The guarded comparison starts at the configured noise level. Once 64 reports are available, take the lowest-loss candidate from the estimator above and split its rolling report window chronologically at the floor of half the report count. Switch only when the candidate improves on the current setting in both halves and the combined reduction in negative log likelihood is at least two natural log units. Otherwise keep the current setting. These are exploratory thresholds. The halves can contain reports from the same path and overlapping weeks reuse evidence. The rule is not a statistical significance test.

The feedback timeline exports previousNoise, the two gains and guardedNoise. Each delayed forecast exports guarded means and widths. The dashboard counts forecast occasions that used a non-default setting. The study counts transitions between settings in weeks with forecasts, including returns to the default. Run `node calibration_study.js 1` for blocks 1 and 2 and `node calibration_study.js 3` for blocks 3 and 4. Inspect switching and inputResults. Each row below covers ten synthetic batches. Errors are mean absolute size errors in millimetres.

| Blocks | Noise in millimetres | Estimated switches | Guarded switches | Fixed error | Estimated error | Guarded error |
|---|---|---|---|---|---|---|
| 1–2 | 3 | 57 | 5 | 7.840 | 7.871 | 7.865 |
| 3–4 | 3 | 57 | 6 | 7.677 | 7.704 | 7.681 |
| 1–2 | 10 | 25 | 12 | 9.150 | 8.667 | 8.672 |
| 3–4 | 10 | 36 | 18 | 9.024 | 8.479 | 8.499 |

At unchanged noise, the fixed setting had the lowest mean error in both groups. At 10 millimetres the guarded rule first switched up to two simulated weeks later than the original estimator. Both alternatives remain experimental.

### Temporary deterioration and recovery

The dashboard compares the fixed, estimated and guarded rules during a temporary change in simulated reading noise. Eight paths enter per replay week. For each scan after the starting anchor, the collection week determines its noise even when a result arrives later. By default weeks 11 through 18 use the changed standard deviation. Week 19 restores the original standard deviation. The interruptionWeeks control accepts 2, 4 or 8 weeks. Each path keeps its underlying simulated sizes. The estimators only receive earlier returned observations and never receive the phase labels. Forecasts issued after recovery may still use noisy earlier scans.

The sequence.calibration.temporary export contains individual paths, decisions by issue week and phase summaries. Phase membership follows forecast issue week. Errors compare against simulated size and coverage compares against noisy readings. Target weeks can fall in another phase. Compare rules within each phase because the mix of gestational ages changes over time.

Run `node calibration_study.js 1` and `node calibration_study.js 3`. In temporaryResults the timing pairs give the first week from week 11 with a selected standard deviation of at least 7 millimetres and the first subsequent week from week 19 at or below 3 millimetres. A null means the corresponding crossing was absent before the last forecast. This measures first crossings only, with no requirement to stay there.

For a temporary increase from 3 to 10 millimetres across 20 batches, the estimated rule reached 7 before recovery in 19 runs and the guarded rule in 11. The estimated rule returned to 3 or lower after a high setting in 18 runs and the guarded rule in 11. Some high settings first appeared after recovery began. Mean absolute errors in millimetres follow.

| Blocks | Issue period | Fixed | Estimated | Guarded |
|---|---|---|---|---|
| 1–2 | During | 8.609 | 8.414 | 8.479 |
| 1–2 | After | 8.557 | 8.500 | 8.533 |
| 3–4 | During | 8.429 | 8.241 | 8.346 |
| 3–4 | After | 8.681 | 8.629 | 8.661 |

These results describe a fixed synthetic interruption. Noise selection can also cross these thresholds during unchanged runs.

### Short interruptions and recovery

The recent rule compares candidate noise settings on the latest 48 earlier returned reports. It uses the configured setting until 48 reports arrive and whenever the best candidate reduces total negative log likelihood by less than two relative to that setting. It makes this decision afresh each week. The temporary replay exports recentNoise in weekly decisions and recent predictions for each issue.

Run `node interruption_study.js` for 20 batches, each with unchanged noise and three interruptions from 3 to 10 millimetres. The paired count requires a setting of at least 7 millimetres before recovery in a week when the corresponding unchanged run stayed below 7. Recovery requires a high setting followed after the interruption by at least three consecutive issue weeks at 3 or lower. Late high settings also qualify for the recovery calculation. A later relapse is possible.

| Interruption | Estimated paired | Guarded paired | Recent paired |
|---|---|---|---|
| 2 weeks | 0 | 0 | 1 |
| 4 weeks | 7 | 3 | 8 |
| 8 weeks | 19 | 11 | 20 |

For eight-week interruptions, the recovery criterion held in 15 estimated, 10 guarded and 20 recent runs. Mean size error after recovery began was 8.564, 8.597 and 8.513 millimetres respectively. Under unchanged noise, seven recent runs reached 7 or higher at least once from week 11 onward, compared with two guarded runs. The recent rule remains experimental. These comparisons share simulated histories and do not establish clinical detection performance.

### Variable observation window

The temporary replay adds a variable window to the weekly decisions. Start with up to 128 earlier reports. Compare the best pooled noise setting with separate best settings for the older and newer reports. Try recent segments of 24, 48, 72 and 96 reports, keeping at least 24 older reports. Use the split with the largest reduction in summed negative log likelihood if the reduction reaches three natural log units. Otherwise keep the pooled window. The configured noise setting remains in effect until 48 reports are available and whenever the winning setting improves the selected window's total loss by less than three.

The export records windowCount, splitGain, windowNoise and the resulting windowed forecasts. The recentGain field reports the best improvement over the configured setting on the last 48 available reports. The study uses this to reconstruct a fixed-window control at the same threshold. This control only evaluates decisions. Its forecast error fields are null.

Run `node interruption_study.js 1` for blocks 1–4 and `node interruption_study.js 5` for blocks 5–8. Each duration has 40 paired runs across the two studies. The unchanged column counts runs reaching a setting of at least 7 millimetres at any point from week 11 onward. The duration columns use the paired crossing criterion above.

| Rule | Unchanged | 2 weeks | 4 weeks | 8 weeks |
|---|---|---|---|---|
| Recent 48, threshold 2 | 13 | 1 | 16 | 40 |
| Recent 48, threshold 3 | 7 | 1 | 10 | 38 |
| Variable, threshold 3 | 7 | 0 | 12 | 40 |

At the same threshold the variable rule showed no aggregate reduction in high-noise crossings during unchanged runs. Its higher four-week count came from blocks 5–8. Neither window reliably responded before a two-week disruption ended. All settings remain exploratory.

### Reporting speed during two-week interruptions

The temporary replay accepts reportDelayWeeks from zero through three, default three. By default this caps the usual delay for both forecast inputs and monitoring throughout the replay. Missing readings remain missing. The separate constant-noise replay retains its original delays. The timing export counts scheduled measurements collected during the interruption that have a prior prediction. Usable reports arrived strictly before the last decision during the interruption. Reports arriving in that decision week can inform a later decision only.

Run `node latency_study.js 1` and `node latency_study.js 5` for 40 batches. Each compares unchanged noise against a rise from 3 to 10 millimetres in weeks 11 and 12 at both delay settings. On average, of 48 eligible readings per replay, six reached the monitor before the week 12 decision under the default delays and 18 with immediate reporting. Even immediate reporting cannot make week 12 readings available before that decision.

| Rule | Paired crossings with default delays | Paired crossings with immediate reporting | Unchanged runs high at week 12 with immediate reporting |
|---|---|---|---|
| Estimated | 0 | 4 | 0 |
| Guarded | 0 | 1 | 0 |
| Recent | 1 | 8 | 2 |
| Variable window | 0 | 10 | 2 |

A paired crossing requires a week 12 setting of at least 7 millimetres during the interruption and below 7 in the corresponding unchanged run. The variable rule recorded one immediate-report crossing in the first 20 batches and nine in the second 20. Faster reporting alone left most disruptions undetected by this criterion. These two configurations change both channels. The following comparison varies them independently.

### Separating forecast delivery from monitoring

Set monitorDelayWeeks to an integer from zero to three to override the monitoring cap. Omit it or choose Match forecast inputs to restore linked timing. The temporary export records available for the forecast input and reported for the monitoring copy in gestational weeks. Both are null for a missing reading. These are parallel delivery channels, so either copy may arrive first. Forecasts can use inputs in their issue week. The monitor uses only earlier reports to choose that week's setting.

The latency study commands above also run both combinations with unequal delays. They check that monitoring changes alone leave fixed-model inputs, means and widths unchanged. The table covers the variable-window model across 40 paired batches per combination. The first two columns are delay limits in weeks. Mean absolute size errors in millimetres cover all issue weeks in the disrupted replays. The unchanged column counts high settings in the unchanged control at week 12.

| Forecast | Monitor | Paired crossings | Unchanged high | Variable error | Fixed error |
|---|---|---|---|---|---|
| 3 | 3 | 0 | 0 | 7.897 | 7.89 |
| 3 | 0 | 8 | 1 | 7.898 | 7.89 |
| 0 | 3 | 3 | 0 | 7.023 | 7.01 |
| 0 | 0 | 10 | 2 | 7.019 | 7.01 |

Immediate delivery to the predictor produced the largest decrease in mean error. Immediate monitoring produced more paired crossings, with little change in mean error. The fixed model had slightly lower aggregate error than the variable rule at every timing combination. These comparisons describe simulated measurement noise, not pathogen detection or clinical outcomes.

### Limited expedited delivery

In the temporary replay, expediteSlots sets a weekly allowance of zero to 188 individual readings, default zero. An expedited reading reaches the forecast at collection. Only scheduled, delayed readings known to be deliverable qualify. Missing readings remain missing. Monitoring copies keep their original delivery times even when the two delay limits match. Unused slots expire each week.

The queue rule follows fictional path order and then measurement order. The gain rule chooses the largest predicted reduction in mean interval width across the three measurements at the next forecast target, recomputing after every assignment. Ties within one ten-billionth of a millimetre favor queue order. The rule uses availability and the configured model, with no observed reading values or realized outcomes in the ranking. It assumes delay and missing status are known at collection and equal cost per accelerated reading. It does not optimize subsequent monitoring decisions.

Run `node expedite_study.js` for ten batches from blocks 9 and 10. The study holds monitoring delays fixed, replays two-week interruptions, checks the weekly limits, reconstructs the ranking with separate truncated forecast calls and compares full acceleration with immediate forecast delivery. The table reports mean absolute size errors in millimetres for the fixed forecast model over all issue weeks. The starting noise standard deviation is 3 millimetres.

| Delivery rule | Expedited readings per replay | Unchanged noise | Temporary noise of 10 millimetres |
|---|---:|---:|---:|
| No acceleration | 0 | 7.9298 | 8.0408 |
| Four per week in path order | 112 | 7.6146 | 7.7315 |
| Four per week by predicted reduction | 112 | 7.4640 | 7.5829 |
| All delayed readings | 340 | 6.9969 | 7.1531 |

The results compare synthetic workloads. They do not establish clinical value or real reporting costs.

### Single-visit comparisons

The shared visit table chooses one combination for the selected visit across all three measurements and all remaining forecast weeks. For each candidate and target, take the lowest of the four uncertainty-adjusted scenario gains on selection paths. Average those minima with equal weight per target in millimetres and maximize that average among affordable candidates. Ties within 0.0000000001 millimetres favor lower cost then lower numeric mask. This illustrative weighting gives more influence to quantities with larger absolute errors and has no clinical priority interpretation.

The separate choices use the same penalties but optimize each target independently. Their union counts each measurement and setup once. When the union exceeds the budget, separate choices are an infeasible reference. The table compares each target's lowest unadjusted test gain under the shared plan with its separate choice. Negative differences indicate reduced gain. The export stores the plan, union and per-target outcomes under `sharedVisits`. This comparison covers one visit at a time and assumes all earlier readings are available. It does not model a sequence of constrained visits.

For example, use the first batch in `visit_penalty_study.js` with both penalty controls set to 0.5. At week 26 the union costs 10 fictional units. The shared choice includes head and abdominal circumference, costs six and reduces minimum test gain on two of nine targets.

The original selection table chooses one affordable combination for each issue week, target week and target measurement. It minimizes mean absolute simulated size error on paths 1251 through 1625. Within 0.0000000001 millimetres of the minimum, lower cost wins, then lower numeric mask. The choice uses generated sizes that would be unavailable in real care.

Paths 1626 through 2000 separately score that choice against simulated sizes and noisy readings. Paired gain is the absolute size error with no new readings minus the selected plan's absolute size error on each test path, averaged across 375 paths. Its standard error is the sample standard deviation of those differences divided by the square root of 375, assuming independent histories. Differences below the tie tolerance in magnitude count as tied. The export stores these selections and scores under `visitDecisions`. Adjusting prices after inspecting scores reuses the test histories. For a fresh comparison freeze the settings and run another batch. Neither split establishes performance outside the generator.

### Stress-test the selected combination

Set both budget stress controls before running. Each new run starts with default prices, so set the visit budget after running. The two scenarios within that run share the budget and the plan selected on the original 375 selection paths. Changing prices recomputes the choice from those same original selection errors in both scenarios.

The stress scenario changes growth persistence (unitless, default 0) and reading error standard deviation (default 6 millimetres) across the entire simulated history after the anchor. It reuses the growth innovations and scales the original reading errors, preserving their correlation. Forecast assumptions stay fixed. The 375 test histories are paired across conditions, not a second independent sample. The export stores settings under `stress` and outcomes under each selected measurement's `stress` in `visitDecisions`. Gain compares with no new measurements in that scenario. Gain change subtracts the original gain. A positive mean gain can coexist with more histories worsening than improving. Inspect both counts. The four-scenario table also applies each change separately. The plan and forecast model remain fixed throughout. For each path the interaction equals combined gain minus growth-only gain minus noise-only gain plus original gain. Its standard error is the sample standard deviation of these paired contrasts divided by the square root of 375. All gains, interactions and standard errors are in millimetres. The export stores the separate scenarios under `growthOnly` and `noiseOnly` alongside `stress`, `interaction`, `interactionStandardError` and `lostBenefit` on each selected measurement.

The loss column marks cases where the original mean gain was at least 0.0000000001 millimetres and a changed scenario fell below that numerical tolerance. It describes a sample sign change, without testing statistical significance. For example, use the base test settings with resource values [2, 3, 4, 1, 6], stress persistence −0.4 and stress noise 7 millimetres. For head circumference at week 26 forecast at week 22, gains round to 1.8624 originally, −0.6569 for growth alone, −0.2311 for noise alone and −2.5597 for both. These comparisons apply only to the chosen generator and settings.

### Selecting for the worst of four scenarios

For each affordable combination, compute its mean size error improvement over taking no new readings separately in each scenario on paths 1251–1625. Choose the combination with the highest minimum of those four means. Ties within 0.0000000001 millimetres favor lower cost, then lower numeric mask. No new readings always yields zero gain. The minimum is across scenario averages and gives no guarantee for an individual history or another set of scenarios.

The table compares the two selected plans on paths 1626–2000, taking each plan's own minimum test gain. Different scenarios can determine those two minima. The export includes each combination's `selectionGains` and a `robust` result per target in `visitDecisions`. Its `originalPlanMinimum` refers to the original selection rule across all four test scenarios.

In the stress example above, week 26 femur length forecast at week 22 illustrates selection uncertainty. The worst-scenario choice gained 0.0039 millimetres in its weakest selection scenario and lost 0.1993 millimetres in its weakest test scenario. These are synthetic forecast comparisons only. The score excludes other reasons for performing a scan.

### Uncertainty penalty

The adjustable multiplier ranges from zero to four in quarter steps. The default of one is an illustrative sensitivity setting. Each combination's `selectionStandardErrors` contains the sample standard deviation of its per-path gains divided by the square root of 375 for each scenario. Subtract the multiplier times this standard error from each selection mean before taking the minimum. The highest affordable minimum wins with the same tie rule. Zero reproduces the unadjusted worst-case choice. The original rule remains visible. Exported `penalized` results contain the multiplier, adjusted selection score and unadjusted test gains. The penalty has no guaranteed confidence level or correction for searching many combinations.

Run `node visit_penalty_study.js` to compare five deterministic batches at multipliers 0, 1, 2 and 4. Each batch contributes 30 combinations of issue week, target week and measurement. These targets share histories. Counts describe 150 correlated forecast tasks. The study averages target-specific mean gains in millimetres with equal weight, without assigning clinical importance. Negative counts track a minimum test gain below −0.0000000001 millimetres. Improved and worsened compare minimum test gains to the zero-penalty rule. In this example a multiplier of four selected no new readings for every task, eliminating negative gains and positive gains alike. Choosing a multiplier after viewing these results requires a fresh evaluation.

### Frozen penalty evaluation

Run `node visit_penalty_evaluation.js` for the full report and `node visit_penalty_evaluation_test.js` to replay the pooled totals and selection isolation checks. The study uses the settings in `visit_penalty_study.js`. Block 0 calibrates the multiplier over 17 quarter steps from zero to four. Among candidates with negative minimum gains on at most 5% of tasks, maximize the mean of the task minima. Break ties by fewer negatives then lower multiplier. This 5% limit is an illustrative research assumption. Only the multiplier is frozen. Each new batch still selects its own measurement combinations using its selection paths.

The selected multiplier of 0.5 had 7 negative minima among 150 calibration tasks. On blocks 71 and 72, it had 35 among 300 tasks (11.67%), missing the limit in all ten batches. Zero penalty had 46 negatives. The selected rule retained 87.17% of the zero-penalty mean minimum gain (0.13284 versus 0.15239 millimetres) and selected no new readings 175 times versus 138. Relative to zero penalty, 14 minima improved and 32 worsened. All 30 seeds for growth and reading errors are distinct across these 15 batches. Forecast tasks within batches share histories, so the rates are descriptive and do not estimate independent patient risks. Blocks 71 and 72 have now been examined. Use new blocks for future policy changes.

### Recurrence of negative forecast gains

Run `node visit_penalty_audit.js` to reproduce the failure report and `node visit_penalty_audit_test.js` for its regression checks. The report reconstructs the frozen 0.5 multiplier and evaluates it on blocks 71–72 and then 73–74. Each group has ten batches and 30 forecast targets per batch. A target is the issue week, forecast week and measurement. A failure means a mean gain below −0.0000000001 millimetres in at least one test scenario. Each failure includes the seeds, selected combination mask, adjusted selection score, four test gains and minimum. Scenario counts overlap.

The initial group had 35 failures across 300 tasks, including 125 tasks with a nonempty measurement combination. The replication group had 32 failures across 300 tasks, including 122 with a nonempty combination. Combined stress had negative gain in all 35 and 32 failed tasks respectively. Growth alone had negative gain in 12 and 10, noise alone in 3 and 6, and original conditions in 1 and 1. These counts cannot establish that the joint change was necessary for every failure.

The descriptive recurrence criterion was at least three failures in ten batches. Of six initially flagged targets, only the week 38 abdominal circumference forecast issued at week 26 met this criterion again (four then three failures). Two other targets newly met it. The target counts share histories and the threshold is exploratory. Blocks 73–74 are now examined and should not serve as unseen evidence for policy changes informed by this report.

### Additional penalty for combined stress

The extra multiplier in the visit budget panel adds zero to four standard errors to the penalty for the combined scenario alone. The default extra is zero. The export stores an adjusted setting under `inputs.stressExtra` and the total combined multiplier under `penalized.stressMultiplier`. The four scenarios share selection and testing paths, with selection kept separate from testing. Only selection scores use the penalties.

Run `node visit_stress_comparison.js` to reproduce the paired comparison and `node visit_stress_comparison_test.js` to check it. Blocks 75 and 76 contain 300 correlated tasks across ten batches. The baseline used 0.5 throughout, the targeted rule used 0.5 plus another 0.5 for combined stress, and the uniform rule used 1 throughout. All tasks keep the same budget.

| Rule | Negative minima | No new readings | Mean minimum gain in millimetres | Mean downside in millimetres |
|---|---:|---:|---:|---:|
| Baseline | 33 | 186 | 0.12630 | 0.02312 |
| Targeted | 23 | 213 | 0.10261 | 0.01040 |
| Uniform | 23 | 218 | 0.09488 | 0.00967 |

Mean downside averages the magnitude of negative minima over all tasks, counting zero for nonnegative minima. The targeted and uniform rules differed on 14 tasks. Targeting improved 11 minima and worsened three. Both missed the illustrative 5% negative rate limit. Blocks 75 and 76 have now been examined. These descriptive results do not establish clinical utility.

The retrospective table scores all eight combinations against the same 750 simulated histories. For each future week it marks affordable combinations within 0.0000000001 millimetres of the smallest mean absolute underlying size error. Reading error is shown separately. The same histories determine the minimum and the displayed errors. This retrospective comparison can favor chance differences and gives no independent estimate of a selected plan's performance. It represents neither hospital prices nor diagnostic utility.

The export uses `inputs.visitResources` in the order head circumference, abdominal circumference, femur length, setup, budget. An absent setting uses the defaults. Join `visitPlans` to each measurement's `combinations` within `omissions` by `mask`, the sum of 1 for head, 2 for abdomen and 4 for femur when included. Changing prices updates affordability without changing the simulated histories.

The measurement comparison uses the selected forecast week and target measurement. For each later week, it drops one measurement at the selected visit while holding earlier history, other readings, forecast date and target fixed. The export stores all combinations under `omissions`. Each gain equals mean absolute error without the reading minus error with it, in millimetres. Better and worse count individual changes when including the reading, using the same tie tolerance as the revision table. Measurements may carry overlapping information, so gains cannot be added or interpreted as diagnostic recommendations.

The calculation reuses a linear response plus a constant for each missingness pattern. This works because the current model's covariance and update weights depend on dates and observed channels, independently of their values. Recheck this shortcut if the model becomes nonlinear or changes weights in response to measurement values. The browser test separately solves the joint covariance system after removing each observation.

The revision table compares every later issue week with that first forecast at each remaining target week. It scores the same 750 evaluation histories separately against generated sizes and second-pattern readings. Gain is original minus revised mean absolute error in millimetres. Error differences below 0.0000000001 millimetres in magnitude count as ties. Changing the measurement switches the whole table. The path slider only changes the individual example. The export stores all comparisons under `revisions` and returns an empty list when only one target week remains.

For example, the base configuration in `joint_cohort_test.js` (seed 73, reading seed 39713, independent errors) gives week 38 underlying head circumference mean absolute errors of 13.162 millimetres at week 22 and 5.463 at week 34. Of the 750 histories, 572 improved and 178 worsened. These estimates describe one synthetic draw and include the advantage of forecasting over a shorter remaining time. They cannot establish clinical benefit or isolate the value of any single measurement. The teal interval is the model's pointwise middle 80% for a reading under independent reading errors. It does not describe simultaneous coverage of the whole trajectory. The second error pattern controls the later gold readings, so actual coverage can differ. White squares reveal the simulated underlying sizes, known only because these histories are generated. All measurements are in millimetres.

Regenerate older exports to include first follow-up readings, per-path means, sizes and later readings. Path numbers identify draws within a run. They are unsuitable for identifying real people or guiding care.

### Week 26 reference replay

The numbers below are the range across five batches of 2,000 paths for the change in mean absolute error, history minus restart, in millimetres. Negative values favor retaining history.

| Measurement | Simulated persistence 0.5 | Simulated persistence −0.8 |
|---|---:|---:|
| Head circumference | −0.228 to −0.158 | +0.393 to +0.445 |
| Abdominal circumference | −0.237 to −0.148 | +0.933 to +1.032 |
| Femur length | −0.662 to −0.518 | −0.676 to −0.573 |

The same five sets of draws were reused across assumptions. All paths share one fictional starting scan. These ranges describe simulation sensitivity and have no clinical calibration. Reusing paths across horizons also means weekly results are dependent.

The export records generator and forecast inputs, both seeds, weeks, paired counts and per-measurement scores. Coverage counts hidden sizes inside the middle 80% model range. The interval score is its width plus ten times the distance outside, averaged over paths. The standard error is the sample standard deviation of paired absolute-error differences divided by the square root of the path count. It omits uncertainty about the model assumptions.

Run `node joint_cohort_test.js` for the five-batch replay. Run `python joint_cohort_browser_test.py` for mobile controls, export replay and a separate calculation of the matched first batch using the generated sizes, the same rate equations and direct conditioning across weeks.

## Updating joint forecasts from later fictional scans · 0.91.0

Open the [scan replay](pregnancy.html#jointUpdate). Select Clover through week 32. Set spacing to four weeks, starting standard deviation and later reading error to three millimetres each, and the three growth relationship sliders to 0.8, 0.6 and 0.5 in order. Compare two settings of the unitless correlation between successive rate deviations.

| Week 32 absolute error in millimetres | Restart at week 24 | Carry history with persistence 0 | Carry history with persistence 0.5 |
|---|---:|---:|---:|
| Head circumference | 1.29 | 0.07 | 0.38 |
| Abdominal circumference | 5.04 | 6.03 | 4.39 |
| Femur length | 0.51 | 0.68 | 0.48 |

These are retrospective scores for one invented follow-up. The first comparison at week 24 has identical predictions because both methods start at week 18. Aster has only two complete scans. No general improvement can be inferred. Changing settings recomputes the entire replay.

The calculation carries a Gaussian distribution over three sizes in millimetres followed by three unitless standardized rate deviations in the order listed above. Its covariance entries have the product of their row and column units. Each interval propagates rates with the selected persistence and the same correlation structure as the three-path experiment. The first rate distribution is stationary and independent of the initial sizes. Each later scan is scored before any of its values enter the update. The three independent reading errors have the same chosen standard deviation. Each scalar conditioning step updates all six means and their covariance. The comparison restarts from each latest complete scan with the starting spread and no retained rate information.

Historical gaps use the fewest four-to-six-week steps possible, balanced with longer steps first. The replay knows the gap to the scored visit. Future projections use the selected spacing from the last complete scan, hiding elapsed weeks when a scan is missing. A retrospective score may therefore use a different schedule from an earlier displayed projection. Future ranges describe individual modeled sizes. Historical prediction ranges in the export also include reading error. The separate 2,000-path experiment above still starts at the latest scan.

Run `node joint_update_test.js` for timing, cross-measurement and boundary checks. Run `python joint_update_browser_test.py` for mobile replay and a separate simultaneous matrix calculation using NumPy and the same rate equations. All data and error assumptions are hypothetical.

## Three measurements in one simulated pregnancy · 0.90.0

Open the [pregnancy timeline](pregnancy.html#jointGrowth). Select Clover at week 18, four-week spacing, zero starting spread and zero correlation between successive rate deviations. In **One pregnancy, three growth paths**, set head and abdomen to 0.8, head and femur to 0.6, and the remaining relationship to 0.5. Trace one of 2,000 paths or export them all. The single-measurement selector above does not change this experiment.

The three controls are hypothetical unitless correlations. Within an interval let H, A and F denote independent standard normal draws for the head, abdomen and femur streams. Let a and b denote the first two slider values and c the third. The standardized growth innovations are

- Head circumference uses H.
- Abdominal circumference uses a H + √(1 − a²) A.
- Femur length uses b H + √(1 − b²) [c A + √(1 − c²) F].

This gives an abdomen and femur correlation of a b + √(1 − a²) √(1 − b²) c, or 0.72 in this example. If either head relationship reaches either extreme, the third slider has no effect. Each measurement applies the same temporal persistence to successive standardized rate deviations, then uses its own interval mean and spread in millimetres per week. Starting offsets use separate streams with the same chosen standard deviation in millimetres. Correlations on rates need not equal correlations on accumulated sizes.

The independent comparison sets all three cross-measurement controls to zero while retaining the same draws and temporal persistence. At week 22 the example produced 255 of 2,000 independent paths and 640 of 2,000 linked paths with all three sizes above their respective model means. These frequencies describe the chosen simulation assumptions only. The model has no physiological constraints, clinical calibration or disease interpretation.

The latest complete fictional scan supplies all three starting sizes. Missing encounters advance elapsed simulation time and hide elapsed projections. The export contains both sets of weekly statistics, seeds, controls and linked paths indexed by path, projected visit and measurement in the listed order. Selected path numbers start at one. The field `above` counts paths with all three sizes above their means and `inside` counts paths within all three separate empirical ranges at that visit. Run `node joint_growth_test.js` and `python joint_growth_browser_test.py` for replay, reconstructed rates, mobile controls and exported correlations.

## Following a pregnancy across projected visits · 0.89.0

Open the [pregnancy timeline](pregnancy.html#wholePath), choose Clover at week 18, Head Circumference and four-week spacing. Set both rate correlation and starting spread to zero. Follow one of the 2,000 check paths with **Trace a check path**. The vertical axis shows the difference from the model mean in millimetres and rescales to include the selected path. The table gives absolute sizes. Lines connect scheduled visits only.

In this synthetic example, 1,012 of 2,000 check paths stayed within all five separate weekly ranges (50.6%). Expanding each range by 43.18% of its original width, split evenly between both ends, contained 1,611 whole check paths (80.55%). This wider band addresses a different question. It trades precision at each visit for coverage across the schedule. It has no established coverage for real pregnancies.

The first 2,000 simulated paths supply the existing weekly bounds. For each path, find its largest distance outside any bound divided by that week's interval width, counting zero for visits inside. Use the 1,600th smallest maximum to pad each side proportionally. A second deterministic seed supplies check paths using identical model assumptions. Both sets share the same fictional readings and generator. This is an internal simulation check. Changing spacing or advancing the visit changes the set of weeks being evaluated. A missing visit removes elapsed weeks from scoring while preserving simulated increments across the gap.

**Export path comparison** saves inputs, seeds, fitted bounds, counts, first exits from weekly ranges, the selected path number (starting at one) and all check paths in week order. Reproduce with `node whole_path_test.js` and `python whole_path_browser_test.py`. These checks exercise path identity under perfect persistence and reversal, missing visits, mobile controls and export replay.

## Does recent feedback help dispatch? · 0.88.0

Use the calibration walkthrough below. Choose one to three released forecasts per hospital before **Test calibration**. The fourth card compares feedback against the frozen hospital correction. Positive changes in interval score or missed requests indicate deterioration. The experiment leaves the main dispatch policy unchanged.

At each dispatch, look back only through the latest released period. For each hospital and resource separately, take the last selected number of available forecast errors, using fewer at startup. An observation above the frozen upper bound contributes its excess, one below the lower bound contributes a negative difference, and one inside contributes zero. Add one extra zero to damp small samples. Round the mean to the nearest whole slot or pack with ties away from zero. Move the current frozen interval, median and planning quantity by that amount, flooring each at 12. The latest observed count stays unchanged. No adjusted error recirculates. History resets for every rule, scenario and cohort.

Availability counts forecast occasions with at least one prior released forecast. Shift counts occasions with a nonzero rounded adjustment. With a one-period lag the first forecast occurs in period three and the first possible update in period four. With two periods of lag neither eligible forecast receives feedback before the six-period run ends.

### Reference replay

Using the defaults below, two released forecasts and the ratio rule, the second surge begins at hospital 2 with 24 extra requests per affected hospital per period. Each row covers 16 synthetic test cohorts. Misses count all periods. Slot coverage and interval scores use eligible periods only.

| Demand and scope | Frozen slot coverage | Feedback slot coverage | Frozen interval score | Feedback interval score | Misses frozen / feedback |
|---|---:|---:|---:|---:|---:|
| Original network | 826/1024 | 787/1024 | 23.18 | 24.64 | 2824 / 2824 |
| Second network | 832/1024 | 775/1024 | 26.23 | 29.37 | 3579 / 3579 |
| Second hospital 2 | 47/64 | 22/64 | 81.83 | 110.73 | 934 / 934 |

Feedback worsened interval scores in these examples. This comparison supplies no evidence for replacing the frozen method. Repeated experiments on these seeds are exploratory. Reserve fresh scenarios before evaluating any revised rule.

Run `node adaptive_arrival_test.js` to reconstruct shifts from separate frozen histories and check both reporting delays. The calibration export includes the window and aggregate counts. Calling `calibrateArrivals` without a feedback window preserves the previous methods. This is synthetic workload research only.

## Hospital-specific calibration under changing demand · 0.87.0

Open [mixed reporting delays](cohort.html#mixedDelays). Set delayed-report reviews to two slots and dispatch to **Historical changes**. Keep network-wide matching and percentile 80. Select **Compare equal review counts**, then **Test calibration**. The hospital and review selectors above the original plots also select calibration results. The original plots still describe the starting run.

Each hospital gets its own correction fitted using that hospital’s forecast errors from 16 training cohorts. The underlying historical change distribution still pools hospitals. Compare the raw forecast, a correction fitted across the network and a correction fitted separately at each hospital. The experiment freezes both sets of corrections before running the same 16 test cohorts with original and changed demand. Each policy then updates its own queues and inventory. The second surge controls change only the starting hospital and extra requests per affected hospital per period. The number of hospitals, timing, variation, review selections and resource budgets remain fixed. The extra request count must be at least the configured variation.

### Separating location and volume

The original surge adds eight requests at hospital 1. To reproduce each row below set the second surge controls to the indicated hospital and extra count and rerun calibration. These are disagreement ratio results for the same test draws. Coverage counts include only periods with enough history. Missed requests sum all periods in all 16 test runs.

| Surge hospital | Extra requests | Network slot observations inside pooled / local ranges, out of 1,024 | Network misses pooled / local | Hospital 2 local slot coverage, out of 64 | Hospital 2 local interval score |
|---|---:|---:|---:|---:|---:|
| 1 | 8 | 816 / 826 | 2,820 / 2,824 | 51 | 22.30 |
| 1 | 24 | 816 / 822 | 3,516 / 3,514 | 51 | 22.31 |
| 2 | 8 | 816 / 832 | 2,832 / 2,842 | 47 | 41.83 |
| 2 | 24 | 816 / 832 | 3,571 / 3,579 | 47 | 81.83 |

For hospital 2, increasing the surge there from eight to 24 left the number of observations inside its local range unchanged, while the interval score nearly doubled. Coverage alone conceals the size of errors outside the range. A lower interval score is better. The hospitals have different simulated reporting-delay rates, so moving the surge also changes how it overlaps the review workload. No rule is established as preferable for real care.

The export includes local fit parameters in `bySite` in hospital order. In `comparisons.original` and `comparisons.shifted`, each ranking and adjustment method has network totals at index zero and hospitals at their one-based numbers. The earlier `summary` still compares original demand before and after the pooled correction. Run `node site_calibration_test.js` to reconstruct local fits, check identical inputs, test for leakage and replay service counts. Run `node arrival_calibration_test.js` and `python resource_browser_test.py` for pooled compatibility and browser controls.

## Held-out calibration of arrival forecasts · 0.86.0

Open [mixed reporting delays](cohort.html#mixedDelays). Keep network-wide matching, set delayed-report reviews to two slots, choose **Historical changes** at percentile 80 and select **Compare equal review counts**. Below the arrival plots choose **Test calibration**. The review selector changes which results are displayed. Calibration pools all hospitals, regardless of the hospital selected for the plot. The plot itself shows the original single-run forecasts.

The experiment fits corrections on 16 simulated cohorts and freezes them before testing on 16 further cohorts. The pregnancy and delay draws use block indices 33–48 for fitting and 49–64 for testing, beyond the preceding tradeoff map. The workload seed advances by the block index, wrapping at 2 to the power 32. It only affects workloads with demand variation enabled. Each test pair shares arrivals, resource budgets, review selections and costs. Its two dispatch histories can diverge.

For each resource and ranking rule, pool eligible hospital periods. Compute the distance of actual demand outside its original range, zero when inside. Pad each end by the empirical 80th percentile of these distances, keeping the lower endpoint at least 12. Separately shift the planning value by the chosen percentile of actual minus planned demand, clipping to the adjusted range. The dispatch rule reads the adjusted planning value. Wider bounds alone cannot change allocations when the planning value stays fixed. No corrections are estimated with a three-period reporting lag because the six-period experiment lacks eligible forecasts.

### Starting example

For the disagreement ratio rule, 1,024 hospital periods per resource contributed to fitting and another 1,024 to evaluation. Each range widened by four units on each side before clipping. The planning shift was four slots and three packs.

| Resource | Inside before → after | Mean width | Mean interval score | Mean planning loss |
|---|---:|---:|---:|---:|
| Slots | 572 → 816 | 9.40 → 16.03 | 30.81 → 23.64 | 2.44 → 2.28 |
| Packs | 583 → 854 | 8.10 → 14.68 | 26.21 → 19.84 | 2.10 → 1.95 |

The interval score is width plus ten times the distance outside the range. Planning loss uses the asymmetric weights described below. Both scores have units of the resource being forecast. Lower is better. Missed and pending counts stayed the same in every test cohort. On-time starts increased by three in total across two cohorts.

These pooled empirical corrections offer no guarantee for any particular hospital, future workload or real setting. Observations within each cohort share simulation conditions. Reusing the same test seeds while changing assumptions makes later comparisons exploratory.

The export includes fitting seeds, corrections, test seeds, paired outcomes and aggregate scores. Run `node arrival_calibration_test.js` to reconstruct empirical ranks and test-period scores, and `python resource_browser_test.py` to check plots, cancellation, quota settings, exports and insufficient history.

## Forecasting arrivals from historical changes · 0.85.0

Open [mixed reporting delays](cohort.html#mixedDelays), set delayed-report reviews to two slots, choose **Historical changes** under dispatch and keep the planning percentile at 80. Choose **Compare equal review counts**. Inspect the forecast and actual requirements for each hospital and review rule. The solid marker shows the planning value. The dashed marker shows the realized arrival requirement. The shaded range uses the 10th and 90th percentiles. The plots exclude carried inventory and queued work.

For each resource, collect all changes in arrival requirements over intervals matching the reporting lag, ending no later than the last released period. Pool those changes across hospitals, add them to each hospital’s latest reported requirement and clamp at the 12 routine units. Percentiles use the first sorted value whose cumulative proportion reaches the chosen percentage. This synthetic distribution treats changes at different hospitals as interchangeable. Observations overlap and need not be independent. Separate slot and pack percentiles need not represent the same joint scenario.

Dispatch applies the existing queue, stock and reservation adjustments to the chosen percentile. When no report has arrived, the count rule applies. When a report is available but the change history is empty, the last report supplies the projection. Neither fallback contributes to the range or loss scores. With one period of reporting lag, periods 3 through 6 qualify. With two periods of lag, periods 5 and 6 qualify. With three periods of lag none qualify and the export records null scores.

### Starting example

The disagreement ratio rule produced these results in the initial six periods. For each observation, multiply the absolute error by 0.8 for an underestimate or 0.2 for an overestimate. Average these weighted errors over all eligible observations to obtain the loss. Both forecasts are evaluated at the same planning percentile. Lower is better for this loss function.

| Resource | Observations inside the range | Mean range width | Last-report loss | Historical-change loss |
|---|---:|---:|---:|---:|
| Appointment slots | 38 of 64 | 10.53 slots | 3.10 | 2.67 |
| Consumable packs | 37 of 64 | 8.28 packs | 2.60 | 2.34 |

The observed coverage was below 80 percent for both resources. These are empirical ranges without a coverage guarantee. Both dispatch methods missed 174 requests. The historical method reduced slot loss in 15 of the 16 repeat cohorts, but missed requests fell in only one cohort, increased in one and tied in 14. The repeat comparison keeps the review selections and budgets matched. The tradeoff map instead compares ranking rules under the chosen dispatch method.

Run `node arrival_band_test.js` for independent percentile and loss calculations, stale reports, future workload changes and tradeoff replay. Run `python resource_browser_test.py` for mobile plots, input validation and repeat comparisons.

## Projected slots and packs · 0.84.0

Open [mixed reporting delays](cohort.html#mixedDelays). Set **Slots per delayed-report review** to two and choose **Projected slots and packs** under **Dispatch after target reservations**. Keep the other starting settings and select **Compare equal review counts**. The comparison replays the same selected cases, costs, arrivals, lag, and budgets under both dispatch rules. Each rule builds its own queue and stock history. The separate unit-cost comparison keeps the selected dispatch rule.

Both rules first reserve pairs using the original count-based access target. The projected rule divides remaining slots and packs separately. It repeats the most recently reported arrival requirements. With a one-period lag it adds the outstanding queue requirements and deducts known carryover packs. With a longer lag it omits those adjustments because those specific jobs and packs cannot survive until the current period. The original target reservation and fallback rules still use historical queue signals at all lags.

After subtracting the 12 routine units and target reservations at each hospital, positive projected shortages share the available extras proportionally up to the total shortage. Whole units go to the largest fractional remainders first, with ties rotating by period. Surplus follows the previous queue allocation. Before any report is available, both methods use the original allocation. This heuristic can leave one resource unused when the other runs out or a job cannot fit.

| Review rule | Starting misses by count | Starting misses by projection | Repeat cohorts with fewer misses | Equal | More |
|---|---:|---:|---:|---:|---:|
| Disagreement ratio | 173 | 174 | 6 | 7 | 3 |
| Protected ranks | 235 | 236 | 3 | 6 | 7 |

Choose **Run 16 cohorts** for the paired dispatch comparison under each review rule. The 32-cohort map compares each ranking against the ratio ranking under the chosen dispatch rule. It does not isolate dispatch effects. The single-run export includes both hospital histories and projected shortages. Repeat exports include count-based totals alongside projected outcomes. These are simulated requests and arbitrary costs with no demonstrated clinical effect.

Run `node projected_dispatch_test.js` for timing, proportional allocation, request composition, budgets and repeat parity. Run `python resource_browser_test.py` for interactive comparisons and exports.

## Different resource requirements for reviews · 0.83.0

Open [mixed reporting delays](cohort.html#mixedDelays). Choose one to six slots and one to six consumable packs separately for reviews of timely and delayed reports. These values are hypothetical. The starting values of one each retain the previous results. Ordinary work includes routine and surge requests. Each ordinary request uses one slot and one pack.

**Compare equal review counts** holds the review quota fixed. Requirements can vary across selections and across hospitals. The same settings apply to the 16 repeat cohorts and the 32-cohort tradeoff map. Earlier uniform-delay comparisons and the independent interruption studies still use unit requirements.

Each job must fit entirely within one period. The previous waiting list comes first, followed by the current arrivals. Choose whether ordinary work or reviews enter first within each arrival period. Reviews follow case position within a hospital. Service stops at the first job that cannot fit, even if a smaller job could use the remaining resources. Older unserved jobs then count as missed. Current unserved jobs wait one period or remain pending at the cutoff. Packs are consumed oldest first and unused slots lapse. The default dispatch rule projects request counts. The optional resource projection is described above.

For non-unit requirements the export includes consumed slots and packs per hospital period, network totals by request type, and a second simulation of the same selections at one slot and one pack each. Required slots and packs include all requested reviews, including those that never started. Consumed amounts include ordinary work and only jobs that started.

### Reproduce an arrival-order sensitivity check

Use the starting settings and set slots per delayed-report review to two. The disagreement ratio selects 460 reviews including 82 delayed reports. They request 542 slots and 460 packs. Each row below uses the same cases, selections and supplies.

| Earlier among same-period arrivals | Ordinary misses | Timely-report review misses | Delayed-report review misses | Total misses | Pending |
|---|---:|---:|---:|---:|---:|
| Ordinary requests | 0 | 138 | 35 | 173 | 309 |
| Reviews | 201 | 1 | 2 | 204 | 309 |

The unit comparison has 141 misses and 309 pending. This example illustrates how the queue rule affects which requests go unserved. Report timing is a scenario label. No evidence here establishes an actual resource requirement, an appropriate care priority or a clinical outcome.

Run `node review_cost_test.js` for independent reconstruction of the served queue, stock balances, two-resource limits and comparisons across repeated cohorts. Run `python resource_browser_test.py` for the mobile controls and validation.

## Review tradeoff map · 0.82.0

Open [mixed reporting delays](cohort.html#mixedDelays), select **Compare equal review counts**, then choose **Map 32 cohorts** in [the tradeoff section](cohort.html#tradeoffs). Each row sets the percentage weight on forecast uncertainty. Each column sets the minimum percentage of reviews reserved for each reporting group. The grid includes the current settings alongside six standard values per axis. Pick a cell for both sets of 16 cohorts. The first set reuses the repeat comparison’s seeds. The next 16 use new simulation blocks. These are exploratory comparisons within one synthetic model.

The simulator generates each cohort and its delays once, holds review counts fixed per period, and reuses each ranking across reservation levels. The current network or hospital quota mode applies throughout. Held-out readings enter the error calculation after case selection. Each cell uses the disagreement ratio rule as its reference. With hospital quotas and default unit requirements, changing which cases receive reviews leaves the modeled resource totals unchanged because all reviews consume identical resources.

- Missed, pending and on-time changes are signed mean differences in request counts per cohort. Positive means more requests in that category.
- Late share pools all selected cases in the displayed set. Selected error change compares mean absolute errors in millimetres, weighting cohorts by review count. A dash indicates no selections. Larger selected errors indicate that the chosen cases had larger forecast errors before any review.
- Unfilled reservations count places a reporting group could not fill across all periods and cohorts. The remaining places go back to the combined ranking.
- Shading rescales within each displayed table. Use the numbers to compare samples. The export includes seeds, settings, per-cohort ratio outcomes, row-level outcomes for each grid point and both summaries.

### Starting example

With network matching, these changes in mean missed requests show how the same setting can behave differently in two sets of simulated pregnancies.

| Uncertainty weight | Minimum share | First 16 | Second 16 |
|---|---:|---:|---:|
| 5% | 20% | +0.4375 | −0.1875 |
| 25% | 20% | +1.0625 | +0.6875 |
| 50% | 20% | +1.1250 | +0.8125 |

There is no clinical outcome model or evidence that a selected review improves care. Changing the sample, synthetic assumptions or workload can change the results.

Run `node tradeoff_test.js` for grid checks including 20 direct replays and `python resource_browser_test.py` for cancellation, mobile interaction, paired displays and exports.

## Combined review ranking and repeat cohorts · 0.81.0

Open [the mixed-delay comparison](cohort.html#mixedDelays), select **Compare equal review counts**, then **Run 16 cohorts**. Export the current experiment for individual selections and hospital histories. The separate cohort export contains the settings, generated seeds and aggregate outcomes for each repeat.

Each period uses the ratio rule’s review count. Ranking takes place across the network or separately at each hospital. The combined score weights the ranks of the disagreement ratio and predicted standard deviation. Both ranks increase from low to high and ties receive the mean position. A weight of 50 gives each rank equal influence. Higher ratio breaks a combined tie, followed by earlier case position. These scores use available forecast information only.

Protected ranking reserves places for both timely and late reports. For each pool multiply its quota by the minimum percentage, round up and cap at half the quota rounded down. Reserve that many highest-ranked cases in each reporting group, or as many as exist. Fill remaining places in combined order. A one-place quota cannot represent both groups. The interface reports these quotas separately from reservations that cannot be filled because a group is too small. Reporting groups refer to the individual report’s arrival time, independent of the hospital probability groups.

### Starting example

With 50 percent uncertainty weight, a 20 percent minimum and network-wide matching, the five rules each select 460 of 12,288 simulated cases. The ratio rule selects 82 late reports. The combined rule selects 460 and the protected rule selects 366. The protected result includes 94 timely reports because reservations round separately in each period.

| Rule | Missed requests in starting run | Repeat cohorts with fewer misses than ratio | Equal | More | Cohorts selecting only late reports |
|---|---:|---:|---:|---:|---:|
| Combined | 147 | 4 | 2 | 10 | 16 |
| Protected | 145 | 3 | 2 | 11 | 0 |

The ratio rule had 141 misses in the starting run. Both combined rules selected cases with higher mean absolute forecast error than the ratio rule in every repeat. Review changes workload only. Neither selection error nor the number of simulated misses establishes clinical benefit.

Each repeat advances the cohort generator and the delay generator by eight blocks of 131,072 uniform draws. This separates repeat histories, including the reserved training block, within each generator. Workload settings and workload seed stay fixed. These are pseudorandom draws from the same synthetic model. Sample spacing does not establish statistical independence or external validity. A repeat can be regenerated from its cohort and delay seeds with the exported settings.

Use `node combined_review_test.js` for small-pool exhaustive checks at the default weight, boundary cases, spacing and replay. Use `node mixed_review_test.js` and `python resource_browser_test.py` for original rules, mobile interaction, export and invalidation.

## Mixed reporting delays and matched review workloads · 0.80.0

Open [the mixed-delay comparison](cohort.html#mixedDelays) and choose **Compare equal review counts**. Each pregnancy receives one seeded draw determining whether its week 28 report arrives late. The first group consists of the first numbered hospitals. The delay seed is separate from the cohort and workload seeds. This branch overrides the uniform release mode and leaves the original paired experiment intact.

The ratio threshold sets the number of synthetic reviews in each period. The raw gap rule takes the largest absolute prediction differences in millimetres. The uncertainty rule takes the largest correlated forecast standard deviations in millimetres, breaking ties by higher disagreement ratio. Remaining ties use ascending case position within the period. Ranking sees only forecast features and case coordinates. Withheld readings score selections afterward. Higher selected error means that the chosen cases had larger errors before any review. The model includes no benefit from review.

Network matching permits redistribution of review requests across hospitals. Hospital matching preserves each hospital’s count in every period. With the original unit requirements, the latter preserves resource histories even if the selected cases differ. Exports include period-specific late and selected case positions, hospital counts and full resource histories. Positions start at one across all hospitals in each period. For hospital number h, subtract the floor of (h − 1) × cases per period / hospital count from the period position to obtain the local case number used by the paired inspector.

### Starting example

Keep the initial settings, including threshold 1, delay seed 42, 80 percent delay probability at hospital 1 and 20 percent elsewhere. Of 12,288 synthetic reports, 2,899 arrived late. Each rule generated 460 review requests with network matching. Missed and pending requests include routine and surge work.

| Rule | Late reports selected | Mean selected error in millimetres | On time | Late starts | Missed | Pending |
|---|---:|---:|---:|---:|---:|---:|
| Disagreement ratio | 82 | 11.38 | 672 | 522 | 141 | 309 |
| Raw gap | 200 | 12.11 | 674 | 519 | 148 | 303 |
| Forecast uncertainty | 460 | 12.45 | 694 | 499 | 147 | 304 |

Run `node mixed_review_test.js --sensitivity` to hold the same pregnancy and surge draws fixed and vary delay seeds from 100 through 131. Compared with the ratio rule, uncertainty ranking produced more misses in 19 runs, fewer in 8 and equal counts in 5. It selected only late reports in all 32 runs. Raw gap ranking produced more misses in 18 runs, fewer in 7 and equal counts in 7. Both alternatives had higher selected mean error in every run. These repeated delay assignments share the same underlying cases. They cannot establish general performance or clinical utility.

Run `python resource_browser_test.py` for mobile layout, quota changes, invalid input and export replay.

## Individual reporting-delay comparisons · 0.79.0

Open [the forecast workload experiment](cohort.html#forecastWork) and choose **Compare review workload**. The first results use the selected reporting mode. The paired panel always shows both modes in the same order, available then late. Select **Inspect first case** in any populated group or enter a period, hospital and local case number. Both charts share a scale. A band spans one predicted standard deviation on either side of the correlated forecast. The dashed mark is the withheld synthetic reading.

The generator creates one scan history for each pregnancy and changes only when the week 28 reading becomes available. A report released at the week 32 cutoff is excluded. Both forecasts are scored against exactly the same noisy week 32 observation. Hospital and case numbers restart in each period. A period represents a new cohort. Case coordinates only identify the same history with matching generation settings and software.

With the initial cohort settings and disagreement threshold 1, the six cohorts contain 12,288 synthetic pregnancies. Mean absolute prediction errors below are in millimetres. Higher and lower refer to error after delaying the report.

| Review assignment | Pregnancies | Available error | Late error | Higher | Lower |
|---|---:|---:|---:|---:|---:|
| Both | 105 | 11.29 | 11.25 | 55 | 50 |
| Removed | 381 | 10.51 | 14.61 | 228 | 153 |
| Added | 251 | 9.61 | 16.64 | 196 | 55 |
| Neither | 11,551 | 9.01 | 11.05 | 6,749 | 4,802 |

The overall mean error rose from 9.09 to 11.28 millimetres. In 4,970 cases predicted standard deviation rose while the absolute difference between model predictions fell. In 6,463 cases standard deviation rose while the difference divided by standard deviation fell. The two counts overlap. This distinction matters because changing the denominator can lower the ratio even when the raw gap grows.

The export includes transition summaries, the first example in each populated group, the hospital change schedule and both resource histories. Empty groups have null mean errors. Use `inspectDelayPair(report, period, site, caseAtSite)` with one-based coordinates to regenerate an individual from the export. Both resource histories use identical routine and surge demand, budgets and allocation rules. The hypothetical reviews change demand and subsequent dispatches. These experiments do not measure clinical outcomes or benefits from reviewing a case.

Run `node forecast_workload_test.js` and `python resource_browser_test.py` for matching, workload conservation, release boundaries, case inspection and export replay.

## Forecast disagreement, workload and transfer deadlines · 0.78.0

Open [the forecast workload experiment](cohort.html#forecastWork) and choose **Compare review workload**. Six different synthetic cohorts share the six-period monitoring inputs. Each individual has scheduled readings in weeks 18, 24 and 28. Only observations released strictly before week 32 inform the prediction. Compare the same growth estimator with interval correlation set to zero and to the selected forecast correlation. Divide the absolute difference in predicted week 32 readings by the correlated model’s predicted standard deviation. The ratio is dimensionless.

A ratio strictly above the threshold creates one hypothetical review request in that period at that hospital. The review consumes one slot and one pack like every other request. This artificial mapping is for capacity sensitivity only. No diagnosis, clinical review indication, or treatment effect follows from it. The branch compares Access target allocation with and without added reviews at the same resource settings and workload seed. It leaves budget and disruption searches unchanged. Each period shows the largest ratio and the export includes counts and examples by hospital. Retrospective error uses the withheld synthetic reading, which includes measurement noise. Empty groups report no estimate.

With the starting cohort settings and threshold 1, switch the week 28 report from available to late and regenerate the cohort. Across 12,288 fictional cases the results were

| Week 28 report | Added reviews | Mean absolute error in review group (millimetres) | Mean absolute error in other cases (millimetres) |
|---|---:|---:|---:|
| Available | 486 | 10.68 | 9.03 |
| Late | 356 | 15.05 | 11.16 |

Group membership changes between runs. A lower review count can accompany larger errors. The experiment does not estimate how reviewing a case would change its outcome.

The [transfer comparison](cohort.html#recovery) also tests a separate deadline rule. A request waiting at the end of a period has until the end of the next period to start. Count scheduled inbound pairs against that reported queue only if due by its deadline. At one period of reporting lag only arrivals due now qualify. Older reports receive no credit. The original delayed and all-incoming comparisons remain available. This rule affects credit for prior transfers only. It does not prevent new transfers for projected future demand.

Run `node forecast_workload_test.js`, `node local_recovery_test.js`, `python resource_browser_test.py` and `python interruption_browser_test.py` for forecast timing, workload accounting, expiry boundaries, mobile controls and replay.

## Counting incoming transfers · 0.77.0

Run the [interruption example](cohort.html#interruptions) and [Compare recovery](cohort.html#recovery). The final card section compares two policies at the same travel time. One ignores incoming assignments. The other uses the dispatcher’s own schedule to reduce projected shortages before assigning more transfers. Both use delayed hospital reports and the same workload and loss schedule.

The reduction at each hospital is the smallest of three counts — previously assigned pairs due this period or later, requests waiting in the latest available report, and projected unmet requests after local allocation. Only prior assignments count. Actual arrivals and current losses remain unknown at dispatch. Scheduled pairs cannot increase donor surplus. The same shipment may inform several decisions while traveling. This heuristic assumes a scheduled pair can offset one waiting request even when it might arrive too late. It never counts a request as served until resources are available.

Each sample below has 256 scenarios, a reporting lag and travel time of one period each, event seed 42, two hospitals losing half their slots and fresh packs, a 12-pair redirection cap, zero donor buffer and no cutoff guard. The budget is extra slots and packs per period in equal numbers. To reproduce the 36-pair case, set both starting budgets to 36 before screening. The starting budget is always included.

| Sample | Budget | Scenarios with lower projected shortages | Scenarios with changed dispatch | Pairs sent before → after | Any hospital improved | Any hospital worsened |
|---|---:|---:|---:|---:|---:|---:|
| Original | 24 | 66 | 1 | 376 → 376 | 0 | 0 |
| Repeat | 24 | 53 | 3 | 319 → 318 | 1 | 2 |
| Original | 36 | 165 | 35 | 2598 → 2560 | 16 | 13 |
| Repeat | 36 | 169 | 42 | 2531 → 2485 | 13 | 15 |

Improvement and worsening compare total on-time starts at each hospital across six periods. A single scenario may contain both. At 24 pairs in the original sample, open **First changed dispatch**. Workload seed 90216 shows six incoming pairs counted at hospital 2. The period-six transfer switched from hospital 2 to hospital 3. Its arrival falls outside the observed window.

The exported trial field `aware.firstChange` records the earliest changed dispatch and the report period available then. The `aware` history from `replayLocal` includes `inboundCredit` when tracking is enabled and travel time is positive. Run `node local_recovery_test.js` and `python interruption_browser_test.py` to check ledger timing, donor protection, changed decisions, mobile rendering and export replay.

## Transfer timing and unfinished deliveries · 0.76.0

Use the [interruption example](cohort.html#interruptions) and [Compare recovery](cohort.html#recovery). Set transfer delay from zero to six fictional periods. The comparison holds booked resources, initial workload and local loss schedules fixed. Each policy responds to its own observed queues, so later dispatches can differ. The dispatcher uses previous reports without forecasting arrivals already on the way.

Donors give up each redirected pair immediately. A mobile service slot becomes usable for one period at its destination and the pack enters fresh stock on arrival. Local losses apply after receipt. Travel consumes no shelf life or extra credits in this model. The default tracks arrivals beyond period six as outstanding. Choosing **Keep at donor instead** cancels such departures in advance. This option tests sensitivity to a finite observation window. Later needs and outcomes are unknown.

With 24 extra slots, 24 extra packs, a cap of 12 transfers, zero donor buffer and one period of travel, each sample contains 256 matched scenarios. Passes require every hospital to meet its on-time target both under normal conditions and under the indicated disruption policy. The last two columns count scenarios with more pending requests than ordinary disrupted dispatch.

| Sample | Ordinary passes | Immediate passes | Delayed passes | Pairs in transit at cutoff | More pending | More pending when late arrivals stay at donor |
|---|---:|---:|---:|---:|---:|---:|
| Original | 147 | 148 | 147 | 158 of 376 | 20 | 5 |
| Repeat | 141 | 147 | 142 | 133 of 319 | 10 | 1 |

Keeping late transfers at the donor left delayed pass counts unchanged in both samples. In the original sample the default delayed rule gained one pass and lost another relative to ordinary dispatch. Matching totals can conceal different workloads.

The exported trial records include delayed outcomes. The function `replayLocal` returns a delayed history alongside the immediate one. Positive `redirected` counts are assigned to a destination at dispatch, negative counts leave a donor, `received` is measured before local losses and `inTransit` is the destination’s outstanding balance. Run `node local_recovery_test.js` and `python interruption_browser_test.py` for timing, resource accounting, export replay and controls.

## Adaptive redistribution · 0.75.0

Run the [interruption example](cohort.html#interruptions), then [Compare recovery](cohort.html#recovery). The experiment now compares ordinary target dispatch and redistribution on identical disruptions and workloads. Both use the same uninterrupted reference. Each budget retains the same booked extras. The model assumes no travel time or charge for redirecting them before dispatch.

Once a local loss appears in the available reports, every subsequent dispatch can redirect up to the selected number of extra slot and fresh pack pairs. The dispatcher uses the last visible demand plus waiting list and assumes 12 routine pairs. It ignores stored packs. Donors keep target reservations and the selected buffer above projected needs when available. Each move takes one pair from the largest eligible surplus to the largest projected deficit. The lowest hospital number wins ties. The buffer limits donations and cannot create missing capacity. Current arrivals and future losses remain hidden. A zero limit reproduces ordinary dispatch.

**Example with 24 extra slots and 24 extra packs.** Each row covers 256 matched scenarios with a one-period reporting delay, two hospitals losing half their slots and fresh packs, and event seed 42. A pass requires every hospital to meet its six-period on-time target in both normal and disrupted runs. Local regressions count scenarios where at least one hospital had fewer on-time starts than under ordinary disrupted dispatch.

| Sample | Pair limit | Donor buffer | Passes | More pending at cutoff | Local regressions |
|---|---:|---:|---:|---:|---:|
| Original | 0 | 0 | 147 | 0 | 0 |
| Original | 12 | 0 | 148 | 5 | 39 |
| Original | 12 | 2 | 148 | 3 | 13 |
| Repeat | 0 | 0 | 141 | 0 | 0 |
| Repeat | 12 | 0 | 147 | 4 | 26 |
| Repeat | 12 | 2 | 142 | 0 | 10 |

At a two-period reporting delay the original unbuffered rule increased missed requests in two scenarios. These comparisons do not establish a universally preferred policy. The repeat sample changes both the workload block (92000, or 93000 on overlap) and event generator initialization (bitwise exclusive OR with hexadecimal 97d13f28). Each export includes both policies’ outcomes, signed changes relative to ordinary disrupted dispatch and affected hospital numbers. The replay function now returns an additional adaptive history with signed pair transfers per hospital when enabled.

## Simultaneous hospital losses and recovery · 0.74.0

Run the [interruption example](cohort.html#interruptions) described below, then choose [Compare recovery](cohort.html#recovery). The local experiment keeps the selected budgets and replaces the network interruption. Each scenario samples distinct hospitals without replacement, a common start in periods 2–4 and a common duration of one or two periods. Dispatch sees no advance warning. Each affected hospital retains the rounded-down surviving fraction of all its slots and fresh packs, including routine resources. Prior stock remains usable. Prices cover booked extras only.

The same 256 workload and event pairs apply across budgets. Workload seeds begin at 90000, or 91000 if the original screening and validation block overlaps. Event seed 42 is independent of the workload setting. Zero workload variation still permits different interruptions. Frequencies describe invented stress cases. No real outage distribution has been fitted.

Excess sums positive differences in waiting requests hospital by hospital. A shorter queue elsewhere cannot cancel an increase. Recovery counts from the first period after the event through which all later observed queues also stay at or below their matched normal values. A run with no excess is separate. An excess in period 6 remains unresolved. Missed requests leave the queue, so a recovery can coexist with increased misses. The access check separately requires every hospital to meet its on-time target over all six periods in both runs.

With two hospitals losing half their slots and fresh packs, 24 extra slots with either 24 or 28 extra packs passed the same 147 of 256 pairs. Both had excess queues at cutoff in every scenario and increased misses in 29. This tie is specific to these simulated draws and dispatch rules.

Export recovery trials for the event schedule and per-budget outcomes. With the reconstructed period sequence and export, `replayLocal(sequence, report, budgetIndex, trialIndex)` returns both full hospital histories using zero-based indices. Run `node local_recovery_test.js` for balances, recurrence and timing, and `python interruption_browser_test.py` for mobile interaction and export replay.

## Supply interruptions and booked cost · 0.73.0

Open [the interruption comparison](cohort.html#interruptions). In the resource controls set three hospitals with extra demand, variation six, twelve extra network slots and eight extra packs. Keep the target at 60 percent per hospital, workload seed 42, grid step four and required pass rate 90 percent. Choose **Test interruptions**. The default removes half the extra packs in period four. Routine deliveries, carried stock and slots stay intact.

The example assigns three fictional credits per extra slot and one per extra pack, booked each period for six periods. The cost excludes routine resources and includes lost extras. A successful workload must meet the access target at every hospital in both the uninterrupted and interrupted replay. The same demand is used in each pair.

| Extra slots and packs per period | Booked credits | Both pass in screening | Normal passes in check | Both pass in check |
|---|---:|---:|---:|---:|
| 12 and 8 | 264 | 0/64 | 10/512 | 3/512 |
| 24 and 24 | 576 | 56/64 | 478/512 | 448/512 |
| 24 and 28 | 600 | 61/64 | 478/512 | 478/512 |
| 28 and 20 | 624 | 39/64 | 450/512 | 304/512 |

The 600-credit option was the least expensive screening pass among 81 tested budgets. Four additional booked packs per period cost 24 credits across six periods compared with the 576-credit option. Its paired pass rate was 93.4 percent. The experiment models one specified interruption. It does not establish a financial optimum or resilience to other failures.

The simulator reduces the network extras before each affected dispatch, rounds the remaining counts down and resumes normal deliveries after the interruption. Allocation can react to the current supply limit and earlier reports. It does not pre-position resources using future losses. The check keeps the starting budget, the original normal-delivery finalists and all lowest-cost paired screening passes, including any that fail the separate check. Its 512 workload seeds start at 80000, or 81000 if the screening and initial validation range overlaps. Fixed demand gets a single comparison without a separate check.

Run `node interruption_test.js` for full resource replays, accounting and eligibility checks. Run `python interruption_browser_test.py` for mobile display, invalidation and export reproduction. To replay, reconstruct the sequence using the exported period settings, then exhaust `disruptionSearch(sequence, record.settings, record.step, record.required, record.costs, record.outage)`.

## Budget search under uncertain workloads · 0.72.0

Open [the budget search](cohort.html#budgetSearch). In the resource section, set three hospitals with extra demand, variation six, twelve extra slots and eight extra packs. Keep the six-period hospital target at 60 percent, workload seed 42, step four and required workload pass rate 90 percent. Click **Search budgets**. A workload passes only if every hospital reaches the requested on-time rate across the six periods. All figures below are network extras per period above the routine allocations, using the Access target rule.

| Slots | Packs | Increase from starting budget | Screening | First check | Repeat check |
|---:|---:|---|---:|---:|---:|
| 12 | 8 | None | 1/64 | 0/128 | 7/512 |
| 24 | 24 | 12 slots and 16 packs | 61/64 | 119/128 | 475/512 (92.8%) |
| 28 | 20 | 16 slots and 12 packs | 58/64 | 116/128 | 448/512 (87.5%) |

The last option barely passed the first check and fell short in every repeat batch. Only the 24-slot, 24-pack finalist met 90 percent on both checks. This is a bounded comparison, not proof of minimum cost, future reliability or clinical benefit. The target permits some requests to start late or go unserved. The cards show pending and missed counts from the first check.

The search enumerates up to nine values on each axis from the starting budget in equal steps, stopping at 500. It does not assume that larger budgets always help. Among screening passes it keeps every pair for which no other passing pair uses at most as much of both resources and strictly less of one. It preserves the original finalists even when they miss later checks. Dominated and unsampled combinations are not independently evaluated. No passing pair means the search was inconclusive beyond the tested grid.

Variable demand uses the starting workload seed plus offsets 0–63 for screening and 64–191 for the first check, wrapping at 32 bits. Four additional batches of 128 start at seed 70000, switching to 71000 if the earlier block overlaps. Budgets share draws within each comparison. Changing settings repeatedly can reuse the same evaluation cases. Zero variation uses a single deterministic workload without separate checks.

Run `node access_budget_test.js --repeat` for independent replays through the full allocation comparison, boundary checks and the repeat table. Run `python access_budget_browser_test.py` for the mobile grid, invalidation and export replay. To replay the export, reconstruct the sequence with `periodStudy`, then iterate `accessBudgets(sequence, record.settings, record.step, record.required)` to its final return value.

## Minimum access targets · 0.71.0

Open [the resource comparison](cohort.html#resources). Set three hospitals with extra demand, variation six, twelve extra slots, eight extra packs and a 60 percent minimum on-time target. Compare resources and select **Access target**. The chart shows each hospital's six-period on-time rate against the target. The ledger shows the number of additional slot and pack pairs reserved per period. The network table scores all methods against the same target. A hospital's shortfall is the rounded-up required on-time count minus actual on-time starts, floored at zero. Rate gap is the highest minus lowest hospital rate in percentage points.

At the information cutoff the target rule projects one additional period of the last reported workload, keeps the last reported queue and assumes 12 routine starts. It ignores unreported periods and any carried stock when planning reservations. It assigns pairs one by one to the lowest projected cumulative rate below target with outstanding projected demand. Ties rotate. Remaining resources follow the queue method. A zero target reproduces queue allocation. Actual service uses the regular inventory and waiting rules.

### Paired workload experiment

Run `node access_target_test.js --repeat`. The experiment uses 16 hospitals and workload seeds 61000 through 61127. Hospitals 1–3 receive 2–14 extra requests per period during periods 3–6. Each period has twelve extra network slots and eight extra network packs. These averages use the same 128 workloads at every setting.

| Information lag | Target | On time | Missed | Pending | Lowest hospital rate | Rate gap in percentage points |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0% | 1087.31 | 11.58 | 56.08 | 40.19% | 59.81 |
| 1 | 60% | 1084.66 | 10.02 | 57.63 | 43.66% | 56.34 |
| 1 | 100% | 1084.50 | 9.92 | 57.74 | 44.12% | 55.88 |
| 2 | 0% | 1070.09 | 17.72 | 57.94 | 36.25% | 63.75 |
| 2 | 60% | 1070.35 | 18.35 | 57.30 | 37.81% | 62.19 |
| 2 | 100% | 1070.47 | 18.52 | 57.13 | 38.13% | 61.87 |

The 60 percent target improved the lowest rate in both lag scenarios. At lag one it left 2.74 hospitals below target on average. The increase in pending requests complicates interpretation of fewer misses. No clinical value is assigned to these outcomes.

### Retrospective capacity bound

After simulation, order hospitals by total realized requests and check each leading group. Give that group every extra slot and pack. Sum the smaller of demand and slot capacity in each period, and cap the result at the group's total available packs. This optimistic ceiling ignores queue competition and pack expiry. If the required on-time count exceeds the ceiling, no allocation under these budgets could meet every target. Otherwise feasibility can remain unknown. This check never informs dispatch. With one affected hospital, eight extra requests in each of four periods, no extra slots and a 100 percent target, at least 32 on-time starts are impossible.

Additional checks use `node resource_study_test.js`, `node hybrid_test.js` and `python resource_browser_test.py` for inventory accounting, unchanged earlier policies, mobile controls and export replay.

## Hybrid allocation under competing workloads · 0.70.0

Open [diagnostic access](cohort.html#resources). Set **Hospitals using test conditions** to 1 and run the comparison. In the resource panel choose three hospitals with extra demand, eight extra requests per hospital, variation six, twelve extra network slots and eight extra network packs. The workload seed controls a separate stream of draws. Affected sites receive 2 through 14 extra requests per active period, sampled uniformly. Every allocation method receives the identical workload. Variation defaults to zero for comparison with earlier experiments.

The hybrid uses earlier waiting lists and local adaptive flags. It rounds the queue share separately for each budget and sends the balance to flagged sites. With an interior share, the only eligible group receives all extras when the other is empty. Identical groups receive one combined distribution. With neither group available, extras rotate across the network. Endpoints reproduce the original adaptive and queue methods. The hospital ledger shows earlier eligibility. Allocation uses no current demand. The lowest on-time rate is the minimum across hospitals of on-time starts divided by requests over all six periods.

### Scarcity and competing outcomes

Run `node hybrid_test.js --repeat` for 128 paired networks, seeds 60000 through 60127, with workload seeds 61000 through 61127. Hospital 1 uses test scan conditions. Demand rises in periods 3–6 with one period of information lag. Each cell is an average across runs. The rate column averages the lowest hospital rate in each run.

| Extra demand sites | Queue share | On time | Missed | Pending | Lowest hospital rate |
|---|---:|---:|---:|---:|---:|
| 1–3 | 0% | 1081.70 | 25.29 | 52.84 | 36.63% |
| 1–3 | 25% | 1091.33 | 15.20 | 52.97 | 39.17% |
| 1–3 | 50% | 1089.60 | 13.41 | 54.51 | 39.62% |
| 1–3 | 75% | 1088.13 | 12.20 | 55.56 | 40.07% |
| 1–3 | 100% | 1087.31 | 11.58 | 56.08 | 40.19% |
| 2–4 | 0% | 1065.64 | 32.41 | 60.16 | 35.85% |
| 2–4 | 25% | 1079.03 | 20.13 | 58.48 | 38.31% |
| 2–4 | 50% | 1082.01 | 17.02 | 57.91 | 38.82% |
| 2–4 | 75% | 1085.37 | 14.20 | 57.09 | 39.37% |
| 2–4 | 100% | 1088.84 | 11.66 | 55.98 | 39.95% |

When demand included hospital 1, the 25% queue share started more requests on time than the queue-only method but also missed more and had a lower worst-site rate. When the workload excluded hospital 1, queue-only had the highest average on-time count of these five choices. Pending requests are unresolved at cutoff. No workload association or clinical benefit is established. Moving the affected sites changes their workload draws and rotation order, so compare allocation methods within each site group.

Additional checks in `node resource_study_test.js` and `python resource_browser_test.py` cover per-period budgets, expiration, mobile controls and export replay.

## Diagnostic access under delayed information · 0.69.0

Open [the resource comparison](cohort.html#resources). Set **Hospitals using test conditions** to 1 at the top and run the comparison. In **Diagnostic access over six periods**, click **Compare resources**. The experiment uses the current six-period monitoring settings and a separate workload schedule. Switch the first hospital with extra demand from 1 to 2 to decouple demand from the simulated scan change. View each hospital ledger and export the complete comparison.

Each period brings 12 routine requests, 12 slots and 12 disposable diagnostic packs per site. Extras are shared evenly among eligible sites with rotating remainder assignment. If there is no qualifying signal, extras rotate across all sites. Eligibility uses only local flags or waiting lists from the indicated earlier period. No dispatch reads current demand, target labels or retrospective detection timing. Capacity and packs are allocated separately. The model assumes no travel costs, interchangeable packs, no storage limit and no intersite transfers of old inventory. The period model uses aggregate counts and has no hourly timing or clinical priority rules.

Each start consumes one slot and one pack. The oldest packs and requests go first. Unstarted requests can wait one additional period before being recorded as missed. Final-period waiting requests are pending. Packs can carry over once before expiry. Unused slots lapse immediately. The model counts starts, never clinical outcomes.

### Equal-budget comparison

Run `node resource_study_test.js --repeat`. Seeds 50000 through 50127 use 16 hospitals, with scan conditions changing at hospital 1 for periods 3–6. The affected demand site independently receives eight extra requests in periods 3–6. Eight extra slots and eight extra packs are available network-wide each period. Cells show average on-time starts out of 1,184 requests. The four signal methods use scan variance flags.

| Allocation | Demand at hospital 1, lag 1 | Demand at hospital 1, lag 2 | Demand at hospital 2, lag 1 |
|---|---:|---:|---:|
| Rotation | 1122.0 | 1122.0 | 1122.0 |
| Waiting list | 1156.0 | 1132.0 | 1156.0 |
| Current | 1141.4 | 1127.4 | 1122.2 |
| Rolling | 1135.6 | 1124.0 | 1122.4 |
| Confirmed | 1126.5 | 1122.1 | 1122.0 |
| Adaptive | 1136.2 | 1125.4 | 1122.1 |

Under the aligned one-period lag, queue allocation averaged 21 late, zero missed and seven pending starts. When demand shifted to hospital 2, the adaptive allocation averaged 10.48 missed requests compared with 10 for rotation. No link between scan statistics and diagnostic demand has been established. The queue advantage depends on this simple workload and equal access to earlier queue data.

The test independently replays pack ages, verifies request and resource balances, and checks first-eligible dispatch timing. Use `python resource_browser_test.py` for mobile controls, invalidation and export reproduction. To replay an export, pass its sequence options and period settings to `periodStudy`, then call `resourceStudy(sequence, record.settings)`.

## Adaptive signals and detection delay · 0.68.0

Open the [six-period experiment](cohort.html#periods). Set **Hospitals using test conditions** to 1, run the comparison, then choose **Compare periods**. At seed 42 with the default cutoff of 3.5, hospital 1 flags the scan variance change immediately at period 3. Raising the cutoff to 4 delays the first adaptive flag until period 4, when the accumulated score crosses four.

The adaptive rule examines each site's own signed change in standard errors and separately examines the pooled change. It flags immediately when the magnitude reaches the cutoff. It also adds the excess above 1.5 to a running score while the direction persists. A reversal starts over with the new direction. Weak or unavailable observations clear the score. The table shows the accumulated score even when the immediate rule fires. The rule uses no knowledge of the change date. Only the retrospective timing calculation sees which sites and periods changed.

Delay is the number of periods from onset to the first flag in the correct direction during the change. A delay of zero means the onset period. A missing delay can mean no change, incomplete evidence or a miss. Opposite-direction flags and flags outside the changed period are shown separately. The onset statistic can include a continuing flag from before onset. These are simulation periods with no assigned physical duration.

Run `node adaptive_period_test.js --repeat` for 128 paired seeds (40000 through 40127) per scenario. Each period adds 128 pregnancies at each of 16 hospitals. Only hospital 1 changes, from scan spread 5 to 8 millimetres and growth correlation zero to 0.7. The first column counts networks with any local or pooled flag on either measure over six unchanged periods. The remaining columns count correct-direction scan variance flags at hospital 1. The rolling window is two periods.

| Rule | Unchanged networks flagged | One-period changes detected | Sustained detections at delays 0 / 1 / 2 / 3 | Sustained misses |
|---|---:|---:|---|---:|
| Current | 53 | 79 | 79 / 24 / 11 / 7 | 7 |
| Rolling | 51 | 35 | 35 / 83 / 5 / 4 | 1 |
| Confirmed | 2 | 0 | 0 / 57 / 15 / 13 | 43 |
| Adaptive | 31 | 51 | 51 / 23 / 32 / 16 | 6 |

The adaptive method caught only 17 of 128 sustained growth correlation changes at hospital 1. These cutoffs are exploratory and do not control the chance of false alarms over repeated reviews. Run `python periods_browser_test.py` for the mobile display, alternative cutoff, timing statuses and exported replay.

## Monitoring over six periods · 0.67.0

Open [the forecast laboratory](cohort.html#periods). Set **Hospitals using test conditions** to 1, run the comparison, then click **Compare periods**. Switch between the pooled network and a hospital, or between scan variance and growth correlation. The separate export contains all six periods, both measures and all sites. Replay with `periodStudy(record.options, record.duration, record.windowSize, record.cutoff)`.

Periods 1 and 2 use historical settings. The selected sites then use test conditions for zero to four periods. Each period brings a fresh evaluation cohort. History is held fixed and counted once in each comparison. Current uses that period alone. Rolling merges the counts, means and sums of squared deviations from the most recent periods, including the current period. Confirmation requires consecutive single-period flags in the same direction for the same signal and site. It is unknown in the first period and when either comparison is unavailable. All three use a threshold of three standard errors. The separate single-period calibration does not apply here.

### Sensitivity to duration

Run `node periods_test.js --repeat` for seeds 30000 through 30127, 16 hospitals with 128 historical and 128 new pregnancies per hospital per period. The changed scenario raises hospital 1's scan spread from 5 to 8 millimetres and growth correlation from zero to 0.7. The table counts runs out of 128 per scenario. The first row counts any local or pooled flag on either measure across six reviews. Remaining rows count hospital 1's scan variance flag.

| Event | Current | Two-period rolling | Confirmed |
|---|---:|---:|---:|
| Unchanged network, any flag | 39 | 42 | 3 |
| One-period change, flag during change | 67 | 25 | 1 |
| One-period change, flag at least once afterward | 2 | 30 | 0 |
| Four-period change, flag during change | 115 | 120 | 75 |

The single confirmation at onset also required a flag in the preceding unchanged period. Rolling preserved more sustained signals but sometimes retained a transient change after it ended. Confirmation suppressed many false flags while missing almost every short change. These observations reflect the simulation design. The periods have no clinical duration. Shared history and overlapping windows make reviews dependent.

The test checks fresh evaluation draws, prefix consistency, historical counts, missing reports and direct aggregation against original readings. Run `python periods_browser_test.py` for the mobile chart, invalidation and export replay.

## Compare network thresholds · 0.66.0

Open [the threshold experiment](cohort.html#thresholds) and click **Compare thresholds**. The current network keeps its original flags. A second view lists each measure’s before and after status and which hospitals would lose a flag. The separate comparison export contains calibration maxima, settings and differences. Changing the simulation settings invalidates the comparison.

For each of 199 unchanged synthetic networks, take the largest absolute standardized change across every hospital and the pool, covering scan variance and growth correlation together. Exclude unavailable checks and descriptive peer comparisons. The trial cutoff is the 190th smallest maximum rounded strictly upward to the next hundredth, with a floor of three standard errors. This targets roughly 5% of unchanged networks with any flag under the simulation assumptions. The original cutoff stays in effect.

### Separate evaluation

The default experiment uses 16 hospitals with 128 historical and 128 evaluation pregnancies each. Calibration seeds 10000–10198 produced a trial cutoff of 3.14. If the displayed seed overlaps that range, seed 10199 replaces it. The evaluation below uses seeds 20000–20255, with the same random draws paired across thresholds and change scenarios.

| Event in 256 held-out networks per scenario | Original 3.00 | Trial 3.14 |
|---|---:|---:|
| No hospital changed, any flag | 27 | 16 |
| Only hospital 1 changed, its scan variance flagged | 163 | 150 |
| Only hospital 1 changed, its growth correlation flagged | 22 | 18 |
| All hospitals changed, both pooled signals flagged | 256 | 256 |

The observed unchanged-network flag rate fell from 10.5% to 6.25%, above the 5% target. The stricter cutoff also lost 13 scan variance flags and four growth correlation flags at the changed site. These outcomes depend on the generator, network size, availability and historical settings. No clinical decision threshold follows from this experiment.

Reproduce with `node threshold_test.js --repeat` and `python cohort_browser_test.py`. The browser checks the saved comparison against a recomputation from the stored trial maxima. The command-line experiment regenerates those maxima. The comparison uses only site summaries after synthetic generation.

## Joint review of local and pooled signals · 0.65.0

Open [local and pooled change detection](cohort.html#pooling). With the other defaults unchanged, use seed 103, set **Hospitals using test conditions** to 1 and run the comparison. For scan variance, hospital 1 shows an increase of 3.91 standard errors. The entire pool stays below the exploratory threshold of three. Excluding hospital 1 leaves 1,920 evaluation histories with a change of 0.16 standard errors. These measure changes relative to each group's own history. They are not a formal test of the difference between groups.

The summary keeps locally flagged hospital numbers and directions visible without expanding the full table. It reports conflicting directions and names hospitals without enough evidence. A pooled flag can appear even when no single hospital crosses the threshold. When no flag is present and assessments are missing, the display reports incomplete evidence. The review uses only hospital summary statistics. Call `reviewSites(packets)` with the summary export to reconstruct it. The comparison never uses the list of simulated changed hospitals to choose flags.

### Repeated experiments

Run `node site_review_test.js --repeat` for seeds 100 through 163. Each run uses 16 hospitals with 128 histories per hospital in each period. The test conditions raise scan spread from 5 to 8 millimetres and growth correlation from 0 to 0.7. Each entry below counts runs out of 64. The last column counts a flag at a changed site in a run where the pool had no flag.

| Changed hospitals | Measure | Pooled flag | Any pooled or local flag | Changed site flagged despite quiet pool |
|---:|---|---:|---:|---:|
| 0 | Scan variance | 0 | 3 | — |
| 0 | Growth correlation | 0 | 2 | — |
| 1 | Scan variance | 3 | 33 | 29 |
| 1 | Growth correlation | 1 | 6 | 3 |
| 16 | Scan variance | 64 | 64 | 0 |
| 16 | Growth correlation | 64 | 64 | 0 |

An alert anywhere does not establish that the right hospital was identified. When only one site changed, that site's own flag appeared in 32 runs for scan variance and three runs for growth correlation. The threshold is unadjusted for multiple comparisons. The unchanged runs illustrate false flags. This is a synthetic monitoring experiment without clinical validation.

The tests also cover cancelling directions, duplicated sites, peer exclusion, missing measurements and pooled-only flags. Run `python cohort_browser_test.py` to check the mobile display and both exports.

## Pooling early signals across hospitals · 0.64.0

Open [the cohort laboratory](cohort.html#pooling). Hospital controls affect the pooling panel only. The default divides 2,048 historical and 2,048 evaluation pregnancies into 16 fictional sites. Set **Hospitals using test conditions** to 0, 1 or 16 and run the comparison. Test conditions apply to the first sites in order. Other sites retain historical conditions. Delayed reporting applies to every evaluation site.

### Shared and local changes

Run `node pooling_test.js --repeat` for seeds 100 through 115. The historical scan spread is 5 millimetres with independent growth. The test spread is 8 millimetres with growth correlation 0.7. Each network contains 16 sites of 128 pregnancies per period.

| Hospitals using test conditions | Pooled scan variance flags out of 16 runs | Pooled growth flags out of 16 runs | Local scan variance flags out of 256 site runs | Local growth flags out of 256 site runs |
|---:|---:|---:|---:|---:|
| 0 | 0 | 0 | 0 | 1 |
| 1 | 2 | 1 | 7 | 1 |
| 16 | 16 | 16 | 164 | 15 |

When only the first hospital changed, it flagged scan variance in seven runs. In five of those runs the pooled monitor missed that signal. The local growth flag in the one-change experiment came from an unchanged site. These counts illustrate dilution and false flags. Neither monitor identifies a cause or validates performance in real hospitals.

### Summary exchange

**Export hospital summaries only** writes one object per site with a site number, measurement and two periods. For each signal the site sends its usable count, mean and scatter (sum of squared deviations from its mean). The merge adds both within-site scatter and differences between site means. Each usable history receives equal weight. Missing signals have zero count and do not contribute. Pooling assumes disjoint histories and a common measurement model. Site numbers must be unique. A late week 28 scan can leave growth unknown.

Use `poolSites(packets)` in the laboratory code to reproduce the network comparison from the summary file. The full export separately includes the simulation settings and example case. All records and sites are simulated in one process. There is no network transport, access control or formal privacy protection. Aggregates can disclose information about small groups.

Run `python cohort_browser_test.py` for summary export field checks, controls, missing reports and full replay. The pooling tests also compare unequal group sizes against a calculation on the original synthetic histories.

## Historical fit under changing conditions · 0.63.0

Open [the forecast laboratory](cohort.html#transfer). Historical scan spread and growth correlation set the generator for a single frozen training fit. Changing the current conditions leaves that fit unchanged. Each comparison also has a fit from separate completed pregnancies generated under the current conditions. This second fit is a benchmark requiring access to such histories. The early monitor never retrains the forecast.

For the default 2,048 training and 2,048 evaluation pregnancies, seed 42, the historical generator uses 5 millimetres of scan spread and zero growth correlation. Coverage counts week 32 readings within the intended 80 percent range.

| Current spread in millimetres | Growth correlation | Early flag | Frozen coverage | Current-fit coverage |
|---:|---:|---|---:|---:|
| 5 | 0 | None | 79.0% | 79.0% |
| 8 | 0 | Scan variance | 65.2% | 79.5% |
| 5 | 0.7 | Growth correlation | 73.4% | 79.2% |
| 8 | 0.7 | Both | 61.8% | 79.0% |

Before week 32, the monitor compares early scan differences across cohorts. For each pregnancy it subtracts the assumed interval growth from the observed change. The first residual squared, less expected growth variance, divided by two estimates scan variance in square millimetres. To estimate correlation it adds the average scan variance estimate from the first two intervals to the product of their residuals, then divides by the product of their growth standard deviations. These unbounded moment estimates may be noisy. Each signed cohort difference is divided by its estimated standard error using separate sample variances. A magnitude of at least three is an exploratory flag. Fewer than two usable histories on either side or zero standard error gives an unknown result. A late week 28 report leaves growth correlation unknown.

Run `node transfer_test.js --repeat` to repeat seeds 100 through 115. With both changes and 128 pregnancies per cohort, 7 of 16 runs flagged scan variance and none flagged growth correlation. At 2,048 per cohort, all 16 flagged both. No unchanged run flagged either at those two sizes. This limited experiment cannot establish a false alarm rate. The monitor assumes the same marginal growth model, sampling process and independent scan errors in both cohorts. A flag does not diagnose a cause, and absence of a flag does not establish reliability.

Use `python cohort_browser_test.py` to exercise historical controls, delayed results and exported replay. The historical and current training generators reuse paired random draws. All evaluation positions remain separate from training positions. Results are fictional and uncalibrated for clinical use.

## Fit from separate synthetic pregnancies · 0.62.0

Open the [forecast laboratory](cohort.html). Each scenario now trains a fourth method on completed histories separate from the pregnancies used for evaluation. Change **Training pregnancies** independently of **Evaluation pregnancies**. The test case inspector shows the fitted estimate and its central 80 percent range. Export includes the settings, raw estimates, limits, scores and inspected case for replay with `forecastCohort(record.options, record.inspect)`.

The default head circumference experiment uses seed 42 and 2,048 training and 2,048 evaluation pregnancies per scenario. With generated spread 8 millimetres and correlation 0.7, training estimated 7.86 millimetres and 0.741. The fitted model reduced mean absolute error from 10.02 to 9.77 millimetres and increased coverage from 64.2% to 79.0% compared with the persistent model set to 5 millimetres and 0.7. The comparison changes both parameters. It cannot attribute the gain to either alone.

| Training histories | Fits limited by bounds | Lower fitted error than manual | Average absolute correlation error | Average fitted coverage |
|---:|---:|---:|---:|---:|
| 128 | 5 of 16 | 15 of 16 | 0.238 | 79.8% |
| 2,048 | 0 of 16 | 16 of 16 | 0.059 | 80.0% |

Run `node cohort_fit_test.js --repeat` for seeds 100 through 115 with 2,048 evaluation cases per seed and otherwise default settings. These repeats vary synthetic draws within one model family. The raw parameters can be unstable, particularly when measurement variance dominates growth variance. A fitted correlation near a bound may reflect this instability.

### Assumptions and separation

The first 8,192 case positions are reserved for evaluation. Training starts at the next position regardless of requested sizes. Each scenario reuses the same positions. The fitter receives only the measurement name and four training readings per case at weeks 18, 24, 28 and 32. Training histories are complete. The late-report control affects evaluation only.

The method of moments subtracts the assumed growth mean from each scan difference. Its expected squared residual is the model growth variance plus twice the scan variance. Two adjacent residuals share a scan with opposite signs, so their expected product is the correlation times the two growth standard deviations minus the scan variance. Averaging these moments gives population estimates under the generator assumptions. The growth means and marginal growth spreads are supplied by the model. No individual correlation is learned. Raw scan variance is in square millimetres. Applied spread is limited to 0–10 millimetres and applied correlation to −0.999 through 0.999. Raw estimates and their across-case standard errors remain visible. Prediction ranges and paired error comparisons condition on the fit and omit training uncertainty.

The checks include exact recovery on constructed non-Gaussian histories, re-creation of the reserved training block, paired loss reconstruction and browser export replay. Neither synthetic accuracy nor nominal coverage establishes clinical validity.

## Persistent growth forecasts · 0.61.0

Open the [forecast laboratory](cohort.html) to compare three estimates on the same withheld week 32 reading. **Independent** combines visible scans assuming unrelated growth deviations. **Persistent** estimates size and the standardized growth rate deviation together. **Latest only** starts at the last visible scan. Forecast growth correlation controls the persistent model only. Test growth correlation changes the synthetic generator. Neither parameter is learned from these cases.

Default head circumference experiment, 2,048 pregnancies, seed 42, assumed scan spread 5 millimetres, forecast correlation 0.7, all earlier reports on time. Errors are mean absolute errors in millimetres. Coverage is the fraction of withheld readings inside each model's intended 80 percent range.

| Generated spread in millimetres | Generated correlation | Independent error | Persistent error | Independent coverage | Persistent coverage |
|---:|---:|---:|---:|---:|---:|
| 5 | 0 | 6.93 | 7.33 | 79.8% | 78.9% |
| 8 | 0 | 9.21 | 10.11 | 66.2% | 62.5% |
| 5 | 0.7 | 7.83 | 7.13 | 73.9% | 80.0% |
| 8 | 0.7 | 9.92 | 10.02 | 62.2% | 64.2% |

With correctly specified persistence and scan noise, the mean paired error difference was −0.70 millimetres with a simulation standard error of 0.08. With noisier scans the difference was +0.10 with a standard error of 0.09. The latter comparison gives little evidence for ranking the methods. Matching the synthetic generator is an internal consistency test. Clinical accuracy remains unknown.

The two-state Gaussian filter carries the covariance between size in millimetres and dimensionless rate deviation. Each scheduled step multiplies the previous deviation by the forecast correlation and adds independent variability with variance one minus squared correlation. The same deviation contributes to growth over that step. Each visible reading updates both states. A late week 28 report skips the measurement update while retaining both four-week growth steps. The week 32 predictive range includes new measurement noise. Forecast correlation excludes the endpoints −1 and 1 to avoid degenerate updates at zero measurement noise. The case inspector and export include the state history.

Run `node persistence_test.js` for direct conditioning on scan differences, hidden-reading checks and zero-correlation comparisons. Run `node cohort_test.js` and `python cohort_browser_test.py` for baseline regressions, controls, late reports and export reproduction.

## Forecast laboratory · 0.60.0

Open [the paired synthetic cohort](cohort.html) from the pregnancy timeline or surge exercise. The default experiment withholds a week 32 head circumference reading for each of 2,048 synthetic pregnancies. Seed 42 fixes the draws. Both forecasting methods assume a scan standard deviation of 5 millimetres and independent growth deviations. The table changes the generator while keeping the forecasting methods fixed.

| Generated scan spread in millimetres | Adjacent growth correlation | Combined mean absolute error in millimetres | Latest-only mean absolute error in millimetres | Combined coverage | Latest-only coverage |
|---:|---:|---:|---:|---:|---:|
| 5 | 0 | 6.93 | 7.32 | 79.8% | 79.6% |
| 8 | 0 | 9.21 | 10.14 | 66.2% | 64.3% |
| 5 | 0.7 | 7.83 | 7.34 | 73.9% | 80.1% |
| 8 | 0.7 | 9.92 | 10.15 | 62.2% | 64.3% |

Coverage counts withheld readings inside each model's central 80 percent range. Growth correlation alone reversed the error ranking in this run. With both changes, combining readings reduced average error but covered fewer targets. Reusing draws makes the four rows paired experiments, not four independent samples. The standard error uses the sample standard deviation of within-case absolute error differences divided by the square root of the case count.

Each run models one measurement. Week 18 starts from an invented normal distribution with means of 149, 125 or 26 millimetres and standard deviations of 5, 5 or 1 millimetre for head circumference, abdominal circumference or femur length respectively. Growth to weeks 24, 28 and 32 uses the same interval means and spreads as the forecasting code. Each standardized growth deviation after the first equals the preceding deviation times the selected correlation plus an independent standard normal draw scaled by the square root of one minus squared correlation. Independent normal measurement noise applies at all four visits. Optional late reporting excludes week 28 from both estimates. Values are unconstrained and can be physically implausible at extreme settings. No real patients, clinical calibration or biological validation are represented.

Export saves settings, summaries and one inspectable case per condition. Reproduce with `forecastCohort(record.options, record.inspect)` using this code version. Run `node cohort_test.js` for analytical and paired checks and `python cohort_browser_test.py` for mobile navigation and export replay.

## Withheld visit comparison · 0.59.0

Open [the report comparison](surge.html#scanDelays) and enable **Combine visible scans in measurement order**. Choose Clover, encounter 100, week 32, review hour 50, maximum current delay 6 hours, earlier hold 0 weeks and spread 5 millimetres. Switch measurements to reproduce the selected schedule below. Readings at weeks 18 and 24 inform both methods' comparison. The latest-only estimate starts at week 24.

| Withheld week 32 reading | Combined absolute error in millimetres | Latest-only absolute error in millimetres |
|---|---:|---:|
| Head circumference | 0.48 | 1.29 |
| Abdominal circumference | 5.94 | 5.04 |
| Femur length | 0.84 | 0.51 |

These are three measurements from **one invented visit**. Four of seven delay scenarios release the selected report by review. They repeat the same target and earlier readings. Separate plans release none by review, so their error is unavailable. Neither method wins across all three measurements. The comparison cannot establish real-world accuracy.

The simulation reconstructs an estimate for the visit week using readings released strictly before that week begins, even if more readings are visible by review. This retrospective check uses the same 4–6 week growth steps as the scan update model. It does not claim a forecast was actually issued. The target value is used for scoring only after release. The displayed mean absolute error weights scored scenarios by their delay counts, excluding missing estimates and unreleased targets. Each group records the input weeks, signed error (reading minus estimate), absolute error and whether the reading fell in the central 80 percent range. This range includes a fresh independent measurement error in addition to estimated starting uncertainty and subsequent growth variance.

Run `node visit_score_test.js` for the pre-visit cutoff, target substitution, independent mean and variance calculations and weighting. Run `python scan_update_browser_test.py` for score display, invalidation and export replay.

## Combining visible scans · 0.58.0

Open [the report comparison](surge.html#scanDelays). Choose Clover, encounter 100, week 32, head circumference, review hour 50, maximum current delay 6 hours, earlier hold 0 weeks and scan spread 5 millimetres. Check **Combine visible scans in measurement order**. Expand **Scan updates** under a group to inspect the calculation. The chart compares the combined forecasts with latest-only forecasts at the same assumed scan spread. The table retains a zero-spread comparison.

At review four of seven selected-schedule histories include the week 32 reading. In those four histories, the model projects 294.52 millimetres before the reading, gives the fictional 295 millimetre reading 75.8 percent weight and updates the estimated size to 294.88 millimetres with standard deviation 4.35 millimetres. The other three histories use only the readings at weeks 18 and 24. Across all seven, the week 36 centre is 319.16 millimetres with combined readings and 318.88 with the latest alone. A change in centre or width provides no evidence of improved accuracy.

This optional scalar Kalman filter starts at the first visible measurement with the chosen scan variance. For each gap it adds expected growth and independent growth variances using the existing velocity model. Gaps use the fewest whole 4–6 week steps, distributed as evenly as possible with longer steps first. Unsupported gaps restart at the new reading. These intermediate steps are model assumptions, never inserted scans. The new reading's weight equals predicted variance divided by the sum of predicted and measurement variances. Updated variance equals that weight times measurement variance. Variances are in square millimetres. A zero spread reproduces the latest reading. Missing scans contribute no updates.

Each review refits in measurement order with only reports visible by that cutoff. The release-time forecast grid stays fixed when older results arrive late. Independence, unbiased normally distributed errors and a common measurement spread are uncalibrated assumptions. The original latest-only model remains the default.

Run `node scan_update_test.js` for a simultaneous three-state calculation and withheld-reading checks. Run `python scan_update_browser_test.py` for controls, trace visibility, mobile width and export replay.

## Scan spread and reporting delays · 0.57.0

Open [the report comparison](surge.html#scanDelays) and expand the panel. For Aster, encounter 100, week 30, head circumference, set review hour 50, maximum current delay 6 hours, earlier hold 0 weeks and scan spread 5 millimetres. At week 35 the selected schedule has a centre of 315.2 millimetres. The pooled 10th to 90th percentile range changes from 302.2–327.5 with a fixed scan to 300.6–329.1 millimetres with spread.

Each path receives a single zero-mean normal offset at the latest visible reading. The control sets its standard deviation in millimetres, from 0 to 10. The same growth draws are used for both settings. Earlier readings can affect timing and forecast spacing. They are not combined into an estimate of measurement error. The centre is a weighted average of model centres. The range uses nearest ranks after pooling 2,000 simulated values per delay group, weighted by how many histories that group represents. Reused draws do not constitute independent observations. Spread and delay settings are hypothetical.

Coverage matters even if every history contains a reading. For Clover at week 32, femur length, the same review hour and current delay, and independent 12-week earlier holds, 6 of 28 histories cover weeks 34 and 38 and the other 22 cover weeks 36 and 40. No week has complete coverage, so no pooled range is displayed. The selected schedule chart only shows fully covered weeks when spread is positive.

Run `node scan_spread_delay_test.js` to compare weighted ranks with explicit hourly samples and `python scan_spread_delay_browser_test.py` to check chart presence, mobile width, invalidation and export replay. These checks establish behavior of the fictional model only.

## Uncertainty across prenatal visits · 0.56.0

In [the late report comparison](surge.html#scanDelays), choose Clover, encounter 100, week 32 and review hour 50. Set the current maximum to 6 hours and the extra earlier hold to 16 weeks. Toggle **Hold earlier readings together** to compare these fictional assumptions.

| Earlier reporting disruption | Paired histories | Selected schedule without any usable scan | Separate plans without any usable scan |
|---|---:|---:|---:|
| Independent | 28 | 3 of 28 (10.7%) | 7 of 28 (25%) |
| Shared | 14 | 3 of 14 (21.4%) | 7 of 14 (50%) |

Each earlier reading available at review gets either zero or the chosen extra weeks on top of its existing delay. Independent holds give all subsets equal weight. Shared holds give equal weight to holding none and holding all. Unavailable readings stay unavailable. The zero-week default preserves the single-report experiment. Each earlier pattern combines with every current hourly delay, using the same combination in both schedules.

Here the earlier readings are from weeks 18 and 24. A 16-week hold pushes either past review. Both must be missing together with the current report to leave no usable scan. The selected schedule has no current report for three of seven delays. Correlating the earlier holds doubles the fraction without an anchor under these assumptions. These fractions describe enumerated combinations, not measured hospital rates. Forecasts can also be absent at individual weeks because their grids differ.

Run `node multi_delay_test.js` and `python multi_delay_browser_test.py`. Eight- and twelve-week cases use direct earlier queue plans. For sixteen weeks the comparison removes access to the held readings to check forecast equivalence at review only. Export replay uses `reportDelayStudy(replay, d.maxHours, d.priorWeeks, d.shared, d.scanSpread, d.combine)` with the exported delay record as `d`.

## Ultrasound reporting uncertainty · 0.55.0

Open [the late report comparison](surge.html#scanDelays) and expand the panel. Set a maximum additional reporting delay from 0 through 168 whole hours. Both schedules receive the same hold in each paired replay. Equal weighting is an invented stress scenario. It does not estimate real reporting frequencies.

For Aster at week 30, encounter 100, review hour 47, a maximum of 24 hours creates 25 possibilities. The selected schedule has the new reading in one, while separate plans have it in none. At hour 50 the selected schedule has it in four. Earlier reports remain subject to their own holds. Delayed reporting changes forecast inputs only. It does not change physiology, consume another scan slot or depend on blood pack supply.

The comparison groups consecutive delays with the same information at release and review. Each group shows the latest usable scan and conditional forecast centres with simulated 10th and 90th percentiles in millimetres. The summary weights centres by the number of delays in each group. Missing weeks stay unavailable when coverage is partial. The original single-report comparison showed group percentiles only. Version 0.57.0 also pools fully covered weeks.

The individual export includes the delay groups and summaries. Changing the reporting delay alone retains an existing inventory comparison. Run `node report_delay_test.js` to compare groups to individual hourly queue replays and `python report_delay_browser_test.py` for mobile controls and export reproduction in Edge.

## How much demand history to keep · 0.54.0

Open [Inventory across visits](surge.html#stockHistory), expand the comparison, enable **Compare 128 paired demand histories** and **Test a sudden change in competing demand**, set **Recent intervals to retain**, then click **Compare delivery levels**. Compare the rows for discarding or keeping usable packs. The field accepts 1 through 10,000 whole intervals and defaults to four.

Each site counts extra requests in its last chosen number of intervals, including requests that found no stock. A dispatch sees only earlier intervals. Both forecasts start with the same prior weight, equivalent by default to four intervals at a 20 percent request probability. Response time measures hours from the demand change to the first later dispatch where the mean estimate differs from the unchanged comparison by at least half the imposed change in its direction. A missing crossing says nothing about later weeks.

In the example below, Ridge changes from 20 to 90 percent at interval eight. With carryover and seed 42, the full history never crossed halfway by review. Four intervals crossed at week 30 after 1,661 hours. Six crossed at week 26 after 1,008 hours. These are dispatch times, not continuous measurements.

| Missed scheduled starts with carryover | Full history | Four intervals | Six intervals |
|---|---:|---:|---:|
| Changed demand, exploratory seed 42 | 42 | 44 | 18 |
| Changed demand, seeds 100 through 115 | 651 | 798 | 369 |
| Steady demand, seeds 100 through 115 | 23 | 25 | 25 |

Run `node recent_test.js --sensitivity` to repeat the additional 16 batches of 128 histories each. The output lists full, four and six in that order. Six intervals missed fewer starts than full history in all 16 changed-demand batches. Under steady demand, full history missed two fewer in aggregate. The extra seeds vary random draws within one fictional network. They cannot establish an optimal window, clinical benefit or performance at another site.

## Sudden demand changes · 0.53.0

Open [Inventory across visits](surge.html#stockHistory), expand the comparison, enable **Compare 128 paired demand histories**, check **Test a sudden change in competing demand**, and click **Compare delivery levels**. The default change raises Ridge’s chance of an extra request from 20 to 90 percent starting at interval eight. That interval occurs at the week 20 dispatch. The decision at that hour precedes requests, so week 26 is the first dispatch that can use the changed observations.

| Carryover experiment | Missed starts across histories | Histories fully covered | Histories with selected result |
|---|---:|---:|---:|
| Original demand, fixed estimate | 1 | 127 | 127 |
| Original demand, updating estimate | 1 | 127 | 127 |
| Changed demand, fixed estimate | 118 | 13 | 13 |
| Changed demand, updating estimate | 42 | 89 | 90 |

Each row uses 128 fictional second-set histories. The demand change affects only the stress comparison. Initial allocations and first-set thresholds remain fixed. Each original and changed pair uses the same underlying draws, with a different event threshold only from the chosen interval onward at the chosen sites. A shared draw can cross different thresholds when only one site changes. Both dispatch rules see usable inventory and the schedule. Only the updating rule revises event estimates. The actual change time and probability are withheld from both rules.

The visit table averages estimated chances across the selected sites and histories. Estimates cannot update from an event with zero extra packs. A change after the review has no effect. This synthetic scenario does not establish a general advantage for updating. The 660-hour example below shows a counterexample. Individual exports include the settings under study.shift, timing under study.change and per-history outcomes. Run node shift_test.js and python shift_browser_test.py for paired inventory reconstruction, same-hour exclusion, scope, mobile controls and export replay.

## Updating demand forecasts from observed requests · 0.52.0

In [Inventory across visits](surge.html#stockHistory), set lifetime to 660 hours, enable **Compare 128 paired demand histories** and click **Compare delivery levels**. Keep the simulated chance at 20 percent. Change **Forecast chance** to test the same histories with a different starting estimate. The trace shows how many earlier intervals and extra requests each site had observed at dispatch.

| Starting estimate | Absolute error in packs, fixed → updated | Missed scheduled starts with carryover, fixed → updated |
|---|---:|---:|
| 0 percent | 899 → 845 | 7,666 → 7,614 |
| 20 percent | 781 → 793 | 7,552 → 7,580 |
| 100 percent | 3,709 → 1,861 | 7,200 → 7,495 |

Errors sum absolute differences between forecast and actual competing pack counts across sites, visit windows and 128 histories. A smaller error can coexist with more missed starts. These are synthetic comparisons. Neither rule is promoted automatically.

The starting estimate has the weight of four intervals by default. At each site add the number of observed event intervals to the starting probability multiplied by that weight. Divide by the weight plus observed intervals. With no observations use the starting estimate. Each history starts fresh. An event means requested packs exceeded fixed demand. The model assumes even unfilled requests are recorded. Same-hour events enter only later estimates. If extra quantity is zero there is no observable event signal. Each reported forecast window ends before new stock expires. Earlier observations outside those windows still inform the next estimate.

Run node learned_demand_test.js to reconstruct earlier requests and errors, node dispatch_window_test.js for inventory replay and python delivery_study_browser_test.py for control changes, mobile rendering and export checks.

## Forecast competing requests at dispatch · 0.51.0

Open [Inventory across visits](surge.html#stockHistory), set the pack lifetime to 660 hours, enable **Compare 128 paired demand histories** and click **Compare delivery levels**. The forecast chance initially matches the simulated event chance. Change only the forecast chance to replay the same second-set histories under a different expectation. Changing earlier controls resets the study controls.

In the default carryover example with this lifetime, the expiration rule misses 7,666 scheduled starts across 128 histories. Adding the 20 percent demand forecast reduces that count to 7,552. Both rules make the selected result available in 103 histories. With zero forecast chance and zero fixed competing demand, the two rules agree. These simulated counts do not establish prediction accuracy or a preferred hospital policy.

At each visit and site, the forecast counts fixed competing requests plus the cumulative expected extra quantity rounded to the nearest pack, with half packs rounded up. Rounding restarts at each delivery. The estimate stops before the new delivery expires or at the review cutoff, whichever comes first. At simultaneous arrivals the scheduled jobs take priority. The rule matches projected demand against carried packs in expiration order and redirects incoming packs only. The later actual counts use the same window and include unmet requests. The display sums positive and negative errors separately across site and visit windows. The starting allocation still uses the original synthetic demand model.

Run node demand_projection_test.js for forecast isolation, node dispatch_window_test.js for chronological accounting, and python delivery_study_browser_test.py for control changes, trace rendering and export replay.

## Expiration at scheduled start times · 0.50.0

Open [Inventory across visits](surge.html#stockHistory), enable **Compare 128 paired demand histories**, change lifetime in hours and click **Compare delivery levels**. The expiration check matches usable carried packs to scheduled starts in earliest-expiration order. A pack expiring at a start hour is unavailable. Starts at or after the incoming stock expires are excluded from projected reachable demand. The dispatch rule moves only incoming packs and keeps the same total. The trace shows both decisions for each visit. Their carried inventories can differ after earlier decisions.

| Fictional lifetime | Missed scheduled starts, dispatch count → expiration check | Selected report available, dispatch count → expiration check |
|---|---:|---:|
| 12 hours | 9,088 → 8,960 | 0 → 0 |
| 660 hours | 7,622 → 7,666 | 0 → 103 |
| 5,000 hours | 3 → 3 | 126 → 126 |

Rows use carryover, the default shared limit and 128 second-set histories per lifetime. Refit the initial split for each lifetime. Compare rules within a row. The 660-hour case shows that an individual gain can coincide with more missed starts across the network. Neither rule anticipates future competing draws. The comparison assumes a known schedule through the selected cutoff, equal lifetimes for new deliveries and no transfers of stock already at a site. There is no clinical interpretation.

Run node dispatch_window_test.js for expiration boundaries and chronological stock replay, node redirect_test.js for the original rule and python delivery_study_browser_test.py for trace controls, mobile width and export reconstruction.

## Adjusting deliveries at each visit · 0.49.0

Open [Inventory across visits](surge.html#stockHistory), enable **Compare 128 paired demand histories** and click **Compare delivery levels**. Under **Adjust each delivery at dispatch**, pick a stock policy and a second-set history. The trace shows the stock usable when each queue opens, scheduled starts through the review cutoff and incoming packs before and after redirection. The first changed history is selected when one exists.

| Default stock policy | Changed deliveries out of 512 | Missed scheduled starts, fixed → adjusted | Histories fully covered, fixed → adjusted |
|---|---:|---:|---:|
| Keep | 2 | 3 → 1 | 125 → 127 |
| Discard | 128 | 8,704 → 8,608 | 0 → 0 |

For discard, Harbor gained 128 starts but Valley lost 32. Totals pool the same 128 synthetic histories. The adjusted rule begins each visit with the split fitted under the shared supply limit. It assumes the scheduled queue is known. After removing expired or discarded stock it moves one incoming pack from the largest surplus to the largest deficit until no eligible pair remains. Ties use Harbor, Valley, Ridge order. Each site can receive at most 1,000 packs. Existing stock stays local. This rule does not anticipate subsequent expiration or competing demand and can worsen local access. It has no established clinical interpretation.

The individual export includes adjusted outcomes and decisions for each evaluation history and stock policy. Run node redirect_test.js for edge cases, node partial_access_test.js for chronological accounting and python delivery_study_browser_test.py for the mobile trace and export replay.

## Partial access under scarcity · 0.48.0

Open [Inventory across visits](surge.html#stockHistory), expand the comparison, enable **Compare 128 paired demand histories** and click **Compare delivery levels**. Under **Who gets a scheduled start?**, all three rules send the same quantity per visit within a stock policy. The comparison uses the shared-limit allocation’s actual total, excluding any unused reserve.

| Default carryover split | Harbor / Valley / Ridge packs | Missed starts across 128 histories | Histories with selected result | Histories fully covered |
|---|---|---:|---:|---:|
| Coverage targets | 19 / 7 / 7 | 3 | 126 | 125 |
| Even | 11 / 11 / 11 | 3,534 | 128 | 0 |
| Proportional to scheduled starts | 21 / 6 / 6 | 160 | 71 | 53 |

The even split supplies the selected Ridge result in two additional histories while leaving 3,534 Harbor starts without packs. Site bars show supplied starts divided by scheduled starts across the second set. The denominator covers assigned jobs due to start through the review, including earlier visits. Sites without scheduled starts have no rate. A supplied start can have a pending or missing result. Competing departmental requests count separately. These synthetic comparisons do not measure health outcomes or establish an equitable allocation.

The proportional rule weights sites by scheduled starts through the cutoff. The even rule gives sites equal weight. Both fix sites reaching 1,000 packs, redistribute the remainder and round using largest fractional remainders with ties in Harbor, Valley, Ridge order. Zero remaining weight leads to equal shares. Splits are fixed before the second set is drawn. Individual exports include per-trial site starts and aggregate access under each policy. Run node partial_access_test.js to check totals, rounding and chronological replay, and python delivery_study_browser_test.py to check mobile display, invalidation and export reconstruction.

## Shared delivery limit · 0.47.0

Open [Inventory across visits](surge.html#stockHistory), enable **Compare 128 paired demand histories**, set the shared limit in packs per visit and click **Compare delivery levels**. Only the shared-limit comparison applies this ceiling. The split repeats at each visit. Unsent packs do not increase a later delivery limit.

With the default synthetic assumptions and carryover, 33 packs split into 19 at Harbor, 7 at Valley and 7 at Ridge. The first set covers 126 histories jointly, with Harbor and Ridge each one below their local target of 128. The second set covers 125 histories jointly. A limit of 36 permits the 35-pack split that meets every first-set target and covers 127 second-set histories. One pack remains unused per visit.

The model uses the minimum feasible split when it fits. Under scarcity it minimizes the largest shortfall in covered histories across the joint target and three local targets. Ties favor joint coverage, summed local coverage, fewer packs and then smaller Harbor and Valley quantities. Only thresholds where coverage changes need enumeration. Remaining packs go one at a time to sites below target, preferring lower first-set coverage, then fewer allocated packs, then Harbor, Valley and Ridge in that order. Coverage counts can hide large differences in partial service. Second-set totals show missed scheduled starts and shortages for other departments separately. This hypothetical rule does not optimize clinical outcomes or guarantee equitable access.

The export stores study.cap, capped allocations, second-set outcomes and unused quantities. A null pack gap means the targets exceed what the model can cover even at 1,000 packs per site. Run node capped_allocation_test.js for exhaustive comparisons and python delivery_study_browser_test.py for mobile display, limits, invalidation and export replay.

## Local coverage targets · 0.46.0

Open [Inventory across visits](surge.html#stockHistory), expand the comparison, enable **Compare 128 paired demand histories** and click **Compare delivery levels**. The default joint target is 122 histories. The additional comparison sets each site's minimum at 128. Set any local target to zero to remove that requirement. A site counts a history when every scheduled start and competing request there is supplied through review. Network coverage requires all sites to succeed in the same history.

| Default carryover policy | Harbor packs | Valley packs | Ridge packs | Total per visit | First set covered | Second set covered |
|---|---:|---:|---:|---:|---:|---:|
| Joint target alone | 19 | 7 | 7 | 33 | 126 | 125 |
| With local targets | 20 | 7 | 8 | 35 | 128 | 127 |

Valley still has one shortage history in the second set. The targets constrain the first set only. Both sets use fictional demand, inventory and timing assumptions. These counts do not establish real-world service levels.

For each site the requested rank of its local thresholds gives a lower bound, including locally feasible histories where another site cannot cover demand. The split search applies these bounds before minimizing total packs under the joint target. Without inter-site transfers or a shared stock ceiling, an unattainable target can be identified from maximum local or joint counts. The individual export includes study.floors and both comparisons. Run node local_coverage_test.js for exhaustive small-case comparisons and python delivery_study_browser_test.py for asymmetric targets, invalidation, mobile layout and export reconstruction.

## Site-specific delivery comparison · 0.45.0

Open [Inventory across visits](surge.html#stockHistory), expand the comparison, enable **Compare 128 paired demand histories** and click **Compare delivery levels**. For the default target of 122 fully covered histories, the first set determines two allocations per policy. Each repeats the same quantities at every visit. The second set tests them without refitting.

| Policy | Equal total per visit | Harbor | Valley | Ridge | Split total per visit | First set covered by split | Second set covered, equal → split |
|---|---:|---:|---:|---:|---:|---:|---:|
| Discard | 180 | 60 | 21 | 22 | 103 | 128 | 128 → 128 |
| Keep | 57 | 19 | 7 | 7 | 33 | 126 | 128 → 125 |

In the second set the carryover split left one history short at Valley and two at Ridge. The selected report was available in 126 of 128 histories. Counts by site can overlap. The objective minimizes total delivery subject to joint coverage in the first set. It has no per-site fairness constraint. These fictional quantities do not establish procurement needs.

Each site draws from its own inventory with no transfers. The simulator searches whole deliveries up to 1,000 packs at each site. For each pair of observed Harbor and Valley thresholds, it takes the target-ranked Ridge threshold among histories covered at both other sites. Coverage only changes at observed thresholds. Equal totals favor higher first-set coverage, then lower Harbor and Valley amounts in that order. The export includes per-site thresholds, allocations and second-set shortage sites. Run node site_allocation_test.js for exhaustive small cases and an independent cumulative-demand check on the default long-lived stock. Run python delivery_study_browser_test.py for display, invalidation and export replay.

## Delivery levels on a second set of demand histories · 0.44.0

Open [Inventory across visits](surge.html#stockHistory), expand the comparison, enable **Compare 128 paired demand histories** and click **Compare delivery levels**. In the default exercise the target is full network coverage in at least 122 of the first 128 histories. A run counts only if all scheduled starts and competing requests through the selected review have packs. Unassigned encounters have no scheduled starts. The selected maternal result is reported separately.

| Policy | Packs per site per visit | First set with one fewer pack | First set covered | Second set covered |
|---|---:|---:|---:|---:|
| Discard leftovers | 60 | 100 | 128 | 128 |
| Keep usable packs | 19 | 92 | 127 | 128 |

Each policy uses one equal delivery for all sites and visits. For each first-set history the simulator searches whole quantities from zero through 1,000. It sorts the feasible minimums and takes the requested rank. If fewer histories are feasible, the result is **No fit**. The two quantities are frozen before testing the current and trial deliveries on a second set. The demand generator offsets its interval keys by 65,536 for the second set, beyond the modeled timeline. The same seed reproduces both sets. Changing settings and repeatedly inspecting the second set makes it part of exploration. Neither set is evidence of real hospital demand or clinical accuracy.

The individual export stores the target, first-set thresholds, second-set outcomes and summaries under study. Recompute after changing inputs. An absent comparison exports null. Run node delivery_study_test.js and python delivery_study_browser_test.py to check minimums, second-set reconstruction, zero demand, infeasibility, input changes, mobile layout and export replay.

## Variable demand across visits · 0.43.0

Open [Compare blood count inventory across visits](surge.html#stockHistory) and enable **Compare 128 paired demand histories**. Keep the default 100 encounters, six packs per site per visit, no fixed competing requests and a 168-hour interval. Seed 42 with a 20 percent chance of one extra pack per site per interval produces 58 runs with the selected maternal result available when usable stock carries forward. Discarding leftovers produces zero. Neither policy covers every network request in any of these runs. These synthetic frequencies do not estimate real hospital demand or clinical outcomes.

Each interval adds either zero or the selected extra quantity to each site's fixed requests. A deterministic integer mixing function uses the seed, run number, site and interval number. The synchronized option uses a single draw for all sites. Inventory policies share draws within a run. Existing timing rules still apply, including expiration before consumption and priority for scheduled starts over simultaneous competing requests. Changing the review cutoff preserves earlier draws for the same history. Shortage summaries use nearest-rank percentiles. The minimum equal deliveries in the fixed comparison exclude random extras.

Individual exports include the options, all paired outcomes and summaries under ensemble. Disabled or invalid experiments export null. Run node stock_ensemble_test.js and python stock_ensemble_browser_test.py to check fixed endpoints, timing, reproducibility, synchronization, mobile layout and export reconstruction.

## Competing inventory demand across visits · 0.42.0

In [Individual replay](surge.html#stockHistory), expand **Compare blood count inventory across visits**. With the default 100 encounters, set Ridge to one pack every 168 hours. Leave the other sites at zero. At the selected review, Ridge has supplied 16 of 18 requests from other departments under the carryover policy. Encounter 100 now lacks a pack. The minimum equal delivery covering all sites through this review is 17 packs per site per visit with carryover, or 59 when discarding usable leftovers. These values depend on the fictional schedule and the review cutoff.

The first competing request falls one interval after the first queue opens. The clock continues across visits. At a common hour, expired stock leaves first, the discard policy removes leftovers on delivery, new stock arrives, scheduled starts take priority, then other departments draw packs. They use separate testing capacity. Missed requests do not carry forward. The ledger separates scheduled use, other use and both kinds of shortage.

For each policy a binary search compares whole deliveries from zero through 1,000. With earliest expiration first and no storage ceiling, adding packs cannot reduce coverage of fixed requests. A null minimum means no tested delivery size can cover every request under these assumptions. The search excludes unassigned encounters and requests after the review hour. It does not estimate future demand or prescribe hospital stock.

Run node background_stock_test.js for independent hourly reconciliation and exhaustive minimum comparisons on selected fixtures. Run python background_stock_browser_test.py for controls, mobile layout and replay from exported settings.

## Blood count inventory across successive visits · 0.41.0

Open [Individual replay](surge.html#individual) and expand **Compare blood count inventory across visits**. The default exercise gives each of three sites six packs at the start of each visit queue, with a fictional lifetime of 5,000 hours. The three earlier queues each consume three Harbor packs. Ridge carries 18 into the week 30 queue. Together with six new packs, that covers encounter 100 at position 21. Discarding leftovers leaves the request unfilled. Shortening lifetime to 24 hours leaves it unfilled in both runs.

Earlier queues use every scheduled encounter in their visit plan. The selected queue uses all assigned surge encounters. Its network hour zero precedes the selected visit by the selected encounter’s arrival offset in hours. Each site uses the earliest expiring pack first. A pack expiring at the start hour is unusable. Missed starts consume nothing and do not carry forward. Closing stock includes expiration up to the hour before the next delivery, or through the selected review for the last queue. Earlier release times include configured blood report holds.

This is an isolated inventory comparison. No intervening demand, transfers, storage limits or other deliveries are modeled. The independent ultrasound projection and other supply experiments keep their own assumptions. The individual export includes both ledgers and report outcomes under stock, or null for invalid inventory inputs. Run node visit_stock_test.js and python visit_stock_browser_test.py for conservation, exact cutoffs, access changes, mobile layout and replay.

## Earlier visits in the shared queue · 0.40.0

Open [Individual replay](surge.html#individual), choose Clover, week 24, encounter 100 and head circumference. Expand **Earlier visits and report delays**. Set the week 18 ultrasound hold to six weeks. At ten hours since arrival the earlier scan is still pending, while the fictional maternal hemoglobin result is available. At hour 11 the earlier scan releases and the forecast can start from 149 millimetres. Set that earlier budget to zero to remove access to both services. Reset restores default plans for this history.

Alternatively save a fictional visit snapshot in [Visit replay](encounter.html?case=1&visit=1) and load it under earlier visits. The file must reproduce locally. A successful import replaces that fictional history’s plans, defaults later visits and selects the next visit, capped at the final visit. Only visits before the selected one use these plans. The surge queue controls the selected visit. Earlier visits use independent encounter queues with their own budgets, referral settings and report holds. Their inventory does not carry forward. Changing the current scenario does not rewrite earlier visits.

Arrival at the selected visit defines the start of its gestational week. Earlier release times use hours since week zero. The network clock remains separate. A late older result can become visible without revising an already issued current scan forecast. The individual export includes prior plans, earlier scan history, maternal history and review time. Run node prior_visits_test.js and python prior_visits_browser_test.py to reproduce the release, withholding, snapshot and replay checks. All readings remain fictional.

## Individual reports under shipment delays · 0.39.0

Open [Individual replay](surge.html#individual) with the default 100 encounters. Leave encounter 100 selected and set the review to 15 hours after arrival, network hour 34. Change the [shipment destination](surge.html#transportPanel) to Ridge, leaving departure at hour 12 with 16 hours of extra travel. The scheduled scenario releases the fictional result at network hour 34 under the plan that anticipates receiving space. The delayed shipment moves release to hour 46. Set elapsed time to 27 hours to see the result. A delay to Harbor instead leaves this Ridge queue unchanged. The earlier expiration and storage table uses different dispatch rules, so its starting times can differ.

For a false alert, select encounter 86 at 46 hours since arrival. Set depot stock to 100, burst hour to 25, holdback to zero and new stock lifetime to 72 hours. Select Harbor at hour 12 with zero actual delay. Disable exact reporting and report 16 extra hours with zero notice lag, no follow-up and immediate arrival confirmation. In the Harbor burst row, the first report alone leaves this encounter unfilled. Confirmation restores the simulated report at network hour 63.

Each column uses its own queue starts and reveals a reading only at its simulated release. The comparison models logistics alone. The individual export includes transport inputs and outcomes alongside reviews and limits. Invalid transport settings clear the transport table and set transport to null. Run node blood_transport_test.js and python blood_transport_browser_test.py for the two examples, unaffected sites, invalidation, mobile layout and reconstruction from exported inputs.

## Individual reports with expiration and storage · 0.38.0

In [Individual replay](surge.html#individual), keep encounter 100 and set elapsed time to 18 hours. This is network hour 37. With the default inventory, the scheduled Ridge report is available under both dispatch policies. Reduce [Ridge capacity](surge.html#storagePanel) from 30 to 5 packs. The expiration-only comparison retains the report, while the limited site leaves that request unfilled. Restore capacity and reduce [new stock lifetime](surge.html#expiryPanel) to one hour. The scheduled request then goes unfilled even with unrestricted storage.

Each row follows the encounter’s position in its own scenario. Fixed dispatches retain the resupply plan. Revised dispatches consider expiration at later reviews. Neither reroutes after storage refusals in this comparison. Refusal counts cover the full site and run. Future release hours are schedule outcomes, and current readings are shown only from their release hour. This exercise excludes subsequent transport experiments and has no established clinical interpretation.

Individual exports include limits with lifetimes, capacities and per-policy outcomes. Invalid expiration or storage inputs clear this comparison and set limits to null while leaving independent results available. Run node blood_limits_test.js and python blood_limits_browser_test.py for timing, withholding, capacity changes and export replay.

## Individual blood reports across repeated dispatches · 0.37.0

Open [Individual replay](surge.html#individual) with the default 100 encounters and Aster at week 30. Encounter 100 arrives at network hour 19. Set hours since arrival to 17, then 18. The scheduled scenario has no pack for that encounter from existing stock. With the default depot delivery, the fictional maternal result becomes available at network hour 37. In the Ridge burst scenario, 20 additional requests move the encounter from position 21 to 41. The report appears at network hour 54, or 35 hours after the original arrival.

Both columns include repeated dispatches. Each scenario reconstructs the blood count queue and locates the original encounter number before looking up the corresponding start. The comparison keeps the network review hour fixed even for earlier arrivals. Future report hours describe the simulated schedule. Only released measurements are read. Scenarios carry no probability weights. Expiration, storage and subsequent transport experiments remain separate.

The individual export adds reviews with the scenario inputs and both outcomes. Its times are network hours, while the first shipment comparison uses hours since arrival. Test with node blood_reviews_test.js and python blood_reviews_browser_test.py. These exercise cutoffs, invalid inputs, a delivery outside the review window, mobile layout and export reconstruction.

## Individual maternal blood results under supply constraints · 0.36.0

In [Individual replay](surge.html#individual), keep the 100-arrival preset and Aster’s week 30 visit. Select encounter 1, set opening packs to zero in [inventory](surge.html#supply), and review at hour 20 after arrival. The Harbor blood count originally scheduled to report at hour 8 now starts at hour 13 and reports at hour 21. The invented maternal hemoglobin reading of 118 grams per litre appears only at release. Closing the Harbor road by setting its capacity to zero leaves this encounter without a pack. With an open road, adding one travel hour shifts release to hour 22. The independent ultrasound projection stays unchanged at the same review time.

This comparison uses the selected queue, opening stock and first depot shipment only. Later replenishment, expiration and additional demand experiments are separate. The pack model keeps the original order and uses one fictional pack per blood count. No pack describes an unfilled assignment in this scenario. Unassigned means no affordable complete service plan was found. Neither provides a measurement. Earlier readings are assumed available. No physiological response or diagnostic inference is modeled.

The individual export keeps the queue-only snapshots in replay and adds inventory settings and the supply-adjusted blood result in blood. Use the latter for the maternal report. Reproduce with node individual_blood_test.js and python individual_blood_browser_test.py.

## Individual projections in a shared queue · 0.35.0

Open [Individual replay](surge.html#individual). In the 100-arrival preset, encounter 100 arrives at network hour 19. Compare Aster’s fictional week 30 head circumference at 46, 47 and 104 hours after arrival. At hour 46 both plans still use the week 20 reading. At hour 47 the selected schedule releases the 281 millimetre reading. Separate plans release it at hour 104. The projections then agree. The difference between schedules measures information availability, with no modeled biological effect of waiting.

Change encounter number, fictional history, visit, measurement or elapsed hours. Earlier recorded scans are assumed available. Unassigned encounters retain earlier history. Missing values stay missing even after a report returns. The display uses the existing 2,000-path encounter model with independent increments. It does not infer disease or treatment, account for supply interruptions or establish individual prediction accuracy. A report beyond the 168-hour replay window remains pending throughout that window.

Export individual replay saves the queue inputs, selection, both visit snapshots and projections. Recompute using the same source version and fictional fixtures. Run node surge_projection_test.js and python surge_projection_browser_test.py to check the arrival offset, release cutoffs, missing readings, partial assignments and export replay.

## Receiving-site confirmation · 0.34.0

In [Diagnostic surge](surge.html#recoveryPanel), use the Harbor burst setup below with **zero** actual extra travel hours, a first report of 16 extra hours, zero report lag and follow-up disabled. The shipment arrives at hour 13. In this synthetic example, an immediate receipt changes network unfilled requests from 32 to 20. At 11 hours of confirmation lag the receipt still reaches the hour 24 review. At 12 hours it misses that review and the next opportunity is hour 28. The earlier dispatch changes from five packs to four even though both runs end at 20 unfilled.

The comparison uses the service check and any enabled follow-up. A confirmation takes precedence over estimates at the same hour and later. It reveals the arrival time alone. When it clears a false alert, pending usable packs can leave with the next scheduled dispatch. Accepted, refused and expired pack counts are retrospective. Simultaneous arrivals use earliest expiration then departure order. A missing trip has no receipt. These are fictional scenarios without calibrated probabilities or clinical meaning.

Run node receipt_test.js and python receipt_browser_test.py for timing, conflicting reports, site accounting and browser export replay. The delay response export retains the earlier comparisons and adds confirmed with the selected lag, decision history and receipt per scenario.

## Follow-up reports and dispatch cutoffs · 0.33.0

Open [Diagnostic surge](surge.html#supply) with 100 arrivals. Set shared depot packs to 100, additional requests at hour 25, holdback to zero percent and new inventory lifetime to 72 hours. Select Harbor, departure hour 12, 17 extra travel hours and Harbor burst. Under delay notification, uncheck **Report the actual delay** and enter 16 reported extra hours. Leave the first report lag at zero. Enable **Compare a follow-up report** and set the revised estimate to 17 hours.

| Follow-up after first report | Received at hour | First decision using update | Packs sent at hour 28 | Network unfilled |
|---|---:|---:|---:|---:|
| No follow-up | — | — | 0 | 46 |
| 16 hours | 28 | 28 | 12 | 33 |
| 17 hours | 29 | 32 | 0 | 46 |

A follow-up replaces the estimate at the beginning of its report hour. The revised estimate is the total extra travel time, not an increment. The selected shipment itself cannot change. Projected inventory is rebuilt from prior departures, including lots previously expected to expire on the road. Physical arrivals are scored separately. Setting the follow-up estimate to zero cancels the response. Held stock that has not expired can leave on the next eligible decision. There is no automatic receipt confirmation.

The timing table groups whole hours after the first report by the next opportunity to change a shipment. Each range has one decision history for the selected scenario. A decision can use an update without changing the shipment quantity. The earlier example establishes a cutoff for this fictional schedule only. It does not establish that updates always improve outcomes.

**Export delay response** includes the optional revised service policy for all scenarios and the timing comparison for the selected scenario. Run `node correction_test.js` and `python correction_browser_test.py` for all 169 follow-up times across five estimates, unchanged earlier departures, cancellation, expiration reversals and browser export replay.

## Inaccurate delay reports · 0.32.0

Open [Diagnostic surge](surge.html#supply) with 100 arrivals. Set the depot to 100 packs, additional requests at hour 25, holdback to zero percent and new stock lifetime to 72 hours. In the unexpected delay panel choose Harbor, departure hour 12 and Harbor burst. Set the actual extra travel time to 17 hours. Keep report lag at zero. Uncheck **Report the actual delay** and set reported extra travel hours to 16.

| Actual extra hours | Reported extra hours | Network requests unfilled with the service check |
|---:|---:|---:|
| 17 | 17 | 33 |
| 17 | 16 | 46 |
| 17 | 0 | 33 |
| 0 | 16 | 32 |
| 0 | 0 | 20 |

The scheduled arrival is hour 13. Reporting hour 29 instead of hour 30 changes the projected order of receipts. The service check can then hold stock that would have been useful. These results depend on the scenario, storage rules and inventory lifetimes. They do not assign probabilities to report errors.

The report lag controls when the estimate becomes available. A zero estimate means no delay response, even for a physically late trip. A positive estimate can trigger a false alarm. The depot gets no later correction or receipt confirmation, even if an arrival would ordinarily have been noticed. The original shipment and all decisions before notification remain fixed. Decision projections use the reported travel time. Physical arrival times are added to exported loads after the final decision and used to score outcomes. The exact-report comparison is retrospective and uses the same lag and realized travel time.

The delay response export includes the reported delay for each policy, the exact service comparison and actual shipment arrivals. Run `node recovery_test.js` and `python recovery_browser_test.py` for fixed-report decision invariance, independent physical queue simulation, false alarms, missing reports and export replay.

## Delay notifications and response · 0.31.0

Open [Diagnostic surge](surge.html#supply) with 100 arrivals. Set depot packs to 100, additional requests at hour 25, holdback to zero percent and new stock lifetime to 72 hours. Under **What if one shipment arrives late?** choose Harbor, departure hour 12 and Harbor burst. Compare two adjacent extra travel times with report lag set to zero.

| Network requests unfilled | Frozen dispatches | Space check | Space and service check |
|---|---:|---:|---:|
| 16 extra travel hours | 43 | 44 | 44 |
| 17 extra travel hours | 33 | 44 | 33 |

At 17 extra hours the corresponding numbers of refused packs are 12, zero and 11. Reducing refusals can increase shortages when previously committed inventory has less useful lifetime than a later lot. The service check prevents that particular loss, but both responses lose one start in the 16-hour example. Neither policy guarantees an improvement.

Report lag counts from the affected departure. A report gives the exact revised arrival hour. The affected shipment and earlier decisions are immutable. For later departures or review times, a report at the decision hour is usable immediately. For example, lag 16 gives a report at hour 28 and lag 17 gives a report at hour 29. The next eligible decisions are at hours 28 and 32 respectively. With no delay, no shipment or a report after the final decision, the replay retains the original trips.

Each lot becomes available for revision only at its original departure. The space check uses requests eligible by the decision hour, including previously queued work, and simulates already committed arrivals. It limits each candidate lot to avoid increasing projected refusals. The service check compares that reduced amount against the entire candidate lot and retains the full amount if reducing it would remove a projected start or postpone one. Both responses skip lots that cannot arrive before expiration. Held packs remain reserved for this destination. Later departures and reviews can release them. Other sites, their inventory and trip timings are frozen. Unsent packs still held at the audit hour are distinguished from those that expired.

**Export delay response** includes the upstream inputs, disruption, decision records and results for both policies. Run `node recovery_test.js` and `python recovery_browser_test.py` for independent hourly queue comparisons, notification boundaries and browser replay. This is a fictional timing experiment with no real dispatches or clinical validation.

## Unexpected shipment delays · 0.30.0

Open [Diagnostic surge](surge.html#supply) with the 100 arrivals preset. Set shared depot stock to 100, the hour of additional requests to 25, the share held back to zero percent and the lifetime of new stock to 72 hours. Leave storage at 30 spaces per site. Under **What if one shipment arrives late?** choose Harbor, departure hour 12 and the Harbor burst scenario. The chart replays every whole-hour delay from zero through 48. Each point is a separate hypothetical run with identical dispatch decisions.

| Extra hours | Arrival hour | Network requests unfilled | Harbor packs refused | Harbor packs expired in transit |
|---:|---:|---:|---:|---:|
| 0 | 13 | 20 | 0 | 0 |
| 16 | 29 | 43 | 12 | 0 |
| 17 | 30 | 33 | 12 | 0 |
| 35 | 48 | 50 | 0 | 30 |

At hour 29 in the 16-hour delay run, Harbor has one pack left and receives 41 usable packs. Only 29 fit. The earlier-expiring lot has priority among simultaneous receipts. With one extra hour of delay, the longer-lived packs from the hour 28 departure arrive first and keep their storage spaces. This change in the mix of accepted stock explains why the shortage curve can fall. It depends on the fictional receiving rule.

The delay applies only to packs on the selected departure to the selected site. Trip times can overlap or reverse. The depot does not learn of the delay or revise later dispatches. The audit adds 48 hours to the prior cutoff for all points. Packs that expire at arrival count as expired in transit. Wait changes compare requests served in both runs. Gained and lost starts are separate. No probabilities are assigned to the delays.

**Export delay comparison** includes the upstream inputs, selected scenario, all delay curves and selected-delay receipts. Run `node transport_test.js` and `python transport_browser_test.py` to reproduce the independent hourly comparisons, receipt boundary checks, mobile layout and browser export replay.

## Check receiving space before dispatch · 0.29.0

Open [Diagnostic surge](surge.html#supply) with the 100 arrivals preset. Set depot stock to 100 packs, the additional request hour to 25, the share held back to zero percent and the lifetime of new stock to 72 hours. Leave each site at 30 storage spaces. Under **Will the deliveries fit?** select Harbor burst. Scroll to **What if the depot checks space before sending?** to compare the revised expiration policy with the same policy constrained by projected space.

| Harbor burst, 120 requests | Check at receipt | Check before dispatch |
|---|---:|---:|
| Packs refused | 33 | 0 |
| Packs expired across the network | 15 | 40 |
| Packs used | 92 | 100 |
| Requests unfilled | 28 | 20 |

Both policies start with the same opening and depot stocks and receive the same replenishment. The first Harbor shipment shrinks from 54 to 30 packs. Later reviews send five, eleven, four and four packs to Harbor at hours 24, 28, 32 and 36. Eight requests gain starts. Avoiding refusals does not eliminate waste. In this example all 40 expired packs under the space check expire at the depot.

The original schedule supplies the first shipment targets. For each decision, replay only requests eligible by departure against earlier commitments, including stock still in transit. Project storage after removing expirations at the arrival hour and before that hour's service. Limit the shipment to that space. Withheld packs stay at the depot and can compete for future review shipments if still usable. The first two trips can only shrink. Subsequent reviews retain the existing expiration, demand ordering and cumulative route constraints. Initial trips can still expire in transit. The policy assumes unchanged travel times, no overtaking, known storage capacities and no unscheduled incoming stock.

The storage export includes both comparisons, departure decisions and receipt records. The browser checks the resulting shipments again against the full arrival queues. Run `node receiving_test.js` for independent hourly checks of projected space and service starts, and `python storage_browser_test.py` for the example, mobile controls and exported replay. These synthetic examples do not establish clinical benefit or operational safety.

## Hospital receiving capacity · 0.28.0

Open [Diagnostic surge](surge.html#supply). Keep 100 arrivals, set depot stock to 100 packs, the additional request hour to 25, the share held back to zero percent and the lifetime of new stock to 72 hours. Under **Will the deliveries fit?** select Harbor burst. Leave all three receiving capacities at 30 packs.

| Shipment policy | Unfilled with unlimited space | Unfilled with 30 spaces per site | Packs refused |
|---|---:|---:|---:|
| Fixed | 34 | 38 | 28 |
| Revised | 14 | 28 | 33 |

The revised plan offers Harbor 54 packs at hour 13 and 25 more at hour 29. With unlimited space, 38 packs remain before the second receipt, so 63 spaces are needed at that hour. With 30 spaces, the site refuses 24 packs at hour 13, then nine at hour 29. Across the network 92 packs are used, 15 expire and 33 are refused. Refusal counts and additional unfilled requests measure different effects.

**Try these capacities** sets Harbor to 63 spaces and Valley and Ridge to 20 each in this example. The suggested capacity for each site is the highest unrestricted inventory immediately after receipt across all listed scenarios and both policies. Reducing any such peak by one either refuses a pack somewhere in the comparison or fails to fit opening stock. This threshold ensures full receipt. A smaller space can sometimes serve the same number of requests.

The replay holds shipment decisions fixed, removes expired stock, admits deliveries, then starts service each hour. Stock already on site keeps its space. Earlier expiry wins ties between incoming lots. Rejected packs are counted once at refusal and leave the system. There is no rerouting, return trip or storage constraint at the depot. Capacity is expressed in packs of one fictional item and has no established conversion to physical volume.

**Export storage replay** includes settings, schedules, site capacities, receipts and starts. Run `node storage_test.js` and `python storage_browser_test.py` for an independent hourly comparison, exact capacity boundaries, browser export and invalidation checks.

## Revise shipments before inventory expires · 0.27.0

Open [Diagnostic surge](surge.html#supply) with the default 100 arrivals. Set shared depot packs to 100, the hour of additional requests to 25 and the share held back to zero percent. Under **Will supplies last until service starts?** select Harbor burst. Leave opening site stock at 24 hours and initial depot stock at 48 hours. Change only the new stock lifetime.

| Lifetime from receipt | Fixed plan unfilled | Revised plan unfilled | Starts gained | Starts lost |
|---|---:|---:|---:|---:|
| 24 hours | 35 | 35 | 0 | 0 |
| 72 hours | 34 | 14 | 20 | 0 |

Each row compares identical quantities, lifetimes and timing for the original stock and replenishment. The first two trips are unchanged. In the 72-hour example the revised plan sends 25 fresh packs to Harbor at hour 28. They arrive at hour 29. Twenty more requests receive a start than under the fixed plan. The example does not establish a benefit outside its assumptions.

At each later review the depot replays eligible requests in their original order, counting stock already consumed and shipments in transit. It considers depot lots in order of expiration. For each site it projects how many additional visible requests a candidate lot can cover before expiration, subject to remaining route capacity. Competing offers are assigned by earliest uncovered eligibility, then ledger order. Each accepted quantity is replayed to check its incremental coverage. No new trips are added outside the configured review schedule. The rule targets additional starts and can miss opportunities to reduce delays. There is no optimality guarantee.

The comparison aligns inventory audits using the last possible review delivery plus queue clearance time. This can extend beyond the original fixed replay's audit hour. Gained and lost starts compare the same queue positions. Longer and shorter waits count requests served under both policies. The export retains the original fixed result and adds both aligned replays, shipment decisions and matched changes.

Run `node expiry_test.js` and `python expiry_browser_test.py` to reproduce the two lifetime examples, timing boundaries, inventory checks, independent hourly site simulations and browser export. Lifetimes and demand are synthetic. No real supply or treatment decisions are supported.

## Expiration at service start · 0.26.0

Open [Diagnostic surge](surge.html#supply) with the 100 arrivals preset. Set shared depot packs to 100, the hour of additional requests to 25 and the share held back to zero percent. Under **Will supplies last until service starts?** select Harbor burst. The example uses fictional lifetimes of 24 hours for opening site packs, 48 hours for initial depot stock and 24 hours from receipt for the new depot lot.

| Harbor burst, 120 requests | Unlimited lifetime | Selected lifetimes |
|---|---:|---:|
| On-time starts | 15 | 15 |
| Delayed starts | 105 | 70 |
| Unfilled requests | 0 | 35 |

Of 140 physical packs, 85 were used, 35 expired at sites and 20 expired at the depot by hour 156. The lower delayed count reflects requests losing their start. Expiration of unused surplus can increase waste without increasing shortages. With a 13-hour initial depot lifetime, 85 packs expire in transit, including those reaching Harbor exactly at the cutoff.

The replay preserves the replenishment plan's trip times and maximum quantities. It skips expired depot stock and dispatches available lots in order of earliest expiration, processing same-hour destinations in ledger order. It does not reroute stock or schedule replacements. A pack is usable from arrival up to but excluding its expiry hour. Transit expiration includes expiry on arrival. Each site takes the earliest expiring usable pack when a service slot is available. Unsent quantities are unmet shipment commitments and are never counted as additional physical packs.

All scenarios in the same comparison share a conservative audit hour. For each site and scenario take the later of its last planned delivery and last planned start, then allow enough further hourly slots for its entire queue. Take the maximum of those bounds and the final review hour. This can count waste after the final service. Unused means still usable at that cutoff. The horizon can change when scheduling or demand inputs change.

**Export expiration replay** includes the shipment inputs, replenishment histories, lot balances and service starts with source lots. Run `node expiry_test.js` and `python expiry_browser_test.py` for independent hourly simulation, boundary tests, long-lifetime equivalence and browser replay. The lifetimes are illustrative and have no product-specific or clinical validity.

## Periodic review and depot replenishment · 0.25.0

Open [Diagnostic surge](surge.html#supply) with the 100 arrivals preset. Set the shared depot to 100 packs, the hour of additional requests to 25 and the share held back to zero percent. Leave the initial dispatch at hour 12, the next at hour 20 and four further reviews at four-hour intervals. Under **What happens after the second dispatch?** select Harbor burst in the review history.

| Harbor burst with 120 requests | Unfilled | Delayed starts | Starts on schedule |
|---|---:|---:|---:|
| Stop dispatching after hour 20 | 20 | 85 | 15 |
| Review again at hours 24, 28, 32 and 36 | 5 | 100 | 15 |
| Same reviews with 25 new depot packs at hour 28 | 0 | 105 | 15 |

The hour 24 review cannot see the additional requests. At hour 28 the depot can send 15 leftover packs without replenishment. With replenishment it sends 20 packs to Harbor for arrival at hour 29, leaving 20 at the depot. All 20 additional filled positions start late. The number of on-time starts stays unchanged. The final column above uses scheduled starts under the same demand and unlimited stock as the timing reference.

Reviews begin one interval after the second dispatch. Each review adds any scheduled delivery to the depot before considering requests eligible through that hour. Coverage includes opening packs and all shipments already committed, including those in transit or already consumed. Outstanding demand competes by earliest eligibility with site order breaking ties. Capacity is cumulative over the exercise. Trips use fixed travel times. No additional depot delivery occurs if the chosen review lies beyond the last review. The end of reviews stops new dispatches. Final outcomes still count later arrivals, service starts and requests.

**Export review history** includes both review histories for each scenario, the input schedule, supply settings and outcomes. Run `node replenish_test.js` and `python replenish_browser_test.py` to reproduce cutoff checks, independent hourly queue comparisons, inventory accounting and browser replay. The example assumes a fictional one-time depot delivery and unconstrained storage. It does not model clinical outcomes.

## Two dispatches under changing demand · 0.24.0

Open [Diagnostic surge](surge.html#supply). Keep the default 100 arrivals and change shared depot packs to 100. In **Could a second shipment help?**, set the share held back to 50 percent. Leave the first dispatch at hour 12 and the gap at eight hours. All policies start with five packs at each site and the same depot inventory.

| Unfilled requests | One dispatch | Send leftovers at hour 20 | Hold back half and dispatch again |
|---|---:|---:|---:|
| Scheduled | 0 | 0 | 1 |
| Harbor burst of 20 at hour zero | 20 | 5 | 5 |

For the Harbor burst, the half holdback policy gains 18 starts and loses three relative to a single shipment. Eight requests filled under both policies wait longer. A net shortage figure can hide these changes. The middle column separates the effect of using otherwise idle depot inventory from withholding planned stock. No policy here is optimized.

The first dispatch uses the selected schedule as an advance forecast. The holdback rounds the network total to the nearest pack, with halves rounded up. Site shares round down first, then largest fractional remainders receive the additional holdbacks in ledger order on ties. The second dispatch uses only requests eligible by its decision hour. Opening stock and committed first shipments cover the earliest requests even when those shipments are in transit. Allocate remaining stock to uncovered requests in eligibility order, breaking site ties by Harbor, Valley and Ridge. Route capacity is shared across both trips. Each trip uses the same travel delay. A pack can be used in its arrival hour. No later decisions, expiration or transport costs are modeled.

This panel operates separately from the fixed shipment and budget panels. The export includes both two-dispatch replays, the selected schedule, supply settings, excluded encounters and shipment records. Run `node dispatch_test.js` and `python dispatch_browser_test.py` for boundary, queue, inventory and browser checks. These are fictional blood count supplies. No live orders or patient data are involved.

## Individual blood count waits · 0.23.0

Open [Diagnostic surge](surge.html#supply), keep the 100 arrivals preset and set dispatch to hour 8. Under **Who waits longer?** select Scheduled. With the two default network constraints, Valley case 8 is eligible at hour 4. Its wait rises from zero to eight hours. Across the 100 requests, 15 wait longer, four lose their start, 49 wait less, four gain a start, 27 have the same wait and one remains unfilled. Use the filters to inspect each group. Enabling the site constraint keeps the original allocation in this example.

A wait starts when the request is eligible at the assigned site and ends at service start. This excludes travel before eligibility and time to obtain the report. An unfilled request has no known wait. The export uses null for that value. Compare the same request within one scenario. Existing requests use their fictional case numbers. Additional requests use burst numbers within the scenario and site. For equal eligibility hours, existing cases go first in ascending case order, then burst requests in numerical order.

With one fixed delivery, fixed queue order and unchanged capacity, more opening packs can only advance starts. Reducing stock enough to change a start must first turn a previously on-time local start into a delayed or unfilled one, or remove a filled start. Either change violates at least one site count limit. The request replay checks for lost starts and longer waits when site protection is enabled. This reasoning does not extend to changing referral routes, delivery times, queue priorities or other care decisions.

The budget export includes all scenario comparisons regardless of the active filter. Infeasible allocations have no comparison. Run `node waits_test.js` and `python budget_browser_test.py` for hourly simulation, tie handling, missing starts, export replay and browser checks.

## Compare each site · 0.22.0

Open [Diagnostic surge](surge.html#supply). Keep the default 100 arrivals and change dispatch to hour 8. In the opening stock budget panel, expand Valley under **How does each site fare?**. Each row compares the same site's current and proposed counts for one demand scenario. A warning means either missed starts or unfilled requests increased. Unfilled requests already count as missed starts.

| Fixed shipments, 15 opening packs | Harbor, Valley, Ridge opening packs | Worst network misses | Valley scheduled misses | Valley scheduled unfilled |
|---|---|---:|---:|---:|
| Current stock | 5, 5, 5 | 105 | 15 | 0 |
| Network constraints only | 9, 1, 5 | 56 | 19 | 4 |
| Include site constraints | 5, 5, 5 | 105 | 15 | 0 |

The two network constraints retain their defaults. The new site constraint is optional and initially off. Enabling it requires each site's counts for misses and unfilled requests to stay at or below their respective current values in every listed scenario. The minimum to maintain those counts is five opening packs per site in this example. A cap of 14 is infeasible. This protects counts only. It can preserve existing shortages and says nothing about individual waiting time, quality of care or equitable outcomes.

With shipment timing, quantity and queue order fixed, more opening stock cannot increase either count. The search finds each site's smallest acceptable opening stock by binary search and adds the three minima. This reasoning depends on separate queues and no transfers after commitments. The budget export includes the constraint setting, site minima and before and after counts. Infeasible plans have no after counts.

Run `node budget_test.js` and `python budget_browser_test.py` to check the minima against exhaustive search, replay the example and verify the exported comparison.

## Opening stock budget · 0.21.0

Open [Diagnostic surge](surge.html#stockBudget) with the default 100 arrivals and 20 extra blood count requests. The budget panel redistributes local opening packs while freezing the current replay's depot shipment quantities and arrival times. Changing upstream supply settings recomputes those commitments. The budget controls themselves leave them unchanged.

| Example at 15 opening packs | Harbor | Valley | Ridge | Worst missed starts | Worst unfilled requests |
|---|---:|---:|---:|---:|---:|
| Both default constraints | 5 | 5 | 5 | 105 | 25 |
| Allow more unfilled requests | 13 | 0 | 2 | 59 | 28 |

A missed start is either delayed or unfilled. The two maxima may come from different scenarios. The defaults cap scheduled misses at the current count and prevent an increase in unfilled requests in each listed scenario. Both constraints are aggregate counts and can hide changes for individual sites or requests. Turning off the second constraint exposes a tradeoff. The reduced delay count comes with more unfilled requests in some scenarios.

Uncheck **Keep the current total opening stock** to vary the cap from zero to 3,000 packs. A plan can be infeasible under the selected constraints. The search minimizes worst missed starts, then worst unfilled requests, summed misses and scheduled misses. Remaining ties use ascending Harbor then Valley opening counts. More local packs cannot postpone a start under fixed shipments. The search therefore assigns up to the total site peaks and excludes counts beyond each peak. It precomputes each site's queue results by opening count and exhaustively combines the feasible counts. This is a pack limit with free prepositioning. It does not represent money, storage limits or a procurement decision.

**Export budget comparison** includes the assigned schedule, trial inputs, fixed commitments and search result. Run `node budget_test.js` and `python budget_browser_test.py` to compare with an independent occupancy simulation, enumerate small instances including unused stock, and check controls and exported results. The example is synthetic and has no clinical validation.

## Fixed commitments under demand uncertainty · 0.20.0

Open [Diagnostic surge](surge.html#demand). With the 100-arrival preset, select **Try this split** in the inventory panel above the stress test. The resulting 38 opening packs and 62 shipped packs preserve the original blood count schedule. Freeze those commitments and up to 36 starts are delayed or unfilled across the eight default scenarios. The alternative uses 80 opening packs and 80 shipped packs to preserve every listed start. With only 100 requests it leaves 60 unused at sites. This extra inventory is a cost of covering alternative bursts without moving committed shipments.

Each trial starts from the same inventory. Earlier arrivals move up to six hours earlier without changing referral durations. A burst adds local blood count requests at one active site at the chosen hour. The model also combines each burst with earlier arrivals. It preserves the original service locations, rebuilds hourly blood count queues and counts missed starts relative to each scenario's own unconstrained inventory schedule. Delayed requests can consume later slots. Counts concern service starts, not completed encounters or clinical outcomes. No scenario weights, simultaneous multi-site bursts, new referrals or other service queues are modeled here.

For each site take its largest total request count and its largest count before shipment arrival across the scenarios. A fixed plan must cover both maxima. Shipment size up to the smaller of route capacity and the difference between these counts can replace opening stock one for one. Allocate those useful shipments up to the shared depot limit, preferring earlier arrival times on ties. This minimizes total opening stock for the stated set and constraints. It allows opening stock to increase and does not impose a total purchasing budget.

**Export fixed shipments** saves the assigned schedule, exclusions, settings, scenarios and both plans. Run `node demand_test.js` and `python demand_browser_test.py` for independent enumeration on small networks, queue regression checks and browser replay. The comparison uses fictional examples and provides no real-world probability of meeting demand.

## Site inventory and road disruptions · 0.19.0

In [Diagnostic surge](surge.html#supply), start with the default 100 arrivals, 80 depot packs and dispatch at hour 12. **Try this split** applies one minimum-total allocation preserving assigned blood count starts. This changes the simulated opening inventory. It does not transfer existing stock or change the diagnostic schedule.

| Road assumptions | Harbor | Valley | Ridge | Total opening packs | Equal stock total |
|---|---:|---:|---:|---:|---:|
| Default | 13 | 13 | 12 | 38 | 39 |
| Harbor closed, Valley limited to two packs, Ridge delayed 15 extra hours | 59 | 18 | 21 | 98 | 177 |

To reproduce the second row, set Harbor shipment capacity to zero, Valley capacity to two and Ridge extra travel hours to 15. The first split now leaves 51 unfilled. Try the new split to restore all assigned start times. Existing lateness remains. Road settings persist when switching arrival presets. To return to the defaults reload the page.

For each site, opening inventory must cover every start before its shipment arrives and any demand above the route capacity. The larger of those two counts is the local lower bound. A closed route requires full local coverage. A shipment can serve a start exactly at its arrival hour. Each depot pack sent within those limits replaces one opening pack. Maximizing those shipments up to the shared depot stock therefore minimizes total opening inventory. Earlier arrivals break ties, then site order. This assumes all demand is known, unconstrained local storage and no expiration. The equal-stock calculation independently checks the shared depot limit after enforcing every local bound. Both objectives cover assigned starts only.

The pack export records the route controls and either a common opening quantity or a site map. Older settings without routes default to zero additional delay and capacity of 1,000 packs per route, sufficient for the maximum exercise size. The result has new fields. Earlier exports are not byte-identical to new results.

Run `node routes_test.js` for exhaustive stock comparisons on small networks and `python routes_browser_test.py` for mobile controls, disrupted routes and export replay. The illustrative travel assumptions are unrelated to the diagnostic referral network.

## Diagnostic supply replay · 0.18.0

Open [Diagnostic surge](surge.html#supply) with the default 100 arrivals. The selected schedule has 26 encounters on time and 74 late before supply constraints. Five opening packs per site, 80 shared packs and dispatch at hour 12 result in 23 on time, three newly late, 69 already late and five unfilled. **Try this opening stock** sets 13 per site and preserves every assigned blood count start. It leaves the original 74 late encounters late.

This is a fictional consumable inventory exercise. Each assigned blood count needs one sealed pack at start. Unassigned encounters are separately excluded. Sites draw from their own stock first. The shared depot reserves by planned start, then eligibility hour and case number, with advance knowledge of the schedule. Travel from the fictional depot takes one hour to Harbor, four to Valley and three to Ridge. A pack is usable on arrival. Transport has no cost or capacity limit, no expiry and no repeat delivery. No transfers between sites. Other service times stay fixed. This replay is separate from the supply desk's route and lot optimizer.

For a common opening quantity at every site, each site needs at least as many packs as starts strictly before its shipment would arrive. The sum of remaining positive deficits must fit the shared depot. Together these conditions suffice under the fixed schedule assumptions. The button uses the smallest integer satisfying both. Uniform stock can leave excess inventory at quiet sites. This calculation does not minimize total inventory across different site allocations.

**Export pack replay** includes the input, selected schedule, excluded cases, supply settings, ledger and encounter results. The original surge export stays unchanged. Use `node supply_replay_test.js` and `python supply_replay_browser_test.py` to check stock conservation, independent slot counting, minimum stock boundaries and browser replay. The browser check reconstructs the supply result from the exported schedule. It does not authenticate that schedule.

## Starting size uncertainty · 0.17.0

Open [Pregnancy timeline](pregnancy.html). Choose Clover, week 24, head circumference, six-week spacing and zero correlation. In **What if the starting size is uncertain?** move the starting standard deviation from zero to five millimetres. For week 30 the middle 80% width changes from 20.39 to 23.60 millimetres across the 2,000 simulated paths. The corresponding theoretical widths are 20.41 and 24.10 millimetres. This is an example with a fixed random seed.

Each path draws one independent normal starting offset centered at zero, then retains that offset across all subsequent increments. The slider spans zero to ten millimetres for exploration only. It has no calibration to a device, person or repeat-reading study. Growth draws are unchanged. There is no truncation at zero, so extreme settings can produce physically impossible sizes. This exercise leaves the existing forecasts and saved visit format unchanged.

The formula uses the sum of all pairwise increment covariances plus the starting variance once. The covariance for two intervals is their growth standard deviations in millimetres multiplied together and multiplied by the selected correlation raised to the number of intervals separating them. Multiplying the resulting total standard deviation by twice the normal 90th percentile gives the middle 80% width. This describes a model distribution and cannot establish coverage of actual measurements.

**Export uncertainty experiment** saves the visible history, settings, seed and results. Run `node starting_spread_test.js` for the direct covariance comparison and `python starting_spread_browser_test.py` for browser export and replay checks.

## Compare matching forecast weeks · 0.16.0

Open [When results arrive](encounter.html?case=1&visit=1) with Clover, head circumference, and default settings. Advance from week 18 to week 24 and move the clock from hour 10 to 11. Under **What changed with the next report?**, compare the two projections for week 30, then week 36. Set the current ultrasound hold to six weeks and advance to week 32. Only the week 36 pair remains because week 30 had begun by the delayed release.

Each pair uses consecutive issued projections with identical spacing and target week. Both must have been issued before that target week began. Historical pairs stay visible. Width equals upper minus lower simulated bound in millimetres. Changes subtract earlier from later before rounding. Each chart has its own axis. The trajectories start again at each new reading with independent interval deviations and no measurement error. A shorter horizon can narrow the simulated range without demonstrating better accuracy. This display derives from the existing visit history and adds no fields to saved files.

Run `node revisions_test.js` and `python revisions_browser_test.py`.

## Save a forecast before advancing · 0.15.0

Open [When results arrive](encounter.html), select Clover at week 18, and advance to hour 11. Choose the six-week spacing for week 24, then **Save forecast**. This downloads a separate file with the version 0.14.0 source history and one fixed future estimate. Advance to week 24. The estimate remains pending until the ultrasound report is released. **Export scored comparison** saves the earlier forecast, current outcome history and signed error together. A forecast file and a scored comparison are different file types.

Reopen the forecast in the forecast selector after reloading. The active case and visit settings stay unchanged. If earlier settings differ, scoring stops. To restore the original settings use **Download source history**, then load it in the visit history selector. Rewind hides live scores but cannot retract downloaded files. Only one forecast is active in the tab. Keep downloaded files before leaving. A target cannot be selected after its visit begins. Simulated time can be rewound and the fictional examples are available locally, so this cannot prove real-world timing or clinical validity.

Run `node verify_comparison.js "path-to-comparison.json"` to recompute both histories and check the selected estimate and score. This checks local consistency of an unsigned file. Browser imports retain exact replay. For command-line replay only, recalculated lower and upper simulation bounds may differ by up to one trillionth of a millimetre because browser and Node.js calculations differed in their final decimal places. Inputs, means, the target copied from the saved source, released readings and score arithmetic must still agree exactly as parsed. Property order matters. Run `node saved_forecast_test.js` and `python saved_forecast_browser_test.py` to test the round trip, delays, withheld readings, invalid files and altered outcomes.

## Review earlier projections · 0.14.0

Open [When results arrive](encounter.html) and choose Clover at week 18. At hour 11, expand the first entry under **Projections by release**. It shows all three hypothetical spacings from the same released reading. At week 24 the six-week projection is visible while the new reading remains pending. When the new report arrives, the fictional head circumference is 217 millimetres and the projected mean was 219.94 millimetres. The difference is −2.94 millimetres.

For each released scan, the replay constructs four-, five- and six-week paths using only that measurement, its week and the case seed. A scan already superseded by a newer available measurement at its release cannot become the starting point. Projected weeks at or before release are excluded. The comparison uses the newest eligible projection released strictly before the target visit started. It prefers an exact match on the main spacing, then four, five or six weeks in order. It does not interpolate or fall back to an older starting scan. The observed value contributes only once the target report is released. The chart centers each interval on its projected mean, with the fictional observation plotted as its signed difference.

All nine scored comparisons in the two default examples use alternate spacing. They are three visit pairs measured three ways, not nine independent pregnancies. No clinical accuracy or calibration can be inferred. Reconstructed projections are recomputed from current settings, not evidence of a historical prediction made before collection. Version 0.14.0 saves the review and checks it on replay. Versions 0.12.0 and 0.13.0 reopen with newly reconstructed reviews. Version 0.12.0 also receives simulated maternal values.

Run `node forecast_review_test.js` and `python forecast_review_browser_test.py` to test input isolation, available weeks, delayed reports, history reopening and display.

## Maternal hemoglobin · 0.13.0

Open [When results arrive](encounter.html) at Clover’s week 24 visit. The default joint plan releases a fictional maternal hemoglobin concentration of 114 grams per litre at hour 10. The fetal ultrasound follows at hour 11. Selecting a six-hour blood report hold moves the maternal result to hour 16 without moving the ultrasound. Each visit has an independent hold. A delay affects disclosure only. The original pregnancy timeline’s scripted report labels are separate from this queue replay.

The maternal chart uses the 10th, 50th and 90th percentiles in [Ohuma and colleagues, Table 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC7788439/#tbl0003) for exact weeks 14–40. Lines connect published points as a visual guide. The dots are invented maternal values, never fetal blood measurements. The table is descriptive and no clinical thresholds, diagnoses, treatments or fetal-model updates are inferred from it. At week 12 the reference is unavailable. Aster’s week 26 report has no numerical value. Pending, unassigned and missing observations remain distinct.

New exports include the maternal history through the replay clock and omit unreleased readings. The importer also checks 0.12.0 exports against their original fields and reconstructs the new maternal panel using fictional examples with zero additional blood hold. Those reconstructed values were absent from the older file. This replay check is unsigned and requires compatible local fixtures.

Run `python verify_maternal.py` with network access and Beautiful Soup to check all 81 values against the publication. Run `node maternal_test.js`, `python maternal_browser_test.py`, `node continuity_test.js` and `python continuity_browser_test.py` for release, isolation and restoration checks.

## Multi-visit replay · 0.12.0

Open [When results arrive](encounter.html). Each fictional case has separate settings at each scheduled visit. Changes apply to that visit only. Moving forward recalculates the history using the edited settings. Earlier visits no longer automatically supply every recorded scan. The main pregnancy timeline remains a separate view of the fictional fixtures.

Try Clover at week 18. Select separate plans and a six-week ultrasound report hold. Advance to week 24 with its default joint schedule. At hour 11 the current reading is released. The week 18 report remains pending until hour 26. Its later arrival fills in the history without replacing the week 24 anchor or changing the forecast grid. Changing the earlier budget to zero makes that visit unassigned. An unassigned visit, a pending report and a released report lacking a measurement have distinct states.

Time is modeled in 168-hour weeks. A hold delays disclosure after ultrasound service completion without consuming equipment or changing the scheduling objective. Only the first 48 hours of each visit are interactive. Reports released between visits are reflected at the next visit. Earlier visits use independent synthetic queues. No persistent staffing backlog or patient record is modeled.

**Save visit history** downloads one case through the selected visit, its settings, release history and the selected metric's forecast. Other cases and later visits are omitted. Reopening a 0.12.0 export requires the same local model and fixtures. The importer reruns the saved settings and compares the entire parsed record with regenerated output, including property order and numerical results. Only a match replaces the case. Later visits reset to defaults. This is an unsigned consistency check, not proof of provenance. Previous 0.11.0 snapshots lack per-visit settings and cannot be reopened. Save before leaving the page. No personal information should be entered.

Run `node continuity_test.js` and `python continuity_browser_test.py` to check withheld readings, delayed and simultaneous releases, case isolation, replay after reload and rejection of altered files.

## Result timing and individual projections · 0.11.0 (original single-visit model)

Open [When results arrive](encounter.html) or select **Replay result timing** on the [pregnancy timeline](pregnancy.html). The link carries the case and visit. This is a separate hypothetical scenario with its own site, budget, arrival count, capacity and outage controls. All encounters arrive at hour zero with identical service requests. The selected case is last in the tie order. In the original single-visit model earlier visits were assumed to be known. The clock replays this visit only, in whole hours from 0 through 48.

The default exercise follows Clover at week 24. With three simultaneous Harbor requests, the joint schedule releases the last ultrasound at hour 11 and the separately planned schedule releases it at hour 26. At hour 10, the blood count is available in the joint schedule but the scan remains pending. The model still uses the fictional week 18 scan. After release it uses the week 24 reading. The mean projection for week 30 changes from 280.61 to 277.67 millimetres. This is an information update with no demonstrated health effect.

The forecast uses the existing 2,000-path growth-rate experiment with zero correlation and the case seed. Its grid uses the largest spacing of six, five or four weeks dividing the gap to the previous available scan, falling back to four. It displays revisions only for common future weeks. The grid is chosen without consulting the new value. The scheduling clock determines visibility and does not adjust the measurement age. Blood services have release times only. Missing scans, unavailable service assignments and pending reports are distinct. Snapshots include only the active scenario and readings released by the chosen hour. They cannot secure fictional data present elsewhere in the source or reconstruct an actual clinical record.

Run `node encounter_test.js` and `python encounter_browser_test.py` to exercise exact release boundaries, withholding and rewind, missing results, export contents and comparison between schedules.

## Queue replay and assignment refinement · 0.10.0

[Diagnostic surge](surge.html) starts from the best of the original five schedules. It tests replacing one encounter’s assignment while replaying the resulting queues for everyone. For up to 32 assigned encounters it also tries paired changes when individual replacements stall. Three passes and 2,400 candidate evaluations bound the work. Large groups use a stride through the initial lateness order. The compact scorer uses one bit per feasible assignment, capped at 31 per encounter. The detailed queue engine replays the chosen result and checks agreement on worst lateness, cost, summed elapsed time and number late. A mismatch prevents export.

The optional deadline protection rejects any change that makes an encounter late if it was on time in the best initial schedule. It does not guarantee that all deadlines are met. It is off by default so the original objective remains comparable. The unconstrained exact solver remains an independent comparison for small cases. The change report includes indirect queue effects and shows newly late and recovered encounters separately. The export includes the control setting, changes, and counts of attempted and accepted revisions.

The original 100 seeded three-case tests improved from 69 to 100 exact objective matches. A second set of 300 mixed four-case exercises had 266 fully assignable cases for exact comparison. Matches increased from 196 to 266. In 43 comparisons the revised schedule had more late encounters. A separate 200 four-case set checked the protected mode. A counterexample with competing Ridge services required paired changes to reduce cost from 85 to 81 with no late encounters. These synthetic checks establish neither optimality on other inputs nor suitability for clinical allocation.

## Diagnostic surge · 0.9.0

Open [Diagnostic surge](surge.html) for 1–1,000 fictional encounters. Each requests the same three services. Arrival hours are the integer parts of the zero-based encounter positions multiplied by the span and divided by the count. Rotate sites cycles Harbor, Valley and Ridge. Each facility has the chosen number of starts per service per hour. Evenly spaced synthetic demand, site capacities, delays and budgets are illustrative. No real booking, clinical priority or staffing decision is made.

Before refinement the exercise replays separate plans and four reservation heuristics. Arrival and deadline order favor small individual deadline misses, then cost, then elapsed time. Earliest finish minimizes estimated completion time. Balanced starts minimizes summed time to service starts. Estimated slots guide selection only. Final results always use the shared first-come queues. Comparisons minimize worst delay, then cost, then summed elapsed time. The exhaustive solver is shown separately for at most four fully assignable encounters. In the three-case example its cheaper solution has one more late encounter. In 100 seeded three-case comparisons the selected heuristic matched the exact objective 69 times. This sample is a regression fixture, not an estimate of operational reliability.

Unlike the small exercise, unassignable cases stay in the report but do not consume queue capacity. Cost and lateness are conditional on assignment. Each service lower bound pools all sites appearing in affordable plans, removes referral delays, allows every assigned request to start from the earliest arrival, and uses the last due time as a common deadline. For each site, inclusive starts equal lanes times the nonnegative part of last due time minus earliest arrival minus reporting hours plus one. The smallest whole-hour extension that fits demand in this relaxed pool bounds the worst delay from below. Service shortages overlap, so only their maximum is a lower bound on distinct late encounters.

Run `node surge_test.js` and `python surge_browser_test.py` for schedule invariants, exact comparisons, overload, mobile width, export and case identity checks. Export contains the input, catalog, referral links, candidate totals, and separate and selected schedules. Replaying requires the same software and referral links.

## Shared diagnostic capacity · 0.8.0

Open [Shared capacity](capacity.html) directly or through the pregnancy timeline. The default three fictional Harbor encounters request the same three services at hour zero with a 24-hour window. Separate plans cost 66 units combined and appear on time. Reusing them with one start per service per site per hour yields completion at hours 24, 25 and 26. The joint search meets all three deadlines for 94 units. Staggering arrivals by one hour preserves the 66-unit plan because deadlines move with arrivals. This is a synthetic illustration, not advice to delay care.

Each encounter can use its local site and at most one partner. Every requested service must fit the encounter budget together with any referral fee. If any encounter lacks such an assignment, the comparison stops and identifies the affected encounter numbers. Missing deadlines are reported separately. The model considers one to four encounters and enumerates every combination of budget-feasible assignments, including ones that look inferior in isolation.

Each site has independent queues for each service. Each lane starts at most one job per whole hour. A referral adds time before queue entry. The earliest eligible job starts first, with ties by encounter number. Turnaround is measured from actual start and may exceed lane occupancy. Services may proceed in parallel. These assumptions exclude equipment sharing across service types, clinical priority, transport capacity, staff shifts, variable service durations and real patient scheduling.

Separate plans use the least expensive timely assignment, or the fastest affordable assignment when none is timely. Shared queues replay those assignments. The joint search first minimizes maximum positive lateness, then total cost, then summed time from arrival to completion. An infeasible deadline remains visible in the best available comparison. This objective does not minimize the number of late encounters. The exported record contains the fictional catalog, referral links, inputs and results. Replay requires the same solver and referral links.

Run `node capacity_test.js` for independent hourly simulation comparisons and lane collision checks, `node access_test.js` for the shared assignment generator, and `python capacity_browser_test.py` for navigation, preset changes, export replay and invalid state clearing.

## Diagnostic access across sites · 0.7.0

Open the [pregnancy timeline](pregnancy.html) and find **Diagnostic access**. Choose Valley and leave the three fictional services selected. The local catalog lacks ultrasound. At a budget of 40 fictional units and a 24-hour window, Ridge supplies the blood count and ultrasound alongside a local blood pressure check, costing 39 units in total with the last result at hour 12. At 48 hours, Harbor enables a 26-unit plan finishing at hour 27. These are invented examples. No prices, staffing, permissions or transit times have been verified.

The comparison requires every selected service exactly once. It enumerates assignments to the origin and at most one partner. All services start in parallel, with referral setup charged once per partner and added time applied to each partner result. Final readiness is the latest finish. The selected plan minimizes total cost within both inclusive limits, then completion time, preferring local-only on exact ties. Cost and time tradeoffs retain one example per undominated pair. A site outage removes services but leaves referral coordination available. Missing time or cost makes a service unavailable. An infeasible plan does not drop a service. A budget gap is measured against the cheapest timely plan, and a time gap against the fastest complete plan regardless of cost.

Settings persist across fictional encounters. Export includes the current case and week, selected services, limits, site catalog, referral overheads, and outcome. Invalid input clears the prior result and disables export. This is a single-encounter logistics exercise. It makes no clinical choice, changes no health record and accounts for neither concurrent demand nor real patient movement.

Run `node access_test.js` for independent assignment comparisons and `python access_browser_test.py` for the offline browser workflow.

## Repeat-reading experiment · 0.6.0

Open [Pregnancy timeline](pregnancy.html), choose Clover at week 32, and find **What if a scan were read again?** Move the week 24 slider to its highest value. The same-observer head circumference example adds 6.51 millimetres to the fictional reading. The prior six-week rate increases by 1.085 millimetres per week. The following eight-week rate decreases by 0.81375 millimetres per week. Both are arithmetic effects of changing the shared measurement. No new observation of growth has been made.

[Sarris and colleagues](https://pubmed.ncbi.nlm.nih.gov/22535628/) studied repeat ultrasound measurements from weeks 14 to 41. Their reported 95% limits of agreement describe differences between readings, separately for the same observer and for different observers and for head circumference, abdominal circumference and femur length. The journal's reuse terms are unknown, so the six percentages are not in this repository: the exercise reads them from `data/derived/sarris_limits.js`, which you build from your own copy of the paper (docs/obtaining_data.md); without it the panel says so. The exercise multiplies the original fictional measurement by this percentage and a slider fraction from −1 to +1. This denominator is a local sensitivity assumption. Slider endpoints are not clinical thresholds, probabilities or bounds on true size.

The change in each interval rate equals the difference between the two endpoint shifts divided by elapsed weeks. With identical random draws, the current additive simulator translates future paths by the latest available shift. Its range width stays fixed. This property depends on the model. The [growth-rate study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7858163/) used repeated measurements, so adding another noise term could count some variability twice. This exercise keeps the original simulation unchanged. It cannot identify how much variation was biological.

The local export contains only visible fictional history, assumptions, source and calculated results. Run `node repeat_test.js` and `python repeat_browser_test.py` to check the calculations, unchanged baseline, visit isolation and export replay.

## Dependence between intervals · 0.5.0

Open the [pregnancy timeline](pregnancy.html), choose Clover at week 18 and try different correlations at the default five-week spacing. Blue bars show independent rate deviations. Gold bars use the selected unitless correlation between consecutive standardized rate deviations. Both use identical underlying random draws. Width means the 90th minus the 10th percentile in millimetres. Only the first interval is independent of the control for all settings.

The first standardized deviation is a standard normal draw. For each later interval, multiply the previous deviation by the selected correlation and add a fresh standard normal draw multiplied by the square root of one minus the squared correlation. This preserves marginal variances. Correlations decay as powers of the selected value with increasing interval separation. The control models rate deviations, not the correlation of attained sizes reported in conditional growth work. No value has been fitted to clinical data. Spacing changes the time scale of this assumption.

### Publication audit

Run `python audit_rounding.py` to check an inferred display convention against [Ohuma and colleagues, tables 1 through 5](https://pmc.ncbi.nlm.nih.gov/articles/PMC7858163/#tbl1). The candidate uses standard normal multipliers −1.88, −1.645, −1.28, 0, 1.28, 1.645 and 1.88. Round the resulting rates to hundredths, then to the displayed precision, with halfway ties rounded away from zero. All 483 entries for the simulated measurements matched, followed by all 322 entries for the two additional diameter tables. This is evidence of numerical compatibility. The original publication workflow remains unknown. The simulator uses unrounded equation outputs. The full-precision audit below still fails and is intentionally separate.

## Scan-to-scan scenarios · 0.4.0

On the [pregnancy timeline](pregnancy.html), select Clover, advance to week 18 and choose six-week spacing. At week 24, the earlier scan plus six times the modeled mean rate at week 21 gives the one-interval estimate. The reported error is its absolute difference from the later fictional observation. A later gap of eight weeks displays the observed rate alone. Spacing controls are hypothetical and never prescribe appointments.

[Ohuma and colleagues, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC7858163/) modeled growth rates at the interval midpoint. The local implementation uses table 6, with both mean and standard deviation in millimetres per week. It restricts intervals to four through six weeks, endpoints to weeks 14–40, and midpoints to weeks 16–38. The equations describe population rates. They do not establish individual conditional growth.

Each of 2,000 seeded paths begins at the latest available fictional measurement and by default adds independent normally distributed rates multiplied by the interval length. The display shows the analytic mean path and empirical 10th and 90th percentiles at complete future intervals. Missing visits never reset a path. Independence, distribution shape and repeated application are experimental assumptions. No adjustments for measurement error or biological constraints are applied. No clinical inference or probability calibration is supported.

Run `node velocity_test.js` and `python growth_test.py` for software checks. Run `python verify_velocity.py` with Beautiful Soup and network access for the separate publication audit. This audit currently exits with failure. Using full normal quantiles, 27 of 207 comparisons to tables 1, 4 and 5 exceeded half the final printed unit (15 head, 4 abdomen, 8 femur). Maximum absolute discrepancy was 0.056701 millimetres per week rounded upward. This comparison does not identify the cause. The earlier size tables and the background unitless simulation are independent of these equations.

## Fetal growth reference · 0.3.0

Open [Pregnancy timeline](pregnancy.html). Change the measurement or move the reference week independently of the selected encounter. Population percentiles at exact weeks 14 through 40, in millimetres, are computed when the page loads from the INTERGROWTH-21st fitted mean and SD equations (Papageorghiou and colleagues, The Lancet 2014, volume 384, pages 869–879, Table 2; doi:10.1016/S0140-6736(14)61490-2) in `src/intergrowth_size.js`. The 50th percentile is the median. The 10th and 90th mark the lower and upper boundaries of the central 80 percent of the reference distribution. Connecting lines are visual guides only. There is no interpolation, clinical classification or extrapolation outside 14 to 40 weeks. The gold points are fabricated examples and the difference column subtracts the equation median from that example. Neither the samples nor the reference numbers drive the unitless simulation or the supply desk.

*Changed in 0.3.0.* Releases up to 0.2.1 bundled 243 values copied from the University of Oxford centile tables (PDFs on intergrowth21.com, "© University of Oxford") in `src/reference_data.js`. Their redistribution terms were never confirmed, so that copy was removed; `src/reference_data.js` now computes the same rows from the equations, which reproduce every one of the 243 published values within 0.073 mm. The old copy remains in git history and in earlier release assets.

The serial growth laboratory's millimetre scale (`src/serial_growth_chart.js`) had the same history: up to 0.2.1 it held 315 values copied from the Oxford z-score PDFs for scores −3 to +3 at nine weeks. Since 0.3.0 it computes mean + score × SD from the same equations when the page loads; the copied values agreed within 0.07 mm. `python -B src/serial_growth_source.py` (network and PyMuPDF) compares the PDFs with the equations and writes nothing.

To compare the equations with the official tables yourself, run `python -B fetch_sources.py` (network and PyMuPDF). It downloads the three PDFs, refuses any whose SHA-256 differs from the pin in `src/local_data.py`, extracts the 10th, 50th and 90th columns using text order and physical cell positions, refuses any extraction whose digest differs from its pin, and writes them to the gitignored `data/` folder. Then run `python -B tests/intergrowth_tables_test.py`; without `data/` it is reported as SKIP, never PASS. Do not commit or redistribute the fetched tables. The background stress loop only covers the unitless model.

## Pregnancy timeline and research sandbox · 0.2.0

Open [pregnancy.html](pregnancy.html) locally. Select Aster or Clover and advance through fictional visits. The linked [research sandbox](research.html) opens the same case and encounter. Both pages run offline. Refreshing discards experiments. There is no connected medical record, actual image processing, clinical forecasting or automatic transfer into the supply desk.

### Reading the exercise

- The scan index is invented and dimensionless. It measures no real anatomical feature. Scripted differential review notes and blood report availability are independent of the curves. No disease probabilities, recommendations or intervention windows are inferred.
- The diagnostic access table uses invented local costs and hours. A late resource misses the selected logistics window. An unavailable resource has no price or arrival estimate. Cost order does not make different tests interchangeable.
- At each visit 2,000 paths begin at the last scan. The slope is one point per week until a second scan, then the change from first to latest scan divided by elapsed weeks. Missing scans preserve the last projection. The model ignores intermediate values for its slope.
- Each path adds a uniform random slope offset between minus and plus half the spread, and fresh uniform weekly noise between minus and plus half the noise range. A hypothetical drift in points per week applies strictly after both the selected onset and current encounter. Paired paths use identical random draws. The chart shows empirical 10th, 50th and 90th percentiles through week 40. This is a sensitivity exercise, with no validated probability interpretation.
- Replay predicts each later available scan from a truncated history. Trial settings also apply retrospectively in replay. The separate shadow comparison chooses the rule with smaller cumulative absolute error at previous scans only. Neither comparison establishes generalization. There are just five scored fictional readings.
- Start loop repeats paired experiments with successive seeds while the page is open. Stop loop preserves results. Restarting or changing assumptions clears them. Export retains the latest 500 pairs, total count and full-run range. Reproduce each saved pair with the exported case, encounter, seed and settings in trajectory.js. The main model never updates itself from these experiments.

Run `node trajectory_test.js` for model checks and `python timeline_test.py` for browser checks including loop stop, reset and export. Use the same tools as the supply desk below.

## Neonatal supply desk · 0.1.0

Open index.html locally in a modern browser. No server, remote services or packages are needed to run the exercise. Use fictional inputs only. This is a logistics exercise, with no embryology model, pathogen model, chemical selection, dosing, administration or dispatch function.

Try Demand surge, Road delay and Lot on hold. Each preset replaces all inputs. Inspect the shortfall at each site before comparing totals. The two controls add to the editor values. Apply exercise replaces the baseline and resets the controls. Keep the names Harbor and North road for those controls. Export exercise saves the effective input and result together in JavaScript Object Notation (JSON). To replay, paste just the input object into the editor and apply. The export is unsigned.

## Model and limits

One interchangeable item per run. Stock, demand and dedicated route capacity count whole sealed packs. Each route is one direct departure now. All times are integer hours from the same planning instant. Transit takes at least one hour. A lot must be released and a route cleared by the scenario author. Both flags are assumptions. Arrival must be strictly before expiry and no later than the receiving deadline. There is no reserve for time after arrival. Remaining stock includes held and expired packs. Use unique names within each group and matching depot and site labels. Each group accepts at most 50 entries. Counts and times are bounded at 100000.

The solver pushes whole packs along shortest residual paths from lots through routes to sites. It maximizes delivered packs, then minimizes pack-hours (packs multiplied by transit hours, summed over movements). Ties may depend on row order. The objective ignores clinical severity, fairness, shared vehicles, temperature history, compatibility, staffing and uncertainty. No live stock checks or prior movements are carried over. Never add alternative plans together. Separate runs can double count shared capacity.

Synthetic checks establish software behavior only. Field performance is unknown. Clinical validation is absent. Do not use for patient care or operational dispatch. A future evaluation would need site-approved allocation rules, independently reconciled inventory and transport records, and retrospective comparison with actual delivery outcomes.

## Reproduce the checks

- Run `node test.js` with Node.js. The fixed seed generates 2000 small scenarios. An independent enumeration checks both objective values. The test also checks flows, repeatability, rejection cases and rerouting.
- Run `python browser_test.py` with Python, Playwright and Microsoft Edge installed. This opens a headless local browser and tests exports, edits, recovery and page width.

Expected synthetic totals in packs

| Exercise | Planned | Short |
|---|---:|---:|
| Baseline | 95 | 0 |
| Demand surge | 115 | 15 |
| Road delay | 80 | 15 |
| Lot on hold | 75 | 20 |


## Local stress loop

Run `node stress.js` once to start a local process. Every two seconds it varies the synthetic case, encounter, random seed and controls. It checks ordered quantiles and the known effect of additive drift while withholding later visits. It replaces a single status.json in its own .exercise-<process number> folder. The digest covers trajectory.js and stress.js in that order. Stop by creating an empty file named stop in that folder. The process also stops on a model or runner edit, check failure or process termination. No system startup task or source edits are performed. Passing more iterations does not provide clinical evidence.

