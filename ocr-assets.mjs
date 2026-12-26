import { mkdirSync, copyFileSync } from "node:fs";
mkdirSync("dist/ocr", { recursive: true });
for (const [source, name] of [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  [
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
    "tesseract-core-lstm.wasm.js",
  ],
  [
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    "eng.traineddata.gz",
  ],
  ["tesseract.js/LICENSE.md", "license.txt"],
])
  copyFileSync("node_modules/" + source, "dist/ocr/" + name);
