/**
 * Modul UI Reusable untuk Stok Beverage & Stok Consumable
 * - Tab Daftar Stok: Master Barang + Ubah (termasuk koreksi Stok Saat Ini & tombol Delete).
 * - Tab Riwayat Transaksi: Tanggal (tanpa jam), Requestor, Lantai, Multi-produk (+ Tambah Produk),
 *   serta Ubah & Delete transaksi untuk Supervisor (otomatis menyesuaikan stok).
 */
window.MatadorStok = (() => {
  const LANTAI_DEFAULT = ['Basement', 'Ground / Lantai 1', 'Lantai 2', 'Lantai 3', 'Lantai 4', 'Lantai 5', 'Rooftop'];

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
    const { renderShell, Store, Auth, formatTanggalId } = deps;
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

    const filteredTrx = (d.transaksi || []).filter((t) => {
      if (!state.search) return true;
      return `${t.kodeBarang} ${t.namaBarang} ${t.requestor || ''} ${t.lantai || ''} ${t.keterangan || ''}`.toLowerCase().includes(state.search);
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

      <div class="toolbar no-print">
        <input type="search" id="stokSearch" class="form-control search-box" placeholder="${state.tab === 'barang' ? 'Cari kode atau nama barang...' : 'Cari barang, requestor, lantai, atau keterangan...'}" value="${esc(state.search)}">
      </div>

      ${state.tab === 'barang' ? `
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
                      ${isSup ? `
                        <td class="no-print" style="white-space:nowrap;">
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-brg="${esc(b.kode)}">Ubah</button>
                          <button type="button" class="btn btn-danger btn-sm" data-del-brg="${esc(b.kode)}">🗑️ Delete</button>
                        </td>
                      ` : ''}
                    </tr>
                  `;
                }).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Tanggal</th><th>Requestor</th><th>Lantai</th><th>Barang</th><th>Jenis</th><th>Jumlah</th><th>Keterangan</th><th>Pencatat</th>${isSup ? '<th class="no-print">Aksi</th>' : ''}</tr>
            </thead>
            <tbody>
              ${filteredTrx.length === 0
                ? '<tr><td colspan="9" style="color:var(--text-muted);">Belum ada transaksi stok.</td></tr>'
                : filteredTrx.map((t) => `
                  <tr>
                    <td class="tabular" style="white-space:nowrap;">${formatTanggalId(t.tanggal)}</td>
                    <td><strong>${esc(t.requestor || '-')}</strong></td>
                    <td>${esc(t.lantai || '-')}</td>
                    <td><strong>${esc(t.namaBarang)}</strong> <span class="id-pill">${esc(t.kodeBarang)}</span></td>
                    <td><span class="badge ${t.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}">${esc(t.jenis.toUpperCase())}</span></td>
                    <td class="tabular"><strong>${esc(t.jumlah)}</strong></td>
                    <td>${esc(t.keterangan || '-')}</td>
                    <td class="tabular">${esc(t.pencatat)}</td>
                    ${isSup ? `
                      <td class="no-print" style="white-space:nowrap;">
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-trx="${esc(t.id)}">Ubah</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-trx="${esc(t.id)}">🗑️ Delete</button>
                      </td>
                    ` : ''}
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
      if (state.tab === 'transaksi') {
        deps.Export.exportCsv(
          ['Tanggal', 'Requestor', 'Lantai', 'Kode Barang', 'Nama Barang', 'Jenis', 'Jumlah', 'Keterangan', 'Pencatat'],
          filteredTrx.map((t) => [formatTanggalId(t.tanggal), t.requestor || '', t.lantai || '', t.kodeBarang, t.namaBarang, t.jenis, t.jumlah, t.keterangan, t.pencatat]),
          `${appCode}_Transaksi_Matador.csv`
        );
      } else {
        deps.Export.exportCsv(
          ['Kode', 'Nama', 'Satuan', 'Stok Minimum', 'Stok Saat Ini'],
          (d.barang || []).map((b) => [b.kode, b.nama, b.satuan, b.stokMinimum, b.stokSaatIni]),
          `${appCode}_Stok_Matador.csv`
        );
      }
    });

    document.getElementById('btnAddBarang')?.addEventListener('click', () => showBarangModal(deps, appCode, null));
    document.getElementById('btnTrxStok')?.addEventListener('click', () => showTrxModal(deps, appCode, d.barang || []));

    document.querySelectorAll('[data-edit-brg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = (d.barang || []).find((x) => x.kode === btn.getAttribute('data-edit-brg'));
        if (b) showBarangModal(deps, appCode, b);
      });
    });
    document.querySelectorAll('[data-del-brg]').forEach((btn) => {
      btn.addEventListener('click', () => handleDeleteBarang(deps, appCode, btn.getAttribute('data-del-brg')));
    });

    document.querySelectorAll('[data-edit-trx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (d.transaksi || []).find((x) => x.id === btn.getAttribute('data-edit-trx'));
        if (t) showEditTrxModal(deps, appCode, d.barang || [], t);
      });
    });
    document.querySelectorAll('[data-del-trx]').forEach((btn) => {
      btn.addEventListener('click', () => handleDeleteTrx(deps, appCode, btn.getAttribute('data-del-trx')));
    });

    if (!Store.isFresh(cached) || !state.cacheByApp[appCode]) fetchData(deps, appCode, false);
  }

  async function handleDeleteBarang(deps, appCode, kode) {
    if (!confirm(`Hapus master barang ${kode}?`)) return;
    const res = await deps.callStok(appCode, 'deleteBarang', { kode }, { isWrite: true });
    if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, appCode, false); }
    else deps.toast(res.message, 'danger');
  }

  async function handleDeleteTrx(deps, appCode, id) {
    if (!confirm(`Hapus transaksi ${id}? Saldo stok akan disesuaikan kembali.`)) return;
    const res = await deps.callStok(appCode, 'deleteTransaksi', { id }, { isWrite: true });
    if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, appCode, false); }
    else deps.toast(res.message, 'danger');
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
        <div class="form-group">
          <label class="form-label" for="bAwal">${isEdit ? 'Stok Saat Ini' : 'Stok Awal'}</label>
          <input type="number" id="bAwal" class="form-control tabular" min="0" value="${esc(b.stokSaatIni)}" required>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="submit" class="btn btn-primary" style="flex:1;">Simpan Barang</button>
          ${isEdit ? `<button type="button" class="btn btn-danger" id="btnDelBrgModal">🗑️ Delete</button>` : ''}
        </div>
      </form>
      `
    );

    document.getElementById('btnDelBrgModal')?.addEventListener('click', () => handleDeleteBarang(deps, appCode, b.kode));

    document.getElementById('brgForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callStok(appCode, 'saveBarang', {
        kode: document.getElementById('bKode').value.trim(),
        nama: document.getElementById('bNama').value.trim(),
        satuan: document.getElementById('bSatuan').value.trim(),
        stokMinimum: Number(document.getElementById('bMin').value),
        stokSaatIni: Number(document.getElementById('bAwal').value)
      }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, appCode, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  function showEditTrxModal(deps, appCode, barangList, trx) {
    const barangOpts = barangList.map((b) =>
      `<option value="${esc(b.kode)}" ${trx.kodeBarang === b.kode ? 'selected' : ''}>${esc(b.kode)} — ${esc(b.nama)} (Sisa: ${esc(b.stokSaatIni)} ${esc(b.satuan)})</option>`
    ).join('');

    deps.openModal(
      `Ubah Transaksi Stok (${trx.id})`,
      `
      <form id="editTrxStokForm">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="etTanggal">Tanggal Pencatatan</label>
            <input type="date" id="etTanggal" class="form-control" value="${esc(String(trx.tanggal || '').slice(0, 10))}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="etJenis">Jenis</label>
            <select id="etJenis" class="form-control">
              <option value="keluar" ${trx.jenis === 'keluar' ? 'selected' : ''}>Barang Keluar</option>
              <option value="masuk" ${trx.jenis === 'masuk' ? 'selected' : ''}>Barang Masuk</option>
            </select>
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="etRequestor">Nama Requestor</label>
            <input type="text" id="etRequestor" class="form-control" value="${esc(trx.requestor || '')}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="etLantai">Lantai</label>
            <input type="text" id="etLantai" class="form-control" list="stokLantaiListEdit" value="${esc(trx.lantai || '')}" required>
            <datalist id="stokLantaiListEdit">
              ${LANTAI_DEFAULT.map((l) => `<option value="${esc(l)}"></option>`).join('')}
            </datalist>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="etKode">Produk</label>
          <select id="etKode" class="form-control" required>${barangOpts}</select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 2fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="etJumlah">Jumlah</label>
            <input type="number" id="etJumlah" class="form-control tabular" min="1" step="any" value="${esc(trx.jumlah)}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="etKet">Keterangan</label>
            <input type="text" id="etKet" class="form-control" value="${esc(trx.keterangan || '')}">
          </div>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="submit" class="btn btn-primary" style="flex:1;">Simpan Perubahan</button>
          <button type="button" class="btn btn-danger" id="btnDelTrxModal">🗑️ Delete</button>
        </div>
      </form>
      `
    );

    document.getElementById('btnDelTrxModal').addEventListener('click', () => handleDeleteTrx(deps, appCode, trx.id));

    document.getElementById('editTrxStokForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callStok(appCode, 'updateTransaksi', {
        id: trx.id,
        tanggal: document.getElementById('etTanggal').value,
        jenis: document.getElementById('etJenis').value,
        requestor: document.getElementById('etRequestor').value.trim(),
        lantai: document.getElementById('etLantai').value.trim(),
        kodeBarang: document.getElementById('etKode').value,
        jumlah: Number(document.getElementById('etJumlah').value),
        keterangan: document.getElementById('etKet').value.trim()
      }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, appCode, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  function showTrxModal(deps, appCode, barangList) {
    if (barangList.length === 0) return deps.toast('Tambahkan master barang terlebih dahulu.', 'warning');
    const today = new Date().toISOString().slice(0, 10);
    const barangOpts = barangList.map((b) =>
      `<option value="${esc(b.kode)}">${esc(b.kode)} — ${esc(b.nama)} (Sisa: ${esc(b.stokSaatIni)} ${esc(b.satuan)})</option>`
    ).join('');

    deps.openModal(
      'Catat Transaksi Stok',
      `
      <form id="trxStokForm">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="tTanggal">Tanggal Pencatatan</label>
            <input type="date" id="tTanggal" class="form-control" value="${today}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="tJenis">Jenis</label>
            <select id="tJenis" class="form-control">
              <option value="keluar">Barang Keluar</option>
              <option value="masuk">Barang Masuk</option>
            </select>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="tRequestor">Nama Requestor</label>
            <input type="text" id="tRequestor" class="form-control" required placeholder="Nama peminta / penerima">
          </div>
          <div class="form-group">
            <label class="form-label" for="tLantai">Lantai</label>
            <input type="text" id="tLantai" class="form-control" list="stokLantaiList" required placeholder="Contoh: Lantai 2">
            <datalist id="stokLantaiList">
              ${LANTAI_DEFAULT.map((l) => `<option value="${esc(l)}"></option>`).join('')}
            </datalist>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <label class="form-label" style="margin:0;">Daftar Produk</label>
          <button type="button" class="btn btn-secondary btn-sm" id="btnAddStokRow">+ Tambah Produk</button>
        </div>

        <div id="stokItemsContainer"></div>

        <button type="submit" class="btn btn-primary" id="btnSaveTrxStok" style="width:100%; margin-top:6px;">Simpan Transaksi</button>
      </form>
      `,
      true
    );

    const container = document.getElementById('stokItemsContainer');
    const addProductRow = () => {
      const idx = container.children.length + 1;
      const rowEl = document.createElement('div');
      rowEl.className = 'stok-item-row';
      rowEl.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <strong style="font-size:0.82rem; color:var(--text-muted);">Produk #${idx}</strong>
          ${idx > 1 ? '<button type="button" class="btn btn-danger btn-sm btn-rem-row" style="min-height:28px; padding:0 8px;">✕ Hapus</button>' : ''}
        </div>
        <div class="form-group" style="margin-bottom:8px;">
          <select class="form-control stok-item-kode" required>${barangOpts}</select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 2fr; gap:8px;">
          <input type="number" class="form-control tabular stok-item-jml" min="1" step="any" placeholder="Jumlah" required>
          <input type="text" class="form-control stok-item-ket" placeholder="Catatan item (opsional)">
        </div>
      `;
      rowEl.querySelector('.btn-rem-row')?.addEventListener('click', () => {
        rowEl.remove();
        [...container.children].forEach((child, i) => {
          const title = child.querySelector('strong');
          if (title) title.textContent = `Produk #${i + 1}`;
        });
      });
      container.appendChild(rowEl);
    };

    addProductRow();
    document.getElementById('btnAddStokRow').addEventListener('click', addProductRow);

    document.getElementById('trxStokForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const items = [...container.querySelectorAll('.stok-item-row')].map((row) => ({
        kodeBarang: row.querySelector('.stok-item-kode').value,
        jumlah: Number(row.querySelector('.stok-item-jml').value),
        keterangan: row.querySelector('.stok-item-ket').value.trim()
      }));

      const btn = document.getElementById('btnSaveTrxStok');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const res = await deps.callStok(appCode, 'catatTransaksi', {
          tanggal: document.getElementById('tTanggal').value,
          jenis: document.getElementById('tJenis').value,
          requestor: document.getElementById('tRequestor').value.trim(),
          lantai: document.getElementById('tLantai').value.trim(),
          items
        }, { isWrite: true });
        if (res.success) {
          deps.closeModal();
          deps.toast(res.message, 'success');
          fetchData(deps, appCode, false);
        } else {
          deps.toast(res.message, 'danger');
          btn.disabled = false;
          btn.textContent = 'Simpan Transaksi';
        }
      } catch (err) {
        deps.toast(err.message, 'danger');
        btn.disabled = false;
        btn.textContent = 'Simpan Transaksi';
      }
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
