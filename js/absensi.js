/**
 * Modul UI Absensi Backup & Impor Fingerprint — Matador Tahap 3
 * - Dua tombol besar (Masuk & Pulang), pilihan alasan wajib, GPS + jarak, penanda MANUAL (#7C3AED).
 * - Verifikasi Leader, koreksi Supervisor, dan Impor Excel/CSV Fingerprint.
 */
window.MatadorAbsensi = (() => {
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const state = {
    userId: '',
    tab: 'absen', // 'absen' | 'riwayat' | 'fingerprint'
    data: null,
    gpsStatus: 'Menunggu lokasi...',
    lat: null,
    lng: null,
    fpMatrix: null,
    fpXlsx: null,
    fpSourceName: '',
    fpConverted: null,
    fpDateOrder: 'DMY',
    fpCutoff: '12:00',
    fpDedupMin: 30,
    fpPreviewFilter: 'ALL',
    fpPasteOpen: false,
    fpPasteText: '',
    fpLastImportResult: null,
    fpSearch: '',
    cutiFallbackLoaded: false
  };

  async function compressSelfie(file) {
    if (!file) return null;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('Gagal membaca foto.'));
        i.src = url;
      });
      const maxDim = 1024;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      return { base64: canvas.toDataURL('image/jpeg', 0.75).split(',')[1] };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function requestGps(onUpdate) {
    if (!navigator.geolocation) {
      state.gpsStatus = 'Browser tidak mendukung GPS.';
      onUpdate?.();
      return;
    }
    state.gpsStatus = 'Mengambil koordinat GPS...';
    onUpdate?.();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.lat = pos.coords.latitude;
        state.lng = pos.coords.longitude;
        state.gpsStatus = `GPS aktif: ${state.lat.toFixed(5)}, ${state.lng.toFixed(5)} (±${Math.round(pos.coords.accuracy)} m)`;
        onUpdate?.();
      },
      (err) => {
        state.gpsStatus = `GPS tidak tersedia (${err.message}). Absen tetap diperbolehkan dengan penanda.`;
        onUpdate?.();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  async function render(deps) {
    const { renderShell, Store, Auth } = deps;
    const curUserId = (Auth.getUser() || {}).id || '';
    if (state.userId !== curUserId) {
      state.userId = curUserId;
      state.data = null;
      state.tab = 'absen';
      state.fpMatrix = null;
      state.fpXlsx = null;
      state.fpSourceName = '';
      state.fpConverted = null;
      state.fpLastImportResult = null;
      state.cutiFallbackLoaded = false;
    }
    const cached = Store.get('absensi_bootstrap');
    if (cached && cached.data && !state.data) state.data = cached.data;

    const d = state.data || {
      role: Auth.getAppRole('absensi-backup'),
      today: new Date().toISOString().slice(0, 10),
      hariIniSaya: null,
      manualList: [],
      fingerprintList: []
    };
    const isSup = d.role === 'Supervisor';

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Absensi (Backup Manual)</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">
            <span class="badge badge-manual">MANUAL/BACKUP</span> · Cadangan saat mesin fingerprint bermasalah
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-icon" id="btnRefreshAbsen" title="Segarkan">↻</button>
      </div>

      <div class="tab-bar no-print">
        <button type="button" class="tab-btn ${state.tab === 'absen' ? 'active' : ''}" data-abs-tab="absen">Absen Hari Ini</button>
        <button type="button" class="tab-btn ${state.tab === 'riwayat' ? 'active' : ''}" data-abs-tab="riwayat">Riwayat & Verifikasi</button>
        ${isSup ? `<button type="button" class="tab-btn ${state.tab === 'fingerprint' ? 'active' : ''}" data-abs-tab="fingerprint">Impor Fingerprint</button>` : ''}
      </div>

      <div id="absenTabBody">
        ${state.tab === 'riwayat' ? renderRiwayatTab(d, deps.formatTanggalId) : (state.tab === 'fingerprint' && isSup ? renderFingerprintTab(d, deps.formatTanggalId, Store) : renderAbsenTab(d, deps.formatTanggalId))}
      </div>
    `);

    document.querySelectorAll('[data-abs-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.getAttribute('data-abs-tab');
        render(deps);
      });
    });

    document.getElementById('btnRefreshAbsen').addEventListener('click', () => fetchData(deps, true));
    bindTabEvents(deps, d);

    if (state.tab === 'absen' && state.lat === null) {
      requestGps(() => {
        const el = document.getElementById('gpsStatusText');
        if (el) el.textContent = state.gpsStatus;
      });
    }

    if (!Store.isFresh(cached) || !state.data) {
      fetchData(deps, false);
    } else if (state.tab === 'fingerprint' && isSup && !Array.isArray(d.cutiApprovedList) && !state.cutiFallbackLoaded) {
      ensureCutiFallback(deps);
    }
  }

  function renderAbsenTab(d, formatTanggalId) {
    const h = d.hariIniSaya;
    const sudahMasuk = Boolean(h && h.jamMasuk);
    const sudahPulang = Boolean(h && h.jamPulang);

    return `
      <div class="card" style="max-width:560px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h3 style="font-size:1.05rem;">Catat Kehadiran — ${formatTanggalId(d.today)}</h3>
          <span class="badge badge-manual">MANUAL/BACKUP</span>
        </div>

        <div class="alert alert-info" id="gpsStatusBox" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <span id="gpsStatusText">${esc(state.gpsStatus)}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRetryGps">📍 Lokasi</button>
        </div>

        <div class="form-group">
          <label class="form-label" for="absAlasan">Alasan Absen Manual (Wajib)</label>
          <select id="absAlasan" class="form-control">
            <option value="">-- Pilih Alasan --</option>
            <option value="lupa absen">Lupa absen di mesin</option>
            <option value="mesin rusak">Mesin fingerprint bermasalah / rusak</option>
            <option value="tugas luar">Tugas luar / lapangan</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="absFoto">Foto Bukti / Selfie (Opsional)</label>
          <input type="file" id="absFoto" class="form-control" accept="image/*" capture="user">
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:14px;">
          <button type="button" class="btn btn-primary" id="btnAbsMasuk" style="min-height:56px; font-size:1rem;" ${sudahMasuk ? 'disabled' : ''}>
            ${sudahMasuk ? `✓ Masuk (${esc(h.jamMasuk)})` : '▶ Absen Masuk'}
          </button>
          <button type="button" class="btn btn-secondary" id="btnAbsPulang" style="min-height:56px; font-size:1rem; background:var(--blue-dark); color:#fff;" ${sudahPulang ? 'disabled' : ''}>
            ${sudahPulang ? `✓ Pulang (${esc(h.jamPulang)})` : '⏹ Absen Pulang'}
          </button>
        </div>

        ${h ? `
          <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border-color); font-size:0.85rem; color:var(--text-muted);">
            <div><strong>Status hari ini:</strong> <span class="badge badge-manual">${esc(h.sumber)}</span> · Alasan: ${esc(h.alasan)}</div>
            <div>Jarak: ${esc(h.jarak || '-')} ${h.diverifikasiOleh ? `· <span class="badge badge-success">Terverifikasi (${esc(h.diverifikasiOleh)})</span>` : ''}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderRiwayatTab(d, formatTanggalId) {
    const canVerify = d.role === 'Supervisor' || d.role === 'Leader';
    const isSup = d.role === 'Supervisor';
    return `
      <div class="toolbar no-print">
        <button type="button" class="btn btn-secondary btn-sm" id="btnExportAbsCsv">⬇️ Ekspor CSV</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnPrintAbs">🖨️ PDF</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>ID & Nama</th><th>Masuk</th><th>Pulang</th>
              <th>Jarak</th><th>Alasan</th><th>Sumber</th><th>Verifikasi</th>
              ${canVerify ? '<th class="no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${(d.manualList || []).length === 0
              ? '<tr><td colspan="9" style="color:var(--text-muted);">Belum ada riwayat absen manual.</td></tr>'
              : d.manualList.map((m) => `
                <tr>
                  <td class="tabular" style="white-space:nowrap;">${formatTanggalId(m.tanggal)}</td>
                  <td>
                    <strong>${esc(m.namaKaryawan)}</strong>
                    <div class="tabular" style="font-size:0.75rem; color:var(--text-muted);">${esc(m.idKaryawan)} · ${esc(m.divisi)}</div>
                  </td>
                  <td class="tabular">${esc(m.jamMasuk || '-')}</td>
                  <td class="tabular">${esc(m.jamPulang || '-')}</td>
                  <td style="font-size:0.8rem;">${esc(m.jarak || '-')}</td>
                  <td>${esc(m.alasan)} ${m.foto ? `<a href="${esc(m.foto)}" target="_blank" rel="noopener">📷</a>` : ''}</td>
                  <td><span class="badge badge-manual">${esc(m.sumber || 'MANUAL')}</span></td>
                  <td>${m.diverifikasiOleh ? `<span class="badge badge-success">✓ ${esc(m.diverifikasiOleh)}</span>` : '<span class="badge badge-warning">Belum</span>'}</td>
                  ${canVerify ? `
                    <td class="no-print" style="white-space:nowrap;">
                      ${!m.diverifikasiOleh ? `<button type="button" class="btn btn-primary btn-sm" data-ver-abs="${esc(m.idKaryawan)}|${esc(m.tanggal)}">Verifikasi</button>` : ''}
                      ${isSup ? `<button type="button" class="btn btn-secondary btn-sm" data-cor-abs="${esc(m.idKaryawan)}|${esc(m.tanggal)}|${esc(m.jamMasuk)}|${esc(m.jamPulang)}">Koreksi</button>` : ''}
                    </td>
                  ` : ''}
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function fpResultBadge(hasil) {
    const s = String(hasil || '').trim();
    if (!s || s === 'SESUAI') return `<span class="badge badge-success">${esc(s || 'SESUAI')}</span>`;
    if (s.indexOf('CUTI') === 0) return `<span class="badge badge-danger">${esc(s)}</span>`;
    if (s.indexOf('DILENGKAPI') === 0 || s.indexOf('ADA ABSEN MANUAL') === 0) return `<span class="badge badge-blue">${esc(s)}</span>`;
    if (s.indexOf('TIDAK LENGKAP') === 0) return `<span class="badge badge-warning">${esc(s)}</span>`;
    return `<span class="badge badge-danger">${esc(s)}</span>`;
  }

  function compareByNamaThenTanggal(a, b) {
    const na = String(a.nama === '-' ? a.idKaryawan : (a.nama || a.idKaryawan || ''));
    const nb = String(b.nama === '-' ? b.idKaryawan : (b.nama || b.idKaryawan || ''));
    return na.localeCompare(nb, 'id', { sensitivity: 'base' })
      || String(a.idKaryawan || '').localeCompare(String(b.idKaryawan || ''))
      || String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
  }

  function eachIsoDateInRange(startIso, endIso, minClip, maxClip) {
    const s = startIso < minClip ? minClip : startIso;
    const e = (endIso || startIso) > maxClip ? maxClip : (endIso || startIso);
    if (!s || !e || s > e) return [];
    const [sy, sm, sd] = s.split('-').map(Number);
    const [ey, em, ed] = e.split('-').map(Number);
    if (!sy || !sm || !sd || !ey || !em || !ed) return [];
    const cur = new Date(Date.UTC(sy, sm - 1, sd));
    const end = new Date(Date.UTC(ey, em - 1, ed));
    const out = [];
    let guard = 0;
    while (cur <= end && guard < 400) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
      guard++;
    }
    return out;
  }

  function getCutiApprovedList(d, Store) {
    if (Array.isArray(d.cutiApprovedList)) return d.cutiApprovedList;
    const cachedCuti = Store && Store.get('cuti_bootstrap');
    const pengajuan = cachedCuti && cachedCuti.data && Array.isArray(cachedCuti.data.pengajuan) ? cachedCuti.data.pengajuan : [];
    return pengajuan
      .filter((p) => p.status === 'Approved')
      .map((p) => ({
        idKaryawan: p.idKaryawan,
        nama: p.namaKaryawan || '',
        jenis: p.jenis || '',
        mulai: p.tanggalMulai || '',
        selesai: p.tanggalSelesai || '',
        alasan: p.alasan || ''
      }));
  }

  function kehadiranBadgeHtml(kehadiran) {
    const s = String(kehadiran || '').trim();
    if (!s) return '-';
    if (s === 'Hadir') return '<span class="badge badge-success">Hadir</span>';
    if (s.indexOf('Ada Scan') !== -1 || s.indexOf('Ada Manual') !== -1) return `<span class="badge badge-danger">${esc(s)}</span>`;
    return `<span class="badge badge-blue">${esc(s)}</span>`;
  }

  function enrichConvertedRows(rows, d, Store) {
    const manualMap = {};
    (d.manualList || []).forEach((m) => {
      manualMap[`${m.tanggal}::${m.idKaryawan}`] = m;
    });
    const fpDoneMap = {};
    (d.fingerprintList || []).forEach((f) => {
      fpDoneMap[`${f.tanggal}::${f.idKaryawan}`] = f;
    });
    const karMap = {};
    (d.karyawanList || []).forEach((k) => {
      karMap[k.id] = k;
    });
    const hasKarMaster = (d.karyawanList || []).length > 0;
    const cutiList = getCutiApprovedList(d, Store);

    const dates = (rows || []).map((r) => r.tanggal).filter(Boolean).sort();
    const minDate = dates[0] || '';
    const maxDate = dates[dates.length - 1] || '';

    const combinedMap = {};
    (rows || []).forEach((r) => {
      const key = `${r.tanggal}::${r.idKaryawan}`;
      combinedMap[key] = {
        tanggal: r.tanggal,
        idKaryawan: r.idKaryawan,
        rawNama: r.nama || '',
        hasFp: true,
        fpMasuk: r.jamMasuk || '',
        fpPulang: r.jamPulang || '',
        statusScan: r.statusScan || 'Lengkap'
      };
    });

    if (minDate && maxDate) {
      (d.manualList || []).forEach((m) => {
        if (!m.tanggal || m.tanggal < minDate || m.tanggal > maxDate) return;
        const key = `${m.tanggal}::${m.idKaryawan}`;
        if (!combinedMap[key]) {
          combinedMap[key] = {
            tanggal: m.tanggal,
            idKaryawan: m.idKaryawan,
            rawNama: m.namaKaryawan || '',
            hasFp: false,
            fpMasuk: '',
            fpPulang: '',
            statusScan: 'Hanya Manual'
          };
        }
        combinedMap[key].manual = m;
      });

      // Pecah Cuti/Sakit/Ijin/Khusus Approved per tanggal individual (bukan durasi rentang)
      cutiList.forEach((c) => {
        if (!c.idKaryawan || !c.mulai) return;
        eachIsoDateInRange(c.mulai, c.selesai || c.mulai, minDate, maxDate).forEach((tgl) => {
          const key = `${tgl}::${c.idKaryawan}`;
          if (!combinedMap[key]) {
            combinedMap[key] = {
              tanggal: tgl,
              idKaryawan: c.idKaryawan,
              rawNama: c.nama || '',
              hasFp: false,
              fpMasuk: '',
              fpPulang: '',
              statusScan: c.jenis || 'Cuti'
            };
          }
          combinedMap[key].cuti = c;
        });
      });
    }

    return Object.values(combinedMap).map((item) => {
      const key = `${item.tanggal}::${item.idKaryawan}`;
      const kar = karMap[item.idKaryawan];
      const manual = item.manual || manualMap[key] || null;
      const cuti = item.cuti || null;
      const alreadyFp = fpDoneMap[key];
      const nama = (kar && kar.nama) || item.rawNama || (manual && manual.namaKaryawan) || (cuti && cuti.nama) || '-';

      const manualMasuk = manual ? (manual.jamMasuk || '') : '';
      const manualPulang = manual ? (manual.jamPulang || '') : '';
      const manualAlasan = manual ? (manual.alasan || '') : '';
      const cutiJenis = cuti ? (cuti.jenis || 'Cuti') : '';
      const cutiAlasan = cuti ? (cuti.alasan || '') : '';
      const keteranganAlasan = [manualAlasan, cutiAlasan ? `${cutiJenis}: ${cutiAlasan}` : ''].filter(Boolean).join(' | ');

      let kehadiran = 'Hadir';
      if (cutiJenis) {
        if (item.hasFp) kehadiran = `${cutiJenis} (Ada Scan)`;
        else if (manual) kehadiran = `${cutiJenis} (Ada Manual)`;
        else kehadiran = cutiJenis;
      }

      let matchStatus = 'ok';
      let matchLabel = 'Siap / Lengkap';
      let badgeCls = 'badge-success';

      if (hasKarMaster && !kar && item.hasFp) {
        matchStatus = 'unknown';
        matchLabel = 'NIK belum terdaftar di Matador';
        badgeCls = 'badge-danger';
      } else if (cutiJenis && item.hasFp) {
        matchStatus = 'cuti_conflict';
        matchLabel = `CUTI (${cutiJenis}) TAPI TERCATAT HADIR`;
        badgeCls = 'badge-danger';
      } else if (cutiJenis && manual) {
        matchStatus = 'cuti_conflict';
        matchLabel = `${cutiJenis} TAPI ADA ABSEN MANUAL`;
        badgeCls = 'badge-danger';
      } else if (cutiJenis) {
        matchStatus = 'cuti_only';
        matchLabel = `Disetujui (${cutiJenis})`;
        badgeCls = 'badge-blue';
      } else if (!item.hasFp && manual) {
        matchStatus = 'manual_only';
        matchLabel = `Hadir via Absen Manual (${manualAlasan || 'manual'})`;
        badgeCls = 'badge-manual';
      } else if (item.hasFp && manual) {
        if ((!item.fpMasuk && manualMasuk) || (!item.fpPulang && manualPulang)) {
          matchStatus = 'manual_fill';
          matchLabel = `Ada FP & Manual Melengkapi (${manualAlasan || 'manual'})`;
          badgeCls = 'badge-blue';
        } else {
          matchStatus = 'manual_both';
          matchLabel = `Ada FP & Absen Manual (${manualAlasan || 'manual'})`;
          badgeCls = 'badge-manual';
        }
      } else if (item.statusScan === 'Hanya Masuk') {
        matchStatus = 'incomplete';
        matchLabel = 'Tanpa Scan Pulang';
        badgeCls = 'badge-warning';
      } else if (item.statusScan === 'Hanya Pulang') {
        matchStatus = 'incomplete';
        matchLabel = 'Tanpa Scan Masuk';
        badgeCls = 'badge-warning';
      }

      return {
        tanggal: item.tanggal,
        idKaryawan: item.idKaryawan,
        nama,
        hasFp: item.hasFp,
        jamMasuk: item.fpMasuk,
        jamPulang: item.fpPulang,
        fpMasuk: item.fpMasuk,
        fpPulang: item.fpPulang,
        hasManual: Boolean(manual),
        manualMasuk,
        manualPulang,
        manualAlasan,
        hasCuti: Boolean(cuti),
        cutiJenis,
        cutiAlasan,
        kehadiran,
        keteranganAlasan,
        statusScan: item.statusScan,
        matchStatus,
        matchLabel,
        badgeCls,
        alreadyImported: Boolean(alreadyFp)
      };
    }).sort(compareByNamaThenTanggal);
  }

  function buildCombinedResultRows(d, Store) {
    const fpList = d.fingerprintList || [];
    const manualList = d.manualList || [];
    const cutiList = getCutiApprovedList(d, Store);
    const karMap = {};
    (d.karyawanList || []).forEach((k) => { karMap[k.id] = k; });

    const fpDates = fpList.map((f) => f.tanggal).filter(Boolean).sort();
    const minDate = fpDates[0] || '';
    const maxDate = fpDates[fpDates.length - 1] || '';

    const combinedMap = {};
    fpList.forEach((f) => {
      const key = `${f.tanggal}::${f.idKaryawan}`;
      combinedMap[key] = {
        tanggal: f.tanggal,
        idKaryawan: f.idKaryawan,
        nama: (karMap[f.idKaryawan] && karMap[f.idKaryawan].nama) || f.namaKaryawan || f.idKaryawan,
        fpMasuk: f.jamMasuk || '',
        fpPulang: f.jamPulang || '',
        manualMasuk: '',
        manualPulang: '',
        manualAlasan: '',
        cutiJenis: '',
        cutiAlasan: '',
        batchImpor: f.batchImpor || '',
        hasilPencocokan: f.hasilPencocokan || 'SESUAI'
      };
    });

    if (minDate && maxDate) {
      manualList.forEach((m) => {
        if (!m.tanggal || m.tanggal < minDate || m.tanggal > maxDate) return;
        const key = `${m.tanggal}::${m.idKaryawan}`;
        if (combinedMap[key]) {
          // Jangan tiban data FP: simpan data manual di kolom terpisah
          combinedMap[key].manualMasuk = m.jamMasuk || '';
          combinedMap[key].manualPulang = m.jamPulang || '';
          combinedMap[key].manualAlasan = m.alasan || '';
          if (combinedMap[key].hasilPencocokan === 'SESUAI') {
            combinedMap[key].hasilPencocokan = `ADA FP & ABSEN MANUAL (${m.alasan || 'manual'})`;
          }
        } else {
          combinedMap[key] = {
            tanggal: m.tanggal,
            idKaryawan: m.idKaryawan,
            nama: (karMap[m.idKaryawan] && karMap[m.idKaryawan].nama) || m.namaKaryawan || m.idKaryawan,
            fpMasuk: '',
            fpPulang: '',
            manualMasuk: m.jamMasuk || '',
            manualPulang: m.jamPulang || '',
            manualAlasan: m.alasan || '',
            cutiJenis: '',
            cutiAlasan: '',
            batchImpor: 'ABSEN MANUAL',
            hasilPencocokan: `HADIR VIA ABSEN MANUAL (${m.alasan || 'manual'})`
          };
        }
      });

      cutiList.forEach((c) => {
        if (!c.idKaryawan || !c.mulai) return;
        eachIsoDateInRange(c.mulai, c.selesai || c.mulai, minDate, maxDate).forEach((tgl) => {
          const key = `${tgl}::${c.idKaryawan}`;
          if (combinedMap[key]) {
            combinedMap[key].cutiJenis = c.jenis || 'Cuti';
            combinedMap[key].cutiAlasan = c.alasan || '';
            if (combinedMap[key].fpMasuk || combinedMap[key].fpPulang) {
              combinedMap[key].hasilPencocokan = `CUTI (${c.jenis || 'Cuti'}) TAPI TERCATAT HADIR`;
            } else if (combinedMap[key].manualMasuk || combinedMap[key].manualPulang) {
              combinedMap[key].hasilPencocokan = `${c.jenis || 'Cuti'} TAPI ADA ABSEN MANUAL`;
            }
          } else {
            combinedMap[key] = {
              tanggal: tgl,
              idKaryawan: c.idKaryawan,
              nama: (karMap[c.idKaryawan] && karMap[c.idKaryawan].nama) || c.nama || c.idKaryawan,
              fpMasuk: '',
              fpPulang: '',
              manualMasuk: '',
              manualPulang: '',
              manualAlasan: '',
              cutiJenis: c.jenis || 'Cuti',
              cutiAlasan: c.alasan || '',
              batchImpor: 'IJIN / CUTI',
              hasilPencocokan: `Disetujui (${c.jenis || 'Cuti'})`
            };
          }
        });
      });
    }

    return Object.values(combinedMap).map((row) => {
      const hasScan = Boolean(row.fpMasuk || row.fpPulang);
      const hasMan = Boolean(row.manualMasuk || row.manualPulang);
      let kehadiran = 'Hadir';
      if (row.cutiJenis) {
        if (hasScan) kehadiran = `${row.cutiJenis} (Ada Scan)`;
        else if (hasMan) kehadiran = `${row.cutiJenis} (Ada Manual)`;
        else kehadiran = row.cutiJenis;
      }
      const keteranganAlasan = [row.manualAlasan, row.cutiAlasan ? `${row.cutiJenis}: ${row.cutiAlasan}` : ''].filter(Boolean).join(' | ');
      return {
        ...row,
        kehadiran,
        keteranganAlasan
      };
    }).sort(compareByNamaThenTanggal);
  }

  function renderFingerprintTab(d, formatTanggalId, Store) {
    const conv = state.fpConverted;
    const enriched = conv ? enrichConvertedRows(conv.rows, d, Store) : [];
    const totalRows = enriched.length;
    const countLengkap = enriched.filter((r) => r.statusScan === 'Lengkap').length;
    const countIncomplete = enriched.filter((r) => r.statusScan === 'Hanya Masuk' || r.statusScan === 'Hanya Pulang').length;
    const countManual = enriched.filter((r) => r.hasManual).length;
    const countCuti = enriched.filter((r) => r.hasCuti).length;
    const countAlready = enriched.filter((r) => r.hasFp && r.alreadyImported).length;
    const countNewFp = enriched.filter((r) => r.hasFp && !r.alreadyImported).length;

    const filteredPreview = enriched.filter((r) => {
      if (state.fpPreviewFilter === 'INCOMPLETE') return r.statusScan === 'Hanya Masuk' || r.statusScan === 'Hanya Pulang';
      if (state.fpPreviewFilter === 'MANUAL') return r.hasManual;
      if (state.fpPreviewFilter === 'CUTI') return r.hasCuti;
      if (state.fpPreviewFilter === 'NEW') return r.hasFp && !r.alreadyImported;
      return true;
    });

    const combinedResults = buildCombinedResultRows(d, Store);
    const fpListFiltered = combinedResults.filter((f) => {
      if (!state.fpSearch) return true;
      const hay = `${f.tanggal} ${f.idKaryawan} ${f.nama} ${f.kehadiran} ${f.hasilPencocokan} ${f.keteranganAlasan} ${f.batchImpor}`.toLowerCase();
      return hay.includes(state.fpSearch);
    });

    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div>
            <h3 style="font-size:1rem; margin:0 0 4px;">Konverter & Impor Mesin Fingerprint</h3>
            <p style="font-size:0.84rem; color:var(--text-muted); margin:0;">
              Unggah file <strong>log mentah mesin fingerprint</strong> (<code>NIK</code>, <code>Nama</code>, <code>Waktu</code>) <em>atau</em> file format Matador (<code>Tanggal</code>, <code>ID Karyawan</code>, <code>Jam Masuk</code>, <code>Jam Pulang</code>). Sistem otomatis mengonversi ke format Matador & mencocokkan dengan Absen Manual & Cuti.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnToggleFpPaste">
            ${state.fpPasteOpen ? '✕ Tutup Tempel Teks' : '📋 Tempel dari Excel'}
          </button>
        </div>

        <div class="form-group" style="margin-top:10px;">
          <input type="file" id="fpFile" class="form-control" accept=".xlsx,.xls,.csv,.txt">
        </div>

        ${state.fpPasteOpen ? `
          <div style="margin-bottom:12px; padding:10px; border:1px dashed var(--border-color); border-radius:10px; background:var(--bg-subtle);">
            <label class="form-label" for="fpPasteInput" style="font-size:0.82rem;">Salin baris dari Excel (NIK, Nama, Waktu) lalu tempel di sini:</label>
            <textarea id="fpPasteInput" class="form-control" rows="5" placeholder="12548144&#9;LILIS SAADAH&#9;01/10/2026 07:15">${esc(state.fpPasteText)}</textarea>
            <div style="margin-top:8px; display:flex; gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="btnParseFpPaste">⚙️ Konversi Data Tempelan</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btnClearFpPaste">Bersihkan</button>
            </div>
          </div>
        ` : ''}

        ${conv ? `
          <div style="padding:12px; border:1px solid var(--border-color); border-radius:10px; background:var(--bg-subtle); margin-top:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
              <div style="font-size:0.85rem;">
                <span class="badge ${conv.mode === 'RAW_LOG' ? 'badge-blue' : 'badge-success'}">
                  ${conv.mode === 'RAW_LOG' ? 'Konversi Log Mentah → Matador' : 'Format Matador'}
                </span>
                <strong style="margin-left:6px;">${esc(state.fpSourceName || 'Data Tempelan')}</strong>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btnResetFpConv">Reset</button>
            </div>

            ${conv.mode === 'RAW_LOG' ? `
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:8px; margin-bottom:10px;">
                <div>
                  <label class="form-label" for="fpDateOrder" style="font-size:0.76rem; margin-bottom:3px;">Format Tanggal Sumber</label>
                  <select id="fpDateOrder" class="form-control" style="padding:6px 8px; font-size:0.82rem;">
                    <option value="DMY" ${state.fpDateOrder === 'DMY' ? 'selected' : ''}>DD/MM/YYYY (Indonesia)</option>
                    <option value="MDY" ${state.fpDateOrder === 'MDY' ? 'selected' : ''}>MM/DD/YYYY (US)</option>
                  </select>
                </div>
                <div>
                  <label class="form-label" for="fpCutoff" style="font-size:0.76rem; margin-bottom:3px;">Batas Masuk/Pulang (1x Scan)</label>
                  <input type="time" id="fpCutoff" class="form-control" style="padding:6px 8px; font-size:0.82rem;" value="${esc(state.fpCutoff)}">
                </div>
                <div>
                  <label class="form-label" for="fpDedupMin" style="font-size:0.76rem; margin-bottom:3px;">Gabung Tap Ganda (Menit)</label>
                  <input type="number" id="fpDedupMin" class="form-control" style="padding:6px 8px; font-size:0.82rem;" min="0" max="120" value="${esc(state.fpDedupMin)}">
                </div>
              </div>
            ` : ''}

            <div style="display:flex; flex-wrap:wrap; gap:6px; font-size:0.8rem; margin-bottom:10px;">
              <span class="badge badge-neutral">Log masuk: ${conv.rawCount}</span>
              <span class="badge badge-blue">Hasil harian: ${totalRows}</span>
              <span class="badge badge-success">Lengkap: ${countLengkap}</span>
              ${countIncomplete > 0 ? `<span class="badge badge-warning">Tidak lengkap: ${countIncomplete}</span>` : ''}
              ${conv.dupMergedCount > 0 ? `<span class="badge badge-neutral">Tap ganda digabung: ${conv.dupMergedCount}</span>` : ''}
              ${countManual > 0 ? `<span class="badge badge-manual">Cocok Absen Manual: ${countManual}</span>` : ''}
              ${countCuti > 0 ? `<span class="badge badge-blue">Sakit/Cuti/Ijin/Khusus: ${countCuti}</span>` : ''}
              ${countAlready > 0 ? `<span class="badge badge-neutral">Sudah di database: ${countAlready}</span>` : ''}
            </div>

            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
              <select id="fpPreviewFilter" class="form-control" style="max-width:255px; padding:6px 8px; font-size:0.82rem;">
                <option value="ALL" ${state.fpPreviewFilter === 'ALL' ? 'selected' : ''}>Tampilkan Semua (${totalRows})</option>
                <option value="INCOMPLETE" ${state.fpPreviewFilter === 'INCOMPLETE' ? 'selected' : ''}>Hanya Scan Tidak Lengkap (${countIncomplete})</option>
                <option value="MANUAL" ${state.fpPreviewFilter === 'MANUAL' ? 'selected' : ''}>Ada / Hanya Absen Manual (${countManual})</option>
                <option value="CUTI" ${state.fpPreviewFilter === 'CUTI' ? 'selected' : ''}>Sakit / Cuti / Ijin / Khusus (${countCuti})</option>
                <option value="NEW" ${state.fpPreviewFilter === 'NEW' ? 'selected' : ''}>FP Belum di Database (${countNewFp})</option>
              </select>
              <div style="display:flex; flex-wrap:wrap; gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm" id="btnDownloadFpXlsx">⬇️ Unduh Excel Matador (.xlsx)</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btnDownloadFpCsv">⬇️ Unduh CSV</button>
                <button type="button" class="btn btn-primary btn-sm" id="btnRunFpImport">✓ Impor & Cocokkan ke Matador</button>
              </div>
            </div>

            <div class="table-wrap" style="max-height:320px; overflow:auto; background:var(--bg-card);">
              <table>
                <thead>
                  <tr>
                    <th>Nama & ID</th><th>Tanggal</th><th>Masuk (FP)</th><th>Pulang (FP)</th><th>Masuk (Manual)</th><th>Pulang (Manual)</th><th>Kehadiran</th><th>Pencocokan</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredPreview.length === 0
                    ? '<tr><td colspan="8" style="color:var(--text-muted);">Tidak ada baris sesuai filter.</td></tr>'
                    : filteredPreview.slice(0, 120).map((r) => `
                      <tr>
                        <td>
                          <strong>${esc(r.nama)}</strong>
                          <div class="tabular" style="font-size:0.75rem; color:var(--text-muted);">${esc(r.idKaryawan)}${r.alreadyImported ? ' · sudah diimpor' : ''}</div>
                        </td>
                        <td class="tabular" style="white-space:nowrap;">${esc(r.tanggal)}</td>
                        <td class="tabular">${esc(r.fpMasuk || '-')}</td>
                        <td class="tabular">${esc(r.fpPulang || '-')}</td>
                        <td class="tabular" style="color:var(--manual); font-weight:600;">${esc(r.manualMasuk || '-')}</td>
                        <td class="tabular" style="color:var(--manual); font-weight:600;">${esc(r.manualPulang || '-')}</td>
                        <td>${kehadiranBadgeHtml(r.kehadiran)}</td>
                        <td><span class="badge ${r.badgeCls}">${esc(r.matchLabel)}</span></td>
                      </tr>
                    `).join('')}
                </tbody>
              </table>
            </div>
            ${filteredPreview.length > 120 ? `<div style="font-size:0.76rem; color:var(--text-muted); margin-top:6px;">Menampilkan 120 dari ${filteredPreview.length} baris. Semua ${totalRows} baris tetap ikut diunduh / diimpor.</div>` : ''}
          </div>
        ` : ''}

        ${state.fpLastImportResult ? (() => {
          const res = state.fpLastImportResult;
          const tk = res.tanpaKeterangan || [];
          const hm = res.hadirManualOnly || [];
          return `
            <div class="alert alert-success" style="margin-top:12px;">
              ${esc(res.summaryText)} · Bentrok cuti ditemukan: <strong>${esc(res.bentrokCuti || 0)}</strong> · Hadir via Absen Manual saja: <strong>${esc(hm.length)}</strong>.
            </div>
            ${hm.length > 0 ? `
              <div class="alert alert-info" style="margin-top:8px;">
                <strong>${hm.length}</strong> catatan hadir lewat <strong>Absen Manual</strong> (tidak ada di mesin fingerprint pada periode tersebut):
                <div style="margin-top:6px; font-size:0.8rem;">${hm.slice(0, 30).map((x) => `<strong>${esc(x.nama)}</strong> (${esc(x.idKaryawan)}) · ${esc(x.tanggal)} · Masuk: ${esc(x.jamMasuk || '-')} / Pulang: ${esc(x.jamPulang || '-')} (${esc(x.alasan)})`).join('<br>')}</div>
              </div>
            ` : ''}
            ${tk.length > 0 ? `
              <div class="alert alert-warning" style="margin-top:8px;">
                <strong>${tk.length}</strong> karyawan aktif tanpa catatan hadir dan tanpa cuti pada tanggal impor:
                <div style="margin-top:6px; font-size:0.8rem;">${tk.slice(0, 15).map((x) => `${esc(x.nama)} (${esc(x.idKaryawan)}) · ${esc(x.tanggal)}`).join('<br>')}</div>
              </div>
            ` : ''}
          `;
        })() : ''}
      </div>

      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <h3 style="font-size:1rem; margin:0;">Hasil Pencocokan Fingerprint & Absen Manual (${fpListFiltered.length})</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <input type="search" id="fpSearchInput" class="form-control" style="max-width:220px; padding:6px 10px; font-size:0.82rem;" placeholder="Cari nama / NIK / status..." value="${esc(state.fpSearch)}">
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportFpResultXlsx">⬇️ Excel</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportFpResultCsv">⬇️ CSV</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nama & ID</th><th>Tanggal</th><th>Masuk (FP)</th><th>Pulang (FP)</th><th>Masuk (Manual)</th><th>Pulang (Manual)</th><th>Kehadiran</th><th>Hasil Pencocokan</th>
              </tr>
            </thead>
            <tbody>
              ${fpListFiltered.length === 0
                ? '<tr><td colspan="8" style="color:var(--text-muted);">Belum ada data fingerprint yang cocok / diimpor.</td></tr>'
                : fpListFiltered.map((f) => `
                    <tr>
                      <td>
                        <strong>${esc(f.nama)}</strong>
                        <div class="tabular" style="font-size:0.75rem; color:var(--text-muted);">${esc(f.idKaryawan)} · ${esc(f.batchImpor)}</div>
                      </td>
                      <td class="tabular" style="white-space:nowrap;">${formatTanggalId(f.tanggal)}</td>
                      <td class="tabular">${esc(f.fpMasuk || '-')}</td>
                      <td class="tabular">${esc(f.fpPulang || '-')}</td>
                      <td class="tabular" style="color:var(--manual); font-weight:600;">${esc(f.manualMasuk || '-')}</td>
                      <td class="tabular" style="color:var(--manual); font-weight:600;">${esc(f.manualPulang || '-')}</td>
                      <td>${kehadiranBadgeHtml(f.kehadiran)}</td>
                      <td>${fpResultBadge(f.hasilPencocokan)}${f.keteranganAlasan ? `<div style="font-size:0.74rem; color:var(--text-muted); margin-top:2px;">${esc(f.keteranganAlasan)}</div>` : ''}</td>
                    </tr>
                  `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindTabEvents(deps, d) {
    document.getElementById('btnRetryGps')?.addEventListener('click', () => {
      requestGps(() => {
        const el = document.getElementById('gpsStatusText');
        if (el) el.textContent = state.gpsStatus;
      });
    });

    const submitAbsen = async (tipe) => {
      const alasan = document.getElementById('absAlasan').value;
      if (!alasan) return deps.toast('Pilih alasan absen manual terlebih dahulu.', 'warning');
      const btn = document.getElementById(tipe === 'MASUK' ? 'btnAbsMasuk' : 'btnAbsPulang');
      btn.disabled = true;
      try {
        const file = document.getElementById('absFoto').files[0];
        const foto = file ? await compressSelfie(file) : null;
        const res = await deps.callAbsensi('clockAbsen', {
          tipe, alasan, lat: state.lat, lng: state.lng, foto
        }, { isWrite: true });
        if (!res.success) {
          deps.toast(res.message, 'danger');
          btn.disabled = false;
          return;
        }
        deps.toast(res.message, 'success');
        fetchData(deps, false);
      } catch (err) {
        deps.toast(err.message, 'danger');
        btn.disabled = false;
      }
    };

    document.getElementById('btnAbsMasuk')?.addEventListener('click', () => submitAbsen('MASUK'));
    document.getElementById('btnAbsPulang')?.addEventListener('click', () => submitAbsen('PULANG'));

    document.getElementById('btnPrintAbs')?.addEventListener('click', () => window.print());
    document.getElementById('btnExportAbsCsv')?.addEventListener('click', () => {
      deps.Export.exportCsv(
        ['Tanggal', 'ID Karyawan', 'Nama', 'Divisi', 'Jam Masuk', 'Jam Pulang', 'Jarak', 'Alasan', 'Sumber', 'Diverifikasi Oleh'],
        (d.manualList || []).map((m) => [m.tanggal, m.idKaryawan, m.namaKaryawan, m.divisi, m.jamMasuk, m.jamPulang, m.jarak, m.alasan, m.sumber, m.diverifikasiOleh]),
        'Absensi_Manual_Matador.csv'
      );
    });

    document.querySelectorAll('[data-ver-abs]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [idKaryawan, tanggal] = btn.getAttribute('data-ver-abs').split('|');
        const res = await deps.callAbsensi('verifyAbsen', { idKaryawan, tanggal }, { isWrite: true });
        if (res.success) { deps.toast(res.message, 'success'); fetchData(deps, false); }
        else deps.toast(res.message, 'danger');
      });
    });

    document.querySelectorAll('[data-cor-abs]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idKaryawan, tanggal, jm, jp] = btn.getAttribute('data-cor-abs').split('|');
        deps.openModal(
          `Koreksi Absen — ${idKaryawan} (${tanggal})`,
          `
          <form id="corAbsForm">
            <div class="form-group">
              <label class="form-label" for="corJm">Jam Masuk (HH:mm:ss)</label>
              <input type="text" id="corJm" class="form-control tabular" value="${esc(jm)}">
            </div>
            <div class="form-group">
              <label class="form-label" for="corJp">Jam Pulang (HH:mm:ss)</label>
              <input type="text" id="corJp" class="form-control tabular" value="${esc(jp)}">
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Koreksi</button>
          </form>
          `
        );
        document.getElementById('corAbsForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const res = await deps.callAbsensi('correctAbsen', {
            idKaryawan, tanggal,
            jamMasuk: document.getElementById('corJm').value.trim(),
            jamPulang: document.getElementById('corJp').value.trim()
          }, { isWrite: true });
          if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, false); }
          else deps.toast(res.message, 'danger');
        });
      });
    });

    const reconvertFpFromMatrix = () => {
      if (!state.fpMatrix) return;
      state.fpConverted = deps.Export.convertFingerprintMatrix(state.fpMatrix, state.fpXlsx, {
        dateOrder: state.fpDateOrder,
        cutoffTime: state.fpCutoff,
        dedupMinutes: state.fpDedupMin
      });
      render(deps);
    };

    document.getElementById('btnToggleFpPaste')?.addEventListener('click', () => {
      state.fpPasteOpen = !state.fpPasteOpen;
      render(deps);
    });

    document.getElementById('btnClearFpPaste')?.addEventListener('click', () => {
      state.fpPasteText = '';
      render(deps);
    });

    document.getElementById('btnParseFpPaste')?.addEventListener('click', async () => {
      const txt = (document.getElementById('fpPasteInput')?.value || '').trim();
      if (!txt) return deps.toast('Tempel data terlebih dahulu.', 'warning');
      state.fpPasteText = txt;
      try {
        const res = await deps.Export.convertFingerprintInput({ text: txt }, {
          dateOrder: state.fpDateOrder,
          cutoffTime: state.fpCutoff,
          dedupMinutes: state.fpDedupMin
        });
        if (!res.rows || res.rows.length === 0) {
          deps.toast('Data tempelan tidak terbaca. Pastikan berisi NIK, Nama, dan Waktu (atau Tanggal, ID Karyawan, Masuk, Pulang).', 'danger');
          return;
        }
        state.fpMatrix = res._matrix;
        state.fpXlsx = res._xlsx;
        state.fpSourceName = 'Data Tempelan Excel';
        state.fpConverted = res;
        state.fpLastImportResult = null;
        state.fpPreviewFilter = 'ALL';
        render(deps);
      } catch (err) {
        deps.toast(err.message, 'danger');
      }
    });

    document.getElementById('fpFile')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const res = await deps.Export.convertFingerprintInput(file, {
          dateOrder: state.fpDateOrder,
          cutoffTime: state.fpCutoff,
          dedupMinutes: state.fpDedupMin
        });
        if (!res.rows || res.rows.length === 0) {
          deps.toast('Data tidak terbaca. Pastikan kolom berisi NIK & Waktu atau Tanggal & ID Karyawan.', 'danger');
          return;
        }
        state.fpMatrix = res._matrix;
        state.fpXlsx = res._xlsx;
        state.fpSourceName = file.name;
        state.fpConverted = res;
        state.fpLastImportResult = null;
        state.fpPreviewFilter = 'ALL';
        render(deps);
      } catch (err) {
        deps.toast(err.message, 'danger');
      }
    });

    document.getElementById('fpDateOrder')?.addEventListener('change', (e) => {
      state.fpDateOrder = e.target.value;
      reconvertFpFromMatrix();
    });
    document.getElementById('fpCutoff')?.addEventListener('change', (e) => {
      state.fpCutoff = e.target.value || '12:00';
      reconvertFpFromMatrix();
    });
    document.getElementById('fpDedupMin')?.addEventListener('change', (e) => {
      state.fpDedupMin = Math.max(0, Number(e.target.value || 30));
      reconvertFpFromMatrix();
    });
    document.getElementById('fpPreviewFilter')?.addEventListener('change', (e) => {
      state.fpPreviewFilter = e.target.value;
      render(deps);
    });
    document.getElementById('btnResetFpConv')?.addEventListener('click', () => {
      state.fpMatrix = null;
      state.fpXlsx = null;
      state.fpSourceName = '';
      state.fpConverted = null;
      state.fpLastImportResult = null;
      render(deps);
    });

    document.getElementById('btnDownloadFpXlsx')?.addEventListener('click', async () => {
      if (!state.fpConverted || !state.fpConverted.rows.length) return;
      const enriched = enrichConvertedRows(state.fpConverted.rows, d, deps.Store);
      try {
        await deps.Export.exportFingerprintMatadorXlsx(enriched, 'Fingerprint_Matador_Siap_Impor.xlsx');
        deps.toast('File Excel hasil konversi berhasil diunduh.', 'success');
      } catch (err) {
        deps.toast(err.message, 'warning');
      }
    });

    document.getElementById('btnDownloadFpCsv')?.addEventListener('click', () => {
      if (!state.fpConverted || !state.fpConverted.rows.length) return;
      const enriched = enrichConvertedRows(state.fpConverted.rows, d, deps.Store);
      deps.Export.exportCsv(
        ['Nama', 'ID Karyawan', 'Tanggal', 'Masuk (FP)', 'Pulang (FP)', 'Masuk (Manual)', 'Pulang (Manual)', 'Kehadiran', 'Keterangan / Alasan', 'Status Pencocokan'],
        enriched.map((r) => [r.nama, r.idKaryawan, r.tanggal, r.fpMasuk, r.fpPulang, r.manualMasuk, r.manualPulang, r.kehadiran, r.keteranganAlasan, r.matchLabel]),
        'Fingerprint_Matador_Siap_Impor.csv'
      );
    });

    document.getElementById('btnRunFpImport')?.addEventListener('click', async () => {
      if (!state.fpConverted || !state.fpConverted.rows.length) return;
      const btn = document.getElementById('btnRunFpImport');
      btn.disabled = true;
      btn.textContent = 'Memproses pencocokan...';
      try {
        const rows = state.fpConverted.rows.map((r) => ({
          tanggal: r.tanggal,
          idKaryawan: r.idKaryawan,
          jamMasuk: r.jamMasuk,
          jamPulang: r.jamPulang
        }));
        const res = await deps.callAbsensi('importFingerprint', { rows }, { isWrite: true });
        if (!res.success) {
          deps.toast(res.message, 'danger');
          btn.disabled = false;
          btn.textContent = '✓ Impor & Cocokkan ke Matador';
          return;
        }
        // Fallback client-side jika backend GAS belum diperbarui untuk mengembalikan hadirManualOnly
        let hadirManualOnly = res.data.hadirManualOnly;
        if (!Array.isArray(hadirManualOnly)) {
          const fpKeys = {};
          rows.forEach((r) => { fpKeys[`${r.tanggal}::${r.idKaryawan}`] = true; });
          const dates = rows.map((r) => r.tanggal).filter(Boolean).sort();
          const minD = dates[0] || '';
          const maxD = dates[dates.length - 1] || '';
          hadirManualOnly = (d.manualList || [])
            .filter((m) => minD && maxD && m.tanggal >= minD && m.tanggal <= maxD && !fpKeys[`${m.tanggal}::${m.idKaryawan}`])
            .map((m) => ({
              tanggal: m.tanggal,
              idKaryawan: m.idKaryawan,
              nama: m.namaKaryawan || m.idKaryawan,
              jamMasuk: m.jamMasuk || '',
              jamPulang: m.jamPulang || '',
              alasan: m.alasan || ''
            }))
            .sort(compareByNamaThenTanggal);
        }
        state.fpLastImportResult = {
          summaryText: res.message,
          bentrokCuti: res.data.bentrokCuti || 0,
          hadirManualOnly,
          tanpaKeterangan: (res.data.tanpaKeterangan || []).slice().sort(compareByNamaThenTanggal)
        };
        deps.toast('Impor & pencocokan selesai.', 'success');
        fetchData(deps, false);
      } catch (err) {
        deps.toast(err.message, 'danger');
        btn.disabled = false;
        btn.textContent = '✓ Impor & Cocokkan ke Matador';
      }
    });

    let fpSearchTimer;
    document.getElementById('fpSearchInput')?.addEventListener('input', (e) => {
      clearTimeout(fpSearchTimer);
      fpSearchTimer = setTimeout(() => {
        const pos = e.target.selectionStart || 0;
        state.fpSearch = e.target.value.trim().toLowerCase();
        render(deps);
        const el = document.getElementById('fpSearchInput');
        if (el) {
          el.focus();
          try { el.setSelectionRange(pos, pos); } catch (ignore) {}
        }
      }, 220);
    });

    document.getElementById('btnExportFpResultXlsx')?.addEventListener('click', async () => {
      const list = buildCombinedResultRows(d, deps.Store);
      if (list.length === 0) return deps.toast('Belum ada data hasil pencocokan.', 'warning');
      try {
        await deps.Export.exportFingerprintMatadorXlsx(list, 'Hasil_Pencocokan_Fingerprint_Manual_Matador.xlsx');
        deps.toast('Excel hasil pencocokan berhasil diunduh.', 'success');
      } catch (err) {
        deps.toast(err.message, 'warning');
      }
    });

    document.getElementById('btnExportFpResultCsv')?.addEventListener('click', () => {
      const list = buildCombinedResultRows(d, deps.Store);
      if (list.length === 0) return deps.toast('Belum ada data hasil pencocokan.', 'warning');
      deps.Export.exportCsv(
        ['Nama', 'ID Karyawan', 'Tanggal', 'Masuk (FP)', 'Pulang (FP)', 'Masuk (Manual)', 'Pulang (Manual)', 'Kehadiran', 'Keterangan / Alasan', 'Hasil Pencocokan'],
        list.map((f) => [f.nama, f.idKaryawan, f.tanggal, f.fpMasuk, f.fpPulang, f.manualMasuk, f.manualPulang, f.kehadiran, f.keteranganAlasan, f.hasilPencocokan]),
        'Hasil_Pencocokan_Fingerprint_Manual_Matador.csv'
      );
    });
  }

  async function ensureCutiFallback(deps) {
    state.cutiFallbackLoaded = true;
    try {
      const cachedCuti = deps.Store.get('cuti_bootstrap');
      let cutiSource = cachedCuti && cachedCuti.data ? cachedCuti.data : null;
      if (!cutiSource || !deps.Store.isFresh(cachedCuti)) {
        const cutiRes = await deps.callCuti('bootstrap', {});
        if (cutiRes && cutiRes.success && cutiRes.data) {
          cutiSource = cutiRes.data;
          deps.Store.set('cuti_bootstrap', cutiRes.data);
        }
      }
      if (cutiSource && Array.isArray(cutiSource.pengajuan) && state.data) {
        state.data = {
          ...state.data,
          cutiApprovedList: cutiSource.pengajuan
            .filter((p) => p.status === 'Approved')
            .map((p) => ({
              idKaryawan: p.idKaryawan,
              nama: p.namaKaryawan || '',
              jenis: p.jenis || '',
              mulai: p.tanggalMulai || '',
              selesai: p.tanggalSelesai || '',
              alasan: p.alasan || ''
            }))
        };
        deps.Store.set('absensi_bootstrap', state.data);
        if (window.location.hash === '#/absensi') render(deps);
      }
    } catch (ignore) {}
  }

  async function fetchData(deps, showToast) {
    try {
      const res = await deps.callAbsensi('bootstrap', {});
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      let nextData = res.data || {};
      if (nextData.role === 'Supervisor' && !Array.isArray(nextData.cutiApprovedList)) {
        const cachedCuti = deps.Store.get('cuti_bootstrap');
        let cutiSource = cachedCuti && cachedCuti.data ? cachedCuti.data : null;
        if (!cutiSource || !deps.Store.isFresh(cachedCuti)) {
          try {
            const cutiRes = await deps.callCuti('bootstrap', {});
            if (cutiRes && cutiRes.success && cutiRes.data) {
              cutiSource = cutiRes.data;
              deps.Store.set('cuti_bootstrap', cutiRes.data);
            }
          } catch (ignore) {}
        }
        if (cutiSource && Array.isArray(cutiSource.pengajuan)) {
          nextData = {
            ...nextData,
            cutiApprovedList: cutiSource.pengajuan
              .filter((p) => p.status === 'Approved')
              .map((p) => ({
                idKaryawan: p.idKaryawan,
                nama: p.namaKaryawan || '',
                jenis: p.jenis || '',
                mulai: p.tanggalMulai || '',
                selesai: p.tanggalSelesai || '',
                alasan: p.alasan || ''
              }))
          };
        }
      }
      state.data = nextData;
      deps.Store.set('absensi_bootstrap', nextData);
      if (window.location.hash === '#/absensi') render(deps);
      if (showToast) deps.toast('Data absensi diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
