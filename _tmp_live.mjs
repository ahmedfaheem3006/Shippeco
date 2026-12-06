import { chromium } from 'playwright';
const OUT = 'C:\\Users\\Lenovo\\AppData\\Local\\Temp\\claude\\a--work-Full-Stack-Project-Shippeco-ShipPec\\79b03dba-b165-44d8-b8ed-6728841eeba8\\scratchpad';
const b = await chromium.launch();
const errors = [];
for (const [path, w, shot] of [['/', 1440, 'live-home-1440'], ['/', 390, 'live-home-390'], ['/login', 1440, 'live-login'], ['/nope-live-check', 390, 'live-404-390']]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  p.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(`${path}: ${m.text()}`); });
  const r = await p.goto('https://shippec.com' + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  console.log(`${path} @${w}: HTTP ${r.status()} title="${await p.title()}" h1="${(await p.locator('h1').first().innerText()).replace(/\n/g, ' ')}"`);
  await p.screenshot({ path: `${OUT}/${shot}.png` });
  if (path === '/login') {
    const res = [];
    p.on('response', (x) => { if (x.url().includes('/auth/login')) res.push(`${x.status()} ACAO=${x.headers()['access-control-allow-origin']}`); });
    await p.locator('input[type="email"], input[type="text"]').first().fill('deploy-check@example.invalid');
    await p.locator('input[type="password"]').first().fill('wrong-password');
    await p.locator('button.w-full.bg-gradient-to-l').first().click();
    await p.waitForTimeout(3500);
    console.log(`login (wrong creds): ${res.join(' ') || 'no response'}`);
  }
  await p.close();
}
await b.close();
console.log('JS/CORS errors:', errors.length ? errors.join('\n') : 'none');
