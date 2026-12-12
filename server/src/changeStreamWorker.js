const { ChangeStreamCoalescer } = require("./coalescer");

class ChangeStreamWorker {
  constructor(collection, broadcastFn, options = {}) {
    this.collection = collection;
    this.broadcastFn = broadcastFn;
    this.mode = options.mode || "S2"; // S1 | S2 | S3
    this.resumeToken = options.resumeToken || null;
    this.stream = null;
    this.coalescer = new ChangeStreamCoalescer(
      options.coalesceWindowMs || 20,
      options.maxBatchSize || 250
    );
    this.coalescer.setFlushHandler((batch) => {
      this.broadcastFn({
        type: "CHANGE_BATCH",
        mode: this.mode,
        count: batch.length,
        events: batch,
        resumeToken: this.resumeToken,
        emittedAtMs: Date.now(),
      });
    });
  }

  start(matchFilter = {}) {
    const pipeline = [{ $match: matchFilter }];
    const watchOptions = {
      fullDocument: "updateLookup",
      ...(this.resumeToken ? { resumeAfter: this.resumeToken } : {}),
    };

    this.stream = this.collection.watch(pipeline, watchOptions);

    this.stream.on("change", (change) => {
      this.resumeToken = change._id;
      const doc = change.fullDocument || {};
      const payload = {
        operationType: change.operationType,
        documentKey: change.documentKey,
        docKey: doc.docKey,
        version: doc.version,
        stock: doc.stock,
        status: doc.status,
        clusterTimeMs: change.clusterTime
          ? Number(change.clusterTime.high_) * 1000
          : Date.now(),
        streamReceivedAtMs: Date.now(),
      };

      if (this.mode === "S3") {
        this.coalescer.enqueue(payload);
      } else {
        this.broadcastFn({
          type: "CHANGE_EVENT",
          mode: this.mode,
          event: payload,
          resumeToken: this.resumeToken,
          emittedAtMs: Date.now(),
        });
      }
    });

    this.stream.on("error", (err) => {
      this.broadcastFn({
        type: "STREAM_ERROR",
        message: err.message,
        resumeToken: this.resumeToken,
      });
    });
  }

  async stop() {
    if (this.coalescer) {
      this.coalescer.flush();
    }
    if (this.stream) {
      await this.stream.close();
      this.stream = null;
    }
  }
}

module.exports = { ChangeStreamWorker };
