import { createAgentApp } from '@lucid-agents/hono';
import { z } from 'zod';
import { agent } from './agent.js';
import { riskRouter } from './routes/risk.js';
import {
  RiskScoreBody,
  RiskScoreResponse,
  ExposurePathsQuery,
  ExposurePathsResponse,
  EntityProfileQuery,
  EntityProfileResponse,
} from './schemas/index.js';

const { app, addEntrypoint } = await createAgentApp(agent);

// Mount raw Hono router for direct HTTP access
app.route('/v1/risk', riskRouter);

// ─── x402-paid Entrypoints ────────────────────────────────────────────────────

/** Risk score entrypoint — $0.05 per call */
addEntrypoint({
  key: 'risk-score',
  description: 'Compute a composite on-chain risk score for a blockchain address',
  price: '0.05',
  input: RiskScoreBody,
  output: RiskScoreResponse,
  handler: async (ctx) => {
    const t0 = Date.now();
    const input = ctx.input;

    // Delegate to route logic via in-process call
    const res = await app.request('/v1/risk/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    return { output: data };
  },
});

/** Exposure paths entrypoint — $0.10 per call */
addEntrypoint({
  key: 'exposure-paths',
  description: 'Discover high-risk exposure paths from a given address using BFS graph traversal',
  price: '0.10',
  input: ExposurePathsQuery,
  output: ExposurePathsResponse,
  handler: async (ctx) => {
    const params = new URLSearchParams(ctx.input as any).toString();
    const res = await app.request(`/v1/risk/exposure-paths?${params}`);
    const data = await res.json();
    return { output: data };
  },
});

/** Entity profile entrypoint — $0.03 per call */
addEntrypoint({
  key: 'entity-profile',
  description: 'Retrieve entity cluster profile, type classification, and sanctions proximity',
  price: '0.03',
  input: EntityProfileQuery,
  output: EntityProfileResponse,
  handler: async (ctx) => {
    const params = new URLSearchParams(ctx.input as any).toString();
    const res = await app.request(`/v1/risk/entity-profile?${params}`);
    const data = await res.json();
    return { output: data };
  },
});

// ─── Server ───────────────────────────────────────────────────────────────────

const port = Number(process.env.PORT ?? 3200);

const server = Bun.serve({ port, fetch: app.fetch });

console.log(`Counterparty Risk Agent running at http://${server.hostname}:${server.port}`);
console.log('Endpoints:');
console.log('  POST /v1/risk/score          — risk assessment ($0.05)');
console.log('  GET  /v1/risk/exposure-paths — exposure chain ($0.10)');
console.log('  GET  /v1/risk/entity-profile — entity profile ($0.03)');
console.log('  GET  /.well-known/agent.json — agent manifest');
