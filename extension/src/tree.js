"use strict";
function createTree(root, openFile) {
  const buttons = /* @__PURE__ */ new WeakMap();
  let selected;
  function select(item) {
    if (selected) buttons.get(selected)?.removeAttribute("aria-current");
    selected = item;
    if (item) buttons.get(item)?.setAttribute("aria-current", "true");
  }
  const collator = new Intl.Collator("ja", { numeric: true });
  function label(element, icon, name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + icon);
    svg.append(use);
    const span = document.createElement("span");
    span.textContent = element.title = name;
    element.append(svg, span);
  }
  function directory(handle) {
    const node = document.createElement("details");
    const summary = document.createElement("summary");
    const children = document.createElement("div");
    label(summary, "folder", handle.name);
    node.append(summary, children);
    node.ontoggle = async () => {
      if (!node.open || children.childNodes.length) return;
      children.textContent = "読み込み中…";
      try {
        const entries = [];
        for await (const item of handle.values()) {
          if (!("values" in item || "getFile" in item)) continue;
          if (item.name.startsWith(".") || item.name === "node_modules") continue;
          if (item.kind === "directory" || /\.(md|mdown|markdown|txt)$/i.test(item.name)) entries.push(item);
        }
        entries.sort((a, b) => a.kind === b.kind ? collator.compare(a.name, b.name) : a.kind === "directory" ? -1 : 1);
        children.replaceChildren();
        for (const item of entries) {
          if (item.kind === "directory") {
            children.append(directory(item));
            continue;
          }
          const button = document.createElement("button");
          label(button, "file", item.name);
          buttons.set(item, button);
          if (item === selected) button.setAttribute("aria-current", "true");
          button.onclick = async () => {
            try {
              if (await openFile(await item.getFile(), item)) select(item);
            } catch {
              alert("ファイルを開けません。フォルダを開き直してください。");
            }
          };
          children.append(button);
        }
        if (!entries.length) children.textContent = "対象ファイルなし";
      } catch {
        children.textContent = "フォルダを読み込めません";
      }
    };
    return node;
  }
  return {
    select,
    clear() {
      select();
    },
    open(handle, current) {
      select(current);
      const node = directory(handle);
      root.replaceChildren(node);
      node.open = true;
    }
  };
}
function directoryFromFiles(files) {
  const folder = (name) => ({ name, kind: "directory", items: /* @__PURE__ */ new Map(), values() {
    return this.items.values();
  } });
  const root = folder(files[0].webkitRelativePath.split("/")[0]);
  for (const file of files) {
    const parts = file.webkitRelativePath.split("/").slice(1, -1);
    let node = root;
    for (const part of parts) {
      const child = node.items.get(part) ?? folder(part);
      if (child.kind !== "directory") throw new Error("Invalid directory path");
      node.items.set(part, child);
      node = child;
    }
    node.items.set(file.name, { kind: "file", name: file.name, getFile: () => file });
  }
  return root;
}
