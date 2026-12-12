class ChangeStreamCoalescer {
  constructor(windowMs = 20, maxBatchSize = 250) {
    this.windowMs = windowMs;
    this.maxBatchSize = maxBatchSize;
    this.latestByDocId = new Map();
    this.timer = null;
    this.onFlush = null;
  }

  setFlushHandler(fn) {
    this.onFlush = fn;
  }

  enqueue(event) {
    const docId = event.documentKey?._id?.toString() || event.docKey;
    if (docId) {
      this.latestByDocId.set(docId, {
        ...event,
        coalescedAtMs: Date.now(),
      });
    }

    if (this.latestByDocId.size >= this.maxBatchSize) {
      this.flush();
      return;
    }

    if (!this.timer) {
      this.timer = setTimeout(() => this.flush(), this.windowMs);
    }
  }

  flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.onFlush || this.latestByDocId.size === 0) return;

    const batch = Array.from(this.latestByDocId.values());
    this.latestByDocId.clear();
    this.onFlush(batch);
  }
}

module.exports = { ChangeStreamCoalescer };
