/**
 * parser.ts — Extracts dollar amounts from issue titles, labels, and bodies.
 */

export interface BountyAmount {
  value: number;
  currency: string;
  source: "title" | "label" | "body";
  raw: string;
}

// Patterns that match dollar amounts in various formats
const DOLLAR_PATTERNS = [
  // $500, $1,000, $1000.00, $50.5k
  /\$\s?([\d,]+(?:\.\d{1,2})?)\s?k?\b/gi,
  // 500 USD, 1000 usd
  /([\d,]+(?:\.\d{1,2})?)\s?(?:USD|usd)\b/g,
  // "500 dollars", "1000 dollar"
  /([\d,]+(?:\.\d{1,2})?)\s?dollars?\b/gi,
  // "bounty: 500", "reward: 1000"
  /(?:bounty|reward|prize|payout)\s*[:=]\s*\$?\s*([\d,]+(?:\.\d{1,2})?)\s?k?\b/gi,
];

function parseNumericValue(raw: string): number {
  // Remove dollar sign, commas, and spaces
  let cleaned = raw.replace(/[$,\s]/g, "");

  // Check for "k" suffix (e.g., $5k = $5000)
  const kMatch = cleaned.match(/^([\d.]+)k$/i);
  if (kMatch) {
    return parseFloat(kMatch[1]) * 1000;
  }

  return parseFloat(cleaned);
}

/**
 * Extract bounty amounts from a text string.
 */
function extractFromText(
  text: string,
  source: BountyAmount["source"]
): BountyAmount[] {
  const amounts: BountyAmount[] = [];
  const seen = new Set<number>();

  for (const pattern of DOLLAR_PATTERNS) {
    // Reset lastIndex for global regex
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(text)) !== null) {
      const raw = match[0];
      const value = parseNumericValue(raw);

      // Skip invalid or already-seen values
      if (isNaN(value) || value <= 0 || value > 1_000_000 || seen.has(value)) {
        continue;
      }

      seen.add(value);
      amounts.push({
        value,
        currency: "USD",
        source,
        raw: raw.trim(),
      });
    }
  }

  return amounts;
}

/**
 * Extract bounty amounts from issue labels.
 * Common patterns: "bounty: $500", "reward-500", "$200", "bounty-200-usd"
 */
function extractFromLabels(labels: string[]): BountyAmount[] {
  const amounts: BountyAmount[] = [];
  const seen = new Set<number>();

  for (const label of labels) {
    // Direct dollar label: "$500"
    const dollarMatch = label.match(/\$\s?([\d,]+(?:\.\d{1,2})?)\s?k?/i);
    if (dollarMatch) {
      const value = parseNumericValue(dollarMatch[0]);
      if (!isNaN(value) && value > 0 && value <= 1_000_000 && !seen.has(value)) {
        seen.add(value);
        amounts.push({
          value,
          currency: "USD",
          source: "label",
          raw: dollarMatch[0].trim(),
        });
      }
    }

    // Bounty label with number: "bounty-500", "reward: 200"
    const bountyMatch = label.match(
      /(?:bounty|reward|prize)[\s:\-_]+([\d,]+)/i
    );
    if (bountyMatch) {
      const value = parseFloat(bountyMatch[1].replace(/,/g, ""));
      if (!isNaN(value) && value > 0 && value <= 1_000_000 && !seen.has(value)) {
        seen.add(value);
        amounts.push({
          value,
          currency: "USD",
          source: "label",
          raw: bountyMatch[0].trim(),
        });
      }
    }
  }

  return amounts;
}

export interface ParsedBounty {
  amounts: BountyAmount[];
  bestAmount: number | null;
  hasBounty: boolean;
}

/**
 * Parse an issue for bounty amounts.
 */
export function parseIssueBounty(
  title: string,
  labels: string[],
  body: string | null
): ParsedBounty {
  const titleAmounts = extractFromText(title, "title");
  const labelAmounts = extractFromLabels(labels);
  const bodyAmounts = body ? extractFromText(body, "body") : [];

  const allAmounts = [...titleAmounts, ...labelAmounts, ...bodyAmounts];

  // Deduplicate by value, keeping the highest-priority source (title > label > body)
  const uniqueMap = new Map<number, BountyAmount>();
  const priority: Record<string, number> = { title: 3, label: 2, body: 1 };

  for (const amt of allAmounts) {
    const existing = uniqueMap.get(amt.value);
    if (!existing || priority[amt.source] > priority[existing.source]) {
      uniqueMap.set(amt.value, amt);
    }
  }

  const amounts = Array.from(uniqueMap.values()).sort(
    (a, b) => b.value - a.value
  );

  return {
    amounts,
    bestAmount: amounts.length > 0 ? amounts[0].value : null,
    hasBounty: amounts.length > 0,
  };
}

/**
 * Check if labels indicate a bounty issue.
 */
export function isBountyLabel(label: string): boolean {
  const lower = label.toLowerCase();
  return (
    lower.includes("bounty") ||
    lower.includes("reward") ||
    lower.includes("prize") ||
    lower.includes("💰") ||
    lower.includes("💵") ||
    lower.includes("money") ||
    /\$\d+/.test(label)
  );
}

/**
 * Format a dollar amount for display.
 */
export function formatAmount(value: number): string {
  if (value >= 1000) {
    return `$${value.toLocaleString("en-US")}`;
  }
  return `$${value}`;
}
