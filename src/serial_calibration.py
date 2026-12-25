"""Synthetic forecast audit. Only historical observations reach the simulator."""
import json
import math
from pathlib import Path
import subprocess
import numpy as np

PARAMETERS = {"Head circumference": (1.54,.008,.17), "Abdominal circumference": (1.56,.006,.29),
              "Femur length": (1.45,.0065,.24), "Biparietal diameter": (1.32,.0155,.16),
              "Occipitofrontal diameter": (1.58,.0075,.29)}
WEEKS = np.array([18,23,28,30,32,34,36,38,40])
N = 4096
PREDICT = """
const {serialGrowth}=require('./serial_growth');
const {metric,history}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify([1,2,3].map(count=>history.map(scores=>{
 const visits=scores.map((score,i)=>({score,week:[18,23,28][i]}));
 const {means,deviations}=serialGrowth(metric,visits.slice(-count),[30,32,34,36,38,40]);
 return [means,deviations];
}))));
"""


def audit():
    assert 6 * math.erfc(2.64 / math.sqrt(2)) <= .05
    rng = np.random.default_rng(207)
    lag = np.abs(WEEKS[:, None] - WEEKS)
    report = []
    for metric, (power, decay, noise) in PARAMETERS.items():
        covariance = (np.exp(-decay * lag**power) + noise*np.eye(len(lag))) / (1+noise)
        values, vectors = np.linalg.eigh(covariance)
        assert values.min() > 0
        records = rng.standard_normal((N, len(lag))) @ (vectors * np.sqrt(values)).T
        predictions = np.array(json.loads(subprocess.check_output(
            ["node", "-e", PREDICT], cwd=Path(__file__).parent.parent,
            input=json.dumps(dict(metric=metric, history=records[:, :3].tolist())).encode())))
        assert predictions.shape == (3, N, 2, 6)
        assert np.all(np.diff(predictions[:, :, 1], axis=0) <= 1e-12)
        for count, estimate in enumerate(predictions, 1):
            deviation = estimate[:, 1]
            assert np.all(deviation > 0)
            for shift in (0, 1):
                error = records[:, 3:] + shift - estimate[:, 0]
                covered = np.abs(error) <= 1.96 * deviation
                joint = (np.abs(error) <= 2.64 * deviation).all(axis=1).mean()
                rates = covered.mean(axis=0)
                if shift == 0:
                    assert joint >= .935 and covered.all(axis=1).mean() < .90
                    assert np.max(np.abs(rates - .95)) < .02
                    assert np.max(np.abs((error / deviation).mean(axis=0))) < .08
                    assert np.max(np.abs((error / deviation).std(axis=0) - 1)) < .06
                else:
                    assert np.all(rates < .90)
                report.append(dict(metric=metric, visits=count, future_shift=shift,
                    six_visit_band=float(joint), coverage=rates.tolist(), whole_path=float(covered.all(axis=1).mean()),
                    root_mean_square_error=np.sqrt((error**2).mean(axis=0)).tolist(),
                    mean_interval_width=(3.92*deviation.mean(axis=0)).tolist()))
    return dict(seed=207, synthetic_records_per_metric=N, target_weeks=WEEKS[3:].tolist(),
                clinical_validity="UNKNOWN", results=report)


if __name__ == "__main__":
    print(json.dumps(audit(), indent=2, allow_nan=False))

