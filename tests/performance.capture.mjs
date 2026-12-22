import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: process.env.PERF_BROWSER_CHANNEL || 'chrome' });
const results = [];
const baseURL = process.env.PERF_BASE_URL || 'http://127.0.0.1:3168';
for (const width of [390, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const requests = [];
  const safeUrl = (value) => {
    try {
      const url = new URL(value);
      return url.origin + url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id');
    } catch { return '[invalid-url]'; }
  };
  page.on('request', (request) => requests.push({ url: safeUrl(request.url()), resourceType: request.resourceType(), method: request.method() }));
  // Install observers before navigation; buffered entries capture FCP and LCP from first paint.
  await page.addInitScript(() => {
    const metrics = { fcp: null, lcp: null, cls: 0, inp: null, interactions: new Map() };
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (entry.name === 'first-contentful-paint') metrics.fcp = entry.startTime;
      }).observe({ type: 'paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) metrics.lcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) metrics.cls += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (entry.interactionId) {
          metrics.interactions.set(entry.interactionId, Math.max(metrics.interactions.get(entry.interactionId) || 0, entry.duration));
          const durations = [...metrics.interactions.values()].sort((a, b) => a - b);
          metrics.inp = durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.98))] || null;
        }
      }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
    } catch {}
    Object.defineProperty(window, '__wPerf', { value: metrics, configurable: false });
  });
  const coldStartedAt = Date.now();
  await page.goto(baseURL + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('h1').first().waitFor({ state: 'visible' });
  const coldToHeadingMs = Date.now() - coldStartedAt;
  let internalNavigationMs = null;
  let discoverDirectMs = null;
  const discover = page.locator('a[href="/discover"]:visible').first();
  if (await discover.count()) {
    const navStartedAt = Date.now();
    await discover.click({ timeout: 5000 }).catch(() => {});
    await page.getByRole('heading', { name: /Discover/i }).first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    internalNavigationMs = Date.now() - navStartedAt;
  } else {
    const discoverStartedAt = Date.now();
    await page.goto(baseURL + '/discover', { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    discoverDirectMs = Date.now() - discoverStartedAt;
  }
  const button = page.locator('button:visible').first();
  let clickToFeedbackMs = null;
  if (await button.count()) {
    const started = await page.evaluate(() => performance.now());
    await button.click({ timeout: 3000 }).catch(() => {});
    clickToFeedbackMs = await page.evaluate((startedAt) => new Promise((resolve) => {
      requestAnimationFrame(() => resolve(performance.now() - startedAt));
    }), started);
  }
  let serverSuccessToVisibleUiMs = null;
  if (process.env.PERF_ACTION_SELECTOR && process.env.PERF_FEEDBACK_SELECTOR) {
    const actionResponse = page.waitForResponse((response) => {
      const request = response.request();
      return request.method() === 'POST' && Boolean(request.headers()['next-action']);
    }, { timeout: 30000 });
    await page.locator(process.env.PERF_ACTION_SELECTOR).click();
    const response = await actionResponse;
    await response.finished();
    const successAt = Date.now();
    await page.locator(process.env.PERF_FEEDBACK_SELECTOR).waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    serverSuccessToVisibleUiMs = Date.now() - successAt;
    if (!response.ok()) serverSuccessToVisibleUiMs = null;
  }
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource');
    const perf = window.__wPerf || {};
    const images = resources.filter(r => /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/i.test(r.name));
    const scripts = resources.filter(r => /\.js(\?|$)/i.test(r.name));
    return { ttfbMs: nav.responseStart - nav.requestStart, domContentLoadedMs: nav.domContentLoadedEventEnd, loadMs: nav.loadEventEnd, fcpMs: perf.fcp, lcpMs: perf.lcp, inpCandidateMs: perf.inp, interactionCount: perf.interactions?.size || 0, cls: perf.cls, transferBytes: nav.transferSize + resources.reduce((n, r) => n + r.transferSize, 0), encodedBytes: resources.reduce((n, r) => n + r.encodedBodySize, 0), resourceCount: resources.length, jsCount: scripts.length, scriptBytes: scripts.reduce((n, r) => n + r.encodedBodySize, 0), imageCount: images.length, imageBytes: images.reduce((n, r) => n + r.encodedBodySize, 0), browserSupabaseRequestCount: resources.filter(r => r.name.includes('.supabase.co/')).length, documentHeight: document.documentElement.scrollHeight };
  });
  const warmStartedAt = Date.now();
  await page.goto(baseURL + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('h1').first().waitFor({ state: 'visible' });
  const warmToHeadingMs = Date.now() - warmStartedAt;
  results.push({ width, coldToHeadingMs, warmToHeadingMs, internalNavigationMs, discoverDirectMs, clickToFeedbackMs, serverSuccessToVisibleUiMs, ...metrics, requests });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
