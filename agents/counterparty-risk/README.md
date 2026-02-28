# Counterparty Risk Graph Intelligence API

> Agent implementation for [daydreamsai/lucid-agents#179](https://github.com/daydreamsai/lucid-agents/issues/179)

An x402-gated Lucid Agents service that provides on-chain risk scoring, exposure path analysis, and entity clustering for blockchain addresses.

## Features

| Endpoint | Method | Price | Description |
|---|---|---|---|
| `/v1/risk/score` | POST | $0.05 | Composite risk score with weighted factors |
| `/v1/risk/exposure-paths` | GET | $0.10 | BFS graph traversal for exposure chain analysis |
| `/v1/risk/entity-profile` | GET | $0.03 | Entity type classification and cluster profile |

All responses include:
- `freshness_ms` — latency from computation start to response
- `confidence_score` — data quality confidence [0, 1]
- `evidence_refs` — source URLs / transaction references
- `sanctions_proximity` — normalized distance to sanctioned entity [0, 1]

## Quick Start

```bash
cp .env.example .env
# Fill in PAYMENTS_RECEIVABLE_ADDRESS and other vars

bun install
bun run dev
```

## Running Tests

```bash
bun test
```

Test suites (TDD-first order):

1. `tests/contract/schemas.test.ts` — Zod schema contracts
2. `tests/logic/risk-logic.test.ts` — Pure logic: scoring, graph traversal, clustering
3. `tests/integration/endpoints.test.ts` — HTTP endpoint integration
4. `tests/freshness/staleness.test.ts` — Freshness/staleness guarantees

## Architecture

```
src/
├── schemas/index.ts       — Zod request/response schemas
├── logic/
│   ├── risk-scoring.ts    — Risk factor derivation & score computation
│   ├── graph-analysis.ts  — BFS exposure path discovery
│   └── entity-clustering.ts — Entity type & cluster heuristics
├── routes/risk.ts         — Hono route handlers
├── agent.ts               — Lucid Agent setup with x402 payments
└── index.ts               — Server entry point with paid entrypoints
```

## Risk Score Factors

| Factor | Weight | Trigger |
|---|---|---|
| `direct_sanction` | 1.0 | Address on OFAC/SDN list |
| `sanctions_proximity` | 0.6–0.8 | Within 1-2 hops of sanctioned entity |
| `mixer_interaction` | 0.7 | Interaction with Tornado Cash / mixers |
| `high_risk_exchange` | 0.5 | Associated with non-compliant exchange |
| `high_volume_activity` | 0.3 | > 10,000 transactions in lookback window |

## Environment Variables

See [`.env.example`](.env.example) for all configuration options.

## Payment Configuration

Uses [x402](https://x402.org) for micropayment gating. Set `PAYMENTS_RECEIVABLE_ADDRESS` to your wallet on the target network.

```
NETWORK=base-sepolia
PAYMENTS_RECEIVABLE_ADDRESS=0x...
FACILITATOR_URL=https://facilitator.x402.org
```

## Related

- [Issue #179](https://github.com/daydreamsai/lucid-agents/issues/179) — Original PRD
- [x402 Payments docs](https://x402.org)
- [@lucid-agents/hono](../../packages/hono) — Hono integration
- [@lucid-agents/payments](../../packages/payments) — x402 payment middleware
