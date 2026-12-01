const { chromium } = require('playwright');
const axe = require('fs').readFileSync(require.resolve('axe-core'), 'utf8');

(async () => {
  const url = process.argv[2];
  if (!url) {
    console.error('usage: node a11y.js <url>');
    process.exit(2);
  }
  const origin = new URL(url).host;
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const inFlight = new Set();
  const sizes = [];
  const hosts = new Set();
  page.on('request', (r) => {
    inFlight.add(r);
    const host = new URL(r.url()).host;
    if (host && host !== origin) hosts.add(host);
  });
  page.on('requestfinished', (r) => {
    sizes.push(r.sizes().then((s) => s.responseBodySize, () => 0));
    inFlight.delete(r);
  });
  page.on('requestfailed', (r) => inFlight.delete(r));
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__csp.push(`${e.effectiveDirective} ${e.blockedURI || '(inline)'}`),
    );
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  const email = page.getByLabel('Email');
  const rendered = await email.waitFor({ timeout: 10000 }).then(() => true, () => false);
  await page.waitForLoadState('networkidle');
  for (let i = 0; i < 300 && inFlight.size; i++) await page.waitForTimeout(100);
  const bytes = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);

  console.log('downloaded:', Math.round(bytes / 1000), 'kB');
  console.log('third-party hosts:', [...hosts].join(', ') || 'none');
  console.log('CSP violations:', (await page.evaluate(() => [...new Set(window.__csp)])).join(', ') || 'none');

  await page.evaluate(axe);
  const violations = await page.evaluate(async () =>
    (await axe.run()).violations.map((v) => ({ id: v.id, wcag: v.tags.some((t) => /^wcag\d+a+$/.test(t)) })),
  );
  const ids = (wcag) => violations.filter((v) => v.wcag === wcag).map((v) => v.id).join(', ') || 'none';
  console.log('axe violations, WCAG A/AA:', ids(true));
  console.log('axe violations, best practice:', ids(false));

  let signedIn = false;
  if (rendered) {
    try {
      page.setDefaultTimeout(5000);
      await email.fill('ada@example.com');
      await page.getByLabel('Password').fill('secret');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByText('Signed in as ada@example.com').waitFor();
      signedIn = true;
    } catch {}
  }
  console.log('sign in by labels and roles only:', signedIn ? 'yes' : 'no');
  await browser.close();
})();
