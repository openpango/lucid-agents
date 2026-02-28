import { describe, it, expect, beforeAll } from 'bun:test';
import { Hono } from 'hono';
import { riskRouter } from '../../src/routes/risk.js';
import {
  RiskScoreResponse,
  ExposurePathsResponse,
  EntityProfileResponse,
} from '../../src/schemas/index.js';

const VALID_ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const VALID_NETWORK = 'ethereum';

let app: Hono;

beforeAll(() => {
  app = new Hono();
  app.route('/v1/risk', riskRouter);
});

describe('POST /v1/risk/score', () => {
  it('returns 200 with valid risk score response', async () => {
    const res = await app.request('/v1/risk/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: VALID_ADDRESS, network: VALID_NETWORK }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    const parsed = RiskScoreResponse.safeParse(data);
    expect(parsed.success).toBe(true);
  });

  it('includes freshness_ms and confidence_score', async () => {
    const res = await app.request('/v1/risk/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: VALID_ADDRESS, network: VALID_NETWORK }),
    });
    const data = await res.json();
    expect(typeof data.freshness_ms).toBe('number');
    expect(typeof data.confidence_score).toBe('number');
    expect(data.confidence_score).toBeGreaterThanOrEqual(0);
    expect(data.confidence_score).toBeLessThanOrEqual(1);
  });

  it('returns 400 for invalid address', async () => {
    const res = await app.request('/v1/risk/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: 'invalid', network: VALID_NETWORK }),
    });
    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid JSON', async () => {
    const res = await app.request('/v1/risk/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json',
    });
    expect(res.status).toBe(400);
  });
});

describe('GET /v1/risk/exposure-paths', () => {
  it('returns 200 with valid exposure paths response', async () => {
    const res = await app.request(
      `/v1/risk/exposure-paths?address=${VALID_ADDRESS}&network=${VALID_NETWORK}`
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    const parsed = ExposurePathsResponse.safeParse(data);
    expect(parsed.success).toBe(true);
  });

  it('includes total_paths and max_depth_reached', async () => {
    const res = await app.request(
      `/v1/risk/exposure-paths?address=${VALID_ADDRESS}&network=${VALID_NETWORK}&depth=2`
    );
    const data = await res.json();
    expect(typeof data.total_paths).toBe('number');
    expect(typeof data.max_depth_reached).toBe('number');
    expect(typeof data.freshness_ms).toBe('number');
  });

  it('returns 400 for missing address', async () => {
    const res = await app.request(`/v1/risk/exposure-paths?network=${VALID_NETWORK}`);
    expect(res.status).toBe(400);
  });
});

describe('GET /v1/risk/entity-profile', () => {
  it('returns 200 with valid entity profile', async () => {
    const res = await app.request(
      `/v1/risk/entity-profile?address=${VALID_ADDRESS}&network=${VALID_NETWORK}`
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    const parsed = EntityProfileResponse.safeParse(data);
    expect(parsed.success).toBe(true);
  });

  it('includes cluster_id and entity_type', async () => {
    const res = await app.request(
      `/v1/risk/entity-profile?address=${VALID_ADDRESS}&network=${VALID_NETWORK}`
    );
    const data = await res.json();
    expect(typeof data.cluster_id).toBe('string');
    expect(typeof data.entity_type).toBe('string');
    expect(typeof data.freshness_ms).toBe('number');
  });

  it('returns 400 for missing network', async () => {
    const res = await app.request(`/v1/risk/entity-profile?address=${VALID_ADDRESS}`);
    expect(res.status).toBe(400);
  });
});
