"""Pinned, in-memory-only inputs for the additional specimen evaluation."""
from atlas_stream import BASE,NoRedirect,build_opener,verified_bytes
PINS={
 'CS15-3512':('e83a5cf93154a8d2a6a5ab582c1539c9b7613dcc41247f5f7c448422e773ec0e','720caddd695007801a7345ff9d0f899f5e2df5277b3b4abdecd5e59fb26f1b83'),
 'CS16-6517':('21590514c7188022426320898176ec00063d0c1818242dcc5dae9fa4e3074538','43303488a6c6d86299fb863f6af20069d563e195c9d858c86749666632cf3f34'),
 'CS17-6521':('2fe06b58335ccedb0ffe8961efc0f1e4c285cfe31ebce7fbb13c764e176f69b3','a0735d0f302060e410f9816be01e1f1f81892a1c8e4dda93e634c1bb149620d3')}
def read(case,ext):
    digest=PINS[case][('am','tif').index(ext)]
    with build_opener(NoRedirect()).open(BASE+f'3DAtlas_{case}-labels-v2016-01.{ext}',timeout=90) as r:
        return verified_bytes(r,digest)
