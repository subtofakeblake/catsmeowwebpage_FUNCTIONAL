// Rebuilds the public pages from content.json:  node build.mjs
// The editor does this by itself when you press Publish. Only run it after changing render.js or content.json by hand.
import fs from "node:fs";
import "./public/assets/numbers.js";
import "./public/assets/render.js";

const root = new URL("./", import.meta.url);
const content = JSON.parse(fs.readFileSync(new URL("content.json", root), "utf8"));
for (const [file, html] of Object.entries(CMRender.create(content).all())) {
  fs.writeFileSync(new URL(`public/${file}`, root), html);
  console.log("public/" + file);
}
