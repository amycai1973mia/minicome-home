(function () {
  var STORAGE_KEY = "minicome-lang";

  var I18N = {
    zh: {
      pageTitle: "Amy 的小站 · Minicome",
      aboutPageTitle: "关于我 · Minicome",
      preview: "预览稿 · 尚未上线",
      siteTitle: "Amy 的小站",
      subtitle: "点下面的卡片就能进入",
      aboutTitle: "关于我",
      aboutSub: "个人简介",
      puzzleTitle: "家庭照片拼图",
      puzzleSub: "用自己的照片拼图，游客也能玩",
      costcoTitle: "Costco 小票助手",
      costcoSub: "小票记录与价格监控",
      secretaryTitle: "秘书小助手",
      secretarySub: "照片备注、表格填写、文档扫描（本地处理）",
      photoTitle: "拍照不求人",
      photoSub: "补光 + 3 秒自动自拍（试用版）",
      feedbackTitle: "留言反馈",
      feedbackSub: "进入拼图后点「设置 → 反馈/讨论」",
      aboutHeading: "关于我",
      draftLabel: "草案",
      aboutP1: "我是 Amy Cai，住在温哥华地区，是一位独立开发者。",
      aboutP2: "我以 Minicome Ltd. 的名义，做面向家庭的实用小工具，日常会用 AI 工具（包括 Grok）一起开发。",
      aboutP3: "欢迎试玩。有想法，可以通过「留言反馈」告诉我。",
      backHome: "回到首页"
    },
    en: {
      pageTitle: "Amy's Site · Minicome",
      aboutPageTitle: "About Me · Minicome",
      preview: "Preview — not published yet",
      siteTitle: "Amy's Site",
      subtitle: "Tap a card to open it",
      aboutTitle: "About Me",
      aboutSub: "A short introduction",
      puzzleTitle: "Family Photo Puzzle",
      puzzleSub: "Make a puzzle from your own photos — guests can play too",
      costcoTitle: "Costco Receipt Helper",
      costcoSub: "Receipt records and price tracking",
      secretaryTitle: "Mini Secretary",
      secretarySub: "Photo notes, forms, and document scan — all on your device",
      photoTitle: "Hands-free Photos",
      photoSub: "Fill light + 3-second auto selfie (trial)",
      feedbackTitle: "Feedback",
      feedbackSub: "In the puzzle app, go to Settings → Feedback",
      aboutHeading: "About Me",
      draftLabel: "Draft",
      aboutP1: "I'm Amy Cai, an independent builder in the Vancouver area.",
      aboutP2: "I publish family-friendly consumer web apps under Minicome Ltd., and I build with AI tools, including Grok.",
      aboutP3: "You're welcome to try the apps and share your thoughts in Feedback.",
      backHome: "Back to home"
    }
  };

  function getLang() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "zh") return saved;
    } catch (e) {}
    return "zh";
  }

  function applyLang(lang) {
    if (lang !== "en" && lang !== "zh") lang = "zh";
    var dict = I18N[lang];
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (dict[key] != null) el.textContent = dict[key];
    });

    var titleKey = document.body.getAttribute("data-title-key");
    if (titleKey && dict[titleKey]) document.title = dict[titleKey];

    document.querySelectorAll("[data-set-lang]").forEach(function (btn) {
      var on = btn.getAttribute("data-set-lang") === lang;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });

    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {}
  }

  applyLang(getLang());

  document.querySelectorAll("[data-set-lang]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyLang(btn.getAttribute("data-set-lang"));
    });
  });
})();
