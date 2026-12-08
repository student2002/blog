// 排班表网页 demo：纯前端，不发任何网络请求，不收集任何数据。
// 引擎来自 ~/work/shift-scheduler/src（本目录 schedule.js / export.js 是原样拷贝）。
import { monthSchedule } from './schedule.js';
import { monthTableText, toCsv } from './export.js';

export const PRESETS = Object.freeze({
  white_night_rest: { label: '白夜休休', cycle: ['白', '夜', '休', '休'] },
  three_two: { label: '三班两倒', cycle: ['白班', '白班', '夜班', '夜班', '休息', '休息'] },
  four_three: { label: '四班三倒', cycle: ['白班', '白班', '中班', '中班', '夜班', '夜班', '休息', '休息'] },
});

const CUSTOM_SEPARATORS = /[,，、|/]/u;

/** 选中的循环 → 班次名数组。自定义时按逗号（兼容中文逗号/顿号/斜杠）拆分。 */
export function resolveCycle({ presetId, customText }) {
  if (presetId === 'custom') {
    const tokens = String(customText ?? '')
      .split(CUSTOM_SEPARATORS)
      .map((token) => token.trim())
      .filter(Boolean);
    if (tokens.length === 0) throw new Error('自定义循环至少要填一个班次名，用逗号分隔');
    return tokens;
  }
  const preset = PRESETS[presetId];
  if (!preset) throw new Error('未知的循环规则');
  return [...preset.cycle];
}

function parseYearMonth(startDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(String(startDate ?? '').trim());
  if (!match) throw new Error('请选择起始日期');
  return { year: Number(match[1]), month: Number(match[2]), date: match[0] };
}

/**
 * 生成一个月的排班（供 UI 与自测复用）。
 * @returns {{schedule: object, tableText: string, csv: string, fileName: string}}
 */
export function buildMonth({ presetId, customText, startDate, startShift }) {
  const cycle = resolveCycle({ presetId, customText });
  const { year, month, date } = parseYearMonth(startDate);
  const schedule = monthSchedule({
    year,
    month,
    cycle,
    startDate: date,
    startShift: startShift || undefined,
  });
  return {
    schedule,
    tableText: monthTableText(schedule),
    csv: toCsv(schedule),
    fileName: `shift-${year}-${String(month).padStart(2, '0')}.csv`,
  };
}

function todayValue() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function copyText(document, text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 回退到选中复制（http 环境或权限被拒时）。
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'readonly');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand ? document.execCommand('copy') : false;
  } catch {
    copied = false;
  }
  textarea.remove?.();
  return copied;
}

export function mount(document) {
  const el = (id) => document.getElementById(id);
  const cycleSelect = el('cycle');
  const customInput = el('custom-cycle');
  const customField = el('custom-field');
  const startDateInput = el('start-date');
  const startShiftSelect = el('start-shift');
  const generateButton = el('generate');
  const table = el('table');
  const copyButton = el('copy');
  const downloadButton = el('download');
  const status = el('status');

  if (!startDateInput.value) startDateInput.value = todayValue();

  let latest = null;

  const setStatus = (text, tone = '') => {
    status.textContent = text;
    status.dataset.tone = tone;
  };

  const currentCycle = () => {
    try {
      return resolveCycle({ presetId: cycleSelect.value, customText: customInput.value });
    } catch {
      return [];
    }
  };

  const refreshStartShifts = () => {
    const cycle = currentCycle();
    const previous = startShiftSelect.value;
    startShiftSelect.innerHTML = '';
    for (const shift of cycle) {
      const option = document.createElement('option');
      option.value = shift;
      option.textContent = shift;
      startShiftSelect.appendChild(option);
    }
    if (cycle.includes(previous)) startShiftSelect.value = previous;
    customField.hidden = cycleSelect.value !== 'custom';
  };

  const setActionsEnabled = (enabled) => {
    copyButton.disabled = !enabled;
    downloadButton.disabled = !enabled;
  };

  cycleSelect.addEventListener('change', refreshStartShifts);
  customInput.addEventListener('input', refreshStartShifts);

  generateButton.addEventListener('click', () => {
    try {
      latest = buildMonth({
        presetId: cycleSelect.value,
        customText: customInput.value,
        startDate: startDateInput.value,
        startShift: startShiftSelect.value,
      });
      table.textContent = latest.tableText;
      table.hidden = false;
      setActionsEnabled(true);
      setStatus(`${latest.schedule.year} 年 ${latest.schedule.month} 月，共 ${latest.schedule.days.length} 天`, 'ok');
    } catch (error) {
      latest = null;
      table.hidden = true;
      setActionsEnabled(false);
      setStatus(error?.message ?? String(error), 'error');
    }
  });

  copyButton.addEventListener('click', async () => {
    if (!latest) return;
    const copied = await copyText(document, latest.tableText);
    setStatus(copied ? '表格已复制，可直接粘贴到群里' : '复制失败，请长按表格手动复制', copied ? 'ok' : 'error');
  });

  downloadButton.addEventListener('click', () => {
    if (!latest) return;
    const blob = new Blob([latest.csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = latest.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove?.();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`已下载 ${latest.fileName}`, 'ok');
  });

  refreshStartShifts();
  setActionsEnabled(false);
}

// 浏览器里自动挂载；Node 自测时由 self-test.mjs 显式调用 mount()。
if (typeof document !== 'undefined' && document.getElementById) {
  mount(document);
}
