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
    const ready = (p = page) => p.waitForFunction(() => document.getElementById('rendererStatus').hidden &&
      !document.getElementById('worldMode').disabled);
    const section = (p, name) => p.locator('.section-nav [href="#' + name + '"]');
    async function checkSection(p, active) {
      await p.locator('#' + active).waitFor({ state: 'visible' });
      assert.equal(await section(p, active).getAttribute('aria-current'), 'location');
      for (const id of ['flight', 'vehicle', 'site'].filter(id => id !== active)) {
        assert.equal(await p.locator('#' + id).isHidden(), true);
      }
    }
    async function checkGuide(p) {
      const articles = p.locator('#site article');
      assert.equal(await articles.count(), 4, 'all four guide topics are peers');
      const sizes = [];
      const typeSizes = [];
      for (const article of await articles.all()) {
        const title = article.getByRole('heading', {level: 2});
        assert.ok(await title.isVisible(), 'each guide topic has a visible title');
        const label = await title.innerText();
        const facts = await article.locator('dl dd').allInnerTexts();
        assert.ok(facts.length >= 2 && facts.every(value => /[0-9]/.test(value)),
          label + ' highlights its key measurements');
        const sources = article.locator('a[href^="https://"]');
        assert.ok(await sources.count() > 0, label + ' cites an external source');
        assert.equal(await sources.count(), await sources.and(article.getByRole('link', {name: /\S/})).count(),
          label + ' source links have accessible names');
        const visual = article.locator('figure > :first-child');
        await visual.scrollIntoViewIfNeeded();
        for (const img of await article.locator('figure img').all()) {
          await img.evaluate(image => image.decode());
          assert.ok(await img.evaluate(image => image.naturalWidth > 0), label + ' visual loaded');
        }
        assert.ok(await visual.isVisible(), label + ' visual is visible');
        const {width, height} = await visual.boundingBox();
        assert.ok(width > 0 && height > 0, label + ' has a visible illustration');
        sizes.push(width * height);
        typeSizes.push(await article.evaluate(card =>
          ['h2', 'p', 'dd', '.note-links a'].map(selector => getComputedStyle(card.querySelector(selector)).fontSize)));
      }
      assert.ok(Math.min(...sizes) >= Math.max(...sizes) * 0.85,
        'guide illustrations share a similar display area: ' + sizes.join(', '));
      for (const sizes of typeSizes) assert.deepEqual(sizes, typeSizes[0], 'topic typography is consistent');
    }
    async function checkGuideAnchor(p, id) {
      await checkSection(p, 'site');
      await p.waitForFunction(id => {
        if (location.hash !== '#' + id) return false;
        const target = document.getElementById(id);
        if (!target) return false;
        const bounds = target.getBoundingClientRect();
        return bounds.top < innerHeight && bounds.bottom > 0;
      }, id);
    }
    async function checkAtEndpoint(p) {
      const atEnd = await p.locator('#missionTime').evaluate(input =>
        Math.abs(input.valueAsNumber - Number(input.max)) < 1e-7);
      assert.ok(atEnd, 'scrubber reaches the calculated endpoint');
    }
    async function checkLaunchView(p) {
      await checkSection(p, 'flight');
      await ready(p);
      assert.equal(await p.locator('#earthPanel').getAttribute('aria-modal'), null);
      assert.equal(await p.locator('#worldMode').inputValue(), 'booster');
      assert.equal(await p.locator('#distanceValue').innerText(), '55 m');
      assert.deepEqual(await p.locator('[data-range][aria-pressed="true"]').evaluateAll(
        buttons => buttons.map(button => button.dataset.range)), ['55']);
      assert.equal(await p.locator('#flightMode').inputValue(), 'illustrated');
      assert.equal(await p.locator('#missionTime').inputValue(), '-3');
      assert.equal(await p.locator('#missionRate').inputValue(), '1');
    }
    await checkLaunchView(page);
    assert.equal(await page.locator('#missionTime').getAttribute('max'), '692');
    assert.equal(await page.locator('#endClock').innerText(), '11:32');
    assert.equal(await page.locator('#flightMode option[value="physics"]').innerText(), 'Unguided physics');
    assert.equal(await page.locator('#flightMode option[value="illustrated"]').innerText(), 'Illustrated recovery');
    assert.equal(await page.locator('#chapters option').filter({hasText: 'Touchdown'}).count(), 1);
    const watchLinks = await page.locator('a[href]').evaluateAll(links => links.map(link => new URL(link.href))
      .filter(url => url.origin === location.origin && url.pathname === location.pathname && url.search)
      .map(url => ({ href: url.href, rate: url.searchParams.get('rate') })));
    assert.ok(watchLinks.length > 0, 'built-in watch links were found');
    for (const link of watchLinks) {
      assert.ok(link.rate === null || Number(link.rate) === 1, 'built-in link should run in real time: ' + link.href);
    }
    assert.equal(await page.locator('#worldCoords, #worldScale, #engineReadout').count(), 0);
    assert.ok(await page.evaluate(() => window.drawCounts.globeCanvas > 0));
    assert.equal(await page.evaluate(() => window.drawCounts.vehicleCanvas || 0), 0);
    await section(page, 'vehicle').click();
    await checkSection(page, 'vehicle');
    await page.waitForFunction(() => window.drawCounts.vehicleCanvas > 0);
    assert.equal(await page.locator('#vehiclePanel').getAttribute('aria-modal'), null);
    assert.equal(await page.locator('#vehicleCanvas').isVisible(), true);
    assert.equal(await page.locator('#detailFocus').inputValue(), 'stack');
    await page.locator('#detailFocus').selectOption('gear');
    await page.locator('#shareView').click();
    await page.waitForFunction(() => document.querySelector('#shareView').textContent === 'Copied');
    const inlineLink = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    assert.equal(inlineLink.hash, '#vehicle');
    assert.equal(inlineLink.searchParams.get('detail'), 'gear');
    const sharedStudio = await context.newPage();
    await sharedStudio.goto(inlineLink.href);
    await checkSection(sharedStudio, 'vehicle');
    assert.equal(await sharedStudio.locator('#vehiclePanel').getAttribute('aria-modal'), null);
    assert.equal(await sharedStudio.locator('#detailFocus').inputValue(), 'gear');
    await sharedStudio.close();
    await page.locator('#inspect').click();
    assert.equal(await page.locator('#vehiclePanel').getAttribute('aria-modal'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#vehiclePanel').getAttribute('aria-modal'), null);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'inspect');
    await section(page, 'site').click();
    await checkSection(page, 'site');
    assert.equal(await section(page, 'site').innerText(), 'Simulation guide');
    assert.equal(await page.locator('#references').isVisible(), true);
    await checkGuide(page);
    await section(page, 'flight').click();
    await checkSection(page, 'flight');
    await page.goBack();
    await checkSection(page, 'site');
    await page.goBack();
    await checkSection(page, 'vehicle');
    await page.goForward();
    await checkSection(page, 'site');
    await page.goForward();
    await checkSection(page, 'flight');
    await ready();
    const modelNoteLink = page.locator('#modelNoteLink');
    assert.equal(await modelNoteLink.innerText(), 'Illustrated recovery');
    await modelNoteLink.click();
    await checkGuideAnchor(page, 'recovery-notes');
    const nasaFilm = page.locator('#paceFootage');
    assert.equal(await nasaFilm.isVisible(), true);
    assert.match(await nasaFilm.innerText(), /NASA|PACE/i);
    assert.equal(await nasaFilm.getAttribute('href'), 'https://www.youtube.com/watch?v=40hAso0Jfno');
    await page.goBack();
    await checkSection(page, 'flight');
    const notes = await context.newPage();
    await notes.goto(new URL('#references', base).href);
    await checkGuideAnchor(notes, 'references');
    for (const id of ['imagery-notes', 'recovery-notes', 'physics-notes']) {
      await notes.goto(new URL('#' + id, base).href);
      await checkGuideAnchor(notes, id);
    }
    await notes.reload();
    await checkGuideAnchor(notes, 'physics-notes');
    await section(notes, 'flight').click();
    await checkSection(notes, 'flight');
    await notes.goBack();
    await checkGuideAnchor(notes, 'physics-notes');
    await notes.goForward();
    await checkSection(notes, 'flight');
    await notes.close();
    console.log('PASS Simulation guide topics, imagery, source links and direct navigation');
    console.log('PASS fresh Flight deck frames the rocket, optional Vehicle inspector sharing and back/forward navigation');
    const phone = await browser.newPage({viewport: {width: 320, height: 697}, isMobile: true, hasTouch: true});
    await phone.goto(base.href);
    await checkLaunchView(phone);
    const earthBounds = await phone.locator('#globeCanvas').boundingBox();
    assert.ok(earthBounds.width >= 250 && earthBounds.height >= 200 && earthBounds.y < 697);
    const eventPicker = phone.getByRole('combobox', {name: 'Flight event'});
    await eventPicker.selectOption({label: await eventPicker.locator('option').filter({hasText: 'Touchdown'}).innerText()});
    assert.equal(await phone.locator('#missionTime').inputValue(), '452');
    assert.equal(await phone.locator('#boosterState').innerText(), 'Landed');
    await phone.getByRole('slider', {name: 'Mission time'}).focus();
    await phone.keyboard.press('Home');
    assert.equal(await phone.locator('#missionTime').inputValue(), '-3');
    assert.equal(await eventPicker.evaluate(select => select.selectedIndex), 0);
    for (const id of ['miniPlay', 'missionTime', 'chapters', 'missionRate']) {
      const bounds = await phone.locator('#' + id).boundingBox();
      assert.ok(bounds && bounds.width > 0 && bounds.x >= 0 && bounds.x + bounds.width <= 321, '320px timeline fits ' + id);
    }
    await section(phone, 'vehicle').click();
    await checkSection(phone, 'vehicle');
    await phone.waitForFunction(() => !document.getElementById('detailFocus').disabled &&
      document.getElementById('studioStatus').hidden);
    const mobileLayout = await phone.evaluate(() => {
      const canvas = document.getElementById('vehicleCanvas').getBoundingClientRect();
      const tag = document.querySelector('#vehiclePanel .cam-label').getBoundingClientRect();
      const center = canvas.left + canvas.width / 2;
      return { width: canvas.width, height: canvas.height, top: canvas.top,
        labelCoversNose: tag.width > 0 && tag.left < center && tag.right > center,
        scrollWidth: document.documentElement.scrollWidth, innerWidth, innerHeight };
    });
    assert.ok(mobileLayout.width >= 250 && mobileLayout.height >= 200 && mobileLayout.top < mobileLayout.innerHeight);
    assert.ok(mobileLayout.scrollWidth <= mobileLayout.innerWidth + 1, 'no horizontal overflow on the narrowest phone');
    assert.equal(mobileLayout.labelCoversNose, false, 'studio label leaves the vehicle nose visible');
    await phone.locator('#detailFocus').selectOption('aft');
    await phone.locator('#inspect').click();
    await phone.locator('[data-expand="vehiclePanel"]').click();
    assert.equal(await phone.locator('#vehicleCanvas').isVisible(), true);
    await section(phone, 'site').click();
    await checkSection(phone, 'site');
    await checkGuide(phone);
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'model notes fit the 320 px phone');
    await section(phone, 'flight').click();
    await checkSection(phone, 'flight');
    await phone.close();
    console.log('PASS 320 px mobile close-up launch view, Vehicle inspector and flight navigation');
    const flight = page.locator('#flightMode');
    assert.equal(await flight.inputValue(), 'illustrated', 'the flight deck opens on the pad recovery');
    const oldSession = await browser.newPage({
      storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [{
        name: 'rfl-meridian-session-2',
        value: JSON.stringify({ flightMode: 'physics', time: 60, worldMode: 'upper',
          earthPose: [-0.5, 0.29, 75], paths: false, rate: 2 }),
      }] }] },
    });
    await oldSession.goto(base.href);
    await checkLaunchView(oldSession);
    assert.equal(await oldSession.locator('#paths').getAttribute('aria-pressed'), 'false');
    await oldSession.goto(new URL('?flight=physics', base).href);
    await checkSection(oldSession, 'flight');
    await oldSession.waitForFunction(() => document.getElementById('rendererStatus').hidden);
    assert.equal(await oldSession.locator('#flightMode').inputValue(), 'physics');
    await checkAtEndpoint(oldSession);
    assert.equal(await oldSession.locator('#worldMode').inputValue(), 'upper');
    assert.equal(await oldSession.locator('#missionRate').inputValue(), '1', 'legacy saved physics speed is ignored');
    await oldSession.goto(new URL('?flight=unknown', base).href);
    await oldSession.waitForFunction(() => document.getElementById('rendererStatus').hidden);
    assert.equal(await oldSession.locator('#flightMode').inputValue(), 'illustrated');
    assert.equal(Number(await oldSession.locator('#missionTime').inputValue()), -3);
    await oldSession.addInitScript(() => {
      if (!location.search) localStorage.setItem('rfl-meridian-session-3-illustrated',
        JSON.stringify({ time: 0, worldMode: 'booster', earthPose: [-0.5, 0.29, 17500000], openingOverview: true }));
    });
    await oldSession.goto(base.href);
    await checkLaunchView(oldSession);
    await oldSession.goto(new URL('?camera=globe', base).href);
    await oldSession.waitForFunction(() => document.querySelector('[data-range="24000000"]').getAttribute('aria-pressed') === 'true');
    assert.match(await oldSession.locator('#distanceValue').innerText(), /24,000 km/);
    await oldSession.close();
    const returning = await browser.newPage({
      storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [{
        name: 'rfl-meridian-session-3-illustrated', value: JSON.stringify({ rate: 64 }),
      }] }] },
    });
    await returning.goto(new URL('?camera=site&range=250000&at=0', base).href);
    await ready(returning);
    assert.equal(await returning.locator('#worldMode').inputValue(), 'site');
    assert.equal(await returning.locator('#distanceValue').textContent(), '250 km');
    assert.equal(await returning.locator('#missionRate').inputValue(), '1', 'saved 64× does not override normal entry');
    await returning.locator('#missionRate').selectOption('64');
    await returning.reload();
    await ready(returning);
    assert.equal(await returning.locator('#missionRate').inputValue(), '1', 'reloading after a manual 64× selection starts at 1×');
    for (const explicitRate of ['0.5', '16']) {
      await returning.goto(new URL('?rate=' + explicitRate, base).href);
      await ready(returning);
      assert.equal(await returning.locator('#missionRate').inputValue(), explicitRate, 'an explicit custom speed link is honored');
    }
    await returning.goto(base.href);
    await checkLaunchView(returning);
    await returning.close();
    console.log('PASS migrated launch overview and impact sessions, independent experiment progress and explicit Earth link');
    const coast = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await coast.goto(new URL('?flight=illustrated&at=17&camera=site&earthPose=0,0.28,155000&paths=1', base).href);
    await ready(coast);
    assert.equal(await coast.locator('#missionTime').inputValue(), '143', 'legacy separation link opens at T+02:23');
    const pathPixels = await coast.evaluate(() => {
      const canvas = document.getElementById('globeCanvas'), gl = canvas.getContext('webgl2');
      const paths = document.getElementById('paths'), timeline = document.getElementById('missionTime');
      function toggleAndRead() {
        paths.click();
        // Seeking the same frame draws synchronously so both buffers have identical terrain and camera pose.
        timeline.dispatchEvent(new Event('input'));
        const rgba = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        return rgba;
      }
      const off = toggleAndRead(), on = toggleAndRead();
      let changed = 0;
      for (let i = 0; i < on.length; i += 4) {
        if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 24) changed++;
      }
      return changed;
    });
    assert.ok(pathPixels > 10, 'regional paths must be visible over Earth imagery, saw ' + pathPixels + ' changed pixels');
    await coast.close();
    console.log('PASS regional trajectory visible on the real Earth canvas at', pathPixels, 'pixels');
    const canvas = await page.locator('#globeCanvas').elementHandle();
    await checkLaunchView(page);
    for (const [mode, rate] of [['physics', 1], ['physics', 4], ['illustrated', 1], ['illustrated', 4]]) {
      await flight.selectOption(mode);
      await page.locator('#missionRate').selectOption(String(rate));
      const measured = await page.evaluate(async () => {
        const scrubber = document.getElementById('missionTime'), play = document.getElementById('playMission');
        const nextFrame = () => new Promise(requestAnimationFrame);
        play.click();
        const wallStart = await nextFrame(), missionStart = Number(scrubber.value);
        let now;
        do { now = await nextFrame(); } while (now - wallStart < 1100);
        const missionDelta = Number(scrubber.value) - missionStart;
        play.click();
        return { wallDelta: (now - wallStart) / 1000, missionDelta, step: Number(scrubber.step) || 0 };
      });
      assert.ok(Math.abs(measured.missionDelta - rate * measured.wallDelta) <= measured.step + 0.1,
        mode + ' ' + rate + '× should run at the advertised speed: ' + JSON.stringify(measured));
    }
    await page.locator('#missionRate').selectOption('1');
    await page.locator('#chapters').selectOption({index: 0});
    assert.equal(await page.locator('#distanceValue').innerText(), '55 m');
    assert.equal(await page.locator('#missionTime').getAttribute('max'), '692');
    assert.equal(await page.locator('#endClock').innerText(), '11:32');
    for (const [name, seconds, stamp] of [
      ['Separation', 143, '02:23'], ['Boostback', 156, '02:36'], ['Entry burn', 346, '05:46'],
      ['Landing burn', 418, '06:58'], ['Touchdown', 452, '07:32'], ['Coast', 620, '10:20'],
    ]) {
      const option = page.locator('#chapters option').filter({hasText: name});
      assert.ok((await option.innerText()).includes(stamp));
      await page.locator('#chapters').selectOption(await option.getAttribute('value'));
      assert.equal(Number(await page.locator('#missionTime').inputValue()), seconds);
      assert.equal(await page.locator('#missionClock').innerText(), stamp);
    }
    await page.locator('#chapters').selectOption({index: 0});
    console.log('PASS normal and accelerated mission clocks against elapsed wall time');
    assert.equal(await flight.inputValue(), 'illustrated', 'the selected recovery plays on the same flight deck');
    const propulsion = await page.evaluate(async () => {
      const { buildVehicle } = await import('./mission/vehicle.js');
      const { Vector3 } = await import('./vendor/three.module.min.js');
      const model = buildVehicle();
      model.root.updateMatrixWorld(true);
      const stages = [model.booster, model.upper];
      const engines = stages.map(stage => {
        const bells = [], plumes = [];
        const origin = mesh => stage.worldToLocal(mesh.localToWorld(new Vector3())).toArray();
        stage.traverse(mesh => {
          if (mesh.isMesh && mesh.name === 'Engine bell') bells.push(origin(mesh));
          if (mesh.isMesh && mesh.name === 'Engine plume') plumes.push(origin(mesh));
        });
        return { bells, plumes };
      });
      const firing = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([boosterFire, upperFire]) => {
        model.articulate({ boosterFire, upperFire, time: 2 });
        return stages.map(stage => stage.getObjectByName('Engine plume').visible);
      });
      return { engines, firing };
    });
    for (const { bells, plumes } of propulsion.engines) {
      assert.equal(bells.length, 1);
      assert.deepEqual(plumes, bells);
      assert.ok(Math.hypot(bells[0][0], bells[0][2]) < 1e-6, 'nozzle must be centered');
    }
    assert.deepEqual(propulsion.firing, [[false, false], [true, false], [false, true], [true, true]]);
    assert.equal(await page.locator('#vehicle').isHidden(), true);
    assert.equal(await page.locator('#site').isHidden(), true);
    await page.locator('.section-nav [href="#vehicle"]').click();
    await page.locator('.record-grid').waitFor({ state: 'visible' });
    assert.match(await page.locator('.record-grid').innerText(), /1\s*\+\s*1/);
    await page.locator('.section-nav [href="#flight"]').click();
    await page.locator('#globeCanvas').scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    console.log('PASS one centered nozzle mesh and independently firing plume per stage');
    async function visibleExhaust({frame, mode}) {
      const { Scene, Vector3 } = await import('./vendor/three.module.min.js');
      const { missionSeconds } = await import('./mission/mission-clock.js');
      const timeline = document.getElementById('missionTime');
      const seek = value => {
        timeline.value = value;
        timeline.dispatchEvent(new Event('input'));
      };
      // Capture the production Earth camera at the booster burn, including all imagery layers.
      let view;
      const beforeRender = Scene.prototype.onBeforeRender;
      Scene.prototype.onBeforeRender = function(renderer, scene, camera) {
        if (renderer.domElement.id === 'globeCanvas') view = { renderer, scene, camera };
        return beforeRender.apply(this, arguments);
      };
      try {
        seek(missionSeconds(frame, mode));
      } finally {
        Scene.prototype.onBeforeRender = beforeRender;
      }
      const { renderer, scene, camera } = view;
      const plume = scene.getObjectsByProperty('name', 'Engine plume').find(mesh => {
        const point = mesh.getWorldPosition(new Vector3()).project(camera);
        return mesh.visible && Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) <= 1;
      });
      const gl = renderer.getContext(), canvas = renderer.domElement;
      const nozzle = plume.getWorldPosition(new Vector3()).project(camera);
      const x = Math.round((nozzle.x + 1) * canvas.width / 2);
      const y = Math.round((nozzle.y + 1) * canvas.height / 2);
      const half = 8, size = 2 * half + 1;
      function patch(lit) {
        plume.visible = lit;
        renderer.render(scene, camera);
        const rgba = new Uint8Array(size * size * 4);
        gl.readPixels(x - half, y - half, size, size, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        return rgba;
      }
      const off = patch(false), on = patch(true);
      let count = 0;
      for (let i = 0; i < on.length; i += 4) {
        const pixel = i / 4;
        if (Math.hypot(pixel % size - half, Math.floor(pixel / size) - half) > half) continue;
        if (Math.max(on[i] - off[i], on[i + 1] - off[i + 1], on[i + 2] - off[i + 2]) > 20) count++;
      }
      seek(Number(timeline.min));
      return count;
    }
    for (const [mode, time] of [['illustrated', 27.4], ['illustrated', 36.6], ['illustrated', 44.1], ['physics', 23.9]]) {
      await flight.selectOption(mode);
      const lit = await page.evaluate(visibleExhaust, { frame: time, mode });
      assert.ok(lit >= 6, mode + ' exhaust must brighten pixels next to the nozzle at ' + time + ', got ' + lit);
      console.log('PASS', mode, 'engine plume at', time, 'with', lit, 'brightened nozzle pixels');
    }
    assert.equal(await page.locator('#vehiclePanel').isHidden(), true);
    assert.equal(await page.locator('#earthPanel').isVisible(), true);
    const distances = [];
    for (const metres of [55, 400, 250000, 24000000]) {
      await page.locator('[data-range="' + metres + '"]').click();
      await page.waitForFunction(
        (range) => document.querySelector('[data-range="' + range + '"]').getAttribute('aria-pressed') === 'true',
        metres,
      );
      distances.push(Number(await page.locator('#distanceRange').inputValue()));
    }
    assert.deepEqual(distances, [...new Set(distances)].sort((a, b) => a - b));
    await page.locator('#geoLabel').waitFor({ state: 'visible' });
    async function stressControls() {
      return page.evaluate(async () => {
        const get = (id) => document.getElementById(id);
        const change = (el, value, event) => {
          el.value = value;
          el.dispatchEvent(new Event(event));
        };
        const targets = ['booster', 'upper', 'site'];
        const mode = get('flightMode').value;
        const { missionSeconds } = await import('./mission/mission-clock.js');
        const chapters = get('chapters'), scrubber = get('missionTime');
        const chapterStarts = mode === 'physics'
          ? (await import('./mission/free-flight.js')).freeFlightChapters.map(([frame]) => missionSeconds(frame, mode))
          : [-3, 0, 143, 156, 346, 418, 452, 620];
        const optionTimes = [...chapters.options].map(option => missionSeconds(Number(option.value), mode));
        if (chapterStarts.some(start => !optionTimes.some(at => Math.abs(at - start) < 0.01)) ||
            optionTimes.some((start, i) => i > 0 && start <= optionTimes[i - 1])) {
          throw new Error('Mission event picker differs from the flight schedule');
        }
        const min = Number(scrubber.min), max = Number(scrubber.max), step = Number(scrubber.step) || 0.01;
        const ticks = Math.floor((max - min) / step) + 1;
        let mismatch = 0;
        for (let i = 0; i < 300; i++) {
          const t = min + ((i * 19997) % ticks) * step;
          change(get('worldMode'), targets[i % targets.length], 'change');
          change(get('distanceRange'), (i * 41) % 1001, 'input');
          change(get('missionTime'), t, 'input');
          const actual = Number(get('missionTime').value);
          if (
            Math.abs(t - actual) > 0.03 ||
            chapters.selectedIndex !== optionTimes.findLastIndex(start => actual + 1e-7 >= start)
          )
            mismatch++;
          if (i % 5 === 4) await new Promise(requestAnimationFrame);
        }
        return mismatch;
      });
    }
    const signatures = [];
    for (const mode of ['physics', 'illustrated']) {
      await flight.selectOption(mode);
      assert.equal(await stressControls(), 0, mode + ' seek / target / distance stress');
      const inconsistentLabels = await page.evaluate(async mode => {
        const sample = mode === 'physics'
          ? (await import('./mission/free-flight.js')).freeFlightPosition
          : (await import('./mission/world-state.js')).missionPosition;
        const target = document.getElementById('worldMode');
        const scrubber = document.getElementById('missionTime');
        const { missionSeconds, replayFrame } = await import('./mission/mission-clock.js');
        const inconsistent = [];
        for (const time of [0, 8, 17.1, 20, 26.25, 32, 35.9, 36.6, 38.5, 40.3, 46, 47, 55]) {
          for (const camera of ['booster', 'upper']) {
            target.value = camera;
            target.dispatchEvent(new Event('change'));
            scrubber.value = missionSeconds(time, mode);
            scrubber.dispatchEvent(new Event('input'));
            const state = sample(replayFrame(Number(scrubber.value), mode));
            if (document.getElementById('boosterState').textContent !== state.boosterPhase ||
                document.getElementById('upperState').textContent !== state.upperPhase) {
              inconsistent.push({ time, camera });
            }
          }
        }
        return inconsistent;
      }, mode);
      assert.deepEqual(inconsistentLabels, [], mode + ' flight status matches both stages');
      await page.locator('#worldMode').selectOption('booster');
      if (mode === 'physics') {
        assert.equal(await modelNoteLink.getAttribute('href'), '#physics-notes');
        assert.equal(await page.locator('#chapters option').filter({hasText: 'Booster relight'}).count(), 1);
        const chapter = page.locator('#chapters');
        const boosterImpact = chapter.locator('option').filter({hasText: 'Booster impact'});
        const upperImpact = chapter.locator('option').filter({hasText: 'Upper stage impact'});
        await chapter.selectOption(await boosterImpact.getAttribute('value'));
        assert.equal(await page.locator('#boosterState').innerText(), 'Impact');
        assert.notEqual(await page.locator('#upperState').innerText(), 'Impact');
        assert.match(await page.locator('#chapterTitle').innerText(), /booster.*impact/i);
        assert.equal(await page.locator('#missionClock').innerText(), '04:35');
        const boosterNote = await page.locator('#chapterNote').innerText();
        await chapter.selectOption(await upperImpact.getAttribute('value'));
        assert.equal(await page.locator('#boosterState').innerText(), 'Impact');
        assert.equal(await page.locator('#upperState').innerText(), 'Impact');
        assert.match(await page.locator('#chapterTitle').innerText(), /upper stage.*impact/i);
        assert.notEqual(await page.locator('#chapterNote').innerText(), boosterNote);
        assert.equal(await page.locator('#missionClock').innerText(), '05:26');
        assert.equal(await page.locator('#endClock').innerText(), '05:26');
        assert.equal(await page.locator('#miniPlay').getAttribute('aria-label'), 'Replay mission');
        await checkAtEndpoint(page);
      }
      await page.locator('#chapters').selectOption({ index: await page.locator('#chapters option').count() - 1 });
      await page.locator('#globeCanvas').scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      signatures.push(await page.locator('#boosterState').innerText());
      const current = await page.locator('#missionTime').inputValue();
      await page.locator('#shareView').click();
      await page.waitForFunction(async expected =>
        (await navigator.clipboard.readText()).includes('flight=' + expected), mode);
      const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
      assert.equal(url.searchParams.get('flight'), mode);
      assert.equal(url.searchParams.has('at'), false);
      assert.ok(url.searchParams.has('met') && Math.abs(Number(url.searchParams.get('met')) - Number(current)) <= 0.031);
      assert.equal(await canvas.evaluate(c => c === document.getElementById('globeCanvas')), true);
      console.log('PASS', mode, '300 timeline seeks, 300 target selections, 300 distance changes and explicit sharing');
    }
    assert.deepEqual(signatures, ['Impact', 'Landed']);
    assert.equal(await modelNoteLink.innerText(), 'Illustrated recovery');
    await modelNoteLink.click();
    await checkGuideAnchor(page, 'recovery-notes');
    const watchFlight = await page.locator('#watchFlight').getAttribute('href');
    assert.equal(new URL(watchFlight, base).searchParams.get('flight'), 'illustrated');
    await page.locator('#watchFlight').click();
    await ready();
    assert.equal(await flight.inputValue(), 'illustrated');
    assert.equal(await page.locator('#worldMode').inputValue(), 'booster');
    const start = Number(await page.locator('#missionTime').inputValue());
    await page.waitForFunction(t => Number(document.getElementById('missionTime').value) > t, start);
    await page.goto(new URL('?camera=booster&at=15&range=75&play=1', base).href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    const recoveryCanvas = await page.locator('#globeCanvas').elementHandle();
    assert.equal(await flight.inputValue(), 'illustrated');
    const legacyStart = await page.evaluate(async () => (await import('./mission/mission-clock.js')).missionSeconds(15));
    await page.waitForFunction(start => Number(document.querySelector('#missionTime').value) > start, legacyStart);
    assert.equal(await page.locator('#worldMode').inputValue(), 'booster');
    assert.equal(await page.locator('#distanceValue').innerText(), '75 m');
    assert.equal(await recoveryCanvas.evaluate(canvas => canvas === document.getElementById('globeCanvas')), true);
    await page.locator('#miniPlay').click();
    console.log('PASS main and legacy recovery watch links both play on the same Earth canvas');
    await page.goto(new URL('?camera=site&at=47', base).href);
    await ready();
    assert.equal(await flight.inputValue(), 'illustrated');
    assert.match(await page.locator('#chapterTitle').innerText(), /touchdown/i);
    assert.equal(await page.locator('#missionTime').inputValue(), '452');
    assert.match(await page.locator('#missionClock').innerText(), /07:32/);
    await page.goto(new URL('?camera=site&met=452', base).href);
    await ready();
    assert.equal(await flight.inputValue(), 'illustrated', 'unversioned mission-time links retain the replay clock');
    assert.equal(await page.locator('#boosterState').innerText(), 'Landed');
    await page.goto(new URL('?flight=illustrated&camera=site&met=452', base).href);
    await ready();
    assert.equal(await page.locator('#boosterState').innerText(), 'Landed');
    assert.match(await page.locator('#missionClock').innerText(), /07:32/);
    await page.goto(new URL('?flight=physics&camera=site&at=47', base).href);
    await ready();
    assert.equal(await flight.inputValue(), 'physics');
    assert.equal(await page.locator('#boosterState').innerText(), 'Impact');
    for (const query of [
      '?flight=physics&at=60',
      '?flight=physics&focus=world&camera=booster&met=437&range=65&rate=1',
    ]) {
      await page.goto(new URL(query, base).href);
      await ready();
      assert.equal(await flight.inputValue(), 'physics');
      assert.equal(await page.locator('#upperState').innerText(), 'Impact');
      assert.equal(await page.locator('#missionClock').innerText(), '05:26');
      assert.equal(await page.locator('#miniPlay').getAttribute('aria-label'), 'Replay mission');
      await checkAtEndpoint(page);
    }
    await page.locator('#miniPlay').click();
    await page.waitForFunction(() => document.getElementById('playStatus').textContent === 'Playing'
      && Number(document.getElementById('missionTime').value) < 1);
    await page.locator('#miniPlay').click();
    await page.locator('#missionTime').focus();
    await page.keyboard.press('End');
    assert.equal(await page.locator('#upperState').innerText(), 'Impact');
    assert.equal(await page.locator('#recoveryLink').isVisible(), true);
    const earthAtImpact = await page.locator('#globeCanvas').elementHandle();
    await page.locator('#recoveryLink').click();
    await page.waitForFunction(() => document.getElementById('flightMode').value === 'illustrated'
      && document.getElementById('playStatus').textContent === 'Playing');
    assert.equal(await earthAtImpact.evaluate(canvas => canvas === document.getElementById('globeCanvas')), true);
    assert.equal(await page.locator('#earthPanel').getAttribute('aria-modal'), 'true');
    assert.equal(await page.locator('#worldMode').inputValue(), 'booster');
    assert.equal(await page.locator('#missionRate').inputValue(), '1');
    const approach = Number(await page.locator('#missionTime').inputValue());
    assert.ok(approach >= 418 && approach < 452, 'impact recovery link plays the illustrated pad approach');
    const approachUrl = new URL(page.url());
    assert.equal(approachUrl.searchParams.get('flight'), 'illustrated');
    assert.equal(approachUrl.searchParams.get('met'), '418');
    const touchdownOption = page.locator('#chapters option').filter({hasText: 'Touchdown'});
    await page.locator('#chapters').selectOption(await touchdownOption.getAttribute('value'));
    assert.equal(await page.locator('#boosterState').innerText(), 'Landed');
    assert.equal(await page.locator('#landingLabel').isVisible(), true);
    console.log('PASS impact events, precise terminal clock, old shared times, replay restart and in-place recovery comparison');
    await page.goto(new URL('?flight=physics&focus=vehicle&mode=hangar&detail=payload&explode=1', base).href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    await page.locator('#vehicleCanvas').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('+');
    await page.locator('#shareView').click();
    await page.waitForFunction(() => document.querySelector('#shareView').textContent === 'Copied');
    const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    assert.equal(shared.searchParams.get('focus'), 'vehicle');
    assert.equal(shared.searchParams.get('flight'), 'physics');
    assert.equal(shared.searchParams.get('detail'), 'payload');
    assert.equal(shared.searchParams.get('explode'), '1');
    assert.ok(Number(shared.searchParams.get('vehiclePose').split(',')[2]) > 1);
    await page.goto(shared.href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    assert.equal(await page.locator('#vehicleState').innerText(), 'Exploded assembly');
    assert.equal(await flight.inputValue(), 'physics');
    assert.equal(await page.locator('#detailFocus').inputValue(), 'payload');
    await page.goto(new URL('?flight=physics&focus=vehicle&mode=hangar&detail=aft&explode=0', base).href);
    await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
    assert.equal(await page.locator('#detailFocus').inputValue(), 'aft');
    assert.equal(await page.locator('#vehicleState').innerText(), 'Assembled vehicle');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#vehiclePanel').isVisible(), true);
    assert.equal(await page.locator('#vehicle').isVisible(), true);
    await page.locator('.section-nav [href="#flight"]').click();
    await page.locator('#chapters').selectOption({index: 0});
    await page.locator('[data-expand="earthPanel"]').click();
    await page.locator('#worldMode').selectOption('booster');
    await page.locator('[data-range="55"]').click();
    await page.locator('#missionRate').selectOption('64');
    await page.waitForTimeout(250);
    const hiddenStart = await page.evaluate(() => window.drawCounts.vehicleCanvas || 0);
    for (const mode of ['illustrated', 'illustrated', 'physics']) {
      await flight.selectOption(mode);
      await page.locator('#chapters').selectOption({index: 0});
      await page.locator('#miniPlay').click();
      await page.waitForFunction(() => {
        const elapsed = Number(document.getElementById('missionTime').value);
        return elapsed > 0 && document.getElementById('upperState').textContent === 'Attached';
      });
      if (mode === 'illustrated') {
        await page.waitForFunction(() => document.getElementById('boosterState').textContent === 'Landed',
          null, { timeout: 30000 });
        const touchdown = await page.evaluate(async () => {
          const { Scene, Vector3 } = await import('./vendor/three.module.min.js');
          const previous = Scene.prototype.onBeforeRender;
          return new Promise(resolve => {
            Scene.prototype.onBeforeRender = function(renderer, scene, camera) {
              previous.apply(this, arguments);
              if (renderer.domElement.id !== 'globeCanvas') return;
              Scene.prototype.onBeforeRender = previous;
              const plumes = scene.getObjectsByProperty('name', 'Engine plume').filter(mesh =>
                mesh.getWorldPosition(new Vector3()).distanceTo(camera.position) < 100);
              resolve({
                time: Number(document.getElementById('missionTime').value),
                atPad: !document.getElementById('landingLabel').hidden,
                plumeVisibility: plumes.map(mesh => mesh.visible),
              });
            };
          });
        });
        assert.ok(touchdown.time >= 452 && touchdown.time <= 692);
        assert.equal(touchdown.atPad, true, 'booster camera shows the separate landing pad');
        assert.deepEqual(touchdown.plumeVisibility, [false], 'landed booster has one extinguished plume');
      }
      await page.waitForFunction(
        () => document.querySelector('#miniPlay').getAttribute('aria-label') === 'Replay mission',
        null, { timeout: 30000 },
      );
      assert.equal(await page.locator('#boosterState').textContent(), mode === 'illustrated' ? 'Landed' : 'Impact');
    }
    const hiddenEnd = await page.evaluate(() => window.drawCounts.vehicleCanvas || 0);
    assert.equal(hiddenEnd, hiddenStart);
    console.log('PASS two complete pad recoveries and the full unguided flight at 64× with the hidden studio idle');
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
      const mode = i === 0 ? 'physics' : 'illustrated';
      await flight.selectOption(mode);
      const chapterSelect = page.locator('#chapters');
      const lastChapter = await chapterSelect.locator('option').count() - 1;
      let image;
      if (mode === 'illustrated') {
        const chapter = i === 1 ? 'Entry burn' : 'Touchdown';
        await chapterSelect.selectOption(await chapterSelect.locator('option').filter({hasText: chapter}).getAttribute('value'));
        image = i === 1 ? 'phase-entry.webp' : 'phase-6.webp';
      } else {
        await chapterSelect.selectOption({index: lastChapter});
        image = 'physics-phase-' + lastChapter + '.webp';
      }
      await page.waitForFunction(filename =>
        document.querySelector('#globeCanvas').style.backgroundImage.includes('/' + filename),
      image);
      assert.ok((await page.request.get(new URL('assets/posters/' + image, base).href)).ok());
      for (const id of ids) {
        await page.evaluate((id) => window.lossExtensions[id].restoreContext(), id);
        await page.waitForFunction(
          (id) => !document.getElementById(id).getContext('webgl2').isContextLost(),
          id,
        );
      }
      await page.waitForFunction(() => document.querySelector('#rendererStatus').hidden);
      assert.equal(await flight.inputValue(), mode);
    }
    console.log('PASS six interrupted and restored WebGL contexts, including mode-specific chapter stills');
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
