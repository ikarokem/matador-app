/**
 * Modul UI Jadwal Shift — Matador Tahap 3
 * - Susun jadwal per minggu/bulan, kelola KodeShift (Supervisor), salin periode sebelumnya.
 * - Otomatis menampilkan penanda Cuti Approved di atas jadwal.
 */
window.MatadorShift = (() => {
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  function getDayInfo(iso) {
    const d = new Date(iso + 'T00:00:00Z');
    const dow = d.getUTCDay();
    return { dow, label: DAY_NAMES[dow] || '', isWeekend: dow === 0 || dow === 6 };
  }

  function addDaysIso(iso, days) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function mondayOfThisWeek() {
    const d = new Date();
    const day = d.getDay(); // 0=Min
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d.toISOString().slice(0, 10);
  }

  const state = {
    userId: '',
    startDate: mondayOfThisWeek(),
    daysCount: 7,
    onlyAssigned: true,
    data: null,
    draftEdits: {} // key: `${tgl}::${id}` -> kodeShift
  };

  async function render(deps) {
    const { renderShell, Store, Auth, formatTanggalId } = deps;
    const curUserId = (Auth.getUser() || {}).id || '';
    if (state.userId !== curUserId) {
      state.userId = curUserId;
      state.data = null;
      state.draftEdits = {};
    }
    const endDate = addDaysIso(state.startDate, state.daysCount - 1);
    const cacheKey = `shift_${state.startDate}_${endDate}`;
    const cached = Store.get(cacheKey);
    if (cached && cached.data && !state.data) state.data = cached.data;

    const d = state.data || {
      role: Auth.getAppRole('jadwal-shift'),
      karyawan: [],
      kodeShifts: [],
      jadwal: [],
      cutiApproved: []
    };
    const canEdit = d.role === 'Supervisor' || d.role === 'Leader';
    const isSup = d.role === 'Supervisor';

    const dates = [];
    for (let i = 0; i < state.daysCount; i++) dates.push(addDaysIso(state.startDate, i));

    const jadwalMap = {};
    (d.jadwal || []).forEach((j) => { jadwalMap[`${j.tanggal}::${j.idKaryawan}`] = j.kodeShift; });

    const cutiMap = {};
    (d.cutiApproved || []).forEach((c) => {
      dates.forEach((tgl) => {
        if (c.mulai <= tgl && tgl <= c.selesai) cutiMap[`${tgl}::${c.idKaryawan}`] = c.jenis;
      });
    });

    const pendingCount = Object.keys(state.draftEdits).length;

    const hasWorkingShift = (k) => dates.some((tgl) => {
      const key = `${tgl}::${k.id}`;
      const val = state.draftEdits[key] !== undefined ? state.draftEdits[key] : (jadwalMap[key] || '');
      return Boolean(val && val.toUpperCase() !== 'OFF');
    });

    const displayedKaryawan = state.onlyAssigned
      ? (d.karyawan || []).filter(hasWorkingShift)
      : (d.karyawan || []);

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Jadwal Shift</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">
            Hak Anda: <span class="badge badge-blue">${esc(d.role || 'Karyawan')}</span> · Periode ${formatTanggalId(state.startDate)} s.d. ${formatTanggalId(endDate)}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          ${canEdit ? `<button type="button" class="btn btn-secondary btn-sm" id="btnCopyPrevWeek">📋 Salin Minggu Lalu</button>` : ''}
          ${isSup ? `<button type="button" class="btn btn-secondary btn-sm" id="btnManageKodeShift">⚙️ Kode Shift</button>` : ''}
          ${canEdit ? `
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportShiftCsv">⬇️ CSV</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnPrintShift">🖨️ PDF</button>
          ` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshShift">↻</button>
        </div>
      </div>

      <div class="toolbar no-print">
        <button type="button" class="btn btn-secondary btn-sm" id="btnPrevPeriod">← Sebelumnya</button>
        <input type="date" id="shiftStartDate" class="form-control" style="max-width:170px;" value="${esc(state.startDate)}">
        <select id="shiftDaysCount" class="form-control" style="max-width:150px;">
          <option value="7" ${state.daysCount === 7 ? 'selected' : ''}>7 Hari (Minggu)</option>
          <option value="14" ${state.daysCount === 14 ? 'selected' : ''}>14 Hari</option>
          <option value="30" ${state.daysCount === 30 ? 'selected' : ''}>30 Hari</option>
        </select>
        <button type="button" class="btn btn-secondary btn-sm" id="btnNextPeriod">Berikutnya →</button>
        <label style="display:flex; align-items:center; gap:6px; font-size:0.84rem; font-weight:600; cursor:pointer; padding:4px 8px;">
          <input type="checkbox" id="chkOnlyAssigned" ${state.onlyAssigned ? 'checked' : ''} style="width:16px; height:16px;">
          <span>Hanya yang bertugas (${displayedKaryawan.length}/${(d.karyawan || []).length})</span>
        </label>
        ${canEdit && pendingCount > 0 ? `<button type="button" class="btn btn-primary btn-sm" id="btnSaveShiftBatch">💾 Simpan (${pendingCount} perubahan)</button>` : ''}
      </div>

      <div class="card" style="margin-bottom:14px; padding:10px 14px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <span style="font-size:0.82rem; font-weight:700;">Kode Shift:</span>
        ${(d.kodeShifts || []).map((ks) => `<span class="badge badge-blue">${esc(ks.kode)} (${esc(ks.jamMulai)}-${esc(ks.jamSelesai)})</span>`).join('')}
        <span class="badge badge-success">Cuti Approved (Otomatis)</span>
        <span class="badge" style="background:#FCE7F3; color:#9D174D;">Sabtu / Minggu</span>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="position:sticky; left:0; background:var(--bg-subtle); z-index:2;">Karyawan</th>
              ${dates.map((tgl) => {
                const info = getDayInfo(tgl);
                return `<th class="tabular ${info.isWeekend ? 'shift-weekend' : ''}" style="text-align:center;"><div>${esc(info.label)}</div><div>${esc(tgl.slice(5))}</div></th>`;
              }).join('')}
            </tr>
          </thead>
          <tbody>
            ${displayedKaryawan.length === 0
              ? `<tr><td colspan="${dates.length + 1}" style="color:var(--text-muted); padding:18px;">
                  ${(d.karyawan || []).length === 0
                    ? 'Memuat jadwal...'
                    : `Belum ada karyawan yang bertugas pada periode ini. ${canEdit ? '<button type="button" class="btn btn-primary btn-sm" id="btnShowAllShift" style="margin-left:8px;">Tampilkan Semua Karyawan untuk Menyusun</button>' : ''}`
                  }
                </td></tr>`
              : displayedKaryawan.map((k) => `
                <tr>
                  <td style="position:sticky; left:0; background:var(--bg-surface); z-index:1; white-space:nowrap;">
                    <strong>${esc(k.nama)}</strong>
                    <div style="font-size:0.74rem; color:var(--text-muted);" class="tabular">${esc(k.id)} · ${esc(k.divisi)}</div>
                  </td>
                  ${dates.map((tgl) => {
                    const key = `${tgl}::${k.id}`;
                    const info = getDayInfo(tgl);
                    const wkCls = info.isWeekend ? 'shift-weekend' : '';
                    const cutiJenis = cutiMap[key];
                    const curVal = state.draftEdits[key] !== undefined ? state.draftEdits[key] : (jadwalMap[key] || '');
                    const isEdited = state.draftEdits[key] !== undefined;
                    if (cutiJenis) {
                      return `
                        <td class="${wkCls}" style="text-align:center; background:var(--success-bg);">
                          <span class="badge badge-success">${esc(cutiJenis)}</span>
                          ${curVal && curVal !== 'OFF' ? `<div style="font-size:0.68rem; color:var(--danger); margin-top:2px;">Bentrok: ${esc(curVal)}</div>` : ''}
                        </td>
                      `;
                    }
                    if (!canEdit) {
                      return `<td class="${wkCls}" style="text-align:center;"><span class="badge ${curVal ? 'badge-blue' : 'badge-neutral'}">${esc(curVal || '-')}</span></td>`;
                    }
                    return `
                      <td class="${wkCls}" style="padding:4px;">
                        <select class="form-control" style="min-height:36px; padding:4px 6px; font-size:0.8rem; ${isEdited ? 'border-color:var(--blue-primary); border-width:2px;' : ''}" data-shift-cell="${esc(key)}">
                          <option value="">-</option>
                          ${(d.kodeShifts || []).map((ks) => `<option value="${esc(ks.kode)}" ${curVal === ks.kode ? 'selected' : ''}>${esc(ks.kode)}</option>`).join('')}
                        </select>
                      </td>
                    `;
                  }).join('')}
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    `);

    document.getElementById('btnPrevPeriod').addEventListener('click', () => {
      state.startDate = addDaysIso(state.startDate, -state.daysCount);
      state.draftEdits = {};
      fetchData(deps, false);
    });
    document.getElementById('btnNextPeriod').addEventListener('click', () => {
      state.startDate = addDaysIso(state.startDate, state.daysCount);
      state.draftEdits = {};
      fetchData(deps, false);
    });
    document.getElementById('shiftStartDate').addEventListener('change', (e) => {
      if (e.target.value) {
        state.startDate = e.target.value;
        state.draftEdits = {};
        fetchData(deps, false);
      }
    });
    document.getElementById('shiftDaysCount').addEventListener('change', (e) => {
      state.daysCount = Number(e.target.value || 7);
      fetchData(deps, false);
    });

    document.querySelectorAll('[data-shift-cell]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        state.draftEdits[sel.getAttribute('data-shift-cell')] = e.target.value;
        render(deps);
      });
    });

    document.getElementById('chkOnlyAssigned').addEventListener('change', (e) => {
      state.onlyAssigned = e.target.checked;
      render(deps);
    });
    document.getElementById('btnShowAllShift')?.addEventListener('click', () => {
      state.onlyAssigned = false;
      render(deps);
    });
    document.getElementById('btnSaveShiftBatch')?.addEventListener('click', () => saveBatch(deps));
    document.getElementById('btnCopyPrevWeek')?.addEventListener('click', () => copyPrevPeriod(deps));
    document.getElementById('btnManageKodeShift')?.addEventListener('click', () => showKodeShiftModal(deps, d));
    document.getElementById('btnRefreshShift').addEventListener('click', () => fetchData(deps, true));
    document.getElementById('btnPrintShift')?.addEventListener('click', () => window.print());
    document.getElementById('btnExportShiftCsv')?.addEventListener('click', () => {
      const headers = ['ID Karyawan', 'Nama', 'Divisi', ...dates];
      const rows = displayedKaryawan.map((k) => [
        k.id, k.nama, k.divisi,
        ...dates.map((tgl) => cutiMap[`${tgl}::${k.id}`] ? `CUTI:${cutiMap[`${tgl}::${k.id}`]}` : (jadwalMap[`${tgl}::${k.id}`] || '-'))
      ]);
      deps.Export.exportCsv(headers, rows, `Jadwal_Shift_${state.startDate}.csv`);
    });

    if (!Store.isFresh(cached) || !state.data) fetchData(deps, false);
  }

  async function fetchData(deps, showToast) {
    const endDate = addDaysIso(state.startDate, state.daysCount - 1);
    try {
      const res = await deps.callShift('bootstrap', { startDate: state.startDate, endDate });
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.data = res.data;
      deps.Store.set(`shift_${state.startDate}_${endDate}`, res.data);
      if (window.location.hash === '#/shift') render(deps);
      if (showToast) deps.toast('Jadwal shift diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  async function saveBatch(deps) {
    const entries = Object.keys(state.draftEdits).map((k) => {
      const [tanggal, idKaryawan] = k.split('::');
      return { tanggal, idKaryawan, kodeShift: state.draftEdits[k] };
    });
    if (entries.length === 0) return;
    try {
      const res = await deps.callShift('saveScheduleBatch', { entries }, { isWrite: true });
      if (!res.success) return deps.toast(res.message, 'danger');
      state.draftEdits = {};
      deps.toast(res.message, 'success');
      fetchData(deps, false);
    } catch (err) {
      deps.toast(err.message, 'danger');
    }
  }

  async function copyPrevPeriod(deps) {
    const sourceStart = addDaysIso(state.startDate, -state.daysCount);
    if (!confirm(`Salin jadwal dari periode ${sourceStart} ke periode ${state.startDate}?`)) return;
    try {
      const res = await deps.callShift('copyPeriod', {
        sourceStart,
        targetStart: state.startDate,
        daysCount: state.daysCount
      }, { isWrite: true });
      if (!res.success) return deps.toast(res.message, 'danger');
      deps.toast(res.message, 'success');
      fetchData(deps, false);
    } catch (err) {
      deps.toast(err.message, 'danger');
    }
  }

  function showKodeShiftModal(deps, d) {
    deps.openModal(
      'Kelola Kode Shift',
      `
      <div class="table-wrap" style="margin-bottom:14px;">
        <table style="min-width:400px;">
          <thead><tr><th>Kode</th><th>Nama</th><th>Jam</th><th>Aksi</th></tr></thead>
          <tbody>
            ${(d.kodeShifts || []).map((k) => `
              <tr>
                <td><strong>${esc(k.kode)}</strong></td>
                <td>${esc(k.nama)}</td>
                <td class="tabular">${esc(k.jamMulai)} - ${esc(k.jamSelesai)}</td>
                <td><button type="button" class="btn btn-danger btn-sm" data-del-ks="${esc(k.kode)}">Hapus</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <form id="ksForm">
        <div style="display:grid; grid-template-columns:1fr 2fr; gap:8px;">
          <div class="form-group">
            <label class="form-label" for="ksKode">Kode</label>
            <input type="text" id="ksKode" class="form-control" required placeholder="PAGI">
          </div>
          <div class="form-group">
            <label class="form-label" for="ksNama">Nama Shift</label>
            <input type="text" id="ksNama" class="form-control" required placeholder="Shift Pagi">
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="form-group">
            <label class="form-label" for="ksMulai">Jam Mulai</label>
            <input type="text" id="ksMulai" class="form-control tabular" placeholder="07:00">
          </div>
          <div class="form-group">
            <label class="form-label" for="ksSelesai">Jam Selesai</label>
            <input type="text" id="ksSelesai" class="form-control tabular" placeholder="15:00">
          </div>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Kode Shift</button>
      </form>
      `
    );

    document.getElementById('ksForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await deps.callShift('saveKodeShift', {
          kode: document.getElementById('ksKode').value.trim(),
          nama: document.getElementById('ksNama').value.trim(),
          jamMulai: document.getElementById('ksMulai').value.trim(),
          jamSelesai: document.getElementById('ksSelesai').value.trim()
        }, { isWrite: true });
        if (!res.success) return deps.toast(res.message, 'danger');
        deps.closeModal();
        deps.toast(res.message, 'success');
        fetchData(deps, false);
      } catch (err) {
        deps.toast(err.message, 'danger');
      }
    });

    document.querySelectorAll('[data-del-ks]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const kode = btn.getAttribute('data-del-ks');
        if (!confirm(`Hapus kode shift ${kode}?`)) return;
        const res = await deps.callShift('deleteKodeShift', { kode }, { isWrite: true });
        if (res.success) {
          deps.closeModal();
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      });
    });
  }

  return { render };
})();
