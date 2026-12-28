/* Builds the Excel download in the browser: the workbook template with the reader's own inputs.
   Every formula stays live. Its stored result is worked out again here too, because Excel's Protected View
   and most previews show stored results and do not calculate. */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- zip
  const alir = async (data, aliran) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(aliran)).arrayBuffer());
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };

  async function buka(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), isi = new Map();
    let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not a workbook');
    for (let n = v.getUint16(e + 10, true), q = v.getUint32(e + 16, true); n--;) {
      const cara = v.getUint16(q + 10, true), besar = v.getUint32(q + 20, true), pn = v.getUint16(q + 28, true), lok = v.getUint32(q + 42, true);
      const nama = new TextDecoder().decode(u.subarray(q + 46, q + 46 + pn)), awal = lok + 30 + v.getUint16(lok + 26, true) + v.getUint16(lok + 28, true);
      const d = u.subarray(awal, awal + besar);
      isi.set(nama, cara ? await alir(d, new DecompressionStream('deflate-raw')) : d);
      q += 46 + pn + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
    }
    return isi;
  }

  async function tutup(isi) {
    const bagian = [], pusat = [], kini = new Date();
    const jam = kini.getHours() << 11 | kini.getMinutes() << 5 | kini.getSeconds() >> 1, tgl = kini.getFullYear() - 1980 << 9 | kini.getMonth() + 1 << 5 | kini.getDate();
    let letak = 0, besarPusat = 0;
    for (const [nama, d] of isi) {
      const n = new TextEncoder().encode(nama), z = await alir(d, new CompressionStream('deflate-raw')), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      const umum = (w, o) => { [20, 0x800, 8, jam, tgl].forEach((x, i) => w.setUint16(o + 2 * i, x, true)); w.setUint32(o + 10, crc32(d), true); w.setUint32(o + 14, z.length, true); w.setUint32(o + 18, d.length, true); w.setUint16(o + 22, n.length, true); };
      h.setUint32(0, 0x04034b50, true); umum(h, 4);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); umum(c, 6); c.setUint32(42, letak, true);
      bagian.push(h.buffer, n, z); pusat.push(c.buffer, n); letak += 30 + n.length + z.length; besarPusat += 46 + n.length;
    }
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, isi.size, true); e.setUint16(10, isi.size, true); e.setUint32(12, besarPusat, true); e.setUint32(16, letak, true);
    return new Blob([...bagian, ...pusat, e.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------------------------------------------------------------- formulas
  const lepas = s => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, k) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[k] || String.fromCodePoint(/^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1)));
  const kunci = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const kolom = h => { let n = 0; for (const c of h) n = n * 26 + c.charCodeAt(0) - 64; return n; };

  class Galat extends Error { constructor(k) { super(k); this.kode = k; } }
  const gagal = k => { throw new Galat(k); };
  class Rentang { constructor(S, r1, c1, r2, c2) { Object.assign(this, { S, r1, c1, r2, c2 }); } }

  function angkaTeks(v) { return String(+v.toPrecision(15)).replace('e', 'E'); }
  const kaliSepuluh = (x, d) => { const [m, e = 0] = String(x).split('e'); return +(m + 'e' + (+e + d)); };
  function bulat(x, d) { const a = +Math.abs(x).toPrecision(15); return Math.sign(x) * kaliSepuluh(Math.round(kaliSepuluh(a, d)), -d) || 0; }
  /* Excel treats a difference that is only rounding noise as zero. */
  const jumlah = (a, b) => { const h = a + b; return h && Math.abs(h) < Math.abs(a) * 1.8e-15 ? 0 : h; };

  function hitungUlang(lembar, nama) {
    const nilaiSel = (S, r, c) => {
      const s = S.sel.get(r * 1000 + c); if (!s) return null;
      if (s.f) {
        if (s.status === 1) throw new Error('Circular formula');
        if (!s.status) {
          s.status = 1;
          try { const h = satu(s.f(s.dr, s.dc)); s.v = h === null ? 0 : h; } catch (e) { if (!(e instanceof Galat)) throw e; s.v = e; }
          s.status = 2;
        }
      }
      if (s.v instanceof Galat) throw s.v;
      return s.v;
    };
    const satu = v => {
      if (Array.isArray(v)) return v[0];
      if (!(v instanceof Rentang)) return v;
      return v.r1 === v.r2 && v.c1 === v.c2 ? nilaiSel(v.S, v.r1, v.c1) : gagal('#VALUE!');
    };
    const daftar = v => {
      if (Array.isArray(v)) return v;
      if (!(v instanceof Rentang)) return [v];
      const o = []; for (let r = v.r1; r <= v.r2; r++) for (let c = v.c1; c <= v.c2; c++) o.push(nilaiSel(v.S, r, c)); return o;
    };
    const angka = v => {
      v = satu(v); if (typeof v === 'number') return v; if (v === null) return 0; if (typeof v === 'boolean') return +v;
      return v.trim() !== '' && isFinite(v) ? +v : gagal('#VALUE!');
    };
    const teks = v => { v = satu(v); return v === null ? '' : typeof v === 'number' ? angkaTeks(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v; };
    const logika = v => { v = satu(v); return typeof v === 'string' ? gagal('#VALUE!') : !!v; };
    const wajar = x => isFinite(x) ? x : gagal('#NUM!');
    const urut = (a, b) => {
      a = satu(a); b = satu(b);
      if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
      if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
      const j = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2;
      if (j(a) !== j(b)) return j(a) - j(b);
      if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } else if (typeof a === 'number') { a = +a.toPrecision(15); b = +b.toPrecision(15); }
      return a < b ? -1 : a > b ? 1 : 0;
    };
    const angka2 = a => a.flatMap(v => v instanceof Rentang || Array.isArray(v) ? daftar(v).filter(x => typeof x === 'number') : [angka(v)]);
    const pasang = (v, w, f) => { const a = daftar(v), b = daftar(w); if (a.length !== b.length) gagal('#N/A'); return a.reduce((t, x, i) => typeof x === 'number' && typeof b[i] === 'number' ? t + f(x, b[i]) : t, 0); };
    const FUNGSI = {
      SUM: (...a) => angka2(a).reduce((t, x) => t + x, 0),
      MIN: (...a) => { const n = angka2(a); return n.length ? Math.min(...n) : 0; },
      MAX: (...a) => { const n = angka2(a); return n.length ? Math.max(...n) : 0; },
      COUNT: (...a) => angka2(a).length,
      SUMSQ: (...a) => angka2(a).reduce((t, x) => t + x * x, 0),
      SUMXMY2: (a, b) => pasang(a, b, (x, y) => (x - y) ** 2),
      COUNTIF: (a, k) => { k = satu(k); return daftar(a).filter(x => x !== null && typeof x === typeof k && !urut(x, k)).length; },
      ABS: a => Math.abs(angka(a)),
      ROUND: (a, d) => bulat(angka(a), angka(d)),
      FIXED: (a, d = 2) => { d = angka(d); const x = bulat(angka(a), d); return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); },
      NOT: a => !logika(a),
      AND: (...a) => a.map(logika).every(Boolean),
      OR: (...a) => a.map(logika).some(Boolean),
      ROWS: a => a.r2 - a.r1 + 1,
      LEFT: (a, n = 1) => teks(a).slice(0, angka(n)),
      VALUE: a => angka(a),
      MATCH: (k, a, j) => { if (angka(j) !== 0) throw new Error('MATCH type'); const i = daftar(a).findIndex(x => x !== null && typeof x === typeof satu(k) && !urut(x, k)); return i < 0 ? gagal('#N/A') : i + 1; },
      INDEX: (a, i, j) => {
        i = Math.trunc(angka(i)); j = j === undefined ? 0 : Math.trunc(angka(j));
        if (Array.isArray(a)) return i >= 1 && i <= a.length ? a[i - 1] : gagal(i < 0 ? '#VALUE!' : '#REF!');
        if (!j && a.r1 === a.r2 && a.c1 !== a.c2) { j = i; i = 1; }
        if (i < 0 || j < 0) gagal('#VALUE!');
        if (i > a.r2 - a.r1 + 1 || j > a.c2 - a.c1 + 1) gagal('#REF!');
        return new Rentang(a.S, i ? a.r1 + i - 1 : a.r1, j ? a.c1 + j - 1 : a.c1, i ? a.r1 + i - 1 : a.r2, j ? a.c1 + j - 1 : a.c2);
      }
    };
    /* These three only work out the branch they need. */
    const MALAS = {
      IF: a => (r, c) => logika(a[0](r, c)) ? a[1](r, c) : a[2] ? a[2](r, c) : false,
      CHOOSE: a => (r, c) => { const n = Math.trunc(angka(a[0](r, c))); return n >= 1 && n < a.length ? a[n](r, c) : gagal('#VALUE!'); },
      IFERROR: a => (r, c) => { try { return satu(a[0](r, c)); } catch (e) { if (!(e instanceof Galat)) throw e; return a[1](r, c); } }
    };

    const POLA = /\s*(?:("(?:[^"]|"")*")|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\w(.])|(\d+\.?\d*(?:E[+-]?\d+)?|\.\d+)|([A-Za-z_][\w.]*)|(<=|>=|<>|[-+*/^&=<>%(),{}]))/y;
    function susun(rumus, S) {
      const t = []; POLA.lastIndex = 0;
      while (POLA.lastIndex < rumus.length) { const i = POLA.lastIndex, m = POLA.exec(rumus); if (!m) { if (!rumus.slice(i).trim()) break; throw new Error('Formula: ' + rumus); } t.push(m); }
      let k = 0;
      const op = () => t[k] && t[k][7], ambil = o => { if (op() !== o) throw new Error('Formula: ' + rumus); k++; };
      const titik = s => { const m = /(\$?)([A-Z]+)(\$?)(\d+)/.exec(s); return { c: kolom(m[2]), r: +m[4], kc: m[1] ? 0 : 1, kr: m[3] ? 0 : 1 }; };
      const biner = (bawah, peta) => () => { let a = bawah(); while (peta[op()]) { const f = peta[t[k++][7]], x = a, y = bawah(); a = (r, c) => f(x(r, c), y(r, c)); } return a; };
      function dasar() {
        const m = t[k++]; if (!m) throw new Error('Formula: ' + rumus);
        if (m[1]) { const s = m[1].slice(1, -1).replace(/""/g, '"'); return () => s; }
        if (m[3]) {
          const L = m[2] ? lembar.get(m[2].slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'")) : S, a = titik(m[3]), b = m[4] ? titik(m[4]) : a;
          if (!L) throw new Error('Sheet: ' + m[2]);
          return (r, c) => new Rentang(L, a.r + a.kr * r, a.c + a.kc * c, b.r + b.kr * r, b.c + b.kc * c);
        }
        if (m[5]) { const n = +m[5]; return () => n; }
        if (m[6]) {
          if (op() !== '(') { const n = nama.get(m[6]); if (!n) throw new Error('Name: ' + m[6]); return n.f || (n.f = susun(n.rumus, null)); }
          k++; const a = []; if (op() !== ')') for (;;) { a.push(semua()); if (op() !== ',') break; k++; } ambil(')');
          if (MALAS[m[6]]) return MALAS[m[6]](a);
          const f = FUNGSI[m[6]]; if (!f) throw new Error('Function: ' + m[6]);
          return (r, c) => f(...a.map(x => x(r, c)));
        }
        if (m[7] === '(') { const a = semua(); ambil(')'); return a; }
        if (m[7] === '{') { const a = []; for (;;) { a.push(semua()(0, 0)); if (op() !== ',') break; k++; } ambil('}'); return () => a; }
        throw new Error('Formula: ' + rumus);
      }
      function tanda() {
        if (op() === '-') { k++; const a = tanda(); return (r, c) => -angka(a(r, c)); }
        if (op() === '+') { k++; return tanda(); }
        let a = dasar(); while (op() === '%') { k++; const x = a; a = (r, c) => angka(x(r, c)) / 100; } return a;
      }
      const pangkat = biner(tanda, { '^': (a, b) => wajar(Math.pow(angka(a), angka(b))) });
      const kali = biner(pangkat, { '*': (a, b) => wajar(angka(a) * angka(b)), '/': (a, b) => { a = angka(a); b = angka(b); return b ? wajar(a / b) : gagal('#DIV/0!'); } });
      const tambah = biner(kali, { '+': (a, b) => jumlah(angka(a), angka(b)), '-': (a, b) => jumlah(angka(a), -angka(b)) });
      const gabung = biner(tambah, { '&': (a, b) => teks(a) + teks(b) });
      const semua = biner(gabung, { '=': (a, b) => !urut(a, b), '<>': (a, b) => !!urut(a, b), '<': (a, b) => urut(a, b) < 0, '>': (a, b) => urut(a, b) > 0, '<=': (a, b) => urut(a, b) <= 0, '>=': (a, b) => urut(a, b) >= 0 });
      const h = semua(); if (k < t.length) throw new Error('Formula: ' + rumus); return h;
    }

    for (const S of lembar.values()) {
      const bersama = new Map();
      for (const s of S.sel.values()) {
        if (s.rumus === undefined) continue;
        if (s.si !== undefined && !bersama.has(s.si)) { if (!s.rumus) throw new Error('Shared formula'); bersama.set(s.si, { f: susun(s.rumus, S), r: s.r, c: s.c }); }
        const b = s.si !== undefined && bersama.get(s.si);
        s.f = b ? b.f : susun(s.rumus, S); s.dr = b ? s.r - b.r : 0; s.dc = b ? s.c - b.c : 0;
      }
    }
    for (const S of lembar.values()) for (const s of S.sel.values()) if (s.f) { try { nilaiSel(S, s.r, s.c); } catch (e) { if (!(e instanceof Galat)) throw e; } }
    return { daftar: rumus => { const v = susun(rumus, null)(0, 0), o = []; for (let r = v.r1; r <= v.r2; r++) for (let c = v.c1; c <= v.c2; c++) { const s = v.S.sel.get(r * 1000 + c); o.push(s ? s.v : null); } return o; } };
  }

  // ---------------------------------------------------------------- workbook
  const SEL = /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  const atribut = (s, k) => { const m = new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s); return m ? lepas(m[1]) : undefined; };

  /* The Input cell of each input, and the view options of the Comparison sheet. */
  const LETAK = { method: 'D5', amort_years: 'D6', age_w: 'D9', age_u: 'D10', age_y: 'D11', start_salary: 'D12', accrual: 'D13', start_fund: 'D14', ILT_old: 'D17', g_old: 'D18', mortality: 'D19', age_shock: 'D22', shock_size: 'D23', age_change: 'D26', ILT_new: 'D27', g_new: 'D28', age_early: 'D31' };
  const SKENARIO = [, '1 Expected Salary', '2 Salary Shock', '3 Assumption Change', '4 Early Retirement'];

  /* p: the inputs, named as in the engine. lihat: {sken, usia}, shown on the Comparison sheet. Returns a Blob. */
  async function buat(templat, p, lihat) {
    const isi = await buka(templat), baca = n => new TextDecoder().decode(isi.get(n)), tulis = (n, s) => isi.set(n, new TextEncoder().encode(s));
    const buku = baca('xl/workbook.xml'), tujuan = new Map([...baca('xl/_rels/workbook.xml.rels').matchAll(/<Relationship ([^>]*?)\/>/g)].map(m => [atribut(m[1], 'Id'), atribut(m[1], 'Target')]));
    const kata = [...baca('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x => lepas(x[1])).join(''));
    const nama = new Map([...buku.matchAll(/<definedName ([^>]*)>([^<]*)</g)].map(m => [atribut(m[1], 'name'), { rumus: lepas(m[2]) }]));
    const ganti = { Input: Object.fromEntries(Object.entries(LETAK).map(([k, a]) => [a, p[k]])), Comparison: { D5: SKENARIO[lihat.sken], D6: lihat.usia } };

    const lembar = new Map();
    for (const m of buku.matchAll(/<sheet ([^>]*?)\/>/g)) {
      const nm = atribut(m[1], 'name'), berkas = 'xl/' + tujuan.get(atribut(m[1], 'r:id')), S = { berkas, xml: baca(berkas), sel: new Map() }, g = ganti[nm] || {};
      for (const [, h, r, at, dalam = ''] of S.xml.matchAll(SEL)) {
        const f = /<f([^>]*?)(?:\/>|>([^<]*)<\/f>)/.exec(dalam), v = /<v[^>]*>([^<]*)<\/v>/.exec(dalam), t = atribut(at, 't'), s = { r: +r, c: kolom(h) };
        if (f) { s.rumus = lepas(f[2] || ''); s.si = atribut(f[1], 'si'); }
        else if (h + r in g) { s.v = g[h + r]; s.baru = true; }
        else s.v = !v ? null : t === 's' ? kata[+v[1]] : t === 'str' ? lepas(v[1]) : t === 'b' ? v[1] === '1' : +v[1];
        S.sel.set(s.r * 1000 + s.c, s);
      }
      for (const a in g) { const x = /([A-Z]+)(\d+)/.exec(a), s = S.sel.get(+x[2] * 1000 + kolom(x[1])); if (!s || !s.baru) throw new Error('Input cell ' + a); }
      lembar.set(nm, S);
    }
    const hasil = hitungUlang(lembar, nama);

    for (const S of lembar.values()) tulis(S.berkas, S.xml.replace(SEL, (asli, h, r, at, dalam = '') => {
      const s = S.sel.get(r * 1000 + kolom(h)); if (!s.f && !s.baru) return asli;
      const v = s.v, f = (/<f[^>]*?(?:\/>|>[^<]*<\/f>)/.exec(dalam) || [''])[0], jenis = v instanceof Galat ? 'e' : typeof v === 'string' ? 'str' : typeof v === 'boolean' ? 'b' : '';
      const at2 = at.replace(/\s+t="[^"]*"/, '');
      if (s.baru && jenis === 'str') return `<c r="${h}${r}"${at2} t="inlineStr"><is><t>${kunci(v)}</t></is></c>`;
      return `<c r="${h}${r}"${at2}${jenis ? ` t="${jenis}"` : ''}>${f}<v>${v instanceof Galat ? v.kode : typeof v === 'string' ? kunci(v) : +v}</v></c>`;
    }));

    /* The charts keep their own copy of the figures. */
    for (const n of isi.keys()) if (/^xl\/charts\/chart\d+\.xml$/.test(n)) tulis(n, baca(n).replace(/<c:f>([^<]*)<\/c:f><c:(num|str)Cache>([\s\S]*?)<\/c:\2Cache>/g, (_, f, j, lama) => {
      const v = hasil.daftar(lepas(f)), titik = v.map((x, i) => x === null ? '' : `<c:pt idx="${i}"><c:v>${x instanceof Galat ? x.kode : j === 'num' ? (typeof x === 'number' ? x : 0) : kunci(String(x))}</c:v></c:pt>`).join('');
      return `<c:f>${f}</c:f><c:${j}Cache>${(/<c:formatCode>[^<]*<\/c:formatCode>/.exec(lama) || [''])[0]}<c:ptCount val="${v.length}"/>${titik}</c:${j}Cache>`;
    }));
    /* A salary below 1,000 means a larger unit, such as millions: amounts then show two decimals, as on the page. */
    if (p.start_salary < 1000) {
      tulis('xl/styles.xml', baca('xl/styles.xml').replace(/formatCode="#,##0;\\\(#,##0\\\);/, 'formatCode="#,##0.00;\\(#,##0.00\\);'));
      const S = lembar.get('Input'), gaya = a => new RegExp(`(<c r="${a}" s=")(\\d+)`);
      tulis(S.berkas, baca(S.berkas).replace(gaya('D14'), '$1' + gaya('D12').exec(S.xml)[2]));
      for (const n of isi.keys()) if (/^xl\/charts\/chart\d+\.xml$/.test(n)) tulis(n, baca(n).replace(/<c:numFmt formatCode="#,##0"/g, '<c:numFmt formatCode="#,##0.00"'));
    }
    const kini = new Date().toISOString().slice(0, 19) + 'Z';
    tulis('docProps/core.xml', baca('docProps/core.xml').replace(/(<dcterms:(?:created|modified)[^>]*>)[^<]*/g, '$1' + kini));
    return tutup(isi);
  }

  global.Excel = { buat };
})(typeof window !== 'undefined' ? window : globalThis);
