/* 签名板：返回裁好边的透明 PNG 画布，取消则返回 null */
MS.signaturePad = () => new Promise((resolve) => {
  const m = MS.el('div', { class: 'modal' });
  const s = MS.el('div', { class: 'sheet' });
  s.innerHTML = `<h3>✍️ 在框里签名</h3><canvas class="sigpad"></canvas>
  <div class="row" style="margin-top:10px"><div class="seg grow" data-k="color"><button data-v="#111" class="on">黑色</button><button data-v="#1a3fb0">蓝色</button><button data-v="#b01a1a">红色</button></div></div>
  <div class="row" style="margin-top:10px"><button class="btn grow" data-a="clear">清除重签</button><button class="btn grow" data-a="cancel">取消</button><button class="btn primary grow" data-a="ok">用这个签名</button></div>`;
  m.appendChild(s); document.body.appendChild(m);
  const c = s.querySelector('canvas'); const dpr = Math.min(3, window.devicePixelRatio || 1);
  const r = c.getBoundingClientRect(); c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const ctx = c.getContext('2d'); let color = '#111', drawing = false, last = null, inked = false;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pt = e => { const b = c.getBoundingClientRect(); return { x: (e.clientX - b.left) * dpr, y: (e.clientY - b.top) * dpr, p: e.pressure || 0.5 }; };
  c.addEventListener('pointerdown', e => { drawing = true; c.setPointerCapture(e.pointerId); last = pt(e); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(last.x, last.y, 1.6 * dpr, 0, 7); ctx.fill(); inked = true; });
  c.addEventListener('pointermove', e => { if (!drawing) return; const p = pt(e); ctx.strokeStyle = color; ctx.lineWidth = (2.2 + p.p * 2.2) * dpr; ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
  const up = () => { drawing = false; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  s.querySelectorAll('[data-k=color] button').forEach(b => b.onclick = () => { s.querySelectorAll('[data-k=color] button').forEach(x => x.classList.remove('on')); b.classList.add('on'); color = b.dataset.v; });
  s.querySelector('[data-a=clear]').onclick = () => { ctx.clearRect(0, 0, c.width, c.height); inked = false; };
  s.querySelector('[data-a=cancel]').onclick = () => { m.remove(); resolve(null); };
  s.querySelector('[data-a=ok]').onclick = () => { if (!inked) { MS.toast('还没签名哦'); return; } const t = MS.trimCanvas(c); m.remove(); resolve(t); };
});
MS.trimCanvas = (c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null; const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
  const o = MS.newCanvas(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height); return o;
};
