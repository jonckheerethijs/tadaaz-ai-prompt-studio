import type {ImageAsset} from '../types.ts';

const MAX_LONG_EDGE = 1200;
const MAX_DATA_URL_CHARS = 1_000_000; // ~750 KB binary per image keeps 2-image requests fast & well under proxy caps

async function downscaleDataUrl(
  rawDataUrl: string,
  mimeType: string,
  naturalWidth: number,
  naturalHeight: number,
): Promise<{dataUrl: string; mimeType: string}> {
  const longEdge = Math.max(naturalWidth, naturalHeight);
  if (longEdge <= MAX_LONG_EDGE && rawDataUrl.length <= MAX_DATA_URL_CHARS) {
    return {dataUrl: rawDataUrl, mimeType};
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('Selected file could not be decoded as an image.'));
    el.src = rawDataUrl;
  });

  const scale = longEdge > MAX_LONG_EDGE ? MAX_LONG_EDGE / longEdge : 1;
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {dataUrl: rawDataUrl, mimeType};
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const tryPng =
    mimeType === 'image/png' ? canvas.toDataURL('image/png') : null;
  if (tryPng && tryPng.length <= MAX_DATA_URL_CHARS) {
    return {dataUrl: tryPng, mimeType: 'image/png'};
  }

  let quality = 0.86;
  let jpeg = canvas.toDataURL('image/jpeg', quality);
  while (jpeg.length > MAX_DATA_URL_CHARS && quality > 0.6) {
    quality -= 0.1;
    jpeg = canvas.toDataURL('image/jpeg', quality);
  }
  return {dataUrl: jpeg, mimeType: 'image/jpeg'};
}

export async function fileToImageAsset(file: File): Promise<ImageAsset> {
  const validTypes = [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
  ];
  const mimeType =
    file.type.toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : file.type.toLowerCase() || 'image/png';

  if (!validTypes.includes(mimeType)) {
    throw new Error('Please upload a PNG, JPEG, WebP, or GIF image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('Selected file could not be decoded as an image.'));
    el.src = rawDataUrl;
  });

  const naturalWidth = img.naturalWidth;
  const naturalHeight = img.naturalHeight;

  if (!naturalWidth || !naturalHeight) {
    throw new Error('Image has invalid dimensions.');
  }

  const compacted = await downscaleDataUrl(
    rawDataUrl,
    mimeType,
    naturalWidth,
    naturalHeight,
  );

  return {
    dataUrl: compacted.dataUrl,
    mimeType: compacted.mimeType,
    fileName: file.name,
    width: naturalWidth,
    height: naturalHeight,
    rawRatio: naturalWidth / naturalHeight,
  };
}

export async function ensureCompactImageAsset(
  asset: ImageAsset | null,
): Promise<ImageAsset | null> {
  if (!asset) return null;
  if (asset.dataUrl.length <= MAX_DATA_URL_CHARS) return asset;
  try {
    const compacted = await downscaleDataUrl(
      asset.dataUrl,
      asset.mimeType,
      asset.width || 1200,
      asset.height || 1200,
    );
    return {
      ...asset,
      dataUrl: compacted.dataUrl,
      mimeType: compacted.mimeType,
    };
  } catch {
    return asset;
  }
}

export function extractBase64Payload(dataUrl: string | null | undefined): {
  data: string;
  mimeType: string;
} {
  const safe = String(dataUrl || '');
  const match = /^data:([^;]+);base64,(.+)$/s.exec(safe);
  if (match) {
    return {mimeType: match[1], data: match[2]};
  }
  return {mimeType: 'image/png', data: safe};
}

export async function createThumbnailDataUrl(
  dataUrl: string,
  maxEdge = 220,
): Promise<string> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Thumbnail decode failed'));
      el.src = dataUrl;
    });
    const longEdge = Math.max(img.naturalWidth, img.naturalHeight);
    if (!longEdge || longEdge <= maxEdge) return dataUrl;
    const scale = maxEdge / longEdge;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return dataUrl;
  }
}
