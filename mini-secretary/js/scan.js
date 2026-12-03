/* 文档扫描 */
(function(){
const $ = MS.$; const pages = []; let cur = 0, mode = 'color', showOrig = false;
async function processPage(p) {
  const cv = await MS.loadCV();
  let w = MS.warpQuad(cv, p.orig, p.pts, 3000, p.found ? 0.006 : 0); // 自动找到边时内缩一点，去掉纸边黑线
  if (p.rot) { const r = MS.newCanvas(p.rot % 180 ? w.height : w.width, p.rot % 180 ? w.width : w.height); const g = r.getContext('2d'); g.translate(r.width / 2, r.height / 2); g.rotate(p.rot * Math.PI / 180); g.drawImage(w, -w.width / 2, -w.height / 2); w = r; }
  let e = MS.enhance(cv, w, mode); p.fingers = 0;
  if ($('#finger').checked && mode !== 'none') { const f = MS.fingerMask(cv, w); if (f.removed) { // 手指区域在成品上涂白
      const g = e.getContext('2d'); const id = g.getImageData(0, 0, e.width, e.height); const d = id.data, M = f.mask;
      for (let i = 0; i < M.length; i++) if (M[i]) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; }
      g.putImageData(id, 0, 0); p.fingers = f.removed; } }
  p.out = e; p.thumb = MS.scaleCanvas(e, 300).toDataURL('image/jpeg', 0.7);
}
async function addFiles(files) {
  if (!files.length) return; const cv = await MS.loadCV();
  for (let i = 0; i < files.length; i++) {
    MS.busy(`正在处理第 ${i + 1} / ${files.length} 页…`); await MS.nextFrame();
    try { const orig = await MS.fileToCanvas(files[i], 12_000_000); const q = MS.detectQuad(cv, orig); const p = { orig, pts: q.pts, found: q.found, rot: 0 }; await processPage(p); pages.push(p); cur = pages.length - 1; if (!q.found) MS.toast('有一页没自动找到边缘，可以点「调整四个角」'); }
    catch (e) { console.warn(e); MS.toast('这张图处理失败：' + e.message); }
  }
  MS.busy(false); refresh();
}
function refresh() {
  $('#pagesCard').classList.toggle('hidden', !pages.length); $('#pc').textContent = pages.length; ['pdf', 'docx', 'jpg'].forEach(id => $('#' + id).disabled = !pages.length);
  const t = $('#thumbs'); t.innerHTML = '';
  pages.forEach((p, i) => { const f = MS.el('figure'); const im = MS.el('img', { alt: '第' + (i + 1) + '页' }); im.src = p.thumb; f.appendChild(im); f.appendChild(MS.el('figcaption', null, `第 ${i + 1} 页${p.found ? '' : ' ⚠️'}${p.fingers ? ' ✋已去' : ''}`));
    const ops = MS.el('div', { class: 'ops' }); const up = MS.el('button', { 'aria-label': '前移' }, '↑'); up.onclick = ev => { ev.stopPropagation(); if (i) { pages.splice(i - 1, 0, pages.splice(i, 1)[0]); cur = i - 1; refresh(); } };
    const del = MS.el('button', { 'aria-label': '删除' }, '✕'); del.onclick = ev => { ev.stopPropagation(); pages.splice(i, 1); cur = Math.max(0, Math.min(cur, pages.length - 1)); refresh(); };
    if (i) ops.appendChild(up); ops.appendChild(del); f.appendChild(ops); if (i === cur) f.style.borderColor = '#e0783a'; f.onclick = () => { cur = i; showOrig = false; refresh(); }; t.appendChild(f); });
  const pv = $('#preview'); const p = pages[cur]; if (!p) return; const src = MS.scaleCanvas(showOrig ? p.orig : p.out, 1400); pv.width = src.width; pv.height = src.height; pv.getContext('2d').drawImage(src, 0, 0);
  $('#cmp').textContent = showOrig ? '✨ 看扫描效果' : '👀 看原图';
}
async function reprocessAll() { for (let i = 0; i < pages.length; i++) { MS.busy(`重新处理 ${i + 1} / ${pages.length}…`); await MS.nextFrame(); await processPage(pages[i]); } MS.busy(false); refresh(); }
MS.$$('.seg[data-k=mode] button').forEach(b => b.onclick = () => { MS.$$('.seg[data-k=mode] button').forEach(x => x.classList.remove('on')); b.classList.add('on'); mode = b.dataset.v; reprocessAll(); });
$('#finger').onchange = reprocessAll;
$('#corner').onclick = async () => { const p = pages[cur]; if (!p) return; const pts = await MS.editQuad(p.orig, p.pts); if (!pts) return; p.pts = pts; p.found = true; MS.busy('正在拉正…'); await MS.nextFrame(); await processPage(p); MS.busy(false); refresh(); };
$('#rot').onclick = async () => { const p = pages[cur]; if (!p) return; p.rot = ((p.rot || 0) + 90) % 360; MS.busy('旋转中…'); await MS.nextFrame(); await processPage(p); MS.busy(false); refresh(); };
$('#cmp').onclick = () => { showOrig = !showOrig; refresh(); };
$('#cam').onclick = async () => addFiles(await MS.pickFiles('image/*', false, true));
$('#pick').onclick = async () => addFiles(await MS.pickFiles('image/*', true));
const baseName = () => '扫描_' + MS.stamp();
async function makePdf() { MS.busy('正在生成 PDF…'); await MS.nextFrame(); try { return await MS.imagesToPdf(pages.map(p => p.out), { q: 0.85 }); } finally { MS.busy(false); } }
async function makeDocx() {
  MS.busy('正在生成 Word…'); try {
    await MS.loadScript('vendor/docx.iife.js'); const D = window.docx; const sections = [];
    for (const p of pages) {
      const bytes = await MS.blobToBytes(await MS.toBlob(p.out, 'image/jpeg', 0.85)); const land = p.out.width > p.out.height;
      const PW = land ? 1123 : 794, PH = land ? 794 : 1123, m = 36; const s = Math.min((PW - 2 * m) / p.out.width, (PH - 2 * m - 20) / p.out.height);
      sections.push({ properties: { page: { size: { orientation: land ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT }, margin: { top: 540, bottom: 540, left: 540, right: 540 } } },
        children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.ImageRun({ type: 'jpg', data: bytes, transformation: { width: Math.round(p.out.width * s), height: Math.round(p.out.height * s) } })] })] });
    }
    const doc = new D.Document({ creator: '秘书小助手 Mini Secretary', title: '扫描文档', sections });
    return await D.Packer.toBlob(doc);
  } finally { MS.busy(false); }
}
$('#pdf').onclick = async () => { const b = await makePdf(); window.__scanOut = { pdf: b }; await MS.saveSheet([{ name: baseName() + '.pdf', blob: b }], { title: 'PDF 做好了', extra: [{ label: '📄 在 PDF 阅读器里打开（签名/标注）', fn: async () => { await MS.handoffPut(b, baseName() + '.pdf'); location.href = 'pdf.html?from=handoff'; } }] }); };
$('#docx').onclick = async () => { const b = await makeDocx(); window.__scanOut = { docx: b }; await MS.saveSheet([{ name: baseName() + '.docx', blob: b }], { title: 'Word 做好了' }); };
$('#jpg').onclick = async () => { MS.busy('正在生成图片…'); const n = baseName(); const items = []; for (let i = 0; i < pages.length; i++) items.push({ name: `${n}_第${i + 1}页.jpg`, blob: await MS.toBlob(pages[i].out, 'image/jpeg', 0.9) }); MS.busy(false); await MS.saveSheet(items, { title: '图片做好了', zipName: n }); };
window.__scan = { addFiles, pages, makePdf, makeDocx };
})();
