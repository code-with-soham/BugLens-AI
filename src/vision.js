import { clock } from "./formats.js";
function loaded(node, event, start) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(fail, 15000);
    function end() {
      clearTimeout(timeout);
      node.removeEventListener(event, done);
      node.removeEventListener("error", fail);
    }
    function done() {
      end();
      resolve();
    }
    function fail() {
      end();
      reject(
        Error("Could not decode the file. Try PNG, JPEG, WebP, MP4 or WebM."),
      );
    }
    node.addEventListener(event, done);
    node.addEventListener("error", fail);
    start();
  });
}
function snapshot(node, w, h) {
  const c = document.createElement("canvas");
  const ratio = Math.min(1, 1400 / Math.max(w, h));
  c.width = Math.max(1, Math.round(w * ratio));
  c.height = Math.max(1, Math.round(h * ratio));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(node, 0, 0, c.width, c.height);
  return c;
}
export function measure(pixels, previous) {
  let sum = 0,
    squares = 0,
    changed = 0,
    n = 0;
  for (let i = 0; i < pixels.length; i += 16) {
    const l = (pixels[i] * 3 + pixels[i + 1] * 6 + pixels[i + 2]) / 10;
    sum += l;
    squares += l * l;
    n++;
    if (
      previous &&
      Math.max(
        ...[0, 1, 2].map((k) => Math.abs(pixels[i + k] - previous[i + k])),
      ) > 35
    )
      changed++;
  }
  return {
    flat: Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2)) < 4,
    change: Math.round((100 * changed) / n),
  };
}
export async function inspect(url, video, progress) {
  const node = video ? document.createElement("video") : new Image();
  node.muted = true;
  await loaded(node, video ? "loadeddata" : "load", () => {
    node.src = url;
  });
  const w = video ? node.videoWidth : node.naturalWidth,
    h = video ? node.videoHeight : node.naturalHeight;
  if (!w || !h || w * h > 40000000)
    throw Error("Choose a smaller image or recording.");
  if (video && node.duration === Infinity) {
    await loaded(node, "seeked", () => {
      node.currentTime = 1e7;
    });
    await loaded(node, "seeked", () => {
      node.currentTime = 0;
    });
  }
  const duration = video ? node.duration : 0;
  if (video && (!Number.isFinite(duration) || duration <= 0 || duration > 60.1))
    throw Error("Use a recording up to 60 seconds with a known duration.");
  const n = video ? Math.min(12, Math.max(3, Math.ceil(duration * 2))) : 1;
  let previous,
    peak = video ? 1 : 0;
  const frames = [];
  for (let i = 0; i < n; i++) {
    const time = video ? Math.max(0, ((duration - 0.08) * i) / (n - 1)) : 0;
    if (time > 0)
      await loaded(node, "seeked", () => {
        node.currentTime = time;
      });
    const c = snapshot(node, w, h);
    const pixels = c
      .getContext("2d")
      .getImageData(0, 0, c.width, c.height).data;
    const m = measure(pixels, previous);
    previous = pixels;
    frames.push({ ...m, time, canvas: c });
    if (i > 0 && m.change > frames[peak].change) peak = i;
    progress("Inspecting frame " + (i + 1) + " of " + n);
  }
  return { frames, peak, w, h, duration };
}
export async function localReport(scan, context, progress) {
  const { frames, peak, w, h, duration } = scan;
  let worker,
    lines = [],
    failed = false;
  try {
    const { createWorker } = await import("tesseract.js");
    progress("Starting private text recognition…");
    const base = location.origin + "/ocr/";
    worker = await createWorker("eng", 1, {
      workerPath: base + "worker.min.js",
      corePath: base + "tesseract-core-lstm.wasm.js",
      langPath: base.slice(0, -1),
      workerBlobURL: false,
    });
    for (const i of new Set(
      [0, peak, Math.floor(frames.length / 2), frames.length - 1].sort(
        (a, b) => a - b,
      ),
    )) {
      progress("Reading text at " + clock(frames[i].time));
      if (frames[i].flat) continue;
      const { data } = await worker.recognize(frames[i].canvas);
      for (const s of data.text.split("\n")) {
        const text = s.trim().replace(/\s+/g, " ").slice(0, 140);
        if (text.length > 3 && !lines.some((x) => x.text === text))
          lines.push({ text, time: frames[i].time });
      }
    }
  } catch {
    failed = true;
  } finally {
    await worker?.terminate();
  }
  const signal = lines.find((x) =>
    /\b(error|failed|failure|invalid|unavailable|crashed|cannot|denied|timeout|timed out|not found|exception|unable|unexpected|40[134]|5\d\d)\b/i.test(
      x.text,
    ),
  );
  const blank = frames.find((x) => x.flat);
  const evidence = signal || blank || frames[peak];
  const stamp = duration ? clock(evidence.time) + " · " : "";
  const observed = signal
    ? "Visible message (OCR) — " + signal.text
    : blank
      ? "A sampled frame is nearly uniform. Check whether content is missing."
      : "No explicit error detected. Verify the behavior manually.";
  const title =
    signal?.text ||
    (blank
      ? "Review nearly blank screen"
      : context.trim().split("\n")[0] ||
        "Review " +
          (duration ? "screen recording" : "screenshot") +
          " for unexpected behavior");
  const change = duration
    ? "\nLargest sampled change at " +
      clock(frames[peak].time) +
      " — " +
      frames[peak].change +
      "% of pixels compared to the preceding sample."
    : "";
  const description = [
    "Observed\n" + stamp + observed,
    "Expected\n" + (context.trim() || "Confirm the intended behavior."),
    "Verification\n" +
      (duration
        ? "Replay the recording at " +
          clock(evidence.time) +
          " and compare the preceding frame."
        : "Open the captured view and compare it with the expected state."),
    "Evidence\n" +
      w +
      " × " +
      h +
      " · " +
      frames.length +
      " frame(s) inspected" +
      change,
    failed
      ? "OCR unavailable. Pixel inspection only."
      : "On-device analysis · Verify OCR and severity before filing.",
  ].join("\n\n");
  return {
    title: title.slice(0, 110),
    priority:
      signal && /crash|5\d\d|exception/i.test(signal.text)
        ? "High"
        : signal || blank
          ? "Medium"
          : "Low",
    description,
  };
}
export async function sample() {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 620;
  const g = c.getContext("2d");
  g.fillStyle = "#eaeefa";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff";
  g.fillRect(110, 65, 860, 490);
  function line(t, y, size, color) {
    g.fillStyle = color;
    g.font = "bold " + size + "px Arial";
    g.fillText(t, 175, y);
  }
  line("ORBIT   /   Checkout", 150, 36, "#182349");
  line("Order summary", 235, 31, "#182349");
  line(
    "Aurora Pack                                    $24.00",
    293,
    26,
    "#515976",
  );
  g.fillStyle = "#ffeeef";
  g.fillRect(155, 335, 750, 75);
  line("Payment failed. Please try again.", 385, 35, "#b31f33");
  line("Try again", 500, 26, "#593bbb");
  return new File(
    [await new Promise((done) => c.toBlob(done))],
    "checkout-error.png",
    { type: "image/png" },
  );
}
