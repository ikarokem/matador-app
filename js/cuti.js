/**
 * Modul UI Ijin/Cuti — Matador Tahap 2
 * Mendukung: Pengajuan (dengan kompresi gambar & draf offline), Persetujuan 1 tingkat,
 * Ubah jenis sebelum Approved, Peringatan saldo & bentrok tim, Kalender Tim, dan Rekap Excel/PDF.
 */
window.MatadorCuti = (() => {
  const DRAFT_KEY = 'matador:v1:cuti_draft';

  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const state = {
    userId: '',
    tab: '', // 'pengajuan' (Riwayat) | 'kalender' | 'rekap' | 'laporan'
    bootstrap: null,
    filterStatus: 'Menunggu',
    filterJenis: '',
    search: '',
    calMonth: new Date().toISOString().slice(0, 7),
    calFilterJabatan: '',
    calFilterJenis: '',
    rekapBulan: '',
    rekapData: null,
    lapDari: null,
    lapSampai: null,
    lapStatus: 'Approved',
    lapDivisi: '',
    lapJabatan: '',
    lapSearch: ''
  };

  function statusBadge(status) {
    if (status === 'Approved') return '<span class="badge badge-success">✓ Approved</span>';
    if (status === 'Ditolak') return '<span class="badge badge-danger">✕ Ditolak</span>';
    if (status === 'Dibatalkan') return '<span class="badge badge-neutral">⊘ Dibatalkan</span>';
    return '<span class="badge badge-warning">⏳ Menunggu</span>';
  }

  function jenisBadge(jenis) {
    if (jenis === 'Cuti') return '<span class="badge badge-jenis-cuti">Cuti</span>';
    if (jenis === 'Sakit') return '<span class="badge badge-jenis-sakit">Sakit</span>';
    if (jenis === 'Khusus') return '<span class="badge badge-jenis-khusus">Khusus</span>';
    return '<span class="badge badge-jenis-ijin">Ijin</span>';
  }

  function calJenisClass(jenis) {
    if (jenis === 'Cuti') return 'cal-jenis-cuti';
    if (jenis === 'Sakit') return 'cal-jenis-sakit';
    if (jenis === 'Khusus') return 'cal-jenis-khusus';
    return 'cal-jenis-ijin';
  }

  function getDefaultPeriodeTahun() {
    const now = new Date();
    return (now.getMonth() + 1 >= 6) ? now.getFullYear() : now.getFullYear() - 1;
  }

  function formatPeriodeLabel(tahun) {
    const y = Number(tahun || getDefaultPeriodeTahun());
    return `Jun ${y} – Mei ${y + 1}`;
  }

  function getDefaultLapRange(b) {
    const yr = Number((b && b.tahun) || getDefaultPeriodeTahun());
    return {
      dari: `${yr}-06-01`,
      sampai: `${yr + 1}-05-31`
    };
  }

  async function compressImageIfNeeded(file) {
    if (!file) return null;
    if (file.type === 'application/pdf') {
      if (file.size > 2.5 * 1024 * 1024) throw new Error('Ukuran PDF maksimal 2.5 MB.');
      const buf = await file.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return { name: file.name, mimeType: 'application/pdf', base64: btoa(binary) };
    }

    if (!file.type.startsWith('image/')) {
      throw new Error('Lampiran harus berupa gambar (JPG/PNG) atau PDF.');
    }

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        i.src = imgUrl;
      });
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      return {
        name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
        mimeType: 'image/jpeg',
        base64: dataUrl.split(',')[1]
      };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  async function render(deps) {
    const { renderShell, callCuti, Store, Auth, toast, openModal, closeModal, formatTanggalId, Export } = deps;
    const curUserId = (Auth.getUser() || {}).id || '';
    if (state.userId !== curUserId) {
      state.userId = curUserId;
      state.bootstrap = null;
      state.rekapData = null;
      state.tab = '';
    }
    const cached = Store.get('cuti_bootstrap');
    if (cached && cached.data && !state.bootstrap) {
      state.bootstrap = cached.data;
    }

    const b = state.bootstrap || {
      role: Auth.getAppRole('ijin-cuti'),
      tahun: getDefaultPeriodeTahun(),
      saldoSaya: { jatah: 12, terpakai: 0, sisa: 12 },
      teamMembers: [],
      pengajuan: []
    };

    const role = b.role || Auth.getAppRole('ijin-cuti');
    const canSeeTeam = role === 'Supervisor' || role === 'Leader';
    if (window.__matadorCutiTargetTab) {
      state.tab = window.__matadorCutiTargetTab.tab || 'pengajuan';
      if (window.__matadorCutiTargetTab.filterStatus !== undefined) {
        state.filterStatus = window.__matadorCutiTargetTab.filterStatus;
      }
      window.__matadorCutiTargetTab = null;
    } else if (!state.tab) {
      state.tab = role === 'Supervisor' ? 'kalender' : 'pengajuan';
    }

    const tabsHtml = canSeeTeam ? `
      <div class="tab-bar no-print">
        <button type="button" class="tab-btn ${state.tab === 'kalender' ? 'active' : ''}" data-cuti-tab="kalender">Kalender Tim</button>
        <button type="button" class="tab-btn ${state.tab === 'rekap' ? 'active' : ''}" data-cuti-tab="rekap">Kuota</button>
        <button type="button" class="tab-btn ${state.tab === 'laporan' ? 'active' : ''}" data-cuti-tab="laporan">Rekap</button>
      </div>
    ` : '';

    let tabBody = '';
    if (state.tab === 'kalender' && canSeeTeam) {
      tabBody = renderKalenderTab(b);
    } else if (state.tab === 'rekap' && canSeeTeam) {
      tabBody = renderRekapTab(b);
    } else if (state.tab === 'laporan' && canSeeTeam) {
      tabBody = renderLaporanTab(b, formatTanggalId);
    } else {
      tabBody = renderPengajuanTab(b, role, formatTanggalId);
    }

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Ijin / Cuti</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">
            Hak Anda: <span class="badge badge-blue">${esc(role || 'Karyawan')}</span> · Periode ${esc(formatPeriodeLabel(b.tahun))}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="btn btn-primary" id="btnAjukanCuti">+ Ajukan Ijin / Cuti</button>
          <button type="button" class="btn btn-secondary ${state.tab === 'pengajuan' ? 'btn-tab-active' : ''}" data-cuti-tab="pengajuan" id="btnTabRiwayat">Riwayat</button>
          <button type="button" class="btn btn-secondary btn-icon" id="btnRefreshCuti" title="Segarkan">↻</button>
        </div>
      </div>

      ${tabsHtml}
      <div id="cutiTabContent">${tabBody}</div>
    `);

    document.querySelectorAll('[data-cuti-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.getAttribute('data-cuti-tab');
        if (state.tab === 'rekap' && !state.rekapData) {
          fetchRekap(deps, false);
        }
        render(deps);
      });
    });

    document.getElementById('btnRefreshCuti').addEventListener('click', () => fetchBootstrap(deps, true));
    document.getElementById('btnAjukanCuti').addEventListener('click', () => showAjukanModal(deps, b));

    bindTabEvents(deps, b);

    if (!Store.isFresh(cached) || !state.bootstrap) {
      fetchBootstrap(deps, false);
    }
  }

  function renderPengajuanTab(b, role, formatTanggalId) {
    const isSup = role === 'Supervisor';
    const showAksiCol = isSup || role === 'Leader';
    const curUser = window.MatadorAuth.getUser() || {};
    const s = b.saldoSaya || { jatah: 12, terpakai: 0, sisa: 12 };
    const filtered = (b.pengajuan || []).filter((p) => {
      if (!isSup) return p.idKaryawan === curUser.id;
      if (state.filterStatus && p.status !== state.filterStatus) return false;
      if (state.filterJenis && p.jenis !== state.filterJenis) return false;
      if (state.search) {
        const hay = `${p.idPengajuan} ${p.idKaryawan} ${p.namaKaryawan} ${p.divisi} ${p.alasan}`.toLowerCase();
        if (!hay.includes(state.search)) return false;
      }
      return true;
    });

    const tableRowsHtml = filtered.length === 0
      ? `<tr><td colspan="${showAksiCol ? 6 : 5}" style="color:var(--text-muted);">${isSup ? 'Belum ada pengajuan yang sesuai filter.' : 'Belum ada riwayat ijin / cuti yang tercatat.'}</td></tr>`
      : filtered.map((p) => {
        const user = window.MatadorAuth.getUser() || {};
        const canCancelPending = p.status === 'Menunggu' && role === 'Leader' && (p.idKaryawan === user.id || p.diajukanOleh === user.id);
        const onBehalf = p.diajukanOleh && p.diajukanOleh !== p.idKaryawan;
        const tglText = p.tanggalMulai === p.tanggalSelesai
          ? formatTanggalId(p.tanggalMulai)
          : `${formatTanggalId(p.tanggalMulai)} s.d. ${formatTanggalId(p.tanggalSelesai)}`;

        const hasConflict = Boolean(p.peringatanBentrok && p.peringatanBentrok.bentrok && isSup);
        const extraNotes = [
          onBehalf ? `Diajukan oleh: ${esc(p.namaPengaju)}` : '',
          p.peringatanSaldo && isSup ? `⚠️ Melebihi saldo (${esc(p.sisaSaldoSaatIni)} hr)` : '',
          p.catatan ? `Catatan: ${esc(p.catatan)}` : ''
        ].filter(Boolean);

        return `
          <tr>
            <td>
              <strong>${esc(p.namaKaryawan)}</strong>
              <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
                <span class="id-pill">${esc(p.idKaryawan)}</span> · ${esc(p.divisi || '-')}
              </div>
            </td>
            <td>${jenisBadge(p.jenis)}</td>
            <td class="tabular">
              <div>${tglText}</div>
              <div style="font-size:0.76rem; color:var(--text-muted);"><strong>${esc(p.jumlahHari)} hari</strong></div>
            </td>
            <td style="max-width:240px;">
              <div>${esc(p.alasan || '-')}</div>
              ${hasConflict ? `<div style="margin-top:4px;"><span class="badge badge-danger" style="white-space:normal; text-align:left; border:1px solid #F87171;">⚠️ Bentrok tim: ${esc(p.peringatanBentrok.daftarLain.join(', '))}</span></div>` : ''}
              ${extraNotes.length > 0 ? `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:3px;">${extraNotes.join(' · ')}</div>` : ''}
              ${p.lampiran ? `<div style="margin-top:4px;"><a href="${esc(p.lampiran)}" target="_blank" rel="noopener" style="font-size:0.76rem; font-weight:700; color:var(--blue-primary);">📎 Lampiran</a></div>` : ''}
            </td>
            <td>${statusBadge(p.status)}</td>
            ${showAksiCol ? `
              <td class="no-print sticky-col-right" style="white-space:nowrap;">
                <div style="display:flex; gap:6px; flex-wrap:nowrap;">
                  ${isSup ? `
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-id="${esc(p.idPengajuan)}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-id="${esc(p.idPengajuan)}">Hapus</button>
                  ` : `
                    ${canCancelPending ? `<button type="button" class="btn btn-secondary btn-sm" data-cancel-id="${esc(p.idPengajuan)}">Batalkan</button>` : ''}
                  `}
                </div>
              </td>
            ` : ''}
          </tr>
        `;
      }).join('');

    const listHtml = `
      <div class="table-wrap">
        <table class="table-compact-cuti">
          <thead>
            <tr>
              <th>Karyawan</th><th>Jenis</th><th>Tanggal</th><th>Alasan</th><th>Status</th>${showAksiCol ? '<th class="no-print sticky-col-right">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>
      </div>
    `;

    return `
      <div class="grid-stats" style="grid-template-columns:repeat(3, 1fr);">
        <div class="stat-card">
          <div class="stat-label">Jatah Cuti (${esc(formatPeriodeLabel(s.tahun || b.tahun))})</div>
          <div class="stat-value tabular">${esc(s.jatah)} <span style="font-size:0.85rem; font-weight:500;">hari</span></div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Terpakai</div>
          <div class="stat-value tabular">${esc(s.terpakai)} <span style="font-size:0.85rem; font-weight:500;">hari</span></div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Sisa Saldo</div>
          <div class="stat-value tabular" style="color:${s.sisa <= 0 ? 'var(--danger)' : 'var(--success)'};">${esc(s.sisa)} <span style="font-size:0.85rem; font-weight:500;">hari</span></div>
        </div>
      </div>

      ${isSup ? `
        <div class="toolbar no-print">
          <input type="search" id="cutiSearch" class="form-control search-box" placeholder="Cari nama, ID, divisi, atau alasan..." value="${esc(state.search)}">
          <select id="cutiFilterStatus" class="form-control" style="max-width:160px;">
            <option value="">Semua Status</option>
            <option value="Menunggu" ${state.filterStatus === 'Menunggu' ? 'selected' : ''}>Menunggu</option>
            <option value="Approved" ${state.filterStatus === 'Approved' ? 'selected' : ''}>Approved</option>
            <option value="Ditolak" ${state.filterStatus === 'Ditolak' ? 'selected' : ''}>Ditolak</option>
            <option value="Dibatalkan" ${state.filterStatus === 'Dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
          </select>
          <select id="cutiFilterJenis" class="form-control" style="max-width:150px;">
            <option value="">Semua Jenis</option>
            <option value="Cuti" ${state.filterJenis === 'Cuti' ? 'selected' : ''}>Cuti</option>
            <option value="Sakit" ${state.filterJenis === 'Sakit' ? 'selected' : ''}>Sakit</option>
            <option value="Ijin" ${state.filterJenis === 'Ijin' ? 'selected' : ''}>Ijin</option>
            <option value="Khusus" ${state.filterJenis === 'Khusus' ? 'selected' : ''}>Khusus</option>
          </select>
        </div>
      ` : `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <h2 style="font-size:1.05rem; margin:0;">Riwayat Ijin / Cuti (${filtered.length})</h2>
        </div>
      `}

      ${listHtml}
    `;
  }

  function renderKalenderTab(b) {
    const [yr, mo] = state.calMonth.split('-').map(Number);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const firstDay = new Date(yr, mo - 1, 1).getDay(); // 0=Min
    const teamMap = {};
    (b.teamMembers || []).forEach((m) => { teamMap[m.id] = m; });
    const jabatanList = [...new Set([
      ...(b.teamMembers || []).map((m) => String(m.jabatan || '').trim()),
      ...(b.pengajuan || []).map((p) => String(p.jabatan || (teamMap[p.idKaryawan] && teamMap[p.idKaryawan].jabatan) || '').trim())
    ].filter(Boolean))].sort();

    const activeLeaves = (b.pengajuan || []).filter((p) => {
      if (p.status !== 'Approved' && p.status !== 'Menunggu') return false;
      const m = teamMap[p.idKaryawan] || {};
      const jab = String(p.jabatan || m.jabatan || '').trim();
      if (state.calFilterJabatan && jab !== state.calFilterJabatan) return false;
      if (state.calFilterJenis && p.jenis !== state.calFilterJenis) return false;
      return true;
    });

    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push('<div class="cal-cell cal-empty"></div>');

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayItems = activeLeaves.filter((p) => p.tanggalMulai <= iso && iso <= p.tanggalSelesai);
      cells.push(`
        <div class="cal-cell" data-cal-date="${iso}">
          <div class="cal-day-num tabular">${d}</div>
          <div class="cal-items">
            ${dayItems.slice(0, 3).map((x) => `
              <div class="cal-pill ${calJenisClass(x.jenis)} ${x.status === 'Menunggu' ? 'cal-is-pending' : ''}" title="${esc(x.namaKaryawan)} (${esc(x.jenis)} · ${esc(x.status)})">
                ${x.status === 'Menunggu' ? '⏳ ' : ''}${esc(x.namaKaryawan.split(' ')[0])}
              </div>
            `).join('')}
            ${dayItems.length > 3 ? `<div style="font-size:0.7rem; color:var(--text-muted);">+${dayItems.length - 3} lagi</div>` : ''}
          </div>
        </div>
      `);
    }

    const monthStart = `${state.calMonth}-01`;
    const monthEnd = `${state.calMonth}-${String(daysInMonth).padStart(2, '0')}`;
    const monthlyList = activeLeaves.filter((p) => p.tanggalMulai <= monthEnd && monthStart <= p.tanggalSelesai);

    return `
      <div class="toolbar">
        <input type="month" id="calMonthPick" class="form-control" style="max-width:180px;" value="${esc(state.calMonth)}">
        <select id="calJabatan" class="form-control" style="max-width:180px;">
          <option value="">Semua Jabatan</option>
          ${jabatanList.map((jb) => `<option value="${esc(jb)}" ${state.calFilterJabatan === jb ? 'selected' : ''}>${esc(jb)}</option>`).join('')}
        </select>
        <select id="calJenis" class="form-control" style="max-width:160px;">
          <option value="">Semua Jenis</option>
          <option value="Cuti" ${state.calFilterJenis === 'Cuti' ? 'selected' : ''}>Cuti</option>
          <option value="Sakit" ${state.calFilterJenis === 'Sakit' ? 'selected' : ''}>Sakit</option>
          <option value="Ijin" ${state.calFilterJenis === 'Ijin' ? 'selected' : ''}>Ijin</option>
          <option value="Khusus" ${state.calFilterJenis === 'Khusus' ? 'selected' : ''}>Khusus</option>
        </select>
      </div>

      <div class="card">
        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin-bottom:10px; font-size:0.78rem;">
          <span style="color:var(--text-muted); font-weight:600;">Warna Jenis:</span>
          <span class="badge badge-jenis-sakit">Sakit</span>
          <span class="badge badge-jenis-cuti">Cuti</span>
          <span class="badge badge-jenis-ijin">Ijin</span>
          <span class="badge badge-jenis-khusus">Khusus</span>
          <span style="color:var(--text-muted);">· ⏳ Menunggu</span>
        </div>
        <div class="cal-weekdays">
          <span>Min</span><span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span>
        </div>
        <div class="cal-grid">${cells.join('')}</div>
      </div>

      <div class="card" style="margin-top:14px;">
        <h3 style="font-size:1rem; margin-bottom:10px;">Daftar Cuti / Ijin Bulan Ini (${monthlyList.length})</h3>
        ${monthlyList.length === 0 ? '<p style="margin:0; color:var(--text-muted);">Tidak ada jadwal cuti/ijin di bulan ini.</p>' : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Nama</th><th>Jabatan</th><th>Jenis</th><th>Tanggal</th><th>Status</th></tr></thead>
              <tbody>
                ${monthlyList.map((p) => `
                  <tr>
                    <td><span class="id-pill">${esc(p.idKaryawan)}</span></td>
                    <td><strong>${esc(p.namaKaryawan)}</strong></td>
                    <td>${esc(p.jabatan || (teamMap[p.idKaryawan] && teamMap[p.idKaryawan].jabatan) || '-')}</td>
                    <td>${jenisBadge(p.jenis)}</td>
                    <td class="tabular">${esc(p.tanggalMulai)} s.d. ${esc(p.tanggalSelesai)} (${esc(p.jumlahHari)} hr)</td>
                    <td>${statusBadge(p.status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  function rekapCountCell(id, jenis, count, isSup, isBold = false) {
    const val = Number(count || 0);
    if (!isSup || val <= 0) {
      return isBold ? `<strong>${esc(val)}</strong>` : esc(val);
    }
    return `<button type="button" data-rekap-detail-id="${esc(id)}" data-rekap-jenis="${esc(jenis)}" title="Klik untuk melihat riwayat tanggal &amp; alasan (${esc(jenis === 'ALL' ? 'Semua' : jenis)})" style="background:rgba(37,99,235,0.1); color:var(--blue-primary); border:1px solid rgba(37,99,235,0.28); border-radius:6px; padding:2px 8px; font-weight:${isBold ? '800' : '700'}; cursor:pointer; font-variant-numeric:tabular-nums;">${esc(val)}</button>`;
  }

  function renderRekapTab(b) {
    const rawItems = (state.rekapData && state.rekapData.items) ? state.rekapData.items : [];
    const teamMap = {};
    (b.teamMembers || []).forEach((m) => { teamMap[m.id] = m; });
    const items = rawItems.slice().sort((a, c) =>
      String(a.nama || '').localeCompare(String(c.nama || ''), 'id', { sensitivity: 'base' }) || String(a.id || '').localeCompare(String(c.id || ''))
    );
    const isSup = b.role === 'Supervisor';
    const defaultBulan = new Date().toISOString().slice(0, 7);
    const displayBulan = state.rekapBulan || defaultBulan;

    return `
      <div class="toolbar no-print">
        <div class="date-slicer-group" style="max-width:240px;">
          <label class="date-slicer-label" for="rekapBulanPick">Bulan</label>
          <input type="month" id="rekapBulanPick" class="form-control" value="${esc(displayBulan)}">
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btnMuatRekap">Terapkan Bulan</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnResetRekapBulan">1 Tahun Penuh</button>
        <span class="badge ${state.rekapBulan ? 'badge-blue' : 'badge-neutral'}">${state.rekapBulan ? `Filter: ${esc(state.rekapBulan)}` : `Aktif: ${esc(formatPeriodeLabel(b.tahun))}`}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="btnExportRekapXlsx">⬇️ Excel (.xlsx)</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnPrintRekap">🖨️ PDF</button>
      </div>
      ${isSup ? '<div class="no-print" style="font-size:0.82rem; color:var(--text-muted); margin-bottom:10px;">💡 Tips Supervisor: Klik angka pada kolom <strong>Cuti, Sakit, Ijin, Khusus,</strong> atau <strong>Total Hr</strong> untuk melihat detail riwayat tanggal &amp; alasan.</div>' : ''}

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Nama</th><th>Jabatan</th><th>Jatah</th><th>Terpakai</th><th>Sisa</th>
              <th>Cuti</th><th>Sakit</th><th>Ijin</th><th>Khusus</th><th>Total Hr</th>
              ${isSup ? '<th class="no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${items.length === 0
              ? '<tr><td colspan="12" style="color:var(--text-muted);">Memuat data kuota saldo...</td></tr>'
              : items.map((r) => `
                <tr>
                  <td><span class="id-pill">${esc(r.id)}</span></td>
                  <td><strong>${esc(r.nama)}</strong></td>
                  <td>${esc(r.jabatan || (teamMap[r.id] && teamMap[r.id].jabatan) || '-')}</td>
                  <td class="tabular">${esc(r.jatah)}</td>
                  <td class="tabular">${esc(r.terpakai)}</td>
                  <td class="tabular"><strong style="color:${r.sisa <= 0 ? 'var(--danger)' : 'var(--success)'};">${esc(r.sisa)}</strong></td>
                  <td class="tabular">${rekapCountCell(r.id, 'Cuti', r.hariCuti, isSup)}</td>
                  <td class="tabular">${rekapCountCell(r.id, 'Sakit', r.hariSakit, isSup)}</td>
                  <td class="tabular">${rekapCountCell(r.id, 'Ijin', r.hariIjin, isSup)}</td>
                  <td class="tabular">${rekapCountCell(r.id, 'Khusus', r.hariKhusus, isSup)}</td>
                  <td class="tabular">${rekapCountCell(r.id, 'ALL', r.totalHari, isSup, true)}</td>
                  ${isSup ? `<td class="no-print"><button type="button" class="btn btn-secondary btn-sm" data-adj-id="${esc(r.id)}" data-adj-nama="${esc(r.nama)}" data-adj-jatah="${esc(r.jatah)}">Atur Jatah</button></td>` : ''}
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function bindTabEvents(deps, b) {
    let timer;
    document.getElementById('cutiSearch')?.addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.search = e.target.value.trim().toLowerCase();
        render(deps);
      }, 250);
    });

    document.getElementById('cutiFilterStatus')?.addEventListener('change', (e) => {
      state.filterStatus = e.target.value;
      render(deps);
    });

    document.getElementById('cutiFilterJenis')?.addEventListener('change', (e) => {
      state.filterJenis = e.target.value;
      render(deps);
    });

    document.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = (b.pengajuan || []).find((x) => x.idPengajuan === btn.getAttribute('data-edit-id'));
        if (p) showEditPengajuanModal(deps, p);
      });
    });

    document.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = (b.pengajuan || []).find((x) => x.idPengajuan === btn.getAttribute('data-delete-id'));
        if (p) handleDeletePengajuan(deps, p);
      });
    });

    document.querySelectorAll('[data-cancel-id]').forEach((btn) => {
      btn.addEventListener('click', () => handleCancel(deps, btn.getAttribute('data-cancel-id')));
    });

    document.getElementById('calMonthPick')?.addEventListener('change', (e) => {
      state.calMonth = e.target.value || state.calMonth;
      render(deps);
    });
    document.getElementById('calJabatan')?.addEventListener('change', (e) => {
      state.calFilterJabatan = e.target.value;
      render(deps);
    });
    document.getElementById('calJenis')?.addEventListener('change', (e) => {
      state.calFilterJenis = e.target.value;
      render(deps);
    });

    document.getElementById('btnMuatRekap')?.addEventListener('click', () => {
      state.rekapBulan = document.getElementById('rekapBulanPick').value;
      fetchRekap(deps, true);
    });
    document.getElementById('btnResetRekapBulan')?.addEventListener('click', () => {
      state.rekapBulan = '';
      fetchRekap(deps, true);
    });
    document.getElementById('btnExportRekapXlsx')?.addEventListener('click', async () => {
      const rawItems = (state.rekapData && state.rekapData.items) || [];
      if (rawItems.length === 0) return deps.toast('Belum ada data rekap untuk diunduh.', 'warning');
      const teamMap = {};
      (b.teamMembers || []).forEach((m) => { teamMap[m.id] = m; });
      const items = rawItems
        .map((r) => ({ ...r, jabatan: r.jabatan || (teamMap[r.id] && teamMap[r.id].jabatan) || '-' }))
        .sort((a, c) =>
          String(a.nama || '').localeCompare(String(c.nama || ''), 'id', { sensitivity: 'base' }) ||
          String(a.id || '').localeCompare(String(c.id || ''))
        );
      const companyName = (window.MatadorAuth && window.MatadorAuth.getPublicSettings && window.MatadorAuth.getPublicSettings().namaPerusahaan) || '';
      const namaBulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const nowDt = new Date();
      const nowYm = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}`;
      let periodStartYear;
      if (state.rekapBulan && /^\d{4}-\d{2}$/.test(state.rekapBulan)) {
        const [ry, rm] = state.rekapBulan.split('-').map(Number);
        periodStartYear = rm >= 6 ? ry : ry - 1;
      } else {
        periodStartYear = Number(b.tahun || getDefaultPeriodeTahun());
      }
      const periodStartYm = `${periodStartYear}-06`;
      const periodEndYm = `${periodStartYear + 1}-05`;

      let endYm;
      if (state.rekapBulan && /^\d{4}-\d{2}$/.test(state.rekapBulan)) {
        endYm = state.rekapBulan;
      } else {
        endYm = nowYm > periodEndYm ? periodEndYm : (nowYm < periodStartYm ? periodStartYm : nowYm);
        (b.pengajuan || []).forEach((p) => {
          if (p.status !== 'Approved' || !p.tanggalMulai) return;
          const ym = String(p.tanggalMulai).slice(0, 7);
          if (ym >= periodStartYm && ym <= periodEndYm && ym > endYm) endYm = ym;
        });
      }

      const monthlyTrend = [];
      let curY = periodStartYear;
      let curM = 6;
      for (let i = 0; i < 12; i++) {
        const ym = `${curY}-${String(curM).padStart(2, '0')}`;
        if (ym > endYm) break;
        monthlyTrend.push({ bulan: ym, label: namaBulan[curM - 1], cuti: 0, sakit: 0, khusus: 0, ijin: 0 });
        curM++;
        if (curM > 12) { curM = 1; curY++; }
      }
      (b.pengajuan || []).forEach((p) => {
        if (p.status !== 'Approved' || !p.tanggalMulai) return;
        const ym = String(p.tanggalMulai).slice(0, 7);
        const slot = monthlyTrend.find((x) => x.bulan === ym);
        if (!slot) return;
        const h = Number(p.jumlahHari || 1);
        if (p.jenis === 'Sakit') slot.sakit += h;
        else if (p.jenis === 'Khusus') slot.khusus += h;
        else if (p.jenis === 'Ijin') slot.ijin += h;
        else slot.cuti += h;
      });
      try {
        const periodeText = state.rekapBulan
          ? `Periode Bulan: ${state.rekapBulan}`
          : `Periode Tahunan: Jun ${periodStartYear} - Mei ${periodStartYear + 1}`;
        await deps.Export.exportRekapCutiXlsx(items, `Rekap_Absen_Karyawan_${state.rekapBulan || `${periodStartYear}-${periodStartYear + 1}`}.xlsx`, {
          companyName,
          tahun: periodStartYear,
          bulan: state.rekapBulan,
          periodeLabel: periodeText,
          monthlyTrend
        });
        deps.toast('Rekap Excel berhasil diunduh (ID bertipe teks).', 'success');
      } catch (err) {
        deps.toast(err.message, 'warning');
      }
    });
    document.getElementById('btnPrintRekap')?.addEventListener('click', () => window.print());

    document.querySelectorAll('[data-adj-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showAdjustSaldoModal(deps, {
          id: btn.getAttribute('data-adj-id'),
          nama: btn.getAttribute('data-adj-nama'),
          jatah: btn.getAttribute('data-adj-jatah'),
          tahun: b.tahun
        });
      });
    });

    document.querySelectorAll('[data-rekap-detail-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (b.role !== 'Supervisor') return;
        const targetId = btn.getAttribute('data-rekap-detail-id');
        const jenis = btn.getAttribute('data-rekap-jenis');
        const items = (state.rekapData && state.rekapData.items) || [];
        const item = items.find((x) => x.id === targetId);
        if (item) showRekapDetailModal(deps, item, jenis, b);
      });
    });

    let lapTimer;
    document.getElementById('lapSearch')?.addEventListener('input', (e) => {
      clearTimeout(lapTimer);
      lapTimer = setTimeout(() => {
        state.lapSearch = e.target.value.trim().toLowerCase();
        render(deps);
      }, 250);
    });
    document.getElementById('lapDari')?.addEventListener('change', (e) => { state.lapDari = e.target.value; render(deps); });
    document.getElementById('lapSampai')?.addEventListener('change', (e) => { state.lapSampai = e.target.value; render(deps); });
    document.getElementById('lapStatus')?.addEventListener('change', (e) => { state.lapStatus = e.target.value; render(deps); });
    document.getElementById('lapDivisi')?.addEventListener('change', (e) => { state.lapDivisi = e.target.value; render(deps); });
    document.getElementById('lapJabatan')?.addEventListener('change', (e) => { state.lapJabatan = e.target.value; render(deps); });
    document.getElementById('btnResetLap')?.addEventListener('click', () => {
      state.lapDari = null;
      state.lapSampai = null;
      state.lapStatus = 'Approved';
      state.lapDivisi = '';
      state.lapJabatan = '';
      state.lapSearch = '';
      render(deps);
    });
    document.getElementById('btnExportLapCsv')?.addEventListener('click', () => {
      const { rows, dari, sampai } = getLaporanFilteredData(b);
      if (rows.length === 0) return deps.toast('Tidak ada data rekap untuk diunduh.', 'warning');
      deps.Export.exportCsv(
        ['ID', 'Nama', 'Jabatan', 'Cuti (Hari)', 'Sakit (Hari)', 'Ijin (Hari)', 'Khusus (Hari)', 'Total Hari', 'Jumlah Pengajuan'],
        rows.map((r) => [r.id, r.nama, r.jabatan, r.Cuti, r.Sakit, r.Ijin, r.Khusus, r.totalHari, r.totalCount]),
        `Rekap_Ijin_Cuti_Matador_${dari || 'semua'}_${sampai || 'terbaru'}.csv`
      );
    });
    document.getElementById('btnPrintLap')?.addEventListener('click', () => window.print());
  }

  function showAjukanModal(deps, b) {
    const { callCuti, openModal, closeModal, toast } = deps;
    const role = b.role;
    const user = window.MatadorAuth.getUser() || {};
    const draft = (() => {
      try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}'); } catch (e) { return {}; }
    })();

    const canOnBehalf = (role === 'Leader' || role === 'Supervisor') && (b.teamMembers || []).length > 0;
    const todayIso = new Date().toISOString().slice(0, 10);

    openModal(
      'Ajukan Ijin / Cuti',
      `
      <form id="ajukanCutiForm">
        ${canOnBehalf ? `
          <div class="form-group">
            <label class="form-label" for="cTarget">Ajukan Untuk</label>
            <select id="cTarget" class="form-control">
              ${b.teamMembers.map((m) => `<option value="${esc(m.id)}" ${(draft.idKaryawan || user.id) === m.id ? 'selected' : ''}>${esc(m.id)} — ${esc(m.nama)} (${esc(m.divisi)})</option>`).join('')}
            </select>
          </div>
        ` : ''}

        <div class="form-group">
          <label class="form-label" for="cJenis">Jenis Pengajuan</label>
          <select id="cJenis" class="form-control" required>
            <option value="Cuti" ${(draft.jenis || 'Cuti') === 'Cuti' ? 'selected' : ''}>Cuti</option>
            <option value="Sakit" ${draft.jenis === 'Sakit' ? 'selected' : ''}>Sakit</option>
            <option value="Ijin" ${draft.jenis === 'Ijin' ? 'selected' : ''}>Ijin</option>
            <option value="Khusus" ${draft.jenis === 'Khusus' ? 'selected' : ''}>Khusus</option>
          </select>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="cMulai">Tanggal Mulai</label>
            <input type="date" id="cMulai" class="form-control" value="${esc(draft.tanggalMulai || todayIso)}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="cSelesai">Tanggal Selesai</label>
            <input type="date" id="cSelesai" class="form-control" value="${esc(draft.tanggalSelesai || todayIso)}" required>
          </div>
        </div>

        <div id="cDurasiInfo" class="alert alert-info" style="padding:8px 12px;"></div>

        <div class="form-group">
          <label class="form-label" for="cAlasan">Alasan</label>
          <textarea id="cAlasan" class="form-control" rows="3" required placeholder="Tuliskan alasan singkat dan jelas...">${esc(draft.alasan || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label" for="cLampiran">Lampiran Opsional (Surat Dokter / Foto / PDF)</label>
          <input type="file" id="cLampiran" class="form-control" accept="image/*,.pdf">
          <div class="form-hint">Foto akan dikompres otomatis agar hemat kuota HP.</div>
        </div>

        <button type="submit" class="btn btn-primary" id="btnKirimCuti" style="width:100%;">Kirim Pengajuan</button>
      </form>
      `
    );

    const updateDurasiPreview = () => {
      const m = document.getElementById('cMulai').value;
      const s = document.getElementById('cSelesai').value;
      const j = document.getElementById('cJenis').value;
      const box = document.getElementById('cDurasiInfo');
      if (!m || !s) {
        box.textContent = 'Pilih tanggal mulai dan selesai.';
        return;
      }
      const d1 = new Date(m + 'T00:00:00Z');
      const d2 = new Date(s + 'T00:00:00Z');
      const days = Math.round((d2 - d1) / 86400000) + 1;
      if (days <= 0) {
        box.className = 'alert alert-danger';
        box.textContent = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
        return;
      }
      const sisa = (b.saldoSaya && typeof b.saldoSaya.sisa === 'number') ? b.saldoSaya.sisa : 12;
      const targetSelf = !document.getElementById('cTarget') || document.getElementById('cTarget').value === user.id;
      if (j === 'Cuti' && targetSelf && days > sisa) {
        box.className = 'alert alert-warning';
        box.textContent = `Durasi: ${days} hari. Peringatan: melebihi sisa saldo Anda (${sisa} hari).`;
      } else {
        box.className = 'alert alert-info';
        box.textContent = `Durasi pengajuan: ${days} hari.${j === 'Cuti' && targetSelf ? ` Sisa saldo Anda saat ini: ${sisa} hari.` : ''}`;
      }

      // Simpan draf lokal (ketahanan jaringan HP)
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        idKaryawan: document.getElementById('cTarget')?.value || user.id,
        jenis: j,
        tanggalMulai: m,
        tanggalSelesai: s,
        alasan: document.getElementById('cAlasan').value
      }));
    };

    ['cMulai', 'cSelesai', 'cJenis', 'cAlasan', 'cTarget'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', updateDurasiPreview);
      document.getElementById(id)?.addEventListener('input', updateDurasiPreview);
    });
    updateDurasiPreview();

    document.getElementById('ajukanCutiForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnKirimCuti');
      btn.disabled = true;
      btn.textContent = 'Mengirim pengajuan...';

      try {
        const file = document.getElementById('cLampiran').files[0];
        const lampiran = file ? await compressImageIfNeeded(file) : null;
        const payload = {
          idKaryawan: document.getElementById('cTarget')?.value || user.id,
          jenis: document.getElementById('cJenis').value,
          tanggalMulai: document.getElementById('cMulai').value,
          tanggalSelesai: document.getElementById('cSelesai').value,
          alasan: document.getElementById('cAlasan').value.trim(),
          lampiran
        };

        const res = await callCuti('submitPengajuan', payload, { isWrite: true });
        if (!res.success) {
          toast(res.message, 'danger');
          btn.disabled = false;
          btn.textContent = 'Kirim Pengajuan';
          return;
        }
        localStorage.removeItem(DRAFT_KEY);
        state.rekapData = null;
        closeModal();
        toast(res.message, res.data && res.data.peringatanSaldo ? 'warning' : 'success');
        fetchBootstrap(deps, false);
      } catch (err) {
        toast(err.message + ' (Draf Anda aman tersimpan di perangkat)', 'danger');
        btn.disabled = false;
        btn.textContent = 'Kirim Pengajuan';
      }
    });
  }

  function showEditPengajuanModal(deps, p) {
    const { callCuti, openModal, closeModal, toast } = deps;
    const isPending = p.status === 'Menunggu';
    openModal(
      `Edit Pengajuan — ${p.namaKaryawan}`,
      `
      <div style="font-size:0.86rem; margin-bottom:12px; color:var(--text-muted);">
        <span class="id-pill">${esc(p.idKaryawan)}</span> · <strong>${esc(p.namaKaryawan)}</strong> (${esc(p.divisi || '-')})
      </div>

      ${isPending && p.peringatanSaldo ? `<div class="alert alert-warning">⚠️ Pengajuan Cuti (${esc(p.jumlahHari)} hr) melebihi sisa saldo (${esc(p.sisaSaldoSaatIni)} hr).</div>` : ''}
      ${isPending && p.peringatanBentrok && p.peringatanBentrok.bentrok ? `<div class="alert alert-conflict">⚠️ <strong>PERINGATAN BENTROK TIM:</strong> ${esc(p.peringatanBentrok.daftarLain.join(', '))}</div>` : ''}

      <form id="editCutiForm">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="eJenis">Jenis Pengajuan</label>
            <select id="eJenis" class="form-control" required>
              <option value="Cuti" ${p.jenis === 'Cuti' ? 'selected' : ''}>Cuti</option>
              <option value="Sakit" ${p.jenis === 'Sakit' ? 'selected' : ''}>Sakit</option>
              <option value="Ijin" ${p.jenis === 'Ijin' ? 'selected' : ''}>Ijin</option>
              <option value="Khusus" ${p.jenis === 'Khusus' ? 'selected' : ''}>Khusus</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="eStatus">Status</label>
            <select id="eStatus" class="form-control" required>
              <option value="Menunggu" ${p.status === 'Menunggu' ? 'selected' : ''}>Menunggu</option>
              <option value="Approved" ${p.status === 'Approved' ? 'selected' : ''}>Approved</option>
              <option value="Ditolak" ${p.status === 'Ditolak' ? 'selected' : ''}>Ditolak</option>
              <option value="Dibatalkan" ${p.status === 'Dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
            </select>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="eMulai">Tanggal Mulai</label>
            <input type="date" id="eMulai" class="form-control" value="${esc(p.tanggalMulai)}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="eSelesai">Tanggal Selesai</label>
            <input type="date" id="eSelesai" class="form-control" value="${esc(p.tanggalSelesai)}" required>
          </div>
        </div>

        <div id="eDurasiInfo" class="alert alert-info" style="padding:8px 12px;"></div>

        <div class="form-group">
          <label class="form-label" for="eAlasan">Alasan</label>
          <textarea id="eAlasan" class="form-control" rows="2" required>${esc(p.alasan || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label" for="eCatatan">Catatan Supervisor</label>
          <textarea id="eCatatan" class="form-control" rows="2" placeholder="Opsional...">${esc(p.catatan || '')}</textarea>
        </div>

        ${isPending ? `
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
            <button type="button" class="btn btn-danger" id="btnEditReject">✕ Tolak</button>
            <button type="button" class="btn btn-primary" id="btnEditApprove">✓ Setujui</button>
          </div>
          <button type="submit" class="btn btn-secondary" id="btnSaveEditCuti" style="width:100%;">Simpan Perubahan</button>
        ` : `
          <button type="submit" class="btn btn-primary" id="btnSaveEditCuti" style="width:100%;">Simpan Perubahan</button>
        `}
      </form>
      `
    );

    const updateEditDurasi = () => {
      const m = document.getElementById('eMulai').value;
      const s = document.getElementById('eSelesai').value;
      const box = document.getElementById('eDurasiInfo');
      if (!m || !s) {
        box.className = 'alert alert-warning';
        box.textContent = 'Pilih tanggal mulai dan selesai.';
        return;
      }
      const days = Math.round((new Date(s + 'T00:00:00Z') - new Date(m + 'T00:00:00Z')) / 86400000) + 1;
      if (days <= 0) {
        box.className = 'alert alert-danger';
        box.textContent = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
      } else {
        box.className = 'alert alert-info';
        box.textContent = `Durasi: ${days} hari`;
      }
    };
    document.getElementById('eMulai').addEventListener('change', updateEditDurasi);
    document.getElementById('eSelesai').addEventListener('change', updateEditDurasi);
    updateEditDurasi();

    const submitEdit = async (overrideStatus) => {
      const btnSave = document.getElementById('btnSaveEditCuti');
      const btnApp = document.getElementById('btnEditApprove');
      const btnRej = document.getElementById('btnEditReject');
      [btnSave, btnApp, btnRej].forEach((el) => { if (el) el.disabled = true; });
      try {
        const res = await callCuti('editPengajuan', {
          idPengajuan: p.idPengajuan,
          jenis: document.getElementById('eJenis').value,
          status: overrideStatus || document.getElementById('eStatus').value,
          tanggalMulai: document.getElementById('eMulai').value,
          tanggalSelesai: document.getElementById('eSelesai').value,
          alasan: document.getElementById('eAlasan').value.trim(),
          catatan: document.getElementById('eCatatan').value.trim()
        }, { isWrite: true });
        if (!res.success) {
          toast(res.message, 'danger');
          [btnSave, btnApp, btnRej].forEach((el) => { if (el) el.disabled = false; });
          return;
        }
        state.rekapData = null;
        closeModal();
        toast(res.message, 'success');
        fetchBootstrap(deps, false);
      } catch (err) {
        toast(err.message, 'danger');
        [btnSave, btnApp, btnRej].forEach((el) => { if (el) el.disabled = false; });
      }
    };

    document.getElementById('editCutiForm').addEventListener('submit', (e) => {
      e.preventDefault();
      submitEdit(null);
    });
    document.getElementById('btnEditApprove')?.addEventListener('click', () => submitEdit('Approved'));
    document.getElementById('btnEditReject')?.addEventListener('click', () => submitEdit('Ditolak'));
  }

  async function handleDeletePengajuan(deps, p) {
    const infoSaldo = p.status === 'Approved' && p.jenis === 'Cuti'
      ? ' Saldo cuti karyawan akan dikembalikan otomatis.'
      : '';
    if (!confirm(`Hapus permanen pengajuan ${p.jenis} milik ${p.namaKaryawan} (${p.tanggalMulai} s.d. ${p.tanggalSelesai})?${infoSaldo}`)) return;
    try {
      const res = await deps.callCuti('deletePengajuan', { idPengajuan: p.idPengajuan }, { isWrite: true });
      if (!res.success) {
        deps.toast(res.message, 'danger');
        return;
      }
      state.rekapData = null;
      deps.toast(res.message, 'success');
      fetchBootstrap(deps, false);
    } catch (err) {
      deps.toast(err.message, 'danger');
    }
  }

  async function handleCancel(deps, idPengajuan) {
    if (!confirm('Yakin ingin membatalkan pengajuan ini?')) return;
    try {
      const res = await deps.callCuti('cancelPengajuan', { idPengajuan }, { isWrite: true });
      if (!res.success) {
        deps.toast(res.message, 'danger');
        return;
      }
      state.rekapData = null;
      deps.toast(res.message, 'success');
      fetchBootstrap(deps, false);
    } catch (err) {
      deps.toast(err.message, 'danger');
    }
  }

  function getLaporanFilteredData(b) {
    const teamMap = {};
    (b.teamMembers || []).forEach((m) => { teamMap[m.id] = m; });
    const defRange = getDefaultLapRange(b);
    const dari = state.lapDari !== null ? state.lapDari : defRange.dari;
    const sampai = state.lapSampai !== null ? state.lapSampai : defRange.sampai;

    const matched = (b.pengajuan || []).filter((p) => {
      if (state.lapStatus && p.status !== state.lapStatus) return false;
      if (dari && String(p.tanggalSelesai || p.tanggalMulai || '') < dari) return false;
      if (sampai && String(p.tanggalMulai || '') > sampai) return false;
      const m = teamMap[p.idKaryawan] || {};
      const jab = String(p.jabatan || m.jabatan || '').trim();
      const div = String(p.divisi || m.divisi || '').trim();
      if (state.lapDivisi && div !== state.lapDivisi) return false;
      if (state.lapJabatan && jab !== state.lapJabatan) return false;
      if (state.lapSearch) {
        const hay = `${p.idKaryawan} ${p.namaKaryawan} ${jab} ${div}`.toLowerCase();
        if (!hay.includes(state.lapSearch)) return false;
      }
      return true;
    });

    const summary = {
      Cuti: { hari: 0, count: 0, orangSet: {} },
      Sakit: { hari: 0, count: 0, orangSet: {} },
      Ijin: { hari: 0, count: 0, orangSet: {} },
      Khusus: { hari: 0, count: 0, orangSet: {} },
      totalHari: 0,
      totalCount: 0
    };
    const perKarMap = {};

    matched.forEach((p) => {
      const h = Number(p.jumlahHari || 0);
      if (summary[p.jenis]) {
        summary[p.jenis].hari += h;
        summary[p.jenis].count += 1;
        if (p.idKaryawan) summary[p.jenis].orangSet[p.idKaryawan] = true;
      }
      summary.totalHari += h;
      summary.totalCount += 1;

      if (!perKarMap[p.idKaryawan]) {
        const m = teamMap[p.idKaryawan] || {};
        perKarMap[p.idKaryawan] = {
          id: p.idKaryawan,
          nama: p.namaKaryawan || m.nama || p.idKaryawan,
          jabatan: p.jabatan || m.jabatan || '-',
          divisi: p.divisi || m.divisi || '-',
          Cuti: 0,
          Sakit: 0,
          Ijin: 0,
          Khusus: 0,
          totalHari: 0,
          totalCount: 0
        };
      }
      const row = perKarMap[p.idKaryawan];
      if (row[p.jenis] !== undefined) row[p.jenis] += h;
      row.totalHari += h;
      row.totalCount += 1;
    });

    ['Cuti', 'Sakit', 'Ijin', 'Khusus'].forEach((j) => {
      summary[j].orang = Object.keys(summary[j].orangSet).length;
    });

    const rows = Object.values(perKarMap).sort((a, c) =>
      String(a.nama || '').localeCompare(String(c.nama || ''), 'id', { sensitivity: 'base' }) || String(a.id || '').localeCompare(String(c.id || ''))
    );
    return { summary, rows, matchedCount: matched.length, dari, sampai };
  }

  function renderLaporanTab(b) {
    const members = b.teamMembers || [];
    const jabSet = [...new Set([
      ...members.map((m) => m.jabatan),
      ...(b.pengajuan || []).map((p) => p.jabatan)
    ].filter(Boolean))].sort();

    const { summary, rows, dari, sampai } = getLaporanFilteredData(b);

    return `
      <div class="toolbar no-print" style="gap:8px;">
        <input type="search" id="lapSearch" class="form-control search-box" placeholder="Cari ID atau nama karyawan..." value="${esc(state.lapSearch)}" style="min-width:170px;">
        <div class="date-slicer-group" style="max-width:210px;">
          <label class="date-slicer-label" for="lapDari">Dari</label>
          <input type="date" id="lapDari" class="form-control" value="${esc(dari)}" title="Dari Tanggal">
        </div>
        <div class="date-slicer-group" style="max-width:225px;">
          <label class="date-slicer-label" for="lapSampai">Sampai</label>
          <input type="date" id="lapSampai" class="form-control" value="${esc(sampai)}" title="Sampai Tanggal">
        </div>
        <select id="lapStatus" class="form-control" style="max-width:155px;">
          <option value="" ${state.lapStatus === '' ? 'selected' : ''}>Semua Status</option>
          <option value="Approved" ${state.lapStatus === 'Approved' ? 'selected' : ''}>Approved</option>
          <option value="Menunggu" ${state.lapStatus === 'Menunggu' ? 'selected' : ''}>Menunggu</option>
          <option value="Ditolak" ${state.lapStatus === 'Ditolak' ? 'selected' : ''}>Ditolak</option>
          <option value="Dibatalkan" ${state.lapStatus === 'Dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
        </select>
        <select id="lapJabatan" class="form-control" style="max-width:160px;">
          <option value="">Semua Jabatan</option>
          ${jabSet.map((j) => `<option value="${esc(j)}" ${state.lapJabatan === j ? 'selected' : ''}>${esc(j)}</option>`).join('')}
        </select>
        <button type="button" class="btn btn-secondary btn-sm" id="btnResetLap">Reset</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnExportLapCsv">⬇️ CSV</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnPrintLap">🖨️ PDF</button>
      </div>

      <div class="grid-stats" style="margin-bottom:16px;">
        <div class="stat-card" style="border-top:3px solid #2563eb;">
          <div class="stat-label">Cuti</div>
          <div class="stat-value tabular" style="color:#2563eb;">${esc(summary.Cuti.hari)} <span style="font-size:0.85rem; font-weight:500;">hr</span></div>
          <div class="stat-sub">${esc(summary.Cuti.count)} pengajuan</div>
          <div class="stat-sub">${esc(summary.Cuti.orang)} karyawan</div>
        </div>
        <div class="stat-card" style="border-top:3px solid #ef4444;">
          <div class="stat-label">Sakit</div>
          <div class="stat-value tabular" style="color:#ef4444;">${esc(summary.Sakit.hari)} <span style="font-size:0.85rem; font-weight:500;">hr</span></div>
          <div class="stat-sub">${esc(summary.Sakit.count)} pengajuan</div>
          <div class="stat-sub">${esc(summary.Sakit.orang)} karyawan</div>
        </div>
        <div class="stat-card" style="border-top:3px solid #f59e0b;">
          <div class="stat-label">Ijin</div>
          <div class="stat-value tabular" style="color:#d97706;">${esc(summary.Ijin.hari)} <span style="font-size:0.85rem; font-weight:500;">hr</span></div>
          <div class="stat-sub">${esc(summary.Ijin.count)} pengajuan</div>
          <div class="stat-sub">${esc(summary.Ijin.orang)} karyawan</div>
        </div>
        <div class="stat-card" style="border-top:3px solid #7c3aed;">
          <div class="stat-label">Khusus</div>
          <div class="stat-value tabular" style="color:#7c3aed;">${esc(summary.Khusus.hari)} <span style="font-size:0.85rem; font-weight:500;">hr</span></div>
          <div class="stat-sub">${esc(summary.Khusus.count)} pengajuan</div>
          <div class="stat-sub">${esc(summary.Khusus.orang)} karyawan</div>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Nama</th><th>Jabatan</th>
              <th>Cuti</th><th>Sakit</th><th>Ijin</th><th>Khusus</th><th>Total Hr</th><th>Pengajuan</th>
            </tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? '<tr><td colspan="9" style="color:var(--text-muted);">Tidak ada data yang sesuai filter.</td></tr>'
              : `
                ${rows.map((r) => `
                  <tr>
                    <td><span class="id-pill">${esc(r.id)}</span></td>
                    <td><strong>${esc(r.nama)}</strong></td>
                    <td>${esc(r.jabatan)}</td>
                    <td class="tabular" style="color:#2563eb; font-weight:700;">${esc(r.Cuti)}</td>
                    <td class="tabular" style="color:#ef4444; font-weight:700;">${esc(r.Sakit)}</td>
                    <td class="tabular" style="color:#d97706; font-weight:700;">${esc(r.Ijin)}</td>
                    <td class="tabular" style="color:#7c3aed; font-weight:700;">${esc(r.Khusus)}</td>
                    <td class="tabular"><strong>${esc(r.totalHari)}</strong></td>
                    <td class="tabular">${esc(r.totalCount)}</td>
                  </tr>
                `).join('')}
                <tr style="background:var(--bg-subtle); font-weight:800;">
                  <td colspan="3">TOTAL SESUAI FILTER (${esc(rows.length)} karyawan)</td>
                  <td class="tabular" style="color:#2563eb;">${esc(summary.Cuti.hari)}</td>
                  <td class="tabular" style="color:#ef4444;">${esc(summary.Sakit.hari)}</td>
                  <td class="tabular" style="color:#d97706;">${esc(summary.Ijin.hari)}</td>
                  <td class="tabular" style="color:#7c3aed;">${esc(summary.Khusus.hari)}</td>
                  <td class="tabular">${esc(summary.totalHari)}</td>
                  <td class="tabular">
                    <div>${esc(summary.totalCount)} pengajuan</div>
                    <div style="font-size:0.75rem; font-weight:600; color:var(--text-muted);">${esc(rows.length)} karyawan</div>
                  </td>
                </tr>
              `}
          </tbody>
        </table>
      </div>
    `;
  }

  function showRekapDetailModal(deps, r, jenis, b) {
    const { openModal, formatTanggalId } = deps;
    const tahunFilter = String((state.rekapData && state.rekapData.tahun) || r.tahun || b.tahun || '');
    const bulanFilter = String((state.rekapData && state.rekapData.bulan) || state.rekapBulan || '');

    let sumber = [];
    if (Array.isArray(r.riwayat)) {
      sumber = r.riwayat;
    } else {
      sumber = (b.pengajuan || []).filter((p) => {
        if (p.idKaryawan !== r.id || p.status !== 'Approved') return false;
        if (bulanFilter) {
          return String(p.tanggalMulai || '').slice(0, 7) === bulanFilter ||
            String(p.tanggalSelesai || '').slice(0, 7) === bulanFilter;
        }
        const yrNum = Number(tahunFilter || getDefaultPeriodeTahun());
        const startIso = `${yrNum}-06-01`;
        const endIso = `${yrNum + 1}-05-31`;
        const tgl = String(p.tanggalMulai || '');
        return tgl >= startIso && tgl <= endIso;
      });
    }

    const daftar = sumber
      .filter((p) => jenis === 'ALL' || p.jenis === jenis)
      .slice()
      .sort((a, c) => String(c.tanggalMulai || '').localeCompare(String(a.tanggalMulai || '')));

    const totalHariFilter = daftar.reduce((acc, p) => acc + Number(p.jumlahHari || 0), 0);
    const labelJenis = jenis === 'ALL' ? 'Semua Jenis' : jenis;
    const periodeText = bulanFilter ? `Bulan ${bulanFilter}` : `Periode ${formatPeriodeLabel(tahunFilter)}`;

    openModal(
      `Riwayat ${labelJenis} — ${r.nama}`,
      `
      <div class="card" style="background:var(--bg-subtle); margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:0.88rem;">
          <div>
            <span class="id-pill">${esc(r.id)}</span> · <strong>${esc(r.nama)}</strong> (${esc(r.divisi || '-')})
          </div>
          <div>
            Periode: <strong>${esc(periodeText)}</strong> · Total: <strong>${esc(totalHariFilter)} hari</strong> (${esc(daftar.length)} pengajuan)
          </div>
        </div>
      </div>

      ${daftar.length === 0 ? '<p style="margin:0; color:var(--text-muted);">Belum ada detail pengajuan yang disetujui untuk kategori ini.</p>' : `
        <div class="table-wrap" style="max-height:420px; overflow:auto;">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                ${jenis === 'ALL' ? '<th>Jenis</th>' : ''}
                <th>Durasi</th>
                <th>Alasan Diambil</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              ${daftar.map((p) => {
                const tglText = p.tanggalMulai === p.tanggalSelesai
                  ? formatTanggalId(p.tanggalMulai)
                  : `${formatTanggalId(p.tanggalMulai)} s.d. ${formatTanggalId(p.tanggalSelesai)}`;
                return `
                  <tr>
                    <td class="tabular" style="white-space:nowrap;">${tglText}</td>
                    ${jenis === 'ALL' ? `<td>${jenisBadge(p.jenis)}</td>` : ''}
                    <td class="tabular"><strong>${esc(p.jumlahHari)} hr</strong></td>
                    <td>${esc(p.alasan || '-')}</td>
                    <td style="font-size:0.84rem; color:var(--text-muted);">${esc(p.catatan || '-')}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
      `
    );
  }

  function showAdjustSaldoModal(deps, item) {
    deps.openModal(
      `Atur Jatah Cuti — ${item.nama}`,
      `
      <form id="adjSaldoForm">
        <div class="form-group">
          <label class="form-label" for="adjJatah">Jatah Cuti Periode ${esc(formatPeriodeLabel(item.tahun))} (Hari)</label>
          <input type="number" id="adjJatah" class="form-control tabular" min="0" max="60" value="${esc(item.jatah)}" required>
        </div>
        <button type="submit" class="btn btn-primary" id="btnSaveAdj" style="width:100%;">Simpan Jatah Cuti</button>
      </form>
      `
    );

    document.getElementById('adjSaldoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveAdj');
      btn.disabled = true;
      try {
        const res = await deps.callCuti('adjustSaldo', {
          idKaryawan: item.id,
          tahun: item.tahun,
          jatah: Number(document.getElementById('adjJatah').value)
        }, { isWrite: true });
        if (!res.success) {
          deps.toast(res.message, 'danger');
          btn.disabled = false;
          return;
        }
        deps.closeModal();
        deps.toast(res.message, 'success');
        fetchRekap(deps, false);
      } catch (err) {
        deps.toast(err.message, 'danger');
        btn.disabled = false;
      }
    });
  }

  async function fetchBootstrap(deps, showToast) {
    try {
      const res = await deps.callCuti('bootstrap', {});
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.bootstrap = res.data;
      deps.Store.set('cuti_bootstrap', res.data);
      if (window.location.hash === '#/cuti') render(deps);
      if (showToast) deps.toast('Data Ijin/Cuti diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  async function fetchRekap(deps, showToast) {
    try {
      const res = await deps.callCuti('getRekapSaldo', { bulan: state.rekapBulan });
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.rekapData = res.data;
      if (window.location.hash === '#/cuti') render(deps);
      if (showToast) deps.toast('Rekap cuti dimuat.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
