// ============================================================
// WACA — inti logika bersama frontend (alur percabangan + penilaian)
// Logika IDENTIK dengan Code.gs backend — jangan diubah sepihak.
// ============================================================
(function (global) {
  "use strict";

  var SELESAI = "SELESAI";
  var NILAI = { Ya: 1, Tidak: 0, "Ragu-ragu": 0.5 };
  var ASPEKS = [
    { key: "personality", label: "Personality / Individu", short: "Personality", warna: "#C1121F" },
    { key: "keluarga", label: "Dukungan Keluarga / Orang Tua", short: "Keluarga", warna: "#C99700" },
    { key: "pramuka", label: "Pemahaman Pramuka", short: "Pramuka", warna: "#780000" },
    { key: "cita", label: "Harapan, Keinginan & Cita-cita", short: "Cita-cita", warna: "#E8B923" },
  ];
  var ASPEK_KEYS = ASPEKS.map(function (a) { return a.key; });
  var KEPUTUSAN_OPSI = ["Lulus", "Tidak Lulus", "Cadangan"];
  var LABEL_PILIHAN = { Ya: "Ya", Tidak: "Tidak", "Ragu-ragu": "Ragu-ragu" };

  function labelAspek(key) {
    for (var i = 0; i < ASPEKS.length; i++) if (ASPEKS[i].key === key) return ASPEKS[i].label;
    return key;
  }

  function urutkanSoal(soal) {
    var aktif = soal.filter(function (s) { return s.aktif; });
    var bagianOrder = [];
    aktif.forEach(function (s) {
      if (bagianOrder.indexOf(s.bagian) === -1) bagianOrder.push(s.bagian);
    });
    return aktif
      .map(function (s) { return { s: s, bi: bagianOrder.indexOf(s.bagian) }; })
      .sort(function (a, b) {
        return a.bi - b.bi || a.s.urutan - b.s.urutan || String(a.s.id).localeCompare(String(b.s.id));
      })
      .map(function (x) { return x.s; });
  }

  function sudahTerjawab(s, a) {
    if (!a || !a.jawaban) return false;
    if (s.tipe === "teks" && s.wajib && !(a.teks || "").trim()) return false;
    return true;
  }

  function targetNext(s, j, items) {
    var raw = String(
      j === "Ya" ? s.nextYa || "" : j === "Tidak" ? s.nextTidak || "" : s.nextRagu || ""
    ).trim();
    if (raw) return raw.toUpperCase() === SELESAI ? SELESAI : raw;
    var idx = -1;
    for (var k = 0; k < items.length; k++) if (items[k].id === s.id) idx = k;
    return idx >= 0 && idx + 1 < items.length ? items[idx + 1].id : SELESAI;
  }

  function runFlow(soalList, jawaban) {
    var urut = urutkanSoal(soalList);
    var bagianNames = [];
    var perBagian = {};
    urut.forEach(function (s) {
      if (!perBagian[s.bagian]) { perBagian[s.bagian] = []; bagianNames.push(s.bagian); }
      perBagian[s.bagian].push(s);
    });

    var bagians = [];
    var skips = [];
    var posisi = {};

    bagianNames.forEach(function (name) {
      var items = perBagian[name];
      items.forEach(function (s, i) {
        posisi[s.id] = { bagian: name, no: i + 1, total: items.length };
      });

      var asked = [];
      var current = null;
      var done = false;
      var idx = 0;
      var guard = 0;

      while (idx < items.length && guard++ < 1000) {
        var s = items[idx];
        asked.push(s.id);
        var a = jawaban[s.id];
        if (!sudahTerjawab(s, a)) { current = s.id; break; }
        var target = targetNext(s, a.jawaban, items);
        if (target === SELESAI) { done = true; break; }
        var tIdx = -1;
        for (var k = 0; k < items.length; k++) if (items[k].id === target) tIdx = k;
        if (tIdx < 0) {
          done = true;
          var sisa = items.slice(idx + 1).map(function (x) { return x.id; });
          if (sisa.length) skips.push({ from: s.id, to: SELESAI, skipped: sisa });
          break;
        }
        if (tIdx > idx + 1) {
          skips.push({
            from: s.id,
            to: target,
            skipped: items.slice(idx + 1, tIdx).map(function (x) { return x.id; }),
          });
        }
        idx = tIdx;
      }

      var askedSet = {};
      asked.forEach(function (id) { askedSet[id] = true; });
      var lastAskedIdx = -1;
      items.forEach(function (x, i) { if (askedSet[x.id]) lastAskedIdx = i; });
      var skipped = [];
      var pending = [];
      items.forEach(function (x, i) {
        if (askedSet[x.id]) return;
        if (done || i < lastAskedIdx) skipped.push(x.id);
        else pending.push(x.id);
      });

      bagians.push({
        bagian: name, items: items, asked: asked, skipped: skipped,
        pending: pending, current: current, done: done,
      });
    });

    var curBag = null;
    for (var i = 0; i < bagians.length; i++) {
      if (!bagians[i].done) { curBag = bagians[i]; break; }
    }
    var allAsked = [], allSkipped = [], allPending = [];
    bagians.forEach(function (b) {
      allAsked = allAsked.concat(b.asked);
      allSkipped = allSkipped.concat(b.skipped);
      allPending = allPending.concat(b.pending);
    });
    var doneAll = bagians.length > 0;
    bagians.forEach(function (b) { if (!b.done) doneAll = false; });

    return {
      bagians: bagians, asked: allAsked, skipped: allSkipped, pending: allPending,
      current: curBag ? curBag.current : null,
      currentBagian: curBag ? curBag.bagian : null,
      done: doneAll, skips: skips, posisi: posisi,
    };
  }

  function sebelumnya(flow, id) {
    for (var i = 0; i < flow.bagians.length; i++) {
      var b = flow.bagians[i];
      var idx = b.asked.indexOf(id);
      if (idx >= 0) return idx > 0 ? b.asked[idx - 1] : null;
    }
    return null;
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function rekomendasiDari(p) {
    if (p === null || p === undefined) return "Belum dinilai";
    if (p >= 85) return "Sangat Direkomendasikan";
    if (p >= 70) return "Direkomendasikan";
    if (p >= 55) return "Direkomendasikan dengan Catatan";
    return "Tidak Direkomendasikan";
  }

  function hitungSkor(soalList, jawaban, flow) {
    var f = flow || runFlow(soalList, jawaban);
    var urut = urutkanSoal(soalList);
    var askedSet = {};
    f.asked.forEach(function (id) { askedSet[id] = true; });

    var aspects = ASPEKS.map(function (def) {
      var items = urut.filter(function (s) { return s.aspek === def.key && s.dihitung; });
      var nilai = 0, terjawab = 0;
      items.forEach(function (s) {
        var a = jawaban[s.id];
        var j = a ? a.jawaban : "";
        if (askedSet[s.id] && j && NILAI[j] !== undefined) {
          nilai += NILAI[j];
          terjawab++;
        }
      });
      return {
        key: def.key, label: def.label, totalSoal: items.length,
        terjawab: terjawab, tidakDinilai: items.length - terjawab,
        nilai: round1(nilai),
        persen: items.length > 0 ? round1((nilai / items.length) * 100) : null,
      };
    });

    var valid = aspects.map(function (a) { return a.persen; }).filter(function (v) { return v !== null; });
    var overall = valid.length
      ? round1(valid.reduce(function (a, b) { return a + b; }, 0) / valid.length)
      : null;
    return { aspects: aspects, overall: overall, rekomendasi: rekomendasiDari(overall) };
  }

  function agregasiRekap(rows) {
    var terkirim = rows.filter(function (r) { return r.status === "Terkirim"; });
    var aspects = ASPEKS.map(function (def) {
      var vals = terkirim
        .map(function (r) { return r.persen ? r.persen[def.key] : null; })
        .filter(function (v) { return typeof v === "number" && !isNaN(v); });
      return {
        key: def.key, label: def.label,
        persen: vals.length ? round1(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length) : null,
        min: vals.length ? Math.min.apply(null, vals) : null,
        max: vals.length ? Math.max.apply(null, vals) : null,
      };
    });
    var valid = aspects.map(function (a) { return a.persen; }).filter(function (v) { return v !== null; });
    var overall = valid.length
      ? round1(valid.reduce(function (a, b) { return a + b; }, 0) / valid.length)
      : null;
    return { jumlah: terkirim.length, aspects: aspects, overall: overall, rekomendasi: rekomendasiDari(overall) };
  }

  function warnaPersen(p) {
    if (p === null || p === undefined) return "#9CA3AF";
    if (p >= 85) return "#15803D";
    if (p >= 70) return "#16A34A";
    if (p >= 55) return "#D97706";
    return "#DC2626";
  }

  function fmtPersen(p) {
    if (p === null || p === undefined || isNaN(p)) return "—";
    return Number(p).toLocaleString("id-ID") + "%";
  }

  function fmtTanggal(s) {
    if (!s) return "—";
    var d = new Date(String(s).length === 10 ? s + "T00:00:00" : s);
    if (isNaN(d.getTime())) return s;
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtWaktu(s) {
    if (!s) return "—";
    var d = new Date(s);
    if (isNaN(d.getTime())) return s;
    return (
      d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) +
      " · " +
      d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
    );
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function chipRekom(r) {
    if (!r) return "bg-black/5 text-black/45";
    if (r.indexOf("Sangat") >= 0) return "bg-green-100 text-green-700";
    if (r === "Direkomendasikan") return "bg-green-50 text-green-700";
    if (r.indexOf("Catatan") >= 0) return "bg-amber-100 text-amber-700";
    if (r.indexOf("Tidak") >= 0) return "bg-red-100 text-red-700";
    return "bg-black/5 text-black/45";
  }

  global.WACA_CORE = {
    SELESAI: SELESAI, NILAI: NILAI, ASPEKS: ASPEKS, ASPEK_KEYS: ASPEK_KEYS,
    KEPUTUSAN_OPSI: KEPUTUSAN_OPSI, LABEL_PILIHAN: LABEL_PILIHAN,
    labelAspek: labelAspek, urutkanSoal: urutkanSoal, runFlow: runFlow,
    sebelumnya: sebelumnya, hitungSkor: hitungSkor, agregasiRekap: agregasiRekap,
    rekomendasiDari: rekomendasiDari, warnaPersen: warnaPersen,
    fmtPersen: fmtPersen, fmtTanggal: fmtTanggal, fmtWaktu: fmtWaktu,
    esc: esc, chipRekom: chipRekom,
  };
})(typeof window !== "undefined" ? window : globalThis);
