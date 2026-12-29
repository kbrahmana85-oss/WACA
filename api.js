// ============================================================
// WACA — klien API frontend
// - Mode PRODUKSI : fetch POST JSON (Content-Type text/plain agar tanpa
//                   preflight CORS) ke Web App Google Apps Script.
// - Mode DEMO     : bila WACA_API_URL kosong, seluruh aksi dijalankan
//                   di browser (localStorage) memakai data bawaan —
//                   untuk mencoba aplikasi sebelum backend dipasang.
// ============================================================
(function (global) {
  "use strict";

  // ==========================================================
  // >>> TEMPEL URL WEB APP ANDA DI SINI (setelah deploy Code.gs) <<<
  // Contoh: "https://script.google.com/macros/s/AKfycb...../exec"
  // Kosongkan kembali untuk kembali ke mode demo.
  // ==========================================================
  var WACA_API_URL = "https://script.google.com/macros/s/AKfycbyR9G4g0RBNahCUkgRXAzzzWbjXCKsdDNIw7TyMka4sEHlIbzuz3f9jZ7Zh-R0F0Wp3/exec";

  // Override dari localStorage (dipakai halaman pengaturan bila ada)
  try {
    var saved = localStorage.getItem("waca_api_url");
    if (saved !== null) WACA_API_URL = saved;
  } catch (e) { /* abaikan */ }

  var SESSION_KEY = "waca_session_v1";
  var MOCK_DB_KEY = "waca_mock_db_v1";

  /* ------------------------------ sesi ------------------------------ */
  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
    catch (e) { return null; }
  }
  function saveSession(token, user) {
    var s = { token: token, user: user, simpan: Date.now() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    return s;
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* */ }
  }

  function setApiUrl(url) {
    WACA_API_URL = String(url || "").trim();
    try { localStorage.setItem("waca_api_url", WACA_API_URL); } catch (e) { /* */ }
  }

  function mockActive() { return !WACA_API_URL; }

  /* --------------------------- pemanggilan --------------------------- */
  async function call(action, payload) {
    var sess = getSession();
    var body = Object.assign(
      { action: action, token: (sess && sess.token) || "" },
      payload || {}
    );

    if (!WACA_API_URL) {
      return mockCall(action, body);
    }

    var res = await fetch(WACA_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      redirect: "follow",
    });
    var data = await res.json();
    if (data && data.code === "UNAUTHENTICATED") {
      clearSession();
      if (location.hash !== "#/login") location.hash = "#/login";
    }
    if (data && data.error) {
      var err = new Error(data.error);
      err.code = data.code;
      throw err;
    }
    return data;
  }

  /* ================================================================== */
  /* MODE DEMO (mock) — kontrak identik dengan Code.gs                   */
  /* ================================================================== */

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function mockDb() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(MOCK_DB_KEY) || "null"); } catch (e) { raw = null; }
    if (!raw || !raw.peserta || !raw.soal || raw.soal.length === 0) {
      raw = {
        peserta: clone(window.WACA_SEED.peserta),
        pengguna: clone(window.WACA_SEED.pengguna),
        soal: clone(window.WACA_SEED.soal),
        penilaian: [],
        rekap: [],
        keputusan: [],
      };
      mockSimpan(raw);
    }
    return raw;
  }
  function mockSimpan(db) {
    try { localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db)); } catch (e) { /* penuh? abaikan */ }
  }

  var mockTokenCounter = 0;
  var mockTokens = {}; // token -> sesi

  function mockRequire(body) {
    var sesi = mockTokens[body.token];
    if (!sesi) {
      var e = new Error("Sesi habis, silakan login ulang");
      e.code = "UNAUTHENTICATED";
      throw e;
    }
    return sesi;
  }

  function mockUpsert(list, match, obj) {
    for (var i = 0; i < list.length; i++) {
      if (match(list[i])) { list[i] = obj; return; }
    }
    list.push(obj);
  }

  async function mockCall(action, body) {
    await sleep(90); // simulasi jaringan
    var C = window.WACA_CORE;
    var db = mockDb();

    switch (action) {
      case "login": {
        var uid = String(body.id || "").trim().toLowerCase();
        var pw = String(body.password || "");
        var found = null;
        db.pengguna.forEach(function (u) {
          if (u.aktif && String(u.id).toLowerCase() === uid && !found) found = u;
        });
        if (!found || String(found.password) !== pw) {
          throw new Error("User ID atau password salah");
        }
        var token = "mock-" + ++mockTokenCounter + "-" + Date.now();
        var sesi = { id: found.id, nama: found.nama, peran: found.peran };
        mockTokens[token] = sesi;
        return { token: token, user: sesi };
      }
      case "me":
        return { user: mockRequire(body) };
      case "logout":
        delete mockTokens[body.token];
        return { ok: true };

      case "getPeserta": {
        var s1 = mockRequire(body);
        var list = clone(db.peserta);
        if (s1.peran !== "admin") list = list.filter(function (p) { return p.aktif; });
        return { list: list };
      }
      case "getSoal":
        mockRequire(body);
        return { list: clone(db.soal) };

      case "getPenilaianStatus": {
        var s2 = mockRequire(body);
        var mine = db.rekap.filter(function (r) { return r.pengujiId === s2.id; });
        return {
          list: mine.map(function (r) {
            return {
              pesertaId: r.pesertaId, status: r.status, timestamp: r.timestamp,
              overall: r.overall, rekomendasi: r.rekomendasi,
            };
          }),
        };
      }

      case "getPenilaian": {
        var s3 = mockRequire(body);
        var pesertaId = String(body.pesertaId || "").trim();
        var peserta = null;
        db.peserta.forEach(function (p) { if (p.id === pesertaId) peserta = p; });
        if (!peserta) throw new Error("Peserta tidak ditemukan");
        function cariRow(pid, gid) {
          var out = null;
          db.penilaian.forEach(function (r) {
            if (r.pesertaId === pid && r.pengujiId === gid) out = r;
          });
          return out;
        }
        function cariRekap(pid, gid) {
          var out = null;
          db.rekap.forEach(function (r) {
            if (r.pesertaId === pid && r.pengujiId === gid) out = r;
          });
          return out;
        }
        if (s3.peran === "admin") {
          if (body.pengujiId) {
            return {
              peserta: clone(peserta),
              row: cariRow(pesertaId, String(body.pengujiId).trim()),
              rekap: cariRekap(pesertaId, String(body.pengujiId).trim()),
            };
          }
          return {
            peserta: clone(peserta),
            rows: clone(db.penilaian.filter(function (r) { return r.pesertaId === pesertaId; })),
            rekaps: clone(db.rekap.filter(function (r) { return r.pesertaId === pesertaId; })),
          };
        }
        return {
          peserta: clone(peserta),
          row: cariRow(pesertaId, s3.id),
          rekap: cariRekap(pesertaId, s3.id),
        };
      }

      case "simpanPenilaian": {
        var s4 = mockRequire(body);
        var pesertaId = String(body.pesertaId || "").trim();
        var status = body.status === "Terkirim" ? "Terkirim" : "Draft";
        if (!pesertaId) throw new Error("pesertaId wajib diisi");
        var peserta = null;
        db.peserta.forEach(function (p) { if (p.id === pesertaId) peserta = p; });
        if (!peserta) throw new Error("Peserta tidak ditemukan");

        var soal = db.soal;
        var masuk = body.jawaban || {};
        var jawaban = {};
        soal.forEach(function (s0) {
          var v = masuk[s0.id];
          if (!v) return;
          var j = v.jawaban === "Ya" || v.jawaban === "Tidak" || v.jawaban === "Ragu-ragu" ? v.jawaban : "";
          var teks = String(v.teks || "").slice(0, 4000);
          if (j || teks) jawaban[s0.id] = { jawaban: j, teks: teks };
        });
        var flow = C.runFlow(soal, jawaban);
        var asked = {};
        flow.asked.forEach(function (id) { asked[id] = true; });
        var finalJawaban = {};
        Object.keys(jawaban).forEach(function (k) { if (asked[k]) finalJawaban[k] = jawaban[k]; });
        if (status === "Terkirim" && !flow.done) {
          throw new Error("Semua bagian harus selesai dijawab sebelum mengirim hasil");
        }
        var skor = C.hitungSkor(soal, finalJawaban, flow);
        var now = new Date().toISOString();
        function tr(v, m) { return String(v || "").trim().slice(0, m); }
        var catatan = {
          personality: tr(body.catatan && body.catatan.personality, 2000),
          keluarga: tr(body.catatan && body.catatan.keluarga, 2000),
          pramuka: tr(body.catatan && body.catatan.pramuka, 2000),
          cita: tr(body.catatan && body.catatan.cita, 2000),
          umum: tr(body.catatan && body.catatan.umum, 4000),
        };
        var persen = {};
        skor.aspects.forEach(function (a) { persen[a.key] = a.persen; });
        var rowPenilaian = {
          timestamp: now, pesertaId: peserta.id, pesertaNama: peserta.nama,
          pengujiId: s4.id, pengujiNama: s4.nama, status: status, jawaban: finalJawaban,
        };
        var rowRekap = {
          timestamp: now, pesertaId: peserta.id, pesertaNama: peserta.nama,
          pengujiId: s4.id, pengujiNama: s4.nama, status: status, persen: persen,
          overall: skor.overall, rekomendasi: skor.rekomendasi, catatan: catatan,
        };
        mockUpsert(db.penilaian,
          function (r) { return r.pesertaId === peserta.id && r.pengujiId === s4.id; },
          rowPenilaian);
        mockUpsert(db.rekap,
          function (r) { return r.pesertaId === peserta.id && r.pengujiId === s4.id; },
          rowRekap);
        mockSimpan(db);
        return { status: status, rekap: clone(rowRekap) };
      }

      case "getHasil": {
        mockRequireAdmin(body);
        var kMap = {};
        db.keputusan.forEach(function (k) { kMap[k.pesertaId] = k; });
        var data = [];
        var overallVals = [];
        var terkirimTotal = 0, draftTotal = 0, diputuskan = 0;
        db.peserta.forEach(function (p) {
          var rows = db.rekap.filter(function (r) { return r.pesertaId === p.id; });
          var terkirim = rows.filter(function (r) { return r.status === "Terkirim"; });
          var draft = rows.filter(function (r) { return r.status === "Draft"; });
          terkirimTotal += terkirim.length;
          draftTotal += draft.length;
          var ag = C.agregasiRekap(rows);
          if (ag.overall !== null) overallVals.push(ag.overall);
          var k = kMap[p.id] || null;
          if (k && k.keputusan) diputuskan++;
          data.push({ peserta: clone(p), agregat: ag, terkirim: terkirim.length, draft: draft.length, keputusan: k ? clone(k) : null });
        });
        var rata = null;
        if (overallVals.length) {
          rata = Math.round((overallVals.reduce(function (a, b) { return a + b; }, 0) / overallVals.length) * 10) / 10;
        }
        var pengujiAktif = db.pengguna.filter(function (u) { return u.peran === "penguji" && u.aktif; }).length;
        return {
          stats: {
            totalPeserta: db.peserta.length,
            pesertaAktif: db.peserta.filter(function (p) { return p.aktif; }).length,
            totalPenguji: pengujiAktif,
            totalTerkirim: terkirimTotal,
            totalDraft: draftTotal,
            rataRataOverall: rata,
            sudahDiputuskan: diputuskan,
          },
          data: data,
        };
      }

      case "getHasilDetail": {
        mockRequireAdmin(body);
        var pesertaId = String(body.pesertaId || "").trim();
        var peserta = null;
        db.peserta.forEach(function (p) { if (p.id === pesertaId) peserta = p; });
        if (!peserta) throw new Error("Peserta tidak ditemukan");
        var rekaps = db.rekap.filter(function (r) { return r.pesertaId === pesertaId; });
        var keputusan = null;
        db.keputusan.forEach(function (k) { if (k.pesertaId === pesertaId) keputusan = k; });
        return {
          peserta: clone(peserta),
          soal: clone(db.soal),
          rekaps: clone(rekaps),
          penilaian: clone(db.penilaian.filter(function (r) { return r.pesertaId === pesertaId; })),
          agregat: C.agregasiRekap(rekaps),
          keputusan: keputusan ? clone(keputusan) : null,
        };
      }

      case "simpanKeputusan": {
        var s5 = mockRequireAdmin(body);
        var pesertaId = String(body.pesertaId || "").trim();
        var keputusan = String(body.keputusan || "").trim();
        if (keputusan && C.KEPUTUSAN_OPSI.indexOf(keputusan) === -1) {
          throw new Error("Keputusan harus salah satu: " + C.KEPUTUSAN_OPSI.join(", "));
        }
        var peserta = null;
        db.peserta.forEach(function (p) { if (p.id === pesertaId) peserta = p; });
        if (!peserta) throw new Error("Peserta tidak ditemukan");
        mockUpsert(db.keputusan,
          function (k) { return k.pesertaId === pesertaId; },
          {
            timestamp: new Date().toISOString(), pesertaId: peserta.id,
            pesertaNama: peserta.nama, keputusan: keputusan,
            catatan: String(body.catatan || "").trim().slice(0, 4000),
            oleh: s5.id + " (" + s5.nama + ")",
          });
        mockSimpan(db);
        return { ok: true };
      }

      case "simpanSoal": {
        mockRequireAdmin(body);
        var editId = body.editId ? String(body.editId) : "";
        var teks = String(body.teks || "").trim().slice(0, 4000);
        if (!teks) throw new Error("Teks pertanyaan wajib diisi");
        var aspek = String(body.aspek || "").trim();
        if (C.ASPEK_KEYS.indexOf(aspek) === -1) {
          throw new Error("Aspek harus salah satu dari: " + C.ASPEK_KEYS.join(", "));
        }
        var bagian = String(body.bagian || "").trim().slice(0, 80) || "Lainnya";
        var tipe = body.tipe === "teks" ? "teks" : "pilihan";
        var urutan = Number(body.urutan);
        if (!isFinite(urutan)) urutan = 999;
        var id;
        if (editId) {
          id = editId;
        } else {
          id = String(body.id || "").trim().toUpperCase();
          if (!id) {
            var prefix = (bagian.charAt(0).toUpperCase() || "Q");
            var n = 1;
            do {
              id = prefix + (n < 10 ? "0" + n : String(n));
              n++;
            } while (db.soal.some(function (x) { return x.id === id; }) && n < 999);
          }
          if (db.soal.some(function (x) { return x.id === id; })) {
            throw new Error("ID soal " + id + " sudah dipakai");
          }
        }
        var kandidat = {
          id: id, bagian: bagian, aspek: aspek, urutan: urutan, teks: teks, tipe: tipe,
          wajib: body.wajib !== false, dihitung: body.dihitung !== false,
          nextYa: String(body.nextYa || "").trim(),
          nextTidak: String(body.nextTidak || "").trim(),
          nextRagu: String(body.nextRagu || "").trim(),
          aktif: body.aktif !== false,
        };
        var semua = db.soal.filter(function (x) { return x.id !== id; }).concat([kandidat]);
        [["Jika_Ya", kandidat.nextYa], ["Jika_Tidak", kandidat.nextTidak], ["Jika_Ragu", kandidat.nextRagu]]
          .forEach(function (pair) {
            var val = pair[1];
            if (!val || val.toUpperCase() === C.SELESAI) return;
            if (val === kandidat.id) throw new Error(pair[0] + ": soal tidak boleh menunjuk ke dirinya sendiri");
            var target = semua.filter(function (x) { return x.id === val; })[0];
            if (!target) throw new Error(pair[0] + ': target "' + val + '" tidak ditemukan');
            if (target.bagian !== kandidat.bagian) {
              throw new Error(pair[0] + ': cabang harus dalam bagian yang sama ("' + kandidat.bagian + '")');
            }
          });
        mockUpsert(db.soal, function (x) { return x.id === id; }, kandidat);
        mockSimpan(db);
        return { soal: clone(kandidat) };
      }

      case "hapusSoal": {
        mockRequireAdmin(body);
        var id = String(body.id || "").trim();
        var target = db.soal.filter(function (x) { return x.id === id; })[0];
        if (!target) throw new Error("Soal tidak ditemukan");
        var referensi = db.soal.filter(function (x) {
          return x.id !== id && [x.nextYa, x.nextTidak, x.nextRagu].some(function (v) {
            return v && v.toUpperCase() !== C.SELESAI && v === id;
          });
        });
        if (referensi.length) {
          throw new Error("Masih dirujuk soal " + referensi.map(function (r) { return r.id; }).join(", ") + ". Ubah dulu cabangnya.");
        }
        db.soal = db.soal.filter(function (x) { return x.id !== id; });
        mockSimpan(db);
        return { ok: true };
      }

      case "resetSoal": {
        mockRequireAdmin(body);
        db.soal = clone(window.WACA_SEED.soal);
        mockSimpan(db);
        return { ok: true, jumlah: db.soal.length };
      }

      case "simpanPeserta": {
        mockRequireAdmin(body);
        var id = String(body.id || "").trim().toUpperCase();
        var nama = String(body.nama || "").trim().slice(0, 150);
        if (!id || !nama) throw new Error("User ID dan nama peserta wajib diisi");
        var ada = db.peserta.filter(function (p) { return p.id === id; })[0];
        if (!body.editId && ada) throw new Error("User ID " + id + " sudah terdaftar");
        if (body.editId && body.id && String(body.editId) !== id) {
          throw new Error("User ID tidak bisa diubah");
        }
        var row = body.editId
          ? db.peserta.filter(function (p) { return p.id === String(body.editId); })[0] || {}
          : {};
        var obj = {
          id: id,
          nama: nama || row.nama || "",
          kelas: body.kelas !== undefined ? String(body.kelas) : row.kelas || "",
          tanggal: body.tanggal !== undefined ? String(body.tanggal) : row.tanggal || "",
          catatan: body.catatan !== undefined ? String(body.catatan) : row.catatan || "",
          aktif: body.aktif !== undefined ? !!body.aktif : row.aktif !== false,
        };
        mockUpsert(db.peserta, function (p) { return p.id === id; }, obj);
        mockSimpan(db);
        return { peserta: clone(obj) };
      }

      case "hapusPeserta": {
        mockRequireAdmin(body);
        var id = String(body.id || "").trim();
        if (!id) throw new Error("id wajib diisi");
        db.peserta = db.peserta.filter(function (p) { return p.id !== id; });
        db.penilaian = db.penilaian.filter(function (r) { return r.pesertaId !== id; });
        db.rekap = db.rekap.filter(function (r) { return r.pesertaId !== id; });
        db.keputusan = db.keputusan.filter(function (k) { return k.pesertaId !== id; });
        mockSimpan(db);
        return { ok: true };
      }

      case "getPengguna":
        mockRequireAdmin(body);
        return { list: clone(db.pengguna) };

      case "simpanPengguna": {
        mockRequireAdmin(body);
        if (body.editId && body.id && String(body.editId) !== String(body.id).trim()) {
          throw new Error("User ID tidak bisa diubah");
        }
        var id = String(body.id || "").trim();
        var idLower = id.toLowerCase();
        var nama = String(body.nama || "").trim().slice(0, 150);
        if (!id || !nama) throw new Error("User ID dan nama wajib diisi");
        var ada = db.pengguna.filter(function (p) {
          return String(p.id).toLowerCase() === idLower;
        })[0];
        if (ada && (!body.editId || String(body.editId) !== ada.id)) {
          throw new Error("User ID " + id + " sudah terdaftar");
        }
        var row = body.editId
          ? db.pengguna.filter(function (p) { return p.id === String(body.editId); })[0] || {}
          : {};
        var peran = body.peran === "admin" ? "admin" : "penguji";
        if (idLower === "admin") peran = "admin";
        var password = String(body.password || "").trim() || String(row.password || "12345678");
        var aktif = body.aktif !== undefined ? !!body.aktif : row.aktif !== false;
        var obj = { id: id, nama: nama || row.nama || "", password: password, peran: peran, aktif: aktif };
        mockUpsert(db.pengguna, function (p) { return String(p.id).toLowerCase() === idLower; }, obj);
        mockSimpan(db);
        return { pengguna: clone(obj) };
      }

      case "hapusPengguna": {
        mockRequireAdmin(body);
        var id = String(body.id || "").trim();
        if (!id) throw new Error("id wajib diisi");
        if (id.toLowerCase() === "admin") throw new Error("Akun admin utama tidak bisa dihapus");
        db.pengguna = db.pengguna.filter(function (p) { return p.id !== id; });
        db.penilaian = db.penilaian.filter(function (r) { return r.pengujiId !== id; });
        db.rekap = db.rekap.filter(function (r) { return r.pengujiId !== id; });
        mockSimpan(db);
        return { ok: true };
      }

      default:
        throw new Error("Aksi tidak dikenal: " + action);
    }
  }

  function mockRequireAdmin(body) {
    var s = mockRequire(body);
    if (s.peran !== "admin") {
      var e = new Error("Akses ditolak");
      e.code = "FORBIDDEN";
      throw e;
    }
    return s;
  }

  global.API = {
    call: call,
    getSession: getSession,
    saveSession: saveSession,
    clearSession: clearSession,
    setApiUrl: setApiUrl,
    mockActive: mockActive,
    getApiUrl: function () { return WACA_API_URL; },
  };
})(window);
