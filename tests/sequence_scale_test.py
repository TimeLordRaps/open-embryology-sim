"""Compare reconstruction metadata with Table S1. No physical conversion is inferred."""
from pathlib import Path
import json
import subprocess
import fitz
import sys
import requests

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT/'src'))
from uva_chapter import identify  # noqa: E402
SOURCE = 'https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf'
REVISION = 'a9ee1ab907795bb4f6c8f13b5649b2244fdf516321b8d5e2122fc93d394f8252'
# Carnegie stage and specimen -> section thickness in micrometres, section count,
# calculated depth resolution in micrometres, reconstructed plane count.
ROWS = {'CS13-836': (15, 247, 15, 247), 'CS15-3512': (10, 653, 10, 651),
        'CS16-6517': (8, 547, 16, 547), 'CS17-6521': (8, 1063, 8, 1059),
        'CS18-6524': (10, 957, 10, 956), 'CS23-9226': (12, 208, 120, 208)}


def check(raw):
    # Copies downloaded on other days carry another date on the repository's cover.
    identify(raw, {REVISION})
    grids = []
    for name in ('src/intermediate_grids.js', 'src/sequence_grids.js'):
        text = (ROOT/name).read_text(encoding='utf8')
        grids.extend(json.loads(text.split('=', 1)[1].split(';', 1)[0]))
    if len(grids) != len(ROWS) or {g['case'] for g in grids} != set(ROWS):
        raise ValueError('Changed specimen cohort')
    script = """const note=require('./src/specimen3512').sequenceSectionNote;
    const grids=JSON.parse(require('fs').readFileSync(0,'utf8'));
    console.log(JSON.stringify(grids.map(note)));"""
    notes = json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT,
                                               input=json.dumps(grids).encode()))
    viewer = dict(zip((g['case'] for g in grids), notes, strict=True))
    if SOURCE+'#page=41' not in (ROOT/'pages/stage_view.html').read_text(encoding='utf8'):
        raise ValueError('Missing table link')
    with fitz.open(stream=raw, filetype='pdf') as doc:
        page = doc[40]
        if 'Table S1' not in page.get_text() or 'Calculated Z-resolution' not in page.get_text():
            raise ValueError('Missing source table')
        words = sorted(page.get_text('words'), key=lambda w: w[1])
        for g in sorted(grids, key=lambda item: item['case']):
            case = g['case']
            stage, number = case[2:].split('-')
            anchor, = [w for w in words if w[4] == number]
            row = [w[4] for w in words if abs(w[0]+w[2]-anchor[0]-anchor[2]) < 8]
            if row[:3] != [stage, 'CC', number] or row[-4] != 't':
                raise ValueError('Unexpected specimen or section plane')
            thickness, sections, depth = map(int, row[-3:])
            planes = g['dims'][2]
            if (thickness, sections, depth, planes) != ROWS[case]:
                raise ValueError('Metadata changed for '+case)
            suffix = 'Counts match.' if sections == planes else f'Counts differ by {abs(planes-sections)}.'
            if viewer[case] != f'{planes} reconstructed planes and {sections} published sections. '+suffix:
                raise ValueError('Viewer count mismatch for '+case)
            span = g['box'][5]-g['box'][4]
            print(f'{case} planes {planes}, sections {sections}, difference {planes-sections:+d}, '
                  f'centre/edge pitches {span/(planes-1):.6f}/{span/planes:.6f} header units, '
                  f'calculated depth resolution {depth} micrometres, calibration UNKNOWN')


if __name__ == '__main__':
    response = requests.get(SOURCE, timeout=60)
    response.raise_for_status()
    check(response.content)
