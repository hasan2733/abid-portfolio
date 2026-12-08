(function (global) {
  "use strict";

  const COMPRESSIBLE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".bmp"]);
  const COMPRESSIBLE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/bmp"]);

  function extname(filename) {
    const str = String(filename || "");
    const dot = str.lastIndexOf(".");
    return dot === -1 ? "" : str.slice(dot).toLowerCase();
  }

  function replaceExtension(filename, newExt) {
    const clean = String(filename || "image").trim() || "image";
    const dot = clean.lastIndexOf(".");
    const base = dot === -1 ? clean : clean.slice(0, dot);
    return `${base}${newExt}`;
  }

  function extForMime(mime) {
    if (mime === "image/webp") return ".webp";
    if (mime === "image/png") return ".png";
    return ".jpg";
  }

  function isCompressibleImage(file) {
    if (!file) return false;
    const type = String(file.type || "").toLowerCase();
    const ext = extname(file.name);
    if (ext === ".svg" || ext === ".gif" || type === "image/svg+xml" || type === "image/gif") {
      return false;
    }
    return COMPRESSIBLE_TYPES.has(type) || COMPRESSIBLE_EXTS.has(ext);
  }

  function estimateDataUrlBytes(dataUrl) {
    const str = String(dataUrl || "");
    const comma = str.indexOf(",");
    if (comma === -1) return 0;
    const b64 = str.slice(comma + 1).replace(/\s+/g, "");
    if (!b64) return 0;
    const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 102.4) / 10} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function loadImageFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not decode image file"));
      img.src = dataUrl;
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read selected file"));
      reader.readAsDataURL(file);
    });
  }

  async function compressDataUrl(originalDataUrl, filename, options = {}) {
    const format = ["image/webp", "image/jpeg", "image/png"].includes(options.format)
      ? options.format
      : "image/webp";
    const maxDim = Math.max(0, Number(options.maxDim ?? 1600));
    const qualityRaw = Number(options.quality ?? 0.86);
    const quality = Math.max(0.4, Math.min(0.98, Number.isFinite(qualityRaw) ? qualityRaw : 0.86));

    const img = await loadImageFromDataUrl(originalDataUrl);
    const srcW = img.naturalWidth || img.width || 1;
    const srcH = img.naturalHeight || img.height || 1;
    const scale = maxDim > 0 ? Math.min(1, maxDim / Math.max(srcW, srcH)) : 1;
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas image compression is unsupported in this browser");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (format === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.drawImage(img, 0, 0, outW, outH);

    let outDataUrl = canvas.toDataURL(format, format === "image/png" ? undefined : quality);
    let usedFormat = format;

    // Older browsers lacking WebP encoding silently return image/png — fall back to high-quality JPEG
    if (format === "image/webp" && !outDataUrl.startsWith("data:image/webp")) {
      usedFormat = "image/jpeg";
      const jpegCanvas = document.createElement("canvas");
      jpegCanvas.width = outW;
      jpegCanvas.height = outH;
      const jctx = jpegCanvas.getContext("2d");
      if (jctx) {
        jctx.fillStyle = "#ffffff";
        jctx.fillRect(0, 0, outW, outH);
        jctx.imageSmoothingEnabled = true;
        jctx.imageSmoothingQuality = "high";
        jctx.drawImage(img, 0, 0, outW, outH);
        outDataUrl = jpegCanvas.toDataURL("image/jpeg", quality);
      }
    }

    const origBytes = estimateDataUrlBytes(originalDataUrl);
    const outBytes = estimateDataUrlBytes(outDataUrl);
    const savedPct = origBytes > 0 ? Math.round(((origBytes - outBytes) / origBytes) * 100) : 0;

    return {
      dataUrl: outDataUrl,
      filename: replaceExtension(filename, extForMime(usedFormat)),
      format: usedFormat,
      width: outW,
      height: outH,
      origWidth: srcW,
      origHeight: srcH,
      origBytes,
      bytes: outBytes,
      savedPct
    };
  }

  global.PortfolioImageOptimizer = {
    isCompressibleImage,
    estimateDataUrlBytes,
    formatBytes,
    loadImageFromDataUrl,
    readFileAsDataUrl,
    compressDataUrl
  };
})(window);
