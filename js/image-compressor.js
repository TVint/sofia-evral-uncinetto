/**
 * Client-side Image Compressor using HTML5 Canvas
 * Resizes images so the longest side is <= 1400px and compresses to WebP (with JPEG fallback).
 */

export async function compressImage(file, { maxSide = 1400, quality = 0.84 } = {}) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Seleziona un file immagine valido (JPG, PNG, WebP o HEIC convertito).');
  }

  const bitmap = await loadImage(file);
  const { width, height } = fitDimensions(bitmap.width, bitmap.height, maxSide);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { alpha: false });
  // Fill with warm cotton-paper tone in case of transparent PNG
  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);

  // Prefer WebP when supported by browser canvas, fallback to JPEG
  let mimeType = 'image/webp';
  let ext = 'webp';
  let dataUrl = canvas.toDataURL(mimeType, quality);

  if (!dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/jpeg';
    ext = 'jpg';
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  const base64 = dataUrl.split(',')[1];
  const byteSize = Math.round((base64.length * 3) / 4);

  return {
    dataUrl,
    base64,
    mimeType,
    ext,
    width,
    height,
    byteSize,
    originalSize: file.size,
  };
}

function fitDimensions(w, h, maxSide) {
  if (w <= maxSide && h <= maxSide) return { width: w, height: h };
  const ratio = w > h ? maxSide / w : maxSide / h;
  return {
    width: Math.round(w * ratio),
    height: Math.round(h * ratio),
  };
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Errore nella lettura del file immagine.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Formato immagine non supportato dal browser.'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
