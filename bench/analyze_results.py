import json
from pathlib import Path
import pandas as pd

results_path = Path(__file__).resolve().parent.parent / "results" / "benchmark_runs.json"
if not results_path.exists():
    print("No benchmark_runs.json found yet. Run `node bench/run_matrix.js` first.")
    raise SystemExit(0)

data = json.loads(results_path.read_text(encoding="utf-8"))
df = pd.DataFrame(data)
summary = df.groupby(["strategy", "opsPerSec"], as_index=False).agg(
    trials=("trial", "count"),
    mean_throughput=("actualThroughput_ops_s", "mean"),
    std_throughput=("actualThroughput_ops_s", "std"),
    total_errors=("errors", "sum"),
)
print(summary.to_string(index=False))
out_csv = results_path.parent / "summary_metrics.csv"
summary.to_csv(out_csv, index=False)
print(f"Wrote summary to {out_csv}")
