"use strict";
async function readMarkdown(file) {
  const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
  if (raw.includes("\0")) throw Error("Binary file");
  return raw;
}
function serializeMarkdown(text, previous) {
  const bom = previous.startsWith("\uFEFF") ? "\uFEFF" : "";
  const newline = previous.match(/\r\n?|\n/)?.[0] ?? "\n";
  return bom + text.replaceAll("\n", newline);
}
async function writeMarkdown(handle, contents, previous) {
  if (previous !== void 0) {
    const current = await readMarkdown(await handle.getFile());
    if (current !== previous) throw Error("File changed");
  }
  const stream = await handle.createWritable();
  await stream.write(contents);
  await stream.close();
}
