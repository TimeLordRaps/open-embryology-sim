"""Export Table 3 for the offline regional comparison."""
import json
from pathlib import Path
from kidney_reference import load

def render(groups):
    data={k:g.lobe_rows for k,g in groups.items() if g.lobe_rows}
    return "const kidneyRegions="+json.dumps(data,separators=(",",":"))+";\n"

if __name__=="__main__":
    Path(__file__).with_name("kidney_regions.js").write_text(render(load()[0]))
