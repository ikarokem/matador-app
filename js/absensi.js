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
    lng: null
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
        ${state.tab === 'riwayat' ? renderRiwayatTab(d, deps.formatTanggalId) : (state.tab === 'fingerprint' && isSup ? renderFingerprintTab(d, deps.formatTanggalId) : renderAbsenTab(d, deps.formatTanggalId))}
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

    if (!Store.isFresh(cached) || !state.data) fetchData(deps, false);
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

  function renderFingerprintTab(d, formatTanggalId) {
    return `
      <div class="card" style="margin-bottom:16px;">
        <h3 style="font-size:1rem; margin-bottom:8px;">Impor File Mesin Fingerprint (Excel / CSV)</h3>
        <p style="font-size:0.84rem; color:var(--text-muted); margin-top:0;">
          Kolom yang dibaca: <code>Tanggal</code> (YYYY-MM-DD), <code>ID Karyawan</code> (8 digit teks), <code>Jam Masuk</code>, <code>Jam Pulang</code>. Impor ulang file yang sama otomatis melewati baris duplikat.
        </p>
        <div class="form-group">
          <input type="file" id="fpFile" class="form-control" accept=".xlsx,.xls,.csv">
        </div>
        <div id="fpPreviewArea"></div>
      </div>

      <div class="card">
        <h3 style="font-size:1rem; margin-bottom:10px;">Hasil Pencocokan Fingerprint Terbaru</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tanggal</th><th>ID & Nama</th><th>Masuk</th><th>Pulang</th><th>Batch</th><th>Hasil Pencocokan</th></tr></thead>
            <tbody>
              ${(d.fingerprintList || []).length === 0
                ? '<tr><td colspan="6" style="color:var(--text-muted);">Belum ada data fingerprint yang diimpor.</td></tr>'
                : d.fingerprintList.map((f) => {
                  const isMismatch = f.hasilPencocokan && f.hasilPencocokan !== 'SESUAI';
                  return `
                    <tr>
                      <td class="tabular" style="white-space:nowrap;">${formatTanggalId(f.tanggal)}</td>
                      <td><strong>${esc(f.namaKaryawan)}</strong> <span class="id-pill">${esc(f.idKaryawan)}</span></td>
                      <td class="tabular">${esc(f.jamMasuk || '-')}</td>
                      <td class="tabular">${esc(f.jamPulang || '-')}</td>
                      <td style="font-size:0.78rem;">${esc(f.batchImpor)}</td>
                      <td><span class="badge ${isMismatch ? 'badge-danger' : 'badge-success'}">${esc(f.hasilPencocokan)}</span></td>
                    </tr>
                  `;
                }).join('')}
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

    document.getElementById('fpFile')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const area = document.getElementById('fpPreviewArea');
      area.innerHTML = '<p>Membaca file fingerprint...</p>';
      try {
        const rows = await deps.Export.parseFingerprintFile(file);
        if (rows.length === 0) {
          area.innerHTML = '<div class="alert alert-danger">Data tidak terbaca. Pastikan ada kolom Tanggal dan ID Karyawan.</div>';
          return;
        }
        area.innerHTML = `
          <div style="margin-bottom:8px;">Terbaca <strong>${rows.length}</strong> baris. Pratinjau 20 baris pertama:</div>
          <div class="table-wrap" style="max-height:200px; overflow:auto; margin-bottom:10px;">
            <table>
              <thead><tr><th>Tanggal</th><th>ID Karyawan</th><th>Masuk</th><th>Pulang</th></tr></thead>
              <tbody>${rows.slice(0, 20).map((r) => `<tr><td class="tabular">${esc(r.tanggal)}</td><td class="tabular">${esc(r.idKaryawan)}</td><td class="tabular">${esc(r.jamMasuk)}</td><td class="tabular">${esc(r.jamPulang)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <button type="button" class="btn btn-primary" id="btnRunFpImport">Impor & Cocokkan dengan Data Cuti</button>
        `;
        document.getElementById('btnRunFpImport').addEventListener('click', async () => {
          const btn = document.getElementById('btnRunFpImport');
          btn.disabled = true;
          btn.textContent = 'Memproses pencocokan...';
          const res = await deps.callAbsensi('importFingerprint', { rows }, { isWrite: true });
          if (!res.success) {
            deps.toast(res.message, 'danger');
            btn.disabled = false;
            return;
          }
          const tk = res.data.tanpaKeterangan || [];
          area.innerHTML = `
            <div class="alert alert-success">
              ${esc(res.message)} · Bentrok cuti ditemukan: <strong>${esc(res.data.bentrokCuti)}</strong>.
            </div>
            ${tk.length > 0 ? `
              <div class="alert alert-warning">
                <strong>${tk.length}</strong> karyawan aktif tanpa catatan hadir dan tanpa cuti pada tanggal impor:
                <div style="margin-top:6px; font-size:0.8rem;">${tk.slice(0, 15).map((x) => `${esc(x.tanggal)}: ${esc(x.nama)} (${esc(x.idKaryawan)})`).join('<br>')}</div>
              </div>
            ` : ''}
          `;
          fetchData(deps, false);
        });
      } catch (err) {
        area.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
      }
    });
  }

  async function fetchData(deps, showToast) {
    try {
      const res = await deps.callAbsensi('bootstrap', {});
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.data = res.data;
      deps.Store.set('absensi_bootstrap', res.data);
      if (window.location.hash === '#/absensi') render(deps);
      if (showToast) deps.toast('Data absensi diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
