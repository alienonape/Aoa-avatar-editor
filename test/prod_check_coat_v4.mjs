import puppeteer from '/workspace/unknowns_walkin_env_preview/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const m of [false, true]) {
  const p = await b.newPage(); await p.setViewport(m ? { width: 412, height: 900, isMobile: true, hasTouch: true } : { width: 1280, height: 860 }); if (m) await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  const errs = []; p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); p.on('console', (x) => { const t = x.text(); if (x.type() === 'error' || /Content Security|violat|Refused/i.test(t)) errs.push(x.type() + ' ' + t.slice(0, 200)); }); p.on('requestfailed', (r) => errs.push('REQFAILED ' + r.url().slice(0, 100)));
  const bad = []; p.on('response', (r) => { if (r.status() >= 400 && !/api\/session/.test(r.url())) bad.push(r.status() + ' ' + r.url().slice(0, 100)); });
  await p.goto('https://editor.alienonape.com/', { waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 1500));
  const info = await p.evaluate(async () => { const r = {}; r.login = !!document.querySelector('[data-a=login]');
    const cat = await import('/catalog.js'); const t = cat.COLS.aoa.traits; r.slots = cat.COLS.aoa.slots.map((s) => s[1]).join('|');
    r.counts = { chest: t.tattoochest.length, face: t.tattooface.length, body: t.tattoobody.length, coat: t.coat.length }; r.coat = t.coat.map((x) => [x.name, x.label, x.thumb]); r.url = ['v2','v3','v4'].map((v) => cat.glbUrl('aoa', 'cheetah_coat_hq_' + v, 'coat'));
    r.thumb = await Promise.all(['v2','v3','v4'].map(async (v) => (await fetch('/thumbs/coat_cheetah_coat_hq_' + v + '.png')).status)); r.thumbNone = (await fetch('/thumbs/coat_none.png')).status;
    for (const f of ['wallet_mm.js', 'tattoo_options.js', 'coat_options.js', 'app.js']) r[f] = (await fetch('/' + f)).status; return r; });
  console.log(m ? 'MOBILE 412x900 dark' : 'DESKTOP', JSON.stringify(info), 'errors:', errs.length ? errs.join(' ; ') : 'none', 'bad responses:', bad.join(';') || 'none'); await p.close();
}
await b.close();
