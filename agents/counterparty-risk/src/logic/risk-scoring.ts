import type { RiskFactor, RiskScoreBody, RiskScoreResponse } from '../schemas/index.js';

export interface GraphNode {
  address: string;
  risk_score: number;
  labels: string[];
  is_sanctioned: boolean;
  transaction_count: number;
  volume_usd: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  value_usd: number;
  tx_count: number;
  risk_weight: number;
}

/**
 * Compute a composite risk score from weighted factors.
 * Score is clamped to [0, 1].
 */
export function computeRiskScore(factors: RiskFactor[]): number {
  if (factors.length === 0) return 0;
  const totalWeight = factors.reduce((acc, f) => acc + f.weight, 0);
  if (totalWeight === 0) return 0;
  const weightedSum = factors.reduce((acc, f) => acc + f.weight * f.weight, 0);
  return Math.min(1, Math.max(0, weightedSum / totalWeight));
}

/**
 * Map a numeric score to a categorical risk level.
 */
export function scoreToRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
  if (score < 0.25) return 'low';
  if (score < 0.5) return 'medium';
  if (score < 0.75) return 'high';
  return 'critical';
}

/**
 * Compute sanctions proximity: shortest hop distance to a sanctioned entity,
 * normalized to [0, 1].  maxHops determines the normalization denominator.
 */
export function computeSanctionsProximity(
  directHops: number | null,
  maxHops = 6
): number {
  if (directHops === null) return 0;
  if (directHops === 0) return 1;
  return Math.max(0, 1 - directHops / maxHops);
}

/**
 * Derive risk factors from node attributes (pure function, easily testable).
 */
export function deriveRiskFactors(
  node: GraphNode,
  sanctionsHops: number | null,
  input: Pick<RiskScoreBody, 'lookback_days'>
): RiskFactor[] {
  const factors: RiskFactor[] = [];

  if (node.is_sanctioned) {
    factors.push({
      factor: 'direct_sanction',
      weight: 1.0,
      detail: 'Address appears directly on a sanctions list',
    });
  }

  if (sanctionsHops !== null && sanctionsHops <= 2 && !node.is_sanctioned) {
    factors.push({
      factor: 'sanctions_proximity',
      weight: 0.6 + (2 - sanctionsHops) * 0.2,
      detail: `Within ${sanctionsHops} hop(s) of a sanctioned entity`,
    });
  }

  if (node.labels.includes('mixer') || node.labels.includes('tornado_cash')) {
    factors.push({
      factor: 'mixer_interaction',
      weight: 0.7,
      detail: 'Address has interacted with a known mixer protocol',
    });
  }

  if (node.labels.includes('high_risk_exchange')) {
    factors.push({
      factor: 'high_risk_exchange',
      weight: 0.5,
      detail: 'Address is associated with a high-risk exchange',
    });
  }

  if (node.transaction_count > 10000) {
    factors.push({
      factor: 'high_volume_activity',
      weight: 0.3,
      detail: `High transaction volume: ${node.transaction_count} txns in ${input.lookback_days} days`,
    });
  }

  return factors;
}

/**
 * Build a synthetic risk response (for use without a live data source).
 * In production, replace mock data fetching with real graph DB / API calls.
 */
export function buildRiskResponse(
  input: RiskScoreBody,
  node: GraphNode,
  sanctionsHops: number | null,
  evidenceRefs: string[],
  computedAt: Date,
  freshnessMs: number
): RiskScoreResponse {
  const factors = deriveRiskFactors(node, sanctionsHops, input);
  const risk_score = computeRiskScore(factors);
  const sanctions_proximity = computeSanctionsProximity(sanctionsHops);
  const confidence_score = Math.min(
    1,
    0.5 + Math.log10(Math.max(1, node.transaction_count)) * 0.1
  );

  return {
    address: input.address,
    network: input.network,
    risk_score,
    risk_level: scoreToRiskLevel(risk_score),
    risk_factors: factors,
    sanctions_proximity,
    evidence_refs: evidenceRefs,
    confidence_score,
    freshness_ms: freshnessMs,
    computed_at: computedAt.toISOString(),
  };
}
