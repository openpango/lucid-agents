import { describe, it, expect } from 'bun:test';
import {
  computeRiskScore,
  scoreToRiskLevel,
  computeSanctionsProximity,
  deriveRiskFactors,
  type GraphNode,
} from '../../src/logic/risk-scoring.js';
import {
  findExposurePaths,
  type GraphData,
} from '../../src/logic/graph-analysis.js';
import {
  classifyEntityType,
  clusterAddresses,
} from '../../src/logic/entity-clustering.js';

const makeNode = (overrides: Partial<GraphNode> = {}): GraphNode => ({
  address: '0xAAAA000000000000000000000000000000000001',
  risk_score: 0.1,
  labels: ['eoa'],
  is_sanctioned: false,
  transaction_count: 10,
  volume_usd: 500,
  ...overrides,
});

// ─── Risk Scoring ──────────────────────────────────────────────────────────────

describe('computeRiskScore', () => {
  it('returns 0 for empty factors', () => {
    expect(computeRiskScore([])).toBe(0);
  });

  it('returns clamped score for single factor', () => {
    const score = computeRiskScore([{ factor: 'test', weight: 0.8, detail: '' }]);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(1);
  });

  it('returns 1 for max-weight sanctioned factor', () => {
    const score = computeRiskScore([{ factor: 'direct_sanction', weight: 1.0, detail: '' }]);
    expect(score).toBe(1);
  });
});

describe('scoreToRiskLevel', () => {
  it('maps low range', () => expect(scoreToRiskLevel(0.1)).toBe('low'));
  it('maps medium range', () => expect(scoreToRiskLevel(0.35)).toBe('medium'));
  it('maps high range', () => expect(scoreToRiskLevel(0.6)).toBe('high'));
  it('maps critical range', () => expect(scoreToRiskLevel(0.9)).toBe('critical'));
  it('handles boundary 0.25', () => expect(scoreToRiskLevel(0.25)).toBe('medium'));
  it('handles boundary 0.5', () => expect(scoreToRiskLevel(0.5)).toBe('high'));
  it('handles boundary 0.75', () => expect(scoreToRiskLevel(0.75)).toBe('critical'));
});

describe('computeSanctionsProximity', () => {
  it('returns 1 for direct sanction (0 hops)', () => {
    expect(computeSanctionsProximity(0)).toBe(1);
  });

  it('returns 0 for no connection', () => {
    expect(computeSanctionsProximity(null)).toBe(0);
  });

  it('returns partial score for indirect connection', () => {
    const score = computeSanctionsProximity(3);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
  });

  it('proximity decreases with more hops', () => {
    const near = computeSanctionsProximity(1);
    const far = computeSanctionsProximity(4);
    expect(near).toBeGreaterThan(far);
  });
});

describe('deriveRiskFactors', () => {
  it('generates direct_sanction factor for sanctioned node', () => {
    const node = makeNode({ is_sanctioned: true });
    const factors = deriveRiskFactors(node, 0, { lookback_days: 90 });
    expect(factors.some(f => f.factor === 'direct_sanction')).toBe(true);
  });

  it('generates mixer_interaction factor for mixer labels', () => {
    const node = makeNode({ labels: ['mixer'] });
    const factors = deriveRiskFactors(node, null, { lookback_days: 90 });
    expect(factors.some(f => f.factor === 'mixer_interaction')).toBe(true);
  });

  it('generates sanctions_proximity for 1-hop neighbor', () => {
    const node = makeNode({ is_sanctioned: false });
    const factors = deriveRiskFactors(node, 1, { lookback_days: 90 });
    expect(factors.some(f => f.factor === 'sanctions_proximity')).toBe(true);
  });

  it('no sanctions_proximity factor for 3-hop neighbor', () => {
    const node = makeNode({ is_sanctioned: false });
    const factors = deriveRiskFactors(node, 3, { lookback_days: 90 });
    expect(factors.some(f => f.factor === 'sanctions_proximity')).toBe(false);
  });

  it('generates high_volume_activity for tx_count > 10000', () => {
    const node = makeNode({ transaction_count: 15000 });
    const factors = deriveRiskFactors(node, null, { lookback_days: 90 });
    expect(factors.some(f => f.factor === 'high_volume_activity')).toBe(true);
  });
});

// ─── Graph Traversal ──────────────────────────────────────────────────────────

const ADDR_A = '0xAAAA000000000000000000000000000000000001';
const ADDR_B = '0xBBBB000000000000000000000000000000000002';
const ADDR_C = '0xCCCC000000000000000000000000000000000003';

function makeGraph(): GraphData {
  const nodes = new Map();
  nodes.set(ADDR_A, makeNode({ address: ADDR_A, risk_score: 0.1 }));
  nodes.set(ADDR_B, makeNode({ address: ADDR_B, risk_score: 0.8, labels: ['mixer'] }));
  nodes.set(ADDR_C, makeNode({ address: ADDR_C, risk_score: 0.95, labels: ['sanctioned'], is_sanctioned: true }));
  return {
    nodes,
    edges: [
      { from: ADDR_A, to: ADDR_B, value_usd: 1000, tx_count: 5, risk_weight: 0.5 },
      { from: ADDR_B, to: ADDR_C, value_usd: 500, tx_count: 2, risk_weight: 0.9 },
    ],
  };
}

describe('findExposurePaths', () => {
  it('finds direct high-risk neighbors', () => {
    const paths = findExposurePaths(ADDR_A, makeGraph(), 3, 0.5);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.some(p => p.path.includes(ADDR_B))).toBe(true);
  });

  it('finds multi-hop paths', () => {
    const paths = findExposurePaths(ADDR_A, makeGraph(), 3, 0.5);
    expect(paths.some(p => p.path.includes(ADDR_C))).toBe(true);
  });

  it('respects maxDepth', () => {
    const paths = findExposurePaths(ADDR_A, makeGraph(), 1, 0.5);
    expect(paths.every(p => p.hops <= 1)).toBe(true);
  });

  it('returns empty for isolated node with no risk', () => {
    const graph: GraphData = { nodes: new Map([[ADDR_A, makeNode()]]), edges: [] };
    const paths = findExposurePaths(ADDR_A, graph, 3, 0.5);
    expect(paths.length).toBe(0);
  });

  it('sorts paths by descending risk_score', () => {
    const paths = findExposurePaths(ADDR_A, makeGraph(), 3, 0.5);
    for (let i = 1; i < paths.length; i++) {
      expect(paths[i - 1].risk_score).toBeGreaterThanOrEqual(paths[i].risk_score);
    }
  });
});

// ─── Entity Clustering ────────────────────────────────────────────────────────

describe('classifyEntityType', () => {
  it('identifies mixer', () => expect(classifyEntityType(['mixer'])).toBe('mixer'));
  it('identifies bridge', () => expect(classifyEntityType(['bridge'])).toBe('bridge'));
  it('identifies exchange', () => expect(classifyEntityType(['cex'])).toBe('exchange'));
  it('identifies eoa', () => expect(classifyEntityType(['eoa'])).toBe('eoa'));
  it('falls back to unknown', () => expect(classifyEntityType(['random'])).toBe('unknown'));
});

describe('clusterAddresses', () => {
  it('returns a deterministic cluster_id', () => {
    const graph = makeGraph();
    const r1 = clusterAddresses(ADDR_A, graph);
    const r2 = clusterAddresses(ADDR_A, graph);
    expect(r1.cluster_id).toBe(r2.cluster_id);
  });

  it('cluster_size includes connected nodes', () => {
    const graph = makeGraph();
    const { cluster_size } = clusterAddresses(ADDR_A, graph);
    expect(cluster_size).toBeGreaterThanOrEqual(2);
  });

  it('isolated node has cluster_size of 1', () => {
    const graph: GraphData = { nodes: new Map([[ADDR_A, makeNode()]]), edges: [] };
    expect(clusterAddresses(ADDR_A, graph).cluster_size).toBe(1);
  });
});
