/* ============================================================
   Библиотека ВТХ: IEK / CHINT / ABB, MCB + MCCB.
   Точки — по стандартным зонам IEC 60898-1 / IEC 60947-2
   и каталожным кратностям отсечки. Источники — docs/VTC_SOURCES.md.
   ============================================================ */
(function (root) {
  'use strict';
  const MC = root.MC = root.MC || {};

  const SERIES = [
    {
      id: 'iek-ba47-29', brand: 'IEK', series: 'ВА47-29', type: 'mcb',
      standard: 'IEC 60898-1', ratings: [6, 10, 16, 20, 25, 32, 40, 50, 63], icu: 4.5,
      curves: ['B', 'C', 'D'], mag: { B: [3, 5], C: [5, 10], D: [10, 20] },
      source: 'https://www.iek.ru/products/catalog/modulnoe_oborudovanie/modulnoe_oborudovanie_karat/modulnye_avtomaticheskie_vyklyuchateli_karat/modulnye_avtomaticheskie_vyklyuchateli_va47_29'
    },
    {
      id: 'iek-ba47-100', brand: 'IEK', series: 'ВА47-100', type: 'mccb',
      standard: 'IEC 60947-2', ratings: [16, 20, 25, 32, 40, 50, 63, 80, 100], icu: 6,
      curves: ['TMD'], mag: { TMD: [10, 10] },
      source: 'https://www.iek.ru/products/catalog/modulnoe_oborudovanie/modulnoe_oborudovanie_karat/modulnye_avtomaticheskie_vyklyuchateli_karat/modulnye_avtomaticheskie_vyklyuchateli_va47_100'
    },
    {
      id: 'chint-nb1-63', brand: 'CHINT', series: 'NB1-63', type: 'mcb',
      standard: 'IEC 60898-1', ratings: [6, 10, 16, 20, 25, 32, 40, 50, 63], icu: 6,
      curves: ['B', 'C', 'D'], mag: { B: [3, 5], C: [5, 10], D: [10, 20] },
      source: 'https://www.chintglobal.com/content/dam/chint/global/product-center/low-voltage/iec/final-power-distribution/mcb/nb1-63/catalog/NB1-63-MCB-Catalog.pdf'
    },
    {
      id: 'chint-nm1-250', brand: 'CHINT', series: 'NM1-250', type: 'mccb',
      standard: 'IEC 60947-2', ratings: [100, 125, 160, 180, 200, 225, 250], icu: 35,
      curves: ['TMD'], mag: { TMD: [10, 10] },
      source: 'https://chintglobal.mx/catalogos/NM1.pdf'
    },
    {
      id: 'chint-nm1-400', brand: 'CHINT', series: 'NM1-400', type: 'mccb',
      standard: 'IEC 60947-2', ratings: [225, 250, 315, 350, 400], icu: 65,
      curves: ['TMD'], mag: { TMD: [10, 10] },
      source: 'https://chintglobal.mx/catalogos/NM1.pdf'
    },
    {
      id: 'chint-nm1-630', brand: 'CHINT', series: 'NM1-630', type: 'mccb',
      standard: 'IEC 60947-2', ratings: [400, 500, 630], icu: 75,
      curves: ['TMD'], mag: { TMD: [10, 10] },
      source: 'https://chintglobal.mx/catalogos/NM1.pdf'
    },
    {
      id: 'chint-nm1-800', brand: 'CHINT', series: 'NM1-800', type: 'mccb',
      standard: 'IEC 60947-2', ratings: [630, 700, 800], icu: 85,
      curves: ['TMD'], mag: { TMD: [10, 10] },
      source: 'https://chintglobal.mx/catalogos/NM1.pdf'
    },
    {
      id: 'abb-s200', brand: 'ABB', series: 'S200', type: 'mcb',
      standard: 'IEC 60898-1', ratings: [6, 10, 16, 20, 25, 32, 40, 50, 63], icu: 6,
      curves: ['B', 'C', 'D', 'K', 'Z'], mag: { B: [3, 5], C: [5, 10], D: [10, 20], K: [10, 14], Z: [2, 3] },
      source: 'https://search.abb.com/library/Download.aspx?DocumentID=9AKK108472A1994&LanguageCode=en&DocumentPartId=&Action=Launch'
    },
    {
      id: 'abb-tmax-xt', brand: 'ABB', series: 'Tmax XT', type: 'mccb',
      standard: 'IEC 60947-2', ratings: [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250], icu: 36,
      curves: ['TMD', 'TMA'], mag: { TMD: [10, 10], TMA: [5, 10] },
      source: 'https://library.e.abb.com/public/3c630a4c4dfa4e368f515c2b71aae874/1SDC210100D0206_Tmax%20XT_Katalog%20wylacznikow_2024_09.pdf'
    }
  ];

  function get(id) { return SERIES.find(s => s.id === id) || SERIES.find(s => s.id === 'abb-s200'); }
  function list() { return SERIES.map(s => ({ id: s.id, brand: s.brand, series: s.series, type: s.type, ratings: s.ratings.slice(), curves: s.curves.slice(), icu: s.icu })); }

  function thermalPoints(s, curve, In, magOverride) {
    const base = s.mag[curve] || [10, 20];
    const m = s.type === 'mccb' && +magOverride > 0 ? [+magOverride, +magOverride] : base;
    const long = In > 32 ? 120 : 60;
    if (s.type === 'mcb') {
      return [
        [1.13 * In, 3600], [1.45 * In, 600], [2.55 * In, long],
        [m[0] * In, 0.1], [m[1] * In, 0.02]
      ];
    }
    return [
      [1.05 * In, 3600], [1.3 * In, 600],
      [m[0] * In, 0.1], [m[1] * In, 0.02]
    ];
  }

  /* Время срабатывания по тепловой части ВТХ при токе I (с).
     Между опорными точками — прямая в лог-лог координатах: так же, как эта
     кривая рисуется на графике, поэтому вердикт и картинка не расходятся.
     null — при таком токе автомат не отключится по теплу (I ниже 1,13·In). */
  function thermalTripTime(s, curve, In, I, magOverride) {
    const pts = thermalPoints(s, curve, In, magOverride);
    if (!(I > 0) || !isFinite(I)) return null;
    if (I < pts[0][0]) return null;
    for (let i = 0; i < pts.length - 1; i++) {
      const i0 = pts[i][0], t0 = pts[i][1], i1 = pts[i + 1][0], t1 = pts[i + 1][1];
      if (I >= i0 && I <= i1) {
        const d = Math.log10(i1) - Math.log10(i0);
        if (!d) return t0;
        const k = (Math.log10(I) - Math.log10(i0)) / d;
        return Math.pow(10, Math.log10(t0) + k * (Math.log10(t1) - Math.log10(t0)));
      }
    }
    /* выше верхней границы отсечки — срабатывание мгновенное */
    return pts[pts.length - 1][1];
  }

  function pickIn(s, I) {
    const vals = s.ratings;
    for (const v of vals) if (v >= I) return v;
    return vals[vals.length - 1];
  }

  /* Аппарат цепочки: серия, кривая/уставка, номинал и полоса отсечки.
     Для MCCB можно передать magSet — уставку отсечки в кратностях Iн. */
  function device(opt) {
    opt = opt || {};
    const s = get(opt.series);
    const curve = opt.curve && s.curves.includes(opt.curve) ? opt.curve : s.curves[0];
    let mag = (s.mag[curve] || [10, 10]).slice();
    if (s.type === 'mccb' && opt.magSet) mag = [+opt.magSet, +opt.magSet];
    const In = +opt.In || 0;
    return {
      series: s.id, brand: s.brand, seriesName: s.series, type: s.type,
      curve: curve, In: In, mag: mag,
      magTrip: mag[0] * In, magTripMax: mag[1] * In, icu: s.icu
    };
  }

  function curveOf(dev) {
    const s = get(dev.series);
    const curve = dev.curve && s.curves.includes(dev.curve) ? dev.curve : s.curves[0];
    return { s: s, curve: curve };
  }

  /* Тепловая селективность: на токах от порога тепловой защиты нижестоящего
     аппарата до нижней границы отсечки вышестоящего кривая вышестоящего должна
     лежать выше (время срабатывания больше) с запасом 1,25. Сэмплируем опорные
     точки обеих кривых и середины между ними, чтобы не пропустить пересечение.
     Возвращает также предельный ток тепловой селективности. */
  function thermalSelectivity(down, up) {
    const uMag = up.mag && up.mag.length ? up.mag : [10, 10];
    const ImUmin = uMag[0] * up.In;
    if (!down.series || !up.series) return { ok: true, ratio: null, limit: ImUmin };
    const d = curveOf(down), u = curveOf(up);
    const dMag = down.mag && down.mag.length ? down.mag[0] : undefined;
    const uMagO = up.mag && up.mag.length ? up.mag[0] : undefined;
    const dPts = thermalPoints(d.s, d.curve, down.In, dMag);
    const uPts = thermalPoints(u.s, u.curve, up.In, uMagO);
    const i0 = dPts[0][0];
    const iEnd = Math.max(i0 * 1.001, ImUmin);
    const samples = [];
    const N = 24;
    for (let k = 0; k <= N; k++) samples.push(i0 * Math.pow(iEnd / i0, k / N));
    dPts.forEach(p => { if (p[0] >= i0 && p[0] <= iEnd) samples.push(p[0]); });
    uPts.forEach(p => { if (p[0] >= i0 && p[0] <= iEnd) samples.push(p[0]); });
    samples.sort((a, b) => a - b);
    const uniq = [];
    samples.forEach(v => { if (!uniq.length || v > uniq[uniq.length - 1] * 1.0001) uniq.push(v); });
    const mids = [];
    for (let i = 0; i < uniq.length - 1; i++) mids.push(Math.sqrt(uniq[i] * uniq[i + 1]));
    const all = uniq.concat(mids).sort((a, b) => a - b);
    let worst = Infinity, crossing = null;
    for (const I of all) {
      const td = thermalTripTime(d.s, d.curve, down.In, I, dMag);
      if (td == null || !(td > 0)) continue;
      const tu = thermalTripTime(u.s, u.curve, up.In, I, uMagO);
      if (tu == null) continue;
      if (!(tu > 0)) { worst = 0; crossing = I; break; }
      const r = tu / td;
      if (r < worst) worst = r;
      if (r < 1.25 && crossing == null) crossing = I;
    }
    return {
      ok: worst === Infinity || worst >= 1.25,
      ratio: isFinite(worst) ? worst : null,
      limit: crossing != null ? crossing : ImUmin
    };
  }

  /* Селективность пары «нижестоящий → вышестоящий»:
     - отсечка: нижняя граница отсечки вышестоящего ≥ 1,25 × верхней границы
       отсечки нижестоящего (иначе зоны перекрываются и возможен ложный расход);
     - тепловая зона: сравнение кривых на диапазоне до отсечки вышестоящего;
     - limit — предельный ток полной селективности (А), limitOk — не превышает ли
       его расчётный ток КЗ Isc (кА). */
  function selectivity(down, up, Isc) {
    if (!down || !up || !(up.In > 0)) {
      return {
        ok: true, magOk: true, thermalOk: true, ratio: 0, ratingRatio: 0, thermalRatio: null,
        limit: 0, limitOk: true, iscA: 0, thermalLimit: null
      };
    }
    const dMag = down.mag && down.mag.length ? down.mag : [10, 10];
    const uMag = up.mag && up.mag.length ? up.mag : [10, 10];
    const ImDmin = dMag[0] * down.In, ImDmax = dMag[1] * down.In;
    const ImUmin = uMag[0] * up.In, ImUmax = uMag[1] * up.In;
    const ratio = ImUmin / Math.max(ImDmax, 1);
    const ratingRatio = up.In / Math.max(down.In, 1e-9);
    const magOk = ratio >= 1.25;
    const thermal = thermalSelectivity(down, up);
    const limit = Math.min(ImUmin, thermal.limit != null ? thermal.limit : ImUmin);
    const iscA = +Isc > 0 ? +Isc * 1000 : 0;
    return {
      ok: magOk && thermal.ok,
      magOk: magOk,
      thermalOk: thermal.ok,
      ratio: ratio,
      ratingRatio: ratingRatio,
      thermalRatio: thermal.ratio,
      limit: limit,
      limitOk: !iscA || iscA <= limit * 1.0001,
      iscA: iscA,
      thermalLimit: thermal.limit,
      ImDownMin: ImDmin, ImDownMax: ImDmax,
      ImUpMin: ImUmin, ImUpMax: ImUmax
    };
  }

  /* Цепочка аппаратов: [нижестоящий, вышестоящий 1, вышестоящий 2].
     Аппараты без номинала (In = 0) игнорируются; вышестоящий 2 учитывается,
     только если задан вышестоящий 1. ok — селективна каждая пара подряд;
     limit — предельный ток полной селективности всей цепочки. */
  function chain(down, ups, Isc) {
    const list = [down];
    const arr = (ups || []).filter(u => u && u.In > 0);
    if (arr[0]) list.push(arr[0]);
    if (arr[0] && arr[1]) list.push(arr[1]);
    const pairs = [];
    for (let i = 0; i < list.length - 1; i++) {
      const r = selectivity(list[i], list[i + 1], Isc);
      pairs.push(Object.assign({ from: i, to: i + 1 }, r));
    }
    const limit = pairs.length ? Math.min.apply(null, pairs.map(p => p.limit)) : 0;
    const iscA = +Isc > 0 ? +Isc * 1000 : 0;
    return {
      devices: list, pairs: pairs,
      ok: pairs.every(p => p.ok),
      limit: limit,
      limitOk: pairs.every(p => p.limitOk),
      iscA: iscA
    };
  }

  MC.vtc = { SERIES, get, list, thermalPoints, thermalTripTime, pickIn, selectivity, device, chain };
})(globalThis);
