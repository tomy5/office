"use strict";
function createTree(root, openFile) {
  let selected;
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
  function directory(handle, current) {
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
          if (item === current) {
            selected = button;
            button.setAttribute("aria-current", "true");
          }
          button.onclick = async () => {
            try {
              if (await openFile(await item.getFile(), item)) {
                selected = button;
                button.setAttribute("aria-current", "true");
              }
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
    clear() {
      selected?.removeAttribute("aria-current");
    },
    open(handle, current) {
      const node = directory(handle, current);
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
