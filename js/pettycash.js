/**
 * Modul UI Petty Cash — Matador
 * - Catat Transaksi (dengan Kategori dari master)
 * - Ubah / Delete Transaksi (Supervisor, otomatis hitung ulang Saldo Berjalan)
 * - Kelola Kategori (Tambah / Edit / Delete untuk Supervisor)
 */
window.MatadorPettyCash = (() => {
  const KATEGORI_FALLBACK = [
    { nama: 'Operasional', tipe: 'keluar' },
    { nama: 'Konsumsi / Pantry', tipe: 'keluar' },
    { nama: 'Perlengkapan', tipe: 'keluar' },
    { nama: 'Transportasi / Kurir', tipe: 'keluar' },
    { nama: 'Maintenance', tipe: 'keluar' },
    { nama: 'Kebersihan', tipe: 'keluar' },
    { nama: 'Top Up Kas', tipe: 'masuk' },
    { nama: 'Lainnya', tipe: 'semua' }
  ];

  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function rp(num) {
    return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
  }

  const state = {
    userId: '',
    bulan: '',
    kategori: '',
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

  function getKategoriList(d) {
    const list = (d && Array.isArray(d.kategoriList) && d.kategoriList.length > 0)
      ? d.kategoriList
      : KATEGORI_FALLBACK;
    return list;
  }

  async function render(deps) {
    const { renderShell, Store, Auth, formatTanggalId } = deps;
    const curUserId = (Auth.getUser() || {}).id || '';
    if (state.userId !== curUserId) {
      state.userId = curUserId;
      state.data = null;
    }
    const cacheKey = `pc_bootstrap_${state.bulan}_${state.kategori}`;
    const cached = Store.get(cacheKey);
    if (cached && cached.data && !state.data) state.data = cached.data;

    const d = state.data || {
      role: Auth.getAppRole('petty-cash'),
      saldoSaatIni: 0,
      totalMasuk: 0,
      totalKeluar: 0,
      kategoriList: KATEGORI_FALLBACK,
      items: []
    };
    const isSup = d.role === 'Supervisor';
    const canWrite = isSup || d.role === 'Leader';
    const katList = getKategoriList(d);

    const itemsFiltered = (d.items || []).filter((x) => {
      if (state.kategori && (x.kategori || 'Operasional') !== state.kategori) return false;
      return true;
    });

    const filterKatNames = [...new Set([...katList.map((k) => k.nama), ...(d.items || []).map((x) => x.kategori).filter(Boolean)])];

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Petty Cash</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Kas kecil masuk & keluar · Saldo berjalan otomatis</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          ${canWrite ? `<button type="button" class="btn btn-primary btn-sm" id="btnAddPc">+ Catat Kas</button>` : ''}
          ${isSup ? `<button type="button" class="btn btn-secondary btn-sm" id="btnManageKat">⚙️ Kategori</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportPcCsv">⬇️ CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnPrintPc">🖨️ PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshPc">↻</button>
        </div>
      </div>

      <div class="grid-stats-3">
        <div class="stat-card">
          <div class="stat-label">Saldo Berjalan Saat Ini</div>
          <div class="stat-value stat-value-rp tabular" style="color:var(--blue-primary);">${rp(d.saldoSaatIni)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Masuk ${state.bulan ? `(${esc(state.bulan)})` : ''}</div>
          <div class="stat-value stat-value-rp tabular" style="color:var(--success);">${rp(d.totalMasuk)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Keluar ${state.bulan ? `(${esc(state.bulan)})` : ''}</div>
          <div class="stat-value stat-value-rp tabular" style="color:var(--danger);">${rp(d.totalKeluar)}</div>
        </div>
      </div>

      <div class="toolbar no-print">
        <input type="month" id="pcBulanPick" class="form-control" style="max-width:175px;" value="${esc(state.bulan)}">
        <select id="pcKatFilter" class="form-control" style="max-width:200px;">
          <option value="">Semua Kategori</option>
          ${filterKatNames.map((k) => `<option value="${esc(k)}" ${state.kategori === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
        </select>
        <button type="button" class="btn btn-secondary btn-sm" id="btnFilterPcBulan">Terapkan</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnResetPcBulan">Reset</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>Jenis</th><th>Kategori</th><th>Nominal</th><th>Keterangan</th>
              <th>Nota</th><th>Saldo Berjalan</th><th>Status</th>${isSup ? '<th class="no-print">Aksi</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${itemsFiltered.length === 0
              ? '<tr><td colspan="9" style="color:var(--text-muted);">Belum ada transaksi Petty Cash.</td></tr>'
              : itemsFiltered.map((x) => `
                <tr>
                  <td class="tabular" style="white-space:nowrap;">${formatTanggalId(x.tanggal)}</td>
                  <td><span class="badge ${x.jenis === 'masuk' ? 'badge-success' : 'badge-danger'}">${esc(x.jenis.toUpperCase())}</span></td>
                  <td><span class="badge badge-blue">${esc(x.kategori || 'Operasional')}</span></td>
                  <td class="tabular"><strong>${rp(x.nominal)}</strong></td>
                  <td>${esc(x.keterangan)}<div style="font-size:0.74rem; color:var(--text-muted);">Pencatat: ${esc(x.pencatat)}</div></td>
                  <td>${x.lampiranNota ? `<a href="${esc(x.lampiranNota)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">🧾 Nota</a>` : '-'}</td>
                  <td class="tabular"><strong>${rp(x.saldoBerjalan)}</strong></td>
                  <td><span class="badge ${x.status === 'Approved' ? 'badge-success' : 'badge-warning'}">${esc(x.status)}</span></td>
                  ${isSup ? `
                    <td class="no-print" style="white-space:nowrap;">
                      ${x.status !== 'Approved' ? `<button type="button" class="btn btn-primary btn-sm" data-app-pc="${esc(x.idTransaksi)}">Setujui</button>` : ''}
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-pc="${esc(x.idTransaksi)}">Ubah</button>
                    </td>
                  ` : ''}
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
      state.kategori = document.getElementById('pcKatFilter').value;
      fetchData(deps, true);
    });
    document.getElementById('pcKatFilter').addEventListener('change', (e) => {
      state.kategori = e.target.value;
      render(deps);
    });
    document.getElementById('btnResetPcBulan').addEventListener('click', () => {
      state.bulan = '';
      state.kategori = '';
      fetchData(deps, true);
    });
    document.getElementById('btnExportPcCsv').addEventListener('click', () => {
      deps.Export.exportCsv(
        ['ID Transaksi', 'Tanggal', 'Jenis', 'Kategori', 'Nominal', 'Keterangan', 'Pencatat', 'Saldo Berjalan', 'Status'],
        itemsFiltered.map((x) => [x.idTransaksi, formatTanggalId(x.tanggal), x.jenis, x.kategori || 'Operasional', x.nominal, x.keterangan, x.pencatat, x.saldoBerjalan, x.status]),
        `Petty_Cash_${state.bulan || 'Semua'}.csv`
      );
    });

    document.getElementById('btnAddPc')?.addEventListener('click', () => showPcModal(deps, katList));
    document.getElementById('btnManageKat')?.addEventListener('click', () => showKategoriModal(deps, katList));

    document.querySelectorAll('[data-app-pc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await deps.callPettyCash('approveTransaksi', { idTransaksi: btn.getAttribute('data-app-pc') }, { isWrite: true });
        if (res.success) { deps.toast(res.message, 'success'); fetchData(deps, false); }
        else deps.toast(res.message, 'danger');
      });
    });

    document.querySelectorAll('[data-edit-pc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const trx = (d.items || []).find((x) => x.idTransaksi === btn.getAttribute('data-edit-pc'));
        if (trx) showEditPcModal(deps, katList, trx);
      });
    });

    if (!Store.isFresh(cached) || !state.data) fetchData(deps, false);
  }

  function buildKatOptions(katList, selectedName) {
    const names = [...new Set([...katList.map((k) => k.nama), selectedName].filter(Boolean))];
    return names.map((n) => `<option value="${esc(n)}" ${selectedName === n ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }

  function showPcModal(deps, katList) {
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
          <label class="form-label" for="pcKategori">Kategori</label>
          <select id="pcKategori" class="form-control" required>
            ${buildKatOptions(katList, (katList[0] && katList[0].nama) || 'Operasional')}
          </select>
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

    document.getElementById('pcJenis').addEventListener('change', (e) => {
      const katSel = document.getElementById('pcKategori');
      if (e.target.value === 'masuk') {
        const hasTopUp = [...katSel.options].some((o) => o.value === 'Top Up Kas');
        if (hasTopUp) katSel.value = 'Top Up Kas';
      } else if (katSel.value === 'Top Up Kas') {
        katSel.value = (katList[0] && katList[0].nama) || 'Operasional';
      }
    });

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
          kategori: document.getElementById('pcKategori').value,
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

  function showEditPcModal(deps, katList, trx) {
    deps.openModal(
      `Ubah / Hapus Petty Cash (${trx.idTransaksi})`,
      `
      <form id="pcEditForm">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="epcTanggal">Tanggal</label>
            <input type="date" id="epcTanggal" class="form-control" value="${esc(String(trx.tanggal || '').slice(0, 10))}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="epcJenis">Jenis</label>
            <select id="epcJenis" class="form-control">
              <option value="keluar" ${trx.jenis === 'keluar' ? 'selected' : ''}>Kas Keluar</option>
              <option value="masuk" ${trx.jenis === 'masuk' ? 'selected' : ''}>Kas Masuk (Top Up)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="epcKategori">Kategori</label>
          <select id="epcKategori" class="form-control" required>
            ${buildKatOptions(katList, trx.kategori || 'Operasional')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="epcNominal">Nominal (Rp)</label>
          <input type="number" id="epcNominal" class="form-control tabular" min="1" value="${esc(trx.nominal)}" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="epcKet">Keterangan</label>
          <input type="text" id="epcKet" class="form-control" value="${esc(trx.keterangan)}" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="epcNota">Ganti Lampiran Nota (Opsional)</label>
          <input type="file" id="epcNota" class="form-control" accept="image/*,.pdf">
        </div>
        <div style="display:flex; gap:8px;">
          <button type="submit" class="btn btn-primary" id="btnUpdPc" style="flex:1;">Simpan Perubahan</button>
          <button type="button" class="btn btn-danger" id="btnDelPc">🗑️ Delete</button>
        </div>
      </form>
      `
    );

    document.getElementById('btnDelPc').addEventListener('click', async () => {
      if (!confirm(`Hapus transaksi ${trx.idTransaksi}? Saldo berjalan akan dihitung ulang.`)) return;
      const res = await deps.callPettyCash('deleteTransaksi', { idTransaksi: trx.idTransaksi }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, false); }
      else deps.toast(res.message, 'danger');
    });

    document.getElementById('pcEditForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnUpdPc');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const file = document.getElementById('epcNota').files[0];
        const nota = file ? await compressNota(file) : null;
        const res = await deps.callPettyCash('updateTransaksi', {
          idTransaksi: trx.idTransaksi,
          tanggal: document.getElementById('epcTanggal').value,
          jenis: document.getElementById('epcJenis').value,
          kategori: document.getElementById('epcKategori').value,
          nominal: Number(document.getElementById('epcNominal').value),
          keterangan: document.getElementById('epcKet').value.trim(),
          nota
        }, { isWrite: true });
        if (!res.success) {
          deps.toast(res.message, 'danger');
          btn.disabled = false;
          btn.textContent = 'Simpan Perubahan';
          return;
        }
        deps.closeModal();
        deps.toast(res.message, 'success');
        fetchData(deps, false);
      } catch (err) {
        deps.toast(err.message, 'danger');
        btn.disabled = false;
        btn.textContent = 'Simpan Perubahan';
      }
    });
  }

  function showKategoriModal(deps, katList) {
    deps.openModal(
      'Kelola Kategori Petty Cash',
      `
      <div class="table-wrap" style="margin-bottom:14px; max-height:240px; overflow:auto;">
        <table style="min-width:380px;">
          <thead><tr><th>Kategori</th><th>Tipe</th><th>Aksi</th></tr></thead>
          <tbody>
            ${katList.map((k) => `
              <tr>
                <td><strong>${esc(k.nama)}</strong></td>
                <td><span class="badge badge-neutral">${esc(k.tipe)}</span></td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-secondary btn-sm" data-edit-kat="${esc(k.nama)}|${esc(k.tipe)}">Ubah</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-kat="${esc(k.nama)}">🗑️ Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <form id="katForm">
        <input type="hidden" id="katOldNama" value="">
        <div style="display:grid; grid-template-columns:2fr 1fr; gap:8px;">
          <div class="form-group">
            <label class="form-label" for="katNama">Nama Kategori</label>
            <input type="text" id="katNama" class="form-control" required placeholder="Contoh: Listrik / Air">
          </div>
          <div class="form-group">
            <label class="form-label" for="katTipe">Tipe</label>
            <select id="katTipe" class="form-control">
              <option value="keluar">Keluar</option>
              <option value="masuk">Masuk</option>
              <option value="semua">Semua</option>
            </select>
          </div>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="submit" class="btn btn-primary" id="btnSaveKat" style="flex:1;">+ Tambah Kategori</button>
          <button type="button" class="btn btn-secondary hidden" id="btnCancelEditKat">Batal</button>
        </div>
      </form>
      `
    );

    document.querySelectorAll('[data-edit-kat]').forEach((b) => {
      b.addEventListener('click', () => {
        const [nama, tipe] = b.getAttribute('data-edit-kat').split('|');
        document.getElementById('katOldNama').value = nama;
        document.getElementById('katNama').value = nama;
        document.getElementById('katTipe').value = tipe || 'keluar';
        document.getElementById('btnSaveKat').textContent = 'Simpan Perubahan Kategori';
        document.getElementById('btnCancelEditKat').classList.remove('hidden');
      });
    });

    document.getElementById('btnCancelEditKat').addEventListener('click', () => {
      document.getElementById('katOldNama').value = '';
      document.getElementById('katNama').value = '';
      document.getElementById('btnSaveKat').textContent = '+ Tambah Kategori';
      document.getElementById('btnCancelEditKat').classList.add('hidden');
    });

    document.querySelectorAll('[data-del-kat]').forEach((b) => {
      b.addEventListener('click', async () => {
        const nama = b.getAttribute('data-del-kat');
        if (!confirm(`Hapus kategori "${nama}"?`)) return;
        const res = await deps.callPettyCash('deleteKategori', { nama }, { isWrite: true });
        if (res.success) {
          deps.closeModal();
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      });
    });

    document.getElementById('katForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callPettyCash('saveKategori', {
        oldNama: document.getElementById('katOldNama').value.trim(),
        nama: document.getElementById('katNama').value.trim(),
        tipe: document.getElementById('katTipe').value
      }, { isWrite: true });
      if (res.success) {
        deps.closeModal();
        deps.toast(res.message, 'success');
        fetchData(deps, false);
      } else {
        deps.toast(res.message, 'danger');
      }
    });
  }

  async function fetchData(deps, showToast) {
    try {
      const res = await deps.callPettyCash('bootstrap', { bulan: state.bulan, kategori: state.kategori });
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.data = res.data;
      deps.Store.set(`pc_bootstrap_${state.bulan}_${state.kategori}`, res.data);
      if (window.location.hash === '#/petty-cash') render(deps);
      if (showToast) deps.toast('Data Petty Cash diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
