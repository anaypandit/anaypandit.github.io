// Run against a local static server with Playwright and its Chromium browser installed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const base = new URL(process.env.RFL_BASE_URL || 'http://127.0.0.1:8000/');
const options = { headless: true, args: ['--enable-unsafe-swiftshader'] };
if (process.env.RFL_BROWSER) options.executablePath = process.env.RFL_BROWSER;

async function run() {
  const browser = await chromium.launch(options);
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (error) => errors.push(error.stack || error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    // Count submitted draw calls to distinguish a hidden canvas from a truly idle renderer.
    await page.addInitScript(() => {
      window.drawCounts = {};
      for (const method of [
        'drawArrays',
        'drawElements',
        'drawArraysInstanced',
        'drawElementsInstanced',
      ]) {
        const proto = WebGL2RenderingContext.prototype,
          original = proto[method];
        proto[method] = function (...args) {
          const id = this.canvas.id;
          if (id) window.drawCounts[id] = (window.drawCounts[id] || 0) + 1;
          return original.apply(this, args);
        };
      }
    });
    await page.goto(base.href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    assert.equal(await page.locator('#vehiclePanel').isHidden(), true);
    assert.equal(await page.locator('#earthPanel').isVisible(), true);
    const distances = [];
    for (const metres of [55, 400, 250000, 24000000]) {
      await page.locator('[data-range="' + metres + '"]').click();
      await page.waitForFunction(
        (range) => document.querySelector('[data-range="' + range + '"]').getAttribute('aria-pressed') === 'true',
        metres,
      );
      assert.match(await page.locator('#worldScale').innerText(), /1:1/);
      distances.push(Number(await page.locator('#distanceRange').inputValue()));
    }
    assert.deepEqual(distances, [...new Set(distances)].sort((a, b) => a - b));
    await page.locator('#geoLabel').waitFor({ state: 'visible' });
    const counts = await page.evaluate(async () => {
      const get = (id) => document.getElementById(id);
      const change = (el, value, event) => {
        el.value = value;
        el.dispatchEvent(new Event(event));
      };
      const targets = ['booster', 'upper', 'site'];
      const chapterStarts = [0, 3, 17, 20, 35, 47, 54];
      let mismatch = 0;
      for (let i = 0; i < 300; i++) {
        const t = ((i * 1999) % 6001) / 100;
        change(get('worldMode'), targets[i % targets.length], 'change');
        change(get('distanceRange'), (i * 41) % 1001, 'input');
        change(get('missionTime'), t, 'input');
        const actual = Number(get('missionTime').value);
        if (
          Math.abs(t - actual) > 0.03 ||
          !get('chapters').children[chapterStarts.findLastIndex((s) => actual >= s)].hasAttribute(
            'aria-current',
          )
        )
          mismatch++;
        if (i % 5 === 4) await new Promise(requestAnimationFrame);
      }
      return { seeks: 300, targetChanges: 300, distanceChanges: 300, mismatch };
    });
    assert.equal(counts.mismatch, 0);
    console.log('PASS', counts.seeks, 'timeline seeks,', counts.targetChanges, 'target selections and', counts.distanceChanges, 'distance changes');
    await page.goto(new URL('?camera=booster&at=15&range=75&play=1', base).href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    const recoveryCanvas = await page.locator('#globeCanvas').elementHandle();
    await page.waitForFunction(() => Number(document.querySelector('#missionTime').value) >= 17.3);
    assert.equal(await page.locator('#worldMode').inputValue(), 'booster');
    assert.equal(await page.locator('#distanceValue').innerText(), '75 m');
    assert.equal(await recoveryCanvas.evaluate(canvas => canvas === document.getElementById('globeCanvas')), true);
    await page.locator('#miniPlay').click();
    console.log('PASS recovery link starts playback and follows the booster through separation on the same Earth canvas');
    await page.goto(new URL('?focus=vehicle&mode=hangar&detail=payload&explode=1', base).href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    await page.locator('#vehicleCanvas').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('+');
    await page.locator('#shareView').click();
    await page.waitForFunction(() => document.querySelector('#shareView').textContent === 'Copied');
    const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    assert.equal(shared.searchParams.get('focus'), 'vehicle');
    assert.equal(shared.searchParams.get('detail'), 'payload');
    assert.equal(shared.searchParams.get('explode'), '1');
    assert.ok(Number(shared.searchParams.get('vehiclePose').split(',')[2]) > 1);
    await page.goto(shared.href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    assert.equal(await page.locator('#vehicleState').innerText(), 'Exploded assembly');
    assert.equal(await page.locator('#detailFocus').inputValue(), 'payload');
    await page.goto(new URL('?focus=vehicle&mode=hangar&detail=aft&explode=0', base).href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    assert.equal(await page.locator('#detailFocus').inputValue(), 'aft');
    assert.equal(await page.locator('#vehicleState').innerText(), 'Assembled vehicle');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#vehiclePanel').isHidden(), true);
    await page.getByRole('button', { name: 'Seek to On pad at 0 seconds' }).click();
    await page.locator('[data-expand="earthPanel"]').click();
    await page.locator('#missionRate').selectOption('4');
    await page.waitForTimeout(250);
    const hiddenStart = await page.evaluate(() => window.drawCounts.vehicleCanvas || 0);
    for (let i = 0; i < 2; i++) {
      await page.locator('#miniPlay').click();
      await page.waitForFunction(
        () => document.querySelector('#miniPlay').getAttribute('aria-label') === 'Replay mission',
        null,
        { timeout: 30000 },
      );
    }
    const hiddenEnd = await page.evaluate(() => window.drawCounts.vehicleCanvas || 0);
    assert.equal(hiddenEnd, hiddenStart);
    console.log('PASS two full 60-second mission replays at 4× and zero hidden-camera draw calls');
    await page.keyboard.press('Escape');
    for (let i = 0; i < 3; i++) {
      const ids = i % 2 ? ['globeCanvas', 'vehicleCanvas'] : ['vehicleCanvas', 'globeCanvas'];
      for (const id of ids)
        await page.evaluate((id) => {
          const gl = document.getElementById(id).getContext('webgl2');
          const ext = gl.getExtension('WEBGL_lose_context');
          window.lossExtensions ||= {};
          window.lossExtensions[id] = ext;
          ext.loseContext();
        }, id);
      await page.waitForFunction(() => document.querySelector('#worldMode').disabled);
      await page.getByRole('button', { name: 'Seek to Touchdown at 47 seconds' }).click();
      await page.waitForFunction(() =>
        document.querySelector('#globeCanvas').style.backgroundImage.includes('phase-5'),
      );
      for (const id of ids) {
        await page.evaluate((id) => window.lossExtensions[id].restoreContext(), id);
        await page.waitForFunction(
          (id) => !document.getElementById(id).getContext('webgl2').isContextLost(),
          id,
        );
      }
      await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    }
    console.log('PASS six interrupted and restored WebGL contexts, with chapter replay during loss');
    const hd = await browser.newPage({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 2 });
    await hd.goto(new URL('?focus=world&camera=upper&at=29', base).href);
    await hd.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    const resolution = await hd
      .locator('#globeCanvas')
      .evaluate((c) => ({ w: c.width, h: c.height, area: c.width * c.height, cssWidth: c.clientWidth }));
    assert.ok(resolution.area <= 4_000_000 && resolution.cssWidth > 2400);
    console.log('PASS high-density expanded view', resolution);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
