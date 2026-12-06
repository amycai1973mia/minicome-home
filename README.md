# minicome-home

2026-12-06 起网站暂时只显示「建设中」页（index.html + 404.html，noindex）。
完整旧站备份：分支 `backup/site-2026-12-06`、标签 `site-before-construction-2026-12-06`（commit 76713e6）。
mini-secretary/sw.js、xianban/sw.js 是注销旧离线缓存用的，恢复时会被旧文件覆盖。

恢复：git checkout main && git checkout site-before-construction-2026-12-06 -- . && git rm -q 404.html robots.txt && git commit -m "Restore site" && git push
