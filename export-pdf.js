// ============================================================
// WACA — ekspor PDF (jsPDF + AutoTable, dimuat on-demand dari CDN)
//   WACA_PDF.arsip(detail)  → berkas per peserta (untuk arsip panitia)
//   WACA_PDF.rekap({rows, stats}) → rekap seluruh peserta
// ============================================================
(function (global) {
  "use strict";

  var C = window.WACA_CORE;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error("Gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }

  var libsPromise = null;
  function muatLibs() {
    if (!libsPromise) {
      libsPromise = (async function () {
        try {
          if (!global.jspdf) {
            await loadScript("https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js");
          }
          if (!global.__wacaAutoTable) {
            await loadScript("https://unpkg.com/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js");
            global.__wacaAutoTable = true;
          }
          var jsPDF = global.jspdf && global.jspdf.jsPDF;
          if (!jsPDF) throw new Error("jsPDF tidak tersedia — periksa koneksi internet");
          return jsPDF;
        } catch (e) {
          libsPromise = null; // izinkan coba ulang
          throw e;
        }
      })();
    }
    return libsPromise;
  }

  function table(doc, opts) {
    if (typeof doc.autoTable === "function") return doc.autoTable(opts);
    if (typeof global.autoTable === "function") {
      var o = {};
      Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
      o.doc = doc;
      return global.autoTable(o);
    }
    throw new Error("jsPDF-AutoTable gagal dimuat");
  }

  var RED = [193, 18, 31];
  var DARK = [120, 0, 0];
  var GOLD = [201, 151, 0];
  var LGOLD = [232, 185, 35];
  var INK = [27, 27, 31];
  var GRAY = [115, 115, 115];
  var CREAM = [250, 246, 239];

  function warnaRgbStr(p) {
    var hex = C.warnaPersen(p);
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return "90,90,90";
    return parseInt(m[1], 16) + "," + parseInt(m[2], 16) + "," + parseInt(m[3], 16);
  }

  /* ---------- header & footer ---------- */
  function header(doc, judul, sub, metaRows) {
    doc.setFillColor(120, 0, 0);
    doc.rect(0, 0, 210, 26, "F");
    doc.setFillColor(232, 185, 35);
    doc.rect(0, 26, 210, 1.2, "F");
    if (global.WACA_LOGO) {
      try {
        doc.addImage(global.WACA_LOGO, "PNG", 10, 4, 18, 18);
      } catch (e) { /* logo opsional */ }
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("WACA", 33, 12);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "normal");
    doc.text("WAWANCARA SELEKSI CALON DEWAN PENGGALANG", 33, 17);
    doc.setFontSize(6.8);
    doc.text("Gudep 04.109 & 04.110 · SMP Negeri 26 Kota Surakarta", 33, 21.5);

    doc.setTextColor(27, 27, 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.text(judul, 10, 35);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(115, 115, 115);
    if (sub) doc.text(sub, 10, 40);

    if (metaRows && metaRows.length) {
      table(doc, {
        startY: 43,
        margin: { left: 10, right: 10 },
        theme: "grid",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 1.6, lineColor: [225, 225, 225] },
        columnStyles: { 0: { cellWidth: 38, fontStyle: "bold", textColor: [120, 0, 0] } },
        body: metaRows,
      });
      return doc.lastAutoTable.finalY + 7;
    }
    return 46;
  }

  function footer(doc, catatan) {
    var pages = doc.internal.pages.length - 1;
    for (var i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(225, 225, 225);
      doc.line(10, 283, 200, 283);
      doc.setFontSize(6.8);
      doc.setTextColor(150, 150, 150);
      doc.setFont("helvetica", "normal");
      doc.text(
        "WACA · Uji Tahap 4 — Wawancara Seleksi Calon Dewan Penggalang · Gudep 04.109 & 04.110 · SMP Negeri 26 Kota Surakarta",
        10, 287
      );
      doc.text("Hal. " + i + "/" + pages, 190, 287, { align: "right" });
      if (catatan && i === 1) {
        doc.setTextColor(150, 150, 150);
        doc.text(catatan, 10, 279);
      }
    }
  }

  /* ================= ARSIP PER PESERTA ================= */
  async function arsip(d) {
    var jsPDF = await muatLibs();
    var doc = new jsPDF("p", "mm", "a4");
    var peserta = d.peserta, ag = d.agregat, soal = d.soal, rekaps = d.rekaps;
    var kep = d.keputusan || null;

    var y = header(doc, "Berkas Hasil Wawancara — " + peserta.nama, "Arsip penilaian Uji Tahap 4 untuk bahan rapat panitia.", [
      ["User ID", String(peserta.id)],
      ["Kelas / Regu", String(peserta.kelas || "—")],
      ["Tanggal Seleksi", C.fmtTanggal(peserta.tanggal)],
      ["Jumlah Penguji", String(rekaps.length) + " penguji menilai"],
    ]);

    /* keputusan */
    if (kep && kep.keputusan) {
      var fill = kep.keputusan === "Lulus" ? [220, 252, 231] :
        kep.keputusan === "Cadangan" ? [254, 243, 199] : [254, 226, 226];
      var teks = kep.keputusan === "Lulus" ? [21, 128, 61] :
        kep.keputusan === "Cadangan" ? [180, 83, 9] : [185, 28, 28];
      doc.setFillColor(fill[0], fill[1], fill[2]);
      doc.roundedRect(10, y, 190, 16, 2.5, 2.5, "F");
      doc.setTextColor(teks[0], teks[1], teks[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("KEPUTUSAN AKHIR: " + String(kep.keputusan).toUpperCase(), 14, y + 7);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.text(
        "Disimpan " + C.fmtWaktu(kep.timestamp) + (kep.oleh ? " oleh " + kep.oleh : "") +
        (kep.catatan ? " · Catatan: " + String(kep.catatan).slice(0, 150) : ""),
        14, y + 12
      );
      y += 22;
    } else {
      doc.setTextColor(150, 150, 150);
      doc.setFontSize(8);
      doc.setFont("helvetica", "italic");
      doc.text("Keputusan akhir: belum ditetapkan Admin.", 10, y + 4);
      y += 8;
    }

    /* panel overall */
    doc.setFillColor(120, 0, 0);
    doc.roundedRect(10, y, 190, 18, 2.5, 2.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("SKOR KESELURUHAN (RATA-RATA 4 ASPEK)", 14, y + 7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(String(ag.rekomendasi || "—"), 14, y + 13);
    doc.setFontSize(17);
    doc.text(ag.overall === null || ag.overall === undefined ? "—" : String(ag.overall) + "%", 196, y + 12, { align: "right" });
    y += 24;

    /* tabel 4 aspek */
    doc.setTextColor(27, 27, 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("Rekap 4 Aspek", 10, y);
    y += 2;
    table(doc, {
      startY: y,
      margin: { left: 10, right: 10 },
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2 },
      headStyles: { fillColor: DARK, textColor: 255, fontStyle: "bold" },
      head: [["Aspek", "Nilai", "Persentase", "Rekomendasi aspek"]],
      body: ag.aspects.map(function (a) {
        return [
          a.label,
          (a.nilai !== undefined && a.nilai !== null ? a.nilai : (a.persen / 100) * a.totalSoal) + "/" + a.totalSoal,
          { content: C.fmtPersen(a.persen), styles: { textColor: warnaRgbStr(a.persen), fontStyle: "bold" } },
          a.persen >= 85 ? "Sangat Direkomendasikan" : a.persen >= 70 ? "Direkomendasikan" : a.persen >= 55 ? "Direkomendasikan dengan Catatan" : "Tidak Direkomendasikan",
        ];
      }),
    });
    y = doc.lastAutoTable.finalY + 7;

    /* per penguji */
    if (rekaps.length) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(27, 27, 31);
      doc.text("Penilaian per Penguji", 10, y);
      y += 2;
      var kepala = ["Penguji", "Personality", "Keluarga", "Pramuka", "Cita-cita", "Overall", "Status"];
      table(doc, {
        startY: y,
        margin: { left: 10, right: 10 },
        theme: "grid",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8 },
        headStyles: { fillColor: RED, textColor: 255, fontStyle: "bold" },
        head: [kepala],
        body: rekaps.map(function (r) {
          function val(k) {
            var v = r.persen ? r.persen[k] : null;
            return { content: C.fmtPersen(v), styles: { textColor: warnaRgbStr(v), fontStyle: "bold" } };
          }
          return [
            r.pengujiNama + " (" + r.pengujiId + ")",
            val("personality"), val("keluarga"), val("pramuka"), val("cita"),
            { content: C.fmtPersen(r.overall), styles: { fontStyle: "bold" } },
            r.status,
          ];
        }),
      });
      y = doc.lastAutoTable.finalY + 7;
    }

    /* catatan penguji */
    var catU = rekaps.length ? rekaps[rekaps.length - 1].catatan || {} : {};
    var adaCat = ["personality", "keluarga", "pramuka", "cita", "umum"].some(function (k) { return catU[k]; });
    if (adaCat) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(27, 27, 31);
      doc.text("Catatan Penguji", 10, y);
      y += 2;
      var barisCat = [];
      [
        ["personality", "Personality / Individu"],
        ["keluarga", "Dukungan Keluarga"],
        ["pramuka", "Pemahaman Pramuka"],
        ["cita", "Harapan & Cita-cita"],
        ["umum", "Catatan Umum"],
      ].forEach(function (pair) {
        var v = catU[pair[0]];
        if (v) barisCat.push([pair[1], String(v)]);
      });
      table(doc, {
        startY: y,
        margin: { left: 10, right: 10 },
        theme: "grid",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8, valign: "top" },
        headStyles: { fillColor: GOLD, textColor: 255, fontStyle: "bold" },
        head: [["Bagian", "Catatan"]],
        body: barisCat,
        columnStyles: { 0: { cellWidth: 42, fontStyle: "bold" } },
      });
      y = doc.lastAutoTable.finalY + 7;
    }

    footer(doc, "Dokumen ini dihasilkan otomatis oleh WACA sebagai arsip penilaian wawancara.");
    doc.save("WACA_Arsip_" + String(peserta.id) + ".pdf");
  }

  /* ================= REKAP SELURUH PESERTA ================= */
  async function rekap(opts) {
    var jsPDF = await muatLibs();
    var doc = new jsPDF("p", "mm", "a4");
    var rows = opts.rows, stats = opts.stats;

    var y = header(doc, "Rekap Hasil Wawancara Seleksi", "Uji Tahap 4 — Calon Dewan Penggalang · seluruh peserta.", [
      ["Tanggal Cetak", C.fmtTanggal(new Date().toISOString())],
      ["Peserta", String(stats.totalPeserta) + " peserta · " + stats.totalTerkirim + " hasil terkirim"],
      ["Rata-rata Skor", stats.rataRataOverall === null ? "—" : String(stats.rataRataOverall) + "%"],
      ["Sudah Diputuskan", String(stats.sudahDiputuskan || 0) + " peserta"],
    ]);

    table(doc, {
      startY: y,
      margin: { left: 8, right: 8 },
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7.2, cellPadding: 1.4, lineColor: [230, 230, 230] },
      headStyles: { fillColor: DARK, textColor: 255, fontStyle: "bold", fontSize: 7 },
      columnStyles: {
        0: { cellWidth: 7, halign: "center" },
        1: { cellWidth: 20, cellWidth: 20 },
        4: { halign: "center" }, 5: { halign: "center" },
        6: { halign: "center" }, 7: { halign: "center" },
        8: { halign: "center", fontStyle: "bold" },
        9: { cellWidth: 34 },
        10: { cellWidth: 22, halign: "center" },
      },
      head: [["No", "User ID", "Nama Peserta", "Kelas / Regu", "Personality", "Keluarga", "Pramuka", "Cita-cita", "Overall", "Rekomendasi", "Keputusan"]],
      body: rows.map(function (r, i) {
        function persen(k) {
          var v = r.persen[k];
          if (v === null || v === undefined) return { content: "—", styles: { textColor: [170, 170, 170] } };
          return { content: String(v), styles: { textColor: warnaRgbStr(v), fontStyle: "bold" } };
        }
        return [
          { content: String(i + 1), styles: { halign: "center" } },
          String(r.peserta.id),
          String(r.peserta.nama),
          String(r.peserta.kelas || "—"),
          persen("personality"), persen("keluarga"), persen("pramuka"), persen("cita"),
          { content: r.overall === null || r.overall === undefined ? "—" : String(r.overall), styles: { fontStyle: "bold", halign: "center" } },
          String(r.rekomendasi || "—"),
          { content: r.keputusan || "—", styles: { halign: "center", fontStyle: "bold" } },
        ];
      }),
      didParseCell: function (data) {
        if (data.section !== "body") return;
        if (data.column.index === 9) {
          var t = String(data.cell.raw);
          if (t.indexOf("Sangat") >= 0) data.cell.styles.textColor = [21, 128, 61];
          else if (t.indexOf("Catatan") >= 0) data.cell.styles.textColor = [180, 83, 9];
          else if (t.indexOf("Tidak") >= 0) data.cell.styles.textColor = [185, 28, 28];
          else data.cell.styles.textColor = [21, 128, 61];
        }
        if (data.column.index === 10) {
          var k = String(data.cell.raw);
          if (k === "Lulus") data.cell.styles.textColor = [21, 128, 61];
          else if (k === "Tidak Lulus") data.cell.styles.textColor = [185, 28, 28];
          else if (k === "Cadangan") data.cell.styles.textColor = [180, 83, 9];
          else data.cell.styles.textColor = [170, 170, 170];
        }
      },
    });

    footer(doc, "Persentase = rata-rata seluruh penguji yang sudah mengirim hasil. Ya=100% · Ragu-ragu=50% · Tidak=0% · soal yang dilewati STOP dihitung 0.");
    doc.save("WACA_Rekap_Wawancara.pdf");
  }

  global.WACA_PDF = { arsip: arsip, rekap: rekap };
})(window);
