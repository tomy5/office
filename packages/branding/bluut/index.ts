import { writeFileSync } from "node:fs";
import { brandSvg, generateIcons, type Renderer } from "../generate.ts";

export async function generateBluut(render: Renderer) {
  const svg = brandSvg("bluut");
  await generateIcons(svg, render, [
    { file: "public/icon-192.png", size: 192 },
    { file: "public/icon-512.png", size: 512 },
    { file: "public/apple-touch-icon.png", size: 180, background: "#FFFFFF" },
  ], ["public/icon.svg", "../../site/about/icon.svg", "../../site/images/icon.svg"]);
  await generateIcons(brandSvg("bluut", "file-icon.svg"), render, [
    { file: "public/file-icon-256.png", size: 256 },
    { file: "public/file-icon-512.png", size: 512 },
  ], ["public/file-icon.svg"]);

  // Mac と Windows の両方で、SVG から直接描画した同じ 16px 画像を使う。
  // ICO は 6 バイトのヘッダー、画像ごとに 16 バイトの目次、各サイズの PNG を順に並べる。
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const directory = Buffer.alloc(6 + 16 * sizes.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  const images: Buffer[] = [];
  let offset = directory.length;
  for (const [index, size] of sizes.entries()) {
    const png = await render(svg, size);
    if (size === 16) writeFileSync("../desktop/icon-16.png", png);
    const entry = 6 + index * 16;
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    images.push(png);
    offset += png.length;
  }
  writeFileSync("../desktop/icon.ico", Buffer.concat([directory, ...images]));
}
