"""Guard the counting unit, duration, completeness and ambiguity rules."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from five_second_audit import summarize,ROOT,json
from copy import deepcopy
scan=json.loads((ROOT/'envelope_large_five.json').read_text())['scan']
n=scan['faces']
assert summarize(scan,n)['classifications']==3*n
for change in ('duration','spacing','count','duplicate','ambiguous'):
    bad=deepcopy(scan)
    c=bad['cases']['table']
    if change=='duration':bad['params']['seconds']=1
    if change=='spacing':del bad['cases']['edges']
    if change=='count':c['counts'][0]+=1
    if change=='duplicate':c['outside'].append(c['outside'][0])
    if change=='ambiguous':c['ambiguous'].append(dict(face=1))
    try:summarize(bad,n)
    except ValueError:continue
    raise AssertionError(change)
print('PASS five count counterexamples')
