# 排班表网页 demo（/tools/shift/）

倒班排班引擎的静态页面：选循环 → 填起始日期 → 生成整月排班，可复制表格文本或下载 CSV。
纯前端、无依赖、无构建、不发任何网络请求。

- `index.html`：页面与内联样式
- `app.js`：交互逻辑（ES module），复用 `schedule.js` / `export.js`
- `schedule.js` / `export.js`：引擎拷贝，来源 `~/work/shift-scheduler/src/`（改动请改源仓库再同步）
- `self-test.mjs`：Node 下用 DOM shim 实际执行页面模块的自测

## 自测

```bash
cd ~/work/blog
node public/tools/shift/self-test.mjs
```

## 更新引擎拷贝

```bash
cp ~/work/shift-scheduler/src/schedule.js ~/work/shift-scheduler/src/export.js ~/work/blog/public/tools/shift/
node public/tools/shift/self-test.mjs
```
