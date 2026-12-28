/* Thermal Label Designer v1.3.1 — offline-first label designer (plain JS, no build step).
 * Drafts and imported files are handled locally only.
 * QR generation: local MIT qrcode-generator. Code128: self-contained local encoder.
 */
(function () {
  'use strict';

  // ---------- Constants ----------
  const MM_PER_IN = 25.4;
  const STORAGE_KEY = 'label-studio-mvp-draft-v1.2';
  const LEGACY_STORAGE_KEYS = ['label-studio-mvp-draft-v1.1', 'label-studio-mvp-draft-v1'];
  const HISTORY_LIMIT = 50;
  const APP_VERSION = '1.3.1';
  const ELEMENT_KINDS = ['text', 'qr', 'barcode', 'serial', 'date'];
  const MAX_PREVIEW_ROWS = 50;
  const MAX_PREVIEW_COLS = 6;

  // ---------- i18n ----------
  // Interface strings go through the I18N dictionary; user-entered label
  // text, prefix/suffix and CSV record values are never translated.
  const hasI18N = typeof window !== 'undefined' && window.I18N;
  const t = hasI18N ? window.I18N.t.bind(window.I18N) : (key, vars) => {
    let text = key;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((k) => {
        text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k] == null ? '' : vars[k]));
      });
    }
    return text;
  };

  // Common thermal / shipping label presets. Sizes in mm.
  // `nameKey` resolves through i18n at render time; the fixed size tokens in
  // the label are kept so the preset dimensions stay understandable.
  const PRESET_KEYS = [
    'preset.custom',
    'preset.shippingA6',
    'preset.shipping4x6',
    'preset.address100x60',
    'preset.address90x50',
    'preset.priceTag50x30',
    'preset.roll57x32',
    'preset.jewelry40x30',
    'preset.nameBadge90x55',
    'preset.sticker60x60'
  ];
  const PRESETS = [
    { w: 100, h: 60 },
    { w: 100, h: 150 },
    { w: 102, h: 152 },
    { w: 100, h: 60 },
    { w: 90, h: 50 },
    { w: 50, h: 30 },
    { w: 57, h: 32 },
    { w: 40, h: 30 },
    { w: 90, h: 55 },
    { w: 60, h: 60 }
  ];

  // ---------- State ----------
  // Element: { id, kind, content, x, y, w, h, fontSize, align, bold, showText,
  //            startNumber, step, digits, prefix, suffix, dateFormat, dateOffset,
  //            color, backgroundColor }
  const state = {
    widthMm: 100,
    heightMm: 60,
    marginMm: 3,
    dpi: 203,
    elements: [],
    selectedId: null,
    nextId: 1,
    // Batch CSV records: plain data, kept out of undo history and draft JSON.
    // Each record: { fields: { headerName: cellValue } }
    records: [],
    recordHeaders: []
  };

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('label-canvas');
  const ctx = canvas.getContext('2d');

  const els = {
    preset: $('preset-select'),
    width: $('label-width'),
    height: $('label-height'),
    margin: $('label-margin'),
    dpi: $('label-dpi'),
    copies: $('print-copies'),
    list: $('element-list'),
    inspectorBody: $('inspector-body'),
    inspectorEmpty: $('inspector-empty'),
    content: $('el-content'), x: $('el-x'), y: $('el-y'), w: $('el-w'), h: $('el-h'),
    fontSize: $('el-font-size'), align: $('el-align'), bold: $('el-bold'),
    textProps: $('text-props'),
    barcodeProps: $('barcode-props'),
    serialProps: $('serial-props'),
    dateProps: $('date-props'),
    color: $('el-color'),
    backgroundColor: $('el-background'),
    startNumber: $('el-start-number'),
    step: $('el-step'),
    digits: $('el-digits'),
    prefix: $('el-prefix'),
    suffix: $('el-suffix'),
    dateFormat: $('el-date-format'),
    dateOffset: $('el-date-offset'),
    showText: $('el-show-text'),
    delete: $('btn-delete-el'),
    duplicate: $('btn-duplicate-el'),
    undo: $('btn-undo'),
    redo: $('btn-redo'),
    template: $('template-select'),
    applyTemplate: $('btn-apply-template'),
    importFile: $('import-json-file'),
    csvFile: $('csv-file'),
    btnImportCsv: $('btn-import-csv'),
    btnClearRecords: $('btn-clear-records'),
    batchStatus: $('batch-status'),
    recordsWrap: $('records-wrap'),
    recordsEmpty: $('records-empty'),
    recordsMeta: $('records-meta'),
    recordsTable: $('records-table'),
    fieldChips: $('field-chips')
  };

  // ---------- Helpers ----------
  function mmToPx(mm, dpi) { return (mm / MM_PER_IN) * dpi; }

  function getSelected() {
    return state.elements.find((e) => e.id === state.selectedId) || null;
  }

  function uid() { return 'el' + (state.nextId++); }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function round1(n) { return Math.round(n * 10) / 10; }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function normalizeElement(el) {
    el.kind = ELEMENT_KINDS.includes(el.kind) ? el.kind : 'text';
    el.content = String(el.content == null ? '' : el.content);
    el.x = Number(el.x) || 0;
    el.y = Number(el.y) || 0;
    el.w = Number(el.w) || 25;
    el.h = Number(el.h) || 25;
    el.fontSize = Number(el.fontSize) || 12;
    el.align = ['left', 'center', 'right'].includes(el.align) ? el.align : 'left';
    el.bold = el.bold === 'bold' ? 'bold' : 'normal';
    if (typeof el.showText !== 'boolean') el.showText = true;

    el.startNumber = Number(el.startNumber) || 1;
    el.step = Number(el.step) || 1;
    el.digits = Math.round(clamp(Number(el.digits) || 4, 1, 12));
    el.prefix = String(el.prefix == null ? '' : el.prefix);
    el.suffix = String(el.suffix == null ? '' : el.suffix);
    el.dateFormat = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY年MM月DD日'].includes(el.dateFormat)
      ? el.dateFormat : 'YYYY-MM-DD';
    el.dateOffset = Number(el.dateOffset) || 0;
    el.color = /^#[0-9a-fA-F]{6}$/.test(el.color) ? el.color : '#111111';
    el.backgroundColor = /^#[0-9a-fA-F]{6}$/.test(el.backgroundColor) ? el.backgroundColor : '#ffffff';
    return el;
  }

  function serialText(el) {
    const number = Number(el.startNumber) || 1;
    const padded = String(number).padStart(el.digits, '0');
    return String(el.prefix) + padded + String(el.suffix);
  }

  function dateText(el) {
    const d = new Date();
    d.setDate(d.getDate() + (Number(el.dateOffset) || 0));
    const y = d.getFullYear();
    const m = pad2(d.getMonth() + 1);
    const day = pad2(d.getDate());
    switch (el.dateFormat) {
      case 'DD/MM/YYYY': return `${day}/${m}/${y}`;
      case 'MM/DD/YYYY': return `${m}/${day}/${y}`;
      case 'YYYY年MM月DD日': return `${y}年${m}月${day}日`;
      default: return `${y}-${m}-${day}`;
    }
  }

  function elementText(el) {
    if (el.kind === 'serial') return serialText(el);
    if (el.kind === 'date') return dateText(el);
    return el.content;
  }

  // ---------- CSV batch records ----------
  // Replace {fieldName} placeholders with matching CSV record values. Unknown
  // placeholders are left untouched so the designer can spot a missing column.
  function expandPlaceholders(text, record) {
    if (text == null) return '';
    return String(text).replace(/\{([^{}]+)\}/g, (match, rawName) => {
      const name = rawName.trim();
      if (record && Object.prototype.hasOwnProperty.call(record, name)) {
        const v = record[name];
        return v == null ? '' : String(v);
      }
      return match;
    });
  }

  function serialTextForSlot(el, slotIndex) {
    const number = (Number(el.startNumber) || 1) + (Number(slotIndex) || 0) * (Number(el.step) || 1);
    const padded = String(number).padStart(el.digits, '0');
    return String(el.prefix) + padded + String(el.suffix);
  }

  // Shallow copy of an element whose content/prefix/suffix are filled from one
  // CSV record for one printed label slot (slotIndex drives serial increment).
  function resolvedElement(el, record, slotIndex) {
    const copy = Object.assign({}, el);
    if (el.kind === 'serial') {
      copy.content = expandPlaceholders(serialTextForSlot(el, slotIndex), record);
    } else if (el.kind === 'date') {
      copy.content = expandPlaceholders(dateText(el), record);
    } else {
      copy.content = expandPlaceholders(el.content, record);
    }
    return copy;
  }

  function previewRecord() {
    return state.records.length ? state.records[0].fields : null;
  }

  // Records included in batch output. Only checked rows are processed; when
  // nothing is checked the existing full-record behavior is preserved.
  function activeRecords() {
    const checked = state.records.filter((r) => r.selected);
    return checked.length ? checked : state.records;
  }

  // Per-record copies are clamped to 1–50; invalid or missing values fall back to 1.
  function clampCopies(value) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return 1;
    return Math.max(1, Math.min(50, n));
  }

  function detectDelimiter(line) {
    const counts = { ',': 0, ';': 0, '\t': 0 };
    for (const ch of line) { if (counts[ch] != null) counts[ch]++; }
    const best = Object.keys(counts).reduce((a, b) => (counts[a] >= counts[b] ? a : b));
    return counts[best] > 0 ? best : ',';
  }

  // RFC-4180 style row parser: quoted fields, doubled "" escapes, embedded
  // commas/newlines, CRLF and lone CR line endings.
  function parseCsvRows(text, delim) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else { field += ch; }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); rows.push(row); row = []; field = '';
      } else if (ch === '\r') {
        row.push(field); rows.push(row); row = []; field = '';
        if (text[i + 1] === '\n') i++;
      } else {
        field += ch;
      }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function normalizeHeader(raw, index, used) {
    const base = String(raw == null ? '' : raw).trim() || ('field' + (index + 1));
    let name = base, n = 2;
    while (used.has(name)) { name = base + '_' + n; n++; }
    used.add(name);
    return name;
  }

  function parseCsv(text) {
    let input = String(text == null ? '' : text);
    if (input.charCodeAt(0) === 0xFEFF) input = input.slice(1); // strip UTF-8 BOM
    if (!input.trim()) return { headers: [], records: [] };
    const firstLine = input.split(/\r?\n/, 1)[0] || '';
    const delim = detectDelimiter(firstLine);
    const rows = parseCsvRows(input, delim)
      .filter((r) => r.some((c) => String(c).trim() !== ''));
    if (!rows.length) return { headers: [], records: [] };
    const used = new Set();
    const headers = rows[0].map((h, i) => normalizeHeader(h, i, used));
    const records = rows.slice(1).map((cells) => {
      const fields = {};
      headers.forEach((h, i) => { fields[h] = cells[i] == null ? '' : String(cells[i]); });
      return { fields, selected: true, copies: 1 };
    });
    return { headers, records };
  }

  // ---------- History (undo / redo) ----------
  const undoStack = [];
  const redoStack = [];

  function snapshot() {
    return JSON.parse(JSON.stringify({
      widthMm: state.widthMm, heightMm: state.heightMm, marginMm: state.marginMm,
      dpi: state.dpi, elements: state.elements, nextId: state.nextId
    }));
  }

  function pushHistory() {
    undoStack.push(snapshot());
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack.length = 0;
    updateHistoryButtons();
  }

  function restoreSnapshot(snap) {
    state.widthMm = snap.widthMm;
    state.heightMm = snap.heightMm;
    state.marginMm = snap.marginMm;
    state.dpi = snap.dpi;
    state.elements = snap.elements;
    state.nextId = snap.nextId;
    state.selectedId = null;
    els.width.value = snap.widthMm;
    els.height.value = snap.heightMm;
    els.margin.value = snap.marginMm;
    els.dpi.value = snap.dpi;
    render();
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    restoreSnapshot(undoStack.pop());
    updateHistoryButtons();
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    restoreSnapshot(redoStack.pop());
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    els.undo.disabled = undoStack.length === 0;
    els.redo.disabled = redoStack.length === 0;
  }

  // ---------- Presets ----------
  function initPresets() {
    PRESETS.forEach((p, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = t(PRESET_KEYS[i]);
      els.preset.appendChild(opt);
    });
    els.preset.addEventListener('change', () => {
      const p = PRESETS[Number(els.preset.value)];
      pushHistory();
      state.widthMm = p.w; state.heightMm = p.h;
      els.width.value = p.w; els.height.value = p.h;
      render();
    });
  }

  function refreshPresetOptions() {
    Array.prototype.forEach.call(els.preset.options, (opt, i) => {
      opt.textContent = t(PRESET_KEYS[i]);
    });
  }

  function syncSizeInputs() {
    state.widthMm = Number(els.width.value) || state.widthMm;
    state.heightMm = Number(els.height.value) || state.heightMm;
    state.marginMm = Number(els.margin.value) || 0;
    state.dpi = Number(els.dpi.value);
  }

  // ---------- Layout templates ----------
  // Each template carries an i18n key for its display name; the sample
  // content built by `build` is sample data and is stored like any user draft.
  const TEMPLATES = [
    {
      id: 'title-barcode',
      nameKey: 'template.titleBarcode',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        return [
          {
            kind: 'text', content: 'PRODUCT TITLE',
            x: m, y: m, w: cw, h: Math.max(8, ch * 0.3),
            fontSize: 14, align: 'center', bold: 'bold'
          },
          {
            kind: 'barcode', content: '123456789012',
            x: m, y: m + ch * 0.38, w: cw, h: Math.max(10, ch * 0.5),
            showText: true
          }
        ];
      }
    },
    {
      id: 'title-qr',
      nameKey: 'template.titleQr',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        const size = Math.min(cw, ch * 0.55);
        return [
          {
            kind: 'text', content: 'PRODUCT TITLE',
            x: m, y: m, w: cw, h: Math.max(8, ch * 0.3),
            fontSize: 14, align: 'center', bold: 'bold'
          },
          {
            kind: 'qr', content: 'https://example.com',
            x: (W - size) / 2, y: m + ch * 0.38, w: size, h: size
          }
        ];
      }
    },
    {
      id: 'address',
      nameKey: 'template.addressBlock',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        const lineH = Math.max(7, ch / 5);
        return [
          {
            kind: 'text', content: 'Company Name',
            x: m, y: m, w: cw, h: lineH, fontSize: 13, align: 'left', bold: 'bold'
          },
          {
            kind: 'text', content: '123 Street Road',
            x: m, y: m + lineH, w: cw, h: lineH, fontSize: 11, align: 'left', bold: 'normal'
          },
          {
            kind: 'text', content: 'City, State ZIP',
            x: m, y: m + lineH * 2, w: cw, h: lineH, fontSize: 11, align: 'left', bold: 'normal'
          },
          {
            kind: 'barcode', content: 'ADDR-0001',
            x: m, y: m + ch * 0.72, w: cw, h: Math.max(8, ch * 0.22),
            showText: true
          }
        ];
      }
    },
    {
      id: 'price',
      nameKey: 'template.priceTag',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        const qrSize = Math.min(cw * 0.35, ch * 0.4);
        const textW = cw - qrSize - 4;
        return [
          {
            kind: 'qr', content: 'https://example.com',
            x: W - m - qrSize, y: m, w: qrSize, h: qrSize
          },
          {
            kind: 'text', content: 'Product name',
            x: m, y: m, w: textW, h: Math.max(7, ch * 0.3),
            fontSize: 12, align: 'left', bold: 'normal'
          },
          {
            kind: 'text', content: '$ 19.90',
            x: m, y: m + ch * 0.38, w: textW, h: Math.max(8, ch * 0.25),
            fontSize: 16, align: 'left', bold: 'bold'
          }
        ];
      }
    },
    {
      id: 'shipping',
      nameKey: 'template.shippingParcel',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        const lineH = Math.max(7, ch / 6);
        const qrSize = Math.min(cw * 0.34, ch * 0.32);
        return [
          { kind: 'text', content: 'Receiver Name', x: m, y: m, w: cw - qrSize - 4, h: lineH, fontSize: 13, align: 'left', bold: 'bold' },
          { kind: 'text', content: '123 Example Street', x: m, y: m + lineH, w: cw - qrSize - 4, h: lineH, fontSize: 11, align: 'left', bold: 'normal' },
          { kind: 'text', content: 'Springfield, ST 01234', x: m, y: m + lineH * 2, w: cw - qrSize - 4, h: lineH, fontSize: 11, align: 'left', bold: 'normal' },
          { kind: 'qr', content: 'https://example.com/parcel', x: W - m - qrSize, y: m, w: qrSize, h: qrSize },
          { kind: 'barcode', content: 'SHP-000123456789', x: m, y: m + ch * 0.62, w: cw, h: Math.max(10, ch * 0.28), showText: true }
        ];
      }
    },
    {
      id: 'product-label',
      nameKey: 'template.productLabel',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        return [
          { kind: 'text', content: 'Product Name', x: m, y: m, w: cw, h: Math.max(7, ch * 0.28), fontSize: 12, align: 'left', bold: 'bold' },
          { kind: 'text', content: '$ 19.90', x: m, y: m + ch * 0.3, w: cw * 0.55, h: Math.max(7, ch * 0.24), fontSize: 15, align: 'left', bold: 'bold' },
          { kind: 'serial', startNumber: 1, step: 1, digits: 4, prefix: 'SKU-', suffix: '', x: m, y: m + ch * 0.62, w: cw * 0.55, h: Math.max(7, ch * 0.2) },
          { kind: 'barcode', content: '123456789012', x: m + cw * 0.6, y: m + ch * 0.58, w: cw * 0.4, h: Math.max(9, ch * 0.3), showText: true }
        ];
      }
    },
    {
      id: 'shelf-location',
      nameKey: 'template.shelfLocation',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        const qrSize = Math.min(cw * 0.36, ch * 0.5);
        return [
          { kind: 'text', content: 'A-01-03', x: m, y: m, w: cw - qrSize - 4, h: Math.max(8, ch * 0.32), fontSize: 15, align: 'left', bold: 'bold' },
          { kind: 'text', content: 'Shelf location', x: m, y: m + ch * 0.38, w: cw - qrSize - 4, h: Math.max(7, ch * 0.22), fontSize: 11, align: 'left', bold: 'normal' },
          { kind: 'qr', content: 'A-01-03', x: W - m - qrSize, y: m + ch * 0.1, w: qrSize, h: qrSize }
        ];
      }
    },
    {
      id: 'asset-tag',
      nameKey: 'template.assetTag',
      build(m, W, H) {
        const cw = W - 2 * m;
        const ch = H - 2 * m;
        return [
          { kind: 'text', content: 'ASSET TAG', x: m, y: m, w: cw, h: Math.max(7, ch * 0.24), fontSize: 13, align: 'left', bold: 'bold' },
          { kind: 'serial', startNumber: 1, step: 1, digits: 5, prefix: 'AST-', suffix: '', x: m, y: m + ch * 0.3, w: cw * 0.55, h: Math.max(7, ch * 0.2) },
          { kind: 'date', dateFormat: 'YYYY-MM-DD', dateOffset: 0, x: m, y: m + ch * 0.58, w: cw * 0.55, h: Math.max(7, ch * 0.18) },
          { kind: 'barcode', content: 'AST-00001', x: m + cw * 0.6, y: m + ch * 0.52, w: cw * 0.4, h: Math.max(9, ch * 0.3), showText: true }
        ];
      }
    }
  ];

  function initTemplates() {
    TEMPLATES.forEach((tp) => {
      const opt = document.createElement('option');
      opt.value = tp.id;
      opt.textContent = t(tp.nameKey);
      els.template.appendChild(opt);
    });
    els.applyTemplate.addEventListener('click', applyTemplate);
  }

  function refreshTemplateOptions() {
    Array.prototype.forEach.call(els.template.options, (opt) => {
      const tp = TEMPLATES.find((x) => x.id === opt.value);
      if (tp) opt.textContent = t(tp.nameKey);
    });
  }

  function applyTemplate() {
    const tp = TEMPLATES.find((x) => x.id === els.template.value);
    if (!tp) return;
    if (state.elements.length && !confirm(t('confirm.applyTemplate'))) return;
    pushHistory();
    state.elements = tp.build(state.marginMm, state.widthMm, state.heightMm)
      .map((e) => normalizeElement(Object.assign(e, { id: uid() })));
    state.selectedId = state.elements.length ? state.elements[0].id : null;
    render();
  }

  // ---------- Elements ----------
  function makeElement(kind, overrides) {
    const defaults = {
      content: kind === 'text' ? 'Label text' : kind === 'qr' ? 'https://example.com' : kind === 'barcode' ? '1234567890' : '',
      x: state.marginMm + 5,
      y: state.marginMm + 5,
      w: kind === 'text' || kind === 'serial' || kind === 'date' ? 60 : 25,
      h: kind === 'text' || kind === 'serial' || kind === 'date' ? 12 : 25,
      fontSize: 12,
      align: 'left',
      bold: 'normal',
      showText: true,
      startNumber: 1,
      step: 1,
      digits: 4,
      prefix: kind === 'serial' ? 'SN-' : '',
      suffix: '',
      dateFormat: 'YYYY-MM-DD',
      dateOffset: 0,
      color: '#111111',
      backgroundColor: '#ffffff'
    };
    return normalizeElement(Object.assign({ id: uid(), kind: kind }, defaults, overrides || {}));
  }

  function addElement(kind) {
    pushHistory();
    const el = makeElement(kind);
    state.elements.push(el);
    state.selectedId = el.id;
    render();
  }

  function deleteSelected() {
    const sel = getSelected();
    if (!sel) return;
    pushHistory();
    state.elements = state.elements.filter((e) => e.id !== sel.id);
    state.selectedId = null;
    render();
  }

  function duplicateSelected() {
    const sel = getSelected();
    if (!sel) return;
    pushHistory();
    const copy = normalizeElement(JSON.parse(JSON.stringify(sel)));
    copy.id = uid();
    copy.x = clamp(copy.x + 2, state.marginMm, state.widthMm - copy.w);
    copy.y = clamp(copy.y + 2, state.marginMm, state.heightMm - copy.h);
    const idx = state.elements.findIndex((e) => e.id === sel.id);
    state.elements.splice(idx + 1, 0, copy);
    state.selectedId = copy.id;
    render();
  }

  function alignSelected(mode) {
    const sel = getSelected();
    if (!sel) return;
    pushHistory();
    switch (mode) {
      case 'left': sel.x = 0; break;
      case 'hcenter': sel.x = Math.max(0, (state.widthMm - sel.w) / 2); break;
      case 'right': sel.x = Math.max(0, state.widthMm - sel.w); break;
      case 'top': sel.y = 0; break;
      case 'vcenter': sel.y = Math.max(0, (state.heightMm - sel.h) / 2); break;
      case 'bottom': sel.y = Math.max(0, state.heightMm - sel.h); break;
    }
    render();
  }

  function moveLayer(direction) {
    const idx = state.elements.findIndex((e) => e.id === state.selectedId);
    if (idx < 0) return;
    const target = idx + direction;
    if (target < 0 || target >= state.elements.length) return;
    pushHistory();
    const [el] = state.elements.splice(idx, 1);
    state.elements.splice(target, 0, el);
    render();
  }

  // ---------- Canvas geometry ----------
  function labelPixelRect() {
    const maxW = canvas.width - 40;
    const maxH = canvas.height - 40;
    const scale = Math.min(maxW / state.widthMm, maxH / state.heightMm);
    const wPx = state.widthMm * scale;
    const hPx = state.heightMm * scale;
    return {
      x: (canvas.width - wPx) / 2,
      y: (canvas.height - hPx) / 2,
      w: wPx, h: hPx, scale
    };
  }

  function pointerToMm(px, py) {
    const r = labelPixelRect();
    return { x: (px - r.x) / r.scale, y: (py - r.y) / r.scale };
  }

  function mmToCanvasPx(mmX, mmY) {
    const r = labelPixelRect();
    return { x: r.x + mmX * r.scale, y: r.y + mmY * r.scale };
  }

  // ---------- Rendering ----------
  function render() {
    syncSizeInputs();
    drawCanvas();
    renderElementList();
    renderInspector();
  }

  function drawCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const r = labelPixelRect();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#9aa7b5';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    const mPx = state.marginMm * r.scale;
    ctx.strokeStyle = '#e2e8ef';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(r.x + mPx, r.y + mPx, r.w - mPx * 2, r.h - mPx * 2);
    ctx.setLineDash([]);

    state.elements.forEach((el) => drawElement(el, r));

    const sel = getSelected();
    if (sel) {
      const p = mmToCanvasPx(sel.x, sel.y);
      const wPx = sel.w * r.scale, hPx = sel.h * r.scale;
      ctx.strokeStyle = '#1f6feb';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(p.x - 2, p.y - 2, wPx + 4, hPx + 4);
      ctx.setLineDash([]);
    }
  }

  function drawElement(el, r) {
    const resolved = resolvedElement(el, previewRecord(), 0);
    const p = mmToCanvasPx(el.x, el.y);
    const wPx = el.w * r.scale, hPx = el.h * r.scale;

    if (['text', 'serial', 'date'].includes(el.kind)) {
      ctx.fillStyle = el.backgroundColor;
      ctx.fillRect(p.x, p.y, wPx, hPx);
      ctx.fillStyle = el.color;
      const fontPx = Math.max(6, el.fontSize * (r.scale / 3.78));
      const weight = el.bold === 'bold' ? '700' : '400';
      ctx.font = `${weight} ${fontPx}px -apple-system, "Segoe UI", Arial, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.textAlign = el.align;
      let tx = p.x;
      if (el.align === 'center') tx = p.x + wPx / 2;
      if (el.align === 'right') tx = p.x + wPx;
      wrapText(resolved.content, tx, p.y, wPx, fontPx * 1.25);
    } else if (el.kind === 'qr') {
      drawQr(resolved, p.x, p.y, wPx, hPx);
    } else {
      drawBarcode(ctx, resolved, p.x, p.y, wPx, hPx);
    }
  }

  function wrapText(text, tx, ty, maxWidth, lineHeight) {
    const lines = String(text || '').split('\n');
    let y = ty;
    lines.forEach((line) => {
      const words = line.split(' ');
      let current = '';
      words.forEach((word) => {
        const test = current ? current + ' ' + word : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          ctx.fillText(current, tx, y);
          y += lineHeight;
          current = word;
        } else {
          current = test;
        }
      });
      ctx.fillText(current, tx, y);
      y += lineHeight;
    });
  }

  function drawQr(el, x, y, wPx, hPx) {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(el.content || '');
      qr.make();
      const modules = qr.getModuleCount();
      const size = Math.min(wPx, hPx);
      const offsetX = x + (wPx - size) / 2;
      const offsetY = y + (hPx - size) / 2;
      const cell = size / modules;
      ctx.fillStyle = '#fff';
      ctx.fillRect(offsetX, offsetY, size, size);
      ctx.fillStyle = '#111';
      for (let row = 0; row < modules; row++) {
        for (let col = 0; col < modules; col++) {
          if (qr.isDark(row, col)) {
            ctx.fillRect(offsetX + col * cell, offsetY + row * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
    } catch (err) {
      ctx.strokeStyle = '#d64545';
      ctx.strokeRect(x, y, wPx, hPx);
      ctx.fillStyle = '#d64545';
      ctx.font = '11px sans-serif';
      ctx.fillText(t('error.qr'), x + 4, y + hPx / 2);
    }
  }

  // Shared barcode painter used by the editor canvas, the print canvas and PNG export.
  function drawBarcode(target, el, x, y, w, h) {
    let result;
    try {
      result = code128.encode(el.content || '');
    } catch (err) {
      result = { valid: false, error: t('error.barcodePrefix', { msg: err.message }) };
    }
    if (!result.valid) {
      target.strokeStyle = '#d64545';
      target.lineWidth = 1;
      target.strokeRect(x, y, w, h);
      target.fillStyle = '#d64545';
      target.font = '11px sans-serif';
      target.textBaseline = 'top';
      target.fillText(result.error || t('error.barcode'), x + 4, y + h / 2 - 6);
      return;
    }

    const quietModules = 10;
    const totalModules = quietModules * 2 + result.moduleCount;
    const textH = el.showText ? Math.max(5, h * 0.25) : 0;
    const barH = h - textH;
    const moduleW = w / totalModules;

    target.fillStyle = '#fff';
    target.fillRect(x, y, w, h);
    target.fillStyle = '#111';
    let mx = x + quietModules * moduleW;
    for (let i = 0; i < result.bits.length; i++) {
      if (result.bits[i] === '1') {
        target.fillRect(mx, y, Math.max(0.5, moduleW), barH);
      }
      mx += moduleW;
    }

    if (el.showText && textH > 0) {
      target.fillStyle = '#111';
      target.textBaseline = 'top';
      target.textAlign = 'center';
      const fontPx = Math.max(7, Math.min(12, barH * 0.35));
      target.font = `${fontPx}px monospace`;
      target.fillText(result.readable, x + w / 2, y + barH + 2);
    }
  }

  // ---------- Element list ----------
  function kindLabel(kind) {
    if (kind === 'qr') return t('kind.qr');
    if (kind === 'barcode') return t('kind.barcode');
    if (kind === 'serial') return t('kind.serial');
    if (kind === 'date') return t('kind.date');
    return t('kind.text');
  }

  function renderElementList() {
    els.list.innerHTML = '';
    state.elements.forEach((el) => {
      const li = document.createElement('li');
      if (el.id === state.selectedId) li.classList.add('active');
      const kind = document.createElement('span');
      kind.className = 'el-kind';
      kind.textContent = kindLabel(el.kind);
      const label = document.createElement('span');
      label.className = 'el-label';
      label.textContent = elementText(el) || t('element.empty');
      li.appendChild(kind);
      li.appendChild(label);
      li.addEventListener('click', () => { state.selectedId = el.id; render(); });
      els.list.appendChild(li);
    });
  }

  // ---------- Inspector ----------
  function renderInspector() {
    const sel = getSelected();
    if (!sel) {
      els.inspectorEmpty.classList.remove('hidden');
      els.inspectorBody.classList.add('hidden');
      return;
    }
    els.inspectorEmpty.classList.add('hidden');
    els.inspectorBody.classList.remove('hidden');

    els.content.value = elementText(sel);
    els.x.value = round1(sel.x);
    els.y.value = round1(sel.y);
    els.w.value = round1(sel.w);
    els.h.value = round1(sel.h);
    els.fontSize.value = sel.fontSize;
    els.align.value = sel.align;
    els.bold.value = sel.bold;
    els.showText.checked = !!sel.showText;
    els.color.value = sel.color;
    els.backgroundColor.value = sel.backgroundColor;
    els.startNumber.value = sel.startNumber;
    els.step.value = sel.step;
    els.digits.value = sel.digits;
    els.prefix.value = sel.prefix;
    els.suffix.value = sel.suffix;
    els.dateFormat.value = sel.dateFormat;
    els.dateOffset.value = sel.dateOffset;

    const contentField = els.content.closest('.field');
    if (contentField) contentField.style.display = ['serial', 'date'].includes(sel.kind) ? 'none' : '';
    els.textProps.style.display = ['text', 'serial', 'date'].includes(sel.kind) ? '' : 'none';
    els.serialProps.style.display = sel.kind === 'serial' ? '' : 'none';
    els.dateProps.style.display = sel.kind === 'date' ? '' : 'none';
    els.barcodeProps.style.display = sel.kind === 'barcode' ? '' : 'none';
  }

  let pendingSnapshot = null;

  function bindInspector() {
    const updaters = [
      [els.content, (v, s) => { s.content = v; }],
      [els.x, (v, s) => { s.x = Math.max(0, Number(v) || 0); }],
      [els.y, (v, s) => { s.y = Math.max(0, Number(v) || 0); }],
      [els.w, (v, s) => { s.w = Math.max(5, Number(v) || 5); }],
      [els.h, (v, s) => { s.h = Math.max(5, Number(v) || 5); }],
      [els.fontSize, (v, s) => { s.fontSize = Number(v) || 12; }],
      [els.align, (v, s) => { s.align = v; }],
      [els.bold, (v, s) => { s.bold = v; }],
      [els.color, (v, s) => { s.color = v; }],
      [els.backgroundColor, (v, s) => { s.backgroundColor = v; }],
      [els.startNumber, (v, s) => { s.startNumber = Number(v) || 1; }],
      [els.step, (v, s) => { s.step = Number(v) || 1; }],
      [els.digits, (v, s) => { s.digits = Math.round(clamp(Number(v) || 4, 1, 12)); }],
      [els.prefix, (v, s) => { s.prefix = v; }],
      [els.suffix, (v, s) => { s.suffix = v; }],
      [els.dateFormat, (v, s) => { s.dateFormat = v; }],
      [els.dateOffset, (v, s) => { s.dateOffset = Number(v) || 0; }]
    ];
    updaters.forEach(([input, apply]) => {
      input.addEventListener('focus', () => { pendingSnapshot = snapshot(); });
      input.addEventListener('input', () => {
        const sel = getSelected();
        if (!sel) return;
        apply(input.value, sel);
        render();
      });
      input.addEventListener('change', () => {
        if (pendingSnapshot) {
          undoStack.push(pendingSnapshot);
          if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
          redoStack.length = 0;
          updateHistoryButtons();
          pendingSnapshot = null;
        }
      });
    });

    els.showText.addEventListener('focus', () => { pendingSnapshot = snapshot(); });
    els.showText.addEventListener('change', () => {
      const sel = getSelected();
      if (sel) sel.showText = els.showText.checked;
      if (pendingSnapshot) {
        undoStack.push(pendingSnapshot);
        redoStack.length = 0;
        updateHistoryButtons();
        pendingSnapshot = null;
      }
      render();
    });

    els.delete.addEventListener('click', deleteSelected);
    els.duplicate.addEventListener('click', duplicateSelected);
  }

  // ---------- Pointer drag ----------
  let drag = null; // { el, offsetX, offsetY, snapshot }

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }

  function hitTest(px, py) {
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const el = state.elements[i];
      const p = mmToCanvasPx(el.x, el.y);
      const r = labelPixelRect();
      const wPx = el.w * r.scale, hPx = el.h * r.scale;
      if (px >= p.x && px <= p.x + wPx && py >= p.y && py <= p.y + hPx) return el;
    }
    return null;
  }

  function initPointer() {
    canvas.addEventListener('mousedown', (e) => {
      const { x, y } = canvasPos(e);
      const hit = hitTest(x, y);
      if (hit) {
        state.selectedId = hit.id;
        const mm = pointerToMm(x, y);
        drag = { el: hit, offsetX: mm.x - hit.x, offsetY: mm.y - hit.y, snapshot: snapshot() };
        render();
      } else {
        state.selectedId = null;
        render();
      }
    });
    canvas.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const mm = pointerToMm(canvasPos(e).x, canvasPos(e).y);
      const margin = state.marginMm;
      drag.el.x = clamp(mm.x - drag.offsetX, margin, state.widthMm - drag.el.w - margin);
      drag.el.y = clamp(mm.y - drag.offsetY, margin, state.heightMm - drag.el.h - margin);
      render();
    });
    window.addEventListener('mouseup', () => {
      if (drag && drag.snapshot) {
        undoStack.push(drag.snapshot);
        if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
        redoStack.length = 0;
        updateHistoryButtons();
      }
      drag = null;
    });

    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const { x, y } = canvasPos(t);
      const hit = hitTest(x, y);
      if (hit) {
        state.selectedId = hit.id;
        const mm = pointerToMm(x, y);
        drag = { el: hit, offsetX: mm.x - hit.x, offsetY: mm.y - hit.y, snapshot: snapshot() };
        e.preventDefault();
        render();
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      if (!drag) return;
      const t = e.touches[0];
      const mm = pointerToMm(canvasPos(t).x, canvasPos(t).y);
      const margin = state.marginMm;
      drag.el.x = clamp(mm.x - drag.offsetX, margin, state.widthMm - drag.el.w - margin);
      drag.el.y = clamp(mm.y - drag.offsetY, margin, state.heightMm - drag.el.h - margin);
      e.preventDefault();
      render();
    }, { passive: false });
    window.addEventListener('touchend', () => {
      if (drag && drag.snapshot) {
        undoStack.push(drag.snapshot);
        if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
        redoStack.length = 0;
        updateHistoryButtons();
      }
      drag = null;
    });
  }

  // ---------- Persistence ----------
  function draftPayload() {
    return {
      app: 'thermal-label-designer',
      version: APP_VERSION,
      savedAt: new Date().toISOString(),
      widthMm: state.widthMm, heightMm: state.heightMm, marginMm: state.marginMm,
      dpi: state.dpi, elements: state.elements, nextId: state.nextId
    };
  }

  function applyDraftData(data, fromFile) {
    if (!data || typeof data !== 'object') throw new Error(t('error.invalidDraft'));
    state.widthMm = Number(data.widthMm) || 100;
    state.heightMm = Number(data.heightMm) || 60;
    state.marginMm = Number(data.marginMm) || 3;
    state.dpi = Number(data.dpi) || 203;
    state.elements = (Array.isArray(data.elements) ? data.elements : []).map(normalizeElement);
    state.nextId = Number(data.nextId) || state.elements.length + 1;
    state.selectedId = null;
    // Batch CSV records are working data only: a loaded draft starts clean.
    state.records = [];
    state.recordHeaders = [];
    renderRecordsPanel();
    els.width.value = state.widthMm;
    els.height.value = state.heightMm;
    els.margin.value = state.marginMm;
    els.dpi.value = state.dpi;
    render();
    flash(fromFile ? t('toast.jsonImported') : t('toast.draftLoaded'));
  }

  function saveDraft() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draftPayload()));
    flash(t('toast.draftSaved'));
  }

  function loadDraft() {
    let raw = localStorage.getItem(STORAGE_KEY);
    let migrated = false;
    if (!raw) {
      for (const key of LEGACY_STORAGE_KEYS) {
        raw = localStorage.getItem(key);
        if (raw) { migrated = true; break; }
      }
    }
    if (!raw) { flash(t('toast.noDraft')); return; }
    try {
      const data = JSON.parse(raw);
      applyDraftData(data, false);
      if (migrated) localStorage.setItem(STORAGE_KEY, raw);
    } catch (err) {
      flash(t('toast.loadDraftFailed', { msg: err.message }));
    }
  }

  function exportDraftJson() {
    const payload = draftPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'label-draft-' + timestamp() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash(t('toast.jsonExported'));
  }

  function importDraftJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        pushHistory();
        applyDraftData(JSON.parse(String(reader.result || '')), true);
      } catch (err) {
        flash(t('toast.importJsonFailed', { msg: err.message }));
      }
    };
    reader.readAsText(file);
  }

  function newDraft() {
    if (!confirm(t('confirm.newDraft'))) return;
    pushHistory();
    state.elements = []; state.selectedId = null; state.nextId = 1;
    state.records = []; state.recordHeaders = [];
    renderRecordsPanel();
    render();
  }

  // ---------- Batch records panel ----------
  function renderRecordsPanel() {
    const count = state.records.length;
    els.btnClearRecords.disabled = count === 0;
    els.fieldChips.innerHTML = '';
    if (!count) {
      els.recordsWrap.classList.add('hidden');
      els.recordsEmpty.classList.remove('hidden');
      els.recordsTable.innerHTML = '';
      els.fieldChips.innerHTML = '';
      return;
    }
    els.recordsEmpty.classList.add('hidden');
    els.recordsWrap.classList.remove('hidden');
    const active = activeRecords();
    const totalLabels = active.reduce((sum, r) => sum + clampCopies(r.copies), 0);
    els.batchStatus.textContent = t('batch.status', { active: active.length, total: count, labels: totalLabels });
    const more = state.records.length > MAX_PREVIEW_ROWS ? t('batch.meta.more', { n: MAX_PREVIEW_ROWS }) : '';
    els.recordsMeta.textContent = t('batch.meta', { headers: state.recordHeaders.join(', '), more: more });

    state.recordHeaders.forEach((h) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = '{' + h + '}';
      els.fieldChips.appendChild(chip);
    });

    const cols = state.recordHeaders.slice(0, MAX_PREVIEW_COLS);
    const rows = state.records.slice(0, MAX_PREVIEW_ROWS);
    els.recordsTable.innerHTML = '';

    const allSelected = state.records.every((r) => r.selected);
    const someSelected = state.records.some((r) => r.selected);

    const thead = document.createElement('tr');
    const headChkCell = document.createElement('th');
    const headChk = document.createElement('input');
    headChk.type = 'checkbox';
    headChk.title = t('batch.title.selectAll');
    headChk.checked = allSelected;
    headChk.indeterminate = !allSelected && someSelected;
    headChk.addEventListener('change', () => {
      state.records.forEach((r) => { r.selected = headChk.checked; });
      renderRecordsPanel();
    });
    headChkCell.appendChild(headChk);
    thead.appendChild(headChkCell);
    const copiesHead = document.createElement('th');
    copiesHead.textContent = t('batch.col.copies');
    copiesHead.title = t('batch.title.copiesCol');
    thead.appendChild(copiesHead);
    cols.forEach((h) => {
      const th = document.createElement('th');
      th.textContent = h;
      thead.appendChild(th);
    });
    els.recordsTable.appendChild(thead);

    rows.forEach((rec) => {
      const tr = document.createElement('tr');
      const chkCell = document.createElement('td');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.title = t('batch.title.rowCopies');
      chk.checked = rec.selected;
      chk.addEventListener('change', () => {
        rec.selected = chk.checked;
        renderRecordsPanel();
      });
      chkCell.appendChild(chk);
      tr.appendChild(chkCell);

      const copiesCell = document.createElement('td');
      const copiesInput = document.createElement('input');
      copiesInput.type = 'number';
      copiesInput.min = '1';
      copiesInput.max = '50';
      copiesInput.step = '1';
      copiesInput.className = 'row-copies';
      copiesInput.title = t('batch.title.rowCopiesInput');
      copiesInput.value = clampCopies(rec.copies);
      copiesInput.addEventListener('change', () => {
        rec.copies = clampCopies(copiesInput.value);
        renderRecordsPanel();
      });
      copiesCell.appendChild(copiesInput);
      tr.appendChild(copiesCell);

      cols.forEach((h) => {
        const td = document.createElement('td');
        td.textContent = rec.fields[h] == null ? '' : String(rec.fields[h]);
        td.title = td.textContent;
        tr.appendChild(td);
      });
      els.recordsTable.appendChild(tr);
    });
  }

  // Decode CSV bytes: UTF-8 (with or without BOM) first; Chinese Windows /
  // WPS often export CSV as GBK, so fall back to GBK when UTF-8 is invalid.
  function decodeCsvBytes(buffer) {
    const bytes = new Uint8Array(buffer);
    let start = 0;
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) start = 3;
    const slice = bytes.subarray(start);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(slice);
    } catch (e) {
      try {
        return new TextDecoder('gbk').decode(slice);
      } catch (e2) {
        return new TextDecoder('utf-8').decode(slice);
      }
    }
  }

  function importCsvFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseCsv(decodeCsvBytes(reader.result));
        if (!parsed.headers.length) { flash(t('toast.csvNoHeader')); return; }
        state.recordHeaders = parsed.headers;
        state.records = parsed.records;
        renderRecordsPanel();
        render();
        flash(t('toast.csvLoaded', { count: state.records.length }));
      } catch (err) {
        flash(t('toast.csvReadFailed', { msg: err.message }));
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function clearRecords() {
    state.records = [];
    state.recordHeaders = [];
    renderRecordsPanel();
    render();
    flash(t('toast.recordsCleared'));
  }

  // ---------- Export / Print ----------
  function renderPrintCanvas(record, slotIndex) {
    const pxPerMm = state.dpi / MM_PER_IN;
    const wPx = Math.round(state.widthMm * pxPerMm);
    const hPx = Math.round(state.heightMm * pxPerMm);
    const off = document.createElement('canvas');
    off.width = wPx; off.height = hPx;
    const octx = off.getContext('2d');
    octx.fillStyle = '#fff';
    octx.fillRect(0, 0, wPx, hPx);

    state.elements.forEach((el) => {
      const resolved = resolvedElement(el, record, slotIndex);
      const x = el.x * pxPerMm, y = el.y * pxPerMm;
      const w = el.w * pxPerMm, h = el.h * pxPerMm;
      if (['text', 'serial', 'date'].includes(el.kind)) {
        octx.fillStyle = el.backgroundColor;
        octx.fillRect(x, y, w, h);
        octx.fillStyle = el.color;
        const fontPx = Math.max(6, (el.fontSize * pxPerMm) / 2.835);
        const weight = el.bold === 'bold' ? '700' : '400';
        octx.font = `${weight} ${fontPx}px -apple-system, "Segoe UI", Arial, sans-serif`;
        octx.textBaseline = 'top';
        octx.textAlign = el.align;
        let tx = x;
        if (el.align === 'center') tx = x + w / 2;
        if (el.align === 'right') tx = x + w;
        wrapPrintText(octx, resolved.content, tx, y, w, fontPx * 1.25);
      } else if (el.kind === 'qr') {
        try {
          const qr = qrcode(0, 'M');
          qr.addData(resolved.content || ''); qr.make();
          const modules = qr.getModuleCount();
          const size = Math.min(w, h);
          const ox = x + (w - size) / 2, oy = y + (h - size) / 2;
          const cell = size / modules;
          octx.fillStyle = '#111';
          for (let r = 0; r < modules; r++) {
            for (let c = 0; c < modules; c++) {
              if (qr.isDark(r, c)) octx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
            }
          }
        } catch (err) { /* skip invalid QR on print canvas */ }
      } else {
        drawBarcode(octx, resolved, x, y, w, h);
      }
    });
    return off;
  }

  function wrapPrintText(octx, text, tx, ty, maxWidth, lineHeight) {
    const lines = String(text || '').split('\n');
    let y = ty;
    lines.forEach((line) => {
      const words = line.split(' ');
      let current = '';
      words.forEach((word) => {
        const test = current ? current + ' ' + word : word;
        if (octx.measureText(test).width > maxWidth && current) {
          octx.fillText(current, tx, y); y += lineHeight; current = word;
        } else current = test;
      });
      octx.fillText(current, tx, y); y += lineHeight;
    });
  }

  function preparePrint() {
    const root = $('print-root');
    root.innerHTML = '';
    let copies = Number(els.copies.value) || 1;
    copies = Math.max(1, Math.min(50, Math.round(copies)));
    els.copies.value = copies;
    const addLabel = (record, slotIndex) => {
      const wrap = document.createElement('div');
      wrap.className = 'print-label';
      wrap.style.setProperty('--print-w', state.widthMm + 'mm');
      wrap.style.setProperty('--print-h', state.heightMm + 'mm');
      wrap.appendChild(renderPrintCanvas(record, slotIndex));
      root.appendChild(wrap);
    };
    let slot = 0;
    if (state.records.length) {
      // Each selected record produces its own row-copies count of labels; the
      // global Copies input multiplies that count for the whole batch.
      activeRecords().forEach((rec) => {
        const rowCopies = clampCopies(rec.copies);
        for (let i = 0; i < copies; i++) {
          for (let c = 0; c < rowCopies; c++) { addLabel(rec.fields, slot); slot++; }
        }
      });
    } else {
      for (let i = 0; i < copies; i++) { addLabel(null, i); }
    }
  }

  function printLabel() {
    preparePrint();
    window.print();
  }

  function exportPdf() {
    preparePrint();
    window.print();
    flash(t('toast.pdfHint'));
  }

  function timestamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
      p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Local CSV template/sample. The file stores field values only; row selection
  // and per-record copies are interface state and are never written to CSV.
  const CSV_TEMPLATE_HEADERS = ['ProductName', 'SKU', 'Barcode', 'QRLink', 'Price', 'Note'];
  const CSV_SAMPLE_ROWS = [
    ['Apple, Red', 'SKU-001', '1234567890', 'https://example.com/labels/sku-001', '1.99', 'Fresh, crisp apples'],
    ['Banana', 'SKU-002', '2345678901', 'https://example.com/labels/sku-002', '0.99', 'Yellow fruit'],
    ['Grape "Sweet"', 'SKU-003', '3456789012', 'https://example.com/labels/sku-003', '2.49', 'Seedless bunch']
  ];

  function csvEscapeCell(value) {
    const s = String(value == null ? '' : value);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function buildCsv(rows) {
    return rows.map((cells) => cells.map(csvEscapeCell).join(',')).join('\r\n');
  }

  function downloadCsv(filename, rows) {
    const csv = '﻿' + buildCsv(rows); // BOM so Excel opens UTF-8 correctly.
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, filename);
  }

  function exportPng() {
    if (state.records.length) { exportBatchPng(); return; }
    const off = renderPrintCanvas(null, 0);
    off.toBlob((blob) => {
      if (!blob) { flash(t('toast.pngFailed')); return; }
      downloadBlob(blob, 'label-' + timestamp() + '.png');
    }, 'image/png');
  }

  // One PNG per produced label (including each record's row copies); staggered
  // downloads stay inside the browser's local download pipeline. No file system
  // or printer queue access.
  function exportBatchPng() {
    const ts = timestamp();
    const entries = [];
    activeRecords().forEach((rec) => {
      const rowCopies = clampCopies(rec.copies);
      for (let c = 0; c < rowCopies; c++) entries.push(rec);
    });
    const total = entries.length;
    const next = (index) => {
      if (index >= total) { flash(t('toast.pngBatchExported', { count: total })); return; }
      const off = renderPrintCanvas(entries[index].fields, index);
      off.toBlob((blob) => {
        if (blob) {
          const seq = String(index + 1).padStart(3, '0');
          downloadBlob(blob, 'label-record-' + seq + '-' + ts + '.png');
        }
        setTimeout(() => next(index + 1), 120);
      }, 'image/png');
    };
    next(0);
  }

  // ---------- Toast ----------
  function flash(msg) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1b253330;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;z-index:9999;';
      t.style.background = '#1b2533';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2200);
  }

  // ---------- Wiring ----------
  function bindLanguageSwitcher() {
    const langSelect = $('lang-select');
    if (!langSelect || !hasI18N) return;
    langSelect.value = window.I18N.getLocale();
    langSelect.addEventListener('change', () => {
      const locale = window.I18N.setLocale(langSelect.value);
      langSelect.value = locale;
      window.I18N.applyStatic(document);
      refreshPresetOptions();
      refreshTemplateOptions();
      renderRecordsPanel();
      render();
    });
  }

  function init() {
    initPresets();
    initTemplates();
    bindInspector();
    initPointer();
    bindLanguageSwitcher();
    if (hasI18N) window.I18N.applyStatic(document);

    $('add-text').addEventListener('click', () => addElement('text'));
    $('add-qr').addEventListener('click', () => addElement('qr'));
    $('add-barcode').addEventListener('click', () => addElement('barcode'));
    $('add-serial').addEventListener('click', () => addElement('serial'));
    $('add-date').addEventListener('click', () => addElement('date'));
    $('btn-save').addEventListener('click', saveDraft);
    $('btn-load').addEventListener('click', loadDraft);
    $('btn-export-json').addEventListener('click', exportDraftJson);
    $('btn-import-json').addEventListener('click', () => els.importFile.click());
    els.importFile.addEventListener('change', () => importDraftJson(els.importFile.files[0]));
    $('btn-new').addEventListener('click', newDraft);
    els.btnImportCsv.addEventListener('click', () => els.csvFile.click());
    els.csvFile.addEventListener('change', () => {
      importCsvFile(els.csvFile.files[0]);
      els.csvFile.value = '';
    });
    els.btnClearRecords.addEventListener('click', clearRecords);
    $('btn-download-template').addEventListener('click', () => {
      downloadCsv('label-csv-template.csv', [CSV_TEMPLATE_HEADERS]);
    });
    $('btn-download-sample').addEventListener('click', () => {
      downloadCsv('label-csv-sample.csv', [CSV_TEMPLATE_HEADERS, ...CSV_SAMPLE_ROWS]);
    });
    $('btn-print').addEventListener('click', printLabel);
    $('btn-export-pdf').addEventListener('click', exportPdf);
    $('btn-export-png').addEventListener('click', exportPng);
    els.undo.addEventListener('click', undo);
    els.redo.addEventListener('click', redo);

    $('btn-align-left').addEventListener('click', () => alignSelected('left'));
    $('btn-align-hcenter').addEventListener('click', () => alignSelected('hcenter'));
    $('btn-align-right').addEventListener('click', () => alignSelected('right'));
    $('btn-align-top').addEventListener('click', () => alignSelected('top'));
    $('btn-align-vcenter').addEventListener('click', () => alignSelected('vcenter'));
    $('btn-align-bottom').addEventListener('click', () => alignSelected('bottom'));
    $('btn-layer-up').addEventListener('click', () => moveLayer(1));
    $('btn-layer-down').addEventListener('click', () => moveLayer(-1));

    [els.width, els.height, els.margin, els.dpi].forEach((input) =>
      input.addEventListener('input', render)
    );

    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); redo(); }
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW register failed:', err));
      });
    }

    updateHistoryButtons();
    render();

    // Local test hook: no network access, exposes pure parsing helpers for
    // headless acceptance checks. Not used by the UI workflow.
    window.__labelStudioTest = {
      parseCsv,
      decodeCsvBytes,
      expandPlaceholders,
      recordCount: () => state.records.length,
      elementCount: () => state.elements.length,
      // Rendering probes for headless acceptance; do not open the print dialog.
      renderLabel: (record, slot) => {
        const c = renderPrintCanvas(record, slot);
        return { width: c.width, height: c.height };
      },
      prepareLabels: () => {
        preparePrint();
        return document.querySelectorAll('#print-root .print-label').length;
      },
      loadRecords: (csvText) => {
        const parsed = parseCsv(csvText);
        state.recordHeaders = parsed.headers;
        state.records = parsed.records;
        renderRecordsPanel();
        render();
        return state.records.length;
      },
      loadDraftJson: (jsonText) => {
        applyDraftData(JSON.parse(String(jsonText || '')), true);
        return state.records.length;
      },
      activeCount: () => activeRecords().length,
      setRecordSelected: (index, selected) => {
        if (state.records[index]) state.records[index].selected = !!selected;
        renderRecordsPanel();
        return activeRecords().length;
      },
      selectAll: (selected) => {
        state.records.forEach((r) => { r.selected = !!selected; });
        renderRecordsPanel();
        return activeRecords().length;
      },
      setRecordCopies: (index, copies) => {
        if (state.records[index]) state.records[index].copies = clampCopies(copies);
        renderRecordsPanel();
        return state.records[index] ? state.records[index].copies : 0;
      },
      recordCopies: (index) => (state.records[index] ? state.records[index].copies : 0),
      activeLabelCount: () => activeRecords().reduce((sum, r) => sum + clampCopies(r.copies), 0),
      templateCsv: () => buildCsv([CSV_TEMPLATE_HEADERS]),
      sampleCsv: () => buildCsv([CSV_TEMPLATE_HEADERS, ...CSV_SAMPLE_ROWS])
    };
  }

  document.addEventListener('DOMContentLoaded', init);
})();
