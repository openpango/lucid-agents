import { createAgent } from '@lucid-agents/core';
import { http } from '@lucid-agents/http';
import { payments, paymentsFromEnv } from '@lucid-agents/payments';

/**
 * Counterparty Risk Graph Intelligence Agent
 *
 * Provides x402-gated endpoints for on-chain risk analysis:
 *   - POST /v1/risk/score          — composite risk score for an address
 *   - GET  /v1/risk/exposure-paths — BFS exposure path analysis
 *   - GET  /v1/risk/entity-profile — entity type & cluster profile
 */
export const agent = await createAgent({
  name: 'counterparty-risk',
  version: '0.1.0',
  description:
    'Counterparty Risk Graph Intelligence API: on-chain risk scoring, exposure path analysis, and entity clustering with x402 payments',
})
  .use(http())
  .use(
    payments({
      config: paymentsFromEnv(),
    })
  )
  .build();
