"use strict";
function setupThemes() {
  const mode = document.querySelector("#theme");
  const preference = "leet.appearance";
  function read() {
    try {
      return JSON.parse(localStorage.getItem(preference) ?? "null")?.dark === true;
    } catch {
      return false;
    }
  }
  function apply(dark) {
    document.body.classList.toggle("dark", dark);
    mode.querySelector("use").setAttribute("href", dark ? "#sun" : "#moon");
    const label = dark ? "ライトモード" : "ダークモード";
    setHint(mode, label);
    mode.setAttribute("aria-label", label);
  }
  mode.onclick = () => {
    const dark = !document.body.classList.contains("dark");
    apply(dark);
    try {
      localStorage.setItem(preference, JSON.stringify({ dark }));
    } catch {
    }
  };
  window.addEventListener("storage", (event) => {
    if (event.key === preference || event.key === null) apply(read());
  });
  apply(read());
}
function setupFonts() {
  const choices = /* @__PURE__ */ new Map([
    ["Zen Kaku Gothic New", { pkg: "zen-kaku-gothic-new", css: "var(--ui)" }],
    ["Noto Sans JP", { pkg: "noto-sans-jp", css: 'Inter,"Noto Sans JP",sans-serif' }],
    ["BIZ UDPゴシック", { pkg: "biz-udpgothic", css: '"BIZ UDPGothic Latin","BIZ UDPGothic","Noto Sans JP",sans-serif' }],
    ["BIZ UDP明朝", { pkg: "biz-udpmincho", css: '"BIZ UDPMincho Latin","BIZ UDPMincho","Noto Sans JP",serif' }]
  ]);
  function bind(id, property, initial) {
    const select = $("#" + id);
    for (const name of choices.keys()) select.add(new Option(name, name));
    const key = "vleet." + id;
    select.value = initial;
    try {
      const stored = localStorage.getItem(key);
      if (stored && choices.has(stored)) select.value = stored;
    } catch {
    }
    function apply() {
      $("#reader").style.setProperty(property, choices.get(select.value).css);
      editor.measure();
    }
    select.onchange = () => {
      apply();
      try {
        localStorage.setItem(key, select.value);
      } catch {
      }
    };
    apply();
    return () => choices.get(select.value).pkg;
  }
  const heading = bind("headingFont", "--heading-font", "Zen Kaku Gothic New");
  const body = bind("bodyFont", "--body", "Noto Sans JP");
  document.fonts.addEventListener("loadingdone", () => editor.measure());
  window.VleetFontData = {};
  const loading = /* @__PURE__ */ new Map();
  function load(pkg) {
    const cached = loading.get(pkg);
    if (cached) return cached;
    const pending = loadScript("font-" + pkg).then(() => {
      const data = window.VleetFontData[pkg];
      if (!data) throw new Error("Missing font: " + pkg);
      return data;
    }).catch((error) => {
      loading.delete(pkg);
      throw error;
    });
    loading.set(pkg, pending);
    return pending;
  }
  return async () => {
    const [h, b] = await Promise.all([load(heading()), load(body())]);
    return { heading: h, body: b };
  };
}
