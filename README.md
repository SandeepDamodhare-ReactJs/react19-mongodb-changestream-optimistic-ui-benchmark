# 14. React 19 + MongoDB Change Stream Backpressure & Optimistic UI Benchmark

Empirical benchmark suite evaluating three synchronization architectures between **MongoDB Change Streams** (`watch()` with `resumeAfter` tokens and `$match` pipelines) and **React 19** concurrent UI rendering:

- **S1 (`PessimisticGrid`)**: Commit-wait synchronization after database acknowledgment and stream round-trip.
- **S2 (`OptimisticGrid`)**: Immediate client projection via `useOptimistic` with document `version` conflict detection and rollback.
- **S3 (`CoalescedGrid`)**: Server-side backpressure coalescing ring-buffer + React 19 `useTransition` batching.

## Author
**Prof. Sandeep B. Damodhare**  
Assistant Professor, Computer Science & Engineering (AIML), P. R. Pote Patil College of Engineering & Management, Amravati  
ORCID: `0009-0009-7239-7100` | GitHub: `SandeepDamodhare-ReactJs`

## Quick Start (Local Workstation)
1. Start a single-node replica set (`rs0`) on `127.0.0.1:27017` and run `node mongo-setup/init-replica-set.js`.
2. Install dependencies: `npm install` (or per workspace in `server/`, `client/`, `bench/`).
3. Start backend & client dev/preview servers, then execute `node bench/run_matrix.js`.
4. Generate statistical summaries and figures: `python bench/analyze_results.py`.
