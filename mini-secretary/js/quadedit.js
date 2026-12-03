/* 手动调整四个角：返回新的四点（原图坐标），取消返回 null */
MS.editQuad = (canvas, pts, title) => new Promise((resolve) => {
  const m = MS.el('div', { class: 'modal' }); const s = MS.el('div', { class: 'sheet' });
  s.innerHTML = `<h3>${title || '拖动四个圆圈，对准文件的四个角'}</h3><div class="quadwrap"></div>
  <div class="row" style="margin-top:12px"><button class="btn grow" data-a="all">整张图</button><button class="btn grow" data-a="cancel">取消</button><button class="btn primary grow" data-a="ok">确定</button></div>`;
  m.appendChild(s); document.body.appendChild(m);
  const wrap = s.querySelector('.quadwrap');
  const view = MS.scaleCanvas(canvas, 1400); const vc = MS.newCanvas(view.width, view.height); wrap.appendChild(vc);
  const maxH = window.innerHeight * 0.62; if (view.height / view.width * wrap.clientWidth > maxH) { wrap.style.width = (maxH * view.width / view.height) + 'px'; wrap.style.margin = '0 auto'; }
  const P = pts.map(p => ({ x: p.x, y: p.y }));
  const hs = P.map((p, i) => { const h = MS.el('div', { class: 'handle', 'data-i': i }); wrap.appendChild(h); return h; });
  const draw = () => {
    const ctx = vc.getContext('2d'); const k = view.width / canvas.width; ctx.drawImage(view, 0, 0);
    ctx.fillStyle = 'rgba(224,120,58,.18)'; ctx.strokeStyle = '#e0783a'; ctx.lineWidth = Math.max(2, view.width / 300);
    ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p.x * k, p.y * k) : ctx.moveTo(p.x * k, p.y * k)); ctx.closePath(); ctx.fill(); ctx.stroke();
    const W = wrap.clientWidth / canvas.width; P.forEach((p, i) => { hs[i].style.left = (p.x * W) + 'px'; hs[i].style.top = (p.y * W) + 'px'; });
  };
  hs.forEach((h, i) => {
    h.addEventListener('pointerdown', e => { h.setPointerCapture(e.pointerId); e.preventDefault(); });
    h.addEventListener('pointermove', e => { if (!h.hasPointerCapture(e.pointerId)) return; const b = wrap.getBoundingClientRect(); const W = canvas.width / b.width; P[i].x = Math.min(canvas.width, Math.max(0, (e.clientX - b.left) * W)); P[i].y = Math.min(canvas.height, Math.max(0, (e.clientY - b.top) * W)); draw(); });
  });
  s.querySelector('[data-a=all]').onclick = () => { const w = canvas.width, h = canvas.height; [[0,0],[w,0],[w,h],[0,h]].forEach((q, i) => { P[i].x = q[0]; P[i].y = q[1]; }); draw(); };
  s.querySelector('[data-a=cancel]').onclick = () => { m.remove(); resolve(null); };
  s.querySelector('[data-a=ok]').onclick = () => { m.remove(); resolve(MS.orderQuad(P)); };
  requestAnimationFrame(draw); window.addEventListener('resize', draw, { once: true });
});
