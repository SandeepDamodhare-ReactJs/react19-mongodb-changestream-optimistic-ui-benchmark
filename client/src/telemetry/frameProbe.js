export class FrameAndLatencyProbe {
  constructor() {
    this.e2eLatencies = [];
    this.longTaskMs = 0;
    this.droppedFrames = 0;
    this.totalFrames = 0;
    this._rafId = null;
    this._lastFrameTime = performance.now();
    this._observer = null;
  }

  start() {
    if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
      this._observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.longTaskMs += entry.duration;
        }
      });
      this._observer.observe({ entryTypes: ["longtask"] });
    }

    const tick = (now) => {
      const delta = now - this._lastFrameTime;
      this._lastFrameTime = now;
      this.totalFrames += 1;
      if (delta > 16.7) {
        this.droppedFrames += 1;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  recordCommitToPaint(clusterTimeMs) {
    requestAnimationFrame(() => {
      const latency = Math.max(0, Date.now() - Number(clusterTimeMs || Date.now()));
      this.e2eLatencies.push(latency);
    });
  }

  stop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._observer) this._observer.disconnect();
  }

  summary() {
    const sorted = [...this.e2eLatencies].sort((a, b) => a - b);
    const pct = (p) => {
      if (!sorted.length) return 0;
      const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
      return Number(sorted[idx].toFixed(2));
    };
    return {
      samples: sorted.length,
      p50_ms: pct(50),
      p95_ms: pct(95),
      p99_ms: pct(99),
      longTaskTotal_ms: Number(this.longTaskMs.toFixed(2)),
      droppedFrames: this.droppedFrames,
      totalFrames: this.totalFrames,
      dropRatioPct: this.totalFrames
        ? Number(((this.droppedFrames / this.totalFrames) * 100).toFixed(2))
        : 0,
    };
  }
}
