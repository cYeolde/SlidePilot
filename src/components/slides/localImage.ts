export interface LocalImageAsset {
  dataUrl: string;
  width: number;
  height: number;
  aspectRatio: "16:9" | "4:3" | "1:1";
}

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 1280;
const MAX_DATA_URL_LEN = 580_000;

function pickAspectRatio(w: number, h: number): "16:9" | "4:3" | "1:1" {
  const ratio = w / Math.max(1, h);
  if (Math.abs(ratio - 1) <= 0.18) return "1:1";
  if (ratio > 1.55) return "16:9";
  return "4:3";
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("图片读取失败"));
    reader.onabort = () => reject(new Error("图片读取已中止"));
    reader.readAsDataURL(file);
  });
}

/**
 * Load & compress a user-selected local image into a PPTX/Share-safe PNG or JPEG dataUrl.
 * Stays within ~580 KB so APS KV persistence remains fast and reliable.
 */
export async function readLocalImageFile(file: File): Promise<LocalImageAsset> {
  if (!/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type)) {
    throw new Error("仅支持 PNG、JPG、WebP 或 GIF 图片");
  }
  if (file.size === 0) throw new Error("图片文件为空");
  if (file.size > MAX_INPUT_BYTES) throw new Error("图片超过 15 MB 上限，请压缩后再试");

  const rawUrl = await readAsDataUrl(file);
  const img = new Image();
  img.src = rawUrl;
  await img.decode();
  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const aspectRatio = pickAspectRatio(natW, natH);

  const scale = Math.min(1, MAX_EDGE / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  // If already PNG/JPEG within size & dimension budget, keep verbatim to preserve maximum sharpness.
  if (scale === 1 && /^data:image\/(?:png|jpeg);base64,/i.test(rawUrl) && rawUrl.length <= MAX_DATA_URL_LEN) {
    return { dataUrl: rawUrl, width: natW, height: natH, aspectRatio };
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建图片画布");
  ctx.drawImage(img, 0, 0, w, h);

  // Prefer PNG for small screenshots/transparency; fall back to progressive JPEG quality if needed.
  if (file.type === "image/png" || file.type === "image/webp") {
    const png = canvas.toDataURL("image/png");
    if (png.length <= MAX_DATA_URL_LEN) {
      return { dataUrl: png, width: w, height: h, aspectRatio };
    }
  }

  for (const quality of [0.88, 0.78, 0.66, 0.52]) {
    const jpg = canvas.toDataURL("image/jpeg", quality);
    if (jpg.length <= MAX_DATA_URL_LEN) {
      return { dataUrl: jpg, width: w, height: h, aspectRatio };
    }
  }

  // Last resort: shrink further to 800px max edge
  const smallScale = Math.min(1, 800 / Math.max(natW, natH));
  canvas.width = Math.max(1, Math.round(natW * smallScale));
  canvas.height = Math.max(1, Math.round(natH * smallScale));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const compact = canvas.toDataURL("image/jpeg", 0.75);
  if (compact.length > MAX_DATA_URL_LEN) throw new Error("图片压缩后仍过大，请换一张分辨率更低的图片");
  return { dataUrl: compact, width: canvas.width, height: canvas.height, aspectRatio };
}
