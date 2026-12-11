// 把构建产物内联进 dist/index.html，使该文件双击（file:// 协议）即可运行。
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";

const dist = path.resolve("dist");
const assetDir = path.join(dist, "assets");
let html = await readFile(path.join(dist, "index.html"), "utf8");
const files = await readdir(assetDir);

for (const name of files.filter((file) => file.endsWith(".css"))) {
  const css = await readFile(path.join(assetDir, name), "utf8");
  const pattern = new RegExp(`<link[^>]*href="\\./assets/${name}"[^>]*>`);
  if (!pattern.test(html)) continue;
  html = html.replace(pattern, () => `<style>\n${css}\n</style>`);
}

for (const name of files.filter((file) => file.endsWith(".js"))) {
  const js = (await readFile(path.join(assetDir, name), "utf8")).replace(/<\/script/gi, "<\\/script");
  const pattern = new RegExp(`<script[^>]*src="\\./assets/${name}"[^>]*></script>`);
  if (!pattern.test(html)) continue;
  html = html.replace(pattern, () => `<script type="module">\n${js}\n</script>`);
}

html = html.replace(/<link rel="modulepreload"[^>]*>/g, "");
await writeFile(path.join(dist, "index.html"), html);
console.log("inlined dist/index.html ->", Buffer.byteLength(html), "bytes");
