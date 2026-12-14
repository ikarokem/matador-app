/**
 * Modul UI Monitoring Project — Matador Tahap 5
 */
window.MatadorProject = (() => {
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const state = {
    data: null,
    filterProyek: ''
  };

  function statusBadge(s) {
    if (s === 'Selesai') return '<span class="badge badge-success">✓ Selesai</span>';
    if (s === 'Terlambat') return '<span class="badge badge-danger">⚠️ Terlambat</span>';
    if (s === 'Berjalan') return '<span class="badge badge-blue">▶ Berjalan</span>';
    return '<span class="badge badge-neutral">Belum Mulai</span>';
  }

  async function render(deps) {
    const { renderShell, Store, Auth } = deps;
    const cached = Store.get('project_bootstrap');
    if (cached && cached.data && !state.data) state.data = cached.data;

    const d = state.data || {
      role: Auth.getAppRole('monitoring-project'),
      karyawan: [],
      proyek: [],
      tugas: []
    };
    const isSup = d.role === 'Supervisor';
    const canAddTask = isSup || d.role === 'Leader';

    const tugasFiltered = (d.tugas || []).filter((t) => !state.filterProyek || t.idProyek === state.filterProyek);
    const projNameMap = {};
    (d.proyek || []).forEach((p) => { projNameMap[p.idProyek] = p.namaProyek; });

    renderShell(`
      <div class="page-header">
        <div>
          <h1 style="font-size:1.35rem;">Monitoring Project</h1>
          <div style="font-size:0.85rem; color:var(--text-muted);">Proyek, tugas, target selesai & progres tim</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          ${isSup ? `<button type="button" class="btn btn-primary btn-sm" id="btnAddProyek">+ Proyek</button>` : ''}
          ${canAddTask ? `<button type="button" class="btn btn-secondary btn-sm" id="btnAddTugas">+ Tugas</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportProjCsv">⬇️ CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnPrintProj">🖨️ PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshProj">↻</button>
        </div>
      </div>

      <h2 style="font-size:1.02rem; margin-bottom:10px;">Daftar Proyek (${(d.proyek || []).length})</h2>
      <div class="grid-apps" style="margin-bottom:18px;">
        ${(d.proyek || []).length === 0
          ? '<div class="card"><p style="margin:0; color:var(--text-muted);">Belum ada proyek.</p></div>'
          : d.proyek.map((p) => `
            <div class="card">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div>
                  <h3 style="font-size:1rem;">${esc(p.namaProyek)}</h3>
                  <div style="font-size:0.8rem; color:var(--text-muted);">PJ: ${esc(p.namaPj)} · Target: <span class="tabular">${esc(p.targetSelesai)}</span></div>
                </div>
                ${statusBadge(p.status)}
              </div>
              <div style="margin:10px 0 6px;">
                <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:4px;">
                  <span>Progres (${esc(p.jumlahTugas)} tugas)</span>
                  <strong class="tabular">${esc(p.progres)}%</strong>
                </div>
                <div style="height:8px; background:var(--bg-subtle); border-radius:999px; overflow:hidden;">
                  <div style="height:100%; width:${esc(p.progres)}%; background:${p.status === 'Terlambat' ? 'var(--danger)' : 'var(--blue-primary)'};"></div>
                </div>
              </div>
            </div>
          `).join('')}
      </div>

      <div class="toolbar no-print">
        <h2 style="font-size:1.02rem; margin-right:auto;">Daftar Tugas (${tugasFiltered.length})</h2>
        <select id="projFilterSel" class="form-control" style="max-width:220px;">
          <option value="">Semua Proyek</option>
          ${(d.proyek || []).map((p) => `<option value="${esc(p.idProyek)}" ${state.filterProyek === p.idProyek ? 'selected' : ''}>${esc(p.namaProyek)}</option>`).join('')}
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Proyek</th><th>Tugas</th><th>Penanggung Jawab</th><th>Target</th><th>Progres</th><th>Status</th><th class="no-print">Aksi</th></tr>
          </thead>
          <tbody>
            ${tugasFiltered.length === 0
              ? '<tr><td colspan="7" style="color:var(--text-muted);">Belum ada tugas.</td></tr>'
              : tugasFiltered.map((t) => `
                <tr>
                  <td>${esc(projNameMap[t.idProyek] || t.idProyek)}</td>
                  <td><strong>${esc(t.namaTugas)}</strong></td>
                  <td>${esc(t.namaPj)} <span class="id-pill">${esc(t.penanggungJawab)}</span></td>
                  <td class="tabular">${esc(t.targetSelesai)}</td>
                  <td class="tabular"><strong>${esc(t.progres)}%</strong></td>
                  <td>${statusBadge(t.status)}</td>
                  <td class="no-print"><button type="button" class="btn btn-secondary btn-sm" data-upd-prog="${esc(t.idTugas)}|${esc(t.namaTugas)}|${esc(t.progres)}">Update %</button></td>
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    `);

    document.getElementById('btnRefreshProj').addEventListener('click', () => fetchData(deps, true));
    document.getElementById('btnPrintProj').addEventListener('click', () => window.print());
    document.getElementById('projFilterSel').addEventListener('change', (e) => {
      state.filterProyek = e.target.value;
      render(deps);
    });
    document.getElementById('btnExportProjCsv').addEventListener('click', () => {
      deps.Export.exportCsv(
        ['ID Tugas', 'Proyek', 'Nama Tugas', 'PJ ID', 'PJ Nama', 'Target Selesai', 'Progres %', 'Status'],
        tugasFiltered.map((t) => [t.idTugas, projNameMap[t.idProyek] || t.idProyek, t.namaTugas, t.penanggungJawab, t.namaPj, t.targetSelesai, t.progres, t.status]),
        'Monitoring_Project_Matador.csv'
      );
    });

    document.getElementById('btnAddProyek')?.addEventListener('click', () => showProyekModal(deps, d.karyawan || []));
    document.getElementById('btnAddTugas')?.addEventListener('click', () => showTugasModal(deps, d));
    document.querySelectorAll('[data-upd-prog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idTugas, namaTugas, prog] = btn.getAttribute('data-upd-prog').split('|');
        showProgressModal(deps, idTugas, namaTugas, prog);
      });
    });

    if (!Store.isFresh(cached) || !state.data) fetchData(deps, false);
  }

  function showProyekModal(deps, karyawan) {
    deps.openModal(
      'Tambah Proyek Baru',
      `
      <form id="prjForm">
        <div class="form-group">
          <label class="form-label" for="prjNama">Nama Proyek</label>
          <input type="text" id="prjNama" class="form-control" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="prjPj">Penanggung Jawab</label>
          <select id="prjPj" class="form-control" required>
            ${karyawan.map((k) => `<option value="${esc(k.id)}">${esc(k.id)} — ${esc(k.nama)} (${esc(k.divisi)})</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="prjTarget">Target Selesai</label>
          <input type="date" id="prjTarget" class="form-control" required>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Proyek</button>
      </form>
      `
    );

    document.getElementById('prjForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callProject('saveProyek', {
        namaProyek: document.getElementById('prjNama').value.trim(),
        penanggungJawab: document.getElementById('prjPj').value,
        targetSelesai: document.getElementById('prjTarget').value
      }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  function showTugasModal(deps, d) {
    if ((d.proyek || []).length === 0) return deps.toast('Buat proyek terlebih dahulu.', 'warning');
    deps.openModal(
      'Tambah Tugas Proyek',
      `
      <form id="tskForm">
        <div class="form-group">
          <label class="form-label" for="tskPrj">Proyek</label>
          <select id="tskPrj" class="form-control" required>
            ${d.proyek.map((p) => `<option value="${esc(p.idProyek)}">${esc(p.namaProyek)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tskNama">Nama Tugas</label>
          <input type="text" id="tskNama" class="form-control" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="tskPj">Penanggung Jawab</label>
          <select id="tskPj" class="form-control" required>
            ${(d.karyawan || []).map((k) => `<option value="${esc(k.id)}">${esc(k.id)} — ${esc(k.nama)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tskTarget">Target Selesai</label>
          <input type="date" id="tskTarget" class="form-control" required>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Tugas</button>
      </form>
      `
    );

    document.getElementById('tskForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callProject('saveTugas', {
        idProyek: document.getElementById('tskPrj').value,
        namaTugas: document.getElementById('tskNama').value.trim(),
        penanggungJawab: document.getElementById('tskPj').value,
        targetSelesai: document.getElementById('tskTarget').value
      }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  function showProgressModal(deps, idTugas, namaTugas, currentProg) {
    deps.openModal(
      `Perbarui Progres — ${namaTugas}`,
      `
      <form id="progForm">
        <div class="form-group">
          <label class="form-label" for="progVal">Progres (%) — <span id="progDisplay">${esc(currentProg)}</span>%</label>
          <input type="range" id="progRange" min="0" max="100" step="5" value="${esc(currentProg)}" style="width:100%;">
          <input type="number" id="progVal" class="form-control tabular" min="0" max="100" value="${esc(currentProg)}" style="margin-top:8px;">
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Progres</button>
      </form>
      `
    );
    const range = document.getElementById('progRange');
    const num = document.getElementById('progVal');
    const disp = document.getElementById('progDisplay');
    range.addEventListener('input', () => { num.value = range.value; disp.textContent = range.value; });
    num.addEventListener('input', () => { range.value = num.value; disp.textContent = num.value; });

    document.getElementById('progForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await deps.callProject('updateProgress', { idTugas, progres: Number(num.value) }, { isWrite: true });
      if (res.success) { deps.closeModal(); deps.toast(res.message, 'success'); fetchData(deps, false); }
      else deps.toast(res.message, 'danger');
    });
  }

  async function fetchData(deps, showToast) {
    try {
      const res = await deps.callProject('bootstrap', {});
      if (!res.success) {
        if (showToast) deps.toast(res.message, 'danger');
        return;
      }
      state.data = res.data;
      deps.Store.set('project_bootstrap', res.data);
      if (window.location.hash === '#/project') render(deps);
      if (showToast) deps.toast('Data proyek diperbarui.', 'success');
    } catch (err) {
      if (showToast) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
