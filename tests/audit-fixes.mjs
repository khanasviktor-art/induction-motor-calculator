/* Регрессионные проверки исправлений аудита 0.13.1:
   ВТХ (кабель, уставка MCCB, TMA, безопасный пуск), причины пуска,
   сворачивание разделов, подсказки статусов, тема/экспорт, несимметрия. */
import { launch, openDebug, APP_URL, assert, reportErrors } from './helpers.mjs';

let failed = 0, passed = 0;
const check = (cond, msg, extra) => {
  if (cond) { passed++; return; }
  failed++;
  console.error('FAIL ' + msg + (extra !== undefined ? ' | ' + JSON.stringify(extra).slice(0, 300) : ''));
};

const PROJECT_STATE = {
  phases: 3, voltage: 380, freq: 50, conn: 'Y', connAuto: true,
  mode: 'catalog', catPoles: 2, catType: 'АИР63В2', p2: 0.55, poles: 2, autoTypical: true,
  loadPreset: 'pump', loadType: 'quadratic', loadPct: 52, jExtra: 0.03,
  cable: {
    standard: 'pue', material: 'cu', insulation: 'pvc', laying: 'open', length: 50, ambient: 25,
    group: 1, loaded: 3, parallel: 'auto', startDropLimit: 15, considerStartDrop: true
  },
  startMethod: 'soft', breakerType: 'mccb', breakerSeries: 'abb-tmax-xt', curve: 'TMD', mccbMag: 10,
  sim: { tSwitch: 2, tRamp: 6, uStart: 30, iLimit: 3, duration: 25, speed: 1, overlay: 'vfd' },
  tab: 'calc', theme: 'dark'
};

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1050 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

async function loadWith(statePatch, wait = 1200) {
  await page.goto(APP_URL + '?debug=1');
  await page.waitForTimeout(250);
  await page.evaluate(st => {
    localStorage.setItem('motor-tour-v1', '1');
    localStorage.setItem('motor-calc-lang', 'ru');
    localStorage.setItem('motor-calc-v1', JSON.stringify(st));
  }, statePatch);
  await page.reload();
  await page.waitForFunction(() => !!window.__mcDebug, null, { timeout: 15000 });
  await page.waitForTimeout(wait);
}

async function hookVTC() {
  await page.evaluate(() => {
    if (window.__vtcHooked) { window.__vtcTexts = []; window.__vtcStrokes = []; return; }
    window.__vtcHooked = true;
    window.__vtcTexts = []; window.__vtcStrokes = [];
    const proto = CanvasRenderingContext2D.prototype;
    const of = proto.fillText, ob = proto.beginPath, om = proto.moveTo, ol = proto.lineTo, os = proto.stroke;
    proto.beginPath = function () { this.__path = []; return ob.apply(this, arguments); };
    proto.moveTo = function (x, y) { if (this.canvas && this.canvas.id === 'chartVTC') this.__path.push([x, y]); return om.apply(this, arguments); };
    proto.lineTo = function (x, y) { if (this.canvas && this.canvas.id === 'chartVTC') this.__path.push([x, y]); return ol.apply(this, arguments); };
    proto.stroke = function () {
      if (this.canvas && this.canvas.id === 'chartVTC' && this.__path && this.__path.length >= 2) {
        window.__vtcStrokes.push({ stroke: String(this.strokeStyle), path: this.__path.map(a => a.map(v => +v.toFixed(2))) });
      }
      return os.apply(this, arguments);
    };
    proto.fillText = function (text, x, y) {
      if (this.canvas && this.canvas.id === 'chartVTC') window.__vtcTexts.push(String(text));
      return of.apply(this, arguments);
    };
  });
}

try {
  /* 1. Проект (4): каталог, ВТХ, безопасный пуск, линия кабеля, MCCB */
  await loadWith(PROJECT_STATE);
  await hookVTC();
  const startTxt = (await page.textContent('#panelStart')).replace(/\s+/g, ' ');
  check(/7,9\d?\s*А/.test(startTxt) && /5,6[78]×Iн/.test(startTxt), 'Iп каталога и отношение к Iн согласованы', startTxt.slice(0, 120));

  await page.click('.tab-btn[data-tab="cable"]');
  await page.waitForTimeout(700);
  const vtc1 = await page.evaluate(() => {
    const q = window.__mcDebug, r = q.rep, cv = document.querySelector('#chartVTC');
    const soft = (q.compare || []).find(x => x.method === 'soft');
    const blue = window.__vtcStrokes.filter(s => /6fb8ff/i.test(s.stroke) && s.path[0][0] < 100);
    const line = blue[blue.length - 1] && blue[blue.length - 1].path;
    const W = cv.clientWidth, H = cv.clientHeight;
    const tAt = I => Math.pow(r.sc.k * r.cable.section * r.cable.parallel / I, 2);
    const yAt = I => 96 + (5 - Math.log10(tAt(I))) / 7 * (H - 96 - 34);
    return {
      texts: window.__vtcTexts, tag: document.querySelector('#tagVTC').textContent,
      foot: document.querySelector('#vtcFoot').textContent,
      protect: document.querySelector('#protectTable').innerText.replace(/\s+/g, ' '),
      cmpPeak: soft && soft.peakI, line, W, H,
      expStart: [58, yAt(1)], expEnd: [W - 18, yAt(1000)]
    };
  });
  const peakTxt = (vtc1.texts.find(s => /^Iп /.test(s)) || '').replace('Iп ', '').replace(' А · 5,53 с', '');
  const shownPeak = parseFloat(peakTxt.replace(',', '.'));
  check(Math.abs(shownPeak - vtc1.cmpPeak) < 0.03, 'ВТХ: маркер Iп совпадает с пиком модели', { shownPeak, cmpPeak: vtc1.cmpPeak });
  check(vtc1.tag === 'пуск проходит' && /ниже порога тепловой защиты/.test(vtc1.foot),
    'ВТХ: безопасный пуск не «нет данных»', { tag: vtc1.tag, foot: vtc1.foot.slice(-140) });
  check(/вне тепловой зоны/.test(vtc1.protect), 'защита: тепловая зона — вне зоны', vtc1.protect.slice(0, 220));
  check(vtc1.line && Math.abs(vtc1.line[0][1] - vtc1.expStart[1]) < 0.3 && Math.abs(vtc1.line[1][1] - vtc1.expEnd[1]) < 0.3,
    'ВТХ: линия кабеля t=(k·S·n/I)²', { line: vtc1.line, exp: [vtc1.expStart, vtc1.expEnd] });

  await page.selectOption('#mccbMag', '5');
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.__vtcTexts = []; });
  await page.click('.tab-btn[data-tab="calc"]'); await page.waitForTimeout(120);
  await page.click('.tab-btn[data-tab="cable"]'); await page.waitForTimeout(500);
  const mag5 = await page.evaluate(() => ({
    mag: __mcDebug.rep.breaker.mag, trip: __mcDebug.rep.breaker.magTrip,
    texts: (window.__vtcTexts || []).filter(x => /Отсечка/.test(x)),
    foot: document.querySelector('#vtcFoot').textContent
  }));
  check(mag5.mag === 5 && mag5.trip === 80 && mag5.texts.some(x => /80 А/.test(x)) && /отсечка 80 А/.test(mag5.foot),
    'ВТХ: уставка MCCB 5×Iн отражается на графике и в подписи', mag5);

  await page.selectOption('#brkCurve', 'TMA');
  await page.waitForTimeout(800);
  const tma = await page.evaluate(() => ({
    curve: __mcDebug.rep.breaker.curve, chain: __mcDebug.rep.breaker.chain.devices[0].curve,
    foot: document.querySelector('#vtcFoot').textContent, sel: document.querySelector('#brkCurve').value
  }));
  check(tma.curve === 'TMA' && tma.chain === 'TMA' && /TMA/.test(tma.foot) && tma.sel === 'TMA',
    'ВТХ: кривая TMA применяется в расчёте, цепочке и подписи', tma);

  /* 2. Причины неисправностей в анализе переходных процессов */
  await loadWith(Object.assign({}, PROJECT_STATE, {
    startMethod: 'soft', loadType: 'constant', loadPct: 75, jExtra: 0.3,
    sim: Object.assign({}, PROJECT_STATE.sim, { duration: 20, overlay: 'vfd' })
  }));
  await page.click('.tab-btn[data-tab="start"]');
  await page.waitForTimeout(900);
  const cause = await page.evaluate(() => ({
    issues: [...document.querySelectorAll('#simAnalysisBody .sa-issue')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    body: document.querySelector('#simAnalysisBody').innerText.replace(/\s+/g, ' ')
  }));
  check(cause.issues.length >= 1 && /Причина:/.test(cause.issues[0]) && /софтстартер/i.test(cause.issues.join(' ')),
    'анализ: причина отказа софтстартера выведена', cause.issues);

  await page.click('.tab-btn[data-tab="calc"]'); await page.waitForTimeout(200);
  await page.selectOption('#startMethod', 'vfd');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const el = document.querySelector('#simDuration');
    el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(1000);
  await page.click('.tab-btn[data-tab="start"]'); await page.waitForTimeout(700);
  const dur = await page.evaluate(() => ({
    dur: __mcDebug.compare.find(x => x.method === 'vfd').duration,
    issues: [...document.querySelectorAll('#simAnalysisBody .sa-issue')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    body: document.querySelector('#simAnalysisBody').innerText.replace(/\s+/g, ' ')
  }));
  check(dur.dur === 4 && /не завершён за 4 с/.test(dur.body) && dur.issues.some(x => /время моделирования|время разгона|Причина:/.test(x)),
    'анализ: горизонт 4 с и причина незавершённого пуска ПЧ', { dur: dur.dur, issues: dur.issues });

  /* 3. Сворачивание разделов и подсказки статусов */
  await page.click('.tab-btn[data-tab="calc"]'); await page.waitForTimeout(200);
  const blockMotor = '.side-block[data-sec="motor"]';
  await page.click(blockMotor + ' .side-title');
  await page.waitForTimeout(300);
  const col = await page.evaluate(() => ({
    cls: document.querySelector('.side-block[data-sec="motor"]').classList.contains('collapsed'),
    hidden: document.querySelector('#sideBody-motor').hidden,
    exp: document.querySelector('.side-block[data-sec="motor"] .side-collapse').getAttribute('aria-expanded'),
    st: __mcDebug.state.collapsedSections.motor
  }));
  check(col.cls && col.hidden && col.exp === 'false' && col.st === true, 'раздел сайдбара сворачивается', col);
  await page.reload();
  await page.waitForFunction(() => !!window.__mcDebug, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  check(await page.evaluate(() => document.querySelector('.side-block[data-sec="motor"]').classList.contains('collapsed') && document.querySelector('#sideBody-motor').hidden),
    'свёрнутое состояние раздела переживает перезагрузку');
  await page.click(blockMotor + ' .side-title'); await page.waitForTimeout(250);

  await page.$eval('#sideStatusNet', e => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(250);
  await page.hover('#sideStatusNet');
  await page.waitForTimeout(350);
  const tip = await page.evaluate(() => ({
    show: document.querySelector('#tipPop').classList.contains('show'),
    text: document.querySelector('#tipPop').textContent,
    stored: document.getElementById('sideStatusNet').dataset.tipText,
    tab: document.getElementById('sideStatusNet').tabIndex
  }));
  check(tip.show && tip.text.length > 15 && tip.stored === tip.text && tip.tab === 0,
    'подсказка статуса раздела появляется при наведении', tip);
  await page.mouse.move(5, 5); await page.waitForTimeout(100);

  /* 4. Несимметрия меняет тепловую проверку */
  await loadWith({
    phases: 3, voltage: 380, freq: 50, conn: 'Y', connAuto: true, mode: 'power', p2: 15, poles: 4,
    autoTypical: true, loadType: 'constant', loadPct: 105, jExtra: 0.02,
    startMethod: 'dol', breakerType: 'mccb', breakerSeries: 'abb-tmax-xt', mccbMag: 10,
    voltageUnbalance: 5, cable: { length: 50, standard: 'pue', material: 'cu', insulation: 'pvc', laying: 'open', ambient: 25, group: 1, loaded: 3, parallel: 'auto', startDropLimit: 15, considerStartDrop: true },
    sim: { tSwitch: 2, tRamp: 6, uStart: 30, iLimit: 3, duration: 20, speed: 1, overlay: 'none' }
  });
  await page.click('.tab-btn[data-tab="cable"]');
  await page.waitForTimeout(700);
  const unb = await page.evaluate(() => ({
    op: __mcDebug.rep.op.temp, eff: __mcDebug.rep.voltage.tempUnbalance,
    tempCheck: [...document.querySelectorAll('#checksBody .point-item')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(x => /Температура/.test(x)),
    tip: document.getElementById('sideStatusMotor').dataset.tipText
  }));
  check(unb.eff > 155 && unb.op < 155 && unb.tempCheck.some(x => /не выполняется/.test(x)) && /Не выполнено/.test(unb.tip || ''),
    'несимметрия: повышенная температура влияет на проверку и статус', unb);

  /* 5. Светлая тема: линия Mн не белая; PNG-экспорт тёмной темы на тёмном фоне */
  await page.click('#btnMore'); await page.waitForTimeout(120);
  await page.click('#btnPalette'); await page.waitForTimeout(120);
  await page.click('#palettePop [data-theme-id="light"]');
  await page.waitForTimeout(500);
  const light = await page.evaluate(() => {
    const o = window.__mcDebug.charts.torque.opts.vLines[0];
    return { color: o.color, label: o.labelColor, grid: MC.getChartTheme().gridStrong };
  });
  check(light.color === light.grid && !/255,\s*255,\s*255/.test(light.color), 'светлая тема: линия Mн берёт цвет темы', light);

  await loadWith(PROJECT_STATE);
  await page.click('.tab-btn[data-tab="charts"]'); await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__pngs = [];
    window.MC_BRIDGE.saveDataUrl = (name, data) => { window.__pngs.push({ name, data }); return Promise.resolve({ ok: true }); };
  });
  await page.click('#btnExportNone'); await page.waitForTimeout(150);
  await page.click('#exportCharts input[data-export="torque"]'); await page.waitForTimeout(150);
  await page.click('#btnExportPng'); await page.waitForTimeout(900);
  const pngBg = await page.evaluate(async () => {
    const item = window.__pngs.find(x => x.name === 'motor-torque.png');
    if (!item) return null;
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = item.data; });
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const px = g.getImageData(2, 2, 1, 1).data;
    return { r: px[0], g: px[1], b: px[2], a: px[3] };
  });
  check(pngBg && pngBg.a === 255 && pngBg.r < 80 && pngBg.g < 80 && pngBg.b < 90,
    'PNG из тёмной темы имеет тёмный фон, а не белый', pngBg);

  check(reportErrors(errors), 'нет ошибок страницы');
  assert(failed === 0, `провалено проверок: ${failed}`);
} catch (e) {
  console.error('AUDIT-FIXES FAIL:', e.message);
  failed++;
} finally {
  await browser.close();
}
console.log(failed ? `audit-fixes: FAIL (${failed})` : `audit-fixes: ok (${passed} проверок)`);
process.exitCode = failed ? 1 : 0;
