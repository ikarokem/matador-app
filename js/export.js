/**
 * Utilitas Impor & Ekspor Excel (.xlsx) / CSV / PDF
 * Menjamin kolom ID Karyawan & ID Leader bertipe TEKS ('@')
 * agar angka nol di depan tidak hilang dan LOOKUP Excel tetap akurat.
 */
window.MatadorExport = (() => {
  const XLSX_CDN = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  const JSZIP_CDN = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
  let _xlsxLoading = null;
  let _jszipLoading = null;

  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (_xlsxLoading) return _xlsxLoading;
    _xlsxLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = XLSX_CDN;
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => reject(new Error('Gagal memuat modul Excel. Gunakan format CSV atau periksa internet.'));
      document.head.appendChild(s);
    });
    return _xlsxLoading;
  }

  function loadJsZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (_jszipLoading) return _jszipLoading;
    _jszipLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = JSZIP_CDN;
      s.onload = () => resolve(window.JSZip);
      s.onerror = () => reject(new Error('Gagal memuat JSZip.'));
      document.head.appendChild(s);
    });
    return _jszipLoading;
  }

  async function exportKaryawanXlsx(rows, filename = 'Data_Karyawan_Matador.xlsx') {
    const XLSX = await loadXlsx();
    const headers = ['ID', 'Nama', 'Jabatan', 'Divisi', 'Jenis Kelamin', 'Tanggal Lahir', 'ID Leader', 'No. HP', 'No. Darurat', 'Status Aktif', 'Tanggal Masuk'];
    const aoa = [headers];
    rows.forEach((r) => {
      aoa.push([
        String(r.id || ''),
        String(r.nama || ''),
        String(r.jabatan || ''),
        String(r.divisi || ''),
        String(r.jenisKelamin || ''),
        String(r.tanggalLahir || ''),
        String(r.idLeader || ''),
        String(r.noHp || ''),
        String(r.noDarurat || ''),
        String(r.statusAktif || ''),
        String(r.tanggalMasuk || '')
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Paksa kolom ID (0), ID Leader (6), No. HP (7), No. Darurat (8) bertipe teks '@'
    const textCols = [0, 6, 7, 8];
    for (let r = 0; r < aoa.length; r++) {
      textCols.forEach((c) => {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (ws[addr]) {
          ws[addr].t = 's';
          ws[addr].v = String(aoa[r][c]);
          ws[addr].z = '@';
        }
      });
    }
    ws['!cols'] = [
      { wch: 12 }, { wch: 24 }, { wch: 18 }, { wch: 16 },
      { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 16 },
      { wch: 16 }, { wch: 12 }, { wch: 14 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Karyawan');
    XLSX.writeFile(wb, filename);
  }

  function exportCsv(headers, rows, filename) {
    const escapeCsv = (val) => {
      const s = String(val === undefined || val === null ? '' : val);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headers.map(escapeCsv).join(',')];
    rows.forEach((r) => lines.push(r.map(escapeCsv).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadImportTemplate() {
    const sample = [
      {
        id: '00000101',
        nama: 'Budi Santoso',
        jabatan: 'Barista',
        divisi: 'Operasional',
        jenisKelamin: 'Laki-laki',
        tanggalLahir: '1994-05-15',
        idLeader: '00000001',
        noHp: '081234567890',
        noDarurat: '081987654321',
        statusAktif: 'Aktif',
        tanggalMasuk: '2026-12-01'
      }
    ];
    try {
      await exportKaryawanXlsx(sample, 'Template_Impor_Karyawan_Matador.xlsx');
    } catch (e) {
      exportCsv(
        ['ID', 'Nama', 'Jabatan', 'Divisi', 'Jenis Kelamin', 'Tanggal Lahir', 'ID Leader', 'No. HP', 'No. Darurat', 'Status Aktif', 'Tanggal Masuk'],
        [['00000101', 'Budi Santoso', 'Barista', 'Operasional', 'Laki-laki', '1994-05-15', '00000001', '081234567890', '081987654321', 'Aktif', '2026-12-01']],
        'Template_Impor_Karyawan_Matador.csv'
      );
    }
  }

  function parseCsvText(text) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim() !== '');
    if (lines.length < 2) return [];
    const parseLine = (line) => {
      const res = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"'; i++;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          res.push(cur.trim()); cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };
    const headers = parseLine(lines[0]);
    return lines.slice(1).map((line) => {
      const vals = parseLine(line);
      const obj = {};
      headers.forEach((h, i) => { obj[h] = vals[i] !== undefined ? vals[i] : ''; });
      return obj;
    });
  }

  async function parseImportFile(file) {
    const name = file.name.toLowerCase();
    let rawObjects = [];

    if (name.endsWith('.csv')) {
      const text = await file.text();
      rawObjects = parseCsvText(text);
    } else {
      const XLSX = await loadXlsx();
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', raw: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      rawObjects = XLSX.utils.sheet_to_json(ws, { raw: false, defval: '' });
    }

    const pick = (obj, keys) => {
      const foundKey = Object.keys(obj).find((k) => keys.includes(k.trim().toLowerCase()));
      return foundKey ? String(obj[foundKey] || '').trim() : '';
    };

    return rawObjects.map((row) => ({
      id: pick(row, ['id', 'id karyawan', 'id_karyawan']),
      nama: pick(row, ['nama', 'nama lengkap']),
      jabatan: pick(row, ['jabatan']),
      divisi: pick(row, ['divisi', 'tim']),
      jenisKelamin: pick(row, ['jenis kelamin', 'jenis_kelamin', 'gender', 'kelamin']),
      tanggalLahir: pick(row, ['tanggal lahir', 'tgl lahir', 'tanggal_lahir', 'tgl_lahir']),
      idLeader: pick(row, ['id leader', 'id_leader', 'leader']),
      noHp: pick(row, ['no. hp', 'no hp', 'hp', 'telepon']),
      noDarurat: pick(row, ['no. darurat', 'no darurat', 'no_darurat', 'kontak darurat', 'telepon darurat']),
      statusAktif: pick(row, ['status aktif', 'status']) || 'Aktif',
      tanggalMasuk: pick(row, ['tanggal masuk', 'tgl masuk', 'tanggal_masuk'])
    }));
  }

  function xmlEsc(val) {
    return String(val === undefined || val === null ? '' : val)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  async function exportRekapCutiXlsx(rows, filename = 'Rekap_Cuti_Matador.xlsx', opts = {}) {
    const companyUpper = String(opts.companyName || '').trim().toUpperCase();
    const titleText = companyUpper ? `REKAP ABSEN KARYAWAN ${companyUpper}` : 'REKAP ABSEN KARYAWAN';
    const now = new Date();
    const defYr = (now.getMonth() + 1 >= 6) ? now.getFullYear() : now.getFullYear() - 1;
    const yrStart = Number(opts.tahun || defYr);
    const periodeLabel = opts.periodeLabel || (opts.bulan ? `Periode Bulan: ${opts.bulan}` : `Periode Tahunan: Jun ${yrStart} - Mei ${yrStart + 1}`);
    const sortedRows = (rows || []).slice().sort((a, b) =>
      String(a.nama || '').localeCompare(String(b.nama || ''), 'id', { sensitivity: 'base' }) ||
      String(a.id || '').localeCompare(String(b.id || ''))
    );

    const namaBulanDefault = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    let trendRows = Array.isArray(opts.monthlyTrend) && opts.monthlyTrend.length > 0 ? opts.monthlyTrend : null;
    if (!trendRows) {
      trendRows = [];
      const nowYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const periodEndYm = `${yrStart + 1}-05`;
      const endYm = nowYm > periodEndYm ? periodEndYm : nowYm;
      let curY = yrStart;
      let curM = 6;
      for (let i = 0; i < 12; i++) {
        const ym = `${curY}-${String(curM).padStart(2, '0')}`;
        if (ym > endYm && i > 0) break;
        trendRows.push({ bulan: ym, label: namaBulanDefault[curM - 1], cuti: 0, sakit: 0, khusus: 0, ijin: 0 });
        curM++;
        if (curM > 12) { curM = 1; curY++; }
      }
    }
    const firstLbl = String((trendRows[0] && trendRows[0].label) || 'Jun').toUpperCase();
    const lastLbl = String((trendRows[trendRows.length - 1] && trendRows[trendRows.length - 1].label) || 'Mei').toUpperCase();
    const trendRangeLabel = trendRows.length > 1 ? `${firstLbl} - ${lastLbl} (${trendRows.length} BULAN)` : firstLbl;

    try {
      const JSZip = await loadJsZip();
      const zip = new JSZip();

      const startDataRow = 25;
      const lastDataRow = startDataRow + Math.max(1, sortedRows.length) - 1;

      const inlineCell = (ref, styleIdx, text) =>
        `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t>${xmlEsc(text)}</t></is></c>`;
      const numCell = (ref, styleIdx, val) =>
        `<c r="${ref}" s="${styleIdx}"><v>${Number(val || 0)}</v></c>`;
      const formulaCell = (ref, styleIdx, formula, val) =>
        `<c r="${ref}" s="${styleIdx}"><f>${xmlEsc(formula)}</f><v>${Number(val || 0)}</v></c>`;

      // =====================================================================
      // SHEET 1: RekapCuti (persis format contoh: A1:K1 judul, kiri tabel bulanan, kanan grafik 6 bulan, baris 24+ tabel karyawan)
      // =====================================================================
      const rowXmls = [];
      const r1Cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
      rowXmls.push(`<row r="1" ht="30" customHeight="1">${r1Cols.map((c, idx) =>
        idx === 0 ? inlineCell('A1', 1, titleText) : `<c r="${c}1" s="1"/>`
      ).join('')}</row>`);
      rowXmls.push(`<row r="23" ht="18" customHeight="1">${inlineCell('A23', 18, periodeLabel)}</row>`);

      // Baris 24: Header Tabel Utama A24:K24
      rowXmls.push(
        `<row r="24" ht="24" customHeight="1">` +
        inlineCell('A24', 2, 'NO') +
        inlineCell('B24', 2, 'NOPEG') +
        inlineCell('C24', 2, 'NAMA KARYAWAN') +
        inlineCell('D24', 2, 'JABATAN') +
        inlineCell('E24', 2, 'HAK CUTI') +
        inlineCell('F24', 3, 'C') +
        inlineCell('G24', 4, 'S') +
        inlineCell('H24', 5, 'K') +
        inlineCell('I24', 6, 'I') +
        inlineCell('J24', 2, 'SISA CUTI') +
        inlineCell('K24', 2, 'SISA %') +
        `</row>`
      );

      // Baris 25..N: Data Karyawan
      sortedRows.forEach((r, idx) => {
        const rowNum = startDataRow + idx;
        const jatah = Number(r.jatah ?? 12);
        const hariC = Number(r.hariCuti || 0);
        const hariS = Number(r.hariSakit || 0);
        const hariK = Number(r.hariKhusus || 0);
        const hariI = Number(r.hariIjin || 0);
        const hasSisa = r.sisa !== undefined && r.sisa !== null && r.sisa !== '';
        const sisaVal = hasSisa ? Number(r.sisa) : (jatah - hariC);
        const sisaPct = jatah > 0 ? sisaVal / jatah : 0;
        const sisaCellXml = (!opts.bulan && sisaVal === (jatah - hariC))
          ? formulaCell(`J${rowNum}`, 7, `IFERROR((E${rowNum}-F${rowNum}),E${rowNum})`, sisaVal)
          : numCell(`J${rowNum}`, 7, sisaVal);

        rowXmls.push(
          `<row r="${rowNum}" ht="19" customHeight="1">` +
          formulaCell(`A${rowNum}`, 7, `ROW()-24`, idx + 1) +
          inlineCell(`B${rowNum}`, 8, String(r.id || '')) +
          inlineCell(`C${rowNum}`, 9, String(r.nama || '').toUpperCase()) +
          inlineCell(`D${rowNum}`, 9, String(r.jabatan || '-')) +
          numCell(`E${rowNum}`, 7, jatah) +
          numCell(`F${rowNum}`, hariC > 0 ? 19 : 10, hariC) +
          numCell(`G${rowNum}`, hariS > 0 ? 20 : 10, hariS) +
          numCell(`H${rowNum}`, hariK > 0 ? 21 : 10, hariK) +
          numCell(`I${rowNum}`, hariI > 0 ? 22 : 10, hariI) +
          sisaCellXml +
          formulaCell(`K${rowNum}`, 11, `IFERROR(J${rowNum}/E${rowNum},0)`, sisaPct) +
          `</row>`
        );
      });

      const sheet1Xml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>` +
        `<sheetFormatPr defaultRowHeight="18"/>` +
        `<cols>` +
        `<col min="1" max="1" width="6" customWidth="1"/>` +
        `<col min="2" max="2" width="13" customWidth="1"/>` +
        `<col min="3" max="3" width="32" customWidth="1"/>` +
        `<col min="4" max="4" width="23" customWidth="1"/>` +
        `<col min="5" max="5" width="11" customWidth="1"/>` +
        `<col min="6" max="6" width="8" customWidth="1"/>` +
        `<col min="7" max="7" width="8" customWidth="1"/>` +
        `<col min="8" max="8" width="8" customWidth="1"/>` +
        `<col min="9" max="9" width="8" customWidth="1"/>` +
        `<col min="10" max="10" width="12" customWidth="1"/>` +
        `<col min="11" max="11" width="10" customWidth="1"/>` +
        `</cols>` +
        `<sheetData>${rowXmls.join('')}</sheetData>` +
        `<autoFilter ref="A24:K${lastDataRow}"/>` +
        `<mergeCells count="1"><mergeCell ref="A1:K1"/></mergeCells>` +
        `<drawing r:id="rId1"/>` +
        `</worksheet>`;

      // =====================================================================
      // SHEET 2: RekapBulanan (Tabel Rekap 6 Bulan yang menjadi sumber Grafik Tren)
      // =====================================================================
      const tStartRow = 3;
      const tLastRow = tStartRow + trendRows.length - 1;
      const tTotalRow = tLastRow + 1;
      const sumC = trendRows.reduce((s, t) => s + Number(t.cuti || 0), 0);
      const sumS = trendRows.reduce((s, t) => s + Number(t.sakit || 0), 0);
      const sumK = trendRows.reduce((s, t) => s + Number(t.khusus || 0), 0);
      const sumI = trendRows.reduce((s, t) => s + Number(t.ijin || 0), 0);
      const sumAll = sumC + sumS + sumK + sumI;

      const s2Rows = [];
      s2Rows.push(`<row r="1" ht="28" customHeight="1">${['A', 'B', 'C', 'D', 'E', 'F'].map((c, idx) =>
        idx === 0 ? inlineCell('A1', 1, `REKAP BULANAN TREN HARI ABSENSI (${trendRangeLabel})`) : `<c r="${c}1" s="1"/>`
      ).join('')}</row>`);
      s2Rows.push(
        `<row r="2" ht="22" customHeight="1">` +
        inlineCell('A2', 2, 'BULAN') +
        inlineCell('B2', 3, 'CUTI') +
        inlineCell('C2', 4, 'SAKIT') +
        inlineCell('D2', 5, 'KHUSUS') +
        inlineCell('E2', 6, 'IJIN') +
        inlineCell('F2', 2, 'TOTAL') +
        `</row>`
      );
      trendRows.forEach((t, idx) => {
        const rn = tStartRow + idx;
        const vc = Number(t.cuti || 0);
        const vs = Number(t.sakit || 0);
        const vk = Number(t.khusus || 0);
        const vi = Number(t.ijin || 0);
        s2Rows.push(
          `<row r="${rn}" ht="20" customHeight="1">` +
          inlineCell(`A${rn}`, 8, String(t.label || '')) +
          numCell(`B${rn}`, vc > 0 ? 19 : 10, vc) +
          numCell(`C${rn}`, vs > 0 ? 20 : 10, vs) +
          numCell(`D${rn}`, vk > 0 ? 21 : 10, vk) +
          numCell(`E${rn}`, vi > 0 ? 22 : 10, vi) +
          formulaCell(`F${rn}`, 12, `SUM(B${rn}:E${rn})`, vc + vs + vk + vi) +
          `</row>`
        );
      });
      s2Rows.push(
        `<row r="${tTotalRow}" ht="21" customHeight="1">` +
        inlineCell(`A${tTotalRow}`, 12, 'TOTAL') +
        formulaCell(`B${tTotalRow}`, 12, `SUM(B${tStartRow}:B${tLastRow})`, sumC) +
        formulaCell(`C${tTotalRow}`, 12, `SUM(C${tStartRow}:C${tLastRow})`, sumS) +
        formulaCell(`D${tTotalRow}`, 12, `SUM(D${tStartRow}:D${tLastRow})`, sumK) +
        formulaCell(`E${tTotalRow}`, 12, `SUM(E${tStartRow}:E${tLastRow})`, sumI) +
        formulaCell(`F${tTotalRow}`, 12, `SUM(F${tStartRow}:F${tLastRow})`, sumAll) +
        `</row>`
      );

      const sheet2Xml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<sheetViews><sheetView workbookViewId="0"/></sheetViews>` +
        `<sheetFormatPr defaultRowHeight="18"/>` +
        `<cols>` +
        `<col min="1" max="1" width="14" customWidth="1"/>` +
        `<col min="2" max="5" width="12" customWidth="1"/>` +
        `<col min="6" max="6" width="14" customWidth="1"/>` +
        `</cols>` +
        `<sheetData>${s2Rows.join('')}</sheetData>` +
        `<mergeCells count="1"><mergeCell ref="A1:F1"/></mergeCells>` +
        `</worksheet>`;

      const stylesXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<numFmts count="2">` +
        `<numFmt numFmtId="164" formatCode="_-* #,##0_-;-* #,##0_-;_-* &quot;-&quot;_-;_-@_-"/>` +
        `<numFmt numFmtId="165" formatCode="0%"/>` +
        `</numFmts>` +
        `<fonts count="3">` +
        `<font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font>` +
        `<font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
        `<font><b/><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font>` +
        `</fonts>` +
        `<fills count="8">` +
        `<fill><patternFill patternType="none"/></fill>` +
        `<fill><patternFill patternType="gray125"/></fill>` +
        `<fill><patternFill patternType="solid"><fgColor rgb="FF44546A"/></patternFill></fill>` +
        `<fill><patternFill patternType="solid"><fgColor rgb="FFDBDBDB"/></patternFill></fill>` +
        `<fill><patternFill patternType="solid"><fgColor rgb="FF9DC3E6"/></patternFill></fill>` +
        `<fill><patternFill patternType="solid"><fgColor rgb="FFF4B183"/></patternFill></fill>` +
        `<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill>` +
        `<fill><patternFill patternType="solid"><fgColor rgb="FF92D050"/></patternFill></fill>` +
        `</fills>` +
        `<borders count="2">` +
        `<border><left/><right/><top/><bottom/><diagonal/></border>` +
        `<border>` +
        `<left style="thin"><color rgb="FFBFBFBF"/></left>` +
        `<right style="thin"><color rgb="FFBFBFBF"/></right>` +
        `<top style="thin"><color rgb="FFBFBFBF"/></top>` +
        `<bottom style="thin"><color rgb="FFBFBFBF"/></bottom>` +
        `<diagonal/>` +
        `</border>` +
        `</borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="23">` +
        `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` + // 0 default
        `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 1 Title A1:K1
        `<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` + // 2 Header neutral
        `<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 3 Header C (#9DC3E6)
        `<xf numFmtId="0" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 4 Header S (#F4B183)
        `<xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 5 Header K (#FFFF00)
        `<xf numFmtId="0" fontId="2" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 6 Header I (#92D050)
        `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 7 Center num
        `<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 8 NOPEG text
        `<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` + // 9 Nama & Jabatan text
        `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 10 C/S/K/I dash format
        `<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 11 SISA %
        `<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 12 Total bold
        `<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
        `<xf numFmtId="0" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
        `<xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
        `<xf numFmtId="0" fontId="2" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
        `<xf numFmtId="164" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
        `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` + // 18 Periode label
        `<xf numFmtId="164" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 19 C > 0
        `<xf numFmtId="164" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 20 S > 0
        `<xf numFmtId="164" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 21 K > 0
        `<xf numFmtId="164" fontId="2" fillId="7" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 22 I > 0
        `</cellXfs>` +
        `</styleSheet>`;

      // Grafik Tren Hari Absensi 6 Bulan (4 seri: CUTI, SAKIT, KHUSUS, IJIN) di D2:K22
      const catPtsXml = trendRows.map((t, i) => `<c:pt idx="${i}"><c:v>${xmlEsc(t.label)}</c:v></c:pt>`).join('');
      const buildSerXml = (idx, title, colLet, rgbHex, propKey) => {
        const numPts = trendRows.map((t, i) => `<c:pt idx="${i}"><c:v>${Number(t[propKey] || 0)}</c:v></c:pt>`).join('');
        return (
          `<c:ser>` +
          `<c:idx val="${idx}"/>` +
          `<c:order val="${idx}"/>` +
          `<c:tx><c:strRef><c:f>RekapBulanan!$${colLet}$2</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${xmlEsc(title)}</c:v></c:pt></c:strCache></c:strRef></c:tx>` +
          `<c:spPr><a:solidFill><a:srgbClr val="${rgbHex}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>` +
          `<c:invertIfNegative val="0"/>` +
          `<c:dLbls><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>` +
          `<c:cat><c:strRef><c:f>RekapBulanan!$A$${tStartRow}:$A$${tLastRow}</c:f><c:strCache><c:ptCount val="${trendRows.length}"/>${catPtsXml}</c:strCache></c:strRef></c:cat>` +
          `<c:val><c:numRef><c:f>RekapBulanan!$${colLet}$${tStartRow}:$${colLet}$${tLastRow}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${trendRows.length}"/>${numPts}</c:numCache></c:numRef></c:val>` +
          `</c:ser>`
        );
      };

      const chartXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<c:roundedCorners val="0"/>` +
        `<c:chart>` +
        `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="id-ID" sz="1200" b="1"/><a:t>TREN HARI ABSENSI (${xmlEsc(trendRangeLabel)})</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` +
        `<c:autoTitleDeleted val="0"/>` +
        `<c:plotArea>` +
        `<c:layout/>` +
        `<c:barChart>` +
        `<c:barDir val="col"/>` +
        `<c:grouping val="clustered"/>` +
        `<c:varyColors val="0"/>` +
        buildSerXml(0, 'Cuti', 'B', '5B9BD5', 'cuti') +
        buildSerXml(1, 'Sakit', 'C', 'ED7D31', 'sakit') +
        buildSerXml(2, 'Khusus', 'D', 'EAB308', 'khusus') +
        buildSerXml(3, 'Ijin', 'E', '70AD47', 'ijin') +
        `<c:axId val="1001"/>` +
        `<c:axId val="1002"/>` +
        `</c:barChart>` +
        `<c:catAx><c:axId val="1001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:crossAx val="1002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>` +
        `<c:valAx><c:axId val="1002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="0"/><c:tickLblPos val="nextTo"/><c:crossAx val="1001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>` +
        `</c:plotArea>` +
        `<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>` +
        `<c:plotVisOnly val="1"/>` +
        `</c:chart>` +
        `</c:chartSpace>`;

      // Tabel Rekap Bulanan mengambang (Group Shape) di sisi kiri A2:C13 seperti contoh REKAP ABSEN.xlsx
      let shapeId = 10;
      const boxShapes = [];
      const colWidthsEmu = [540000, 680000, 680000, 680000, 680000];
      const colLeftsEmu = [0, 560000, 1260000, 1960000, 2660000];
      const rowH = 210000;
      const rowGap = 18600;
      const addBox = (colIdx, rowIdx, text, fillHex, isBold, align) => {
        const sid = shapeId++;
        const x = colLeftsEmu[colIdx];
        const y = rowIdx * (rowH + rowGap);
        const w = colWidthsEmu[colIdx];
        boxShapes.push(
          `<xdr:sp macro="" textlink="">` +
          `<xdr:nvSpPr><xdr:cNvPr id="${sid}" name="Box_${sid}"/><xdr:cNvSpPr/></xdr:nvSpPr>` +
          `<xdr:spPr>` +
          `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${rowH}"/></a:xfrm>` +
          `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
          `<a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>` +
          `<a:ln w="6350"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:ln>` +
          `</xdr:spPr>` +
          `<xdr:txBody>` +
          `<a:bodyPr vertOverflow="clip" horzOverflow="clip" rtlCol="0" anchor="ctr" lIns="25400" rIns="25400" tIns="12700" bIns="12700"/>` +
          `<a:lstStyle/>` +
          `<a:p><a:pPr algn="${align || 'ctr'}"/><a:r><a:rPr lang="id-ID" sz="950" b="${isBold ? '1' : '0'}"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:rPr><a:t>${xmlEsc(text)}</a:t></a:r></a:p>` +
          `</xdr:txBody>` +
          `</xdr:sp>`
        );
      };

      // Header mini-tabel bulanan
      addBox(0, 0, 'BLN', 'DBDBDB', true, 'ctr');
      addBox(1, 0, 'CUTI', '9DC3E6', true, 'ctr');
      addBox(2, 0, 'SAKIT', 'F4B183', true, 'ctr');
      addBox(3, 0, 'KHUSUS', 'FFFF00', true, 'ctr');
      addBox(4, 0, 'IJIN', '92D050', true, 'ctr');

      trendRows.forEach((t, rIdx) => {
        const bg = rIdx % 2 === 1 ? 'F1F5F9' : 'FFFFFF';
        const vc = Number(t.cuti || 0);
        const vs = Number(t.sakit || 0);
        const vk = Number(t.khusus || 0);
        const vi = Number(t.ijin || 0);
        addBox(0, rIdx + 1, String(t.label || '').toUpperCase(), 'E2E8F0', true, 'ctr');
        addBox(1, rIdx + 1, vc > 0 ? String(vc) : '-', vc > 0 ? '9DC3E6' : bg, vc > 0, 'ctr');
        addBox(2, rIdx + 1, vs > 0 ? String(vs) : '-', vs > 0 ? 'F4B183' : bg, vs > 0, 'ctr');
        addBox(3, rIdx + 1, vk > 0 ? String(vk) : '-', vk > 0 ? 'FFFF00' : bg, vk > 0, 'ctr');
        addBox(4, rIdx + 1, vi > 0 ? String(vi) : '-', vi > 0 ? '92D050' : bg, vi > 0, 'ctr');
      });

      const totRowIdx = trendRows.length + 1;
      addBox(0, totRowIdx, 'TOT', 'DBDBDB', true, 'ctr');
      addBox(1, totRowIdx, String(sumC), 'E8F1FA', true, 'ctr');
      addBox(2, totRowIdx, String(sumS), 'FDECE0', true, 'ctr');
      addBox(3, totRowIdx, String(sumK), 'FEF9C3', true, 'ctr');
      addBox(4, totRowIdx, String(sumI), 'E9F7DF', true, 'ctr');

      const totalGrpW = 3340000;
      const totalGrpH = (totRowIdx + 1) * (rowH + rowGap);

      const drawingXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<xdr:twoCellAnchor>` +
        `<xdr:from><xdr:col>0</xdr:col><xdr:colOff>60000</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>90000</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>2</xdr:col><xdr:colOff>2050000</xdr:colOff><xdr:row>${totRowIdx + 2}</xdr:row><xdr:rowOff>90000</xdr:rowOff></xdr:to>` +
        `<xdr:grpSp>` +
        `<xdr:nvGrpSpPr><xdr:cNvPr id="5" name="RekapBulananGroup"/><xdr:cNvGrpSpPr/></xdr:nvGrpSpPr>` +
        `<xdr:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${totalGrpW}" cy="${totalGrpH}"/><a:chOff x="0" y="0"/><a:chExt cx="${totalGrpW}" cy="${totalGrpH}"/></a:xfrm></xdr:grpSpPr>` +
        boxShapes.join('') +
        `</xdr:grpSp>` +
        `<xdr:clientData/>` +
        `</xdr:twoCellAnchor>` +
        `<xdr:twoCellAnchor>` +
        `<xdr:from><xdr:col>3</xdr:col><xdr:colOff>95250</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>60000</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>11</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>22</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
        `<xdr:graphicFrame macro="">` +
        `<xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Grafik Tren Absensi"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
        `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
        `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">` +
        `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId1"/>` +
        `</a:graphicData></a:graphic>` +
        `</xdr:graphicFrame>` +
        `<xdr:clientData/>` +
        `</xdr:twoCellAnchor>` +
        `</xdr:wsDr>`;

      zip.file('[Content_Types].xml',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` +
        `<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>` +
        `</Types>`
      );
      zip.file('_rels/.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`
      );
      zip.file('xl/workbook.xml',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>` +
        `<sheet name="RekapCuti" sheetId="1" r:id="rId1"/>` +
        `<sheet name="RekapBulanan" sheetId="2" r:id="rId2"/>` +
        `</sheets>` +
        `<calcPr calcId="191029" fullCalcOnLoad="1"/>` +
        `</workbook>`
      );
      zip.file('xl/_rels/workbook.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>` +
        `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`
      );
      zip.file('xl/styles.xml', stylesXml);
      zip.file('xl/worksheets/sheet1.xml', sheet1Xml);
      zip.file('xl/worksheets/sheet2.xml', sheet2Xml);
      zip.file('xl/worksheets/_rels/sheet1.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>` +
        `</Relationships>`
      );
      zip.file('xl/drawings/drawing1.xml', drawingXml);
      zip.file('xl/drawings/_rels/drawing1.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>` +
        `</Relationships>`
      );
      zip.file('xl/charts/chart1.xml', chartXml);

      const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return;
    } catch (zipErr) {
      // Fallback ke SheetJS standar jika JSZip tidak dapat dimuat
      const XLSX = await loadXlsx();
      const aoa = [
        [titleText],
        [],
        ['NO', 'NOPEG', 'NAMA KARYAWAN', 'JABATAN', 'HAK CUTI', 'C', 'S', 'K', 'I', 'SISA CUTI', 'SISA %']
      ];
      sortedRows.forEach((r, idx) => {
        const jatah = Number(r.jatah ?? 12);
        const hariC = Number(r.hariCuti || 0);
        const sisaVal = jatah - hariC;
        const sisaPct = jatah > 0 ? Math.round((sisaVal / jatah) * 100) + '%' : '0%';
        aoa.push([
          idx + 1, String(r.id || ''), String(r.nama || '').toUpperCase(), String(r.jabatan || '-'),
          jatah, hariC, Number(r.hariSakit || 0), Number(r.hariKhusus || 0), Number(r.hariIjin || 0), sisaVal, sisaPct
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 10 } }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'RekapCuti');
      XLSX.writeFile(wb, filename);
    }
  }

  async function parseFingerprintFile(file, options = {}) {
    const res = await convertFingerprintInput(file, options);
    return res.rows;
  }

  function detectDelimiter(lines) {
    const sample = lines.slice(0, 5).join('\n');
    const tabCount = (sample.match(/\t/g) || []).length;
    const semiCount = (sample.match(/;/g) || []).length;
    const commaCount = (sample.match(/,/g) || []).length;
    if (tabCount > 0 && tabCount >= semiCount && tabCount >= commaCount) return '\t';
    if (semiCount > commaCount) return ';';
    return ',';
  }

  function parseDelimitedMatrix(text) {
    const lines = String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim() !== '');
    if (lines.length === 0) return [];
    const delim = detectDelimiter(lines);
    const parseLine = (line) => {
      if (delim === '\t') return line.split('\t').map((c) => c.trim());
      const res = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"'; i++;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          res.push(cur.trim()); cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };
    return lines.map(parseLine);
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function parseTimeStr(val, XLSX) {
    if (val === undefined || val === null || val === '') return '';
    if (typeof val === 'number' && !isNaN(val)) {
      if (XLSX && XLSX.SSF && XLSX.SSF.parse_date_code) {
        const dc = XLSX.SSF.parse_date_code(val);
        if (dc) return `${pad2(dc.H || 0)}:${pad2(dc.M || 0)}:${pad2(dc.S || 0)}`;
      }
      const totalSec = Math.round((val % 1) * 86400);
      const h = Math.floor(totalSec / 3600) % 24;
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      return `${pad2(val.getHours())}:${pad2(val.getMinutes())}:${pad2(val.getSeconds())}`;
    }
    const s = String(val).trim();
    const m = s.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?$/i);
    if (!m) return s;
    let hh = Number(m[1]);
    const mm = Number(m[2]);
    const ss = Number(m[3] || 0);
    const ap = (m[4] || '').toUpperCase();
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    if (hh > 23 || mm > 59 || ss > 59) return s;
    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
  }

  function parseDateTimeParts(val, dateOrder = 'DMY', XLSX = null) {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val === 'number' && !isNaN(val)) {
      let y, mo, d, H, M, S;
      if (XLSX && XLSX.SSF && XLSX.SSF.parse_date_code) {
        const dc = XLSX.SSF.parse_date_code(val);
        if (!dc || !dc.y) return null;
        ({ y, m: mo, d, H, M, S } = dc);
      } else {
        const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
        if (isNaN(dt.getTime())) return null;
        y = dt.getUTCFullYear();
        mo = dt.getUTCMonth() + 1;
        d = dt.getUTCDate();
        H = dt.getUTCHours();
        M = dt.getUTCMinutes();
        S = dt.getUTCSeconds();
      }
      return {
        date: `${y}-${pad2(mo)}-${pad2(d)}`,
        time: `${pad2(H || 0)}:${pad2(M || 0)}:${pad2(S || 0)}`,
        seconds: (H || 0) * 3600 + (M || 0) * 60 + (S || 0)
      };
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      const H = val.getHours();
      const M = val.getMinutes();
      const S = val.getSeconds();
      return {
        date: `${val.getFullYear()}-${pad2(val.getMonth() + 1)}-${pad2(val.getDate())}`,
        time: `${pad2(H)}:${pad2(M)}:${pad2(S)}`,
        seconds: H * 3600 + M * 60 + S
      };
    }

    const s = String(val).trim();
    let y, mo, d, H = 0, M = 0, S = 0, ap = '';
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?)?$/i);
    if (iso) {
      y = Number(iso[1]);
      mo = Number(iso[2]);
      d = Number(iso[3]);
      if (iso[4] !== undefined) {
        H = Number(iso[4]); M = Number(iso[5]); S = Number(iso[6] || 0); ap = (iso[7] || '').toUpperCase();
      }
    } else {
      const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?)?$/i);
      if (!dmy) return null;
      const p1 = Number(dmy[1]);
      const p2 = Number(dmy[2]);
      y = Number(dmy[3]);
      if (y < 100) y += 2000;
      if (p1 > 12) {
        d = p1; mo = p2;
      } else if (p2 > 12) {
        mo = p1; d = p2;
      } else if (dateOrder === 'MDY') {
        mo = p1; d = p2;
      } else {
        d = p1; mo = p2;
      }
      if (dmy[4] !== undefined) {
        H = Number(dmy[4]); M = Number(dmy[5]); S = Number(dmy[6] || 0); ap = (dmy[7] || '').toUpperCase();
      }
    }

    if (ap === 'PM' && H < 12) H += 12;
    if (ap === 'AM' && H === 12) H = 0;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || H > 23 || M > 59 || S > 59) return null;
    return {
      date: `${y}-${pad2(mo)}-${pad2(d)}`,
      time: `${pad2(H)}:${pad2(M)}:${pad2(S)}`,
      seconds: H * 3600 + M * 60 + S
    };
  }

  async function readFingerprintMatrix(input) {
    if (input && typeof input === 'object' && typeof input.text === 'string') {
      return { matrix: parseDelimitedMatrix(input.text), XLSX: window.XLSX || null };
    }
    const name = (input.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      return { matrix: parseDelimitedMatrix(await input.text()), XLSX: window.XLSX || null };
    }
    const XLSX = await loadXlsx();
    const wb = XLSX.read(await input.arrayBuffer(), { type: 'array', raw: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    return { matrix, XLSX };
  }

  function convertFingerprintMatrix(matrix, XLSX, options = {}) {
    const dateOrder = options.dateOrder === 'MDY' ? 'MDY' : 'DMY';
    const cutoffStr = options.cutoffTime || '12:00';
    const [ch, cm] = cutoffStr.split(':').map(Number);
    const cutoffSeconds = ((isNaN(ch) ? 12 : ch) * 3600) + ((isNaN(cm) ? 0 : cm) * 60);
    const dedupSec = Math.max(0, Number(options.dedupMinutes ?? 30)) * 60;

    const nonEmpty = (matrix || []).filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
    if (nonEmpty.length === 0) {
      return { mode: 'EMPTY', rawCount: 0, dupMergedCount: 0, invalidCount: 0, rows: [] };
    }

    const ID_KEYS = ['id', 'id karyawan', 'id_karyawan', 'nik', 'pin', 'no id', 'no. id', 'emp id', 'user id'];
    const NAMA_KEYS = ['nama', 'name', 'nama karyawan', 'nama lengkap'];
    const WAKTU_KEYS = ['waktu', 'time', 'date/time', 'datetime', 'tanggal waktu', 'tanggal/waktu', 'scan', 'scan time', 'timestamp'];
    const TGL_KEYS = ['tanggal', 'tgl', 'date'];
    const MASUK_KEYS = ['jam masuk', 'masuk', 'clock in', 'in', 'masuk (fp)', 'jam masuk (fp)'];
    const PULANG_KEYS = ['jam pulang', 'pulang', 'clock out', 'out', 'pulang (fp)', 'jam pulang (fp)'];
    const STATUS_KEYS = ['status scan', 'status'];
    const JAM_KEYS = ['jam', 'clock', 'pukul'];

    let headerIdx = -1;
    for (let i = 0; i < Math.min(10, nonEmpty.length); i++) {
      const cols = nonEmpty[i].map((c) => String(c ?? '').trim().toLowerCase());
      const hasId = cols.some((c) => ID_KEYS.includes(c));
      const hasTimeOrDate = cols.some((c) => WAKTU_KEYS.includes(c) || TGL_KEYS.includes(c) || MASUK_KEYS.includes(c));
      if (hasId && hasTimeOrDate) {
        headerIdx = i;
        break;
      }
    }

    let headers = [];
    let dataRows = [];
    if (headerIdx !== -1) {
      headers = nonEmpty[headerIdx].map((c) => String(c ?? '').trim().toLowerCase());
      dataRows = nonEmpty.slice(headerIdx + 1);
    } else {
      // Tanpa baris header: deteksi pola tempelan langsung (NIK | Nama | Waktu) atau (NIK | Waktu)
      const first = nonEmpty[0];
      const looksLikeId = /^\d{4,12}$/.test(String(first[0] ?? '').trim());
      if (looksLikeId && first.length >= 3 && parseDateTimeParts(first[2], dateOrder, XLSX)) {
        headers = ['nik', 'nama', 'waktu'];
        dataRows = nonEmpty;
      } else if (looksLikeId && first.length === 2 && parseDateTimeParts(first[1], dateOrder, XLSX)) {
        headers = ['nik', 'waktu'];
        dataRows = nonEmpty;
      } else {
        return { mode: 'UNKNOWN', rawCount: 0, dupMergedCount: 0, invalidCount: nonEmpty.length, rows: [] };
      }
    }

    const findCol = (keys) => headers.findIndex((h) => keys.includes(h));
    const idxId = findCol(ID_KEYS);
    const idxNama = findCol(NAMA_KEYS);
    const idxWaktu = findCol(WAKTU_KEYS);
    const idxTgl = findCol(TGL_KEYS);
    const idxMasuk = findCol(MASUK_KEYS);
    const idxPulang = findCol(PULANG_KEYS);
    const idxStatus = findCol(STATUS_KEYS);
    const idxJam = findCol(JAM_KEYS);

    const sortByNama = (arr) => arr.sort((a, b) => {
      const na = String(a.nama || a.idKaryawan || '');
      const nb = String(b.nama || b.idKaryawan || '');
      return na.localeCompare(nb, 'id', { sensitivity: 'base' })
        || String(a.idKaryawan || '').localeCompare(String(b.idKaryawan || ''))
        || String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
    });

    // Format Matador (sudah memiliki kolom Tanggal + Masuk/Pulang)
    if (idxTgl !== -1 && (idxMasuk !== -1 || idxPulang !== -1)) {
      const rows = [];
      let invalidCount = 0;
      dataRows.forEach((r) => {
        const idKaryawan = String(r[idxId] ?? '').trim();
        const dt = parseDateTimeParts(r[idxTgl], dateOrder, XLSX);
        const tanggal = dt ? dt.date : String(r[idxTgl] ?? '').trim();
        if (!tanggal || !idKaryawan) { invalidCount++; return; }
        const jamMasuk = idxMasuk !== -1 ? parseTimeStr(r[idxMasuk], XLSX) : '';
        const jamPulang = idxPulang !== -1 ? parseTimeStr(r[idxPulang], XLSX) : '';
        const rawStatus = idxStatus !== -1 ? String(r[idxStatus] ?? '').trim().toLowerCase() : '';
        if (rawStatus === 'hanya manual' && !jamMasuk && !jamPulang) return;
        if (!jamMasuk && !jamPulang) return;
        const nama = idxNama !== -1 ? String(r[idxNama] ?? '').trim() : '';
        let statusScan = 'Kosong';
        if (jamMasuk && jamPulang) statusScan = 'Lengkap';
        else if (jamMasuk) statusScan = 'Hanya Masuk';
        else if (jamPulang) statusScan = 'Hanya Pulang';
        rows.push({ tanggal, idKaryawan, nama, jamMasuk, jamPulang, jumlahScan: (jamMasuk ? 1 : 0) + (jamPulang ? 1 : 0), statusScan });
      });
      sortByNama(rows);
      return { mode: 'MATADOR', rawCount: dataRows.length, dupMergedCount: 0, invalidCount, rows };
    }

    // Format Log Mentah Mesin Fingerprint (NIK, Nama, Waktu) atau (NIK, Tanggal, Jam)
    if (idxId === -1 || (idxWaktu === -1 && (idxTgl === -1 || idxJam === -1))) {
      return { mode: 'UNKNOWN', rawCount: 0, dupMergedCount: 0, invalidCount: dataRows.length, rows: [] };
    }

    const grouped = {};
    let rawCount = 0;
    let invalidCount = 0;

    dataRows.forEach((r) => {
      const idKaryawan = String(r[idxId] ?? '').trim();
      if (!idKaryawan) { invalidCount++; return; }
      let parsedDt = null;
      if (idxWaktu !== -1) {
        parsedDt = parseDateTimeParts(r[idxWaktu], dateOrder, XLSX);
      } else {
        const dPart = parseDateTimeParts(r[idxTgl], dateOrder, XLSX);
        const tStr = parseTimeStr(r[idxJam], XLSX);
        const tm = tStr.match(/^(\d{2}):(\d{2}):(\d{2})$/);
        if (dPart && tm) {
          parsedDt = {
            date: dPart.date,
            time: tStr,
            seconds: Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3])
          };
        }
      }
      if (!parsedDt) { invalidCount++; return; }
      rawCount++;
      const nama = idxNama !== -1 ? String(r[idxNama] ?? '').trim() : '';
      const key = `${parsedDt.date}::${idKaryawan}`;
      if (!grouped[key]) {
        grouped[key] = { tanggal: parsedDt.date, idKaryawan, nama, taps: [] };
      } else if (!grouped[key].nama && nama) {
        grouped[key].nama = nama;
      }
      grouped[key].taps.push({ seconds: parsedDt.seconds, time: parsedDt.time });
    });

    let dupMergedCount = 0;
    const rows = Object.keys(grouped).sort().map((key) => {
      const g = grouped[key];
      const sorted = g.taps.slice().sort((a, b) => a.seconds - b.seconds);
      const clusters = [];
      sorted.forEach((tap) => {
        const lastCluster = clusters[clusters.length - 1];
        if (!lastCluster || (tap.seconds - lastCluster[lastCluster.length - 1].seconds) > dedupSec) {
          clusters.push([tap]);
        } else {
          lastCluster.push(tap);
          dupMergedCount++;
        }
      });

      let jamMasuk = '';
      let jamPulang = '';
      let statusScan = 'Lengkap';
      if (clusters.length === 1) {
        const only = clusters[0][0];
        if (only.seconds < cutoffSeconds) {
          jamMasuk = only.time;
          statusScan = 'Hanya Masuk';
        } else {
          jamPulang = only.time;
          statusScan = 'Hanya Pulang';
        }
      } else if (clusters.length >= 2) {
        jamMasuk = clusters[0][0].time;
        const last = clusters[clusters.length - 1];
        jamPulang = last[last.length - 1].time;
        statusScan = 'Lengkap';
      }

      return {
        tanggal: g.tanggal,
        idKaryawan: g.idKaryawan,
        nama: g.nama,
        jamMasuk,
        jamPulang,
        jumlahScan: sorted.length,
        statusScan
      };
    });

    sortByNama(rows);
    return { mode: 'RAW_LOG', rawCount, dupMergedCount, invalidCount, rows };
  }

  async function convertFingerprintInput(input, options = {}) {
    const { matrix, XLSX } = await readFingerprintMatrix(input);
    return {
      ...convertFingerprintMatrix(matrix, XLSX, options),
      _matrix: matrix,
      _xlsx: XLSX
    };
  }

  async function exportFingerprintMatadorXlsx(rows, filename = 'Fingerprint_Matador.xlsx') {
    const XLSX = await loadXlsx();
    const headers = ['Nama', 'ID Karyawan', 'Tanggal', 'Masuk (FP)', 'Pulang (FP)', 'Masuk (Manual)', 'Pulang (Manual)', 'Kehadiran', 'Keterangan / Alasan', 'Status Pencocokan'];
    const aoa = [headers];
    rows.forEach((r) => {
      aoa.push([
        String(r.nama || ''),
        String(r.idKaryawan || ''),
        String(r.tanggal || ''),
        String(r.fpMasuk !== undefined ? r.fpMasuk : (r.jamMasuk || '')),
        String(r.fpPulang !== undefined ? r.fpPulang : (r.jamPulang || '')),
        String(r.manualMasuk || ''),
        String(r.manualPulang || ''),
        String(r.kehadiran || ''),
        String(r.keteranganAlasan || r.manualAlasan || ''),
        String(r.matchLabel || r.hasilPencocokan || '')
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const textCols = [1, 2, 3, 4, 5, 6];
    for (let r = 0; r < aoa.length; r++) {
      textCols.forEach((c) => {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (ws[addr]) {
          ws[addr].t = 's';
          ws[addr].v = String(aoa[r][c]);
          ws[addr].z = '@';
        }
      });
    }
    ws['!cols'] = [
      { wch: 26 }, { wch: 13 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 18 }, { wch: 24 }, { wch: 32 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'FingerprintMatador');
    XLSX.writeFile(wb, filename);
  }

  return {
    exportKaryawanXlsx,
    exportRekapCutiXlsx,
    exportCsv,
    downloadImportTemplate,
    parseImportFile,
    parseFingerprintFile,
    convertFingerprintInput,
    convertFingerprintMatrix,
    exportFingerprintMatadorXlsx
  };
})();
