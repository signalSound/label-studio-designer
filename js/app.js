/* Label Studio v1.1 — thermal label designer (plain JS, no build step).
 * All drafts persist to localStorage only.
 * QR generation: local MIT qrcode-generator. Code128: self-contained local encoder.
 */
(function () {
  'use strict';

  // ---------- Constants ----------
  const MM_PER_IN = 25.4;
  const STORAGE_KEY = 'label-studio-mvp-draft-v1.1';
  const LEGACY_STORAGE_KEY = 'label-studio-mvp-draft-v1';
  const HISTORY_LIMIT = 50;

  // Common thermal / shipping label presets. Sizes in mm.
  const PRESETS = [
    { name: 'Custom', w: 100, h: 60 },
    { name: 'Shipping 100 × 150 mm (A6)', w: 100, h: 150 },
    { name: 'Shipping 102 × 152 mm (4 × 6 in)', w: 102, h: 152 },
    { name: 'Address 100 × 60 mm', w: 100, h: 60 },
    { name: 'Address 90 × 50 mm', w: 90, h: 50 },
    { name: 'Small price tag 50 × 30 mm', w: 50, h: 30 },
    { name: 'Rollo/Printer 57 × 32 mm (roll)', w: 57, h: 32 },
    { name: 'Jewelry/label 40 × 30 mm', w: 40, h: 30 },
    { name: 'Name badge 90 × 55 mm', w: 90, h: 55 },
    { name: 'Square sticker 60 × 60 mm', w: 60, h: 60 }
  ];

  // ---------- State ----------
  // Element: { id, kind: 'text'|'qr'|'barcode', content, x, y, w, h,
  //            fontSize, align, bold, showText }
  const state = {
    widthMm: 100,
    heightMm: 60,
    marginMm: 3,
    dpi: 203,
    elements: [],
    selectedId: null,
    nextId: 1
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
    showText: $('el-show-text'),
    delete: $('btn-delete-el'),
    duplicate: $('btn-duplicate-el'),
    undo: $('btn-undo'),
    redo: $('btn-redo'),
    template: $('template-select'),
    applyTemplate: $('btn-apply-template')
  };

  // ---------- Helpers ----------
  function mmToPx(mm, dpi) { return (mm / MM_PER_IN) * dpi; }

  function getSelected() {
    return state.elements.find((e) => e.id === state.selectedId) || null;
  }

  function uid() { return 'el' + (state.nextId++); }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function round1(n) { return Math.round(n * 10) / 10; }

  function normalizeElement(el) {
    el.kind = ['text', 'qr', 'barcode'].includes(el.kind) ? el.kind : 'text';
    el.content = String(el.content == null ? '' : el.content);
    el.x = Number(el.x) || 0;
    el.y = Number(el.y) || 0;
    el.w = Number(el.w) || 25;
    el.h = Number(el.h) || 25;
    el.fontSize = Number(el.fontSize) || 12;
    el.align = ['left', 'center', 'right'].includes(el.align) ? el.align : 'left';
    el.bold = el.bold === 'bold' ? 'bold' : 'normal';
    if (typeof el.showText !== 'boolean') el.showText = true;
    return el;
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
      opt.textContent = p.name;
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

  function syncSizeInputs() {
    state.widthMm = Number(els.width.value) || state.widthMm;
    state.heightMm = Number(els.height.value) || state.heightMm;
    state.marginMm = Number(els.margin.value) || 0;
    state.dpi = Number(els.dpi.value);
  }

  // ---------- Layout templates ----------
  const TEMPLATES = [
    {
      id: 'title-barcode',
      name: 'Title + Barcode',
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
      name: 'Title + QR',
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
      name: 'Address block',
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
      name: 'Price tag',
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
    }
  ];

  function initTemplates() {
    TEMPLATES.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.name;
      els.template.appendChild(opt);
    });
    els.applyTemplate.addEventListener('click', applyTemplate);
  }

  function applyTemplate() {
    const t = TEMPLATES.find((x) => x.id === els.template.value);
    if (!t) return;
    if (state.elements.length && !confirm('Replace the current elements with this layout template?')) return;
    pushHistory();
    state.elements = t.build(state.marginMm, state.widthMm, state.heightMm)
      .map((e) => normalizeElement(Object.assign(e, { id: uid() })));
    state.selectedId = state.elements.length ? state.elements[0].id : null;
    render();
  }

  // ---------- Elements ----------
  function makeElement(kind, overrides) {
    const defaults = {
      content: kind === 'text' ? 'Label text' : kind === 'qr' ? 'https://example.com' : '1234567890',
      x: state.marginMm + 5,
      y: state.marginMm + 5,
      w: kind === 'text' ? 60 : 25,
      h: kind === 'text' ? 12 : 25,
      fontSize: 12,
      align: 'left',
      bold: 'normal',
      showText: true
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
    const p = mmToCanvasPx(el.x, el.y);
    const wPx = el.w * r.scale, hPx = el.h * r.scale;

    if (el.kind === 'text') {
      ctx.fillStyle = '#111';
      const fontPx = Math.max(6, el.fontSize * (r.scale / 3.78));
      const weight = el.bold === 'bold' ? '700' : '400';
      ctx.font = `${weight} ${fontPx}px -apple-system, "Segoe UI", Arial, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.textAlign = el.align;
      let tx = p.x;
      if (el.align === 'center') tx = p.x + wPx / 2;
      if (el.align === 'right') tx = p.x + wPx;
      wrapText(el.content, tx, p.y, wPx, fontPx * 1.25);
    } else if (el.kind === 'qr') {
      drawQr(el, p.x, p.y, wPx, hPx);
    } else {
      drawBarcode(ctx, el, p.x, p.y, wPx, hPx);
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
      ctx.fillText('QR error', x + 4, y + hPx / 2);
    }
  }

  // Shared barcode painter used by the editor canvas, the print canvas and PNG export.
  function drawBarcode(target, el, x, y, w, h) {
    let result;
    try {
      result = code128.encode(el.content || '');
    } catch (err) {
      result = { valid: false, error: 'Barcode error: ' + err.message };
    }
    if (!result.valid) {
      target.strokeStyle = '#d64545';
      target.lineWidth = 1;
      target.strokeRect(x, y, w, h);
      target.fillStyle = '#d64545';
      target.font = '11px sans-serif';
      target.textBaseline = 'top';
      target.fillText(result.error || 'Barcode error', x + 4, y + h / 2 - 6);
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
  function renderElementList() {
    els.list.innerHTML = '';
    state.elements.forEach((el) => {
      const li = document.createElement('li');
      if (el.id === state.selectedId) li.classList.add('active');
      const kind = document.createElement('span');
      kind.className = 'el-kind';
      kind.textContent = el.kind === 'text' ? 'Text' : el.kind === 'qr' ? 'QR' : 'Barcode';
      const label = document.createElement('span');
      label.className = 'el-label';
      label.textContent = el.content || '(empty)';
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

    els.content.value = sel.content;
    els.x.value = round1(sel.x);
    els.y.value = round1(sel.y);
    els.w.value = round1(sel.w);
    els.h.value = round1(sel.h);
    els.fontSize.value = sel.fontSize;
    els.align.value = sel.align;
    els.bold.value = sel.bold;
    els.showText.checked = !!sel.showText;

    els.textProps.style.display = sel.kind === 'text' ? '' : 'none';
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
      [els.bold, (v, s) => { s.bold = v; }]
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
  function saveDraft() {
    const payload = {
      widthMm: state.widthMm, heightMm: state.heightMm, marginMm: state.marginMm,
      dpi: state.dpi, elements: state.elements, nextId: state.nextId
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    flash('Draft saved locally.');
  }

  function loadDraft() {
    let raw = localStorage.getItem(STORAGE_KEY);
    let migrated = false;
    if (!raw) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      migrated = !!raw;
    }
    if (!raw) { flash('No saved draft found.'); return; }
    try {
      const data = JSON.parse(raw);
      state.widthMm = data.widthMm; state.heightMm = data.heightMm;
      state.marginMm = data.marginMm; state.dpi = data.dpi;
      state.elements = (data.elements || []).map(normalizeElement);
      state.nextId = data.nextId || 1;
      state.selectedId = null;
      els.width.value = state.widthMm; els.height.value = state.heightMm;
      els.margin.value = state.marginMm; els.dpi.value = state.dpi;
      if (migrated) localStorage.setItem(STORAGE_KEY, raw);
      render();
      flash(migrated ? 'Draft migrated from the previous version and loaded.' : 'Draft loaded.');
    } catch (err) {
      flash('Could not load draft: ' + err.message);
    }
  }

  function newDraft() {
    if (!confirm('Start a new blank label? Unsaved changes will be lost.')) return;
    pushHistory();
    state.elements = []; state.selectedId = null; state.nextId = 1;
    render();
  }

  // ---------- Export / Print ----------
  function renderPrintCanvas() {
    const pxPerMm = state.dpi / MM_PER_IN;
    const wPx = Math.round(state.widthMm * pxPerMm);
    const hPx = Math.round(state.heightMm * pxPerMm);
    const off = document.createElement('canvas');
    off.width = wPx; off.height = hPx;
    const octx = off.getContext('2d');
    octx.fillStyle = '#fff';
    octx.fillRect(0, 0, wPx, hPx);

    state.elements.forEach((el) => {
      const x = el.x * pxPerMm, y = el.y * pxPerMm;
      const w = el.w * pxPerMm, h = el.h * pxPerMm;
      if (el.kind === 'text') {
        octx.fillStyle = '#111';
        const fontPx = Math.max(6, (el.fontSize * pxPerMm) / 2.835);
        const weight = el.bold === 'bold' ? '700' : '400';
        octx.font = `${weight} ${fontPx}px -apple-system, "Segoe UI", Arial, sans-serif`;
        octx.textBaseline = 'top';
        octx.textAlign = el.align;
        let tx = x;
        if (el.align === 'center') tx = x + w / 2;
        if (el.align === 'right') tx = x + w;
        wrapPrintText(octx, el.content, tx, y, w, fontPx * 1.25);
      } else if (el.kind === 'qr') {
        try {
          const qr = qrcode(0, 'M');
          qr.addData(el.content || ''); qr.make();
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
        drawBarcode(octx, el, x, y, w, h);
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
    for (let i = 0; i < copies; i++) {
      const wrap = document.createElement('div');
      wrap.className = 'print-label';
      wrap.style.setProperty('--print-w', state.widthMm + 'mm');
      wrap.style.setProperty('--print-h', state.heightMm + 'mm');
      wrap.appendChild(renderPrintCanvas());
      root.appendChild(wrap);
    }
  }

  function printLabel() {
    preparePrint();
    window.print();
  }

  function exportPdf() {
    preparePrint();
    window.print();
    flash('In the print dialog, choose "Save as PDF" as the destination.');
  }

  function timestamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
      p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function exportPng() {
    const off = renderPrintCanvas();
    off.toBlob((blob) => {
      if (!blob) { flash('PNG export failed.'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'label-' + timestamp() + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      flash('PNG exported.');
    }, 'image/png');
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
  function init() {
    initPresets();
    initTemplates();
    bindInspector();
    initPointer();

    $('add-text').addEventListener('click', () => addElement('text'));
    $('add-qr').addEventListener('click', () => addElement('qr'));
    $('add-barcode').addEventListener('click', () => addElement('barcode'));
    $('btn-save').addEventListener('click', saveDraft);
    $('btn-load').addEventListener('click', loadDraft);
    $('btn-new').addEventListener('click', newDraft);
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
  }

  document.addEventListener('DOMContentLoaded', init);
})();
