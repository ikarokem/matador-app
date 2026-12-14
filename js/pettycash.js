/**
 * Modul UI Petty Cash — Matador Tahap 4
 */
window.MatadorPettyCash = (() => {
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function rp(num) {
    return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
  }

  const state = {
    bulan: '',
    data: null
  };

  async function compressNota(file) {
    if (!file) return null;
    if (file.type === 'application/pdf') {
      const buf = await file.arrayBuffer();
      let bin = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return { mimeType: 'application/pdf', base64: btoa(bin) };
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('Gagal membaca gambar nota.'));
        i.src = url;
      });
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const r = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * r);
        height = Math.round(height * r);
      }
      const c = document.createElement('canvas');
      c.width = width; c.height = height;
      c.getContext('2d').drawImage(img, 0, 0, width, height);
      return { mimeType: 'image/jpeg', base64: c.toDataURL('image/jpeg', 0.78).split(',')[1] };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function render(deps) {
    const { renderShell, Store, Auth } = deps;
    const cached = Store.get('pc_bootstrap_' + state.bulan);
    if (cached && cached.data && !state.data) state.data = cached.data;

    const d = state.data || {
      role: Auth.getAppRole('petty-cash'),
      saldoSaatIni: 0,
      totalMasuk: 0,
      totalKeluar: 0,
      items: []
    };
    const isSup = d.role === 'Supervisor';
    const canWrite = isSup || d.role === 'Leader';

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Petty Cash</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Kas kecil masuk & keluar · Saldo berjalan otomatis</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          ${canWrite ? `<button type="button" class="btn btn-primary btn-sm" id="btnAddPc">+ Catat Kas</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportPcCsv">⬇️ CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnPrintPc">🖨️ PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshPc">↻</button>
        </div>
      </div>

      <div class="grid-stats" style="grid-template-columns:repeat(3, 1fr);">
        <div class="stat-card">
          <div class="stat-label">Saldo Berjalan Saat Ini</div>
          <div class="stat-value tabular" style="font-size:1.3rem; color:var(--blue-primary);">${rp(d.saldoSaatIni)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Masuk ${state.bulan ? `(${esc(state.bulan)})` : ''}</div>
          <div class="stat-value tabular" style="font-size:1.25rem; color:var(--success);">${rp(d.totalMasuk)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Keluar ${state.bulan ? `(${esc(state.bulan)})` : ''}</div>
          <div class="stat-value tabular" style="font-size:1.25rem; color:var(--danger);">${rp(d.totalKeluar)}</div>
        </div>
      </div>

      <div class="toolbar no-print">
        <input type="month" id="pcBulanPick" class="form-control" style="max-width:190px;" value="${esc(state.bulan)}">
        <button type="button" class="btn btn-secondary btn-sm" id="btnFilterPcBulan">Filter Bulan</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnResetPcBulan">Semua Periode</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>ID</th><th>Jenis</th><th>Nominal</th><th>Keterangan</th>
              <th>Nota</th><th>Saldo Berjalan</th><th>Status</th>${isSup ? '<th class="no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${(d.items || []).length === 0
              ? '<tr><td colspan="9" style="color:var(--text-muted);">Belum ada transaksi Petty Cash.</td></tr>'
              : d.items.map((x) => `
                <tr>
                  <td class="tabular">${esc(x.tanggal)}</td>
                  <td style="font-size:0.78rem;" class="tabular">${esc(x.idTransaksi)}</td>
                  <td><span class="badge ${x.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}">${esc(x.jenis.toUpperCase())}</span></td>
                  <td class="tabular"><strong>${rp(x.nominal)}</strong></td>
                  <td>${esc(x.keterangan)}<div style="font-size:0.74rem; color:var(--text-muted);">Pencatat: ${esc(x.pencatat)}</div></td>
                  <td>${x.lampiranNota ? `<a href="${esc(x.lampiranNota)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">🧾 Nota</a>` : '-'}</td>
                  <td class="tabular"><strong>${rp(x.saldoBerjalan)}</strong></td>
                  <td><span class="badge ${x.status === 'Approved' ? 'badge-success' : 'badge-warning'}">${esc(x.status)}</span></td>
                  ${isSup ? `<td class="no-print">${x.status !== 'Approved' ? `<button type="button" class="btn btn-primary btn-sm" data-app-pc="${esc(x.idTransaksi)}">Setujui</button>` : '-'}</td>` : ''}
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    `);

    document.getElementById('btnRefreshPc').addEventListener('click', () => fetchData(deps, true));
    document.getElementById('btnPrintPc').addEventListener('click', () => window.print());
    document.getElementById('btnFilterPcBulan').addEventListener('click', () => {
      state.bulan = document.getElementById('pcBulanPick').value;
      fetchData(deps, true);
    });
    document.getElementById('btnResetPcBulan').addEventListener('click', () => {
      state.bulan = '';
      fetchData(deps, true);
    });
    document.getElementById('btnExportPcCsv').addEventListener('click', () => {
      deps.Export.exportCsv(
        ['ID Transaksi', 'Tanggal', 'Jenis', 'Nominal', 'Keterangan', 'Pencatat', 'Saldo Berjalan', 'Status'],
        (d.items || []).map((x) => [x.idTransaksi, x.tanggal, x.jenis, x.nominal, x.keterangan, x.pencatat, x.saldoBerjalan, x.status]),
        `Petty_Cash_${state.bulan || 'Semua'}.csv`
      );
    });
    document.getElementById('btnAddPc')?.addEventListener('click', () => showPcModal(deps));
    document.querySelectorAll('[data-app-pc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await deps.callPettyCash('approveTransaksi', { idTransaksi: btn.getAttribute('data-app-pc') }, { isWrite: true });
        if (res.success) { deps.toast(res.message, 'success'); fetchData(deps, false); }
        else deps.toast(res.message, 'danger');
      });
    });

    if (!Store.isFresh(cached) || !state.data) fetchData(deps, false);
  }

  function showPcModal(deps) {
    const today = new Date().toISOString().slice(0, 10);
    deps.openModal(
      'Catat Transaksi Petty Cash',
      `
      <form id="pcForm">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="pcTanggal">Tanggal</label>
            <input type="date" id="pcTanggal" class="form-control" value="${today}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="pcJenis">Jenis</label>
            <select id="pcJenis" class="form-control">
              <option value="keluar">Kas Keluar</option>
              <option value="masuk">Kas Masuk (Top Up)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="pcNominal">Nominal (Rp)</label>
          <input type="number" id="pcNominal" class="form-control tabular" min="1" required placeholder="50000">
        </div>
        <div class="form-group">
          <label class="form-label" for="pcKet">Keterangan</label>
          <input type="text" id="pcKet" class="form-control" required placeholder="Contoh: Beli galon / es batu">
        </div>
        <div class="form-group">
          <label class="form-label" for="pcNota">Lampiran Nota (Opsional)</label>
          <input type="file" id="pcNota" class="form-control" accept="image/*,.pdf">
        </div>
        <button type="submit" class="btn btn-primary" id="btnSavePc" style="width:100%;">Simpan Transaksi</button>
      </form>
      `
    );

    document.getElementById('pcForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSavePc');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const file = document.getElementById('pcNota').files[0];
        const nota = file ? await compressNota(file) : null;
        const res = await deps.callPettyCash('catatTransaksi', {
          tanggal: document.getElementById('pcTanggal').value,
          jenis: document.getElementById('pcJenis').value,
          nominal: Number(document.getElementById('pcNominal').value),
          keterangan: document.getElementById('pcKet').value.trim(),
          nota
        }, { isWrite: true });
        if (!res.success) {
          deps.toast(res.message, 'danger');
          btn.disabled = false;
          btn.textContent = 'Simpan Transaksi';
          return;
        }
        deps.closeModal();
        deps.toast(res.message, 'success');
        fetchData(deps, false);
      } catch (err) {
        deps.toast(err.message, 'danger');
        btn.disabled = false;
        btn.textContent = 'Simpan Transaksi';
      }
    });
  }

  async function fetchData(deps, showToast) {
    try {
      const res = await deps.callPettyCash('bootstrap', { bulan: state.bulan });
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.data = res.data;
      deps.Store.set('pc_bootstrap_' + state.bulan, res.data);
      if (window.location.hash === '#/petty-cash') render(deps);
      if (showToast) deps.toast('Data Petty Cash diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
