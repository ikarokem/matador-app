/**
 * Modul UI Monitoring Project — Matador
 * Alur kerja:
 * 1. Supervisor membuat Proyek (Tanggal Mulai s.d. Tanggal Berakhir).
 * 2. Supervisor / Leader memecah menjadi Tugas beserta Daftar Checklist pekerjaan.
 * 3. Karyawan melaporkan checklist pekerjaannya -> Progres (%) Tugas & Proyek terhitung otomatis.
 */
window.MatadorProject = (() => {
  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const state = {
    userId: '',
    data: null,
    filterProyek: ''
  };

  function statusBadge(s) {
    if (s === 'Selesai') return '<span class="badge badge-success">✓ Selesai</span>';
    if (s === 'Terlambat') return '<span class="badge badge-danger">⚠️ Terlambat</span>';
    if (s === 'Berjalan') return '<span class="badge badge-blue">▶ Berjalan</span>';
    return '<span class="badge badge-neutral">Belum Mulai</span>';
  }

  function resolveKaryawanList(deps, d) {
    if (d && Array.isArray(d.karyawan) && d.karyawan.length > 0) return d.karyawan;
    const karCache = deps.Store.get('karyawan_list');
    if (karCache && karCache.data && Array.isArray(karCache.data.items) && karCache.data.items.length > 0) {
      return karCache.data.items.filter((k) => k.statusAktif === 'Aktif');
    }
    const accCache = deps.Store.get('access_data');
    if (accCache && accCache.data && Array.isArray(accCache.data.karyawan) && accCache.data.karyawan.length > 0) {
      return accCache.data.karyawan.filter((k) => k.statusAktif === 'Aktif');
    }
    const me = deps.Auth.getUser();
    return me && me.id ? [{ id: me.id, nama: me.nama, divisi: me.divisi || '-' }] : [];
  }

  async function render(deps) {
    const { renderShell, Store, Auth, formatTanggalId } = deps;
    const curUserId = (Auth.getUser() || {}).id || '';
    if (state.userId !== curUserId) {
      state.userId = curUserId;
      state.data = null;
      state.filterProyek = '';
    }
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
          <div style="font-size:0.85rem; color:var(--text-muted);">Buat proyek, pecah ke daftar tugas checklist, dan pantau progres otomatis dari laporan karyawan</div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
          ${isSup ? `<button type="button" class="btn btn-primary btn-sm" id="btnAddProyek">+ Proyek</button>` : ''}
          ${canAddTask ? `<button type="button" class="btn btn-secondary btn-sm" id="btnAddTugas">+ Tugas &amp; Checklist</button>` : ''}
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportProjCsv">⬇️ CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnPrintProj">🖨️ PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnRefreshProj">↻</button>
        </div>
      </div>

      <h2 style="font-size:1.02rem; margin-bottom:10px;">Daftar Proyek (${(d.proyek || []).length})</h2>
      <div class="grid-apps" style="margin-bottom:18px;">
        ${(d.proyek || []).length === 0
          ? '<div class="card"><p style="margin:0; color:var(--text-muted);">Belum ada proyek.</p></div>'
          : d.proyek.map((p) => {
            const periodeLabel = p.tanggalMulai
              ? `${formatTanggalId(p.tanggalMulai)} s.d. ${formatTanggalId(p.targetSelesai)}`
              : `Target: ${formatTanggalId(p.targetSelesai)}`;
            const chkSummary = (p.totalChecklist || 0) > 0
              ? ` · ☑️ ${esc(p.doneChecklist || 0)}/${esc(p.totalChecklist)} checklist`
              : '';
            const isActiveFilter = state.filterProyek === p.idProyek;
            return `
              <div class="card" style="${isActiveFilter ? 'border-color:var(--blue-primary); box-shadow:0 0 0 2px rgba(37,99,235,0.14);' : ''}">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                  <div>
                    <h3 style="font-size:1rem;">${esc(p.namaProyek)}</h3>
                    <div style="font-size:0.8rem; color:var(--text-muted);">PJ: ${esc(p.namaPj)}</div>
                    <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;" class="tabular">${periodeLabel}</div>
                  </div>
                  ${statusBadge(p.status)}
                </div>
                <div style="margin:10px 0 8px;">
                  <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:4px;">
                    <span>Progres (${esc(p.jumlahTugas)} tugas${chkSummary})</span>
                    <strong class="tabular">${esc(p.progres)}%</strong>
                  </div>
                  <div style="height:8px; background:var(--bg-subtle); border-radius:999px; overflow:hidden;">
                    <div style="height:100%; width:${esc(p.progres)}%; background:${p.status === 'Terlambat' ? 'var(--danger)' : p.status === 'Selesai' ? 'var(--success)' : 'var(--blue-primary)'};"></div>
                  </div>
                </div>
                <div class="no-print" style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
                  <button type="button" class="btn btn-secondary btn-sm" data-filter-proyek="${esc(p.idProyek)}">${isActiveFilter ? 'Tampilkan Semua' : 'Lihat Tugas'}</button>
                  ${isSup ? `
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-proyek="${esc(p.idProyek)}">✏️ Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-proyek="${esc(p.idProyek)}">🗑️</button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
      </div>

      <div class="toolbar no-print">
        <h2 style="font-size:1.02rem; margin-right:auto;">Daftar Tugas &amp; Checklist (${tugasFiltered.length})</h2>
        <select id="projFilterSel" class="form-control" style="max-width:220px;">
          <option value="">Semua Proyek</option>
          ${(d.proyek || []).map((p) => `<option value="${esc(p.idProyek)}" ${state.filterProyek === p.idProyek ? 'selected' : ''}>${esc(p.namaProyek)}</option>`).join('')}
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Proyek</th><th>Tugas &amp; Checklist</th><th>Penanggung Jawab</th><th>Target</th><th>Progres</th><th>Status</th><th class="no-print">Aksi</th></tr>
          </thead>
          <tbody>
            ${tugasFiltered.length === 0
              ? '<tr><td colspan="7" style="color:var(--text-muted);">Belum ada tugas.</td></tr>'
              : tugasFiltered.map((t) => {
                const chkBadge = (t.checklistTotal || 0) > 0
                  ? `<div style="font-size:0.76rem; color:var(--text-muted); margin-top:2px;">☑️ ${esc(t.checklistDone || 0)}/${esc(t.checklistTotal)} item selesai</div>`
                  : `<div style="font-size:0.76rem; color:var(--text-muted); margin-top:2px;">☑️ Checklist tunggal</div>`;
                return `
                  <tr>
                    <td>${esc(projNameMap[t.idProyek] || t.idProyek)}</td>
                    <td>
                      <strong>${esc(t.namaTugas)}</strong>
                      ${chkBadge}
                    </td>
                    <td>${esc(t.namaPj)} <span class="id-pill">${esc(t.penanggungJawab)}</span></td>
                    <td class="tabular" style="white-space:nowrap;">${formatTanggalId(t.targetSelesai)}</td>
                    <td class="tabular"><strong>${esc(t.progres)}%</strong></td>
                    <td>${statusBadge(t.status)}</td>
                    <td class="no-print" style="white-space:nowrap;">
                      <button type="button" class="btn btn-primary btn-sm" data-chk-tugas="${esc(t.idTugas)}">☑️ Lapor Checklist</button>
                      ${canAddTask ? `
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-tugas="${esc(t.idTugas)}" title="Edit tugas & daftar checklist">✏️</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-tugas="${esc(t.idTugas)}" title="Hapus tugas">🗑️</button>
                      ` : ''}
                    </td>
                  </tr>
                `;
              }).join('')}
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
        ['ID Tugas', 'Proyek', 'Nama Tugas', 'Checklist Selesai', 'Checklist Total', 'PJ ID', 'PJ Nama', 'Target Selesai', 'Progres %', 'Status'],
        tugasFiltered.map((t) => [
          t.idTugas,
          projNameMap[t.idProyek] || t.idProyek,
          t.namaTugas,
          t.checklistDone || 0,
          t.checklistTotal || 0,
          t.penanggungJawab,
          t.namaPj,
          formatTanggalId(t.targetSelesai),
          t.progres,
          t.status
        ]),
        'Monitoring_Project_Matador.csv'
      );
    });

    document.querySelectorAll('[data-filter-proyek]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-filter-proyek');
        state.filterProyek = state.filterProyek === pid ? '' : pid;
        render(deps);
      });
    });

    document.getElementById('btnAddProyek')?.addEventListener('click', async () => {
      if (!state.data || !Array.isArray(state.data.karyawan) || state.data.karyawan.length === 0) {
        await fetchData(deps, false, true);
      }
      showProyekModal(deps, resolveKaryawanList(deps, state.data || d), null);
    });

    document.querySelectorAll('[data-edit-proyek]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.getAttribute('data-edit-proyek');
        const proj = ((state.data || d).proyek || []).find((x) => x.idProyek === pid);
        if (!proj) return;
        if (!state.data || !Array.isArray(state.data.karyawan) || state.data.karyawan.length === 0) {
          await fetchData(deps, false, true);
        }
        showProyekModal(deps, resolveKaryawanList(deps, state.data || d), proj);
      });
    });

    document.querySelectorAll('[data-del-proyek]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.getAttribute('data-del-proyek');
        const proj = ((state.data || d).proyek || []).find((x) => x.idProyek === pid);
        if (!confirm(`Hapus proyek "${proj ? proj.namaProyek : pid}" beserta seluruh tugas dan checklist-nya?`)) return;
        const res = await deps.callProject('deleteProyek', { idProyek: pid }, { isWrite: true });
        if (res.success) {
          if (state.filterProyek === pid) state.filterProyek = '';
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      });
    });

    document.getElementById('btnAddTugas')?.addEventListener('click', async () => {
      if (!state.data || !Array.isArray(state.data.karyawan) || state.data.karyawan.length === 0) {
        await fetchData(deps, false, true);
      }
      const cur = state.data || d;
      showTugasModal(deps, { ...cur, karyawan: resolveKaryawanList(deps, cur) }, null);
    });

    document.querySelectorAll('[data-edit-tugas]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-edit-tugas');
        const cur = state.data || d;
        const t = (cur.tugas || []).find((x) => x.idTugas === tid);
        if (!t) return;
        if (!state.data || !Array.isArray(state.data.karyawan) || state.data.karyawan.length === 0) {
          await fetchData(deps, false, true);
        }
        const latest = state.data || cur;
        showTugasModal(deps, { ...latest, karyawan: resolveKaryawanList(deps, latest) }, t);
      });
    });

    document.querySelectorAll('[data-del-tugas]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-del-tugas');
        const t = ((state.data || d).tugas || []).find((x) => x.idTugas === tid);
        if (!confirm(`Hapus tugas "${t ? t.namaTugas : tid}" beserta daftar checklist-nya?`)) return;
        const res = await deps.callProject('deleteTugas', { idTugas: tid }, { isWrite: true });
        if (res.success) {
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      });
    });

    document.querySelectorAll('[data-chk-tugas]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.getAttribute('data-chk-tugas');
        const cur = state.data || d;
        const t = (cur.tugas || []).find((x) => x.idTugas === tid);
        if (t) showChecklistReportModal(deps, t, projNameMap[t.idProyek] || t.idProyek);
      });
    });

    if (!Store.isFresh(cached) || !state.data) fetchData(deps, false, !state.data);
  }

  function showProyekModal(deps, karyawan, existing) {
    const today = new Date().toISOString().slice(0, 10);
    const hasList = karyawan && karyawan.length > 0;
    const isEdit = Boolean(existing);
    deps.openModal(
      isEdit ? 'Edit Proyek' : 'Tambah Proyek Baru',
      `
      <form id="prjForm">
        <div class="form-group">
          <label class="form-label" for="prjNama">Nama Proyek</label>
          <input type="text" id="prjNama" class="form-control" required value="${esc(existing ? existing.namaProyek : '')}" placeholder="Contoh: Renovasi Area Bar">
        </div>
        <div class="form-group">
          <label class="form-label" for="prjPj">Penanggung Jawab</label>
          ${hasList ? `
            <select id="prjPj" class="form-control" required>
              ${karyawan.map((k) => `<option value="${esc(k.id)}" ${existing && existing.penanggungJawab === k.id ? 'selected' : ''}>${esc(k.id)} — ${esc(k.nama)} (${esc(k.divisi || '-')})</option>`).join('')}
            </select>
          ` : `
            <input type="text" id="prjPj" class="form-control tabular" maxlength="8" required value="${esc(existing ? existing.penanggungJawab : '')}" placeholder="Masukkan ID Karyawan 8 digit (contoh: 00000001)">
            <div class="form-hint">Daftar karyawan belum termuat — ketik ID 8 digit atau klik Segarkan terlebih dahulu.</div>
          `}
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="prjMulai">Tanggal Mulai</label>
            <input type="date" id="prjMulai" class="form-control" value="${esc((existing && existing.tanggalMulai) || today)}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="prjTarget">Tanggal Berakhir</label>
            <input type="date" id="prjTarget" class="form-control" value="${esc((existing && existing.targetSelesai) || today)}" required>
          </div>
        </div>
        <button type="submit" class="btn btn-primary" id="btnSaveProyek" style="width:100%;">Simpan Proyek</button>
      </form>
      `
    );

    document.getElementById('prjForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tanggalMulai = document.getElementById('prjMulai').value;
      const targetSelesai = document.getElementById('prjTarget').value;
      if (tanggalMulai > targetSelesai) {
        deps.toast('Tanggal Mulai tidak boleh melebihi Tanggal Berakhir.', 'warning');
        return;
      }
      const btn = document.getElementById('btnSaveProyek');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const res = await deps.callProject('saveProyek', {
          idProyek: existing ? existing.idProyek : undefined,
          namaProyek: document.getElementById('prjNama').value.trim(),
          penanggungJawab: document.getElementById('prjPj').value.trim(),
          tanggalMulai,
          targetSelesai
        }, { isWrite: true });
        if (res.success) {
          deps.closeModal();
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Simpan Proyek';
      }
    });
  }

  function showTugasModal(deps, d, existing) {
    if ((d.proyek || []).length === 0) return deps.toast('Buat proyek terlebih dahulu.', 'warning');
    const today = new Date().toISOString().slice(0, 10);
    const karyawan = d.karyawan || [];
    const isEdit = Boolean(existing);
    const initChecklist = (existing && Array.isArray(existing.checklist) && existing.checklist.length > 0)
      ? existing.checklist.map((c) => ({ idItem: c.idItem, judul: c.judul, selesai: Boolean(c.selesai) }))
      : [{ idItem: '', judul: '', selesai: false }];

    deps.openModal(
      isEdit ? 'Edit Tugas & Daftar Checklist' : 'Tambah Tugas & Daftar Checklist',
      `
      <form id="tskForm">
        <div class="form-group">
          <label class="form-label" for="tskPrj">Proyek</label>
          <select id="tskPrj" class="form-control" required>
            ${d.proyek.map((p) => `<option value="${esc(p.idProyek)}" ${(existing ? existing.idProyek === p.idProyek : state.filterProyek === p.idProyek) ? 'selected' : ''}>${esc(p.namaProyek)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tskNama">Nama Tugas</label>
          <input type="text" id="tskNama" class="form-control" required value="${esc(existing ? existing.namaTugas : '')}" placeholder="Contoh: Pemasangan Lampu & Kabel Area Bar">
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="tskPj">Penanggung Jawab</label>
            ${karyawan.length > 0 ? `
              <select id="tskPj" class="form-control" required>
                ${karyawan.map((k) => `<option value="${esc(k.id)}" ${existing && existing.penanggungJawab === k.id ? 'selected' : ''}>${esc(k.id)} — ${esc(k.nama)}</option>`).join('')}
              </select>
            ` : `
              <input type="text" id="tskPj" class="form-control tabular" maxlength="8" required value="${esc(existing ? existing.penanggungJawab : '')}" placeholder="ID Karyawan 8 digit">
            `}
          </div>
          <div class="form-group">
            <label class="form-label" for="tskTarget">Target Selesai</label>
            <input type="date" id="tskTarget" class="form-control" value="${esc((existing && existing.targetSelesai) || today)}" required>
          </div>
        </div>

        <div class="form-group">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <label class="form-label" style="margin:0;">Daftar Checklist Pekerjaan</label>
            <button type="button" class="btn btn-secondary btn-sm" id="btnAddChkRow">+ Tambah Checklist</button>
          </div>
          <div id="chkBuilderList" style="display:grid; gap:6px;"></div>
          <div class="form-hint">Karyawan tinggal mencentang daftar ini dan progres (%) akan terhitung otomatis. Kosongkan jika hanya butuh checklist tunggal (Selesai / Belum).</div>
        </div>

        <button type="submit" class="btn btn-primary" id="btnSaveTugas" style="width:100%;">Simpan Tugas</button>
      </form>
      `
    );

    const listEl = document.getElementById('chkBuilderList');
    let rows = initChecklist.slice();

    function renderChecklistRows() {
      listEl.innerHTML = rows.map((row, idx) => `
        <div style="display:flex; gap:6px; align-items:center;">
          <span class="tabular" style="font-size:0.82rem; color:var(--text-muted); min-width:20px;">${idx + 1}.</span>
          <input type="text" class="form-control" data-chk-judul="${idx}" value="${esc(row.judul)}" placeholder="Langkah pekerjaan (contoh: Cek stok bahan)">
          <button type="button" class="btn btn-secondary btn-sm" data-chk-del="${idx}" title="Hapus baris">✕</button>
        </div>
      `).join('');

      listEl.querySelectorAll('[data-chk-judul]').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          const i = Number(e.target.getAttribute('data-chk-judul'));
          if (rows[i]) rows[i].judul = e.target.value;
        });
      });
      listEl.querySelectorAll('[data-chk-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-chk-del'));
          rows.splice(i, 1);
          if (rows.length === 0) rows.push({ idItem: '', judul: '', selesai: false });
          renderChecklistRows();
        });
      });
    }

    renderChecklistRows();

    document.getElementById('btnAddChkRow').addEventListener('click', () => {
      rows.push({ idItem: '', judul: '', selesai: false });
      renderChecklistRows();
      const inputs = listEl.querySelectorAll('[data-chk-judul]');
      inputs[inputs.length - 1]?.focus();
    });

    document.getElementById('tskForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const checklistItems = rows
        .map((r) => ({ idItem: r.idItem || '', judul: String(r.judul || '').trim(), selesai: Boolean(r.selesai) }))
        .filter((r) => Boolean(r.judul));

      const btn = document.getElementById('btnSaveTugas');
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
      try {
        const res = await deps.callProject('saveTugas', {
          idTugas: existing ? existing.idTugas : undefined,
          idProyek: document.getElementById('tskPrj').value,
          namaTugas: document.getElementById('tskNama').value.trim(),
          penanggungJawab: document.getElementById('tskPj').value.trim(),
          targetSelesai: document.getElementById('tskTarget').value,
          checklistItems
        }, { isWrite: true });
        if (res.success) {
          deps.closeModal();
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Simpan Tugas';
      }
    });
  }

  function showChecklistReportModal(deps, t, namaProyek) {
    const items = Array.isArray(t.checklist) ? t.checklist.map((c) => ({ ...c })) : [];
    const hasSubItems = items.length > 0;
    let markDone = Number(t.progres || 0) >= 100;

    function calcLivePct() {
      if (!hasSubItems) return markDone ? 100 : 0;
      const done = items.filter((x) => x.selesai).length;
      return Math.round((done / items.length) * 100);
    }

    deps.openModal(
      `Laporan Checklist — ${t.namaTugas}`,
      `
      <div class="card" style="background:var(--bg-subtle); margin-bottom:12px;">
        <div style="font-size:0.84rem; color:var(--text-muted); margin-bottom:6px;">
          Proyek: <strong>${esc(namaProyek)}</strong> · PJ: <strong>${esc(t.namaPj)}</strong> · Target: <span class="tabular">${deps.formatTanggalId(t.targetSelesai)}</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:0.86rem; margin-bottom:4px;">
          <span>Progres Otomatis</span>
          <strong class="tabular" id="chkLivePctText">${esc(calcLivePct())}%</strong>
        </div>
        <div style="height:8px; background:var(--border-color); border-radius:999px; overflow:hidden;">
          <div id="chkLiveBar" style="height:100%; width:${esc(calcLivePct())}%; background:var(--blue-primary); transition:width 0.15s ease;"></div>
        </div>
      </div>

      <form id="chkReportForm">
        ${hasSubItems ? `
          <div style="display:grid; gap:8px; max-height:360px; overflow:auto; margin-bottom:12px;">
            ${items.map((item, idx) => `
              <div style="padding:10px 12px; border:1px solid var(--border-color); border-radius:10px; background:var(--bg-card);">
                <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer; font-weight:600;">
                  <input type="checkbox" data-chk-toggle="${idx}" ${item.selesai ? 'checked' : ''} style="margin-top:3px; width:18px; height:18px;">
                  <span>${esc(item.judul)}</span>
                </label>
                <input type="text" class="form-control" data-chk-note="${idx}" value="${esc(item.catatan || '')}" placeholder="Catatan singkat (opsional)..." style="margin-top:8px; font-size:0.84rem; padding:6px 10px;">
                ${item.waktuUpdate ? `<div style="font-size:0.74rem; color:var(--text-muted); margin-top:4px;">Terakhir diupdate oleh ${esc(item.namaUpdater || item.diupdateOleh || '-')} (${esc(item.waktuUpdate)})</div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : `
          <div style="padding:14px; border:1px solid var(--border-color); border-radius:10px; margin-bottom:12px;">
            <label style="display:flex; align-items:center; gap:10px; cursor:pointer; font-weight:600;">
              <input type="checkbox" id="chkSingleDone" ${markDone ? 'checked' : ''} style="width:18px; height:18px;">
              <span>Tandai tugas ini sudah selesai (100%)</span>
            </label>
            <div class="form-hint" style="margin-top:6px;">Tugas ini belum memiliki sub-item checklist. Centang kotak di atas jika sudah selesai, atau Supervisor/Leader bisa menambahkan rincian checklist lewat tombol Edit (✏️).</div>
          </div>
        `}
        <button type="submit" class="btn btn-primary" id="btnSubmitChecklist" style="width:100%;">Simpan Laporan Checklist</button>
      </form>
      `
    );

    function refreshLiveBar() {
      const pct = calcLivePct();
      const txt = document.getElementById('chkLivePctText');
      const bar = document.getElementById('chkLiveBar');
      if (txt) txt.textContent = `${pct}%`;
      if (bar) bar.style.width = `${pct}%`;
    }

    document.querySelectorAll('[data-chk-toggle]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const i = Number(e.target.getAttribute('data-chk-toggle'));
        if (items[i]) items[i].selesai = e.target.checked;
        refreshLiveBar();
      });
    });

    document.querySelectorAll('[data-chk-note]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = Number(e.target.getAttribute('data-chk-note'));
        if (items[i]) items[i].catatan = e.target.value;
      });
    });

    document.getElementById('chkSingleDone')?.addEventListener('change', (e) => {
      markDone = e.target.checked;
      refreshLiveBar();
    });

    document.getElementById('chkReportForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSubmitChecklist');
      btn.disabled = true;
      btn.textContent = 'Menyimpan laporan...';
      try {
        const payload = hasSubItems
          ? {
              idTugas: t.idTugas,
              items: items.map((it) => ({
                idItem: it.idItem,
                selesai: Boolean(it.selesai),
                catatan: String(it.catatan || '').trim()
              }))
            }
          : { idTugas: t.idTugas, markDone: Boolean(markDone) };

        const res = await deps.callProject('saveChecklistProgress', payload, { isWrite: true });
        if (res.success) {
          deps.closeModal();
          deps.toast(res.message, 'success');
          fetchData(deps, false);
        } else {
          deps.toast(res.message, 'danger');
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'Simpan Laporan Checklist';
      }
    });
  }

  async function fetchData(deps, showToast, showError) {
    try {
      const res = await deps.callProject('bootstrap', {});
      if (!res.success) {
        if (showToast || showError) deps.toast(res.message, 'danger');
        return;
      }
      state.data = res.data;
      deps.Store.set('project_bootstrap', res.data);
      if (window.location.hash === '#/project') render(deps);
      if (showToast) deps.toast('Data proyek diperbarui.', 'success');
    } catch (err) {
      if (showToast || showError) deps.toast(err.message, 'danger');
    }
  }

  return { render };
})();
