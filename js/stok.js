/**
 * Modul UI Reusable untuk Stok Beverage & Stok Consumable — Matador Tahap 4
 * Satu modul dipakai untuk kedua aplikasi berdasarkan parameter appCode.
 */
window.MatadorStok = (() => {
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const state = {
    tab: 'barang', // 'barang' | 'transaksi'
    cacheByApp: {},
    search: ''
  };

  async function render(deps, appCode) {
    const { renderShell, Store, Auth } = deps;
    const isBeverage = appCode === 'stok-beverage';
    const title = isBeverage ? 'Stok Beverage' : 'Stok Consumable';
    const cacheKey = `stok_${appCode}`;
    const cached = Store.get(cacheKey);
    if (cached && cached.data && !state.cacheByApp[appCode]) {
      state.cacheByApp[appCode] = cached.data;
    }

    const d = state.cacheByApp[appCode] || {
      role: Auth.getAppRole(appCode),
      barang: [],
      transaksi: [],
      stokMenipis: 0
    };
    const isSup = d.role === 'Supervisor';
    const canTransact = d.role === 'Supervisor' || d.role === 'Leader';

    const filteredBarang = (d.barang || []).filter((b) => {
      if (!state.search) return true;
      return `${b.kode} ${b.nama}`.toLowerCase().includes(state.search);
    });

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">${esc(title)}</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">
            Hak Anda: <span class="badge badge-blue">${esc(d.role || 'Terbatas')}</span> · Stok menipis: <strong style="color:${d.stokMenipis > 0 ? 'var(--danger)' : 'var(--success)'};">${esc(d.stokMenipis)}</strong>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          ${canTransact ? `<button type="button" class="btn btn-primary btn-sm" id="btnTrxStok">+ Catat Masuk/Keluar</button>` : ''}
          ${isSup ? `<button type="button" class="btn btn-secondary btn-sm" id="btnAddBarang">+ Master Barang</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportStokCsv">⬇️ CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnPrintStok">🖨️ PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshStok">↻</button>
        </div>
      </div>

      <div class="tab-bar no-print">
        <button type="button" class="tab-btn ${state.tab === 'barang' ? 'active' : ''}" data-stok-tab="barang">Daftar Stok (${(d.barang || []).length})</button>
        <button type="button" class="tab-btn ${state.tab === 'transaksi' ? 'active' : ''}" data-stok-tab="transaksi">Riwayat Transaksi</button>
      </div>

      ${state.tab === 'barang' ? `
        <div class="toolbar no-print">
          <input type="search" id="stokSearch" class="form-control search-box" placeholder="Cari kode atau nama barang..." value="${esc(state.search)}">
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Kode</th><th>Nama Barang</th><th>Satuan</th><th>Min</th><th>Stok Saat Ini</th><th>Status</th>${isSup ? '<th class="no-print">Aksi</th>' : ''}</tr>
            </thead>
            <tbody>
              ${filteredBarang.length === 0
                ? '<tr><td colspan="7" style="color:var(--text-muted);">Belum ada data barang.</td></tr>'
                : filteredBarang.map((b) => {
                  const low = b.stokSaatIni <= b.stokMinimum;
                  return `
                    <tr>
                      <td><span class="id-pill">${esc(b.kode)}</span></td>
                      <td><strong>${esc(b.nama)}</strong></td>
                      <td>${esc(b.satuan)}</td>
                      <td class="tabular">${esc(b.stokMinimum)}</td>
                      <td class="tabular"><strong>${esc(b.stokSaatIni)}</strong></td>
                      <td><span class="badge ${low ? 'badge-warning' : 'badge-success'}">${low ? '⚠️ Menipis' : '✓ Aman'}</span></td>
                      ${isSup ? `<td class="no-print"><button type="button" class="btn btn-secondary btn-sm" data-edit-brg="${esc(b.kode)}">Ubah</button></td>` : ''}
                    </tr>
                  `;
                }).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tanggal</th><th>Barang</th><th>Jenis</th><th>Jumlah</th><th>Keterangan</th><th>Pencatat</th></tr></thead>
            <tbody>
              ${(d.transaksi || []).length === 0
                ? '<tr><td colspan="6" style="color:var(--text-muted);">Belum ada transaksi stok.</td></tr>'
                : d.transaksi.map((t) => `
                  <tr>
                    <td class="tabular">${esc(t.tanggal)}</td>
                    <td><strong>${esc(t.namaBarang)}</strong> <span class="id-pill">${esc(t.kodeBarang)}</span></td>
                    <td><span class="badge ${t.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}">${esc(t.jenis.toUpperCase())}</span></td>
                    <td class="tabular"><strong>${esc(t.jumlah)}</strong></td>
                    <td>${esc(t.keterangan || '-')}</td>
                    <td class="tabular">${esc(t.pencatat)}</td>
                  </tr>
                `).join('')}
            </tbody>
          </table>
        </div>
      `}
    `);

    document.querySelectorAll('[data-stok-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.getAttribute('data-stok-tab');
        render(deps, appCode);
      });
    });

    let timer;
    document.getElementById('stokSearch')?.addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.search = e.target.value.trim().toLowerCase();
        render(deps, appCode);
      }, 250);
    });

    document.getElementById('btnRefreshStok').addEventListener('click', () => fetchData(deps, appCode, true));
    document.getElementById('btnPrintStok').addEventListener('click', () => window.print());
    document.getElementById('btnExportStokCsv').addEventListener('click', () => {
      deps.Export.exportCsv(
        ['Kode', 'Nama', 'Satuan', 'Stok Minimum', 'Stok Saat Ini'],
        (d.barang || []).map((b) => [b.kode, b.nama, b.satuan, b.stokMinimum, b.stokSaatIni]),
        `${appCode}_Matador.csv`
      );
    });
    document.getElementById('btnAddBarang')?.addEventListener('click', () => showBarangModal(deps, appCode, null));
    document.getElementById('btnTrxStok')?.addEventListener('click', () => showTrxModal(deps, appCode, d.barang || []));
    document.querySelectorAll('[data-edit-brg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = (d.barang || []).find((x) => x.kode === btn.getAttribute('data-edit-brg'));
        if (b) showBarangModal(deps, appCode, b);
      });
    });

    if (!Store.isFresh(cached) || !state.cacheByApp[appCode]) fetchData(deps, appCode, false);
  }

  function showBarangModal(deps, appCode, existing) {
    const isEdit = Boolean(existing);
    const b = existing || { kode: '', nama: '', satuan: 'pcs', stokMinimum: 5, stokSaatIni: 0 };
    deps.openModal(
      isEdit ? `Ubah Barang (${b.kode})` : 'Tambah Master Barang',
      `
      <form id="brgForm">
        <div class="form-group">
          <label class="form-label" for="bKode">Kode Barang</label>
          <input type="text" id="bKode" class="form-control" value="${esc(b.kode)}" ${isEdit ? 'readonly style="opacity:0.7;"' : 'required'} placeholder="Contoh: BEV-001">
        </div>
        <div class="form-group">
          <label class="form-label" for="bNama">Nama Barang</label>
          <input type="text" id="bNama" class="form-control" value="${esc(b.nama)}" required>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="bSatuan">Satuan</label>
            <input type="text" id="bSatuan" class="form-control" value="${esc(b.satuan)}" required placeholder="botol / pcs / pack">
          </div>
          <div class="form-group">
            <label class="form-label" for="bMin">Stok Minimum</label>
            <input type="number" id="bMin" class="form-control tabular" min="0" value="${esc(b.stokMinimum)}" required>
          </div>
        </div>
        ${!isEdit ? `
          <div class="form-group">
            <label class="form-label" for="bAwal">Stok Awal</label>
            <input type="number" id="bAwal" class="form-control tabular" min="0" value="${esc(b.stokSaatIni)}" required>
          </div>
        ` : ''}
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Barang</button>
      </form>
      `
    );

    document.getElementById('brgForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callStok(appCode, 'saveBarang', {
        kode: document.getElementById('bKode').value.trim(),
        nama: document.getElementById('bNama').value.trim(),
        satuan: document.getElementById('bSatuan').value.trim(),
        stokMinimum: Number(document.getElementById('bMin').value),
        stokSaatIni: isEdit ? b.stokSaatIni : Number(document.getElementById('bAwal').value)
      }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, appCode, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  function showTrxModal(deps, appCode, barangList) {
    if (barangList.length === 0) return deps.toast('Tambahkan master barang terlebih dahulu.', 'warning');
    deps.openModal(
      'Catat Transaksi Stok',
      `
      <form id="trxStokForm">
        <div class="form-group">
          <label class="form-label" for="tBrg">Barang</label>
          <select id="tBrg" class="form-control" required>
            ${barangList.map((b) => `<option value="${esc(b.kode)}">${esc(b.kode)} — ${esc(b.nama)} (Sisa: ${esc(b.stokSaatIni)} ${esc(b.satuan)})</option>`).join('')}
          </select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="tJenis">Jenis</label>
            <select id="tJenis" class="form-control">
              <option value="keluar">Barang Keluar</option>
              <option value="masuk">Barang Masuk</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="tJumlah">Jumlah</label>
            <input type="number" id="tJumlah" class="form-control tabular" min="1" step="any" required>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="tKet">Keterangan</label>
          <input type="text" id="tKet" class="form-control" placeholder="Contoh: Pemakaian shift sore / Pembelian">
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Transaksi</button>
      </form>
      `
    );

    document.getElementById('trxStokForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callStok(appCode, 'catatTransaksi', {
        kodeBarang: document.getElementById('tBrg').value,
        jenis: document.getElementById('tJenis').value,
        jumlah: Number(document.getElementById('tJumlah').value),
        keterangan: document.getElementById('tKet').value.trim()
      }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, appCode, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  async function fetchData(deps, appCode, showToast) {
    try {
      const res = await deps.callStok(appCode, 'bootstrap', {});
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.cacheByApp[appCode] = res.data;
      deps.Store.set(`stok_${appCode}`, res.data);
      const expectedHash = appCode === 'stok-beverage' ? '#/stok-beverage' : '#/stok-consumable';
      if (window.location.hash === expectedHash) render(deps, appCode);
      if (showToast) deps.toast('Data stok diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
