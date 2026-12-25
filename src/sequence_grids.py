from intermediate_grids import inspect,ROOT,ThreadPoolExecutor,json
import atlas_stream,atlas_6524
pins={**atlas_stream.PAIRS,'CS18-6524':tuple(atlas_6524.PINS[k] for k in ('am','tif'))}
def read(case,ext):
    return atlas_6524.read(ext) if case=='CS18-6524' else atlas_stream.fetch(case,ext)
def build(case):
    row=inspect(case,read,pins)
    row['trailing']=row['bytes']-row['offset']-row['size']-1
    return row
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:rows=list(pool.map(build,sorted(pins)))
    text='const sequenceGrids='+json.dumps(rows,separators=(',',':'))+';\n'
    path=ROOT/'src/sequence_grids.js'
    if path.exists():
        if path.read_text()!=text:raise ValueError('Changed metadata')
    else:
        with path.open('x',newline='\n') as f:f.write(text)
