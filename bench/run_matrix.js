const fs = require("fs");
const path = require("path");
const { runBurst } = require("./workloadGenerator");

const SERVER_URL = process.env.SERVER_URL || "http://127.0.0.1:4014";
const STRATEGIES = ["S1", "S2", "S3"];
const BURST_RATES = [50, 250, 1000];
const TRIALS = Number(process.env.TRIALS || 3);

async function runMatrix() {
  const outDir = path.join(__dirname, "..", "results");
  fs.mkdirSync(outDir, { recursive: true });
  const rows = [];

  for (const mode of STRATEGIES) {
    for (const opsPerSec of BURST_RATES) {
      for (let trial = 1; trial <= TRIALS; trial++) {
        await fetch(`${SERVER_URL}/config`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, jitterMs: mode === "S2" ? 40 : 0 }),
        });

        const t0 = Date.now();
        const stats = await runBurst({ opsPerSec, durationSec: 5, hotPoolSize: 25 });
        const elapsedSec = (Date.now() - t0) / 1000;

        rows.push({
          strategy: mode,
          opsPerSec,
          trial,
          sent: stats.sent,
          errors: stats.errors,
          actualThroughput_ops_s: Number((stats.sent / Math.max(0.01, elapsedSec)).toFixed(2)),
          timestamp: new Date().toISOString(),
        });
        console.log(`Completed ${mode} | rate=${opsPerSec}/s | trial=${trial}/${TRIALS}`);
      }
    }
  }

  const outFile = path.join(outDir, "benchmark_runs.json");
  fs.writeFileSync(outFile, JSON.stringify(rows, null, 2));
  console.log(`Saved ${rows.length} benchmark runs to ${outFile}`);
}

runMatrix().catch((err) => {
  console.error(err);
  process.exit(1);
});
