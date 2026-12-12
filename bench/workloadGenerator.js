const { MongoClient } = require("mongodb");

async function runBurst({
  uri = "mongodb://127.0.0.1:27017/?replicaSet=rs0",
  dbName = "bench_changestream_r19",
  colName = "items",
  opsPerSec = 250,
  durationSec = 10,
  hotPoolSize = 20,
}) {
  const client = new MongoClient(uri);
  await client.connect();
  const col = client.db(dbName).collection(colName);

  const intervalMs = Math.max(1, Math.floor(1000 / opsPerSec));
  const endTime = Date.now() + durationSec * 1000;
  let sent = 0;
  let errors = 0;

  while (Date.now() < endTime) {
    const idx = Math.floor(Math.random() * hotPoolSize);
    const docKey = `item-${idx}`;
    try {
      await col.updateOne(
        { docKey },
        { $inc: { version: 1, stock: -1 }, $set: { updatedAt: new Date() } }
      );
      sent += 1;
    } catch (_err) {
      errors += 1;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  await client.close();
  return { opsPerSec, durationSec, sent, errors };
}

if (require.main === module) {
  runBurst().then((res) => console.log("Workload summary:", res));
}

module.exports = { runBurst };
