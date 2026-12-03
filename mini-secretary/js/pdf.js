/* 极简 PDF 阅读器：pdf.js 显示，pdf-lib 保存 */
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const V = new URL('../vendor/pdfjs/', import.meta.url).href;
const $ = MS.$;
let pdf = null, bytes = null, fileName = '文档.pdf', pageNum = 1, zoom = 1, tool = 'pan', color = '#d11', sel = null, renderTask = null;
const annots = {}; // 页码 -> 标注数组（坐标都是 0..1，相对于当前显示方向的页面）
const pc = $('#pc'), oc = $('#oc'), view = $('#view'), pageDiv = $('#page');
let cssW = 0, cssH = 0, dpr = 1;
const FONT = s => `500 ${s}px "PingFang SC","Hiragino Sans GB","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif`;

async function openBytes(u8, name) {
  MS.busy('正在打开…');
  try {
    bytes = u8.slice(); fileName = name || '文档.pdf';
    const opts = { data: u8.slice(), cMapUrl: V + 'cmaps/', cMapPacked: true, standardFontDataUrl: V + 'standard_fonts/', wasmUrl: V + 'wasm/', isEvalSupported: false, enableXfa: false };
    let task = pdfjsLib.getDocument(opts);
    task.onPassword = async (cb, reason) => { MS.busy(false); const p = await MS.askText(reason === 2 ? '密码不对，再输一次' : '这个 PDF 有密码，请输入'); if (p == null) { task.destroy(); return; } cb(p); };
    if (pdf) pdf.destroy(); pdf = await task.promise;
    for (const k in annots) delete annots[k]; pageNum = 1; zoom = 1; sel = null;
    $('#start').classList.add('hidden'); $('#work').classList.remove('hidden'); await render();
  } catch (e) {
    console.warn(e);
    const raw = String((e && e.message) || e || '');
    const msg = /no password given/i.test(raw) ? '没有输入密码，已取消'
      : /need a password|incorrect password|password required|password exception/i.test(raw) ? '密码不对，打不开这个 PDF'
      : /invalid pdf|missing pdf header|invalid xref/i.test(raw) ? '这个文件不是有效的 PDF'
      : (raw ? '打不开这个 PDF：' + raw : '打不开这个 PDF');
    MS.toast(msg);
  } finally { MS.busy(false); }
}
async function render() {
  if (!pdf) return; const page = await pdf.getPage(pageNum); const vp1 = page.getViewport({ scale: 1 });
  const avail = view.clientWidth - 4; const scale = avail / vp1.width * zoom; dpr = Math.min(3, window.devicePixelRatio || 1);
  const vp = page.getViewport({ scale: scale * dpr }); cssW = vp.width / dpr; cssH = vp.height / dpr;
  if (renderTask) { try { renderTask.cancel(); } catch (e) {} }
  const tmp = document.createElement('canvas'); tmp.width = Math.floor(vp.width); tmp.height = Math.floor(vp.height);
  renderTask = page.render({ canvas: tmp, canvasContext: tmp.getContext('2d'), viewport: vp });
  try { await renderTask.promise; } catch (e) { if (e && e.name === 'RenderingCancelledException') return; throw e; }
  renderTask = null;
  for (const c of [pc, oc]) { c.width = tmp.width; c.height = tmp.height; c.style.width = cssW + 'px'; c.style.height = cssH + 'px'; }
  pc.getContext('2d').drawImage(tmp, 0, 0); pageDiv.style.width = cssW + 'px'; pageDiv.style.height = cssH + 'px';
  $('#pn').textContent = `${pageNum} / ${pdf.numPages}`; drawOverlay();
}
function drawAnnots(g, W, H, list, selObj) {
  for (const a of list) {
    if (a.t === 'pen' || a.t === 'hl') {
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = a.color; g.lineWidth = a.w * W; if (a.t === 'hl') { g.globalAlpha = 0.35; g.lineCap = 'butt'; }
      g.beginPath(); a.pts.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)); if (a.pts.length === 1) g.lineTo(a.pts[0][0] * W + 0.1, a.pts[0][1] * H); g.stroke(); g.restore();
    } else if (a.t === 'text') {
      g.font = FONT(a.size * W); g.fillStyle = a.color; g.textBaseline = 'top'; const lines = a.text.split('\n'); let w = 0;
      lines.forEach((l, i) => { g.fillText(l, a.x * W, a.y * H + i * a.size * W * 1.25); w = Math.max(w, g.measureText(l).width); });
      a._bb = { x: a.x, y: a.y, w: w / W, h: lines.length * a.size * 1.25 * W / H };
    } else if (a.t === 'sig') { g.drawImage(a.img, a.x * W, a.y * H, a.w * W, a.h * H); a._bb = { x: a.x, y: a.y, w: a.w, h: a.h }; }
    if (a === selObj && a._bb) { const b = a._bb; g.save(); g.setLineDash([8, 6]); g.strokeStyle = '#e0783a'; g.lineWidth = 2 * dpr; g.strokeRect(b.x * W - 4, b.y * H - 4, b.w * W + 8, b.h * H + 8); g.restore(); }
  }
}
function drawOverlay() { const g = oc.getContext('2d'); g.clearRect(0, 0, oc.width, oc.height); drawAnnots(g, oc.width, oc.height, annots[pageNum] || [], sel); }
const list = () => annots[pageNum] || (annots[pageNum] = []);
const pos = e => { const b = oc.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
let cur = null, dragging = null;
oc.addEventListener('pointerdown', async e => {
  const [x, y] = pos(e); oc.setPointerCapture(e.pointerId);
  if (tool === 'pen' || tool === 'hl') { cur = { t: tool, color: tool === 'hl' ? '#ffd400' : color, w: (tool === 'hl' ? 0.022 : 0.004) / zoom, pts: [[x, y]] }; list().push(cur); drawOverlay(); }
  else if (tool === 'move') { sel = null; for (const a of list().slice().reverse()) { const b = a._bb; if (b && x >= b.x - 0.01 && x <= b.x + b.w + 0.01 && y >= b.y - 0.01 && y <= b.y + b.h + 0.01) { sel = a; dragging = { a, x0: x, y0: y, ax: a.x, ay: a.y }; break; } } drawOverlay(); }
  else if (tool === 'text') { const t = await MS.askText('要写的字'); if (!t) return; const a = { t: 'text', text: t, color, size: 0.028, x, y: y - 0.014 }; list().push(a); sel = a; drawOverlay(); }
  else if (tool === 'sig') { const s = await MS.signaturePad(); if (!s) return; const w = 0.3, h = w * s.height / s.width * cssW / cssH; const a = { t: 'sig', img: s, x: Math.min(x, 1 - w), y: Math.min(y, 1 - h), w, h }; list().push(a); sel = a; setTool('move'); drawOverlay(); MS.toast('签名已放好，可拖动调整位置'); }
});
oc.addEventListener('pointermove', e => {
  const [x, y] = pos(e);
  if (cur) { cur.pts.push([x, y]); if (cur.t === 'hl') cur.pts = [cur.pts[0], [x, cur.pts[0][1]]]; drawOverlay(); }
  else if (dragging) { dragging.a.x = dragging.ax + x - dragging.x0; dragging.a.y = dragging.ay + y - dragging.y0; drawOverlay(); }
});
const end = () => { cur = null; dragging = null; }; oc.addEventListener('pointerup', end); oc.addEventListener('pointercancel', end);
function setTool(t) { tool = t; MS.$$('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); view.classList.toggle('pan', t === 'pan'); }
MS.$$('#tools button').forEach(b => b.onclick = () => setTool(b.dataset.t));
MS.$$('#colors button').forEach(b => b.onclick = () => { MS.$$('#colors button').forEach(x => x.classList.remove('on')); b.classList.add('on'); color = b.dataset.v; if (sel && sel.t === 'text') { sel.color = color; drawOverlay(); } });
$('#undo').onclick = () => { list().pop(); sel = null; drawOverlay(); };
$('#del').onclick = () => { if (!sel) { MS.toast('先用「移动」点选一个'); return; } const l = list(); const i = l.indexOf(sel); if (i >= 0) l.splice(i, 1); sel = null; drawOverlay(); };
$('#prev').onclick = () => { if (pageNum > 1) { pageNum--; sel = null; render(); } };
$('#next').onclick = () => { if (pdf && pageNum < pdf.numPages) { pageNum++; sel = null; render(); } };
$('#zin').onclick = () => { zoom = Math.min(4, zoom * 1.25); render(); };
$('#zout').onclick = () => { zoom = Math.max(0.5, zoom / 1.25); render(); };
let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 200); });

/** 把标注画成透明图片，盖到原 PDF 对应页上（原文字仍是矢量，中文不用嵌字体） */
async function buildAnnotatedPdf() {
  const { PDFDocument, degrees } = PDFLib; const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  for (const k of Object.keys(annots)) {
    const l = annots[k]; if (!l || !l.length) continue; const n = +k; const page = await pdf.getPage(n); const vp = page.getViewport({ scale: 1 });
    const S = Math.min(3, 2400 / Math.max(vp.width, vp.height)); const c = MS.newCanvas(vp.width * S, vp.height * S); drawAnnots(c.getContext('2d'), c.width, c.height, l, null);
    const png = await doc.embedPng(await MS.blobToBytes(await MS.toBlob(c, 'image/png')));
    const p = doc.getPage(n - 1); const R = ((p.getRotation().angle % 360) + 360) % 360; const cb = p.getCropBox(); const x0 = cb.x, y0 = cb.y, w = cb.width, h = cb.height;
    const o = R === 90 ? { x: x0 + w, y: y0, width: h, height: w } : R === 180 ? { x: x0 + w, y: y0 + h, width: w, height: h } : R === 270 ? { x: x0, y: y0 + h, width: h, height: w } : { x: x0, y: y0, width: w, height: h };
    p.drawImage(png, { ...o, rotate: degrees(R) });
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}
$('#save').onclick = async () => {
  if (!Object.values(annots).some(l => l.length)) { MS.toast('还没有标注，先写点什么吧'); }
  MS.busy('正在保存…'); let b; try { b = await buildAnnotatedPdf(); } catch (e) { MS.busy(false); MS.toast('保存失败：' + e.message + '（加密的 PDF 可能不支持）'); console.warn(e); return; } MS.busy(false);
  window.__pdfOut = b; await MS.saveSheet([{ name: fileName.replace(/\.pdf$/i, '') + '_已标注.pdf', blob: b }], { title: 'PDF 存好了' });
};
async function pageToCanvas(n, maxSide) { const page = await pdf.getPage(n); const vp1 = page.getViewport({ scale: 1 }); const s = Math.min(3, maxSide / Math.max(vp1.width, vp1.height)); const vp = page.getViewport({ scale: s }); const c = MS.newCanvas(vp.width, vp.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await page.render({ canvas: c, canvasContext: g, viewport: vp }).promise; const l = annots[n]; if (l && l.length) drawAnnots(g, c.width, c.height, l, null); return c; }
$('#toImg').onclick = async () => { const items = []; const base = fileName.replace(/\.pdf$/i, ''); for (let i = 1; i <= pdf.numPages; i++) { MS.busy(`正在转第 ${i} / ${pdf.numPages} 页…`); const c = await pageToCanvas(i, 2400); items.push({ name: `${base}_第${i}页.jpg`, blob: await MS.toBlob(c, 'image/jpeg', 0.9) }); c.width = c.height = 1; } MS.busy(false); window.__pdfImgs = items; await MS.saveSheet(items, { title: '转好了', zipName: base + '_图片' }); };
$('#toForm').onclick = async () => { MS.busy('准备中…'); const c = await pageToCanvas(pageNum, 2400); await MS.handoffPut(await MS.toBlob(c, 'image/jpeg', 0.92), fileName.replace(/\.pdf$/i, '') + `_第${pageNum}页.jpg`); MS.busy(false); location.href = 'form.html?from=handoff'; };
const openPick = async () => { const f = (await MS.pickFiles('application/pdf,.pdf', false))[0]; if (f) openBytes(new Uint8Array(await f.arrayBuffer()), f.name); };
const imgPick = async () => {
  const fs = await MS.pickFiles('image/*', true); if (!fs.length) return;
  MS.busy('正在把图片做成 PDF…');
  try {
    const cs = [];
    for (const f of fs) {
      try { cs.push(await MS.fileToCanvas(f, 8_000_000)); }
      catch (e) { console.warn(e); MS.toast((e && e.message) || ('这张图读不了：' + (f.name || ''))); }
    }
    if (!cs.length) { MS.toast('这些图片都读不了，没法做成 PDF'); return; }
    const b = await MS.imagesToPdf(cs);
    await openBytes(await MS.blobToBytes(b), '图片转PDF_' + MS.stamp() + '.pdf');
    window.__img2pdf = b; await MS.saveSheet([{ name: fileName, blob: b }], { title: `${cs.length} 张图片已做成 PDF` });
  } catch (e) { console.warn(e); MS.toast('做成 PDF 失败：' + ((e && e.message) || e)); }
  finally { MS.busy(false); }
};
$('#open').onclick = openPick; $('#open2').onclick = openPick; $('#img2pdf').onclick = imgPick; $('#img2pdf2').onclick = imgPick;
(async () => { if (/from=handoff/.test(location.search)) { const h = await MS.handoffTake(); if (h) openBytes(await MS.blobToBytes(h.blob), h.name); } })();
window.__pdf = { openBytes, buildAnnotatedPdf, annots, setTool, get pdf() { return pdf; }, get pageNum() { return pageNum; } };
