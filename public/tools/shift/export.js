// 导出的两种格式：整月 CSV（给表格软件）与可贴群聊的对齐表格文本（手机友好）。
// 纯函数，不读写文件、不依赖第三方。

/** 显示宽度：CJK/全角按 2 列，其它按 1 列，用于中英混排对齐。 */
export function displayWidth(text) {
  let width = 0;
  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0);
    const wide = (code >= 0x1100 && code <= 0x115f)
      || (code >= 0x2e80 && code <= 0xa4cf)
      || (code >= 0xac00 && code <= 0xd7a3)
      || (code >= 0xf900 && code <= 0xfaff)
      || (code >= 0xfe30 && code <= 0xfe6f)
      || (code >= 0xff00 && code <= 0xff60)
      || (code >= 0xffe0 && code <= 0xffe6)
      || code > 0x1f000;
    width += wide ? 2 : 1;
  }
  return width;
}

function padTo(text, width) {
  const value = String(text ?? '');
  return value + ' '.repeat(Math.max(0, width - displayWidth(value)));
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** 整月 CSV：日期,星期,班次 */
export function toCsv(schedule) {
  const lines = ['日期,星期,班次'];
  for (const day of schedule.days) {
    lines.push([csvCell(day.date), csvCell(day.weekday), csvCell(day.shift)].join(','));
  }
  return `${lines.join('\n')}\n`;
}

/**
 * 可贴群聊的整月表格：一天一行（日期 / 星期 / 班次），按显示宽度对齐。
 * 不用 7 列网格是因为长班次名在手机上一定折行；一天一行永远不会乱。
 */
export function monthTableText(schedule) {
  const cycleText = schedule.cycle.join('/');
  const title = `${schedule.year}年${schedule.month}月 · 循环：${cycleText}（${schedule.cycle.length} 天）`;
  const headers = ['日期', '星期', '班次'];
  const dateWidth = Math.max(displayWidth(headers[0]), ...schedule.days.map((day) => displayWidth(day.date)));
  const weekWidth = Math.max(displayWidth(headers[1]), ...schedule.days.map((day) => displayWidth(day.weekday)));
  const shiftWidth = Math.max(displayWidth(headers[2]), ...schedule.days.map((day) => displayWidth(day.shift)));
  const gap = 2;
  const lineWidth = dateWidth + gap + weekWidth + gap + shiftWidth;

  const line = (date, weekday, shift) => padTo(
    `${padTo(date, dateWidth)}${' '.repeat(gap)}${padTo(weekday, weekWidth)}${' '.repeat(gap)}${shift}`,
    lineWidth,
  );

  // 标题单独一行（长度和表格无关），表格本身（表头 + 每天一行）严格等宽。
  const rows = [
    line(headers[0], headers[1], headers[2]),
    ...schedule.days.map((day) => line(day.date, day.weekday, day.shift)),
  ];
  return `${[title, ...rows].join('\n')}`;
}
