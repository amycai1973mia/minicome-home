/* 秘书小助手 · 公共工具（全部在本机运行，不联网上传） */
(function(){
const MS = window.MS = {};
MS.$ = (s, r) => (r || document).querySelector(s);
MS.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
MS.el = (tag, attrs, html) => { const e = document.createElement(tag); if (attrs) for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); } if (html != null) e.innerHTML = html; return e; };

let toastTimer;
MS.toast = (msg, ms) => { let t = MS.$('.toast'); if (!t) { t = MS.el('div', { class: 'toast', role: 'status' }); document.body.appendChild(t); } t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2600); };

MS.busy = (text) => { let b = MS.$('.busy'); if (text === false) { if (b) b.remove(); return; } if (!b) { b = MS.el('div', { class: 'busy' }, '<div class="spin"></div><div class="bt"></div>'); document.body.appendChild(b); } b.querySelector('.bt').textContent = text || '处理中…'; };
MS.nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

const scripts = {};
MS.loadScript = (src) => scripts[src] || (scripts[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete scripts[src]; rej(new Error('加载失败：' + src)); }; document.head.appendChild(s); }));

// iOS Safari 画布上限约 1670 万像素，超过就等比例缩小
MS.MAX_PIXELS = 16_000_000;
MS.newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** 读取图片文件，按 EXIF 方向摆正，返回 canvas（保持原分辨率，除非超过上限） */
MS.fileToCanvas = async (file, maxPixels) => {
  maxPixels = maxPixels || MS.MAX_PIXELS;
  let src, w, h, close = () => {};
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    w = src.width; h = src.height; close = () => src.close && src.close();
  } catch (e) {
    const url = URL.createObjectURL(file);
    src = new Image(); src.decoding = 'async'; src.src = url;
    try { await src.decode(); } catch (er) { URL.revokeObjectURL(url); throw new Error('无法读取这张图片：' + (file.name || '')); }
    w = src.naturalWidth; h = src.naturalHeight; close = () => URL.revokeObjectURL(url);
  }
  let scale = 1; if (w * h > maxPixels) scale = Math.sqrt(maxPixels / (w * h));
  const c = MS.newCanvas(w * scale, h * scale);
  const ctx = c.getContext('2d'); ctx.drawImage(src, 0, 0, c.width, c.height); close();
  c._scaled = scale < 1; c._origW = w; c._origH = h;
  return c;
};
MS.scaleCanvas = (src, maxSide) => { const s = Math.min(1, maxSide / Math.max(src.width, src.height)); const c = MS.newCanvas(src.width * s, src.height * s); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c._s = s; return c; };
MS.cloneCanvas = (src) => { const c = MS.newCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; };
MS.toBlob = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('图片生成失败（可能图片太大）')), type || 'image/jpeg', q == null ? 0.92 : q));
MS.blobToBytes = async (b) => new Uint8Array(await b.arrayBuffer());

MS.download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
MS.canShareFiles = (files) => { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files })); } catch (e) { return false; } };
MS.zipFiles = async (items) => { await MS.loadScript('vendor/jszip.min.js'); const z = new JSZip(); const used = {}; for (const it of items) { let n = it.name; while (used[n]) n = n.replace(/(\.[^.]+)?$/, '_' + (used[n]++) + '$1'); used[n] = 1; z.file(n, it.blob); } return z.generateAsync({ type: 'blob', compression: 'STORE' }); };
MS.stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

/** 保存面板：分享/存相册、下载、打包 ZIP、存到文件夹。items: [{name, blob}] */
MS.saveSheet = (items, opts) => new Promise((resolve) => {
  opts = opts || {};
  const files = items.map(it => new File([it.blob], it.name, { type: it.blob.type }));
  const m = MS.el('div', { class: 'modal' });
  const s = MS.el('div', { class: 'sheet' });
  const size = items.reduce((a, b) => a + b.blob.size, 0);
  s.innerHTML = `<h3>${opts.title || '保存结果'}（${items.length} 个文件，${(size/1048576).toFixed(1)} MB）</h3><div class="col"></div><p class="hint">文件只在你的设备上生成和保存，不会上传到任何服务器。</p>`;
  const col = s.querySelector('.col');
  const add = (label, cls, fn) => { const b = MS.el('button', { class: 'btn full ' + (cls || '') }, label); b.onclick = async () => { try { await fn(); } catch (e) { if (e && e.name === 'AbortError') return; MS.toast('没保存成功：' + (e.message || e)); console.warn(e); } }; col.appendChild(b); return b; };
  (opts.extra || []).forEach(x => add(x.label, x.cls, async () => { await x.fn(); }));
  if (MS.canShareFiles(files)) add('📤 分享 / 存到相册或「文件」', 'primary', async () => { await navigator.share({ files, title: opts.shareTitle || '秘书小助手' }); MS.toast('已交给系统分享面板'); });
  if (items.length > 1) add('🗜️ 打包成 ZIP 下载', '', async () => { MS.busy('正在打包…'); try { MS.download(await MS.zipFiles(items), (opts.zipName || ('秘书小助手_' + MS.stamp())) + '.zip'); } finally { MS.busy(false); } });
  add(items.length > 1 ? '⬇️ 逐个下载' : '⬇️ 下载', items.length > 1 ? '' : 'green', async () => { for (const it of items) { MS.download(it.blob, it.name); await new Promise(r => setTimeout(r, 350)); } });
  if (window.showDirectoryPicker && items.length > 1) add('📁 存到电脑上的某个文件夹', '', async () => { const dir = await window.showDirectoryPicker({ mode: 'readwrite' }); for (const it of items) { const fh = await dir.getFileHandle(it.name, { create: true }); const w = await fh.createWritable(); await w.write(it.blob); await w.close(); } MS.toast('已存到文件夹'); });
  add('关闭', '', async () => { m.remove(); resolve(); });
  m.appendChild(s); m.addEventListener('click', e => { if (e.target === m) { m.remove(); resolve(); } });
  document.body.appendChild(m);
});

/** 选择文件（返回 File 数组）；用户取消时也结束 Promise（空数组），不会一直挂起。capture 时优先调起后置相机 */
MS.pickFiles = (accept, multiple, capture) => new Promise((resolve) => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept || 'image/*'; if (multiple) i.multiple = true; if (capture) i.setAttribute('capture', 'environment');
  i.style.display = 'none'; let settled = false;
  const done = (files) => { if (settled) return; settled = true; window.removeEventListener('focus', onFocus); i.remove(); resolve(files); };
  i.onchange = () => done(Array.from(i.files || []));
  i.addEventListener('cancel', () => done([])); // Chrome / 新版 Safari 会在点取消时触发
  // 兜底：对话框关掉后窗口重新获得焦点。延迟是为了让 onchange 先走完（选了文件的情况）
  const onFocus = () => { setTimeout(() => done([]), 300); };
  document.body.appendChild(i); i.click();
  setTimeout(() => { if (!settled) window.addEventListener('focus', onFocus); }, 0);
});

/** 把 canvas 列表做成 PDF（pdf-lib，A4 或按图片大小） */
MS.imagesToPdf = async (canvases, opts) => {
  opts = opts || {};
  const { PDFDocument } = PDFLib; const doc = await PDFDocument.create();
  for (const c of canvases) {
    const bytes = await MS.blobToBytes(await MS.toBlob(c, 'image/jpeg', opts.q || 0.88));
    const img = await doc.embedJpg(bytes);
    if (opts.fit === 'image') { const w = 595.28, h = w * c.height / c.width; const p = doc.addPage([w, h]); p.drawImage(img, { x: 0, y: 0, width: w, height: h }); }
    else { const land = c.width > c.height; const W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89; const m = opts.margin == null ? 18 : opts.margin; const s = Math.min((W - 2*m) / c.width, (H - 2*m) / c.height); const w = c.width * s, h = c.height * s; const p = doc.addPage([W, H]); p.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h }); }
  }
  doc.setProducer('Mini Secretary (on-device)'); doc.setCreator('秘书小助手 · Minicome');
  return new Blob([await doc.save()], { type: 'application/pdf' });
};

MS.registerSW = () => { if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {}); };
window.addEventListener('error', e => { console.error(e.error || e.message); });
window.addEventListener('unhandledrejection', e => { console.error(e.reason); MS.busy(false); MS.toast('出了点问题：' + ((e.reason && e.reason.message) || e.reason)); });
MS.registerSW();
})();
/* 工具之间传文件（本机 IndexedDB，不出设备）：表格填写 ⇄ PDF 阅读器 */
(function(){
const open = () => new Promise((res, rej) => { const r = indexedDB.open('mini-secretary', 1); r.onupgradeneeded = () => r.result.createObjectStore('handoff'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
MS.handoffPut = async (blob, name) => { const db = await open(); await new Promise((res, rej) => { const t = db.transaction('handoff', 'readwrite'); t.objectStore('handoff').put({ blob, name, t: Date.now() }, 'item'); t.oncomplete = res; t.onerror = () => rej(t.error); }); db.close(); };
MS.handoffTake = async () => { const db = await open(); const v = await new Promise((res, rej) => { const t = db.transaction('handoff', 'readwrite'); const s = t.objectStore('handoff'); const g = s.get('item'); g.onsuccess = () => { s.delete('item'); res(g.result); }; g.onerror = () => rej(g.error); }); db.close(); return v && Date.now() - v.t < 10 * 60 * 1000 ? v : null; };
})();
/** 输入文字的小弹窗，返回字符串或 null */
MS.askText = (title, value, opts) => new Promise((resolve) => {
  opts = opts || {}; const m = MS.el('div', { class: 'modal' }); const s = MS.el('div', { class: 'sheet' });
  s.innerHTML = `<h3></h3><textarea rows="2" style="font-size:20px"></textarea><div class="row" style="margin-top:10px">${opts.del ? '<button class="btn danger grow" data-a="del">删除</button>' : ''}<button class="btn grow" data-a="cancel">取消</button><button class="btn primary grow" data-a="ok">确定</button></div>`;
  s.querySelector('h3').textContent = title; const ta = s.querySelector('textarea'); ta.value = value || '';
  m.appendChild(s); document.body.appendChild(m); setTimeout(() => ta.focus(), 50);
  const done = v => { m.remove(); resolve(v); };
  s.querySelector('[data-a=ok]').onclick = () => done(ta.value.trim() ? ta.value.replace(/\s+$/, '') : null);
  s.querySelector('[data-a=cancel]').onclick = () => done(null);
  if (opts.del) s.querySelector('[data-a=del]').onclick = () => done('\u0000DEL');
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); s.querySelector('[data-a=ok]').click(); } });
});
