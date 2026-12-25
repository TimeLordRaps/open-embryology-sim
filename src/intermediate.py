"""Test stage 18 against both previously evaluated endpoints in memory."""
import subprocess
from pathlib import Path
import atlas_stream
from atlas_6524 import read

if __name__ == "__main__":
    mid = read("am")
    for key in ("CS13-836","CS23-9226"):
        endpoint = atlas_stream.fetch(key,"am")
        print(key,flush=True)
        subprocess.run(["node","intermediate.js",str(len(mid))],
                       cwd=Path(__file__).parent.parent,input=mid+endpoint,check=True)
