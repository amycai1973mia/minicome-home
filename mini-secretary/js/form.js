/* 表格拍照填写 */
(function(){
const $ = MS.$; const cvs = $('#cv'); const ctx = cvs.getContext('2d');
let base = null, cells = [], items = [], sel = -1, showCells = true, color = '#111', k = 1, name = '表格';
const FONT = s => `500 ${s}px "PingFang SC","Hiragino Sans GB","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif`;

async function load(file) {
  MS.busy('正在打开表格…');
  try { base = await MS.fileToCanvas(file, 12_000_000); }
  catch (e) { console.warn(e); MS.toast((e && e.message) || '打不开这张图片'); return; }
  finally { MS.busy(false); }
  name = (file.name || '表格').replace(/\.[^.]+$/, ''); items = []; cells = []; sel = -1;
  $('#start').classList.add('hidden'); $('#work').classList.remove('hidden'); layout();
  try { await findCells(true); } catch (e) { console.warn(e); MS.toast('自动找格子没成功，也可以直接点图片写字'); }
}
function layout() { const s = Math.min(1, 1600 / Math.max(base.width, base.height)); cvs.width = Math.round(base.width * s); cvs.height = Math.round(base.height * s); k = s; render(); }
function freeSize() { if (cells.length) { const hs = cells.map(c => c.h).sort((a, b) => a - b); return Math.max(12, hs[hs.length >> 1] * 0.5); } return Math.max(14, Math.min(base.width, base.height) * 0.022); }
function fitCellText(it) {
  const c = it.cell; if (!c) return; ctx.font = FONT(100); const w = ctx.measureText(it.text).width / 100;
  it.size = Math.max(8, Math.min(c.h * 0.6, (c.w - c.h * 0.4) / Math.max(w, 0.01))); it.x = c.x + Math.min(c.h * 0.2, c.w * 0.05); it.y = c.y + c.h / 2 + it.size * 0.36;
}
function draw(g, s, forExport) {
  g.drawImage(base, 0, 0, base.width * s, base.height * s);
  if (!forExport && showCells) { g.lineWidth = 2; g.strokeStyle = 'rgba(47,125,109,.75)'; g.fillStyle = 'rgba(47,125,109,.08)'; cells.forEach(c => { if (items.some(i => i.cell === c)) return; g.fillRect(c.x * s, c.y * s, c.w * s, c.h * s); g.strokeRect(c.x * s + 1, c.y * s + 1, c.w * s - 2, c.h * s - 2); }); }
  items.forEach((it, i) => {
    if (it.type === 'text') {
      g.font = FONT(it.size * s); g.fillStyle = it.color; g.textBaseline = 'alphabetic';
      const lines = it.text.split('\n'); let w = 0; lines.forEach((l, j) => { g.fillText(l, it.x * s, (it.y + j * it.size * 1.25) * s); w = Math.max(w, g.measureText(l).width / s); });
      it._bb = { x: it.x, y: it.y - it.size, w, h: it.size * (1.25 * (lines.length - 1) + 1.25) };
    } else { g.drawImage(it.img, it.x * s, it.y * s, it.w * s, it.h * s); it._bb = { x: it.x, y: it.y, w: it.w, h: it.h }; }
    if (!forExport && i === sel) { const b = it._bb; g.setLineDash([8, 6]); g.strokeStyle = '#e0783a'; g.lineWidth = 2; g.strokeRect(b.x * s - 4, b.y * s - 4, b.w * s + 8, b.h * s + 8); g.setLineDash([]); g.fillStyle = '#e0783a'; const hs = 26; g.fillRect((b.x + b.w) * s + 4 - hs / 2, (b.y + b.h) * s + 4 - hs / 2, hs, hs); }
  });
}
function render() { ctx.clearRect(0, 0, cvs.width, cvs.height); draw(ctx, k, false); $('#selbar').classList.toggle('hidden', sel < 0); $('#sEdit').classList.toggle('hidden', !(items[sel] && items[sel].type === 'text')); }
async function findCells(auto) {
  const cv = await MS.loadCV(); MS.busy('正在找表格格子…'); await MS.nextFrame();
  try { cells = MS.detectCells(cv, base); } finally { MS.busy(false); }
  render(); MS.toast(cells.length ? `找到 ${cells.length} 个格子，点格子就能写字` : (auto ? '没找到表格线，可以直接点图片写字' : '没找到格子，可以先「拉正」再试'));
}
const toImg = e => { const b = cvs.getBoundingClientRect(); return { x: (e.clientX - b.left) * cvs.width / b.width / k, y: (e.clientY - b.top) * cvs.height / b.height / k }; };
let drag = null;
cvs.addEventListener('pointerdown', e => {
  const p = toImg(e); const hsz = 26 / k; drag = { p0: p, moved: false, mode: null };
  if (sel >= 0) { const b = items[sel]._bb; if (b && Math.abs(p.x - (b.x + b.w)) < hsz && Math.abs(p.y - (b.y + b.h)) < hsz) { drag.mode = 'resize'; drag.orig = { ...items[sel] }; cvs.setPointerCapture(e.pointerId); return; } }
  for (let i = items.length - 1; i >= 0; i--) { const b = items[i]._bb; if (b && p.x >= b.x - 6 / k && p.x <= b.x + b.w + 6 / k && p.y >= b.y - 6 / k && p.y <= b.y + b.h + 6 / k) { sel = i; drag.mode = 'move'; drag.orig = { ...items[i] }; cvs.setPointerCapture(e.pointerId); render(); return; } }
  cvs.setPointerCapture(e.pointerId);
});
cvs.addEventListener('pointermove', e => {
  if (!drag) return; const p = toImg(e); const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (Math.hypot(dx, dy) * k > 6) drag.moved = true; if (!drag.moved || !drag.mode) return;
  const it = items[sel], o = drag.orig;
  if (drag.mode === 'move') { it.x = o.x + dx; it.y = o.y + dy; if (it.type === 'text') it.cell = null; }
  else if (it.type === 'sig') { const r = Math.max(0.1, (o.w + dx) / o.w); it.w = o.w * r; it.h = o.h * r; }
  else { const r = Math.max(0.2, (o._bb.w + dx) / o._bb.w); it.size = o.size * r; it.cell = null; }
  render();
});
cvs.addEventListener('pointerup', async e => {
  const d = drag; drag = null; if (!d || d.moved) return; const p = d.p0;
  if (d.mode === 'move') { if (items[sel].type === 'text') editSel(); return; }
  sel = -1; render();
  const cell = cells.filter(c => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h && !items.some(i => i.cell === c)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  const t = await MS.askText(cell ? '这个格子里写什么？' : '在这里写什么？'); if (!t) return;
  const it = { type: 'text', text: t, color, size: freeSize(), x: p.x, y: p.y + 8, cell };
  if (cell) fitCellText(it); items.push(it); sel = items.length - 1; render();
});
async function editSel() { const it = items[sel]; if (!it || it.type !== 'text') return; const t = await MS.askText('改字', it.text, { del: true }); if (t === '\u0000DEL') { items.splice(sel, 1); sel = -1; } else if (t) { it.text = t; if (it.cell) fitCellText(it); } render(); }
$('#sEdit').onclick = editSel;
const resize = r => { const it = items[sel]; if (!it) return; if (it.type === 'sig') { it.w *= r; it.h *= r; } else { it.size *= r; it.cell = null; } render(); };
$('#sBig').onclick = () => resize(1.2); $('#sSmall').onclick = () => resize(1 / 1.2);
$('#sDel').onclick = () => { if (sel >= 0) { items.splice(sel, 1); sel = -1; render(); } };
$('#undo').onclick = () => { items.pop(); sel = -1; render(); };
$('#showCells').onclick = () => { showCells = !showCells; $('#showCells').textContent = '格子框：' + (showCells ? '显示' : '隐藏'); $('#showCells').classList.toggle('on', showCells); render(); };
$('#cells').onclick = () => findCells(false);
$('#straight').onclick = async () => {
  const cv = await MS.loadCV(); const q = MS.detectQuad(cv, base); const pts = await MS.editQuad(base, q.pts, q.found ? '已自动找到表格边缘，可以微调四个角' : '没自动找到边缘，请拖动四个角对准表格'); if (!pts) return;
  MS.busy('正在拉正…'); await MS.nextFrame(); try { base = MS.warpQuad(cv, base, pts, 3000); items = []; sel = -1; layout(); } finally { MS.busy(false); } await findCells(false);
};
$('#sig').onclick = async () => { const s = await MS.signaturePad(); if (!s) return; const w = base.width * 0.28, h = w * s.height / s.width; items.push({ type: 'sig', img: s, x: base.width * 0.6, y: base.height * 0.85 - h, w, h }); sel = items.length - 1; render(); MS.toast('拖动签名放到签字处，拖右下角改大小'); };
MS.$$('.seg[data-k=color] button').forEach(b => b.onclick = () => { MS.$$('.seg[data-k=color] button').forEach(x => x.classList.remove('on')); b.classList.add('on'); color = b.dataset.v; if (sel >= 0 && items[sel].type === 'text') { items[sel].color = color; render(); } });
function exportCanvas() { const c = MS.newCanvas(base.width, base.height); draw(c.getContext('2d'), 1, true); return c; }
async function buildOutputs() { MS.busy('正在生成…'); await MS.nextFrame(); try { const c = exportCanvas(); const jpg = await MS.toBlob(c, 'image/jpeg', 0.92); const pdf = await MS.imagesToPdf([c], { margin: 0 }); return { jpg, pdf }; } finally { MS.busy(false); } }
$('#export').onclick = async () => { const { jpg, pdf } = await buildOutputs(); const n = name + '_已填写'; window.__formOut = { jpg, pdf }; await MS.saveSheet([{ name: n + '.jpg', blob: jpg }, { name: n + '.pdf', blob: pdf }], { title: '表格填好了', zipName: n }); };
$('#toPdf').onclick = async () => { const { pdf } = await buildOutputs(); await MS.handoffPut(pdf, name + '_已填写.pdf'); location.href = 'pdf.html?from=handoff'; };
$('#restart').onclick = () => { $('#work').classList.add('hidden'); $('#start').classList.remove('hidden'); base = null; };
$('#cam').onclick = async () => { const f = await MS.pickFiles('image/*', false, true); if (f[0]) load(f[0]); };
$('#pick').onclick = async () => { const f = await MS.pickFiles('image/*', false); if (f[0]) load(f[0]); };
(async () => { if (/from=handoff/.test(location.search)) { const h = await MS.handoffTake(); if (h) load(new File([h.blob], h.name, { type: h.blob.type })); } })();
window.__form = { load, get items() { return items; }, get cells() { return cells; } };
})();
