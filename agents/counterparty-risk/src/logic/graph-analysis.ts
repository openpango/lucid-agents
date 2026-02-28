import type { ExposurePath, ExposurePathsQuery, ExposurePathsResponse } from '../schemas/index.js';
import type { GraphEdge, GraphNode } from './risk-scoring.js';

export interface GraphData {
  nodes: Map<string, GraphNode>;
  edges: GraphEdge[];
}

/**
 * BFS-based exposure path discovery.
 * Returns all paths from `startAddress` that exceed the risk threshold.
 */
export function findExposurePaths(
  startAddress: string,
  graph: GraphData,
  maxDepth: number,
  riskThreshold: number
): ExposurePath[] {
  const results: ExposurePath[] = [];
  type QueueItem = { path: string[]; cumulativeRisk: number; valueUsd: number };

  const queue: QueueItem[] = [
    { path: [startAddress], cumulativeRisk: 0, valueUsd: 0 },
  ];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    const { path, cumulativeRisk, valueUsd } = current;
    const tail = path[path.length - 1];

    if (path.length > maxDepth + 1) continue;

    if (visited.has(tail) && path.length > 1) continue;
    visited.add(tail);

    const tailNode = graph.nodes.get(tail);
    if (!tailNode) continue;

    // Record path if it breaches threshold (but not the start node alone)
    if (path.length > 1 && tailNode.risk_score >= riskThreshold) {
      results.push({
        path: [...path] as [string, ...string[]],
        risk_score: tailNode.risk_score,
        hops: path.length - 1,
        total_value_usd: valueUsd,
      });
    }

    if (path.length - 1 >= maxDepth) continue;

    for (const edge of graph.edges) {
      if (edge.from === tail && !path.includes(edge.to)) {
        queue.push({
          path: [...path, edge.to],
          cumulativeRisk: Math.max(cumulativeRisk, edge.risk_weight),
          valueUsd: valueUsd + edge.value_usd,
        });
      }
    }
  }

  return results.sort((a, b) => b.risk_score - a.risk_score);
}

/**
 * Build an exposure-paths response from graph data.
 */
export function buildExposurePathsResponse(
  input: ExposurePathsQuery,
  graph: GraphData,
  computedAt: Date,
  freshnessMs: number
): ExposurePathsResponse {
  const paths = findExposurePaths(
    input.address,
    graph,
    input.depth,
    input.threshold
  );

  const maxDepthReached = paths.reduce((acc, p) => Math.max(acc, p.hops), 0);
  const avgRisk =
    paths.length > 0
      ? paths.reduce((s, p) => s + p.risk_score, 0) / paths.length
      : 0;
  const confidence_score = paths.length > 0 ? Math.min(0.95, 0.6 + avgRisk * 0.35) : 0.5;

  return {
    address: input.address,
    network: input.network,
    exposure_paths: paths,
    total_paths: paths.length,
    max_depth_reached: maxDepthReached,
    confidence_score,
    freshness_ms: freshnessMs,
    computed_at: computedAt.toISOString(),
  };
}
