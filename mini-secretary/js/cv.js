/* 图像识别底层（OpenCV.js，本地运行）：找文件四角、拉正、去阴影、去手指、找表格格子 */
(function(){
let cvP = null;
MS.loadCV = () => cvP || (cvP = (async () => {
  MS.busy('第一次使用要加载识别引擎（约 10 MB，只下载一次，之后可离线用）…');
  try {
    await MS.loadScript('vendor/opencv.js');
    let c = window.cv;
    if (c instanceof Promise) c = await c; // 有的版本给 Promise
    // 注意：emscripten 的 Module 带 then()，直接 await 会死循环，所以这里轮询
    const t0 = Date.now(); while (!c.Mat) { if (Date.now() - t0 > 90000) throw new Error('识别引擎加载超时'); await new Promise(r => setTimeout(r, 50)); }
    if (c.then) try { delete c.then; } catch (e) {}
    window.cv = c; return c;
  } catch (e) { cvP = null; throw e; } finally { MS.busy(false); }
})());

MS.orderQuad = (P) => { // 排成 左上、右上、右下、左下
  const s = P.map(p => ({ x: p.x, y: p.y })); const cx = s.reduce((a, p) => a + p.x, 0) / 4, cy = s.reduce((a, p) => a + p.y, 0) / 4;
  s.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)); // 从左上开始顺时针(屏幕坐标)
  let k = 0, best = Infinity; s.forEach((p, i) => { const v = p.x + p.y; if (v < best) { best = v; k = i; } });
  return [0, 1, 2, 3].map(i => s[(k + i) % 4]);
};
const quadArea = (q) => { let a = 0; for (let i = 0; i < 4; i++) { const p = q[i], n = q[(i + 1) % 4]; a += p.x * n.y - n.x * p.y; } return Math.abs(a) / 2; };

/** 自动找文件四个角；找不到时返回 {pts: 稍内缩的整图, found:false} */
MS.detectQuad = (cv, canvas) => {
  const small = MS.scaleCanvas(canvas, 900); const k = canvas.width / small.width;
  const src = cv.imread(small); const gray = new cv.Mat(); const tmp = new cv.Mat(); const edges = new cv.Mat();
  const contours = new cv.MatVector(); const hier = new cv.Mat(); let best = null, bestA = 0; const total = small.width * small.height;
  const consider = (mask) => {
    cv.findContours(mask, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i); const a = cv.contourArea(c);
      if (a > total * 0.15 && a > bestA) {
        const peri = cv.arcLength(c, true); const ap = new cv.Mat();
        let q = null;
        for (const eps of [0.02, 0.03, 0.05]) { cv.approxPolyDP(c, ap, eps * peri, true); if (ap.rows === 4 && cv.isContourConvex(ap)) { q = []; for (let j = 0; j < 4; j++) q.push({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] }); break; } }
        if (!q) { const r = cv.minAreaRect(c); const pts = cv.RotatedRect.points(r); if (a / (r.size.width * r.size.height) > 0.85) q = pts.map(p => ({ x: p.x, y: p.y })); }
        ap.delete();
        if (q && quadArea(q) < total * 0.98) { best = q; bestA = a; }
      }
      c.delete();
    }
  };
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
    cv.Canny(gray, edges, 40, 120); const ker = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)); cv.dilate(edges, edges, ker); consider(edges);
    cv.threshold(gray, tmp, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); cv.morphologyEx(tmp, tmp, cv.MORPH_CLOSE, ker); consider(tmp);
    ker.delete();
  } finally { [src, gray, tmp, edges, contours, hier].forEach(m => m.delete()); }
  if (best) return { pts: MS.orderQuad(best.map(p => ({ x: p.x * k, y: p.y * k }))), found: true };
  const w = canvas.width, h = canvas.height, m = 0.04;
  return { pts: [{ x: w*m, y: h*m }, { x: w*(1-m), y: h*m }, { x: w*(1-m), y: h*(1-m) }, { x: w*m, y: h*(1-m) }], found: false };
};

/** 按透视几何估算纸张真实宽高比（Zhang & He 白板矫正法），失败返回 null */
MS.rectAspect = (pts, iw, ih) => {
  const u0 = iw / 2, v0 = ih / 2; const P = [pts[0], pts[1], pts[3], pts[2]].map(p => [p.x - u0, p.y - v0, 1]); // m1 左上 m2 右上 m3 左下 m4 右下
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [m1, m2, m3, m4] = P; const k2 = dot(cr(m1, m4), m3) / dot(cr(m2, m4), m3); const k3 = dot(cr(m1, m4), m2) / dot(cr(m3, m4), m2);
  const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
  let r; const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
  if (isFinite(f2) && f2 > 0 && Math.abs(n2[2] * n3[2]) > 1e-9) r = Math.sqrt((n2[0] ** 2 / f2 + n2[1] ** 2 / f2 + n2[2] ** 2) / (n3[0] ** 2 / f2 + n3[1] ** 2 / f2 + n3[2] ** 2));
  else r = Math.sqrt((n2[0] ** 2 + n2[1] ** 2) / (n3[0] ** 2 + n3[1] ** 2));
  if (!(isFinite(r) && r > 0.2 && r < 5)) return null;
  // 接近常见纸张（A4 / Letter，横竖）就对齐到标准比例
  for (const std of [1 / Math.SQRT2, 8.5 / 11, Math.SQRT2, 11 / 8.5]) if (Math.abs(r / std - 1) < 0.06) return std;
  return r;
};
/** 按四个角做透视拉正 */
MS.warpQuad = (cv, canvas, pts, maxSide, inset) => {
  maxSide = maxSide || 3000;
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let W = Math.max(d(pts[0], pts[1]), d(pts[3], pts[2])), H = Math.max(d(pts[0], pts[3]), d(pts[1], pts[2]));
  const r = MS.rectAspect(pts, canvas.width, canvas.height); if (r) { const area = W * H; W = Math.sqrt(area * r); H = W / r; }
  const s = Math.min(1, maxSide / Math.max(W, H)); W = Math.round(W * s); H = Math.round(H * s);
  const src = cv.imread(canvas); const dst = new cv.Mat();
  const a = cv.matFromArray(4, 1, cv.CV_32FC2, pts.flatMap(p => [p.x, p.y]));
  const b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, W, 0, W, H, 0, H]);
  const M = cv.getPerspectiveTransform(a, b);
  try { cv.warpPerspective(src, dst, M, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar()); const out = MS.newCanvas(W, H); cv.imshow(out, dst); if (!inset) return out;
    const ix = Math.round(W * inset), iy = Math.round(H * inset); const c2 = MS.newCanvas(W - 2 * ix, H - 2 * iy); c2.getContext('2d').drawImage(out, ix, iy, c2.width, c2.height, 0, 0, c2.width, c2.height); return c2; }
  finally { [src, dst, a, b, M].forEach(m => m.delete()); }
};

/** 去阴影/漂白背景。mode: 'color' 彩色增强, 'gray' 灰度, 'bw' 黑白, 'none' 原样 */
MS.enhance = (cv, canvas, mode) => {
  if (mode === 'none') return MS.cloneCanvas(canvas);
  const src = cv.imread(canvas); const rgb = new cv.Mat(); cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
  const planes = new cv.MatVector(); const out = new cv.MatVector(); const res = new cv.Mat();
  const long = Math.max(canvas.width, canvas.height); const ks = Math.max(15, Math.round(long / 60)) | 1;
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(ks, ks));
  const flatten = (p) => { // 背景估计：膨胀(去掉文字) + 模糊 → 用 原图/背景 拉平光照
    const bg = new cv.Mat(); const small = new cv.Mat(); const f = 4;
    cv.resize(p, small, new cv.Size(Math.max(1, Math.round(p.cols / f)), Math.max(1, Math.round(p.rows / f))), 0, 0, cv.INTER_AREA);
    const k2 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(Math.max(5, (ks / f) | 1), Math.max(5, (ks / f) | 1)));
    cv.dilate(small, small, k2); cv.medianBlur(small, small, Math.max(5, ((ks / f) | 1) + ((((ks / f) | 1) % 2) ? 0 : 1)));
    cv.resize(small, bg, new cv.Size(p.cols, p.rows), 0, 0, cv.INTER_LINEAR);
    const o = new cv.Mat(); cv.divide(p, bg, o, 255); small.delete(); bg.delete(); k2.delete(); return o;
  };
  try {
    if (mode === 'color') {
      cv.split(rgb, planes); for (let i = 0; i < 3; i++) { const p = planes.get(i); const o = flatten(p); out.push_back(o); p.delete(); o.delete(); }
      cv.merge(out, res); cv.convertScaleAbs(res, res, 1.15, -20); // 微调对比
    } else {
      const g = new cv.Mat(); cv.cvtColor(rgb, g, cv.COLOR_RGB2GRAY); const o = flatten(g); g.delete();
      if (mode === 'bw') { cv.adaptiveThreshold(o, res, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, (Math.round(long / 50) | 1) + 0, 12); }
      else { cv.convertScaleAbs(o, res, 1.2, -30); }
      o.delete();
    }
    const c = MS.newCanvas(canvas.width, canvas.height); cv.imshow(c, res); return c;
  } finally { [src, rgb, planes, out, res, kernel].forEach(m => m.delete()); }
};

/** 实验功能：找页边上的肤色块（手指）。返回 {mask: 每像素 0/255, removed: 像素数} */
MS.fingerMask = (cv, canvas) => {
  const src = cv.imread(canvas); const rgb = new cv.Mat(); const ycc = new cv.Mat(); const mask = new cv.Mat();
  const labels = new cv.Mat(), stats = new cv.Mat(), cents = new cv.Mat(); let removed = 0;
  try {
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB); cv.cvtColor(rgb, ycc, cv.COLOR_RGB2YCrCb);
    const lo = new cv.Mat(ycc.rows, ycc.cols, ycc.type(), [40, 138, 77, 0]); const hi = new cv.Mat(ycc.rows, ycc.cols, ycc.type(), [240, 178, 127, 0]);
    cv.inRange(ycc, lo, hi, mask); lo.delete(); hi.delete();
    const k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9)); cv.morphologyEx(mask, mask, cv.MORPH_OPEN, k);
    const n = cv.connectedComponentsWithStats(mask, labels, stats, cents, 8, cv.CV_32S);
    const W = canvas.width, H = canvas.height, edge = Math.round(Math.min(W, H) * 0.03), minA = W * H * 0.002, maxA = W * H * 0.12;
    const keep = new Uint8Array(n);
    for (let i = 1; i < n; i++) {
      const x = stats.intAt(i, 0), y = stats.intAt(i, 1), w = stats.intAt(i, 2), h = stats.intAt(i, 3), a = stats.intAt(i, 4);
      const touches = x <= edge || y <= edge || x + w >= W - edge || y + h >= H - edge;
      if (touches && a >= minA && a <= maxA) keep[i] = 1;
    }
    const fm = cv.Mat.zeros(H, W, cv.CV_8U); const L = labels.data32S; const F = fm.data;
    for (let i = 0; i < L.length; i++) if (keep[L[i]]) { F[i] = 255; removed++; }
    if (removed) cv.dilate(fm, fm, k, new cv.Point(-1, -1), 2);
    const out = new Uint8Array(fm.data); fm.delete(); k.delete();
    return { mask: out, removed };
  } finally { [src, rgb, ycc, mask, labels, stats, cents].forEach(m => m.delete()); }
};

/** 找表格格子：横线+竖线形态学，返回格子矩形（原图坐标） */
MS.detectCells = (cv, canvas) => {
  const small = MS.scaleCanvas(canvas, 1600); const k = canvas.width / small.width;
  const src = cv.imread(small); const g = new cv.Mat(); const bin = new cv.Mat(); const hz = new cv.Mat(); const vt = new cv.Mat(); const grid = new cv.Mat();
  const contours = new cv.MatVector(); const hier = new cv.Mat(); const cells = [];
  try {
    cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY);
    cv.adaptiveThreshold(g, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 25, 10);
    const hk = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(Math.max(15, Math.round(small.width / 30)), 1));
    const vk = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, Math.max(15, Math.round(small.height / 40))));
    cv.morphologyEx(bin, hz, cv.MORPH_OPEN, hk); cv.morphologyEx(bin, vt, cv.MORPH_OPEN, vk);
    cv.add(hz, vt, grid); const dk = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)); cv.dilate(grid, grid, dk, new cv.Point(-1, -1), 2);
    cv.bitwise_not(grid, grid);
    cv.findContours(grid, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const total = small.width * small.height;
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i); const r = cv.boundingRect(c); const a = cv.contourArea(c);
      if (a > total * 0.0008 && a < total * 0.4 && a / (r.width * r.height) > 0.75 && r.width > 18 && r.height > 12 &&
          r.x > 1 && r.y > 1 && r.x + r.width < small.width - 1 && r.y + r.height < small.height - 1)
        cells.push({ x: r.x * k, y: r.y * k, w: r.width * k, h: r.height * k });
      c.delete();
    }
    [hk, vk, dk].forEach(m => m.delete());
  } finally { [src, g, bin, hz, vt, grid, contours, hier].forEach(m => m.delete()); }
  // 去掉把别的格子包在里面的大框（整张表的外框）
  const inside = (o, c) => c.x + c.w / 2 > o.x && c.x + c.w / 2 < o.x + o.w && c.y + c.h / 2 > o.y && c.y + c.h / 2 < o.y + o.h;
  for (let i = cells.length - 1; i >= 0; i--) if (cells.filter(c => c !== cells[i] && inside(cells[i], c)).length >= 1) cells.splice(i, 1);
  cells.sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.h, b.h) / 2 ? a.x - b.x : a.y - b.y));
  return cells;
};
})();
