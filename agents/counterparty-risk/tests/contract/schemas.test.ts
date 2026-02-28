import { describe, it, expect } from 'bun:test';
import {
  RiskScoreBody,
  ExposurePathsQuery,
  EntityProfileQuery,
  RiskScoreResponse,
  ExposurePathsResponse,
  EntityProfileResponse,
  AddressSchema,
  NetworkSchema,
} from '../../src/schemas/index.js';

const VALID_EVM_ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const VALID_NETWORK = 'ethereum';

describe('Schemas — Contract Tests', () => {
  describe('AddressSchema', () => {
    it('accepts valid EVM address', () => {
      expect(AddressSchema.safeParse(VALID_EVM_ADDRESS).success).toBe(true);
    });

    it('rejects invalid address', () => {
      expect(AddressSchema.safeParse('not-an-address').success).toBe(false);
    });

    it('rejects empty string', () => {
      expect(AddressSchema.safeParse('').success).toBe(false);
    });
  });

  describe('NetworkSchema', () => {
    it('accepts supported networks', () => {
      for (const net of ['ethereum', 'base', 'base-sepolia', 'polygon', 'arbitrum', 'optimism']) {
        expect(NetworkSchema.safeParse(net).success).toBe(true);
      }
    });

    it('rejects unknown network', () => {
      expect(NetworkSchema.safeParse('avalanche').success).toBe(false);
    });
  });

  describe('RiskScoreBody', () => {
    it('parses minimal valid input', () => {
      const result = RiskScoreBody.safeParse({ address: VALID_EVM_ADDRESS, network: VALID_NETWORK });
      expect(result.success).toBe(true);
      expect(result.data?.threshold).toBe(0.5);
      expect(result.data?.lookback_days).toBe(90);
    });

    it('parses with optional transaction_context', () => {
      const result = RiskScoreBody.safeParse({
        address: VALID_EVM_ADDRESS,
        network: VALID_NETWORK,
        transaction_context: { tx_hash: '0xabc', value_usd: 1000 },
      });
      expect(result.success).toBe(true);
    });

    it('rejects threshold out of range', () => {
      expect(RiskScoreBody.safeParse({ address: VALID_EVM_ADDRESS, network: VALID_NETWORK, threshold: 1.5 }).success).toBe(false);
    });

    it('rejects lookback_days > 365', () => {
      expect(RiskScoreBody.safeParse({ address: VALID_EVM_ADDRESS, network: VALID_NETWORK, lookback_days: 400 }).success).toBe(false);
    });
  });

  describe('ExposurePathsQuery', () => {
    it('parses valid query', () => {
      const result = ExposurePathsQuery.safeParse({ address: VALID_EVM_ADDRESS, network: VALID_NETWORK });
      expect(result.success).toBe(true);
      expect(result.data?.depth).toBe(3);
    });

    it('rejects depth > 6', () => {
      expect(ExposurePathsQuery.safeParse({ address: VALID_EVM_ADDRESS, network: VALID_NETWORK, depth: '7' }).success).toBe(false);
    });
  });

  describe('EntityProfileQuery', () => {
    it('parses valid query', () => {
      const result = EntityProfileQuery.safeParse({ address: VALID_EVM_ADDRESS, network: VALID_NETWORK });
      expect(result.success).toBe(true);
    });

    it('requires both address and network', () => {
      expect(EntityProfileQuery.safeParse({ address: VALID_EVM_ADDRESS }).success).toBe(false);
      expect(EntityProfileQuery.safeParse({ network: VALID_NETWORK }).success).toBe(false);
    });
  });

  describe('RiskScoreResponse', () => {
    it('validates a well-formed response', () => {
      const result = RiskScoreResponse.safeParse({
        address: VALID_EVM_ADDRESS,
        network: VALID_NETWORK,
        risk_score: 0.42,
        risk_level: 'medium',
        risk_factors: [{ factor: 'test', weight: 0.5, detail: 'test detail' }],
        sanctions_proximity: 0.1,
        evidence_refs: ['https://example.com'],
        confidence_score: 0.85,
        freshness_ms: 120,
        computed_at: new Date().toISOString(),
      });
      expect(result.success).toBe(true);
    });

    it('rejects risk_score > 1', () => {
      expect(
        RiskScoreResponse.safeParse({
          address: VALID_EVM_ADDRESS, network: VALID_NETWORK,
          risk_score: 1.5, risk_level: 'critical',
          risk_factors: [], sanctions_proximity: 0, evidence_refs: [],
          confidence_score: 0.9, freshness_ms: 100, computed_at: new Date().toISOString(),
        }).success
      ).toBe(false);
    });
  });
});
