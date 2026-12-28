/* Pension valuation engine: ILP, PUC and EAN for one participant.
   Same formulas as the downloadable workbook. Does not depend on the web page. */
(function (global) {
  'use strict';

  // qx for ages 0..100. Source: Bowers et al. (1997), Actuarial Mathematics.
  const QX = [
    0.0204217, 0.001343100393, 0.001223700023, 0.001123900054, 0.001042100377, 0.0009769994974, 0.00092690043, 0.0008904001968000001,
    0.0008660000519999999, 0.000852200324, 0.0008475004183, 0.0008504002899, 0.0008595644845, 0.0008730483889000001, 0.0008897658427, 0.0009080957663,
    0.0009281938503, 0.0009502304803, 0.0009743925561999999, 0.001000885029, 0.001029932781, 0.001061781922, 0.001096702683, 0.001134991123,
    0.001176971932, 0.001223000889, 0.001273468145, 0.001328801595, 0.001389469966, 0.001455987087, 0.001528916848, 0.001608876381,
    0.001696543141, 0.001792658706, 0.001898036905, 0.002013568983, 0.002140231867, 0.002279096694, 0.002431336616, 0.002598237638,
    0.002781209013, 0.002981794441, 0.003201685652, 0.003442735857, 0.003706975055, 0.003996627107, 0.004314127582, 0.004662143456,
    0.005043595465, 0.005461681419, 0.005919901425, 0.006422087076, 0.006972431264, 0.007575521125, 0.008236375044, 0.008960481314,
    0.009753840272999999, 0.01062301122, 0.01157516133, 0.01261811991, 0.01376043659, 0.01501144282, 0.01638132021, 0.01788117117,
    0.01952309673, 0.02132027723, 0.02328706042, 0.02543905292, 0.02779321639, 0.03036796945, 0.03318329348, 0.03626084039,
    0.03962404512, 0.04329823708, 0.04731075444, 0.05169105192, 0.05647080795, 0.06168402096, 0.06736709426, 0.0735589059,
    0.08030085479, 0.08763687607, 0.09561342397999999, 0.1042794042, 0.1136860494, 0.1238867269, 0.1349366604, 0.1468925534,
    0.1598120905, 0.1737533116, 0.1887738196, 0.2049298144, 0.2222749325, 0.240858863, 0.2607257331, 0.2819122487,
    0.3044455788, 0.328341004, 0.3535993309, 0.3802041237, 0.4081188074
  ];
  const TABEL = { 'ILT 6%': 0.06, 'ILT 7%': 0.07 };
  const METODE = ['ILP', 'PUC', 'EAN'];

  const BAWAAN = {
    method: 'ILP', amort_years: 10,
    age_w: 30, age_u: 40, age_y: 65, start_salary: 100000, accrual: 0.02, start_fund: 0,
    ILT_old: 'ILT 6%', g_old: 0.04, mortality: 'Yes',
    age_shock: 55, shock_size: 0.25,
    age_change: 50, ILT_new: 'ILT 7%', g_new: 0.05,
    age_early: 55
  };

  /* Ordinary and salary-scaled commutation functions for one set of assumptions. */
  function basis(tabel, g, y, mortality) {
    const i = TABEL[tabel], n = QX.length, D = [], Ds = [], N = new Array(n + 1).fill(0), Ns = new Array(n + 1).fill(0);
    let l = 1;
    for (let x = 0; x < n; x++) {
      D[x] = l * Math.pow(1 + i, -x);
      Ds[x] = D[x] * Math.pow(1 + g, x);
      l *= 1 - (mortality === 'No' && x < y ? 0 : QX[x]);
    }
    for (let x = n - 1; x >= 0; x--) { N[x] = N[x + 1] + D[x]; Ns[x] = Ns[x + 1] + Ds[x]; }
    return { i, g, D, N, Ds, Ns,
      anuitas: x => N[x] / D[x] - 11 / 24,          // monthly annuity
      gaji: x => (Ns[x] - Ns[y]) / Ds[x] };          // salary annuity from x to y
  }

  /* Checks the input limits. Returns {input_name: message}. */
  function periksa(p) {
    const e = {}, bulat = v => Number.isInteger(v), di = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
    const whole = (a, b) => `Enter a whole number from ${a} to ${b}.`;
    if (!bulat(p.age_u) || !di(p.age_u, 15, 88)) e.age_u = whole(15, 88);
    if (!bulat(p.age_w) || !di(p.age_w, 15, e.age_u ? 88 : p.age_u)) e.age_w = e.age_u ? 'Enter a whole number, 15 or higher.' : `Enter a whole number from 15 to ${p.age_u} (age at plan start).`;
    if (!e.age_u) {
      const maks = Math.min(90, p.age_u + 50);
      if (!bulat(p.age_y) || !di(p.age_y, p.age_u + 2, maks)) e.age_y = whole(p.age_u + 2, maks);
    } else if (!bulat(p.age_y)) e.age_y = 'Enter a whole number.';
    if (!di(p.start_salary, 0.01, 1e13)) e.start_salary = 'Enter a number above 0, at most 10 trillion.';
    if (!di(p.accrual, 0.0001, 0.2)) e.accrual = 'Enter a value from 0.01% to 20%.';
    if (!di(p.start_fund, 0, 1e15)) e.start_fund = 'Enter 0 or more.';
    for (const k of ['g_old', 'g_new']) if (!di(p[k], 0, 0.3)) e[k] = 'Enter a value from 0% to 30%.';
    if (!di(p.shock_size, -0.9, 5)) e.shock_size = 'Enter a value from −90% to 500%.';
    if (!e.age_u && !e.age_y) {
      const a = p.age_u + 1, y = p.age_y;
      for (const k of ['age_shock', 'age_change']) if (!bulat(p[k]) || !di(p[k], a, y - 1)) e[k] = whole(a, y - 1);
      if (!bulat(p.age_early) || !di(p.age_early, a, y)) e.age_early = whole(a, y);
      if (!bulat(p.amort_years) || !di(p.amort_years, 0, y - p.age_u)) e.amort_years = whole(0, y - p.age_u);
    }
    for (const k of ['ILT_old', 'ILT_new']) if (!(p[k] in TABEL)) e[k] = 'Choose ILT 6% or ILT 7%.';
    if (!['Yes', 'No'].includes(p.mortality)) e.mortality = 'Choose Yes or No.';
    if (!METODE.includes(p.method)) e.method = 'Choose ILP, PUC or EAN.';
    return e;
  }

  /* ILP normal cost and liability from t = 0 on one basis:
     NC(t) = NC(t-1)(1+g) + dB(t) x benefit value / salary annuity; AL = accumulated NC. */
  function ilp(b, B, u, y, a) {
    const o = [];
    let nc = 0, al = 0;
    for (let t = 0; t < B.length; t++) {
      const x = u + t, v = a * b.D[y] / b.D[x];
      if (t) al = (al + nc) * b.D[x - 1] / b.D[x];
      const d = t ? (B[t] - B[t - 1]) * v / b.gaji(x) : 0;
      nc = t ? nc * (1 + b.g) + d : B[0] * v / b.gaji(x);
      o.push({ nc, al });
    }
    const L = u + B.length;
    return { rows: o, akhir: (al + nc) * b.D[L - 1] / b.D[L] };
  }

  function valuasi(p) {
    const w = p.age_w, u = p.age_u, y = p.age_y, T = y - w, m = p.amort_years;
    const lama = basis(p.ILT_old, p.g_old, y, p.mortality), baru = basis(p.ILT_new, p.g_new, y, p.mortality);
    const aL = lama.anuitas(y), aB = baru.anuitas(y);
    let annAmort = 0; for (let j = 0; j < m; j++) annAmort += Math.pow(1 + lama.i, -j);
    const hasil = { T, annLama: aL, annBaru: aB, annAmort, iLama: lama.i, iBaru: baru.i, scenario: {} };

    for (const sc of [1, 2, 3, 4]) {
      const end = sc === 4 ? Math.min(p.age_early, y) : y, n = end - u;
      const bNilai = x => sc === 3 && x >= p.age_change ? baru : lama;   // assumptions used to value at age x
      const bTahun = x => sc === 3 && x > p.age_change ? baru : lama;    // assumptions in force during year [x-1, x]
      const S = [p.start_salary];
      for (let t = 1; t < n; t++) S[t] = S[t - 1] * (1 + bTahun(u + t).g) * (sc === 2 && u + t === p.age_shock ? 1 + p.shock_size : 1);
      const manfaat = b => S.map((s, t) => p.accrual * T * s * Math.pow(1 + b.g, y - 1 - u - t));
      const Bl = manfaat(lama), Bb = sc === 3 ? manfaat(baru) : null;
      const Il = ilp(lama, Bl, u, y, aL), Ib = sc === 3 ? ilp(baru, Bb, u, y, aB) : null;

      const dasar = [];
      for (let t = 0; t < n; t++) {
        const x = u + t, b = bNilai(x), B = b === lama ? Bl[t] : Bb[t], a = b === lama ? aL : aB;
        const PVFB = B * a * b.D[y] / b.D[x], an = b.gaji(x);
        dasar.push({ t, x, S: S[t], B, PVFB, an, PVFS: S[t] * an });
      }
      const Bakhir = sc === 4 ? p.accrual * (end - w) * S[n - 1] : dasar[n - 1].B;
      const bA = bNilai(y), aA = bA === lama ? aL : aB;
      const Lakhir = Bakhir * aA * (sc === 4 ? lama.D[y] / lama.D[end] : 1);
      dasar.push({ t: n, x: end, S: 0, B: Bakhir, PVFB: Lakhir, an: 0, PVFS: 0 });
      dasar.forEach((r, t) => { r.dB = t ? r.B - dasar[t - 1].B : 0; if (Math.abs(r.dB) < 1e-9 * Math.abs(r.B)) r.dB = 0; });

      const s = { end, dasar, A: Lakhir, method: {} };
      for (const me of METODE) {
        const rows = [];
        let F = p.start_fund, SC = 0, beda = 0;
        for (let t = 0; t <= n; t++) {
          const x = u + t, r = dasar[t], b = bNilai(x), akhir = t === n;
          let NC = 0, AL, cek;
          if (akhir) { AL = Lakhir; cek = me === 'ILP' && sc !== 4 ? (Ib || Il).akhir : Lakhir; }
          else if (me === 'ILP') {
            const z = (b === lama ? Il : Ib).rows[t]; NC = z.nc; AL = z.al; cek = r.PVFB - NC * r.an;
          } else if (me === 'PUC') {
            NC = r.PVFB / T; AL = r.PVFB * (x - w) / T; cek = r.PVFB - NC * (y - x);
          } else {
            NC = r.PVFB * b.Ds[x] / (b.Ns[w] - b.Ns[y]); AL = r.PVFB - NC * r.an; cek = NC * (b.Ns[w] - b.Ns[x]) / b.Ds[x];
          }
          beda = Math.max(beda, Math.abs(AL - cek));
          const q = rows[t - 1], bt = bTahun(x);
          if (t) F = (F + q.NC + q.SC) * (1 + bt.i);
          else SC = m ? Math.max(0, AL - F) / annAmort : 0;
          const NCe = t && !akhir ? q.NC * (me === 'PUC' ? bt.D[x - 1] / bt.D[x] : 1 + bt.g) : 0;
          let dNC = t && !akhir ? NC - NCe : 0;
          if (Math.abs(dNC) < 1e-9 * Math.abs(NC)) dNC = 0;
          rows.push({ NC, dNC, AL, SC: t < m && !akhir ? SC : 0, F, UAL: AL - F, NCe });
        }
        const jum = k => rows.reduce((c, z) => c + z[k], 0);
        s.method[me] = { rows, cocok: beda <= 1e-8 * Math.max(...dasar.map(z => z.PVFB)),
          totalNC: jum('NC'), totalSC: jum('SC'), total: jum('NC') + jum('SC'), dana: rows[n].F, liabilitas: rows[n].AL, UAL: rows[n].UAL };
      }
      hasil.scenario[sc] = s;
    }
    const e4 = hasil.scenario[4];
    e4.setara = e4.A / (lama.N[e4.end] / lama.D[e4.end] - 11 / 24);     // equivalent pension payable from age r
    return hasil;
  }

  global.Valuasi = { QX, TABEL, METODE, BAWAAN, basis, periksa, valuasi };
})(typeof window !== 'undefined' ? window : globalThis);
