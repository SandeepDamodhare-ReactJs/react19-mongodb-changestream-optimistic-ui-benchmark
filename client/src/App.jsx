import React, { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { FrameAndLatencyProbe } from "./telemetry/frameProbe";

const WS_URL = "ws://127.0.0.1:4014";
const API_URL = "http://127.0.0.1:4014";

export default function App() {
  const [strategy, setStrategy] = useState("S2"); // S1 | S2 | S3
  const [items, setItems] = useState([]);
  const [rollbacks, setRollbacks] = useState(0);
  const [renders, setRenders] = useState(0);
  const [isPending, startTransition] = useTransition();
  const probeRef = useRef(new FrameAndLatencyProbe());

  const [optimisticItems, applyOptimistic] = useOptimistic(
    items,
    (state, action) =>
      state.map((row) =>
        row.docKey === action.docKey
          ? { ...row, stock: row.stock + action.delta, version: row.version + 1, optimistic: true }
          : row
      )
  );

  useEffect(() => {
    setRenders((r) => r + 1);
  });

  useEffect(() => {
    const probe = probeRef.current;
    probe.start();

    const ws = new WebSocket(WS_URL);
    ws.onmessage = (msg) => {
      const payload = JSON.parse(msg.data);
      const events = payload.type === "CHANGE_BATCH" ? payload.events : payload.event ? [payload.event] : [];
      if (!events.length) return;

      const applyUpdates = () => {
        setItems((prev) => {
          const map = new Map(prev.map((d) => [d.docKey, d]));
          for (const ev of events) {
            if (!ev.docKey) continue;
            const existing = map.get(ev.docKey);
            if (!existing || Number(ev.version || 0) >= Number(existing.version || 0)) {
              map.set(ev.docKey, {
                ...(existing || {}),
                docKey: ev.docKey,
                version: ev.version,
                stock: ev.stock,
                status: ev.status || "ACTIVE",
                optimistic: false,
              });
            }
            probe.recordCommitToPaint(ev.clusterTimeMs);
          }
          return Array.from(map.values()).slice(0, 100);
        });
      };

      if (strategy === "S3") {
        startTransition(applyUpdates);
      } else {
        applyUpdates();
      }
    };

    return () => {
      ws.close();
      probe.stop();
    };
  }, [strategy]);

  async function handleMutate(row) {
    const mutationId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (strategy === "S2") {
      applyOptimistic({ docKey: row.docKey, delta: -1 });
    }
    const res = await fetch(`${API_URL}/mutate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        docKey: row.docKey,
        expectedVersion: strategy === "S2" ? row.version : undefined,
        delta: -1,
        clientMutationId: mutationId,
      }),
    });
    if (res.status === 409) {
      setRollbacks((c) => c + 1);
    }
  }

  const displayRows = strategy === "S2" ? optimisticItems : items;

  return (
    <div style={{ fontFamily: "sans-serif", padding: 16 }}>
      <h2>React 19 + MongoDB Change Stream Benchmark ({strategy})</h2>
      <div style={{ marginBottom: 12 }}>
        {["S1", "S2", "S3"].map((mode) => (
          <button
            key={mode}
            onClick={async () => {
              setStrategy(mode);
              await fetch(`${API_URL}/config`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode }),
              });
            }}
            style={{ marginRight: 8, fontWeight: strategy === mode ? "bold" : "normal" }}
          >
            {mode}
          </button>
        ))}
        <span>Rollbacks: {rollbacks} | Renders: {renders} | {isPending ? "Transitioning..." : "Idle"}</span>
      </div>
      <table border="1" cellPadding="6" cellSpacing="0">
        <thead>
          <tr>
            <th>docKey</th>
            <th>version</th>
            <th>stock</th>
            <th>state</th>
            <th>action</th>
          </tr>
        </thead>
        <tbody>
          {displayRows.slice(0, 25).map((r) => (
            <tr key={r.docKey}>
              <td>{r.docKey}</td>
              <td>{r.version}</td>
              <td>{r.stock}</td>
              <td>{r.optimistic ? "Optimistic" : "Committed"}</td>
              <td><button onClick={() => handleMutate(r)}>Decrement (-1)</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
