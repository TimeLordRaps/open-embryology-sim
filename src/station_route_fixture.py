"""Shared atlas route extraction for the two offline browser checks."""
import atlas_stream
import adaptive_station_benchmark as bench

def extracts():
    script=bench.extract.replace("jobs.push({width,label,spacing,labels});","""
       if(width===32)jobs.push({width,label,spacing,labels,
         points:cells.map(q=>q.map((v,i)=>v-[x,y,z][i])).filter(q=>q.every(v=>v>=0&&v<32)),
         centre:p.map((v,i)=>v-[x,y,z][i])});""")
    jobs=bench.node(script,atlas_stream.fetch("CS23-9226","am"))
    assert [job["label"] for job in jobs]==[114,68]
    return jobs
