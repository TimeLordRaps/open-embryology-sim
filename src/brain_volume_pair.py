"""Count regional candidates and tissue intersection in canonical atlas coordinates."""
from brain_time_test import manifest, read, root, json, np

def build():
    if not __debug__:
        raise RuntimeError("Map checks require assertions")
    extra=json.loads((root/'src/brain_centres.js').read_text().split('=',1)[1].strip()[:-1])
    records={}
    for w in range(26,39):
        ref=manifest[str(w)]
        tissue,pin,step=read(w,'tissue')
        region,companion,spacing=read(w,'all')
        assert pin==ref['pin'] and companion==extra.get(str(w),ref)['companion']
        assert step==ref['step'] and np.isclose(step,spacing,rtol=0,atol=1e-6)
        mask=tissue==5
        counts=[int(np.count_nonzero(region==code)) for code in (49,50)]
        shared=int(np.count_nonzero(mask & np.isin(region,[49,50])))
        records[w]=dict(pin=pin,companion=companion,step=step,regional=counts,shared=shared,
                        tissue=int(mask.sum()),total=int(np.count_nonzero(tissue)))
        print(w,counts,shared,flush=True)
    return records

if __name__=='__main__':
    (root/'src/brain_volume_pair.js').write_text('const volumePair='+json.dumps(build(),separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
