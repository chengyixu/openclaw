import { FetchResult } from './types';

/**
 * Try fetching the price using plain HTTP fetch + regex extraction first.
 * If that fails (JS-rendered page), fall back to Chrome CDP.
 */
export async function fetchPrice(
  url: string,
  selector: string,
  forceCDP: boolean = false
): Promise<FetchResult> {
  if (!forceCDP) {
    try {
      const result = await fetchWithHTTP(url, selector);
      if (result.price) return result;
    } catch {
      // Fall through to CDP
    }
  }

  try {
    const result = await fetchWithCDP(url, selector);
    return result;
  } catch (err: any) {
    return {
      price: null,
      error: `CDP failed: ${err.message || err}`,
      method: 'cdp',
    };
  }
}

async function fetchWithHTTP(
  url: string,
  selector: string
): Promise<FetchResult> {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  });

  if (!response.ok) {
    return { price: null, error: `HTTP ${response.status}`, method: 'fetch' };
  }

  const html = await response.text();

  // Try to extract text content from the selector
  // Convert CSS selector to a simple regex-based extraction
  const price = extractFromHTML(html, selector);
  if (price) {
    return { price, error: null, method: 'fetch' };
  }

  return {
    price: null,
    error: 'Could not extract price from HTML with fetch',
    method: 'fetch',
  };
}

function extractFromHTML(html: string, selector: string): string | null {
  // Handle common CSS selectors by converting to regex patterns
  // This is a best-effort approach for static HTML

  // Extract class-based selectors: .class-name
  const classMatch = selector.match(/^\.([a-zA-Z0-9_-]+)$/);
  if (classMatch) {
    const className = classMatch[1];
    const regex = new RegExp(
      `class\\s*=\\s*["'][^"']*\\b${escapeRegex(className)}\\b[^"']*["'][^>]*>([^<]+)`,
      'i'
    );
    const match = html.match(regex);
    if (match) return cleanPrice(match[1]);
  }

  // Handle #id selectors
  const idMatch = selector.match(/^#([a-zA-Z0-9_-]+)$/);
  if (idMatch) {
    const id = idMatch[1];
    const regex = new RegExp(
      `id\\s*=\\s*["']${escapeRegex(id)}["'][^>]*>([^<]+)`,
      'i'
    );
    const match = html.match(regex);
    if (match) return cleanPrice(match[1]);
  }

  // Handle element.class selectors
  const elemClassMatch = selector.match(/^([a-zA-Z]+)\.([a-zA-Z0-9_-]+)$/);
  if (elemClassMatch) {
    const [, elem, className] = elemClassMatch;
    const regex = new RegExp(
      `<${escapeRegex(elem)}[^>]*class\\s*=\\s*["'][^"']*\\b${escapeRegex(className)}\\b[^"']*["'][^>]*>([^<]+)`,
      'i'
    );
    const match = html.match(regex);
    if (match) return cleanPrice(match[1]);
  }

  // Handle data-attribute selectors
  const dataAttrMatch = selector.match(
    /\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]+)["']?)?\]/
  );
  if (dataAttrMatch) {
    const [, attr, value] = dataAttrMatch;
    let regex: RegExp;
    if (value) {
      regex = new RegExp(
        `${escapeRegex(attr)}\\s*=\\s*["']${escapeRegex(value)}["'][^>]*>([^<]+)`,
        'i'
      );
    } else {
      regex = new RegExp(`${escapeRegex(attr)}[^>]*>([^<]+)`, 'i');
    }
    const match = html.match(regex);
    if (match) return cleanPrice(match[1]);
  }

  return null;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanPrice(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

async function fetchWithCDP(
  url: string,
  selector: string
): Promise<FetchResult> {
  let chromeLauncher: any;
  let CDP: any;

  try {
    chromeLauncher = await import('chrome-launcher');
  } catch {
    return {
      price: null,
      error:
        'chrome-launcher not available. Install with: npm i -g chrome-launcher',
      method: 'cdp',
    };
  }

  try {
    CDP = (await import('chrome-remote-interface')).default;
  } catch {
    return {
      price: null,
      error:
        'chrome-remote-interface not available. Install with: npm i -g chrome-remote-interface',
      method: 'cdp',
    };
  }

  let chrome: any = null;
  let client: any = null;

  try {
    chrome = await chromeLauncher.launch({
      chromeFlags: [
        '--headless',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    client = await CDP({ port: chrome.port });
    const { Page, Runtime, DOM } = client;

    await Promise.all([Page.enable(), Runtime.enable(), DOM.enable()]);

    await Page.navigate({ url });
    await Page.loadEventFired();

    // Wait a bit for JS to render
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Extract text content using the CSS selector
    const result = await Runtime.evaluate({
      expression: `
        (() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          return el ? el.textContent.trim() : null;
        })()
      `,
      returnByValue: true,
    });

    const price =
      result.result && result.result.value
        ? cleanPrice(result.result.value)
        : null;

    return {
      price,
      error: price ? null : 'Element not found via CDP',
      method: 'cdp',
    };
  } finally {
    if (client) {
      try {
        await client.close();
      } catch {}
    }
    if (chrome) {
      try {
        await chrome.kill();
      } catch {}
    }
  }
}
