/* Simulator page. Every figure comes from engine.js. */
(function () {
  'use strict';
  const V = window.Valuasi, $ = s => document.querySelector(s);

  // ---------------------------------------------------------------- labels
  const NAMA = { ILP: 'Individual Level Premium', PUC: 'Projected Unit Credit', EAN: 'Entry Age Normal' };
  const KET = {
    ILP: 'Individual Level Premium: cost is spread as a percentage of salary from the date the participant joins the plan. AL starts at 0.',
    PUC: 'Projected Unit Credit: the projected benefit is divided evenly over the years of service. AL is the part already earned.',
    EAN: 'Entry Age Normal: cost is spread as a percentage of salary from the hiring age. There is already an AL when the plan starts.'
  };
  const SINGKATAN = 'NC is the normal cost and ΔNC its change beyond what was expected. AL is the accrued liability, and UAL is the part of AL that the fund does not cover. PVFB and PVFS are the present values of future benefits and salaries.';
  const SKEN = { 1: 'Expected salary', 2: 'Salary shock', 3: 'Assumption change', 4: 'Early retirement' };
  const TAB = [['banding', 'Comparison'], ['1', '1.\u00a0Expected salary'], ['2', '2.\u00a0Salary shock'], ['3', '3.\u00a0Assumption change'], ['4', '4.\u00a0Early retirement']];
  const TABEL = Object.keys(V.TABEL);
  const ISIAN = [
    ['Participant and plan', '', [
      ['age_w', 'Age when hired', 'usia'], ['age_u', 'Age at plan start', 'usia'], ['age_y', 'Normal retirement age', 'usia'],
      ['start_salary', 'Annual salary at plan start', 'uang'], ['accrual', 'Benefit per year of service, of final salary', 'persen', 0.1],
      ['start_fund', 'Initial fund', 'uang'], ['amort_years', 'Initial UAL amortization (years)', 'usia']], 'Ages are in years. Use one currency for every amount.'],
    ['Initial assumptions', '', [
      ['ILT_old', 'Mortality table and interest', TABEL], ['g_old', 'Annual salary growth', 'persen', 0.5], ['mortality', 'Mortality before retirement', ['Yes', 'No']]], 'Used in every scenario from plan start.'],
    ['Scenario 2: salary shock', '2', [['age_shock', 'Age at the shock', 'usia'], ['shock_size', 'Shock relative to expected salary', 'persen', 5]], 'One jump or drop in salary at the chosen age.'],
    ['Scenario 3: assumption change', '3', [['age_change', 'Age at the change', 'usia'], ['ILT_new', 'New table and interest', TABEL], ['g_new', 'New salary growth', 'persen', 0.5]], 'Replaces the initial assumptions from the chosen age.'],
    ['Scenario 4: early retirement', '4', [['age_early', 'Early retirement age', 'usia']], 'The participant stops working at this age.']
  ];
  const JENIS = {}, LANGKAH = {};
  ISIAN.forEach(g => g[2].forEach(f => { JENIS[f[0]] = f[2]; LANGKAH[f[0]] = f[3] || 1; }));

  // ---------------------------------------------------------------- state
  let p = { ...V.BAWAAN }, sah = { ...p }, H = null;
  let lihat = { tab: 'banding', mode: 'scenario', sken: 2, usia: 55 };

  // ---------------------------------------------------------------- format
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const ringkas = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
  const minus = s => s.replace('-', '−');
  /* Amounts are whole numbers. A salary below 1,000 means a larger unit, such as millions, so two decimals are kept. */
  const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const satuanBesar = () => sah.start_salary < 1000, ambang = () => satuanBesar() ? 0.005 : 0.5;   // ambang: what is shown as zero
  const n0 = v => { const k = satuanBesar() ? 100 : 1, r = Math.round(v * k) / k; return r === 0 ? '0' : minus((k > 1 ? nf2 : nf).format(r)); };
  const pc = v => minus(nd.format(v * 100)) + '%';
  const kecil = s => s[0].toLowerCase() + s.slice(1);
  const aman = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function keTeks(k, v) {
    const j = JENIS[k];
    if (Array.isArray(j)) return v;
    if (typeof v !== 'number' || !isFinite(v)) return '';
    if (j === 'persen') return String(+(v * 100).toPrecision(12));
    if (j === 'uang') return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v);
    return String(v);
  }
  /* "100,000", "100.000", "75,500.5" and "4,5" are all understood. */
  function dariTeks(k, s) {
    const j = JENIS[k];
    if (Array.isArray(j)) return s;
    s = s.trim().replace(/\s|%/g, '').replace('−', '-').replace(/^\+/, '');
    if (j === 'uang') s = s.replace(/^(rp\.?|idr|usd|[$€£¥])/i, '').replace(/,-$/, '').replace(/['’]/g, '');
    if (j === 'uang' && /^-?[1-9]\d{0,2}([.,])\d{3}(\1\d{3})*$/.test(s)) s = s.replace(/[.,]/g, '');
    else { const i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')); if (i >= 0) s = (j === 'uang' ? s.slice(0, i).replace(/[.,]/g, '') : s.slice(0, i)) + '.' + s.slice(i + 1); }
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return (j === 'persen' ? +(+s / 100).toPrecision(12) : +s) + 0;   // + 0 turns −0 into 0
  }

  // ---------------------------------------------------------------- link
  function keHash() {
    const q = new URLSearchParams();
    for (const k in V.BAWAAN) if (sah[k] !== V.BAWAAN[k]) q.set(k, sah[k]);
    if (lihat.tab !== 'banding') q.set('tab', lihat.tab);
    else { if (lihat.mode !== 'scenario') { q.set('mode', lihat.mode); q.set('scenario', lihat.sken); } }
    if (lihat.usia !== 55) q.set('age', lihat.usia);
    return q.toString();
  }
  function dariHash() {
    const q = new URLSearchParams(location.hash.slice(1)), z = { ...V.BAWAAN };
    for (const k in V.BAWAAN) if (q.has(k)) z[k] = typeof V.BAWAAN[k] === 'number' ? Number(q.get(k)) : q.get(k);
    const ok = !Object.keys(V.periksa(z)).length;
    p = ok ? z : { ...V.BAWAAN };
    lihat = { tab: TAB.some(t => t[0] === q.get('tab')) ? q.get('tab') : 'banding', mode: q.get('mode') === 'method' ? 'method' : 'scenario',
      sken: [1, 2, 3, 4].includes(+q.get('scenario')) ? +q.get('scenario') : 2, usia: Number.isInteger(+q.get('age')) && q.get('age') ? +q.get('age') : 55 };
    if (!ok) kabar('This link has values out of range, so the default inputs are shown.', true); else if ($('#kabar').matches('.beraksi')) $('#kabar').classList.remove('tampil');   // a problem with an earlier link is over
  }
  /* Browsers limit how often the address may be written, so writes are delayed briefly. */
  let tundaAlamat;
  function tulisAlamat() {
    clearTimeout(tundaAlamat); tundaAlamat = null;
    const q = keHash();
    try { history.replaceState(null, '', q ? '#' + q : location.pathname + location.search); } catch { /* the next change updates the address */ }
  }
  function jadwalAlamat() { clearTimeout(tundaAlamat); tundaAlamat = setTimeout(tulisAlamat, 300); }
  let jeda;
  /* A message leaves by itself; one that reports a problem stays until it is dismissed. */
  function kabar(t, tetap) {
    const k = $('#kabar'), tutup = () => k.classList.remove('tampil'); k.textContent = t; k.classList.toggle('beraksi', !!tetap); k.classList.add('tampil'); clearTimeout(jeda);
    if (!tetap) { jeda = setTimeout(tutup, 3200); return; }
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tombol'; b.textContent = 'Dismiss'; b.addEventListener('click', () => { tutup(); $('#hasil').focus({ preventScroll: true }); }); k.append(b);
  }

  // ---------------------------------------------------------------- input panel
  function buatIsian() {
    $('#isian').innerHTML = ISIAN.map(([judul, sc, f, ket]) => `<fieldset data-sc="${sc}"><legend>${judul}</legend><p class="ket">${ket}</p>${f.map(([k, lab, j]) => {
      const isi = Array.isArray(j)
        ? `<select id="i-${k}" name="${k}">${j.map(o => `<option>${o}</option>`).join('')}</select>`
        : `${j === 'uang' ? '' : `<button type="button" tabindex="-1" data-geser="-1" data-k="${k}" aria-label="Decrease ${kecil(lab)}">−</button>`}<input id="i-${k}" name="${k}" inputmode="decimal" aria-describedby="g-${k}">${j === 'persen' ? '<span class="satuan">%</span>' : ''}${j === 'uang' ? '' : `<button type="button" tabindex="-1" data-geser="1" data-k="${k}" aria-label="Increase ${kecil(lab)}">+</button>`}`;
      return `<div class="baris" data-k="${k}"><label for="i-${k}">${lab}</label><div class="sel">${isi}</div><div class="galat" id="g-${k}" hidden></div></div>`;
    }).join('')}</fieldset>`).join('');
  }
  function isiNilai(kecuali) { for (const k in JENIS) if (k !== kecuali) $('#i-' + k).value = keTeks(k, p[k]); }
  function geser(k, arah) {
    const satuan = JENIS[k] === 'persen' ? LANGKAH[k] / 100 : LANGKAH[k];
    const v = isFinite(p[k]) ? p[k] : V.BAWAAN[k];
    p[k] = +(v + arah * satuan).toPrecision(12); isiNilai(); tandaiUlang(null); hitung();
  }

  function hitung() {
    const e = V.periksa(p), ada = Object.keys(e);
    document.querySelectorAll('.baris').forEach(b => {
      const m = e[b.dataset.k], g = b.querySelector('.galat'), i = b.querySelector('input,select');
      b.classList.toggle('salah', !!m); g.hidden = !m; g.textContent = m || ''; if (m) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
    });
    const w = $('#peringatan'); w.hidden = !ada.length; $('#status').classList.toggle('jeda', !!ada.length); $('#hasil').classList.toggle('lama', !!ada.length);
    if (ada.length) {
      const nama = ada.map(k => (ISIAN.flatMap(g => g[2]).find(f => f[0] === k) || [0, k])[1]);
      w.textContent = `To update the results, fix: ${nama.join('; ')}. The results below use your last valid values.`; return;
    }
    sah = { ...p }; H = V.valuasi(sah); lihat.usia = Math.min(Math.max(lihat.usia, sah.age_u), sah.age_y);
    tampil();
  }

  // ---------------------------------------------------------------- charts
  function langkahRapi(r) { const e = Math.pow(10, Math.floor(Math.log10(r))), f = r / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
  const daftarGrafik = [];
  function grafik(judul, seri, kejadian) {
    const id = 'gr' + daftarGrafik.length; daftarGrafik.push({ id, judul, seri, kejadian });
    const leg = seri.length > 1 ? `<ul class="legenda">${seri.map(s => `<li><svg aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" style="stroke:${s.warna}" stroke-width="2.5" ${s.putus ? `stroke-dasharray="${s.putus}"` : ''}/></svg>${s.nama}</li>`).join('')}</ul>` : '';
    return `<section class="lembar"><h3>${judul}</h3>${leg}<div class="grafik" id="${id}"></div></section>`;
  }
  function gambar(g) {
    const el = document.getElementById(g.id); if (!el) return;
    const W = Math.max(280, el.clientWidth), T = W < 460 ? 230 : 260, kiri = 56, kanan = 14, atas = g.kejadian ? 24 : 12, bawah = 38;
    const semua = g.seri.flatMap(s => s.data), xs = semua.map(d => d[0]), ys = semua.map(d => d[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs); let y0 = Math.min(0, ...ys), y1 = Math.max(0, ...ys); if (y1 - y0 < 2 * ambang()) y1 = y0 + 2 * ambang();
    const st = langkahRapi((y1 - y0) / 4.2); y0 = Math.floor(y0 / st + 1e-9) * st; y1 = Math.ceil(y1 / st - 1e-9) * st;
    const X = x => kiri + (x - x0) / (x1 - x0 || 1) * (W - kiri - kanan), Y = y => atas + (y1 - y) / (y1 - y0) * (T - atas - bawah);
    let s = '';
    for (let v = y0; v <= y1 + st / 2; v += st) { const nol = Math.abs(v) < st / 1e6; s += `<line x1="${kiri}" x2="${W - kanan}" y1="${Y(v)}" y2="${Y(v)}" class="${nol ? 'nol' : 'kisi'}"/><text x="${kiri - 8}" y="${Y(v) + 4}" text-anchor="end">${minus(ringkas.format(nol ? 0 : v))}</text>`; }
    const sx = Math.max(1, Math.ceil((x1 - x0) / (W < 460 ? 5 : 8))), lx = [1, 2, 5, 10, 20].find(q => q >= sx) || 20;
    for (let x = Math.ceil(x0 / lx) * lx; x <= x1; x += lx) s += `<text x="${X(x)}" y="${T - bawah + 17}" text-anchor="middle">${x}</text>`;
    s += `<text x="${(kiri + W - kanan) / 2}" y="${T - 4}" text-anchor="middle">Age</text>`;
    if (g.kejadian) { const kx = X(g.kejadian.usia), a = kx < kiri + 60 ? 'start' : kx > W - kanan - 60 ? 'end' : 'middle'; s += `<line x1="${kx}" x2="${kx}" y1="${atas - 4}" y2="${T - bawah}" class="nol" stroke-dasharray="2 3"/><text x="${kx}" y="${atas - 9}" text-anchor="${a}">${g.kejadian.nama}</text>`; }
    const inti = g.seri.find(q => q.isi);
    if (inti) { const d = inti.data, L = d.map((z, i) => (i ? 'L' : 'M') + X(z[0]).toFixed(1) + ' ' + Y(z[1]).toFixed(1)).join(''); s += `<defs><linearGradient id="${g.id}-isi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${inti.warna};stop-opacity:.26"/><stop offset="1" style="stop-color:${inti.warna};stop-opacity:.02"/></linearGradient></defs><path d="${L}L${X(d[d.length - 1][0]).toFixed(1)} ${Y(0)}L${X(d[0][0]).toFixed(1)} ${Y(0)}Z" fill="url(#${g.id}-isi)"/>`; }
    s += [...g.seri].reverse().map(q => `<path d="${q.data.map((d, i) => (i ? 'L' : 'M') + X(d[0]).toFixed(1) + ' ' + Y(d[1]).toFixed(1)).join('')}" fill="none" style="stroke:${q.warna}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${q.putus ? `stroke-dasharray="${q.putus}"` : ''}/>`).join('');
    const akhir = g.seri.map(q => `${q.nama} ${n0(q.data[q.data.length - 1][1])} at age ${q.data[q.data.length - 1][0]}`).join('; ');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${T}" width="${W}" height="${T}" tabindex="0" role="img" aria-label="${aman(g.judul)}. ${aman(akhir)}. Full yearly figures are in the scenario tables.">${s}<g class="kursor"></g></svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, kur = svg.querySelector('.kursor'), tip = el.lastChild; let kini = null;
    const tunjuk = x => {
      x = Math.min(x1, Math.max(x0, x)); kini = x;
      const isi = g.seri.map(q => [q, q.data.find(d => d[0] === x)]);
      kur.innerHTML = `<line x1="${X(x)}" x2="${X(x)}" y1="${atas}" y2="${T - bawah}" class="bidik"/>` + isi.filter(z => z[1]).map(([q, d]) => `<circle cx="${X(x)}" cy="${Y(d[1])}" r="4.5" style="fill:${q.warna}" class="bulat"/>`).join('');
      tip.innerHTML = `<b>Age ${x}</b>` + isi.map(([q, d]) => `<div><span><i class="kunci" style="border-color:${q.warna}"></i>${q.nama}</span><b>${d ? n0(d[1]) : 'retired'}</b></div>`).join('');
      tip.hidden = false; const lebar = tip.offsetWidth, cx = X(x); tip.style.left = (cx + 12 + lebar > W ? Math.max(0, cx - lebar - 12) : cx + 12) + 'px';
    };
    const pergi = () => { kur.innerHTML = ''; tip.hidden = true; kini = null; };
    const dariTitik = ev => { const b = svg.getBoundingClientRect(); tunjuk(Math.round(x0 + ((ev.clientX - b.left) * W / b.width - kiri) / (W - kiri - kanan) * (x1 - x0))); };
    svg.addEventListener('pointermove', dariTitik); svg.addEventListener('pointerdown', dariTitik); svg.addEventListener('pointerleave', pergi); svg.addEventListener('blur', pergi);
    svg.addEventListener('keydown', ev => { const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (d) { ev.preventDefault(); tunjuk((kini ?? (d > 0 ? x0 - 1 : x1 + 1)) + d); } });
  }
  function dataSeri(sc, me, f) {
    const s = H.scenario[sc], r = s.method[me] ? s.method[me].rows : s.dasar, d = r.map((z, t) => [sah.age_u + t, z[f]]);
    if (f === 'NC' && sc !== 4) d.pop();
    if (f === 'NC' && sc === 4 && s.end === sah.age_y) d.pop();
    return d;
  }

  // ---------------------------------------------------------------- age line
  function garisUsia(kejadian) {
    const { age_w: w, age_u: u, age_y: y } = sah, pos = x => (x - w) / (y - w) * 100;
    const grup = []; kejadian.forEach(k => { const g = grup.find(z => z.usia === k.usia); g ? g.nama.push(k.nama) : grup.push({ ...k, nama: [k.nama] }); });
    grup.sort((a, b) => b.usia - a.usia);
    const jejak = (x, teks, atas) => { const q = pos(x), gaya = q < 22 ? `left:${q}%` : q > 72 ? `right:${100 - q}%` : `left:${q}%;transform:translateX(-50%)`; return `<span style="${gaya};top:${atas}px">${teks}</span>`; };
    const rel = grup.length * 20 + 8, dini = kejadian.find(k => k.berhenti && k.usia < y);
    let h = `<div class="rel" style="top:${rel}px"><i style="left:${pos(u)}%"></i>${dini ? `<i class="lewat" style="left:${pos(dini.usia)}%"></i>` : ''}</div>`;
    grup.forEach((g, i) => { h += `<div class="batang" style="--warna:${g.warna};left:${pos(g.usia)}%;top:${i * 20 + 18}px;height:${rel - i * 20 - 16}px"></div><div class="titik k" style="--warna:${g.warna};left:${pos(g.usia)}%;top:${rel}px"></div>` + jejak(g.usia, `${g.nama.join(', ')} <b>${g.usia}</b>`, i * 20); });
    const sama = w === u, dekat = !sama && pos(u) < 34 || pos(u) > 66;
    [w, u, y].forEach(x => { h += `<div class="titik" style="left:${pos(x)}%;top:${rel}px"></div>`; });
    h += jejak(w, `${sama ? 'Hired and plan start' : 'Hired'} <b>${w}</b>`, rel + 14) + (sama ? '' : jejak(u, `Plan start <b>${u}</b>`, rel + (dekat ? 32 : 14))) + jejak(y, `Normal retirement <b>${y}</b>`, rel + 14);
    return `<div class="usia" style="height:${rel + (dekat ? 52 : 34)}px" role="img" aria-label="Participant age line: hired ${w}, plan start ${u}, ${grup.map(g => g.nama.join(', ') + ' ' + g.usia).join(', ')}${grup.length ? ', ' : ''}normal retirement ${y}.">${h}</div>`;
  }
  const KEJ = () => ({
    2: { usia: sah.age_shock, nama: 'Salary shock', warna: 'var(--s-2)' }, 3: { usia: sah.age_change, nama: 'Assumption change', warna: 'var(--s-3)' },
    4: { usia: H.scenario[4].end, nama: 'Early retirement', warna: 'var(--s-4)', berhenti: true }
  });

  // ---------------------------------------------------------------- tables
  const tabel = (kepala, baris) => `<div class="gulir"><table class="angka"><thead><tr>${kepala.map((h, i) => `<th scope="col"${i ? ' class="lebar"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${baris.map(b => `<tr${b.pilih ? ' class="pilihan"' : ''}><th scope="row">${b.nama}</th>${b.isi.map(c => typeof c === 'number' ? `<td>${n0(c)}</td>` : c).join('')}</tr>`).join('')}</tbody></table></div>`;
  /* Comparison tables: figures as rows, scenarios or methods as columns, so they fit beside the input panel. */
  const tabelBanding = (label, kolom) => `<div class="gulir"><table class="banding"><thead><tr><th scope="col">Figure</th>${kolom.map(k => `<th scope="col"${k.pilih ? ' class="pilihan"' : ''}>${k.nama}</th>`).join('')}</tr></thead><tbody>${label.map((l, i) => `<tr><th scope="row">${l}</th>${kolom.map(k => k.kosong ? (i ? '' : `<td class="kosong" rowspan="${label.length}">${k.kosong}</td>`) : `<td${k.pilih ? ' class="pilihan"' : ''}>${n0(k.isi[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  /* Four scenarios do not fit a phone as columns, so there each one is a card; the stylesheet shows the table or the cards, never both. */
  const kartuBanding = (label, kolom, min) => `<div class="kartu" style="--min:${min}px">${kolom.map(k => `<section><h4>${k.nama}</h4>${k.kosong ? `<p>${k.kosong}</p>` : `<dl>${label.map((l, i) => `<div><dt>${l}</dt><dd>${n0(k.isi[i])}</dd></div>`).join('')}</dl>`}</section>`).join('')}</div>`;
  const tabelKartu = (label, kolom, min) => tabelBanding(label, kolom).replace('class="gulir"', 'class="gulir berkartu"') + kartuBanding(label, kolom, min);
  const warnaNama = (w, n, putus) => `<i class="kunci" style="border-color:${w}${putus ? ';border-top-style:dashed' : ''}"></i>${n}`;

  // ---------------------------------------------------------------- headline figures
  /* Every value here also stands in a table below. [key, label, value, note, colour, dashed] */
  const kpi = (judul, k) => `<div class="kpi-grup"><p class="kpi-judul">${judul}</p><dl class="kpi">${k.map(([id, lab, v, ket, warna, putus]) => `<div><dt>${warna ? warnaNama(warna, lab, putus) : lab}</dt><dd class="kpi-nilai"><span class="angka-besar" data-kpi="${id}" data-v="${v}" style="--n:${Math.max(6, n0(v).length)}">${n0(v)}</span></dd><dd class="kpi-ket">${ket}</dd></div>`).join('')}</dl></div>`;
  const selisih = d => Math.abs(d) < ambang() ? 'same as scenario 1' : `${d > 0 ? '+' : ''}${n0(d)} vs scenario 1`;
  function kpiSkenario(sc) {
    const me = sah.method, z = H.scenario[sc].method[me], n = H.scenario[sc].dasar.length - 1;
    if (sc === 1) return kpi(`At retirement, age ${sah.age_y}`, [['AL', 'Accrued liability (AL)', z.liabilitas, 'Value of the benefit'], ['F', 'Fund', z.dana, 'Contributions with interest'], ['UAL', 'Unfunded AL (UAL)', z.UAL, 'AL minus fund'], ['total', 'Total contributions', z.total, `Ages ${sah.age_u} to ${sah.age_u + n - 1}`]]);
    const x = KEJ()[sc].usia, t = x - sah.age_u;
    return kpi(`At age ${x}`, [['AL', 'Accrued liability (AL)'], ['F', 'Fund'], ['UAL', 'Unfunded AL (UAL)'], ['NC', 'Normal cost (NC)']].map(([f, l]) => { const b = ambil(sc, me, t, f); return [f, l, b, selisih(b - ambil(1, me, t, f))]; }));
  }
  /* A changed headline figure counts to its new value, also when a comparison card gets another method or scenario. The exact text is always set at the end, by a timer that also runs in a hidden tab. */
  const tenang = matchMedia('(prefers-reduced-motion: reduce)');
  let kpiLama = {}, tampilanLama = '', giliran = 0;   // kpiLama holds what is on screen now, so a new change takes over mid-count
  function hidupkan(tampilan) {
    const ini = ++giliran, inti = t => t.replace(/ \d$/, ''), sama = inti(tampilan) === inti(tampilanLama), baru = {}, jalan = [];
    document.querySelectorAll('[data-kpi]').forEach(e => { const k = e.dataset.kpi, v = +e.dataset.v; baru[k] = v; if (sama && k in kpiLama && Math.abs(kpiLama[k] - v) >= ambang()) jalan.push([e, kpiLama[k], v, k]); });
    kpiLama = baru; tampilanLama = tampilan;
    if (!jalan.length || tenang.matches || document.hidden) return;
    const T = 320, mulai = performance.now(), akhir = () => { if (ini === giliran) jalan.forEach(([e, , v, k]) => { baru[k] = v; e.textContent = n0(v); }); };
    const langkah = kini => { if (ini !== giliran) return; const q = (kini - mulai) / T; if (q >= 1) return akhir(); const h = 1 - Math.pow(1 - Math.max(0, q), 3); jalan.forEach(([e, a, v, k]) => { baru[k] = a + (v - a) * h; e.textContent = n0(baru[k]); }); requestAnimationFrame(langkah); };
    langkah(mulai); setTimeout(akhir, T + 60);
  }

  // ---------------------------------------------------------------- interpretation
  function tafsir(sc, me) {
    const s = H.scenario, z1 = s[1].method[me], z = s[sc].method[me], u = sah.age_u, y = sah.age_y, N = z1.rows.length - 1;
    const arah = (d, naik, turun) => d > ambang() ? naik : d < -ambang() ? turun : 'changes by';
    const berubah = (a, b) => Math.abs(b - a) < ambang() ? `stays at ${n0(b)}` : `${b > a ? 'rises' : 'falls'} from ${n0(a)} to ${n0(b)}`;
    const thn = k => `${k} ${k === 1 ? 'year' : 'years'}`;
    if (sc === 1) {
      const a = z1.rows[0], b = z1.rows[N - 1], e = z1.rows[N], pg = a.NC / sah.start_salary;
      const cicil = a.SC > 0 ? ` The initial UAL of ${n0(a.UAL)} is paid off at ${n0(a.SC)} a year over ${thn(sah.amort_years)}.` : a.UAL > ambang() ? ` The initial UAL of ${n0(a.UAL)} is not amortized.` : '';
      /* Under scenario 1 the UAL at retirement has two possible parts: what was left of the initial UAL (or surplus), with interest, and the effect of surviving. */
      const awal = a.SC > 0 || Math.abs(a.UAL) < ambang() ? 0 : a.UAL * Math.pow(1 + H.iLama, N), hidup = sah.mortality === 'Yes', dari = awal > 0 ? 'the initial UAL with interest' : 'the initial fund surplus with interest';
      const ual = Math.abs(e.UAL) < ambang() ? ' At retirement the UAL is 0.' : ` At retirement the UAL is ${n0(e.UAL)}` + (!awal ? hidup ? ', because the participant survives: AL grows with interest and survivorship, while the fund grows with interest only.' : '.'
        : hidup ? `: ${n0(e.UAL - awal)} because the participant survives (AL grows with interest and survivorship, the fund with interest only), ${awal > 0 ? 'plus' : 'less'} ${n0(Math.abs(awal))} from ${dari}.` : `: ${dari}.`);
      if (me === 'ILP') return `Salary grows as assumed, so ΔNC = 0 every year. NC ${berubah(a.NC, b.NC)} only because of salary, and stays at ${pc(pg)} of salary. AL starts at 0 and reaches ${n0(e.AL)} at age ${y}, equal to PVFB.` + cicil + ual;
      if (me === 'PUC') return `When the plan starts the participant has ${thn(u - sah.age_w)} of service, so the initial AL is ${n0(a.AL)}. NC ${berubah(a.NC, b.NC)} because retirement gets closer. Salary growth is already in the projection, so ΔNC = 0.` + cicil + ual;
      return `Cost is spread from the hiring age of ${sah.age_w}, so NC stays at ${pc(pg)} of salary and the initial AL is ${n0(a.AL)}. NC ${berubah(a.NC, b.NC)}, in line with salary.` + cicil + ual;
    }
    const x = sc === 2 ? sah.age_shock : sc === 3 ? sah.age_change : s[4].end, t = x - u, a = z1.rows[t], b = z.rows[t], d0 = s[1].dasar[t], d = s[sc].dasar[t];
    if (sc === 4) {
      const gain = a.AL - s[4].A;
      return `At age ${x} the benefit stops at the amount already earned, ${n0(d.B)} a year, payable from age ${y}` + (x < y ? ` (or the equivalent of ${n0(s[4].setara)} a year from age ${x})` : '') + `. Its value is A = ${n0(s[4].A)}, the same for every method. The ${me} AL had the participant stayed active is ${n0(a.AL)}, so there is a ${gain >= 0 ? 'gain' : 'loss'} of ${n0(Math.abs(gain))}. NC stops and UAL = A − fund = ${n0(b.UAL)}` + (b.UAL < -ambang() ? ', which means the fund has a surplus.' : '.');
    }
    if (sc === 3 && sah.ILT_old === sah.ILT_new && sah.g_old === sah.g_new) return 'The new assumptions equal the initial ones, so the results match scenario 1. Change the new table or salary growth in the input panel.';
    if (sc === 2 && sah.shock_size === 0) return 'The shock is 0%, so the results match scenario 1.';
    const dAL = b.AL - a.AL, dNC = b.NC - a.NC;
    if (sc === 2 && me === 'ILP') return `At age ${x} the projected benefit ${arah(d.dB, 'rises by', 'falls by')} ${n0(Math.abs(d.dB))} a year. ILP spreads the PVFB change of ${n0(d.PVFB - d0.PVFB)} over the remaining service through a ΔNC of ${n0(b.dNC)}, which brings NC to ${n0(b.NC)} (scenario 1: ${n0(a.NC)}). AL at age ${x} does not change because it only holds past NC; the effect appears from the following year.` + (b.NC < -ambang() ? ' NC is negative because AL is already above the new PVFB, and the method takes the difference back over the remaining service.' : '');
    if (sc === 3 && me === 'ILP') return `Past NC is recalculated from age ${u} on the new assumptions and accumulated to age ${x}. AL ${berubah(a.AL, b.AL)} (difference ${n0(dAL)}). The fund does not change, so UAL moves by the same amount. NC at age ${x} ${berubah(a.NC, b.NC)}.`;
    const awal = me === 'PUC' ? (sc === 2 ? 'PUC applies the projected salary to every year of service, including past years.' : 'The benefit already earned is revalued on the new assumptions.')
      : (sc === 2 ? 'EAN recalculates NC as if the new benefit had applied since hiring.' : 'NC since hiring is recalculated on the new assumptions.');
    return `${awal} AL at age ${x} immediately ${berubah(a.AL, b.AL)} (difference ${n0(dAL)}), and UAL moves by the same amount. NC ${berubah(a.NC, b.NC)} (difference ${n0(dNC)}).`;
  }

  // ---------------------------------------------------------------- formulas
  /* Written in LaTeX and typeset by KaTeX (katex/, MIT), which loads the first time the panel is opened. */
  const GAJI = String.raw`\ddot a^{(s)}_{x}`, NILAI = String.raw`\ddot a^{(12)}_{y}\,\frac{D_y}{D_x}`, SENDIRI = 'Difference from the expected NC. Our own definition, not from the course material.';
  const RUMUS = {
    ILP: [
      ['Initial NC', String.raw`\mathrm{NC}_u=\frac{\mathrm{PVFB}_u}{\ddot a^{(s)}_{u}}`],
      ['ΔNC', String.raw`\Delta\mathrm{NC}_x=\frac{\Delta B_x\;\ddot a^{(12)}_{y}\,D_y}{${GAJI}\,D_x}`],
      ['NC', String.raw`\mathrm{NC}_x=\mathrm{NC}_{x-1}(1+g)+\Delta\mathrm{NC}_x`],
      ['AL', String.raw`\begin{aligned}\mathrm{AL}_x&=(\mathrm{AL}_{x-1}+\mathrm{NC}_{x-1})\,\frac{D_{x-1}}{D_x}\\[.5em]&=\mathrm{PVFB}_x-\mathrm{NC}_x\,${GAJI}\end{aligned}`, 'After an assumption change, NC and AL are recalculated from plan start on the new assumptions.']],
    PUC: [
      ['NC', String.raw`\mathrm{NC}_x=\frac{\mathrm{PVFB}_x}{T}`],
      ['AL', String.raw`\mathrm{AL}_x=\mathrm{PVFB}_x\,\frac{x-w}{T}`],
      ['ΔNC', String.raw`\Delta\mathrm{NC}_x=\mathrm{NC}_x-\mathrm{NC}_{x-1}\,\frac{D_{x-1}}{D_x}`, SENDIRI]],
    EAN: [
      ['NC', String.raw`\mathrm{NC}_x=\mathrm{PVFB}_x\,\frac{D^{(s)}_{x}}{N^{(s)}_{w}-N^{(s)}_{y}}`],
      ['AL', String.raw`\mathrm{AL}_x=\mathrm{PVFB}_x-\mathrm{NC}_x\,${GAJI}`],
      ['ΔNC', String.raw`\Delta\mathrm{NC}_x=\mathrm{NC}_x-\mathrm{NC}_{x-1}(1+g)`, SENDIRI]]
  };
  const RUMUS_UMUM = [
    ['Benefit and present values', [
      ['Benefit', String.raw`B_x=k\,T\,S_x\,(1+g)^{\,y-1-x}`],
      ['PVFB', String.raw`\mathrm{PVFB}_x=B_x\;${NILAI}`],
      ['PVFS', String.raw`\mathrm{PVFS}_x=S_x\,${GAJI}`],
      ['Salary annuity up to retirement', String.raw`${GAJI}=\frac{N^{(s)}_{x}-N^{(s)}_{y}}{D^{(s)}_{x}}`],
      ['Monthly annuity at retirement', String.raw`\ddot a^{(12)}_{y}=\frac{N_y}{D_y}-\frac{11}{24}`]]],
    ['Fund and UAL', [
      ['Fund', String.raw`F_x=(F_{x-1}+\mathrm{NC}_{x-1}+P_{x-1})(1+i)`],
      ['UAL', String.raw`\mathrm{UAL}_x=\mathrm{AL}_x-F_x`],
      ['UAL payment', String.raw`P=\frac{\mathrm{UAL}_u}{\ddot a_{\angl{$m$}}}`, 'Paid in the first m years, only when the initial UAL is positive. UAL that arises later is not amortized.']]],
    ['Early retirement at age r', [
      ['Liability', String.raw`A=k\,(r-w)\,S_{r-1}\;\ddot a^{(12)}_{y}\,\frac{D_y}{D_r}`],
      ['Gain', String.raw`\text{Gain}=\mathrm{AL}^{\text{expected}}_{r}-A`]]]];
  const SIMBOL = [['w,\\,u,\\,y', 'age when hired, at plan start, at normal retirement'], ['x', 'current age'], ['T', 'total years of service, y − w'], ['k', 'benefit per year of service'], ['S_x', 'annual salary at age x'], ['g', 'annual salary growth'], ['i', 'annual interest rate'], ['m', 'initial UAL amortization (years)'], ['D_x,\\,N_x', 'commutation functions of the mortality table'], ['D^{(s)}_x,\\,N^{(s)}_x', 'the same, scaled by salary growth']];
  let mesin, rumusKini = '';
  const muatMesin = () => mesin ||= new Promise((ya, tidak) => {
    const c = document.createElement('link'), k = document.createElement('script');
    c.rel = 'stylesheet'; c.href = 'katex/katex.css'; k.src = 'katex/katex.js'; k.onload = () => ya(window.katex); k.onerror = () => { mesin = null; k.remove(); c.remove(); tidak(new Error('katex')); };
    document.head.append(c, k);
  });
  const tex = (K, t, blok) => K.renderToString(t, { displayMode: blok, throwOnError: false });
  const kartuRumus = (K, kelompok) => kelompok.map(([judul, isi]) => `<section><h3>${judul}</h3><dl>${isi.map(([n, t, ket]) => `<dt>${n}</dt><dd>${tex(K, t, true)}${ket ? `<small>${ket}</small>` : ''}</dd>`).join('')}</dl></section>`).join('');
  function tulisRumus() {
    const me = sah.method; $('#metoderumus').textContent = NAMA[me];
    if (!$('#rumus').open || rumusKini === me) return;
    muatMesin().then(K => {
      if (rumusKini === sah.method) return;
      const m = rumusKini = sah.method;
      $('#isirumus').innerHTML = `<p class="petunjuk">For the method you select, at age <i>x</i>.</p>${kartuRumus(K, [[NAMA[m], RUMUS[m]], ...RUMUS_UMUM])}<section><h3>Symbols</h3><dl class="simbol">${SIMBOL.map(([t, k]) => `<dt>${tex(K, t, false)}</dt><dd>${k}</dd>`).join('')}</dl></section>`;
    }).catch(() => { rumusKini = ''; $('#isirumus').innerHTML = '<p class="petunjuk">Unable to load the formulas. Check your connection, then close and open this panel.</p>'; });
  }

  // ---------------------------------------------------------------- scenario tabs
  const ENAM = [['NC', 'Normal cost (NC)'], ['dNC', 'ΔNC'], ['AL', 'Accrued liability (AL)'], ['PVFB', 'PV of benefits (PVFB)'], ['PVFS', 'PV of salaries (PVFS)'], ['UAL', 'Unfunded AL (UAL)']];
  const ambil = (sc, me, t, f) => f in H.scenario[sc].dasar[t] ? H.scenario[sc].dasar[t][f] : H.scenario[sc].method[me].rows[t][f];
  function halSkenario(sc) {
    const me = sah.method, s = H.scenario[sc], k = KEJ()[sc], W = `var(--m-${me})`, n = s.dasar.length - 1;
    let kep, isi;
    if (sc === 1) { kep = [`Age ${sah.age_u} (plan start)`, `Age ${sah.age_y - 1} (last active)`, `Age ${sah.age_y} (retirement)`]; isi = f => [ambil(1, me, 0, f), ambil(1, me, n - 1, f), ambil(1, me, n, f)]; }
    else { const t = k.usia - sah.age_u; kep = ['Scenario\u00a01', SKEN[sc], 'Difference']; isi = f => { const a = ambil(1, me, t, f), b = ambil(sc, me, t, f); return [a, b, b - a]; }; }
    const judul = sc === 1 ? `Salary grows ${pc(sah.g_old)} a year until retirement` : sc === 2 ? `Salary ${sah.shock_size >= 0 ? 'jumps' : 'drops'} ${pc(Math.abs(sah.shock_size))} from its expected level at age ${k.usia}`
      : sc === 3 ? `From age ${k.usia}: ${sah.ILT_old} to ${sah.ILT_new}, salary growth ${pc(sah.g_old)} to ${pc(sah.g_new)}` : `Participant retires at age ${k.usia}${k.usia < sah.age_y ? ` instead of ${sah.age_y}` : ", the normal age"}`;
    const kj = k && { usia: k.usia, nama: k.nama }, G = 'var(--s-1)';
    const g1 = sc === 1 ? grafik('PVFB, AL and fund', [{ nama: 'AL', warna: W, isi: true, data: dataSeri(1, me, 'AL') }, { nama: 'Fund', warna: 'var(--seri-dana)', putus: '6 4', data: dataSeri(1, me, 'F') }, { nama: 'PVFB', warna: 'var(--seri-pvfb)', data: dataSeri(1, '', 'PVFB') }])
      : grafik('Accrued liability and fund', [{ nama: `AL, ${SKEN[sc].toLowerCase()}`, warna: W, isi: true, data: dataSeri(sc, me, 'AL') }, { nama: 'Fund', warna: 'var(--seri-dana)', putus: '6 4', data: dataSeri(sc, me, 'F') }, { nama: 'AL, scenario 1', warna: G, putus: '2 4', data: dataSeri(1, me, 'AL') }], kj);
    const g2 = sc === 1 ? grafik('Normal cost by year', [{ nama: 'NC', warna: W, isi: true, data: dataSeri(1, me, 'NC') }])
      : grafik('Normal cost by year', [{ nama: `NC, ${SKEN[sc].toLowerCase()}`, warna: W, isi: true, data: dataSeri(sc, me, 'NC') }, { nama: 'NC, scenario 1', warna: G, putus: '2 4', data: dataSeri(1, me, 'NC') }], kj);
    const kol = [['x', 'Age'], ['t', 't'], ['S', 'Salary'], ['NC', 'NC'], ['dNC', 'ΔNC'], ['AL', 'AL'], ['PVFB', 'PVFB'], ['PVFS', 'PVFS'], ['UAL', 'UAL'], ['F', 'Fund'], ['SC', 'UAL payment'], ['B', 'Benefit B']];
    const huruf = kol.reduce((a, c) => a + Math.max(...c[1].split(' ').map(q => q.length), ...s.dasar.map((r, t) => n0(ambil(sc, me, t, c[0])).length)), 0);   // characters across the widest row, to fit the paper
    const thn = `<section class="lembar"><h3>Yearly table</h3><div class="tahunan" style="--huruf:${huruf}" tabindex="0" role="region" aria-label="Yearly table"><table><thead><tr>${kol.map(c => `<th scope="col">${c[1]}</th>`).join('')}</tr></thead><tbody>${s.dasar.map((r, t) => `<tr${k && r.x === k.usia ? ' class="kejadian"' : ''}>${kol.map((c, i) => { const v = ambil(sc, me, t, c[0]); return !i ? `<th scope="row">${v}</th>` : `<td>${c[0] === 't' ? v : n0(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="catatan">${s.method[me].cocok ? 'AL is calculated with two different formulas and they agree in every year.' : 'The two AL formulas do not agree. Check the inputs.'}</p></section>`;
    return `<section class="lembar kaca utama"><h2>${judul}</h2>${kpiSkenario(sc)}${garisUsia(k ? [k] : [])}<p class="tafsir">${tafsir(sc, me)}</p></section>
      <section class="lembar"><h3>${sc === 1 ? `Key figures, ${me}` : `Figures at age ${k.usia}, ${me}`}</h3>${tabel(['Figure', ...kep], ENAM.map(([f, l]) => ({ nama: l, isi: isi(f) })))}</section>
      <div class="dua">${g1}${g2}</div>${thn}`;
  }

  // ---------------------------------------------------------------- comparison tab
  function halBanding() {
    const perSken = lihat.mode === 'scenario', me = sah.method, x = lihat.usia, t = x - sah.age_u, kj = KEJ();
    const baris = perSken ? [1, 2, 3, 4].map(sc => ({ sc, me, warna: `var(--s-${sc})`, putus: sc === 1 ? '6 4' : '', nama: `${sc}.\u00a0${SKEN[sc]}` })) : V.METODE.map(m => ({ sc: lihat.sken, me: m, warna: `var(--m-${m})`, nama: m, pilih: m === me }));
    const nama = b => warnaNama(b.warna, perSken ? b.nama : `${b.me} <span class="redup">(${NAMA[b.me]})</span>`, b.putus);
    const F7 = ['NC', 'dNC', 'AL', 'PVFB', 'PVFS', 'UAL', 'F'];
    const banding = perSken ? tabelKartu : tabelBanding;
    const diUsia = banding(['NC', 'ΔNC', 'AL', 'PVFB', 'PVFS', 'UAL', 'Fund'], baris.map(b => ({ nama: nama(b), pilih: b.pilih, ...(x > H.scenario[b.sc].end ? { kosong: `retired since age ${H.scenario[b.sc].end}` } : { isi: F7.map(f => ambil(b.sc, b.me, t, f)) }) })), 125);
    const dana = banding(['Total NC', 'Initial UAL payments', 'Total contributions', 'Fund at retirement', 'Liability at retirement', 'UAL at retirement'], baris.map(b => { const z = H.scenario[b.sc].method[b.me]; return { nama: nama(b), pilih: b.pilih, isi: [z.totalNC, z.totalSC, z.total, z.dana, z.liabilitas, z.UAL] }; }), 160);
    const beda = (sc, m, f, u) => ambil(sc, m, u - sah.age_u, f) - ambil(1, m, u - sah.age_u, f), r = H.scenario[4].end;
    const dampak = `<section class="lembar"><h3>Effect of each event compared with scenario\u00a01</h3>${tabelBanding([`AL at the shock, age ${sah.age_shock}`, `NC at the shock, age ${sah.age_shock}`, `AL at the assumption change, age ${sah.age_change}`, `NC at the assumption change, age ${sah.age_change}`, `Early retirement gain (loss), age ${r}`],
      V.METODE.map(m => ({ nama: warnaNama(`var(--m-${m})`, m), pilih: !perSken && m === me, isi: [beda(2, m, 'AL', sah.age_shock), beda(2, m, 'NC', sah.age_shock), beda(3, m, 'AL', sah.age_change), beda(3, m, 'NC', sah.age_change), -beda(4, m, 'AL', r)] })))}<p class="catatan">PUC and EAN record the salary shock in AL right away. ILP leaves AL unchanged at the shock age and spreads the effect over later NC.</p></section>`;
    const seri = f => baris.map(b => ({ nama: perSken ? b.nama : b.me, warna: b.warna, putus: b.putus, data: dataSeri(b.sc, b.me, f) }));
    const kg = !perSken && kj[lihat.sken] ? { usia: kj[lihat.sken].usia, nama: kj[lihat.sken].nama } : null;
    const pil = (id, label, dt, kini) => `<div class="pilih geser" role="group" aria-label="${label}">${dt.map(([v, l]) => `<button type="button" data-${id}="${v}" aria-pressed="${String(v) === String(kini)}">${l}</button>`).join('')}${PIL}</div>`;
    return `<section class="lembar kaca utama"><h2>${perSken ? `Four scenarios under ${me}` : `Three methods in scenario ${lihat.sken}: ${SKEN[lihat.sken].toLowerCase()}`}</h2>
        <div class="kendali"><div>Compare ${pil('mode', 'Compare', [['scenario', 'Scenarios'], ['method', 'Methods']], lihat.mode)}</div>${perSken ? '' : `<div>Scenario ${pil('sken', 'Scenario', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], lihat.sken)}</div>`}</div>
        ${kpi('UAL at retirement', baris.map(b => { const z = H.scenario[b.sc].method[b.me]; return ['UAL-' + (perSken ? b.sc : b.me), perSken ? b.nama : b.me, z.UAL, `Total contributions ${n0(z.total)}`, b.warna, b.putus]; }))}
        ${garisUsia(perSken ? [kj[2], kj[3], kj[4]] : kj[lihat.sken] ? [kj[lihat.sken]] : [])}</section>
      <section class="lembar"><h3>Figures at a chosen age</h3><div class="kendali usiapilih"><label>Age <input type="range" id="geserusia" min="${sah.age_u}" max="${sah.age_y}" value="${x}"><output id="usiakini">${x}</output></label></div><div id="diusia">${diUsia}</div><p class="catatan">${SINGKATAN}</p></section>
      <div class="dua">${grafik('Normal cost by year', seri('NC'), kg)}${grafik('Accrued liability', seri('AL'), kg)}${grafik('Unfunded accrued liability', seri('UAL'), kg)}${grafik('Fund', seri('F'), kg)}</div>
      <section class="lembar"><h3>Funding up to retirement</h3>${dana}<p class="catatan">Only the initial UAL is amortized. UAL that arises later is left in place so it stays visible, so smaller total contributions are not necessarily cheaper: check the UAL at retirement too.</p></section>
      ${dampak}`;
  }

  // ---------------------------------------------------------------- render
  /* The lit pill behind the selected button slides to it. */
  const PIL = '<i class="pil" aria-hidden="true"></i>', terpilih = w => w.querySelector('[aria-selected="true"],[aria-pressed="true"]');
  const taruh = (w, x, lebar) => { w.style.setProperty('--px', x + 'px'); w.style.setProperty('--pw', lebar + 'px'); };
  function letakkan(w) {
    const b = terpilih(w); if (!b || w.classList.contains('tarik')) return;
    taruh(w, b.offsetLeft, b.offsetWidth); w.style.setProperty('--py', b.offsetTop + 'px'); w.style.setProperty('--ph', b.offsetHeight + 'px');
    if (!w.classList.contains('siap')) { void w.offsetWidth; w.classList.add('siap'); }   // the first placement does not move
  }
  /* Switches inside the results are redrawn with them; the new pill starts where the old one was. */
  const ingatPil = h => new Map([...h.querySelectorAll('.geser')].map(w => [w.getAttribute('aria-label'), w.style.cssText]));
  const lanjutkanPil = (h, ingat) => h.querySelectorAll('.geser').forEach(w => { const c = ingat.get(w.getAttribute('aria-label')); if (c) { w.style.cssText = c; void w.offsetWidth; w.classList.add('siap'); void getComputedStyle(w.querySelector('.pil')).transform; } });
  /* Dragging: the pill follows the pointer, takes the width of the button under it, and the choice is made on release. */
  function pasangGeser() {
    let t = null, usai = -1e9;
    const tengah = b => b.offsetLeft + b.offsetWidth / 2, dekat = c => t.tombol.reduce((a, b) => Math.abs(tengah(b) - c) < Math.abs(tengah(a) - c) ? b : a);
    const tujuan = () => { const c = t.x - t.w.getBoundingClientRect().left - t.w.clientLeft + t.w.scrollLeft - t.selip; return Math.min(tengah(t.tombol[t.tombol.length - 1]), Math.max(tengah(t.tombol[0]), c)); };
    function gambarPil(c) {
      const B = t.tombol, i = Math.max(1, B.findIndex(b => tengah(b) >= c)), a = B[i - 1], b = B[i], q = Math.min(1, Math.max(0, (c - tengah(a)) / (tengah(b) - tengah(a)))), lebar = a.offsetWidth + (b.offsetWidth - a.offsetWidth) * q;
      taruh(t.w, c - lebar / 2, lebar); const d = dekat(c); B.forEach(z => z.classList.toggle('calon', z === d));
    }
    function langkah(kini) {
      if (!t || !t.aktif) return;
      if (!t.w.isConnected) { t = null; return; }
      const dt = Math.min(40, Math.max(0, kini - t.waktu)), r = t.w.getBoundingClientRect(); t.waktu = kini;
      if (t.w.scrollWidth > t.w.clientWidth + 1) t.w.scrollLeft += (t.x > r.right - 44 ? 1 : t.x < r.left + 44 ? -1 : 0) * dt * .45;   // hidden tabs come into reach
      t.sisa *= tenang.matches ? 0 : Math.exp(-dt / 50); t.kini = tujuan() + t.sisa;   // the pointer is followed exactly; only the first catch-up is eased
      gambarPil(t.kini); requestAnimationFrame(langkah);
    }
    function lepas(pilih) {
      const { w, aktif } = t, b = aktif && pilih ? dekat(tujuan()) : null; t.tombol.forEach(z => z.classList.remove('calon')); t = null;
      if (!aktif) return;
      w.classList.remove('tarik'); void getComputedStyle(w.querySelector('.pil')).transform;
      if (b && b !== terpilih(w)) b.click(); else letakkan(w);
    }
    document.addEventListener('pointerdown', e => {
      const w = e.target.closest && e.target.closest('.geser'); if (!w || e.button || !e.isPrimary || t) return;
      const b = terpilih(w); if (!b) return;   // the folded side bar has nothing chosen, so nothing to drag
      const diPil = b.contains(e.target); if (e.pointerType === 'touch' && !diPil && w.scrollWidth > w.clientWidth + 1) return;
      const x = e.clientX - w.getBoundingClientRect().left - w.clientLeft + w.scrollLeft;
      t = { w, id: e.pointerId, tombol: [...w.querySelectorAll('button')], x: e.clientX, awal: e.clientX, selip: diPil ? x - tengah(b) : 0, kini: tengah(b), aktif: false };
    });
    document.addEventListener('pointermove', e => {
      if (!t || e.pointerId !== t.id) return; t.x = e.clientX;
      if (t.aktif || Math.abs(t.x - t.awal) < 5) return;
      t.aktif = true; t.sisa = t.kini - tujuan(); t.waktu = performance.now(); t.w.classList.add('tarik'); t.w.setPointerCapture(t.id); requestAnimationFrame(langkah);
    });
    document.addEventListener('pointerup', e => { if (!t || e.pointerId !== t.id) return; t.x = e.clientX; if (t.aktif) usai = e.timeStamp; lepas(true); });
    document.addEventListener('pointercancel', e => { if (t && e.pointerId === t.id) lepas(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && t && t.aktif) { usai = Infinity; lepas(false); } });
    /* The click that the browser sends after a drag is not a choice. */
    document.addEventListener('click', e => { if (e.isTrusted && e.detail && (usai === Infinity || Math.abs(e.timeStamp - usai) < 80)) { usai = -1e9; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('pointerdown', () => { usai = -1e9; }, true);
  }
  /* On narrow screens: keep the selected tab in view, and age labels inside their card. */
  function tepi(t) {   // a faded edge says there is more on that side
    const kiri = t.matches('.tahunan') ? 0 : t.scrollLeft, sisa = t.scrollWidth - t.clientWidth - t.scrollLeft;   // the age column of the yearly table stays in place
    t.style.setProperty('--ki', kiri > 1 ? '28px' : '0px'); t.style.setProperty('--ka', sisa > 1 ? '28px' : '0px');
    t.style.setProperty('--batang-x', t.offsetWidth - t.clientWidth + 'px'); t.style.setProperty('--batang-y', t.offsetHeight - t.clientHeight + 'px');
    t.classList.toggle('lanjut', kiri > 1 || sisa > 1);
  }
  const tepiTab = () => tepi($('#tab'));
  /* A table that scrolls sideways can be reached and scrolled with the keyboard. */
  function tandaiGulir() {
    document.querySelectorAll('.gulir').forEach(g => {
      if (g.scrollWidth > g.clientWidth + 1) { g.tabIndex = 0; g.setAttribute('role', 'region'); g.setAttribute('aria-label', g.closest('.lembar, .panel').querySelector('h3, summary span').textContent); }
      else ['tabindex', 'role', 'aria-label'].forEach(a => g.removeAttribute(a));
    });
    document.querySelectorAll('.gulir, .tahunan').forEach(tepi);
  }
  function rapikan() {
    const t = $('#tab'), b = t.querySelector('[aria-selected="true"]'), r = t.getBoundingClientRect(), a = b.getBoundingClientRect(), intip = 24;   // part of the next tab stays visible
    if (a.right > r.right) t.scrollLeft += a.right - r.right + intip; else if (a.left < r.left) t.scrollLeft -= r.left - a.left + intip;
    tepiTab(); tandaiGulir(); document.querySelectorAll('.geser').forEach(letakkan);
    document.querySelectorAll('.usia').forEach(u => {
      const k = u.getBoundingClientRect(), tepi = 6;   // the age line's own side margin
      u.querySelectorAll('span').forEach(s => { s.style.translate = ''; const x = s.getBoundingClientRect(), lebih = Math.max(0, x.right - k.right - tepi) - Math.max(0, k.left - tepi - x.left); if (lebih) s.style.translate = -lebih + 'px'; });
    });
  }
  function tampil() {
    const h = $('#hasil'), tampilan = lihat.tab === 'banding' ? `${lihat.tab} ${lihat.mode} ${lihat.sken}` : lihat.tab, pindah = tampilan !== tampilanLama, ingat = ingatPil(h), tetap = lihat.tab === 'banding' && tampilanLama.startsWith('banding'); daftarGrafik.length = 0;
    h.innerHTML = lihat.tab === 'banding' ? halBanding() : halSkenario(+lihat.tab); lanjutkanPil(h, ingat);
    h.setAttribute('aria-labelledby', 'tab-' + lihat.tab);
    daftarGrafik.forEach(gambar); if (pindah && tampilanLama) [...h.children].slice(tetap ? 1 : 0).forEach(e => e.animate({ opacity: [.35, 1] }, { duration: 150, easing: 'ease-out' })); hidupkan(tampilan);   // the first card stays: it holds the switch that was just moved
    document.querySelectorAll('#tab button').forEach(b => { const a = b.dataset.tab === lihat.tab; b.setAttribute('aria-selected', a); b.tabIndex = a ? 0 : -1; });
    document.querySelectorAll('#pilihmetode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.method === sah.method));
    $('#ketmetode').textContent = lihat.tab === 'banding' && lihat.mode === 'method' ? 'This view shows all three methods. The highlighted column is the selected method.' : KET[sah.method];
    document.querySelectorAll('fieldset').forEach(f => f.classList.toggle('aktif', !!f.dataset.sc && f.dataset.sc === lihat.tab));
    rapikan();
    $('#ringkas').textContent = `Ages ${sah.age_w}, ${sah.age_u}, ${sah.age_y}. Salary ${nf.format(sah.start_salary)}. ${sah.ILT_old}, salary growth ${pc(sah.g_old)}.`;
    $('#cetak').textContent = ISIAN.filter(g => !g[1] || g[1] === lihat.tab || lihat.tab === 'banding').map(g => `${g[0]}: ${g[2].map(f => `${kecil(f[1])} ${keTeks(f[0], sah[f[0]])}${f[2] === 'persen' ? '%' : ''}`).join(', ')}.`).join(' ');
    tulisPanel(); jadwalAlamat();
  }
  function kePilihan(sel) { tampil(); const b = $(sel); if (b) b.focus(); }

  // ---------------------------------------------------------------- side panels: worked steps, life table, sensitivity, saved cases
  /* They only read the results of engine.js; nothing here changes a figure. Ages and scenario follow the results beside them. */
  const LX = 100000, basisKini = baru => V.basis(baru ? sah.ILT_new : sah.ILT_old, baru ? sah.g_new : sah.g_old, sah.age_y, sah.mortality);   // D and N on 100,000 lives, as in the workbook
  const skKini = () => lihat.tab !== 'banding' ? +lihat.tab : lihat.mode === 'method' ? lihat.sken : 1;
  const jepit = (v, a, b) => Math.min(Math.max(v, a), b);
  const judulKini = () => `Scenario\u00a0${skKini()}: ${kecil(SKEN[skKini()])}, ${sah.method}.`;
  const aturGeser = (id, a, b, v) => { const g = $('#' + id); g.min = a; g.max = b; g.value = v; g.disabled = a === b; g.nextElementSibling.textContent = v; };
  /* Money needs no decimals once it is in the thousands; commutation figures always keep two. */
  const des = (v, d) => minus(new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
  const uang = v => Math.abs(v) < 0.005 ? '0' : Math.abs(v) >= 1000 ? n0(v) : String(+v.toFixed(2)).replace('-', '−');
  const T_ = s => s.replace(/,/g, '{,}').replace('−', '-'), uT = v => T_(uang(v)), kT = v => T_(des(v, 2)), aT = v => des(v, 4), fT = v => String(+v.toPrecision(8)), neg = v => uang(v).startsWith('−') ? `(${uT(v)})` : uT(v);
  const R = (n, x) => `\\mathrm{${n}}_{${x}}`, AS = x => `\\ddot a^{(s)}_{${x}}`, AY = y => `\\ddot a^{(12)}_{${y}}`, X = '\\times ';
  const urai = (kiri, ...k) => `\\begin{aligned}${kiri}&=${k.map((v, i) => (i ? `\\\\[${(v + k[i - 1]).includes('frac') ? '.8' : '.35'}em]&=` : '') + (i === k.length - 1 ? `\\mathbf{${v}}` : v)).join('')}\\end{aligned}`;

  /* The formulas of the Formulas panel at one age, filled in with the figures the engine used. */
  function langkahHitung(sc, me, x) {
    const { age_w: w, age_u: u, age_y: y, accrual: k, age_change: c } = sah, T = y - w, s = H.scenario[sc], z = s.method[me].rows, t = x - u, n = z.length - 1, q = z[t], l = z[t - 1], r = s.dasar[t], a = x - 1;
    const lama = basisKini(false), baru = basisKini(true), b = sc === 3 && x >= c ? baru : lama, bt = sc === 3 && x > c ? baru : lama;   // to value at age x; in force during the year before it
    const D = (v, e = b) => kT(e.D[v] * LX), N = v => kT(b.N[v] * LX), sk = Math.pow(1 + b.g, -u) * LX, Ds = v => kT(b.Ds[v] * sk), Ns = v => kT(b.Ns[v] * sk);
    const ay = b.anuitas(y), as = r.an, g1 = fT(1 + b.g), gt = fT(1 + bt.g), H_ = [], tambah = (judul, isi) => H_.push([judul, isi]);
    const anuitas = ['Monthly annuity at retirement', urai(AY(y), `\\frac{N_{${y}}}{D_{${y}}}-\\frac{11}{24}`, `\\frac{${N(y)}}{${D(y)}}-\\frac{11}{24}`, aT(ay))];

    if (t === n) {
      const S = s.dasar[n - 1].S, dini = sc === 4;
      tambah(dini ? `Early retirement at age ${x}` : 'Liability at retirement', [
        ['Benefit', urai(`B_{${x}}`, `k\\,${dini ? '(r-w)' : 'T'}\\,S_{${a}}`, `${fT(k)}${X}${dini ? x - w : T}${X}${uT(S)}`, uT(r.B))], anuitas,
        dini ? ['Liability', urai(R('AL', x), `B_{${x}}\\,${AY(y)}\\,\\frac{D_{${y}}}{D_{${x}}}`, `${uT(r.B)}${X}${aT(ay)}${X}\\frac{${D(y)}}{${D(x)}}`, uT(q.AL))]
          : ['AL', urai(R('AL', x), `B_{${x}}\\,${AY(y)}`, `${uT(r.B)}${X}${aT(ay)}`, uT(q.AL)), 'No NC is due once the participant has retired.'],
        ...(dini ? [['Gain', urai('\\text{Gain}', `\\mathrm{AL}^{\\text{expected}}_{${x}}-${R('AL', x)}`, `${uT(ambil(1, me, t, 'AL'))}-${uT(q.AL)}`, uT(ambil(1, me, t, 'AL') - q.AL)), 'The expected AL is the one in scenario 1 at this age.']] : [])]);
    } else {
      const kejut = sc === 2 && x >= sah.age_shock, ganti = sc === 3 && x > c, dari = ganti ? c : u;
      tambah('Benefit and present values', [
        ['Salary', t ? urai(`S_{${x}}`, `S_{${dari}}\\,(1+g)^{${x - dari}}${kejut ? '(1+\\text{shock})' : ''}`, `${uT(s.dasar[dari - u].S)}${X}${gt}^{${x - dari}}${kejut ? X + fT(1 + sah.shock_size) : ''}`, uT(r.S)) : urai(`S_{${x}}`, uT(r.S)), t ? '' : 'The salary you entered.'],
        ['Benefit', urai(`B_{${x}}`, `k\\,T\\,S_{${x}}\\,(1+g)^{${y - 1 - x}}`, `${fT(k)}${X}${T}${X}${uT(r.S)}${X}${g1}^{${y - 1 - x}}`, uT(r.B))], anuitas,
        ['PVFB', urai(R('PVFB', x), `B_{${x}}\\,${AY(y)}\\,\\frac{D_{${y}}}{D_{${x}}}`, `${uT(r.B)}${X}${aT(ay)}${X}\\frac{${D(y)}}{${D(x)}}`, uT(r.PVFB))],
        ...(me === 'PUC' ? [] : [['Salary annuity up to retirement', urai(AS(x), `\\frac{N^{(s)}_{${x}}-N^{(s)}_{${y}}}{D^{(s)}_{${x}}}`, `\\frac{${Ns(x)}-${Ns(y)}}{${Ds(x)}}`, aT(as))]])]);
      const ALsisa = ['AL', urai(R('AL', x), `${R('PVFB', x)}-${R('NC', x)}\\,${AS(x)}`, `${uT(r.PVFB)}-${uT(q.NC)}${X}${aT(as)}`, uT(q.AL))];
      const dNC = catatan => ['ΔNC', urai(`\\Delta${R('NC', x)}`, `${R('NC', x)}-${R('NC', a)}\\,${me === 'PUC' ? `\\frac{D_{${a}}}{D_{${x}}}` : '(1+g)'}`, `${uT(q.NC)}-${uT(l.NC)}${X}${me === 'PUC' ? `\\frac{${D(a, bt)}}{${D(x, bt)}}` : gt}`, uT(q.dNC)), catatan];
      const isi = [];
      if (me === 'PUC') {
        isi.push(['NC', urai(R('NC', x), `\\frac{${R('PVFB', x)}}{T}`, `\\frac{${uT(r.PVFB)}}{${T}}`, uT(q.NC))], ['AL', urai(R('AL', x), `${R('PVFB', x)}\\,\\frac{x-w}{T}`, `${uT(r.PVFB)}${X}\\frac{${x - w}}{${T}}`, uT(q.AL))]);
        if (t) isi.push(dNC());
      } else if (me === 'EAN') {
        isi.push(['NC', urai(R('NC', x), `${R('PVFB', x)}\\,\\frac{D^{(s)}_{${x}}}{N^{(s)}_{${w}}-N^{(s)}_{${y}}}`, `${uT(r.PVFB)}${X}\\frac{${Ds(x)}}{${Ns(w)}-${Ns(y)}}`, uT(q.NC))], ALsisa);
        if (t) isi.push(dNC());
      } else if (!t) {
        isi.push(['Initial NC', urai(R('NC', x), `\\frac{${R('PVFB', x)}}{${AS(x)}}`, `\\frac{${uT(r.PVFB)}}{${aT(as)}}`, uT(q.NC))], ['AL', urai(R('AL', x), uT(0)), 'Under ILP nothing has accrued when the plan starts.']);
      } else {
        /* At the change itself ILP starts over from plan start on the new assumptions, so last year's NC and AL are the recalculated ones. */
        const ulang = sc === 3 && x === c, B = v => k * T * s.dasar[v - u].S * Math.pow(1 + b.g, y - 1 - v); let nc = l.NC, al = l.AL, dB = r.dB;
        if (ulang) {
          nc = 0; al = 0;
          for (let v = u; v < x; v++) { const nl = v > u ? (B(v) - B(v - 1)) * ay * b.D[y] / b.D[v] / b.gaji(v) : 0; if (v > u) al = (al + nc) * b.D[v - 1] / b.D[v]; nc = v > u ? nc * (1 + b.g) + nl : B(v) * ay * b.D[y] / b.D[v] / b.gaji(v); }
          dB = B(x) - B(a); if (Math.abs(dB) < 1e-9 * Math.abs(r.B)) dB = 0;
        }
        const p1 = ulang ? "'" : '', RP = (nm, v) => `\\mathrm{${nm}}${p1}_{${v}}`, dn = dB * ay * b.D[y] / b.D[x] / as, nol = Math.abs(dn) < 0.005;
        isi.push(['Change in benefit', urai(`\\Delta B_{${x}}`, `B_{${x}}-B${p1}_{${a}}`, `${uT(r.B)}-${uT(r.B - dB)}`, uT(dB)), ulang ? `The mark ′ means recalculated from plan start on the new assumptions. NC and AL at age ${a} become ${uang(nc)} and ${uang(al)}.` : nol ? 'Salary grew as assumed, so the projected benefit is the same.' : '']);
        isi.push([ulang ? 'NC for the change in benefit' : 'ΔNC', nol ? urai(`\\Delta${RP('NC', x)}`, uT(0)) : urai(`\\Delta${RP('NC', x)}`, `\\frac{\\Delta B_{${x}}\\,${AY(y)}\\,D_{${y}}}{${AS(x)}\\,D_{${x}}}`, `\\frac{${neg(dB)}${X}${aT(ay)}${X}${D(y)}}{${aT(as)}${X}${D(x)}}`, uT(dn))]);
        isi.push(['NC', urai(R('NC', x), `${RP('NC', a)}(1+g)+\\Delta${RP('NC', x)}`, `${uT(nc)}${X}${g1}+${neg(dn)}`, uT(q.NC))]);
        isi.push(['AL', urai(R('AL', x), `(${RP('AL', a)}+${RP('NC', a)})\\,\\frac{D_{${a}}}{D_{${x}}}`, `(${uT(al)}+${uT(nc)})${X}\\frac{${D(a)}}{${D(x)}}`, uT(q.AL))]);
        if (ulang) isi.push(dNC('Compared with the NC of last year on the old assumptions, as in the results.'));
      }
      tambah(NAMA[me], isi);
    }
    const ual = ['UAL', urai(R('UAL', x), `${R('AL', x)}-F_{${x}}`, `${uT(q.AL)}-${uT(q.F)}`, uT(q.UAL))];
    tambah('Fund and UAL', t ? [['Fund', urai(`F_{${x}}`, `(F_{${a}}+${R('NC', a)}+P_{${a}})(1+i)`, `(${uT(l.F)}+${uT(l.NC)}+${uT(l.SC)})${X}${fT(1 + bt.i)}`, uT(q.F)), l.SC ? '' : `No UAL payment was due at age ${a}.`], ual]
      : [['Fund', urai(`F_{${x}}`, uT(q.F)), 'The initial fund you entered.'], ual, ...(q.SC ? [['UAL payment', urai('P', `\\frac{${R('UAL', x)}}{\\ddot a_{\\angl{${sah.amort_years}}}}`, `\\frac{${uT(q.UAL)}}{${aT(H.annAmort)}}`, uT(q.SC)), `Paid each year from age ${u} to ${u + sah.amort_years - 1}.`]] : [])]);
    return H_;
  }
  /* A formula with very long figures is set smaller, then scrolls. */
  const paskan = w => w.querySelectorAll('.katex-display').forEach(e => { const k = e.firstElementChild; k.style.fontSize = ''; const q = e.clientWidth / e.scrollWidth; if (q < 1) k.style.fontSize = Math.max(11.5, parseFloat(getComputedStyle(k).fontSize) * q * .985) + 'px'; });
  function tulisLangkah() {
    if (!$('#langkah').open) return;
    const sc = skKini(), akhir = H.scenario[sc].end, x = Math.min(lihat.usia, akhir), baru = sc === 3 && x >= sah.age_change;
    aturGeser('usialangkah', sah.age_u, akhir, x);
    $('#ketlangkah').textContent = `${judulKini()} Valued on ${baru ? sah.ILT_new : sah.ILT_old} with ${pc(baru ? sah.g_new : sah.g_old)} salary growth.${lihat.tab === 'banding' ? ' For another scenario, open its tab.' : ''}`;
    muatMesin().then(K => { $('#isilangkah').innerHTML = kartuRumus(K, langkahHitung(skKini(), sah.method, Math.min(lihat.usia, H.scenario[skKini()].end))) + '<p class="petunjuk">Figures are shown rounded; the results use the unrounded ones. D and N are in the Life table panel.</p>'; paskan($('#isilangkah')); document.fonts.ready.then(() => paskan($('#isilangkah'))); })
      .catch(() => { $('#isilangkah').innerHTML = '<p class="petunjuk">Unable to load the formulas. Check your connection, then close and open this panel.</p>'; });
  }

  let tabelPilih = 0, kolomPilih = 'biasa', semuaUsia = false, tabelLama = '';
  /* The tables in use come first, with their salary growth; a table that is not in use is still listed. */
  function pilihanTabel() {
    const o = [[sah.ILT_old, sah.g_old, false], [sah.ILT_new, sah.g_new, true]].filter((q, i, s) => !i || q[0] !== s[0][0] || q[1] !== s[0][1]);
    TABEL.forEach(n => { if (!o.some(q => q[0] === n)) o.push([n, sah.g_old, false]); });
    return o.sort((a, b) => TABEL.indexOf(a[0]) - TABEL.indexOf(b[0]) || a[1] - b[1]);
  }
  const tandaiPilih = (w, cocok) => { w.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', cocok(b))); if (w.offsetWidth) letakkan(w); };
  function tulisTabel() {
    if (!$('#mortalita').open) return;
    const o = pilihanTabel(), kunci = JSON.stringify(o), w = $('#pilihtabel'), { age_w: a, age_u: u, age_y: y } = sah;
    if (kunci !== tabelLama) { const awal = !tabelLama; tabelLama = kunci; tabelPilih = Math.max(0, awal ? o.findIndex(q => q[0] === sah.ILT_old && q[1] === sah.g_old) : Math.min(tabelPilih, o.length - 1)); w.innerHTML = o.map((q, i) => `<button type="button" data-tabel="${i}">${q[0]}<small>${pc(q[1])} growth</small></button>`).join('') + PIL; w.classList.remove('siap'); }
    tandaiPilih(w, b => +b.dataset.tabel === tabelPilih); tandaiPilih($('#pilihkolom'), b => b.dataset.kolom === kolomPilih);
    const [nama, g] = o[tabelPilih], b = V.basis(nama, g, y, sah.mortality), sk = Math.pow(1 + g, -u) * LX, tetap = x => sah.mortality === 'No' && x < y, kj = KEJ()[skKini()];
    const penting = [[a, 'hired'], [u, 'plan start'], ...(kj ? [[kj.usia, kecil(kj.nama)]] : []), [y, 'normal retirement']], ada = new Set(penting.map(q => q[0]));
    const kol = kolomPilih === 'biasa' ? [['q<sub>x</sub>', x => tetap(x) ? '0' : des(V.QX[x], 6)], ['l<sub>x</sub>', x => nf.format(b.D[x] * Math.pow(1 + b.i, x) * LX)], ['D<sub>x</sub>', x => des(b.D[x] * LX, 2)], ['N<sub>x</sub>', x => des(b.N[x] * LX, 2)]]
      : [['s<sub>x</sub>', x => des(Math.pow(1 + g, x - u), 4)], ['D<sub>x</sub><sup>(s)</sup>', x => des(b.Ds[x] * sk, 2)], ['N<sub>x</sub><sup>(s)</sup>', x => des(b.Ns[x] * sk, 2)]];
    const dari = semuaUsia ? 0 : a, sampai = semuaUsia ? V.QX.length - 1 : y; let baris = '';
    for (let x = dari; x <= sampai; x++) baris += `<tr${ada.has(x) ? ' class="penting"' : ''}><th scope="row">${x}</th>${kol.map(k => `<td>${k[1](x)}</td>`).join('')}</tr>`;
    $('#isitabel').innerHTML = `<p class="petunjuk"><i class="tanda" aria-hidden="true"></i>Highlighted: ${penting.sort((p1, p2) => p1[0] - p2[0]).map(q => `${q[0]} ${q[1]}`).join(', ')}.</p><div class="gulir"><table class="hidup"><thead><tr><th scope="col">x</th>${kol.map(k => `<th scope="col">${k[0]}</th>`).join('')}</tr></thead><tbody>${baris}</tbody></table></div>
      <p class="petunjuk">${kolomPilih === 'biasa' ? `Interest ${pc(b.i)}. ` : `Salary growth ${pc(g)}, with s = 1 at age ${u}. `}l starts at 100,000.${sah.mortality === 'No' ? ` Mortality before age ${y} is off, so q is 0 until then.` : ''}</p>`;
    $('#semuausia').textContent = semuaUsia ? `Show ages ${a} to ${y}` : 'Show ages 0 to 100';
  }

  let ukuran = 'AL';
  const UKURAN = { AL: 'Accrued liability', NC: 'Normal cost', UAL: 'Unfunded AL' };
  function tulisPeka() {
    if (!$('#kepekaan').open) return;
    const sc = skKini(), me = sah.method, u = sah.age_u, y = sah.age_y, maks = Math.min(H.scenario[sc].end - 1, y - 2), x = jepit(lihat.usia, u, maks), kini = H.scenario[sc].method[me].rows[x - u][ukuran];
    aturGeser('usiapeka', u, maks, x); tandaiPilih($('#pilihukuran'), b => b.dataset.ukuran === ukuran);
    const g2 = sc === 3, baru = g2 && x >= sah.age_change, kT2 = baru ? 'ILT_new' : 'ILT_old', lain = TABEL.find(n => n !== sah[kT2]), geserG = d => ({ g_old: +(sah.g_old + d).toFixed(10), g_new: +(sah.g_new + d).toFixed(10) }), titik = d => `${d < 0 ? '−' : '+'}1 point`;
    const kel = [
      ['Salary growth', g2 ? `now ${pc(sah.g_old)}, then ${pc(sah.g_new)}` : `now ${pc(sah.g_old)}`, [-.01, .01].map(d => [g2 ? titik(d) : pc(sah.g_old + d), geserG(d)])],
      ['Normal retirement age', `now ${y}`, [-1, 1].map(d => [`Age ${y + d}`, { age_y: y + d }])],
      [baru ? 'New mortality table and interest' : 'Mortality table and interest', `now ${sah[kT2]}`, [[lain, { [kT2]: lain }]]],
      ['Mortality before retirement', `now ${kecil(sah.mortality)}`, [sah.mortality === 'Yes' ? ['No', { mortality: 'No' }] : ['Yes', { mortality: 'Yes' }]]]];
    /* Inputs of the other scenarios do not affect this figure, so they must not put a change outside the limits either. */
    const bebas = { ...(sc !== 2 && { age_shock: u + 1 }), ...(sc !== 3 && { age_change: u + 1, g_new: sah.g_new }), ...(sc !== 4 && { age_early: u + 1 }) };
    kel.forEach(k => k[2].forEach(b => { const z = { ...sah, ...b[1], ...bebas }; b[2] = Object.keys(V.periksa(z)).length ? null : V.valuasi(z).scenario[sc].method[me].rows[x - u][ukuran] - kini; }));
    const maksD = Math.max(2 * ambang(), ...kel.flatMap(k => k[2].map(b => Math.abs(b[2] ?? 0))));
    const beda = d => d === null ? 'outside the input limits' : Math.abs(d) < ambang() ? 'no change' : `${d > 0 ? '+' : ''}${n0(d)}${Math.abs(kini) >= ambang() ? ` <small>${d > 0 ? '+' : ''}${des(d / Math.abs(kini) * 100, 1)}%</small>` : ''}`;
    $('#ketpeka').textContent = `${judulKini()} One input changes at a time; the rest stay as they are.`;
    $('#isipeka').innerHTML = `<section class="dasar"><p>${UKURAN[ukuran]} at age ${x}</p><p class="angka-besar" style="--n:${Math.max(9, n0(kini).length)}">${n0(kini)}</p></section>${kel.map(([n, ket, b]) => `<section><h3>${n} <small>${ket}</small></h3><ul class="peka">${b.map(([l, , d]) => { const q = (d ?? 0) / maksD * 50; return `<li><span>${l}</span><b${d === null || Math.abs(d) < ambang() ? ' class="diam"' : ''}>${beda(d)}</b><i class="jalur" aria-hidden="true"><i style="left:${q < 0 ? 50 + q : 50}%;width:${Math.abs(q)}%"></i></i></li>`; }).join('')}</ul></section>`).join('')}<p class="petunjuk">Bars to the right mean a higher figure, to the left a lower one.</p>`;
  }

  const KUNCI = 'pension-cases';
  let terhapus = null;
  const bacaKasus = () => { try { const d = JSON.parse(localStorage.getItem(KUNCI)); return Array.isArray(d) ? d.filter(k => k && typeof k.nama === 'string' && k.isi && typeof k.isi === 'object') : []; } catch { return []; } };
  const tulisKasus = d => { try { localStorage.setItem(KUNCI, JSON.stringify(d)); return true; } catch { kabar('Unable to save: this browser blocks storage for this page. Copy link keeps your inputs instead.', true); return false; } };
  const isiKasus = k => { const z = { ...V.BAWAAN }; for (const n in z) if (typeof k.isi[n] === typeof z[n]) z[n] = k.isi[n]; return z; };
  const samaKini = z => Object.keys(z).every(k => z[k] === sah[k]);
  function ketKasus(z) {
    const b = ISIAN.flatMap(g => g[2]).filter(f => z[f[0]] !== V.BAWAAN[f[0]]).map(f => `${kecil(f[1])} ${keTeks(f[0], z[f[0]])}${f[2] === 'persen' ? '%' : ''}`);
    return `${z.method}, ${b.length ? b.slice(0, 3).join('; ') + (b.length > 3 ? `; and ${b.length - 3} more` : '') : 'default inputs'}.`;
  }
  function tulisSimpanan() {
    if (!$('#simpanan').open) return;
    const d = bacaKasus();
    $('#daftarkasus').innerHTML = (terhapus ? `<p class="urung"><span>“${aman(terhapus.k.nama)}” is deleted.</span><button type="button" class="tombol" data-urung>Undo</button></p>` : '')
      + (d.length ? `<ul>${d.map((k, i) => { const z = isiKasus(k), kini = samaKini(z); return `<li${kini ? ' aria-current="true"' : ''}><p><b>${aman(k.nama)}</b>${kini ? '<span class="kini">Current</span>' : ''}</p><p class="petunjuk">${aman(ketKasus(z))}</p><div><button type="button" class="tombol" data-buka="${i}" aria-label="Open ${aman(k.nama)}">Open</button><button type="button" class="tombol" data-hapus="${i}" aria-label="Delete ${aman(k.nama)}">Delete</button></div></li>`; }).join('')}</ul>`
        : terhapus ? '' : '<p class="petunjuk kosongkasus">No saved cases yet. Set the inputs you want, give them a name and save.</p>');
  }
  function simpanKasus() {
    const i = $('#namakasus'), nama = i.value.trim().replace(/\s+/g, ' '), d = bacaKasus();
    const salah = !nama ? 'Enter a name for this case.' : d.some(k => k.nama.toLowerCase() === nama.toLowerCase()) ? 'Another case has this name. Enter a different one.' : Object.keys(V.periksa(p)).length ? 'Fix the inputs marked in Edit inputs first, then save.' : '';
    const g = $('#galatkasus'); g.hidden = !salah; g.textContent = salah; i.closest('.baris').classList.toggle('salah', !!salah);
    if (salah) { i.setAttribute('aria-invalid', 'true'); i.focus(); return; }
    i.removeAttribute('aria-invalid');
    if (!tulisKasus([{ nama, isi: Object.fromEntries(Object.keys(V.BAWAAN).map(k => [k, sah[k]])) }, ...d])) return;
    terhapus = null; i.value = ''; tulisSimpanan(); kabar(`“${nama}” is saved in this browser.`);
  }
  function bukaKasus(i) {
    const k = bacaKasus()[i]; if (!k) return tulisSimpanan();
    const z = isiKasus(k); if (Object.keys(V.periksa(z)).length) { kabar(`“${k.nama}” has values out of range, so it cannot be opened.`, true); return; }
    if (samaKini(z) && !Object.keys(V.periksa(p)).length) { kabar(`“${k.nama}” is already open.`); return; }
    tulisAlamat(); try { history.pushState(null, '', location.href); } catch { /* Back will not return to the earlier inputs */ }
    p = { ...z }; isiNilai(); tandaiUlang(null); hitung(); tulisAlamat();
    kabar(`“${k.nama}” is open. The browser’s Back button returns to your earlier inputs.`); $(`[data-buka="${i}"]`)?.focus({ preventScroll: true });
  }
  function tulisPanel() { tulisRumus(); tulisLangkah(); tulisTabel(); tulisPeka(); tulisSimpanan(); }
  /* The chosen age is shared by the comparison table, the worked steps and the sensitivity panel. */
  function ubahUsia(v) {
    v = lihat.usia = jepit(v || 0, sah.age_u, sah.age_y);
    if ($('#geserusia')) {
      $('#geserusia').value = v; $('#usiakini').textContent = v;
      const simpan = daftarGrafik.slice(), bantu = document.createElement('div'); bantu.innerHTML = halBanding();   // only the age table is replaced
      daftarGrafik.length = 0; daftarGrafik.push(...simpan); $('#diusia').innerHTML = bantu.querySelector('#diusia').innerHTML; tandaiGulir();
    }
    tulisLangkah(); tulisPeka(); jadwalAlamat();
  }

  // ---------------------------------------------------------------- start
  $('#pilihmetode').innerHTML = V.METODE.map(m => `<button type="button" data-method="${m}" title="${NAMA[m]}">${m}</button>`).join('') + PIL;
  $('#tab').innerHTML = TAB.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" data-tab="${k}" aria-controls="hasil">${l}</button>`).join('') + PIL;
  buatIsian(); dariHash(); isiNilai();

  $('#input').addEventListener('input', e => { const k = e.target.name; if (k in p) { p[k] = dariTeks(k, e.target.value); tandaiUlang(null); hitung(); } });
  $('#input').addEventListener('focusout', e => { const k = e.target.name; if (k in p && !Number.isNaN(p[k])) e.target.value = keTeks(k, p[k]); });
  $('#input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); }
    const d = { ArrowUp: 1, ArrowDown: -1 }[e.key], k = e.target.name; if (d && e.target.tagName === 'INPUT' && JENIS[k] !== 'uang') { e.preventDefault(); geser(k, d); }
  });
  $('#input').addEventListener('click', e => { const b = e.target.closest('[data-geser]'); if (b) geser(b.dataset.k, +b.dataset.geser); });
  $('#input').addEventListener('submit', e => e.preventDefault());
  /* After a reset the same button brings the reader's inputs back, until the next edit. */
  let sebelum = null;
  const tandaiUlang = v => { sebelum = v; $('#ulang').textContent = v ? 'Undo reset' : 'Reset to defaults'; };
  $('#ulang').addEventListener('click', () => {
    const lama = Object.fromEntries(Object.keys(p).map(k => [k, Number.isNaN(p[k]) ? sah[k] : p[k]])), kembali = sebelum;
    p = { ...(kembali || V.BAWAAN), method: p.method }; isiNilai(); hitung();
    tandaiUlang(!kembali && Object.keys(JENIS).some(k => lama[k] !== V.BAWAAN[k]) ? lama : null);
    kabar(kembali ? 'Your inputs are restored.' : sebelum ? 'Inputs are back to their defaults. Undo reset brings yours back.' : 'Inputs are at their defaults.');
  });
  $('#pilihmetode').addEventListener('click', e => { const m = e.target.dataset.method; if (m) { p.method = m; sah.method = m; tampil(); } });
  $('#tab').addEventListener('click', e => { const k = e.target.dataset.tab; if (k) { lihat.tab = k; tampil(); } });
  $('#tab').addEventListener('scroll', tepiTab, { passive: true });
  $('#tab').addEventListener('keydown', e => {
    const i = TAB.findIndex(t => t[0] === lihat.tab), j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TAB.length - 1 }[e.key];
    if (j !== undefined) { e.preventDefault(); lihat.tab = TAB[(j + TAB.length) % TAB.length][0]; kePilihan('#tab-' + lihat.tab); }
  });
  $('#hasil').addEventListener('click', e => {
    const d = e.target.dataset;
    if (d.mode) { lihat.mode = d.mode; kePilihan(`[data-mode=${d.mode}]`); }
    if (d.sken) { lihat.sken = +d.sken; kePilihan(`[data-sken="${d.sken}"]`); }
  });
  $('#hasil').addEventListener('input', e => {
    if (e.target.id !== 'geserusia') return;
    ubahUsia(+e.target.value);
  });
  $('#salin').addEventListener('click', async () => {
    tulisAlamat();
    const salah = Object.keys(V.periksa(p)).length;
    try { await navigator.clipboard.writeText(location.href); kabar(salah ? 'Link copied with your last valid inputs. Fix the marked inputs to include them.' : 'Link copied. It includes your inputs.'); }
    catch { window.prompt('Copy this link:', location.href); }
  });
  /* Theme: dark unless the reader picked light here before. */
  const akar = document.documentElement;
  function tandaiTema() {
    const terang = akar.dataset.tema === 'terang', t = `Switch to ${terang ? 'dark' : 'light'} theme`, b = $('#tema');
    b.title = t; b.setAttribute('aria-label', t); $('meta[name=theme-color]').content = terang ? '#c6d7fc' : '#131418';
  }
  $('#tema').addEventListener('click', () => {
    const terang = akar.dataset.tema !== 'terang';
    const pasang = () => {
      akar.classList.add('ganti'); if (terang) akar.dataset.tema = 'terang'; else delete akar.dataset.tema; tandaiTema();
      void document.body.offsetHeight; requestAnimationFrame(() => requestAnimationFrame(() => akar.classList.remove('ganti')));
    };
    try { localStorage.setItem('pension-theme', terang ? 'light' : 'dark'); } catch { /* not remembered, still applied */ }
    if (document.startViewTransition && !tenang.matches && !document.hidden) document.startViewTransition(pasang); else pasang();
  });
  tandaiTema(); pasangGeser();
  addEventListener('load', () => ['light', 'dark'].forEach(t => { new Image().src = `prism-${t}.webp`; }));   // the other theme's picture is ready before the first switch
  $('.lompat').addEventListener('click', e => { e.preventDefault(); $('#hasil').focus({ preventScroll: true }); $('.method').scrollIntoView(); });   // the address holds the inputs, so it must not change
  /* Side panels. Beside the results one bar holds all their icons: upright when no panel is open, and as a switch in the header of the open one. On a phone they are folding cards. */
  const panel = [...document.querySelectorAll('.panel')], pilihPanel = $('#pilihpanel'), samping = $('aside');
  function tandaiPanel() {
    const buka = panel.find(d => d.open), baru = !pilihPanel.offsetWidth || !terpilih(pilihPanel);
    pilihPanel.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!buka && b.dataset.panel === buka.id));
    pilihPanel.parentElement.classList.toggle('kaca', !buka);
    if (baru) pilihPanel.classList.remove('siap');   // nothing was chosen, so the pill appears in place
    if (pilihPanel.offsetWidth) letakkan(pilihPanel);
    if (buka) $('#judulpanel').textContent = buka.querySelector('summary span').textContent;
    tulisPanel();
  }
  panel.forEach(d => {
    d.addEventListener('toggle', () => { d.querySelectorAll('.geser').forEach(w => w.classList.remove('siap')); tandaiPanel(); });
  });
  /* Opening and folding: the layout changes once, then one glass surface grows from the capsule into the panel or shrinks back. The panel is clipped to that surface, the results keep to its edge, and the six icons travel with it, all on one curve. A click halfway takes over from what is visible. */
  const alas = $('.alas'), ukurSamping = () => samping.style.setProperty('--tinggi', samping.offsetHeight + 'px');
  const tandaiLekat = () => $('.saklar').classList.toggle('lekat', !sempit.matches && $('.saklar').getBoundingClientRect().top - samping.getBoundingClientRect().top > 1 && !!panel.find(d => d.open));
  addEventListener('scroll', tandaiLekat, { passive: true });
  let gerak = [];
  function luncurkan(ubah) {
    if (sempit.matches || document.hidden) return ubah();
    const kotak = e => e.getBoundingClientRect(), ikon = [...pilihPanel.querySelectorAll('button')], isi = $('main'), dulu = panel.find(d => d.open);
    const a = { alas: kotak(alas), isi: kotak(isi).left, ikon: ikon.map(kotak), panel: dulu && kotak(dulu).top }; gerak.forEach(g => g.cancel()); gerak = [];
    ubah(); ukurSamping(); tandaiLekat();
    const kini = panel.find(d => d.open), lipat = !dulu !== !kini, waktu = { duration: !lipat ? 280 : kini ? 460 : 340, easing: 'cubic-bezier(.32, .72, 0, 1)' };
    const main = (e, k, o) => gerak.push(e.animate(k, { ...waktu, ...o })), pudar = (e, o) => main(e, { opacity: [0, 1] }, { duration: 160, easing: 'ease-out', fill: 'backwards', ...o });
    if (lipat) { lebar = $('#hasil').clientWidth; document.querySelectorAll('main .geser').forEach(w => w.classList.remove('siap')); daftarGrafik.forEach(gambar); rapikan(); }   // the results are redrawn once, at their final width
    if (kini && kini !== dulu) pudar(kini, { delay: lipat ? 190 : 0, duration: lipat ? 240 : 160 });   // the icons pass first, then the contents appear
    if (kini && lipat) [$('#judulpanel'), $('#lipat'), pilihPanel.querySelector('.pil')].forEach(e => pudar(e, { delay: 190 }));
    if (tenang.matches) return;
    /* Nothing below the window's edge is seen, so the surface need not travel there: the visible part keeps an even pace. */
    const batas = r => ({ left: r.left, right: r.right, top: Math.max(r.top, -40), bottom: Math.min(r.bottom, innerHeight + 40) }), A = batas(a.alas), B = batas(kotak(alas)), O = kotak(samping);
    const rupa = r => ({ left: r.left - O.left + 'px', top: r.top - O.top + 'px', width: r.right - r.left + 'px', height: r.bottom - r.top + 'px', right: 'auto', bottom: 'auto' });
    main(alas, [rupa(A), rupa(B)]);
    const isiPanel = kini || dulu, P = kotak(isiPanel), turun = kini ? 0 : a.panel - P.top;
    const bilah = kini && $('.saklar').matches('.lekat') ? kotak($('.saklar')).bottom : -1e4;   // a panel scrolled past its bar stays below it
    const celah = r => `inset(${Math.max(r.top, bilah) - P.top - turun}px ${P.right - r.right}px ${P.bottom + turun - r.bottom}px ${r.left - P.left}px round 24px)`;
    main(isiPanel, { clipPath: [celah(A), celah(B)], translate: [`0 ${turun}px`, `0 ${turun}px`] });
    if (!lipat) return;
    if (kini) { ['::before', '::after'].forEach(s => pudar($('.saklar'), { pseudoElement: s, delay: 300 })); main(pilihPanel, { backgroundColor: ['transparent', getComputedStyle(pilihPanel).backgroundColor], borderColor: ['transparent', getComputedStyle(pilihPanel).borderColor], boxShadow: ['none', getComputedStyle(pilihPanel).boxShadow] }, { delay: 220, duration: 200, easing: 'ease-out', fill: 'backwards' }); }
    const b = ikon.map(kotak), geser = (e, x, y) => main(e, { translate: [`${x}px ${y}px`, '0px 0px'] });
    geser(isi, a.isi - kotak(isi).left, 0); ikon.forEach((e, i) => geser(e, a.ikon[i].left + a.ikon[i].width / 2 - b[i].left - b[i].width / 2, a.ikon[i].top + a.ikon[i].height / 2 - b[i].top - b[i].height / 2));
  }
  pilihPanel.addEventListener('click', e => { const b = e.target.closest('[data-panel]'); if (b) luncurkan(() => { $('#' + b.dataset.panel).open = true; tandaiPanel(); }); });
  $('#lipat').addEventListener('click', () => { const d = panel.find(x => x.open); if (!d) return; luncurkan(() => { d.open = false; tandaiPanel(); }); pilihPanel.querySelector(`[data-panel=${d.id}]`).focus({ preventScroll: true }); });
  /* Tabbing back up a tall panel: while it holds at its lower edge the browser cannot scroll the field out from under the switch, so go to where it is in view. */
  samping.addEventListener('keyup', e => {
    if (e.key !== 'Tab' || sempit.matches || !e.target.closest('.panel')) return;
    const y = e.target.getBoundingClientRect().top, batas = $('.saklar').getBoundingClientRect().bottom + 12;
    if (y < batas) scrollTo(0, Math.max(0, $('.tata').getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(samping).marginTop) + y - samping.getBoundingClientRect().top - batas));
  });
  pilihPanel.querySelectorAll('button').forEach(b => { b.title = b.textContent; });
  ['#usialangkah', '#usiapeka'].forEach(s => $(s).addEventListener('input', e => ubahUsia(+e.target.value)));
  $('#pilihtabel').addEventListener('click', e => { const b = e.target.closest('[data-tabel]'); if (b) { tabelPilih = +b.dataset.tabel; tulisTabel(); } });
  $('#pilihkolom').addEventListener('click', e => { const k = e.target.dataset.kolom; if (k) { kolomPilih = k; tulisTabel(); } });
  $('#semuausia').addEventListener('click', () => { semuaUsia = !semuaUsia; tulisTabel(); });
  $('#pilihukuran').addEventListener('click', e => { const u = e.target.dataset.ukuran; if (u) { ukuran = u; tulisPeka(); } });
  $('#simpankasus').addEventListener('submit', e => { e.preventDefault(); simpanKasus(); });
  $('#daftarkasus').addEventListener('click', e => {
    const d = e.target.dataset, k = bacaKasus();
    if (d.buka) bukaKasus(+d.buka);
    else if (d.hapus && k[d.hapus]) { const x = { i: +d.hapus, k: k[d.hapus] }; k.splice(x.i, 1); if (tulisKasus(k)) { terhapus = x; tulisSimpanan(); $('[data-urung]').focus({ preventScroll: true }); } }
    else if ('urung' in d && terhapus) { const { i, k: x } = terhapus; k.splice(i, 0, x); if (tulisKasus(k)) { terhapus = null; tulisSimpanan(); $(`[data-buka="${Math.min(i, k.length - 1)}"]`).focus({ preventScroll: true }); } }
  });
  window.addEventListener('storage', e => { if (e.key === KUNCI) { terhapus = null; tulisSimpanan(); } });
  /* The workbook is filled in here and saved as a file, so the browser has no address it could open in an online viewer. */
  $('#unduh').addEventListener('click', async e => {
    const b = e.currentTarget; if (b.getAttribute('aria-disabled')) return;
    if (Object.keys(V.periksa(p)).length) { kabar('Fix the marked inputs first. The workbook uses the inputs on this page.', true); return; }
    b.setAttribute('aria-disabled', 'true');
    try {
      const r = await fetch('multi-method-valuation.xlsx'); if (!r.ok) throw new Error(r.status);
      const a = document.createElement('a'); a.href = URL.createObjectURL(await Excel.buat(await r.arrayBuffer(), { ...sah }, { sken: skKini(), usia: lihat.usia }));
      a.download = 'pension-valuation.xlsx'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      kabar('Workbook downloaded with your inputs.');
    } catch (g) { console.error(g); kabar('Unable to create the workbook. Check your connection and try again, or use an up-to-date browser.', true); }
    b.removeAttribute('aria-disabled');
  });
  window.addEventListener('hashchange', () => { clearTimeout(tundaAlamat); dariHash(); isiNilai(); tandaiUlang(null); hitung(); });
  /* The results change width with the window and when the side panel is folded. */
  let lebar = 0, tunda;
  new ResizeObserver(() => { const w = $('#hasil').clientWidth, awal = !lebar; if (w === lebar) return; lebar = w; document.querySelectorAll('.geser').forEach(letakkan); clearTimeout(tunda); if (!awal) tunda = setTimeout(() => { daftarGrafik.forEach(gambar); rapikan(); }, 120); }).observe($('#hasil'));
  $('#hasil').addEventListener('scroll', e => { if (e.target.matches('.gulir, .tahunan')) tepi(e.target); }, { capture: true, passive: true });
  let samping0 = 'panel';   // what stood beside the results when the window last was wide; empty when folded
  const sempit = matchMedia('(max-width: 900px)'), aturPanel = pindah => {
    const buka = panel.filter(d => d.open).map(d => d.id);
    if (pindah && sempit.matches) samping0 = buka[0] || '';
    /* Turning a tablet keeps the panel being read. The inputs are the default on a wide screen only: on a phone they would push the results away. */
    const mau = sempit.matches ? (pindah && samping0 !== 'panel' ? samping0 : '') : pindah ? buka.at(-1) || samping0 : 'panel';
    panel.forEach(d => { if (sempit.matches) d.removeAttribute('name'); else d.setAttribute('name', 'samping'); });   // side by side with the results there is room for one panel at a time
    panel.forEach(d => { d.open = d.id === mau; }); tandaiPanel();
  };
  sempit.addEventListener('change', aturPanel); aturPanel();
  /* The panel is taller than most windows: the aside sticks by its lower edge, so it needs its own height. */
  let lebarSamping = 0;
  new ResizeObserver(() => { ukurSamping(); tandaiLekat(); if (samping.offsetWidth !== lebarSamping) { lebarSamping = samping.offsetWidth; paskan($('#isilangkah')); } }).observe(samping);
  hitung();
})();
