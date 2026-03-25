/**
 * Cost Tracking Pattern
 * Track token usage across all API calls and compute costs.
 */

interface UsageRecord {
  timestamp: Date;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUSD: number;
}

// Pricing per 1M tokens (as of March 2026 — verify current pricing)
const PRICING: Record<string, { input: number; output: number }> = {
  "claude-opus-4-5": { input: 15.0, output: 75.0 },
  "claude-sonnet-4-5": { input: 3.0, output: 15.0 },
  "claude-haiku-4-5": { input: 0.25, output: 1.25 },
};

export class CostTracker {
  private records: UsageRecord[] = [];

  track(model: string, inputTokens: number, outputTokens: number): void {
    const pricing = PRICING[model] ?? PRICING["claude-sonnet-4-5"];
    const costUSD =
      (inputTokens / 1_000_000) * pricing.input +
      (outputTokens / 1_000_000) * pricing.output;

    this.records.push({
      timestamp: new Date(),
      model,
      inputTokens,
      outputTokens,
      costUSD,
    });
  }

  summary() {
    const total = this.records.reduce(
      (acc, r) => ({
        inputTokens: acc.inputTokens + r.inputTokens,
        outputTokens: acc.outputTokens + r.outputTokens,
        costUSD: acc.costUSD + r.costUSD,
        calls: acc.calls + 1,
      }),
      { inputTokens: 0, outputTokens: 0, costUSD: 0, calls: 0 }
    );

    return {
      ...total,
      costFormatted: `$${total.costUSD.toFixed(4)}`,
    };
  }

  reset() {
    this.records = [];
  }
}

// Usage:
// const tracker = new CostTracker();
// const response = await client.messages.create(...);
// tracker.track(response.model, response.usage.input_tokens, response.usage.output_tokens);
// console.log(tracker.summary());
