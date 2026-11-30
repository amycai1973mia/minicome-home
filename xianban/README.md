# 先办（零版本）

伴侣一对一提醒的最小闭环：连接码配对 → 一方发提醒 → 另一方实时收到。

- 网址：https://www.minicome.com/xianban/
- 后端：Firebase 项目 `xianban-app-amy`（Spark 免费方案，未绑卡）：Firestore（us-west1）+ 匿名登录
- 安全规则：`firebase/firestore.rules`（只有配好对的两台设备能读写这一对的数据；配对码一旦被用不可再加入）
- 测试：`node test-pair.mjs http://localhost:8765/`（先在本目录 `python3 -m http.server 8765`）；截图在 `shots/`
- 不做：视频、日历、健康记录、伪装模式、阅后即焚
