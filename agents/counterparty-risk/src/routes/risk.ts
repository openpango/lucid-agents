import { Hono } from 'hono';
import { z } from 'zod';
import {
  EntityProfileQuery,
  ExposurePathsQuery,
  RiskScoreBody,
} from '../schemas/index.js';
import { buildRiskResponse, deriveRiskFactors, type GraphNode } from '../logic/risk-scoring.js';
import { buildExposurePathsResponse, type GraphData } from '../logic/graph-analysis.js';
import { buildEntityProfileResponse } from '../logic/entity-clustering.js';

export const riskRouter = new Hono();

/**
 * Stub data provider — replace with real on-chain data source in production.
 */
function getMockGraphData(): GraphData {
  const nodes = new Map<string, GraphNode>();
  nodes.set('0x0000000000000000000000000000000000000001', {
    address: '0x0000000000000000000000000000000000000001',
    risk_score: 0.9,
    labels: ['mixer', 'sanctioned'],
    is_sanctioned: true,
    transaction_count: 5000,
    volume_usd: 10_000_000,
  });
  return {
    nodes,
    edges: [],
  };
}

function getMockNode(address: string): GraphNode {
  return {
    address,
    risk_score: 0.1,
    labels: ['eoa'],
    is_sanctioned: false,
    transaction_count: 42,
    volume_usd: 1_000,
  };
}

/** POST /v1/risk/score */
riskRouter.post('/score', async (c) => {
  const t0 = Date.now();
  const body = await c.req.json().catch(() => null);
  const parsed = RiskScoreBody.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', code: 'INVALID_INPUT', detail: parsed.error.message }, 400);
  }

  const input = parsed.data;
  const graph = getMockGraphData();
  const node = graph.nodes.get(input.address) ?? getMockNode(input.address);
  const sanctionsHops = node.is_sanctioned ? 0 : null;

  const response = buildRiskResponse(
    input,
    node,
    sanctionsHops,
    ['https://ofac.treasury.gov/', `https://etherscan.io/address/${input.address}`],
    new Date(),
    Date.now() - t0
  );

  return c.json(response);
});

/** GET /v1/risk/exposure-paths */
riskRouter.get('/exposure-paths', async (c) => {
  const t0 = Date.now();
  const parsed = ExposurePathsQuery.safeParse(c.req.query());
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', code: 'INVALID_INPUT', detail: parsed.error.message }, 400);
  }

  const input = parsed.data;
  const graph = getMockGraphData();
  if (!graph.nodes.has(input.address)) {
    graph.nodes.set(input.address, getMockNode(input.address));
  }

  const response = buildExposurePathsResponse(input, graph, new Date(), Date.now() - t0);
  return c.json(response);
});

/** GET /v1/risk/entity-profile */
riskRouter.get('/entity-profile', async (c) => {
  const t0 = Date.now();
  const parsed = EntityProfileQuery.safeParse(c.req.query());
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', code: 'INVALID_INPUT', detail: parsed.error.message }, 400);
  }

  const input = parsed.data;
  const graph = getMockGraphData();
  const node = graph.nodes.get(input.address) ?? getMockNode(input.address);

  const response = buildEntityProfileResponse(
    input,
    node,
    graph,
    node.is_sanctioned ? 0 : null,
    [`https://etherscan.io/address/${input.address}`],
    new Date(),
    Date.now() - t0
  );

  return c.json(response);
});
