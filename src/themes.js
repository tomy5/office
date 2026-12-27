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
    mode.title = label + " (Ctrl+Shift+L)";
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
  window.addEventListener("keydown", (event) => {
    if (event.isComposing || event.repeat || !event.ctrlKey || !event.shiftKey || event.metaKey || event.altKey || document.querySelector("dialog[open]") || event.keyCode === 229) return;
    if (event.code !== "KeyL") return;
    event.preventDefault();
    mode.click();
  }, true);
  apply(read());
}
