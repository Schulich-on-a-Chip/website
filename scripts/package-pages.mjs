import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";

const output = new URL("../_site/", import.meta.url);
await rm(output, { recursive: true, force: true });
await cp(new URL("../public/", import.meta.url), output, { recursive: true });
await cp(new URL("../dist/client/", import.meta.url), output, {
  recursive: true,
});

// The CDN in front of Pages caches CSS and JS for hours, so give every
// stylesheet and script URL a content hash to make each deploy fetch fresh copies.
const assets = (await readdir(output, { recursive: true }))
  .filter((file) => /\.(css|js|html)$/.test(file))
  .sort();
const hash = createHash("sha256");
for (const file of assets) hash.update(await readFile(new URL(file, output)));
const version = hash.digest("hex").slice(0, 10);
const rewrites = [
  [/\.html$/, /((?:href|src)="\/[^"]+\.(?:css|js))"/g],
  [/\.css$/, /(url\("\.{1,2}\/[^"]+\.css)"/g],
  [/\.js$/, /(from "\.{1,2}\/[^"]+\.js)"/g],
];
for (const file of assets) {
  const [, pattern] = rewrites.find(([type]) => type.test(file));
  const path = new URL(file, output);
  const text = await readFile(path, "utf8");
  const versioned = text.replace(pattern, (_, url) => `${url}?v=${version}"`);
  if (versioned !== text) await writeFile(path, versioned);
}

// GitHub Pages serves directory indexes for the extensionless navigation URLs.
for (const file of await readdir(output)) {
  if (!file.endsWith(".html") || file === "index.html" || file === "404.html")
    continue;
  const directory = new URL(`${file.slice(0, -5)}/`, output);
  await mkdir(directory, { recursive: true });
  await cp(new URL(file, output), new URL("index.html", directory));
}
await writeFile(new URL(".nojekyll", output), "");
