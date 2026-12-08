// 倒班排班核心：纯函数，无依赖。
// 一个循环 = 任意长度、任意顺序的班次名数组；给定起始日期与起始班次后，
// 每一天的班次由「与起始日期的天数差 mod 循环长度」决定，所以跨月自然连续。

const DAY_MS = 86_400_000;

export const WEEKDAYS = Object.freeze(['周日', '周一', '周二', '周三', '周四', '周五', '周六']);

const SEPARATORS = /[,，、|/]/u;

function assertNonEmptyTokens(tokens, message) {
  if (tokens.length === 0 || tokens.some((token) => !token)) throw new Error(message);
  return tokens;
}

/**
 * 把循环规则归一成班次名数组。
 * - 数组：直接用；
 * - 字符串含分隔符（, ， 、 | /）：按分隔符拆；
 * - 字符串不含分隔符且给了班次名列表：按最长匹配拆分（支持多字班次名）；
 * - 否则按字符拆（白夜休休 → 白/夜/休/休）。
 *
 * @param {string|string[]} cycle
 * @param {{shifts?: string[]}} [options]
 * @returns {string[]}
 */
export function parseCycle(cycle, options = {}) {
  const shifts = Array.isArray(options.shifts) ? options.shifts : [];
  if (Array.isArray(cycle)) {
    return assertNonEmptyTokens(
      cycle.map((token) => (typeof token === 'string' ? token.trim() : '')),
      '循环里的班次名不能为空',
    );
  }
  if (typeof cycle !== 'string' || !cycle.trim()) throw new Error('循环不能为空');
  const text = cycle.trim();

  if (SEPARATORS.test(text)) {
    return assertNonEmptyTokens(
      text.split(SEPARATORS).map((token) => token.trim()).filter(Boolean),
      '循环不能为空',
    );
  }

  if (shifts.length > 0) {
    const ordered = [...shifts].filter(Boolean).sort((left, right) => right.length - left.length);
    const tokens = [];
    let rest = text;
    while (rest.length > 0) {
      const hit = ordered.find((shift) => rest.startsWith(shift));
      if (!hit) throw new Error(`无法拆分循环：「${rest}」不在班次名列表里`);
      tokens.push(hit);
      rest = rest.slice(hit.length);
    }
    return assertNonEmptyTokens(tokens, '循环不能为空');
  }

  return Array.from(text);
}

/** 解析 YYYY-MM-DD（UTC 零点），非法日期直接报错而不是悄悄进位。 */
export function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    throw new Error('日期格式需为 YYYY-MM-DD');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`日期不存在：${value}`);
  }
  return { year, month, day, utc: date.getTime() };
}

/** 两个日期相差多少天（UTC，避免夏令时）。参数可以是 YYYY-MM-DD 或毫秒时间戳。 */
export function daysBetween(from, to) {
  const start = typeof from === 'number' ? from : parseDate(from).utc;
  const end = typeof to === 'number' ? to : parseDate(to).utc;
  return Math.round((end - start) / DAY_MS);
}

/** 起始班次：序号（取模支持负值）或班次名（取第一次出现的位置）。 */
export function resolveStartIndex(cycle, startShift) {
  const length = cycle.length;
  if (startShift === undefined || startShift === null) return 0;
  if (typeof startShift === 'number') {
    if (!Number.isInteger(startShift)) throw new Error('起始班次序号必须是整数');
    return ((startShift % length) + length) % length;
  }
  const index = cycle.indexOf(startShift);
  if (index < 0) throw new Error(`起始班次「${startShift}」不在循环里`);
  return index;
}

/**
 * 某年某月每一天的班次。
 *
 * @param {{year: number, month: number, cycle: string|string[], startDate: string,
 *   startShift?: string|number, shifts?: string[]}} options
 * @returns {{year: number, month: number, cycle: string[], startDate: string,
 *   startIndex: number, days: Array<{date: string, day: number, weekday: string, shift: string}>}}
 */
export function monthSchedule({
  year, month, cycle, startDate, startShift, shifts,
} = {}) {
  if (!Number.isInteger(year) || year < 1900 || year > 9999) throw new Error('年份不合法');
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error('月份需在 1-12 之间');
  const tokens = parseCycle(cycle, { shifts });
  const start = parseDate(startDate);
  const startIndex = resolveStartIndex(tokens, startShift);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const length = tokens.length;

  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const utc = Date.UTC(year, month - 1, day);
    const offset = Math.round((utc - start.utc) / DAY_MS);
    const index = (((startIndex + offset) % length) + length) % length;
    const weekday = new Date(utc).getUTCDay();
    days.push({
      date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      day,
      weekday: WEEKDAYS[weekday],
      shift: tokens[index],
    });
  }

  return { year, month, cycle: tokens, startDate, startIndex, days };
}
