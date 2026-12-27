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
    ["Zen Kaku Gothic New", "var(--ui)"],
    ["Noto Sans JP", 'Inter,"Noto Sans JP",sans-serif'],
    ["BIZ UDPゴシック", '"BIZ UDPGothic Latin","BIZ UDPGothic","Noto Sans JP",sans-serif'],
    ["BIZ UDP明朝", '"BIZ UDPMincho Latin","BIZ UDPMincho","Noto Sans JP",serif']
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
      $("#reader").style.setProperty(property, choices.get(select.value));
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
  }
  bind("headingFont", "--heading-font", "Zen Kaku Gothic New");
  bind("bodyFont", "--body", "Noto Sans JP");
  document.fonts.addEventListener("loadingdone", () => editor.measure());
}
