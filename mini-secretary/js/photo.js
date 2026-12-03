/* 照片备注：批量把文字烧进像素 */
(function(){
const $ = MS.$; let items = []; let pvIdx = 0; const opt = { pos: 'bl', size: 'm', style: 'white' };
const isFsSupported = !!window.showOpenFilePicker;
if (isFsSupported) $('#pickFs').classList.remove('hidden');

async function exifDate(file) {
  try { await MS.loadScript('vendor/exifr-lite.umd.js'); const d = await exifr.parse(file, { tiff: true, exif: true, gps: false, ifd1: false, interop: false }); const v = d && (d.DateTimeOriginal || d.CreateDate); if (v instanceof Date && !isNaN(v)) return v; } catch (e) {}
  return null;
}
const ymOf = d => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '';
async function addFiles(files, handles) {
  files = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
  if (!files.length) return;
  for (let i = 0; i < files.length; i++) {
    const f = files[i]; const it = { file: f, handle: handles ? handles[i] : null, date: await exifDate(f) };
    items.push(it);
  }
  if (!$('#ym').value) { const d = items.find(x => x.date); $('#ym').value = d ? ymOf(d.date) : ymOf(new Date()); }
  renderThumbs(); pvIdx = Math.min(pvIdx, items.length - 1); preview();
}
function renderThumbs() {
  const t = $('#thumbs'); t.innerHTML = '';
  items.forEach((it, i) => {
    const fig = MS.el('figure'); const img = MS.el('img', { alt: it.file.name }); img.src = it.url || (it.url = URL.createObjectURL(it.file));
    fig.appendChild(img); fig.appendChild(MS.el('figcaption', null, (it.date ? ymOf(it.date) + ' · ' : '') + it.file.name));
    const ops = MS.el('div', { class: 'ops' }); const del = MS.el('button', { 'aria-label': '移除' }, '✕'); del.onclick = e => { e.stopPropagation(); URL.revokeObjectURL(it.url); items.splice(i, 1); renderThumbs(); pvIdx = 0; preview(); }; ops.appendChild(del); fig.appendChild(ops);
    fig.onclick = () => { pvIdx = i; preview(); }; if (i === pvIdx) fig.style.borderColor = '#e0783a';
    t.appendChild(fig);
  });
  $('#count').textContent = items.length ? `已选 ${items.length} 张` + (items.some(x => x.handle) ? '（可覆盖原图）' : '') : '';
  $('#go').disabled = !items.length; $('#go').textContent = `✅ 写入全部 ${items.length || ''} 张照片`;
}
function linesFor(it) {
  const ymv = ($('#ownDate').checked && it.date) ? ymOf(it.date) : $('#ym').value; let ym = '';
  if (ymv) { const [y, m] = ymv.split('-'); ym = `${y}年${parseInt(m, 10)}月`; }
  const place = $('#place').value.trim(), who = $('#who').value.trim(), note = $('#note').value.trim();
  const l1 = [ym, place].filter(Boolean).join(' · ');
  return [l1, who ? '同行：' + who : '', note].filter(Boolean);
}
/** 在 canvas 上画字（按图片短边比例算字号，预览和成品一致） */
MS.burnText = function (canvas, lines, o) {
  if (!lines.length) return canvas;
  const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height; const short = Math.min(W, H);
  const fs = Math.round(short * ({ s: 0.032, m: 0.045, l: 0.062 })[o.size]); const lh = fs * 1.3; const pad = Math.round(fs * 0.8);
  ctx.font = `700 ${fs}px "PingFang SC","Hiragino Sans GB","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif`; ctx.textBaseline = 'alphabetic';
  // 太长就自动缩小，不超出画面
  let maxW = Math.max(...lines.map(l => ctx.measureText(l).width)); let scale = 1; if (maxW > W - pad * 2) scale = (W - pad * 2) / maxW;
  const f2 = Math.floor(fs * scale); ctx.font = ctx.font.replace(/\d+px/, f2 + 'px'); const lh2 = lh * scale; maxW *= scale;
  const blockH = lh2 * lines.length; const top = o.pos[0] === 't'; const al = o.pos[1];
  const y0 = top ? pad + f2 : H - pad - blockH + f2 * 0.95;
  const xFor = (w) => al === 'l' ? pad : al === 'r' ? W - pad - w : (W - w) / 2;
  if (o.style === 'band') { ctx.fillStyle = 'rgba(0,0,0,0.45)'; const bx = xFor(maxW) - pad * 0.5; ctx.fillRect(bx, y0 - f2 - pad * 0.4, maxW + pad, blockH + pad * 0.5); }
  lines.forEach((l, i) => {
    const w = ctx.measureText(l).width; const x = xFor(w), y = y0 + i * lh2;
    if (o.style === 'black') { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, f2 * 0.18); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.strokeText(l, x, y); ctx.fillStyle = '#1a1a1a'; ctx.fillText(l, x, y); return; }
    ctx.save(); if (o.style !== 'band') { ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = f2 * 0.25; ctx.shadowOffsetX = ctx.shadowOffsetY = Math.max(1, f2 * 0.06); }
    ctx.fillStyle = o.style === 'yellow' ? '#ffd84a' : '#ffffff'; ctx.fillText(l, x, y); ctx.restore();
  });
  return canvas;
};
let pvToken = 0;
async function preview() {
  const c = $('#preview'); if (!items.length) { c.width = 10; c.height = 10; return; }
  const tok = ++pvToken; const it = items[pvIdx] || items[0];
  try {
    if (!it.pv) it.pv = await MS.fileToCanvas(it.file, 1_400_000);
    if (tok !== pvToken) return; c.width = it.pv.width; c.height = it.pv.height; c.getContext('2d').drawImage(it.pv, 0, 0);
    MS.burnText(c, linesFor(it), opt); $('#pvHint').textContent = `预览：${it.file.name}（${it.pv._origW}×${it.pv._origH}，成品保持原分辨率）`;
    MS.$$('#thumbs figure').forEach((f, i) => f.style.borderColor = i === pvIdx ? '#e0783a' : '');
  } catch (e) { $('#pvHint').textContent = '这张照片浏览器读不了：' + e.message; }
}

/* —— 保留原 EXIF（拍摄日期、地点），方向改成「正常」，去掉旧缩略图 —— */
async function exifSegment(file) {
  if (!/jpe?g$/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return null;
  const b = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer()); if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let p = 2;
  while (p + 4 < b.length && b[p] === 0xFF) {
    const mk = b[p + 1], len = (b[p + 2] << 8) | b[p + 3];
    if (mk === 0xE1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) {
      if (p + 2 + len > b.length) return null; const seg = b.slice(p, p + 2 + len); const t = 10; // TIFF 头位置
      const le = seg[t] === 0x49; const dv = new DataView(seg.buffer);
      const u16 = o => dv.getUint16(t + o, le), u32 = o => dv.getUint32(t + o, le);
      const ifd0 = u32(4); const n = u16(ifd0);
      for (let i = 0; i < n; i++) { const e = ifd0 + 2 + i * 12; if (u16(e) === 0x0112) dv.setUint16(t + e + 8, 1, le); }
      dv.setUint32(t + ifd0 + 2 + n * 12, 0, le); // 去掉 IFD1（旧缩略图）
      return seg;
    }
    if (mk === 0xDA) break; p += 2 + len;
  }
  return null;
}
async function withExif(blob, seg) {
  if (!seg) return blob; const b = new Uint8Array(await blob.arrayBuffer()); let p = 2;
  if (b[2] === 0xFF && b[3] === 0xE0) p = 4 + ((b[4] << 8) | b[5]); // 去掉 JFIF APP0
  return new Blob([b.slice(0, 2), seg, b.slice(p)], { type: 'image/jpeg' });
}

async function processAll() {
  const out = []; let scaled = 0, failed = 0;
  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i]; MS.busy(`正在写入第 ${i + 1} / ${items.length} 张…`); await MS.nextFrame();
      try {
        const c = await MS.fileToCanvas(it.file); if (c._scaled) scaled++;
        MS.burnText(c, linesFor(it), opt);
        const png = /png$/i.test(it.file.type); let blob = await MS.toBlob(c, png ? 'image/png' : 'image/jpeg', 0.92);
        if (!png) blob = await withExif(blob, await exifSegment(it.file));
        c.width = c.height = 1;
        const base = it.file.name.replace(/\.[^.]+$/, ''); const canOverwrite = it.handle && /\.(jpe?g|png)$/i.test(it.file.name);
        out.push({ name: canOverwrite ? it.file.name : `${base}_备注.${png ? 'png' : 'jpg'}`, blob, handle: canOverwrite ? it.handle : null });
      } catch (e) { console.warn(e); failed++; MS.toast(`「${it.file.name}」写不进去：${(e && e.message) || e}`); }
    }
  } finally { MS.busy(false); }
  return { out, scaled, failed };
}
$('#go').onclick = async () => {
  if (!linesFor(items[0] || {}).length) { MS.toast('先填年月、地点或随行人'); return; }
  const { out, scaled, failed } = await processAll();
  if (!out.length) { MS.toast(failed ? '这些照片都写不进去' : '没有可以保存的照片'); return; }
  window.__photoOut = out;
  if (scaled) MS.toast(`${scaled} 张照片太大，已等比缩小到约 1600 万像素以内`);
  const hs = out.filter(o => o.handle); const extra = [];
  if (hs.length) extra.push({ label: `♻️ 直接覆盖原图（${hs.length} 张）`, cls: 'primary', fn: async () => {
    for (const o of hs) { if (o.handle.requestPermission && (await o.handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('没有得到写入权限'); const w = await o.handle.createWritable(); await w.write(o.blob); await w.close(); }
    MS.toast(`已覆盖 ${hs.length} 张原图`);
  } });
  await MS.saveSheet(out, { title: '写好了', extra, zipName: '照片备注_' + MS.stamp() });
};
$('#pick').onclick = async () => addFiles(await MS.pickFiles('image/*', true));
$('#pickFs').onclick = async () => {
  try { const hs = await window.showOpenFilePicker({ multiple: true, types: [{ description: '照片', accept: { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] } }] }); const fs = await Promise.all(hs.map(h => h.getFile())); addFiles(fs, hs); }
  catch (e) { if (e.name !== 'AbortError') MS.toast(e.message); }
};
MS.$$('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.onclick = () => { seg.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); opt[seg.dataset.k] = b.dataset.v; preview(); }));
['ym', 'place', 'who', 'note', 'ownDate'].forEach(id => $('#' + id).addEventListener('input', preview));
$('#ownDate').addEventListener('change', preview);
MS._photoAdd = addFiles; // 测试用
})();
