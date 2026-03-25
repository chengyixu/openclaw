import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

export async function runAudit(url, options = {}) {
  const chrome = await chromeLauncher.launch({
    chromeFlags: ['--headless', '--no-sandbox', '--disable-gpu']
  });

  try {
    const result = await lighthouse(url, {
      port: chrome.port,
      output: 'json',
      onlyCategories: ['performance'],
      formFactor: options.mobile ? 'mobile' : 'desktop',
      screenEmulation: options.mobile
        ? { mobile: true, width: 375, height: 812 }
        : { mobile: false, width: 1350, height: 940 },
      throttling: options.noThrottle
        ? { cpuSlowdownMultiplier: 1, throughputKbps: 0 }
        : undefined,
    });

    const { audits, categories } = result.lhr;

    return {
      url,
      timestamp: new Date().toISOString(),
      score: Math.round(categories.performance.score * 100),
      metrics: {
        fcp: audits['first-contentful-paint']?.numericValue,
        lcp: audits['largest-contentful-paint']?.numericValue,
        cls: audits['cumulative-layout-shift']?.numericValue,
        tbt: audits['total-blocking-time']?.numericValue,
        si: audits['speed-index']?.numericValue,
        ttfb: audits['server-response-time']?.numericValue,
      }
    };
  } finally {
    await chrome.kill();
  }
}
