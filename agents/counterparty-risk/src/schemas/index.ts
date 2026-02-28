import { z } from 'zod';

// ─── Request Schemas ──────────────────────────────────────────────────────────

export const NetworkSchema = z.enum([
  'ethereum',
  'base',
  'base-sepolia',
  'polygon',
  'arbitrum',
  'optimism',
  'solana',
]);
export type Network = z.infer<typeof NetworkSchema>;

export const AddressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$|^[1-9A-HJ-NP-Za-km-z]{32,44}$/, {
    message: 'Invalid blockchain address format',
  });

/** POST /v1/risk/score */
export const RiskScoreBody = z.object({
  address: AddressSchema,
  network: NetworkSchema,
  transaction_context: z
    .object({
      tx_hash: z.string().optional(),
      value_usd: z.number().nonnegative().optional(),
      counterparty: AddressSchema.optional(),
    })
    .optional(),
  threshold: z.number().min(0).max(1).default(0.5),
  lookback_days: z.number().int().min(1).max(365).default(90),
});
export type RiskScoreBody = z.infer<typeof RiskScoreBody>;

/** GET /v1/risk/exposure-paths */
export const ExposurePathsQuery = z.object({
  address: AddressSchema,
  network: NetworkSchema,
  depth: z.coerce.number().int().min(1).max(6).default(3),
  threshold: z.coerce.number().min(0).max(1).default(0.3),
});
export type ExposurePathsQuery = z.infer<typeof ExposurePathsQuery>;

/** GET /v1/risk/entity-profile */
export const EntityProfileQuery = z.object({
  address: AddressSchema,
  network: NetworkSchema,
});
export type EntityProfileQuery = z.infer<typeof EntityProfileQuery>;

// ─── Response Schemas ─────────────────────────────────────────────────────────

export const RiskFactor = z.object({
  factor: z.string(),
  weight: z.number().min(0).max(1),
  detail: z.string(),
});
export type RiskFactor = z.infer<typeof RiskFactor>;

export const ExposurePath = z.object({
  path: z.array(AddressSchema),
  risk_score: z.number().min(0).max(1),
  hops: z.number().int().min(1),
  total_value_usd: z.number().nonnegative().optional(),
});
export type ExposurePath = z.infer<typeof ExposurePath>;

export const RiskScoreResponse = z.object({
  address: AddressSchema,
  network: NetworkSchema,
  risk_score: z.number().min(0).max(1),
  risk_level: z.enum(['low', 'medium', 'high', 'critical']),
  risk_factors: z.array(RiskFactor),
  sanctions_proximity: z.number().min(0).max(1),
  evidence_refs: z.array(z.string()),
  confidence_score: z.number().min(0).max(1),
  freshness_ms: z.number().nonnegative(),
  computed_at: z.string().datetime(),
});
export type RiskScoreResponse = z.infer<typeof RiskScoreResponse>;

export const ExposurePathsResponse = z.object({
  address: AddressSchema,
  network: NetworkSchema,
  exposure_paths: z.array(ExposurePath),
  total_paths: z.number().int().nonnegative(),
  max_depth_reached: z.number().int().min(0),
  confidence_score: z.number().min(0).max(1),
  freshness_ms: z.number().nonnegative(),
  computed_at: z.string().datetime(),
});
export type ExposurePathsResponse = z.infer<typeof ExposurePathsResponse>;

export const EntityProfileResponse = z.object({
  address: AddressSchema,
  network: NetworkSchema,
  cluster_id: z.string(),
  cluster_size: z.number().int().min(1),
  entity_type: z.enum(['eoa', 'contract', 'exchange', 'mixer', 'bridge', 'unknown']),
  labels: z.array(z.string()),
  sanctions_proximity: z.number().min(0).max(1),
  evidence_refs: z.array(z.string()),
  confidence_score: z.number().min(0).max(1),
  freshness_ms: z.number().nonnegative(),
  computed_at: z.string().datetime(),
});
export type EntityProfileResponse = z.infer<typeof EntityProfileResponse>;

// ─── Error Schema ─────────────────────────────────────────────────────────────

export const ErrorResponse = z.object({
  error: z.string(),
  code: z.string(),
  detail: z.string().optional(),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;
