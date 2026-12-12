const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");
const { MongoClient } = require("mongodb");
const { ChangeStreamWorker } = require("./changeStreamWorker");

const PORT = Number(process.env.PORT || 4014);
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/?replicaSet=rs0";
const DB_NAME = process.env.MONGO_DB || "bench_changestream_r19";
const COL_NAME = process.env.MONGO_COL || "items";

async function main() {
  const app = express();
  app.use(express.json());

  const client = new MongoClient(MONGO_URI);
  await client.connect();
  const col = client.db(DB_NAME).collection(COL_NAME);

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  let jitterMs = 0;
  let strategyMode = "S2";

  const broadcast = (msg) => {
    const raw = JSON.stringify(msg);
    wss.clients.forEach((ws) => {
      if (ws.readyState === 1) {
        if (jitterMs > 0) {
          setTimeout(() => {
            if (ws.readyState === 1) ws.send(raw);
          }, Math.floor(Math.random() * jitterMs));
        } else {
          ws.send(raw);
        }
      }
    });
  };

  let worker = new ChangeStreamWorker(col, broadcast, { mode: strategyMode });
  worker.start();

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", strategyMode, jitterMs, clients: wss.clients.size });
  });

  app.post("/config", async (req, res) => {
    if (req.body.jitterMs !== undefined) jitterMs = Number(req.body.jitterMs);
    if (req.body.mode && ["S1", "S2", "S3"].includes(req.body.mode)) {
      strategyMode = req.body.mode;
      await worker.stop();
      worker = new ChangeStreamWorker(col, broadcast, {
        mode: strategyMode,
        resumeToken: worker.resumeToken,
        coalesceWindowMs: Number(req.body.coalesceWindowMs || 20),
      });
      worker.start();
    }
    res.json({ status: "updated", strategyMode, jitterMs });
  });

  app.post("/mutate", async (req, res) => {
    const { docKey, expectedVersion, delta = -1, clientMutationId } = req.body;
    const tCommitStart = Date.now();
    const doc = await col.findOne({ docKey });
    if (!doc) return res.status(404).json({ error: "Document not found" });

    const conflict =
      expectedVersion !== undefined && Number(expectedVersion) !== Number(doc.version);

    if (conflict) {
      return res.status(409).json({
        conflict: true,
        clientMutationId,
        currentVersion: doc.version,
        currentStock: doc.stock,
        commitLatencyMs: Date.now() - tCommitStart,
      });
    }

    const updated = await col.findOneAndUpdate(
      { docKey },
      {
        $inc: { version: 1, stock: Number(delta) },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" }
    );

    res.json({
      conflict: false,
      clientMutationId,
      docKey,
      version: updated.version,
      stock: updated.stock,
      commitLatencyMs: Date.now() - tCommitStart,
    });
  });

  server.listen(PORT, "127.0.0.1", () => {
    console.log(`ChangeStream benchmark server listening on http://127.0.0.1:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
