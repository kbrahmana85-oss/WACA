// ============================================================
// WACA — frontend SPA (hash router, tanpa framework)
// Halaman: Login · Penguji · Uji (bercabang) · Admin (ringkasan,
// kelola soal, data, detail hasil) · Ekspor PDF
// ============================================================
(function () {
  "use strict";

  var C = window.WACA_CORE;
  var A = window.API;
  var app = document.getElementById("app");

  var U = null;   // state halaman uji
  var SO = null;  // state kelola soal
  var DAT = null; // state data peserta/pengguna

  /* ================= utilitas ================= */
  function esc(s) { return C.esc(s); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  function bootHtml(teks) {
    return (
      '<div class="boot" style="min-height:70vh">' +
      '<div class="boot-logo">WACA</div>' +
      '<div class="boot-text">' + esc(teks || "Memuat…") + "</div></div>"
    );
  }

  function toast(msg, jenis) {
    var root = document.getElementById("toast-root");
    var d = document.createElement("div");
    d.className = "toast " + (jenis || "info");
    d.textContent = String(msg);
    root.appendChild(d);
    setTimeout(function () {
      d.style.transition = "opacity .3s";
      d.style.opacity = "0";
      setTimeout(function () { d.remove(); }, 320);
    }, 3800);
  }

  function gagal(e) {
    console.error(e);
    if (e && e.code === "UNAUTHENTICATED") {
      A.clearSession();
      location.hash = "#/login";
      return;
    }
    toast((e && e.message) || "Terjadi kesalahan", "err");
    app.innerHTML =
      '<div class="boot" style="min-height:70vh">' +
      '<div class="boot-logo">WACA</div>' +
      '<div class="boot-text">' + esc((e && e.message) || "Terjadi kesalahan") + "</div>" +
      '<div class="mt-3"><button class="btn-ghost" id="coba-lagi">Coba lagi</button></div></div>';
    var btn = $("#coba-lagi");
    if (btn) btn.addEventListener("click", function () { route(); });
  }

  function menuFor(peran) {
    return peran === "admin"
      ? [["#/admin", "Ringkasan"], ["#/admin/soal", "Kelola Soal"], ["#/admin/data", "Data Peserta & Pengguna"]]
      : [["#/penguji", "Daftar Peserta"]];
  }

  function shell(active, content) {
    var sess = A.getSession();
    var peran = sess.user.peran;
    var nav = menuFor(peran)
      .map(function (m) {
        return '<a href="' + m[0] + '" class="' + (active === m[0] ? "active" : "") + '">' + m[1] + "</a>";
      })
      .join("");
    var demo = A.mockActive()
      ? '<span class="c-gold chip" title="Backend Apps Script belum dipasang — data tersimpan di browser ini">Mode Demo</span>'
      : "";
    return (
      '<header class="topbar"><div class="topbar-inner">' +
      '<a class="brand" href="' + (peran === "admin" ? "#/admin" : "#/penguji") + '">' +
      '<img src="' + (window.WACA_LOGO || "logo.png") + '" alt="Lencana WACA" />' +
      '<div><div class="brand-title">WACA</div><div class="brand-sub">Wawancara Seleksi</div></div></a>' +
      '<nav class="menu">' + nav + "</nav>" +
      '<div class="userbox">' + demo +
      '<div class="user-meta"><div class="user-name">' + esc(sess.user.nama) + "</div>" +
      '<div class="user-role">' + esc(sess.user.peran) + " · " + esc(sess.user.id) + "</div></div>" +
      '<button class="btn-ghost btn-xs" id="btn-keluar">Keluar</button></div></div>' +
      '<div class="menu-mobile">' + nav + "</div></header>" +
      '<main class="main">' + content + "</main>" +
      '<footer class="footer"><div class="footer-inner">' +
      "<span><b>Uji Tahap 4 — Wawancara</b> Seleksi Calon Dewan Penggalang · Gudep 04.109-04.110</span>" +
      "<span>SMP Negeri 26 Kota Surakarta · Gudep 04.109 &amp; 04.110</span>" +
      "</div></footer>"
    );
  }

  function bindShell() {
    var k = $("#btn-keluar");
    if (k)
      k.addEventListener("click", function () {
        A.call("logout").catch(function () {});
        A.clearSession();
        U = null; SO = null; DAT = null;
        location.hash = "#/login";
      });
  }

  /* ================= router ================= */
  function route() {
    var hash = location.hash || "#/login";
    var parts = hash.replace(/^#\/?/, "").split("/");
    var sess = A.getSession();

    if (U) U.active = false;

    if (!sess) {
      if (parts[0] !== "login") { location.hash = "#/login"; return; }
      return renderLogin();
    }

    var peran = sess.user.peran;
    if (peran !== "admin" && parts[0] === "admin") { location.hash = "#/penguji"; return; }
    if (peran === "admin" && parts[0] === "penguji") { location.hash = "#/admin"; return; }
    if (parts[0] === "login" || parts[0] === "") {
      location.hash = peran === "admin" ? "#/admin" : "#/penguji";
      return;
    }

    if (peran === "admin") {
      if (parts[0] !== "admin") { location.hash = "#/admin"; return; }
      if (parts[1] === "soal") return renderKelolaSoal();
      if (parts[1] === "data") return renderData();
      if (parts[1] === "hasil" && parts[2]) return renderDetail(decodeURIComponent(parts[2]));
      return renderAdmin();
    }
    if (parts[0] !== "penguji") { location.hash = "#/penguji"; return; }
    if (parts[1] === "uji" && parts[2]) return renderUji(decodeURIComponent(parts[2]));
    return renderPenguji();
  }

  /* ================= LOGIN ================= */
  function renderLogin() {
    app.innerHTML =
      '<div class="login-wrap">' +
      '<div class="login-brand">' +
      '<div class="login-blob gold"></div><div class="login-blob white"></div>' +
      '<div class="login-logo-row"><img src="' + (window.WACA_LOGO || "") + '" alt="Lencana WACA" />' +
      '<div><div class="login-wordmark">WACA</div>' +
      '<div class="login-tag">Wawancara Seleksi</div></div></div>' +
      '<div class="login-headline"><div class="gold-rule"></div>' +
      "<h1>Uji Tahap 4 — Wawancara<br />Seleksi Calon Dewan Penggalang</h1>" +
      "<p>Pengisian hasil wawancara oleh Penguji dengan alur percabangan mengikuti "
      + "<b>Alur STOP</b> pada lembar angket, rekap otomatis per aspek, dan rekomendasi keputusan.</p>" +
      '<ul class="feature-list">' +
      '<li><span class="feature-dot">1</span><span>Alur berhenti otomatis (STOP) — pertanyaan tak relevan dilewati</span></li>' +
      '<li><span class="feature-dot">2</span><span>Rekap persentase otomatis 4 aspek + rekomendasi</span></li>' +
      '<li><span class="feature-dot">3</span><span>Keputusan akhir &amp; ekspor PDF oleh Admin</span></li>' +
      "</ul></div>" +
      '<div class="login-copy">Lencana 3D WACA · Wawancara Berkilau · Gudep 04.109 &amp; 04.110</div>' +
      "</div>" +
      '<div class="login-side"><div class="login-card">' +
      '<div class="login-mobile-brand"><img src="' + (window.WACA_LOGO || "") + '" alt="Lencana WACA" />' +
      '<div><div class="brand-title">WACA</div>' +
      '<div class="brand-sub">Wawancara Seleksi</div></div></div>' +
      '<div class="card">' +
      (A.mockActive()
        ? '<div class="demo-badge">⚙ Mode Demo — backend Apps Script belum dipasang</div>'
        : "") +
      "<h2>Masuk</h2>" +
      '<p class="muted small mt-1">Gunakan User ID &amp; password yang dibagikan.</p>' +
      '<form id="login-form" class="stack mt-3" autocomplete="off">' +
      '<div><label class="label">User ID</label>' +
      '<input class="input" id="login-id" placeholder="DGW202601 / admin" required /></div>' +
      '<div><label class="label">Password</label>' +
      '<input class="input" id="login-pw" type="password" placeholder="••••••••" required /></div>' +
      '<div id="login-err"></div>' +
      '<button class="btn-primary btn-block" type="submit" id="login-btn">Masuk</button>' +
      "</form></div>" +
      '<div class="login-note">Masalah akses? Hubungi panitia seleksi<br />© 2026 Panitia Seleksi Dewan Penggalang · Gudep 04.109-04.110</div>' +
      "</div></div></div>";

    $("#login-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = $("#login-btn");
      var errBox = $("#login-err");
      errBox.innerHTML = "";
      btn.disabled = true;
      btn.textContent = "Memeriksa…";
      try {
        var r = await A.call("login", {
          id: $("#login-id").value,
          password: $("#login-pw").value,
        });
        A.saveSession(r.token, r.user);
        location.hash = r.user.peran === "admin" ? "#/admin" : "#/penguji";
        route();
      } catch (err) {
        errBox.innerHTML = '<div class="alert alert-err">' + esc(err.message) + "</div>";
        btn.disabled = false;
        btn.textContent = "Masuk";
      }
    });
    var f = $("#login-id");
    if (f) f.focus();
  }

  /* ================= PENGUJI (daftar) ================= */
  async function renderPenguji() {
    app.innerHTML = bootHtml("Memuat daftar peserta…");
    try {
      var res = await Promise.all([A.call("getPeserta"), A.call("getPenilaianStatus")]);
      var peserta = res[0].list;
      var statusMap = {};
      res[1].list.forEach(function (s) { statusMap[s.pesertaId] = s; });

      var terkirim = res[1].list.filter(function (s) { return s.status === "Terkirim"; }).length;
      var draft = res[1].list.filter(function (s) { return s.status === "Draft"; }).length;
      var belum = peserta.length - res[1].list.length;

      var content =
        '<div class="between mb-3"><div>' +
        '<div class="page-title">Daftar Peserta</div>' +
        '<div class="page-sub">Uji Tahap 4 — Wawancara Seleksi · Gudep 04.109-04.110 Pangkalan SMP Negeri 26 Kota Surakarta</div>' +
        "</div></div>" +
        '<div class="grid-4 mb-3">' +
        stat("Peserta", peserta.length, "terdaftar") +
        stat("Terkirim", terkirim, "hasil wawancara terkirim") +
        stat("Masih Draft", draft, "belum dikirim") +
        stat("Belum Mulai", belum, "belum ada data") +
        "</div>" +
        '<div class="card"><div class="toolbar">' +
        '<div class="row-wrap"><span class="section-title" style="margin:0">Pilih peserta</span></div>' +
        '<input class="input" id="cari" placeholder="Cari nama atau user ID…" /></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th class="num-col">No</th><th>User ID</th><th>Nama Peserta</th><th>Kelas / Regu</th><th>Tanggal</th><th>Status</th></tr></thead>' +
        '<tbody id="tbody"></tbody></table></div></div>';

      app.innerHTML = shell("#/penguji", content);
      bindShell();

      var kini = peserta;
      function baris(list) {
        if (!list.length)
          return '<tr><td colspan="6"><div class="empty">Peserta tidak ditemukan.</div></td></tr>';
        return list
          .map(function (p, i) {
            var st = statusMap[p.id];
            var chip = !st
              ? '<span class="chip c-mute">Belum mulai</span>'
              : st.status === "Terkirim"
                ? '<span class="chip c-ok">Terkirim</span>'
                : '<span class="chip c-warn">Draft</span>';
            return (
              "<tr>" +
              '<td class="num-col">' + (i + 1) + "</td>" +
              '<td class="mono">' + esc(p.id) + "</td>" +
              '<td><a class="cell-name" href="#/penguji/uji/' + encodeURIComponent(p.id) + '">' + esc(p.nama) + "</a>" +
              '<div class="cell-id">Buka halaman uji →</div></td>' +
              "<td>" + esc(p.kelas || "—") + "</td>" +
              "<td>" + C.fmtTanggal(p.tanggal) + "</td>" +
              "<td>" + chip + "</td>" +
              "</tr>"
            );
          })
          .join("");
      }
      function gambar() { $("#tbody").innerHTML = baris(kini); }
      gambar();

      $("#cari").addEventListener("input", function (e) {
        var q = e.target.value.trim().toLowerCase();
        kini = !q
          ? peserta
          : peserta.filter(function (p) {
              return (
                p.nama.toLowerCase().indexOf(q) >= 0 ||
                String(p.id).toLowerCase().indexOf(q) >= 0 ||
                String(p.kelas || "").toLowerCase().indexOf(q) >= 0
              );
            });
        gambar();
      });
    } catch (e) { gagal(e); }
  }

  function stat(label, value, sub) {
    return (
      '<div class="stat-card"><div class="stat-label">' + esc(label) + "</div>" +
      '<div class="stat-value num">' + esc(String(value)) + "</div>" +
      '<div class="stat-sub">' + esc(sub) + "</div></div>"
    );
  }

  /* ================= PENGUJI (uji) ================= */
  async function renderUji(id) {
    // Selalu ambil soal TERBARU — perubahan Admin (tambah/ubah soal) langsung
    // terpakai beserta perhitungannya. Jawaban belum tersimpan tetap dipertahankan.
    var lama = U && U.pesertaId === id ? U : null;
    app.innerHTML = bootHtml("Memuat data uji…");
    try {
      var res = await Promise.all([
        A.call("getPenilaian", { pesertaId: id }),
        A.call("getSoal"),
      ]);
      var r = res[0];
      U = {
        pesertaId: id,
        peserta: r.peserta,
        soal: res[1].list,
        jawaban: r.row ? clone(r.row.jawaban || {}) : {},
        catatan: r.row && r.row.catatan ? clone(r.row.catatan) : { personality: "", keluarga: "", pramuka: "", cita: "", umum: "" },
        row: r.row || null,
        dirty: false,
        tab: null,          // null = bagian berjalan otomatis
        mode: null,         // 'revisi'
        revisiQueue: [],
        revisiKe: null,
        revisiSudah: false,
        loading: false,
        active: true,
      };
      if (lama && lama.dirty) {
        U.jawaban = lama.jawaban;
        U.catatan = lama.catatan;
        U.dirty = true;
        U.tab = lama.tab;
        U.mode = lama.mode;
        U.revisiQueue = lama.revisiQueue;
        U.revisiKe = lama.revisiKe;
        U.revisiSudah = lama.revisiSudah;
        U.revisiTotal = lama.revisiTotal;
      }
      drawUji(false);
    } catch (e) { gagal(e); }
  }

  function ujiFlow() { return C.runFlow(U.soal, U.jawaban); }

  function drawUji(keepScroll) {
    var y = window.scrollY;
    var f = ujiFlow();
    var peserta = U.peserta;
    var row = U.row;

    var tabBagian = f.bagians.map(function (b) {
      var cls = "tab";
      if (b.done) cls += " done";
      if (U.tab === b.bagian || (U.tab === null && b.bagian === f.currentBagian)) cls += " active";
      return '<button class="' + cls + '" data-bagian="' + esc(b.bagian) + '">' + esc(b.bagian) + "</button>";
    }).join("");
    var clsRekap = "tab rekap" + (U.tab === "rekap" ? " active" : "");

    var skor = C.hitungSkor(U.soal, U.jawaban, f);
    var heroOverall =
      skor.overall === null
        ? "—"
        : '<span class="v num">' + skor.overall + '<small>%</small></span>';

    var content =
      '<div class="card mb-3 anim">' +
      '<div class="hero"><img src="' + (window.WACA_LOGO || "") + '" alt="Logo WACA" />' +
      '<div><div class="hero-name">' + esc(peserta.nama) + "</div>" +
      '<div class="hero-meta"><span class="mono">' + esc(peserta.id) + "</span> · " +
      esc(peserta.kelas || "—") + " · " + C.fmtTanggal(peserta.tanggal) + "</div></div>" +
      '<div class="hero-right"><div class="k">Rekap sementara</div>' + heroOverall + "</div></div>" +
      '<div class="tabs" id="tabs">' + tabBagian +
      '<button class="' + clsRekap + '" data-bagian="__rekap">Rekap &amp; Kirim</button></div>' +
      '<div id="card-area">' + cardHtml(f) + "</div></div>" +
      (U.mode === "revisi"
        ? ""
        : '<div class="small muted center">Simpan sebagai Draft setelah setiap bagian — jawaban tidak hilang saat berpindah halaman.</div>');

    app.innerHTML = shell("#/penguji", content);
    bindShell();
    bindTabs();
    bindCard();

    if (keepScroll) window.scrollTo(0, y);
    else {
      var t = $("#tabs");
      if (t) window.scrollTo({ top: Math.max(0, t.offsetTop - 90), behavior: "smooth" });
    }
    U.active = true;
  }

  function bindTabs() {
    $$("#tabs .tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var b = btn.getAttribute("data-bagian");
        U.tab = b === "__rekap" ? "rekap" : b;
        drawUji(false);
      });
    });
  }

  /* ---------- isi kartu ---------- */
  function cardHtml(f) {
    if (U.mode === "revisi") return revisiHtml(f);

    var tab = U.tab;
    if (tab === "rekap" || (tab === null || tab === undefined) && !f.currentBagian) {
      return rekapHtml(f);
    }

    var namaBagian = tab === null || tab === undefined ? f.currentBagian : tab;
    var b = null;
    f.bagians.forEach(function (x) { if (x.bagian === namaBagian) b = x; });

    if (!b) {
      return '<div class="qbody"><div class="empty">Memuat…</div></div>';
    }

    if (b.done) {
      var terjawab = b.asked.length;
      var tampil =
        '<div class="q-done"><div class="emoji">✅</div>' +
        "<h3>Bagian “" + esc(b.bagian) + "” sudah selesai</h3>" +
        '<p class="muted small">' + terjawab + " pertanyaan terjawab"
        + (b.skipped.length ? " · " + b.skipped.length + " dilewati otomatis (STOP)" : "") + "</p>" +
        '<div class="row-wrap mt-3" style="justify-content:center">' +
        '<button class="btn-ghost" data-act="lanjut">Lanjut ke Rekap &amp; Kirim</button></div></div>';
      return '<div class="qbody">' + tampil + "</div>";
    }

    if (b.asked.length === 0 && b.bagian !== f.currentBagian) {
      return (
        '<div class="qbody"><div class="q-done">' +
        '<div class="emoji">🔒</div><h3>Bagian “' + esc(b.bagian) + "” belum terbuka</h3>" +
        '<p class="muted small">Selesaikan bagian sebelumnya terlebih dahulu — alur mengikuti aturan STOP pada lembar angket.</p>' +
        '<div class="row-wrap mt-3" style="justify-content:center">' +
        (f.currentBagian
          ? '<button class="btn-primary" data-act="keberjalan">Ke bagian berjalan</button>'
          : "") +
        "</div></div></div>"
      );
    }

    var soal = null;
    U.soal.forEach(function (s) { if (s.id === b.current) soal = s; });
    if (!soal) return '<div class="qbody"><div class="empty">Memuat…</div></div>';

    var a = U.jawaban[soal.id] || { jawaban: "", teks: "" };
    var no = b.asked.indexOf(soal.id) + 1;
    var skor = C.hitungSkor(U.soal, U.jawaban, f);
    var persenDijawab = Math.round((f.asked.length / (f.asked.length + f.skipped.length + f.pending.length)) * 100) || 0;

    var jawabanBaris =
      '<div class="q-meta">' +
      '<span class="chip c-brand">' + esc(soal.bagian) + "</span>" +
      '<span class="chip">Soal ' + no + " / " + b.asked.length + "</span>" +
      '<span class="chip c-gold">' + esc(C.labelAspek(soal.aspek)) + "</span>" +
      (soal.wajib ? '<span class="chip">Wajib dijawab</span>' : '<span class="chip">Tidak wajib</span>') +
      (soal.dihitung ? "" : '<span class="chip c-mute">tidak dihitung</span>') +
      (f.skips.some(function (s) { return s.from === soal.id && s.skipped.length; })
        ? '<span class="chip c-info">cabang aktif</span>'
        : "") +
      "</div>" +
      '<div class="q-progress"><div style="width:' + persenDijawab + '%"></div></div>' +
      '<p class="q-text">' + esc(soal.tipe === "teks" ? soal.teks + " (jawabannya diisi sebagai teks bebas)" : soal.teks) + "</p>";

    if (soal.tipe === "teks") {
      jawabanBaris +=
        '<div class="q-label">Jawaban tertulis</div>' +
        '<textarea class="textarea" id="teks-terbuka" placeholder="Tulis jawaban…">' + esc(a.teks || "") + "</textarea>" +
        '<div class="q-buttons" style="grid-template-columns:1fr">' +
        '<button class="q-btn ya' + (a.jawaban === "Ya" ? " on" : "") + '" data-jawab="Ya">Simpan Jawaban &amp; Lanjut</button></div>';
    } else {
      jawabanBaris +=
        '<div class="q-label">Pilih jawaban peserta</div>' +
        '<div class="q-buttons">' +
        '<button class="q-btn ya' + (a.jawaban === "Ya" ? " on" : "") + '" data-jawab="Ya">Ya</button>' +
        '<button class="q-btn tidak' + (a.jawaban === "Tidak" ? " on" : "") + '" data-jawab="Tidak">Tidak</button>' +
        '<button class="q-btn ragu' + (a.jawaban === "Ragu-ragu" ? " on" : "") + '" data-jawab="Ragu-ragu">Ragu-ragu</button>' +
        "</div>";
    }

    var sudahSimpan = U.row ? "Data tersimpan · " + (U.row.status === "Terkirim" ? "Terkirim" : "Draft") + " · " + C.fmtWaktu(U.row.timestamp) : "Belum tersimpan";
    jawabanBaris +=
      '<div class="q-foot"><span class="q-hint">Pintasan: <kbd>A</kbd> Ya · <kbd>S</kbd> Tidak · <kbd>D</kbd> Ragu-ragu</span>' +
      '<span>' + esc(sudahSimpan) + (U.dirty ? " · <b style=\"color:#C1121F\">ada perubahan</b>" : "") + "</span></div>";

    return '<div class="qbody">' + jawabanBaris + "</div>";
  }

  function revisiHtml(f) {
    var soal = null;
    U.soal.forEach(function (s) { if (s.id === U.revisiKe) soal = s; });
    if (!soal) return '<div class="qbody"><div class="empty">Memuat…</div></div>';
    var a = U.jawaban[soal.id] || { jawaban: "", teks: "" };
    var sisa = U.revisiQueue.length;

    var body =
      '<div class="qbody">' +
      '<div class="alert alert-warn mb-3">🔍 <b>Tinjauan jawaban Ragu-ragu.</b> ' +
      "Jawaban <i>Ragu-ragu</i> bernilai 50% — putuskan apakah tetap dipertahankan atau diubah menjadi Ya/Tidak.</div>" +
      '<div class="q-meta">' +
      '<span class="chip c-brand">' + esc(soal.bagian) + "</span>" +
      '<span class="chip c-warn">Ragu-ragu perlu ditinjau</span>' +
      '<span class="chip c-gold">' + esc(C.labelAspek(soal.aspek)) + "</span>" +
      '<span class="chip">' + (sisa + 1) + " jawaban ragu tersisa</span></div>" +
      '<div class="q-progress"><div style="width:' +
      Math.round(((U.revisiTotal || 1) - (U.revisiQueue.length + 1)) / (U.revisiTotal || 1) * 100) +
      '%"></div></div>' +
      '<p class="q-text">' + esc(soal.teks) + "</p>" +
      '<div class="q-label">Jawaban saat ini: <b>' + esc(a.jawaban || "—") + "</b></div>" +
      '<div class="q-buttons">' +
      '<button class="q-btn ya" data-revisi="Ya">Ubah jadi Ya</button>' +
      '<button class="q-btn tidak" data-revisi="Tidak">Ubah jadi Tidak</button>' +
      '<button class="q-btn ragu on" data-revisi="Ragu-ragu">Pertahankan Ragu-ragu</button>' +
      "</div>" +
      '<div class="q-foot"><span>Jawaban tidak wajib disempurnakan — pilih sesuai keputusan penguji.</span>' +
      "<span>Tersisa " + (sisa + 1) + " dari " + (U.revisiTotal || 1) + "</span></div>" +
      "</div>";
    return body;
  }

  function rekapHtml(f) {
    var skor = C.hitungSkor(U.soal, U.jawaban, f);
    var belum = f.pending.length + f.asked.filter(function (id) {
      var a = U.jawaban[id];
      var s = null;
      U.soal.forEach(function (x) { if (x.id === id) s = x; });
      return !a || !a.jawaban || (s && s.tipe === "teks" && s.wajib && !(a.teks || "").trim());
    }).length;

    var kartuAspek = skor.aspects
      .map(function (a) {
        var w = a.persen === null ? 0 : a.persen;
        return (
          '<div class="aspect-card"><div class="aspect-head">' +
          '<span class="aspect-name">' + esc(a.label) + "</span>" +
          '<span class="aspect-val" style="color:' + C.warnaPersen(a.persen) + '">' + C.fmtPersen(a.persen) + "</span></div>" +
          '<div class="bar"><div style="width:' + w + '%;background:' + C.warnaPersen(a.persen) + '"></div></div>' +
          '<div class="aspect-note">' + (a.nilai || 0) + "/" + a.totalSoal + " poin" +
          (a.tidakDinilai ? " · " + a.tidakDinilai + " tidak dihitung (dilewati)" : "") +
          " · " + a.terjawab + " terjawab</div></div>"
        );
      })
      .join("");

    var overallBlock =
      skor.overall === null
        ? '<div class="overall-panel"><div><div class="k">Overall</div><div class="r">Belum ada data</div></div><div class="v">—</div></div>'
        : '<div class="overall-panel"><div><div class="k">Overall (rata-rata 4 aspek)</div>' +
          '<div class="r">' + esc(skor.rekomendasi) + "</div></div>" +
          '<div class="v">' + skor.overall + "<span style=\"font-size:18px\">%</span></div></div>";

    var statusRow = U.row
      ? '<div class="row-wrap mt-2"><span class="chip ' + (U.row.status === "Terkirim" ? "c-ok" : "c-warn") + '">' +
        U.row.status + "</span>" +
        '<span class="small muted">Tersimpan ' + C.fmtWaktu(U.row.timestamp) + "</span>" +
        (U.dirty ? '<span class="chip c-brand">ada perubahan belum disimpan</span>' : "") +
        (U.row.status === "Terkirim" && !U.revisiSudah
          ? '<button class="btn-ghost btn-xs" id="btn-revisi">Revisi jawaban</button>'
          : "") +
        "</div>"
      : "";

    var cat = U.catatan;
    var catatan =
      '<div class="mt-3"><div class="section-title">Catatan penguji</div>' +
      '<div class="grid-2">' +
      catatanField("personality", "Catatan Personality / Individu", cat.personality) +
      catatanField("keluarga", "Catatan Dukungan Keluarga", cat.keluarga) +
      catatanField("pramuka", "Catatan Pemahaman Pramuka", cat.pramuka) +
      catatanField("cita", "Catatan Harapan &amp; Cita-cita", cat.cita) +
      "</div>" +
      '<div class="mt-2"><div class="label">Catatan umum</div>' +
      '<textarea class="textarea" data-cat="umum" placeholder="Catatan keseluruhan untuk bahan rapat panitia…">' + esc(cat.umum || "") + "</textarea></div></div>";

    var belumAlert = belum > 0
      ? '<div class="alert alert-warn mt-3">Masih ada <b>' + belum + "</b> pertanyaan yang belum terjawab — jawab dulu seluruh bagian sebelum mengirim hasil.</div>"
      : '<div class="alert alert-ok mt-3">Semua bagian sudah terjawab. Silakan simpan sebagai Draft atau kirim hasil.</div>';

    var tombol =
      '<div class="row-wrap mt-3">' +
      '<button class="btn-ghost" id="btn-draft">Simpan Draft</button>' +
      '<button class="btn-primary" id="btn-kirim"' + (belum > 0 ? " disabled" : "") + ">Kirim Hasil</button>" +
      '<button class="btn-ghost" id="btn-lanjut" style="display:' + (belum > 0 ? "" : "none") + '">Lanjut menjawab</button>' +
      "</div>" +
      '<div class="small muted mt-2">Tombol <b>Draft</b> bisa dipakai kapan saja (menyimpan progres). ' +
      "<b>Kirim Hasil</b> mengunci hasil untuk Admin" + (U.revisiSudah ? " — revisi sudah dilakukan." : ".");

    return (
      '<div class="qbody">' +
      '<div class="q-meta"><span class="chip c-brand">Rekap &amp; Kirim</span>' +
      '<span class="chip">' + f.asked.length + " terjawab</span>" +
      '<span class="chip c-mute">' + f.skipped.length + " dilewati STOP</span>" +
      '<span class="chip">' + f.pending.length + " belum terjawab</span></div>" +
      '<div class="grid-4 mt-2">' + kartuAspek + "</div>" +
      '<div class="mt-3">' + overallBlock + "</div>" +
      statusRow +
      belumAlert +
      catatan +
      tombol +
      "</div>"
    );
  }

  function catatanField(key, label, val) {
    return (
      '<div><div class="label">' + label + "</div>" +
      '<textarea class="textarea" data-cat="' + key + '" placeholder="Catatan aspek ini…">' +
      esc(val || "") + "</textarea></div>"
    );
  }

  function bindCard() {
    var area = $("#card-area");
    if (!area) return;

    $$("[data-act]", area).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var act = btn.getAttribute("data-act");
        if (act === "lanjut") { U.tab = "rekap"; drawUji(false); }
        if (act === "keberjalan") { U.tab = null; drawUji(false); }
      });
    });

    $$("[data-jawab]", area).forEach(function (btn) {
      btn.addEventListener("click", function () {
        jawab(btn.getAttribute("data-jawab"));
      });
    });

    $$("[data-revisi]", area).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var j = btn.getAttribute("data-revisi");
        if (!U.revisiKe) return;
        var cur = U.jawaban[U.revisiKe] || { jawaban: "", teks: "" };
        U.jawaban[U.revisiKe] = { jawaban: j, teks: cur.teks || "" };
        U.dirty = true;
        if (U.revisiQueue.length) {
          U.revisiKe = U.revisiQueue.shift();
        } else {
          U.mode = null;
          U.revisiKe = null;
          U.revisiSudah = true;
          var f = ujiFlow();
          toast(
            f.done
              ? "Tinjauan selesai — tidak ada pertanyaan tertunda. Simpan kembali hasilnya."
              : "Tinjauan selesai — lanjutkan pertanyaan berikutnya.",
            "ok"
          );
        }
        drawUji(true);
      });
    });

    var ta = $("#teks-terbuka", area);
    if (ta) {
      ta.addEventListener("input", function () {
        var soalId = currentSoalId();
        if (!soalId) return;
        var cur = U.jawaban[soalId] || { jawaban: "", teks: "" };
        U.jawaban[soalId] = { jawaban: cur.jawaban, teks: ta.value };
        U.dirty = true;
      });
      if (ta.value === "") ta.focus();
    }

    $$("textarea[data-cat]", area).forEach(function (t) {
      t.addEventListener("input", function () {
        U.catatan[t.getAttribute("data-cat")] = t.value;
        U.dirty = true;
      });
    });

    var bd = $("#btn-draft", area);
    if (bd) bd.addEventListener("click", function () { simpanUji("Draft"); });
    var bk = $("#btn-kirim", area);
    if (bk) bk.addEventListener("click", function () { simpanUji("Terkirim"); });
    var bl = $("#btn-lanjut", area);
    if (bl)
      bl.addEventListener("click", function () {
        U.tab = null;
        drawUji(false);
      });
    var br = $("#btn-revisi", area);
    if (br)
      br.addEventListener("click", function () {
        mulaiRevisi();
      });
  }

  function currentSoalId() {
    var f = ujiFlow();
    if (U.tab === "rekap" || !f.currentBagian) return f.current;
    if (U.tab === f.currentBagian) return f.current;
    return null;
  }

  function jawab(j) {
    if (!U || U.loading || U.mode === "revisi") return;
    if (U.tab === "rekap") return;
    var sid = currentSoalId();
    if (!sid) return;
    var soal = null;
    U.soal.forEach(function (s) { if (s.id === sid) soal = s; });
    if (!soal) return;
    if (soal.tipe === "teks") {
      var ta = $("#teks-terbuka");
      var cur = U.jawaban[sid] || { jawaban: "", teks: "" };
      U.jawaban[sid] = { jawaban: j, teks: ta ? ta.value : cur.teks || "" };
    } else {
      var cur2 = U.jawaban[sid] || { jawaban: "", teks: "" };
      U.jawaban[sid] = { jawaban: j, teks: cur2.teks || "" };
    }
    U.dirty = true;

    // cek STOP: soal berikutnya yang dilewati
    var f2 = ujiFlow();
    var adaLewat = null;
    f2.skips.forEach(function (s) { if (s.from === sid && s.skipped.length) adaLewat = s; });

    U.tab = null; // selalu kembali ke bagian berjalan
    drawUji(true);

    if (adaLewat) {
      toast(
        "Alur berhenti (STOP) — " + adaLewat.skipped.length +
        " pertanyaan berikutnya dilewati: " + adaLewat.skipped.join(", "),
        "info"
      );
    }
  }

  function mulaiRevisi() {
    var f = ujiFlow();
    var ragu = f.asked.filter(function (id) {
      var a = U.jawaban[id];
      return a && a.jawaban === "Ragu-ragu";
    });
    if (!ragu.length) {
      toast("Tidak ada jawaban Ragu-ragu untuk ditinjau.", "info");
      return;
    }
    U.mode = "revisi";
    U.revisiTotal = ragu.length;
    U.revisiQueue = ragu.slice(1);
    U.revisiKe = ragu[0];
    var bname = "";
    var soal = null;
    U.soal.forEach(function (s) { if (s.id === U.revisiKe) soal = s; });
    bname = soal ? soal.bagian : null;
    U.tab = bname;
    drawUji(false);
  }

  async function simpanUji(status) {
    if (!U || U.loading) return;
    var f = ujiFlow();

    if (status === "Terkirim" && !f.done) {
      toast("Semua bagian harus selesai dijawab sebelum mengirim hasil", "err");
      return;
    }

    // cek ragu-ragu sebelum kirim
    if (status === "Terkirim" && !U.revisiSudah) {
      var ragu = f.asked.filter(function (id) {
        var a = U.jawaban[id];
        return a && a.jawaban === "Ragu-ragu";
      });
      if (ragu.length) {
        // simpan dulu sebagai progres, lalu ajukan tinjauan
        try {
          await kirimKe("Draft");
        } catch (e) { gagal(e); return; }
        mulaiRevisi();
        toast(
          "Hasil disimpan. Tinjauan " + ragu.length + " jawaban Ragu-ragu diperlukan sebelum dikirim.",
          "info"
        );
        return;
      }
    }

    try {
      await kirimKe(status);
      U.dirty = false;
      if (status === "Terkirim") {
        toast("Hasil wawancara berhasil dikirim ke Admin 🎉", "ok");
      } else {
        toast("Draft berhasil disimpan", "ok");
      }
      drawUji(true);
    } catch (e) {
      gagal(e);
    }
  }

  async function kirimKe(status) {
    U.loading = true;
    try {
      var r = await A.call("simpanPenilaian", {
        pesertaId: U.pesertaId,
        jawaban: U.jawaban,
        catatan: U.catatan,
        status: status,
      });
      U.row = {
        status: r.status,
        timestamp: new Date().toISOString(),
        jawaban: clone(U.jawaban),
        catatan: clone(U.catatan),
      };
      return r;
    } finally {
      U.loading = false;
    }
  }

  /* keyboard pintasan */
  document.addEventListener("keydown", function (e) {
    if (!U || !U.active || U.loading) return;
    if (U.tab === "rekap" || U.mode === "revisi") return;
    var t = e.target;
    if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = (e.key || "").toLowerCase();
    if (k === "a") { e.preventDefault(); jawab("Ya"); }
    else if (k === "s") { e.preventDefault(); jawab("Tidak"); }
    else if (k === "d") { e.preventDefault(); jawab("Ragu-ragu"); }
  });

  window.addEventListener("beforeunload", function (e) {
    if (U && U.dirty && U.active) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  /* ================= ADMIN: ringkasan ================= */
  var ADMIN_STATE = { q: "", sort: "persen" };

  async function renderAdmin() {
    app.innerHTML = bootHtml("Memuat ringkasan…");
    try {
      var r = await A.call("getHasil");
      var stats = r.stats;
      var data = r.data;

      var content =
        '<div class="between mb-3"><div>' +
        '<div class="page-title">Ringkasan Hasil</div>' +
        '<div class="page-sub">Rekap wawancara seluruh peserta · perbarui otomatis setiap kali penguji mengirim hasil</div></div>' +
        '<div class="row-wrap">' +
        '<button class="btn-ghost" id="btn-export">⬇ Ekspor PDF Rekap</button></div></div>' +
        '<div class="grid-4 mb-3">' +
        stat("Peserta", stats.totalPeserta, stats.pesertaAktif + " aktif") +
        stat("Penguji", stats.totalPenguji, "akun aktif") +
        stat("Terkirim", stats.totalTerkirim, stats.totalDraft + " masih draft") +
        stat("Rata-rata", stats.rataRataOverall === null ? "—" : stats.rataRataOverall + "%", "skor keseluruhan") +
        "</div>" +
        '<div class="card"><div class="toolbar">' +
        '<input class="input" id="cari-admin" placeholder="Cari nama peserta atau user ID…" style="max-width:320px" />' +
        '<div class="sortbtns">Urutkan:' +
        '<button class="sortbtn" data-sort="persen">Skor tertinggi</button>' +
        '<button class="sortbtn" data-sort="nama">Nama A–Z</button>' +
        '<button class="sortbtn" data-sort="keputusan">Keputusan</button></div></div>' +
        '<div class="table-wrap"><table class="table" style="min-width:980px"><thead><tr>' +
        '<th>Peserta</th><th class="num-col">Terkirim</th><th class="num-col">Personality</th>' +
        '<th class="num-col">Keluarga</th><th class="num-col">Pramuka</th><th class="num-col">Cita-cita</th>' +
        '<th class="num-col">Overall</th><th>Rekomendasi</th><th>Keputusan</th></tr></thead>' +
        '<tbody id="tbody-admin"></tbody></table></div></div>';

      app.innerHTML = shell("#/admin", content);
      bindShell();

      function terfilter() {
        var list = data.slice();
        var q = ADMIN_STATE.q.trim().toLowerCase();
        if (q) {
          list = list.filter(function (x) {
            return (
              x.peserta.nama.toLowerCase().indexOf(q) >= 0 ||
              String(x.peserta.id).toLowerCase().indexOf(q) >= 0
            );
          });
        }
        if (ADMIN_STATE.sort === "nama") {
          list.sort(function (a, b) { return a.peserta.nama.localeCompare(b.peserta.nama, "id"); });
        } else if (ADMIN_STATE.sort === "keputusan") {
          list.sort(function (a, b) {
            var ka = a.keputusan ? a.keputusan.keputusan : "";
            var kb = b.keputusan ? b.keputusan.keputusan : "";
            return ka.localeCompare(kb, "id") || (b.agregat.overall || 0) - (a.agregat.overall || 0);
          });
        } else {
          list.sort(function (a, b) {
            return (b.agregat.overall === null ? -1 : b.agregat.overall) -
                   (a.agregat.overall === null ? -1 : a.agregat.overall);
          });
        }
        return list;
      }

      function baris() {
        var list = terfilter();
        if (!list.length)
          return '<tr><td colspan="9"><div class="empty">Tidak ada peserta yang cocok.</div></td></tr>';
        return list
          .map(function (x) {
            var p = x.peserta, ag = x.agregat;
            function sel(key) {
              var cur = x.keputusan && x.keputusan.keputusan === key ? " selected" : "";
              return '<option value="' + key + '"' + cur + ">" + key + "</option>";
            }
            var belum = x.terkirim === 0;
            return (
              "<tr>" +
              '<td><a class="cell-name" href="#/admin/hasil/' + encodeURIComponent(p.id) + '">' + esc(p.nama) + "</a>" +
              '<div class="cell-id">' + esc(p.id) + " · " + esc(p.kelas || "—") + "</div></td>" +
              '<td class="num-col">' + (belum ? "—" : x.terkirim) + "</td>" +
              ag.aspects.map(function (a) {
                return '<td class="num-col bold" style="color:' + C.warnaPersen(a.persen) + '">' + C.fmtPersen(a.persen) + "</td>";
              }).join("") +
              '<td class="num-col bold" style="font-size:15px">' + (ag.overall === null ? "—" : ag.overall + "%") + "</td>" +
              '<td><span class="chip ' + C.chipRekom(ag.rekomendasi) + '">' + esc(ag.rekomendasi) + "</span></td>" +
              '<td><select class="input" data-kep="' + esc(p.id) + '" style="padding:6px 10px;font-size:13px;min-width:130px">' +
              '<option value="">— belum —</option>' + sel("Lulus") + sel("Tidak Lulus") + sel("Cadangan") +
              "</select></td>" +
              "</tr>"
            );
          })
          .join("");
      }

      function gambar() { $("#tbody-admin").innerHTML = baris(); }
      gambar();

      $$(".sortbtn").forEach(function (b) {
        if (b.getAttribute("data-sort") === ADMIN_STATE.sort) b.classList.add("active");
        b.addEventListener("click", function () {
          ADMIN_STATE.sort = b.getAttribute("data-sort");
          $$(".sortbtn").forEach(function (x) { x.classList.remove("active"); });
          b.classList.add("active");
          gambar();
        });
      });

      $("#cari-admin").addEventListener("input", function (e) {
        ADMIN_STATE.q = e.target.value;
        gambar();
      });

      $("#tbody-admin").addEventListener("change", async function (e) {
        var sel = e.target;
        var pid = sel.getAttribute && sel.getAttribute("data-kep");
        if (!pid) return;
        sel.disabled = true;
        try {
          await A.call("simpanKeputusan", { pesertaId: pid, keputusan: sel.value, catatan: "" });
          toast("Keputusan peserta diperbarui", "ok");
          var found = data.filter(function (x) { return x.peserta.id === pid; })[0];
          if (found) {
            found.keputusan = sel.value
              ? { pesertaId: pid, keputusan: sel.value, catatan: "", timestamp: new Date().toISOString(), oleh: "admin" }
              : null;
          }
        } catch (err) {
          toast(err.message, "err");
          gambar();
        } finally {
          sel.disabled = false;
        }
      });

      $("#btn-export").addEventListener("click", async function () {
        var btn = this;
        btn.disabled = true;
        btn.textContent = "Menyiapkan…";
        try {
          var rows = terfilter().map(function (x) {
            var persen = {};
            x.agregat.aspects.forEach(function (a) { persen[a.key] = a.persen; });
            return {
              peserta: x.peserta,
              terkirim: x.terkirim,
              persen: persen,
              overall: x.agregat.overall,
              rekomendasi: x.agregat.rekomendasi,
              keputusan: x.keputusan ? x.keputusan.keputusan : "",
            };
          });
          await window.WACA_PDF.rekap({ rows: rows, stats: stats });
          toast("PDF rekap berhasil diunduh", "ok");
        } catch (err) {
          gagal(err);
        } finally {
          btn.disabled = false;
          btn.textContent = "⬇ Ekspor PDF Rekap";
        }
      });
    } catch (e) { gagal(e); }
  }

  /* ================= ADMIN: kelola soal ================= */
  async function renderKelolaSoal() {
    app.innerHTML = bootHtml("Memuat bank soal…");
    try {
      var r = await A.call("getSoal");
      SO = { list: r.list, editing: null, draft: null, err: "" };
      gambarSoal();
    } catch (e) { gagal(e); }
  }

  function bagianDari(list) {
    var out = [];
    list.forEach(function (s) { if (out.indexOf(s.bagian) === -1) out.push(s.bagian); });
    return out;
  }

  function draftBaru(bagian) {
    var urut = 1;
    SO.list.forEach(function (s) { if (s.bagian === bagian && s.urutan >= urut) urut = s.urutan + 1; });
    return {
      id: "", bagian: bagian, aspek: "personality", urutan: urut, teks: "",
      tipe: "pilihan", wajib: true, dihitung: true,
      nextYa: "", nextTidak: "", nextRagu: "", aktif: true,
    };
  }

  function gambarSoal() {
    var bagians = bagianDari(SO.list);
    var total = SO.list.length;
    var aktif = SO.list.filter(function (s) { return s.aktif; }).length;

    var content =
      '<div class="between mb-3"><div>' +
      '<div class="page-title">Kelola Soal</div>' +
      '<div class="page-sub">' + total + " soal · " + aktif + " aktif · soal bisa disusun ulang oleh Admin</div></div>" +
      '<div class="row-wrap"><button class="btn-ghost" id="btn-reset">↺ Reset ke bawaan</button></div></div>' +
      '<div class="card card-pad mb-3"><div class="row-wrap">' +
      '<div class="grow"><b>Alur berhenti (STOP):</b> <span class="muted small">jawaban "Tidak" / "Ragu-ragu" pada pertanyaan pemicu melompati cabang dalam — atur lewat kolom <i>Jika Ya / Jika Tidak / Jika Ragu</i>.</span></div>' +
      "</div></div>" +
      bagians
        .map(function (bn) {
          var soal = SO.list.filter(function (s) { return s.bagian === bn; })
            .sort(function (a, b) { return a.urutan - b.urutan || String(a.id).localeCompare(String(b.id)); });
          return (
            '<div class="card mb-3"><div class="bagian-head">' +
            '<div><div class="t">' + esc(bn) + "</div>" +
            '<div class="n">' + soal.length + " soal</div></div>" +
            '<button data-tambah="' + esc(bn) + '">+ Tambah Soal</button></div>' +
            soal.map(itemSoalHtml).join("") +
            (SO.editing && SO.editing.bagian === bn ? formSoalHtml() : "") +
            "</div>"
          );
        })
        .join("");

    app.innerHTML = shell("#/admin/soal", content);
    bindShell();

    $$("[data-edit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-edit");
        var s = null;
        SO.list.forEach(function (x) { if (x.id === id) s = x; });
        if (!s) return;
        SO.editing = { id: s.id, bagian: s.bagian };
        SO.draft = clone(s);
        SO.err = "";
        gambarSoal();
        scrollKeForm();
      });
    });

    $$("[data-hapus]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        var id = btn.getAttribute("data-hapus");
        if (!confirm("Hapus soal " + id + "? Jawaban tersimpan tidak ikut terhapus.")) return;
        btn.disabled = true;
        try {
          await A.call("hapusSoal", { id: id });
          toast("Soal " + id + " dihapus", "ok");
          SO.list = SO.list.filter(function (s) { return s.id !== id; });
          if (SO.editing && SO.editing.id === id) { SO.editing = null; SO.draft = null; }
          gambarSoal();
        } catch (e) {
          btn.disabled = false;
          toast(e.message, "err");
        }
      });
    });

    $$("[data-tambah]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        SO.editing = { id: "__BARU__", bagian: btn.getAttribute("data-tambah") };
        SO.draft = draftBaru(btn.getAttribute("data-tambah"));
        SO.err = "";
        gambarSoal();
        scrollKeForm();
      });
    });

    if (SO.editing) bindFormSoal();

    var reset = $("#btn-reset");
    if (reset)
      reset.addEventListener("click", async function () {
        if (!confirm("Reset SEMUA soal ke data bawaan? Perubahan soal Anda akan hilang (jawaban peserta tidak terpengaruh).")) return;
        reset.disabled = true;
        try {
          var r = await A.call("resetSoal");
          SO.list = r.list || [];
          SO.editing = null; SO.draft = null;
          toast("Soal direset ke bawaan (" + (r.list ? r.list.length : 0) + " soal)", "ok");
          gambarSoal();
        } catch (e) {
          reset.disabled = false;
          toast(e.message, "err");
        }
      });
  }

  function itemSoalHtml(s) {
    var editing = SO.editing && SO.editing.id === s.id;
    var cabang =
      s.tipe === "teks"
        ? "jawaban teks bebas → lanjut"
        : "Ya → " + (s.nextYa || "lanjut") + " · Tidak → " + (s.nextTidak || "lanjut") +
          " · Ragu → " + (s.nextRagu || "lanjut");
    return (
      '<div class="soal-item"' + (editing ? ' style="background:rgba(193,18,31,.03)"' : "") + ">" +
      '<div class="row-wrap" style="align-items:flex-start">' +
      '<div class="soal-id' + (s.aktif ? "" : " off") + '">' + esc(s.id) + "</div>" +
      '<div class="grow">' +
      '<div class="row-wrap"><span class="chip">' + esc(s.bagian) + "</span>" +
      '<span class="chip c-gold">' + esc(C.labelAspek(s.aspek)) + "</span>" +
      '<span class="chip">' + (s.tipe === "teks" ? "teks" : "pilihan") + "</span>" +
      '<span class="chip">urutan ' + s.urutan + "</span>" +
      (s.wajib ? "" : '<span class="chip c-mute">tidak wajib</span>') +
      (s.dihitung ? "" : '<span class="chip c-mute">tak dihitung</span>') +
      (s.aktif ? '<span class="chip c-ok">aktif</span>' : '<span class="chip c-bad">nonaktif</span>') +
      "</div>" +
      '<div class="soal-teks">' + esc(s.teks) + "</div>" +
      '<div class="soal-branch">' + esc(cabang) + "</div></div>" +
      '<div class="row">' +
      '<button class="btn-ghost btn-xs" data-edit="' + esc(s.id) + '">' + (editing ? "Tutup" : "Ubah") + "</button>" +
      '<button class="btn-danger btn-xs" data-hapus="' + esc(s.id) + '">Hapus</button></div></div>' +
      "</div>"
    );
  }

  function formSoalHtml() {
    var d = SO.draft;
    var baru = SO.editing.id === "__BARU__";
    var kandidat = SO.list.filter(function (s) { return s.bagian === d.bagian && s.id !== d.id; });

    function opsiCabang(val) {
      var out = '<option value="">— lanjut ke soal berikutnya —</option>';
      out += '<option value="SELESAI"' + (String(val).toUpperCase() === "SELESAI" ? " selected" : "") + ">SELESAI (akhiri bagian)</option>";
      kandidat.forEach(function (s) {
        out += '<option value="' + esc(s.id) + '"' + (val === s.id ? " selected" : "") + ">" +
          esc(s.id) + " — " + esc(s.teks.slice(0, 44)) + (s.teks.length > 44 ? "…" : "") + "</option>";
      });
      return out;
    }

    return (
      '<div class="soal-edit" id="form-soal">' +
      '<div class="section-title">' + (baru ? "Tambah soal baru di " + esc(d.bagian) : "Ubah soal " + esc(d.id)) + "</div>" +
      (SO.err ? '<div class="alert alert-err mb-2">' + esc(SO.err) + "</div>" : "") +
      '<div class="form-grid">' +
      "<div><label class=\"label\">User ID Soal</label>" +
      '<input class="input mono" id="f-id" value="' + esc(d.id) + '" placeholder="otomatis bila kosong" ' +
      (baru ? "" : "disabled ") + "/></div>" +
      "<div><label class=\"label\">Bagian</label>" +
      '<select class="input" id="f-bagian" ' + (baru ? "" : "disabled ") + ">" +
      bagianDari(SO.list).map(function (b) {
        return '<option value="' + esc(b) + '"' + (d.bagian === b ? " selected" : "") + ">" + esc(b) + "</option>";
      }).join("") +
      (bagianDari(SO.list).indexOf(d.bagian) === -1 ? '<option selected>' + esc(d.bagian) + "</option>" : "") +
      "</select></div>" +
      "<div><label class=\"label\">Aspek (4 hal)</label>" +
      '<select class="input" id="f-aspek">' +
      C.ASPEKS.map(function (a) {
        return '<option value="' + a.key + '"' + (d.aspek === a.key ? " selected" : "") + ">" + esc(a.label) + "</option>";
      }).join("") + "</select></div>" +
      '<div><label class="label">Nomor urut</label>' +
      '<input class="input" id="f-urutan" type="number" min="1" value="' + d.urutan + '" /></div>' +
      "</div>" +
      '<div class="mt-2"><label class="label">Teks pertanyaan</label>' +
      '<textarea class="textarea" id="f-teks">' + esc(d.teks) + "</textarea></div>" +
      '<div class="form-grid mt-2">' +
      "<div><label class=\"label\">Tipe jawaban</label>" +
      '<select class="input" id="f-tipe">' +
      '<option value="pilihan"' + (d.tipe === "pilihan" ? " selected" : "") + ">Pilihan Ya / Tidak / Ragu-ragu</option>" +
      '<option value="teks"' + (d.tipe === "teks" ? " selected" : "") + ">Teks bebas (wawancara terbuka)</option>" +
      "</select></div>" +
      '<div><label class="label">Opsi</label><div class="row-wrap" style="gap:16px;padding-top:6px">' +
      '<label class="check"><input type="checkbox" id="f-wajib"' + (d.wajib ? " checked" : "") + " /> Wajib</label>" +
      '<label class="check"><input type="checkbox" id="f-dihitung"' + (d.dihitung ? " checked" : "") + " /> Dihitung dalam persen</label>" +
      '<label class="check"><input type="checkbox" id="f-aktif"' + (d.aktif ? " checked" : "") + " /> Aktif</label>" +
      "</div></div></div>" +
      '<div class="section-title mt-3">Cabang STOP (hanya untuk pilihan)</div>' +
      '<div class="form-grid">' +
      '<div><label class="label">Jika Ya →</label><select class="input" id="f-ya">' + opsiCabang(d.nextYa) + "</select></div>" +
      '<div><label class="label">Jika Tidak →</label><select class="input" id="f-tidak">' + opsiCabang(d.nextTidak) + "</select></div>" +
      '<div><label class="label">Jika Ragu-ragu →</label><select class="input" id="f-ragu">' + opsiCabang(d.nextRagu) + "</select></div>" +
      "</div>" +
      '<div class="row-wrap mt-3"><button class="btn-primary" id="f-simpan">Simpan Soal</button>' +
      '<button class="btn-ghost" id="f-batal">Batal</button></div>' +
      "</div>"
    );
  }

  function scrollKeForm() {
    var f = $("#form-soal");
    if (f) f.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function bindFormSoal() {
    var batal = $("#f-batal");
    if (batal)
      batal.addEventListener("click", function () {
        SO.editing = null; SO.draft = null; SO.err = "";
        gambarSoal();
      });

    var simpan = $("#f-simpan");
    if (!simpan) return;
    simpan.addEventListener("click", async function () {
      var d = SO.draft;
      var payload = {
        editId: SO.editing.id === "__BARU__" ? "" : SO.editing.id,
        id: $("#f-id").value.trim(),
        bagian: $("#f-bagian").value,
        aspek: $("#f-aspek").value,
        urutan: Number($("#f-urutan").value),
        teks: $("#f-teks").value,
        tipe: $("#f-tipe").value,
        wajib: $("#f-wajib").checked,
        dihitung: $("#f-dihitung").checked,
        aktif: $("#f-aktif").checked,
        nextYa: $("#f-ya").value,
        nextTidak: $("#f-tidak").value,
        nextRagu: $("#f-ragu").value,
      };
      simpan.disabled = true;
      try {
        var r = await A.call("simpanSoal", payload);
        toast("Soal " + r.soal.id + " tersimpan", "ok");
        SO.editing = null; SO.draft = null; SO.err = "";
        var loaded = await A.call("getSoal");
        SO.list = loaded.list;
        gambarSoal();
      } catch (e) {
        simpan.disabled = false;
        SO.err = e.message;
        gambarSoal();
        scrollKeForm();
      }
    });
  }

  /* ================= ADMIN: data peserta & pengguna ================= */
  async function renderData() {
    if (!DAT) DAT = { tab: "peserta", peserta: [], pengguna: [], editId: null, draft: null, err: "", tambah: false };
    app.innerHTML = bootHtml("Memuat data…");
    try {
      var res = await Promise.all([A.call("getPeserta"), A.call("getPengguna")]);
      DAT.peserta = res[0].list;
      DAT.pengguna = res[1].list;
      gambarData();
    } catch (e) { gagal(e); }
  }

  function gambarData() {
    var tab = DAT.tab;
    var content =
      '<div class="between mb-3"><div>' +
      '<div class="page-title">Data Peserta &amp; Pengguna</div>' +
      '<div class="page-sub">User ID tidak boleh duplikat · password penguji bawaan 12345678</div></div>' +
      '<div class="row-wrap">' +
      '<button class="btn-primary" id="btn-tambah">+ Tambah ' + (tab === "peserta" ? "Peserta" : "Pengguna") + "</button></div></div>" +
      '<div class="row-wrap mb-3" style="gap:8px">' +
      '<button class="tabbtn' + (tab === "peserta" ? " active" : "") + '" data-tab="peserta">Data Peserta (' + DAT.peserta.length + ")</button>" +
      '<button class="tabbtn' + (tab === "pengguna" ? " active" : "") + '" data-tab="pengguna">Data Pengguna (' + DAT.pengguna.length + ")</button>" +
      "</div>" +
      '<div class="card">' +
      (DAT.err ? '<div style="padding:12px 16px"><div class="alert alert-err">' + esc(DAT.err) + "</div></div>" : "") +
      (tab === "peserta" ? tabelPeserta() : tabelPengguna()) +
      "</div>";

    app.innerHTML = shell("#/admin/data", content);
    bindShell();

    $$("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () {
        DAT.tab = b.getAttribute("data-tab");
        DAT.editId = null; DAT.draft = null; DAT.err = ""; DAT.tambah = false;
        gambarData();
      });
    });

    var tambah = $("#btn-tambah");
    if (tambah)
      tambah.addEventListener("click", function () {
        DAT.tambah = true;
        DAT.editId = null;
        DAT.err = "";
        DAT.draft = DAT.tab === "peserta"
          ? { id: "", nama: "", kelas: "", tanggal: hariIni(), catatan: "", aktif: true }
          : { id: "", nama: "", password: "12345678", peran: "penguji", aktif: true };
        gambarData();
        scrollKeForm();
      });

    $$("[data-edit]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-edit");
        var src = null;
        (DAT.tab === "peserta" ? DAT.peserta : DAT.pengguna).forEach(function (x) { if (x.id === id) src = x; });
        if (!src) return;
        DAT.editId = id;
        DAT.tambah = false;
        DAT.err = "";
        DAT.draft = clone(src);
        gambarData();
        scrollKeForm();
      });
    });

    $$("[data-hapus]").forEach(function (b) {
      b.addEventListener("click", async function () {
        var id = b.getAttribute("data-hapus");
        var nama = DAT.tab === "peserta" ? "peserta " + id : "pengguna " + id;
        var extra = DAT.tab === "peserta" ? " Seluruh data penilaian peserta ini ikut terhapus." : " Seluruh penilaian penguji ini ikut terhapus.";
        if (!confirm("Hapus " + nama + "?" + extra)) return;
        b.disabled = true;
        try {
          await A.call(DAT.tab === "peserta" ? "hapusPeserta" : "hapusPengguna", { id: id });
          toast("Data dihapus", "ok");
          await renderData();
        } catch (e) {
          b.disabled = false;
          DAT.err = e.message;
          gambarData();
        }
      });
    });

    var batal = $("#f-batal");
    if (batal)
      batal.addEventListener("click", function () {
        DAT.editId = null; DAT.tambah = false; DAT.draft = null; DAT.err = "";
        gambarData();
      });

    var simpan = $("#f-simpan");
    if (simpan)
      simpan.addEventListener("click", async function () {
        var aksi = DAT.tab === "peserta" ? "simpanPeserta" : "simpanPengguna";
        var payload = Object.assign({}, DAT.draft);
        payload.editId = DAT.editId || "";
        simpan.disabled = true;
        try {
          await A.call(aksi, payload);
          toast("Data tersimpan", "ok");
          DAT.editId = null; DAT.tambah = false; DAT.draft = null; DAT.err = "";
          await renderData();
        } catch (e) {
          simpan.disabled = false;
          DAT.err = e.message;
          gambarData();
          scrollKeForm();
        }
      });

    bindDraftInputs();
  }

  function bindDraftInputs() {
    $$("[data-field]").forEach(function (inp) {
      var ev = inp.type === "checkbox" ? "change" : "input";
      inp.addEventListener(ev, function () {
        var f = inp.getAttribute("data-field");
        DAT.draft[f] = inp.type === "checkbox" ? inp.checked : inp.value;
      });
    });
  }

  function hariIni() {
    var d = new Date();
    var m = ("0" + (d.getMonth() + 1)).slice(-2);
    var hari = ("0" + d.getDate()).slice(-2);
    return d.getFullYear() + "-" + m + "-" + hari;
  }

  function formRow(fields) {
    return (
      '<tr style="background:rgba(193,18,31,.04)"><td colspan="7">' +
      '<div class="form-grid">' + fields + "</div>" +
      '<div class="row-wrap mt-2"><button class="btn-primary btn-xs" id="f-simpan">Simpan</button>' +
      '<button class="btn-ghost btn-xs" id="f-batal">Batal</button></div>' +
      "</td></tr>"
    );
  }

  function tabelPeserta() {
    var rows = [];
    rows.push(
      '<tr><th class="num-col">No</th><th>User ID</th><th>Nama</th><th>Kelas / Regu</th><th>Tanggal</th><th>Status</th><th></th></tr>'
    );
    if (DAT.tambah || DAT.editId) {
      var d = DAT.draft;
      rows.push(
        formRow(
          '<div><label class="label">User ID</label><input class="input mono" data-field="id" value="' + esc(d.id) + '" ' + (DAT.editId ? "disabled" : "") + ' placeholder="DGW202647" /></div>' +
          '<div><label class="label">Nama lengkap</label><input class="input" data-field="nama" value="' + esc(d.nama) + '" /></div>' +
          '<div><label class="label">Kelas / Regu</label><input class="input" data-field="kelas" value="' + esc(d.kelas || "") + '" placeholder="8A / Regu Merah" /></div>' +
          '<div><label class="label">Tanggal seleksi</label><input class="input" type="date" data-field="tanggal" value="' + esc(d.tanggal || "") + '" /></div>' +
          '<div><label class="label">Catatan</label><input class="input" data-field="catatan" value="' + esc(d.catatan || "") + '" /></div>' +
          '<div><label class="label">Status</label><label class="check" style="padding-top:9px"><input type="checkbox" data-field="aktif" ' + (d.aktif !== false ? "checked" : "") + " /> Aktif</label></div>"
        )
      );
    }
    DAT.peserta.forEach(function (p, i) {
      if (DAT.editId === p.id) return; // sudah jadi form
      rows.push(
        "<tr>" +
        '<td class="num-col">' + (i + 1) + "</td>" +
        '<td class="mono">' + esc(p.id) + "</td>" +
        '<td class="cell-name">' + esc(p.nama) + "</td>" +
        "<td>" + esc(p.kelas || "—") + "</td>" +
        "<td>" + C.fmtTanggal(p.tanggal) + "</td>" +
        "<td>" + (p.aktif ? '<span class="chip c-ok">aktif</span>' : '<span class="chip c-bad">nonaktif</span>') + "</td>" +
        '<td class="right"><div class="row" style="justify-content:flex-end">' +
        '<button class="btn-ghost btn-xs" data-edit="' + esc(p.id) + '">Ubah</button>' +
        '<button class="btn-danger btn-xs" data-hapus="' + esc(p.id) + '">Hapus</button></div></td></tr>'
      );
    });
    return '<div class="table-wrap"><table class="table" style="min-width:840px"><tbody>' + rows.join("") + "</tbody></table></div>";
  }

  function tabelPengguna() {
    var rows = [];
    rows.push(
      '<tr><th class="num-col">No</th><th>User ID</th><th>Nama</th><th>Peran</th><th>Password</th><th>Status</th><th></th></tr>'
    );
    if (DAT.tambah || DAT.editId) {
      var d = DAT.draft;
      rows.push(
        formRow(
          '<div><label class="label">User ID</label><input class="input mono" data-field="id" value="' + esc(d.id) + '" ' + (DAT.editId ? "disabled" : "") + ' placeholder="PENGUJI26" /></div>' +
          '<div><label class="label">Nama</label><input class="input" data-field="nama" value="' + esc(d.nama) + '" /></div>' +
          '<div><label class="label">Peran</label><select class="input" data-field="peran">' +
          '<option value="penguji"' + (d.peran === "penguji" ? " selected" : "") + ">Penguji</option>" +
          '<option value="admin"' + (d.peran === "admin" ? " selected" : "") + ">Admin</option></select></div>" +
          '<div><label class="label">Password</label><input class="input" data-field="password" value="' + esc(d.password || "") + '" placeholder="12345678" /></div>' +
          '<div><label class="label">Status</label><label class="check" style="padding-top:9px"><input type="checkbox" data-field="aktif" ' + (d.aktif !== false ? "checked" : "") + " /> Aktif</label></div>"
        )
      );
    }
    DAT.pengguna.forEach(function (u, i) {
      if (DAT.editId === u.id) return;
      rows.push(
        "<tr>" +
        '<td class="num-col">' + (i + 1) + "</td>" +
        '<td class="mono">' + esc(u.id) + "</td>" +
        '<td class="cell-name">' + esc(u.nama) + "</td>" +
        "<td>" + (u.peran === "admin" ? '<span class="chip c-brand">Admin</span>' : '<span class="chip c-info">Penguji</span>') + "</td>" +
        '<td class="mono">' + esc(u.password) + "</td>" +
        "<td>" + (u.aktif ? '<span class="chip c-ok">aktif</span>' : '<span class="chip c-bad">nonaktif</span>') + "</td>" +
        '<td class="right"><div class="row" style="justify-content:flex-end">' +
        '<button class="btn-ghost btn-xs" data-edit="' + esc(u.id) + '">Ubah</button>' +
        (u.id === "admin" ? "" : '<button class="btn-danger btn-xs" data-hapus="' + esc(u.id) + '">Hapus</button>') +
        "</div></td></tr>"
      );
    });
    return '<div class="table-wrap"><table class="table" style="min-width:840px"><tbody>' + rows.join("") + "</tbody></table></div>";
  }

  /* ================= ADMIN: detail hasil ================= */
  async function renderDetail(id) {
    app.innerHTML = bootHtml("Memuat hasil…");
    try {
      var d = await A.call("getHasilDetail", { pesertaId: id });
      var peserta = d.peserta, ag = d.agregat, soal = d.soal, rekaps = d.rekaps;
      var pengujiIds = [];
      rekaps.forEach(function (r) { if (pengujiIds.indexOf(r.pengujiId) === -1) pengujiIds.push(r.pengujiId); });

      var kep = d.keputusan || { keputusan: "", catatan: "" };

      /* kartu per penguji */
      var kartuPenguji = rekaps.length
        ? rekaps
            .map(function (r) {
              var baris = ag.aspects
                .map(function (a) {
                  var v = r.persen ? r.persen[a.key] : null;
                  return (
                    '<div class="between" style="padding:5px 0;border-top:1px solid rgba(27,27,31,.05)">' +
                    '<span class="small">' + esc(a.label) + "</span>" +
                    '<b class="num" style="color:' + C.warnaPersen(v) + '">' + C.fmtPersen(v) + "</b></div>"
                  );
                })
                .join("");
              return (
                '<div class="card card-pad mb-2">' +
                '<div class="between"><b>' + esc(r.pengujiNama) + ' <span class="mono muted">' + esc(r.pengujiId) + "</span></b>" +
                '<span class="chip ' + (r.status === "Terkirim" ? "c-ok" : "c-warn") + '">' + esc(r.status) + "</span></div>" +
                '<div class="between mt-1"><span class="small muted">dikirim ' + C.fmtWaktu(r.timestamp) + "</span>" +
                '<b class="num" style="font-size:17px">' + C.fmtPersen(r.overall) + "</b></div>" +
                baris +
                (r.catatan && r.catatan.umum
                  ? '<div class="mt-1"><div class="label">Catatan umum</div><div class="small muted" style="white-space:pre-wrap">' + esc(r.catatan.umum) + "</div></div>"
                  : "") +
                "</div>"
              );
            })
            .join("")
        : '<div class="empty">Belum ada penguji yang mengirim hasil.</div>';

      /* tabel per soal per penguji */
      var soalUrut = C.urutkanSoal(soal);
      var kepala = soalUrut.map(function (s) {
        return '<th class="num-col">' + esc(s.id) + "</th>";
      }).join("");
      var kolomPenguji = pengujiIds;
      var barisSoal = kolomPenguji
        .map(function (gid) {
          var row = null;
          d.penilaian.forEach(function (r) { if (r.pengujiId === gid) row = r; });
          var tds = soalUrut
            .map(function (s) {
              var j = row && row.jawaban ? row.jawaban[s.id] : null;
              if (!j) return '<td class="num-col"><span class="muted">—</span></td>';
              var v = j.jawaban || "";
              var cls = v === "Ya" ? "c-ok" : v === "Tidak" ? "c-bad" : v === "Ragu-ragu" ? "c-warn" : "c-mute";
              return '<td class="num-col"><span class="chip ' + cls + '">' + esc(v || "—") + "</span></td>";
            })
            .join("");
          var nama = "";
          d.penilaian.forEach(function (r) { if (r.pengujiId === gid) nama = r.pengujiNama; });
          return '<tr><td class="cell-name" style="position:sticky;left:0;background:#fff">' + esc(nama) + '<div class="cell-id">' + esc(gid) + "</div></td>" + tds + "</tr>";
        })
        .join("");

      /* jawaban terbuka */
      var terbuka = [];
      d.penilaian.forEach(function (r) {
        Object.keys(r.jawaban || {}).forEach(function (sid) {
          var j = r.jawaban[sid];
          if (j.teks && String(j.teks).trim()) {
            var s = null;
            soal.forEach(function (x) { if (x.id === sid) s = x; });
            terbuka.push({ penguji: r.pengujiNama, id: sid, soal: s ? s.teks : sid, teks: j.teks });
          }
        });
      });

      var sebaran = pengujiIds
        .map(function (gid) {
          var r = null;
          rekaps.forEach(function (x) { if (x.pengujiId === gid) r = x; });
          if (!r) return "";
          return (
            '<div class="between" style="padding:7px 0">' +
            '<span class="small">' + esc(r.pengujiNama) + ' <span class="chip ' + (r.status === "Terkirim" ? "c-ok" : "c-warn") + '">' + esc(r.status) + "</span></span>" +
            '<div class="row"><div class="bar" style="width:130px"><div style="width:' + (r.overall || 0) + '%;background:' + C.warnaPersen(r.overall) + '"></div></div>' +
            '<b class="num" style="min-width:52px;text-align:right">' + C.fmtPersen(r.overall) + "</b></div></div>"
          );
        })
        .join("");

      var content =
        '<a class="btn-ghost btn-xs mb-3" href="#/admin">← Kembali ke Ringkasan</a>' +
        '<div class="card mb-3 anim">' +
        '<div class="hero"><img src="' + (window.WACA_LOGO || "") + '" alt="Logo WACA" />' +
        '<div><div class="hero-name">' + esc(peserta.nama) + "</div>" +
        '<div class="hero-meta"><span class="mono">' + esc(peserta.id) + "</span> · " +
        esc(peserta.kelas || "—") + " · " + C.fmtTanggal(peserta.tanggal) + " · " + pengujiIds.length + " penguji</div></div>" +
        '<div class="hero-right"><div class="k">Rekomendasi</div>' +
        '<div class="v" style="font-size:17px">' + esc(ag.rekomendasi) + "</div></div></div>" +
        '<div class="qbody"><div class="overall-dark">' +
        '<div><div class="k" style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.18em;color:rgba(255,255,255,.6)">Skor keseluruhan</div>' +
        '<div class="r" style="font-size:14px;font-weight:800;color:rgba(255,255,255,.88)">' + esc(ag.rekomendasi) + "</div></div>" +
        '<div style="font-size:38px;font-weight:900" class="num">' + (ag.overall === null ? "—" : ag.overall + "%") + "</div></div>" +
        '<div class="grid-4 mt-3">' +
        ag.aspects
          .map(function (a) {
            return (
              '<div class="aspect-card"><div class="aspect-head">' +
              '<span class="aspect-name">' + esc(a.label) + "</span>" +
              '<span class="aspect-val" style="color:' + C.warnaPersen(a.persen) + '">' + C.fmtPersen(a.persen) + "</span></div>" +
              '<div class="bar"><div style="width:' + (a.persen || 0) + '%;background:' + C.warnaPersen(a.persen) + '"></div></div>' +
              '<div class="aspect-note">rata-rata ' + pengujiIds.length + " penguji</div></div>"
            );
          })
          .join("") +
        "</div></div></div>" +

        '<div class="detail-grid">' +
        "<div>" +
        '<div class="section-title">Hasil per penguji</div>' + kartuPenguji +
        '<div class="section-title mt-3">Jawaban per soal (per penguji)</div>' +
        '<div class="card"><div class="table-wrap"><table class="table" style="min-width:760px"><thead><tr>' +
        '<th>Penguji</th>' + kepala + "</tr></thead><tbody>" + (barisSoal || '<tr><td><div class="empty">Belum ada data.</div></td></tr>') +
        "</tbody></table></div></div>" +
        (terbuka.length
          ? '<div class="section-title mt-3">Jawaban terbuka</div><div class="card">' +
            terbuka
              .map(function (t) {
                return (
                  '<div style="padding:12px 16px;border-top:1px solid rgba(27,27,31,.05)">' +
                  '<div class="row-wrap"><span class="chip c-info">' + esc(t.id) + "</span>" +
                  '<span class="small bold">' + esc(t.penguji) + "</span></div>" +
                  '<div class="small muted mt-1">' + esc(t.soal) + "</div>" +
                  '<div class="small mt-1" style="white-space:pre-wrap">“' + esc(t.teks) + "”</div></div>"
                );
              })
              .join("") +
            "</div>"
          : "") +
        "</div>" +
        "<div>" +
        '<div class="section-title">Sebaran skor penguji</div>' +
        '<div class="card card-pad mb-3">' + (sebaran || '<div class="empty">Belum ada data.</div>') + "</div>" +
        '<div class="keputusan-box"><div class="keputusan-title">⚖️ Keputusan Akhir</div>' +
        '<div class="small muted mt-1 mb-2">Keputusan disimpan oleh Admin untuk bahan rapat panitia.</div>' +
        '<div class="stack-sm">' +
        '<select class="input" id="kep-select">' +
        '<option value=""' + (!kep.keputusan ? " selected" : "") + ">— pilih keputusan —</option>" +
        C.KEPUTUSAN_OPSI.map(function (o) {
          return '<option value="' + o + '"' + (kep.keputusan === o ? " selected" : "") + ">" + o + "</option>";
        }).join("") +
        "</select>" +
        '<textarea class="textarea" id="kep-catatan" placeholder="Catatan keputusan (opsional)">' + esc(kep.catatan || "") + "</textarea>" +
        '<div class="row-wrap"><button class="btn-gold" id="kep-simpan">Simpan Keputusan</button>' +
        '<button class="btn-ghost" id="btn-export-detail">⬇ Ekspor PDF</button></div>' +
        '<div class="small muted">' + (d.keputusan && d.keputusan.timestamp
          ? "Terakhir diubah " + C.fmtWaktu(d.keputusan.timestamp) + (d.keputusan.oleh ? " oleh " + esc(d.keputusan.oleh) : "")
          : "Belum pernah disimpan.") + "</div>" +
        "</div></div></div></div>";

      app.innerHTML = shell("#/admin", content);
      bindShell();

      $("#kep-simpan").addEventListener("click", async function () {
        var btn = this;
        btn.disabled = true;
        try {
          await A.call("simpanKeputusan", {
            pesertaId: id,
            keputusan: $("#kep-select").value,
            catatan: $("#kep-catatan").value,
          });
          toast("Keputusan disimpan", "ok");
        } catch (e) {
          toast(e.message, "err");
        } finally {
          btn.disabled = false;
        }
      });

      $("#btn-export-detail").addEventListener("click", async function () {
        var btn = this;
        btn.disabled = true;
        btn.textContent = "Menyiapkan…";
        try {
          await window.WACA_PDF.arsip(d);
          toast("PDF arsip berhasil diunduh", "ok");
        } catch (e) {
          gagal(e);
        } finally {
          btn.disabled = false;
          btn.textContent = "⬇ Ekspor PDF";
        }
      });
    } catch (e) { gagal(e); }
  }

  /* ================= boot ================= */
  window.addEventListener("hashchange", route);
  route();
})();
