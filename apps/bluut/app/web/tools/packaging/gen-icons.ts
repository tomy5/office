import { chromium } from "@playwright/test";
import { generateBluut } from "@office/branding/bluut";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  async function render(source: string, size: number, background = "transparent"): Promise<Buffer> {
    // 画面も画像と同じ大きさにする。
    await page.setViewportSize({ width: size, height: size });
    const sized = source.replace("<svg ", `<svg width="${size}" height="${size}" `);
    await page.setContent(`<html><body style="margin:0;background:${background}">${sized}</body></html>`);
    return page.locator("svg").screenshot({ omitBackground: true });
  }

  await generateBluut(render);
} finally {
  await browser.close();
}
