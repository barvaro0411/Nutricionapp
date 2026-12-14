import type Tesseract from "tesseract.js";
import { Measurement, MetricKey, metrics } from "@/utils/bodyComposition";
import { readReport, ScannedPage } from "@/utils/compositionReader";

const root = "/ocr-v1";
type Engine = typeof Tesseract;
let loading: Promise<Engine> | undefined;

function loadEngine() {
  if (!loading) {
    loading = new Promise<Engine>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = root + "/tesseract.min.js";
      script.onload = () => resolve((window as Window & { Tesseract?: Engine }).Tesseract!);
      script.onerror = () => { loading = undefined; reject(new Error("OCR")); };
      document.head.appendChild(script);
    });
  }
  return loading;
}

// Invoke synchronously from the tap so mobile Safari can open the camera.
export function pickReport(camera: boolean, onFiles: (files: File[]) => void) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = !camera;
  if (camera) input.setAttribute("capture", "environment");
  input.onchange = () => {
    const files = Array.from(input.files ?? []);
    if (files.length) onFiles(files);
  };
  input.click();
}

async function drawPhoto(file: File, maxSize = 2400) {
  if (file.size > 24 * 1024 * 1024) throw new Error("size");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(image.naturalHeight < 1100 ? 2 : 1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function reportThumbnail(file: File) {
  const canvas = await drawPhoto(file, 180);
  const thumbnail = canvas.toDataURL("image/jpeg", 0.75);
  canvas.width = 0;
  return thumbnail;
}

// InBody exports sometimes rotate the landscape history sheet by 90°.
// Locate the long red rule below the title before attempting header OCR.
// The text must still identify a known supplement to skip the main OCR pass.
function supplementHeader(canvas: HTMLCanvasElement) {
  const sample = document.createElement("canvas");
  sample.width = sample.height = 180;
  const ctx = sample.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0, 180, 180);
  const pixels = ctx.getImageData(0, 0, 180, 180).data;
  function hasRule(side: number) {
    for (let i = 1; i < 42; i++) {
      let red = 0;
      for (let j = 0; j < 180; j++) {
        const offset = 4 * [180 * i + j, 180 * j + 179 - i, 180 * (179 - i) + j, 180 * j + i][side];
        if (pixels[offset] - pixels[offset + 1] > 32 && pixels[offset] - pixels[offset + 2] > 32) red++;
      }
      if (red > 75) return true;
    }
    return false;
  }
  const side = [0, 1, 2, 3].find(hasRule);
  if (side === undefined) return;
  const header = document.createElement("canvas");
  const w = side % 2 ? canvas.height : canvas.width;
  const h = side % 2 ? canvas.width : canvas.height;
  header.width = w;
  header.height = Math.floor(h * (w > h ? 0.16 : 0.14));
  const out = header.getContext("2d")!;
  out.translate(w / 2, h / 2);
  out.rotate(-side * Math.PI / 2);
  out.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return header;
}

// The standard Spanish InBody sheet has three mass bars, then BMI and body fat.
// Anchor to the bars themselves. OCR of the whole row mixes scale ticks and values.
function detectBars(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas;
  if (w / h < 0.67 || w / h > 0.76) return;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const gray = (x: number, y: number) => pixels[(y * w + x) * 4 + 1];
  const bars: number[] = [];
  let run = 0;
  for (let y = Math.floor(h * 0.26); y < h * 0.56; y++) {
    let dark = 0;
    for (let x = Math.round(0.17 * w); x < 0.24 * w; x++) if (gray(x, y) < 95) dark++;
    if (dark > 0.055 * w) run++;
    else {
      if (run > h * 0.003 && run < h * 0.01) bars.push(y - Math.ceil(run / 2));
      run = 0;
    }
  }
  if (bars.length !== 5) return;
  const gap = bars[1] - bars[0];
  if (gap < 0.024 * h || gap > 0.033 * h || Math.abs(bars[2] - bars[1] - gap) > 0.1 * gap ||
      Math.abs(bars[4] - bars[3] - gap) > 0.1 * gap || Math.abs(bars[3] - bars[2] - 3.2 * gap) > 0.25 * gap) return;

  return { w, bars, gap, gray };
}

async function readBars(canvas: HTMLCanvasElement, worker: Tesseract.Worker, result: Measurement,
  layout: NonNullable<ReturnType<typeof detectBars>>) {
  const { w, bars, gap, gray } = layout;
  await worker.setParameters({ tessedit_pageseg_mode: "7" as Tesseract.PSM, tessedit_char_whitelist: "0123456789,." });
  const tile = document.createElement("canvas");
  const ctx = tile.getContext("2d")!;
  async function readValue(key: MetricKey, x: number, y: number, integer = false) {
    // Exclude the adjacent kcal label when reading basal metabolism.
    const width = key === "bmr" ? 117 : 150;
    tile.width = width + 32;
    tile.height = 86;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, tile.width, tile.height);
    ctx.drawImage(canvas, Math.round(x), Math.round(y - gap * 0.29), Math.round(gap * width / 99),
      Math.round(gap * 0.55), 16, 16, width, 54);
    const { data } = await worker.recognize(tile);
    if (data.confidence < 65) return;
    const raw = data.text.replace(/\s/g, "");
    if (integer ? !/^\d{1,4}$/.test(raw) : !/^\d{1,3}[.,]\d$/.test(raw)) return;
    const value = Number(raw.replace(",", "."));
    const { min, max } = metrics.find(m => m.key === key)!;
    if (value >= min && value <= max) {
      result.values[key] = value;
    }
  }
  const keys = ["weight", "skeletal", "fatMass", null, "fatPercent"] as const;
  for (const [i, y] of bars.entries()) {
    const key = keys[i];
    if (!key) continue;
    let end = Math.round(0.18 * w);
    for (let x = end; x < 0.6 * w && x - end < 0.006 * w; x++) {
      if (gray(x, y) < 175) end = x;
    }
    await readValue(key, end + gap * 0.09, y + gap * 0.09);
  }
  await readValue("bmr", w * 0.778, bars[0] - gap * 0.2, true);
  await readValue("visceral", w * 0.769, bars[1] - gap * 0.12, true);
}

export async function scanReport(file: File, signal: AbortSignal): Promise<ScannedPage> {
  let worker: Tesseract.Worker | undefined;
  let stopped = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let abort: () => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    abort = () => reject(new Error("cancelled"));
    signal.addEventListener("abort", abort);
    timeout = setTimeout(abort, 60000);
  });
  async function recognize() {
    const canvas = await drawPhoto(file);
    try {
      const engine = await loadEngine();
      if (stopped) throw new Error("cancelled");
      worker = await engine.createWorker("spa", engine.OEM.LSTM_ONLY, {
        langPath: root, workerPath: root + "/worker.min.js", workerBlobURL: false,
        corePath: root + "/tesseract-core-lstm.wasm.js", cacheMethod: "none",
        errorHandler: abort,
      });
      if (stopped) { await worker.terminate(); throw new Error("cancelled"); }
      await worker.setParameters({ tessedit_pageseg_mode: engine.PSM.SINGLE_BLOCK });
      const layout = detectBars(canvas);
      if (layout) {
        const header = document.createElement("canvas");
        header.width = canvas.width;
        header.height = Math.floor(canvas.height * 0.25);
        header.getContext("2d")!.drawImage(canvas, 0, 0);
        const result = readReport((await worker.recognize(header)).data.text);
        if (result.source === "InBody") {
          await readBars(canvas, worker, result, layout);
          return result;
        }
      }
      if (!layout) {
        const header = supplementHeader(canvas);
        if (header) {
          const page = readReport((await worker.recognize(header)).data.text);
          header.width = 0;
          if (page.kind === "guide" || page.kind === "history") return page;
        }
      }
      return readReport((await worker.recognize(canvas)).data.text);
    } finally {
      canvas.width = 0;
    }
  }
  try {
    return await Promise.race([recognize(), interrupted]);
  } finally {
    stopped = true;
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
    await worker?.terminate();
  }
}
