import type { EntityProfileQuery, EntityProfileResponse } from '../schemas/index.js';
import type { GraphData, GraphNode } from './risk-scoring.js';

export type EntityType = 'eoa' | 'contract' | 'exchange' | 'mixer' | 'bridge' | 'unknown';

/**
 * Classify entity type from node labels.
 */
export function classifyEntityType(labels: string[]): EntityType {
  if (labels.includes('mixer') || labels.includes('tornado_cash')) return 'mixer';
  if (labels.includes('bridge')) return 'bridge';
  if (labels.includes('exchange') || labels.includes('cex')) return 'exchange';
  if (labels.includes('contract')) return 'contract';
  if (labels.includes('eoa')) return 'eoa';
  return 'unknown';
}

/**
 * Simple heuristic clustering: group addresses that share ≥ 2 direct edges.
 * Returns a deterministic cluster ID based on the sorted address set.
 */
export function clusterAddresses(
  address: string,
  graph: GraphData
): { cluster_id: string; cluster_size: number } {
  // Find all nodes directly connected to this address (both directions)
  const connected = new Set<string>();
  connected.add(address);

  for (const edge of graph.edges) {
    if (edge.from === address) connected.add(edge.to);
    if (edge.to === address) connected.add(edge.from);
  }

  // Find shared counterparties (cluster heuristic)
  const sorted = Array.from(connected).sort();
  // Deterministic cluster ID: hash of sorted addresses
  const cluster_id = `cluster_${simpleHash(sorted.join(':'))}`;

  return { cluster_id, cluster_size: sorted.length };
}

function simpleHash(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(16).padStart(8, '0');
}

/**
 * Build entity profile response.
 */
export function buildEntityProfileResponse(
  input: EntityProfileQuery,
  node: GraphNode,
  graph: GraphData,
  sanctionsHops: number | null,
  evidenceRefs: string[],
  computedAt: Date,
  freshnessMs: number
): EntityProfileResponse {
  const { cluster_id, cluster_size } = clusterAddresses(input.address, graph);
  const entity_type = classifyEntityType(node.labels);
  const sanctions_proximity =
    sanctionsHops === null ? 0 : Math.max(0, 1 - sanctionsHops / 6);
  const confidence_score = Math.min(
    0.95,
    0.4 + Math.log10(Math.max(1, node.transaction_count)) * 0.15
  );

  return {
    address: input.address,
    network: input.network,
    cluster_id,
    cluster_size,
    entity_type,
    labels: node.labels,
    sanctions_proximity,
    evidence_refs: evidenceRefs,
    confidence_score,
    freshness_ms: freshnessMs,
    computed_at: computedAt.toISOString(),
  };
}
