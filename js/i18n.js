/* Thermal Label Designer — i18n (plain JS, no build step).
 * English is the default; Simplified Chinese (zh-CN) is the second locale.
 * Only interface labels, preset/template names, status messages, prompts and
 * buttons are translated. User-entered label text, prefix/suffix and CSV
 * record values are never touched.
 */
(function () {
  'use strict';

  const LOCALES = ['en', 'zh-CN'];
  const DEFAULT_LOCALE = 'en';
  const STORAGE_KEY = 'label-studio-mvp-locale';

  const DICTIONARIES = {
    en: {
      // Top bar
      'app.tagline': 'Offline-first thermal and shipping label designer · v1.3',
      'btn.new': 'New',
      'btn.save': 'Save draft',
      'btn.load': 'Load',
      'btn.exportJson': 'Export JSON',
      'btn.importJson': 'Import JSON',
      'btn.undo': 'Undo',
      'btn.redo': 'Redo',
      'btn.exportPng': 'Export PNG',
      'btn.exportPdf': 'Export PDF',
      'btn.copies': 'Copies',
      'btn.print': 'Print label',
      'lang.label': 'Language',

      // Left panel — label size
      'section.size': 'Label size',
      'field.preset': 'Preset',
      'field.width': 'Width (mm)',
      'field.height': 'Height (mm)',
      'field.margin': 'Margin (mm)',
      'field.dpi': 'DPI',
      'dpi.203': '203 (standard)',
      'dpi.300': '300 (high resolution)',

      // Layout template
      'section.template': 'Layout template',
      'field.template': 'Template',
      'btn.applyTemplate': 'Apply template',

      // Elements
      'section.elements': 'Elements',
      'btn.addText': '+ Text',
      'btn.addQr': '+ QR code',
      'btn.addBarcode': '+ Barcode',
      'btn.addSerial': '+ Serial',
      'btn.addDate': '+ Date',

      // Batch records
      'section.batch': 'Batch records (CSV)',
      'btn.importCsv': 'Import CSV…',
      'btn.clearRecords': 'Clear',
      'btn.downloadTemplate': 'Download CSV template',
      'btn.downloadSample': 'Sample CSV',
      'batch.emptyTitle': 'No CSV records loaded',
      'batch.emptyHint': 'Import a CSV with a header row, then use {field} placeholders in text, QR or barcode content. Records stay on this device.',
      'batch.status': '{active} of {total} record(s) selected; row Copies sets how many labels each record produces ({labels} label(s) total).',
      'batch.meta': 'Columns: {headers}{more}',
      'batch.meta.more': ' · showing first {n} rows',
      'batch.col.copies': 'Copies',
      'batch.title.selectAll': 'Select all records',
      'batch.title.copiesCol': 'Labels produced for this record (1–50)',
      'batch.title.rowCopies': 'Include this record in batch output',
      'batch.title.rowCopiesInput': 'Copies for this record (1–50)',

      // Inspector
      'section.inspector': 'Inspector',
      'inspector.empty': 'Select an element on the canvas to edit it.',
      'field.content': 'Caption / content',
      'field.x': 'X (mm)',
      'field.y': 'Y (mm)',
      'field.w': 'W (mm)',
      'field.h': 'H (mm)',
      'field.fontSize': 'Font size (pt)',
      'field.align': 'Align',
      'align.left': 'Left',
      'align.center': 'Center',
      'align.right': 'Right',
      'field.weight': 'Weight',
      'weight.regular': 'Regular',
      'weight.bold': 'Bold',
      'field.textColor': 'Text color',
      'field.background': 'Background',
      'field.startNumber': 'Start number',
      'field.step': 'Step',
      'field.digits': 'Digits',
      'field.prefix': 'Prefix',
      'field.suffix': 'Suffix',
      'field.dateFormat': 'Date format',
      'field.dateOffset': 'Offset days',
      'field.showText': 'Show human-readable text under barcode',
      'group.alignLabel': 'Align to label',
      'group.layerElement': 'Layer & element',
      'btn.alignLeft': '⇤ Left',
      'btn.alignHcenter': '⇷ Center',
      'btn.alignRight': 'Right ⇥',
      'btn.alignTop': '⇥ Top',
      'btn.alignVcenter': '⇕ Middle',
      'btn.alignBottom': 'Bottom ⇤',
      'btn.layerUp': 'Bring forward',
      'btn.layerDown': 'Send backward',
      'btn.duplicate': 'Duplicate',
      'btn.deleteElement': 'Delete element',
      'title.alignLeft': 'Align left',
      'title.alignHcenter': 'Horizontal center',
      'title.alignRight': 'Align right',
      'title.alignTop': 'Align top',
      'title.alignVcenter': 'Vertical center',
      'title.alignBottom': 'Align bottom',

      // Element kinds (list labels)
      'kind.text': 'Text',
      'kind.qr': 'QR',
      'kind.barcode': 'Barcode',
      'kind.serial': 'Serial',
      'kind.date': 'Date',
      'element.empty': '(empty)',

      // Canvas hint / footer
      'canvas.hint': 'Drag an element to move it. Select it to adjust position, size and content in the inspector.',
      'footer.local': 'All drafts are stored locally in your browser only. No account, no upload, no printer driver included.',

      // Confirm prompts
      'confirm.applyTemplate': 'Replace the current elements with this layout template?',
      'confirm.newDraft': 'Start a new blank label? Unsaved changes will be lost.',

      // Toast / status messages
      'toast.draftLoaded': 'Draft loaded.',
      'toast.jsonImported': 'JSON draft imported.',
      'toast.draftSaved': 'Draft saved locally.',
      'toast.noDraft': 'No saved draft found.',
      'toast.loadDraftFailed': 'Could not load draft: {msg}',
      'toast.jsonExported': 'Draft JSON exported.',
      'toast.importJsonFailed': 'Could not import JSON: {msg}',
      'toast.csvNoHeader': 'CSV has no header row.',
      'toast.csvLoaded': 'Loaded {count} record(s) from CSV.',
      'toast.csvReadFailed': 'Could not read CSV: {msg}',
      'toast.recordsCleared': 'Batch records cleared.',
      'toast.pdfHint': 'In the print dialog, choose "Save as PDF" as the destination.',
      'toast.pngFailed': 'PNG export failed.',
      'toast.pngBatchExported': 'Exported {count} PNG labels.',
      'error.invalidDraft': 'Invalid draft file.',
      'error.qr': 'QR error',
      'error.barcode': 'Barcode error',
      'error.barcodePrefix': 'Barcode error: {msg}',

      // Preset names (select option labels only; sizes in mm stay in the name)
      'preset.custom': 'Custom',
      'preset.shippingA6': 'Shipping 100 × 150 mm (A6)',
      'preset.shipping4x6': 'Shipping 102 × 152 mm (4 × 6 in)',
      'preset.address100x60': 'Address 100 × 60 mm',
      'preset.address90x50': 'Address 90 × 50 mm',
      'preset.priceTag50x30': 'Small price tag 50 × 30 mm',
      'preset.roll57x32': 'Rollo/Printer 57 × 32 mm (roll)',
      'preset.jewelry40x30': 'Jewelry/label 40 × 30 mm',
      'preset.nameBadge90x55': 'Name badge 90 × 55 mm',
      'preset.sticker60x60': 'Square sticker 60 × 60 mm',

      // Layout template names
      'template.titleBarcode': 'Title + Barcode',
      'template.titleQr': 'Title + QR',
      'template.addressBlock': 'Address block',
      'template.priceTag': 'Price tag',
      'template.shippingParcel': 'Shipping parcel',
      'template.productLabel': 'Product price label',
      'template.shelfLocation': 'Warehouse shelf',
      'template.assetTag': 'Asset tag'
    },

    'zh-CN': {
      // Top bar
      'app.tagline': '离线优先的热敏与物流面单设计器 · v1.3',
      'btn.new': '新建',
      'btn.save': '保存草稿',
      'btn.load': '载入',
      'btn.exportJson': '导出 JSON',
      'btn.importJson': '导入 JSON',
      'btn.undo': '撤销',
      'btn.redo': '重做',
      'btn.exportPng': '导出 PNG',
      'btn.exportPdf': '导出 PDF',
      'btn.copies': '份数',
      'btn.print': '打印标签',
      'lang.label': '语言',

      // Left panel — label size
      'section.size': '标签尺寸',
      'field.preset': '预设',
      'field.width': '宽度 (mm)',
      'field.height': '高度 (mm)',
      'field.margin': '边距 (mm)',
      'field.dpi': 'DPI',
      'dpi.203': '203（标准）',
      'dpi.300': '300（高分辨率）',

      // Layout template
      'section.template': '布局模板',
      'field.template': '模板',
      'btn.applyTemplate': '应用模板',

      // Elements
      'section.elements': '元素',
      'btn.addText': '+ 文本',
      'btn.addQr': '+ 二维码',
      'btn.addBarcode': '+ 条形码',
      'btn.addSerial': '+ 序列号',
      'btn.addDate': '+ 日期',

      // Batch records
      'section.batch': '批次记录 (CSV)',
      'btn.importCsv': '导入 CSV…',
      'btn.clearRecords': '清空',
      'btn.downloadTemplate': '下载 CSV 模板',
      'btn.downloadSample': '示例 CSV',
      'batch.emptyTitle': '尚未载入 CSV 记录',
      'batch.emptyHint': '导入含表头行的 CSV，然后在文本、二维码或条形码内容中使用 {field} 占位符。记录仅保存在本设备上。',
      'batch.status': '已选择 {active} / 共 {total} 条记录；每行“份数”决定该记录生成多少张标签（共 {labels} 张）。',
      'batch.meta': '列：{headers}{more}',
      'batch.meta.more': ' · 仅显示前 {n} 行',
      'batch.col.copies': '份数',
      'batch.title.selectAll': '全选记录',
      'batch.title.copiesCol': '该记录生成的标签数量（1–50）',
      'batch.title.rowCopies': '在批次输出中包含此记录',
      'batch.title.rowCopiesInput': '该记录的份数（1–50）',

      // Inspector
      'section.inspector': '检查器',
      'inspector.empty': '在画布上选择一个元素即可编辑。',
      'field.content': '标题 / 内容',
      'field.x': 'X (mm)',
      'field.y': 'Y (mm)',
      'field.w': '宽 (mm)',
      'field.h': '高 (mm)',
      'field.fontSize': '字号 (pt)',
      'field.align': '对齐',
      'align.left': '左对齐',
      'align.center': '居中',
      'align.right': '右对齐',
      'field.weight': '粗细',
      'weight.regular': '常规',
      'weight.bold': '加粗',
      'field.textColor': '文字颜色',
      'field.background': '背景',
      'field.startNumber': '起始编号',
      'field.step': '步长',
      'field.digits': '位数',
      'field.prefix': '前缀',
      'field.suffix': '后缀',
      'field.dateFormat': '日期格式',
      'field.dateOffset': '偏移天数',
      'field.showText': '在条形码下方显示可读文字',
      'group.alignLabel': '对齐到标签',
      'group.layerElement': '图层与元素',
      'btn.alignLeft': '⇤ 左对齐',
      'btn.alignHcenter': '⇷ 水平居中',
      'btn.alignRight': '右对齐 ⇥',
      'btn.alignTop': '⇥ 顶部对齐',
      'btn.alignVcenter': '⇕ 垂直居中',
      'btn.alignBottom': '底部对齐 ⇤',
      'btn.layerUp': '上移一层',
      'btn.layerDown': '下移一层',
      'btn.duplicate': '复制',
      'btn.deleteElement': '删除元素',
      'title.alignLeft': '左对齐',
      'title.alignHcenter': '水平居中',
      'title.alignRight': '右对齐',
      'title.alignTop': '顶部对齐',
      'title.alignVcenter': '垂直居中',
      'title.alignBottom': '底部对齐',

      // Element kinds (list labels)
      'kind.text': '文本',
      'kind.qr': '二维码',
      'kind.barcode': '条形码',
      'kind.serial': '序列号',
      'kind.date': '日期',
      'element.empty': '（空）',

      // Canvas hint / footer
      'canvas.hint': '拖动元素可移动位置；选中后可在检查器中调整位置、尺寸和内容。',
      'footer.local': '所有草稿仅保存在本地浏览器中，无需账号，不上传，也不包含打印机驱动。',

      // Confirm prompts
      'confirm.applyTemplate': '确定用此布局模板替换当前元素吗？',
      'confirm.newDraft': '开始新建空白标签？未保存的修改将丢失。',

      // Toast / status messages
      'toast.draftLoaded': '草稿已载入。',
      'toast.jsonImported': 'JSON 草稿已导入。',
      'toast.draftSaved': '草稿已保存到本地。',
      'toast.noDraft': '未找到已保存的草稿。',
      'toast.loadDraftFailed': '无法载入草稿：{msg}',
      'toast.jsonExported': '草稿 JSON 已导出。',
      'toast.importJsonFailed': '无法导入 JSON：{msg}',
      'toast.csvNoHeader': 'CSV 没有表头行。',
      'toast.csvLoaded': '已从 CSV 载入 {count} 条记录。',
      'toast.csvReadFailed': '无法读取 CSV：{msg}',
      'toast.recordsCleared': '批次记录已清空。',
      'toast.pdfHint': '在打印对话框中，目标选择“另存为 PDF”。',
      'toast.pngFailed': 'PNG 导出失败。',
      'toast.pngBatchExported': '已导出 {count} 张 PNG 标签。',
      'error.invalidDraft': '草稿文件无效。',
      'error.qr': '二维码错误',
      'error.barcode': '条形码错误',
      'error.barcodePrefix': '条形码错误：{msg}',

      // Preset names
      'preset.custom': '自定义',
      'preset.shippingA6': '物流面单 100 × 150 mm (A6)',
      'preset.shipping4x6': '物流面单 102 × 152 mm (4 × 6 英寸)',
      'preset.address100x60': '地址标签 100 × 60 mm',
      'preset.address90x50': '地址标签 90 × 50 mm',
      'preset.priceTag50x30': '小价格标签 50 × 30 mm',
      'preset.roll57x32': '卷式打印机 57 × 32 mm',
      'preset.jewelry40x30': '首饰标签 40 × 30 mm',
      'preset.nameBadge90x55': '胸牌 90 × 55 mm',
      'preset.sticker60x60': '方形贴纸 60 × 60 mm',

      // Layout template names
      'template.titleBarcode': '标题 + 条形码',
      'template.titleQr': '标题 + 二维码',
      'template.addressBlock': '地址块',
      'template.priceTag': '价格标签',
      'template.shippingParcel': '包裹面单',
      'template.productLabel': '商品价格标签',
      'template.shelfLocation': '仓库货架标签',
      'template.assetTag': '资产标签'
    }
  };

  let currentLocale = DEFAULT_LOCALE;

  function resolveLocale(lang) {
    if (typeof lang === 'string' && DICTIONARIES[lang]) return lang;
    if (typeof navigator !== 'undefined' && navigator.language) {
      const nav = navigator.language;
      if (DICTIONARIES[nav]) return nav;
      const base = nav.split('-')[0];
      if (base === 'zh') return 'zh-CN';
      if (DICTIONARIES[base]) return base;
    }
    return DEFAULT_LOCALE;
  }

  function initLocale() {
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (e) { /* private mode */ }
    currentLocale = resolveLocale(saved);
  }

  function t(key, vars) {
    const dict = DICTIONARIES[currentLocale] || DICTIONARIES[DEFAULT_LOCALE];
    let text = dict[key] != null ? dict[key] : (DICTIONARIES[DEFAULT_LOCALE][key] != null ? DICTIONARIES[DEFAULT_LOCALE][key] : key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((k) => {
        text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k] == null ? '' : vars[k]));
      });
    }
    return text;
  }

  function getLocale() { return currentLocale; }

  function setLocale(locale) {
    currentLocale = resolveLocale(locale);
    try { localStorage.setItem(STORAGE_KEY, currentLocale); } catch (e) { /* private mode */ }
    return currentLocale;
  }

  // Translate every element carrying a data-i18n attribute in the static
  // chrome. Buttons/labels use data-i18n for text; title/tooltip uses
  // data-i18n-title; inputs/selects use data-i18n-placeholder where needed.
  function applyStatic(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const text = t(key);
      if (el.tagName === 'INPUT' && el.type === 'text') { el.value = text; }
      else { el.textContent = text; }
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.title = t(el.getAttribute('data-i18n-title'));
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
    });
  }

  initLocale();

  window.I18N = {
    LOCALES: LOCALES,
    DEFAULT_LOCALE: DEFAULT_LOCALE,
    STORAGE_KEY: STORAGE_KEY,
    t: t,
    getLocale: getLocale,
    setLocale: setLocale,
    applyStatic: applyStatic
  };
})();
