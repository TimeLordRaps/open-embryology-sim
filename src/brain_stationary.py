"""Reference distances when all earlier tissue labels are carried forward unchanged."""
from brain_band import boundary,histogram,template,manifest,root,json

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    weeks=range(26,39)
    codes=[1,2,3,5,6,7,8,9]
    maps={w:template(w) for w in weeks}
    records={h:{w:{} for w in range(26,39-h)} for h in (1,2,4)}
    for c in codes:
        faces={w:boundary(grid,c) for w,grid in maps.items()}
        for h,windows in records.items():
            for w,row in windows.items():
                a,b=faces[w],faces[w+h]
                row[c]=[histogram(b,a),histogram(a,b)]
    return dict(pins=[manifest[str(w)]["pin"] for w in weeks],records=records)

if __name__=="__main__":
    data=build()
    (root/"src/brain_stationary.js").write_text("const stationaryAtlas="+json.dumps(data,separators=(",",":"))+";\n",encoding="utf8")
