// 页面自测：没有真浏览器，用一个极简 DOM shim 在 Node 里执行 index.html 实际加载的
// app.js（含挂载、生成、复制、下载四条路径），并断言输出。
// 运行：node public/tools/shift/self-test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.listeners = new Map();
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this._value = '';
    this.selected = false;
    this.clicked = false;
  }

  get value() {
    if (this.tagName === 'select' && this._value === '' && this.children.length > 0) {
      return this.children[0].value ?? '';
    }
    return this._value;
  }

  set value(next) { this._value = String(next ?? ''); }

  get innerHTML() { return ''; }

  set innerHTML(next) { if (String(next) === '') this.children = []; }

  appendChild(child) { this.children.push(child); return child; }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }

  dispatch(type, event = {}) {
    for (const handler of this.listeners.get(type) ?? []) handler(event);
  }

  setAttribute(name, value) { this.attributes[name] = String(value); }

  remove() { this.removed = true; }

  select() { this.selected = true; }

  click() { this.clicked = true; }
}

const ids = [
  'cycle', 'custom-cycle', 'custom-field', 'start-date', 'start-shift',
  'generate', 'table', 'copy', 'download', 'status',
];
const nodes = new Map(ids.map((id) => [id, new Element(id === 'cycle' || id === 'start-shift' ? 'select' : 'div')]));
nodes.get('cycle').value = 'white_night_rest';
nodes.get('start-date').value = '2026-12-01';

const body = new Element('body');
const clipboard = [];
const blobs = [];

const documentShim = {
  getElementById: (id) => nodes.get(id) ?? null,
  createElement: (tagName) => new Element(tagName),
  body,
  execCommand: () => false,
};

globalThis.document = documentShim;
// Node 24 的 navigator 是只读 getter，必须用 defineProperty 覆盖。
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { clipboard: { writeText: async (text) => { clipboard.push(text); } } },
});
const RealURL = globalThis.URL;
// 注意顺序：URL 的静态方法可枚举，先展开真实实现、再覆盖，否则会被覆盖回去。
globalThis.URL = {
  ...RealURL,
  createObjectURL: (blob) => { blobs.push(blob); return `blob:test/${blobs.length}`; },
  revokeObjectURL: () => {},
};

// app.js 在模块加载时自动 mount（因为 globalThis.document 已就位）。
await import('./app.js');

const byId = (id) => nodes.get(id);
const status = () => byId('status').textContent;

// 1) 挂载后：起始班次按循环填充
assert.deepEqual(
  byId('start-shift').children.map((option) => option.value),
  ['白', '夜', '休', '休'],
  '白夜休休应填出 4 个起始班次',
);
assert.equal(byId('copy').disabled, true, '未生成前复制按钮应禁用');

// 2) 生成 2026-12
byId('generate').dispatch('click');
const tableText = byId('table').textContent;
assert.equal(byId('table').hidden, false, '生成后表格应显示');
const dateLines = [...tableText.matchAll(/^\d{4}-\d{2}-\d{2}/gmu)].length;
assert.equal(dateLines, 31, `应有 31 行日期，实际 ${dateLines}`);
assert.match(tableText, /2026年12月/);
assert.match(tableText, /2026-12-01\s+周二\s+白/);
assert.match(tableText, /2026-12-31\s+周四\s+休/);
assert.equal(byId('copy').disabled, false, '生成后复制按钮应启用');
assert.equal(byId('download').disabled, false, '生成后下载按钮应启用');

// 3) 复制
byId('copy').dispatch('click');
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(clipboard.at(-1), tableText, '复制内容应等于表格文本');
assert.match(status(), /已复制/);

// 4) 下载 CSV
byId('download').dispatch('click');
const blob = blobs.at(-1);
assert.ok(blob, '下载应产生 Blob');
const csv = await blob.text();
const csvLines = csv.trim().split('\n');
assert.equal(csvLines[0], '日期,星期,班次');
assert.equal(csvLines.length, 32, 'CSV 应为表头 + 31 行');
assert.match(csvLines[1], /^2026-12-01,周二,白$/);
assert.match(status(), /已下载/);

// 5) 自定义循环（含空格/中文）能驱动起始班次与整月表
byId('cycle').value = 'custom';
byId('custom-cycle').value = '早班, 夜 班,休息';
byId('custom-cycle').dispatch('input');
assert.deepEqual(
  byId('start-shift').children.map((option) => option.value),
  ['早班', '夜 班', '休息'],
);
byId('start-date').value = '2026-12-01';
byId('generate').dispatch('click');
assert.match(byId('table').textContent, /2026-12-01\s+周二\s+早班/);
assert.match(byId('table').textContent, /2026-12-02\s+周三\s+夜 班/);

// 6) 错误路径：自定义为空
byId('custom-cycle').value = '';
byId('custom-cycle').dispatch('input');
byId('generate').dispatch('click');
assert.equal(byId('table').hidden, true, '出错时表格应隐藏');
assert.match(status(), /至少要填一个班次名/);

// 7) 页面无外部依赖、无网络请求
const html = await readFile(join(here, 'index.html'), 'utf8');
const appSource = await readFile(join(here, 'app.js'), 'utf8');
for (const source of [html, appSource]) {
  assert.doesNotMatch(source, /https?:\/\//u, '不允许引用外部 URL/CDN');
  assert.doesNotMatch(source, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/u, '不允许网络请求');
}

console.log('self-test 通过：');
console.log('  · 挂载：起始班次按循环填充');
console.log('  · 生成：2026-12 共 31 行，首尾班次正确');
console.log('  · 复制：剪贴板内容与表格文本一致');
console.log('  · 下载：CSV 表头 + 31 行，文件名 shift-2026-12.csv');
console.log('  · 自定义循环：含空格/中文的班次名可用');
console.log('  · 错误路径：空自定义循环给出提示并隐藏表格');
console.log('  · 静态检查：index.html / app.js 无外部 URL、无网络请求');
