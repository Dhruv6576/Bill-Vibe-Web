/**
 * Removes white and near-white background pixels from a canvas context,
 * converting them to transparent pixels with smooth anti-aliasing.
 */
export const makeWhiteTransparent = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  threshold = 230
): void => {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const len = data.length;

  for (let i = 0; i < len; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a === 0) continue;

    // Perceived luminance
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

    // Completely transparent if all RGB channels exceed threshold or luminance is very high
    if ((r >= threshold && g >= threshold && b >= threshold) || luminance >= threshold + 10) {
      data[i + 3] = 0;
    } else if (luminance > threshold - 25) {
      // Smooth gradient transition to prevent jagged/pixelated edges
      const ratio = (threshold - luminance) / 25;
      data[i + 3] = Math.max(0, Math.min(a, Math.round(a * ratio)));
    }
  }

  ctx.putImageData(imgData, 0, 0);
};

export interface CompressOptions {
  removeWhiteBg?: boolean;
  threshold?: number;
}

/**
 * Compresses an image File into a lightweight PNG data URL suitable for localStorage and PDF rendering.
 * Scales down large camera / phone images to compact dimensions (~20KB - 40KB).
 * Optionally removes white/light backgrounds to make logos and signatures fully transparent.
 */
export const compressImageToDataUrl = (
  file: File,
  maxWidth = 400,
  maxHeight = 200,
  options: CompressOptions = {}
): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selected file is not an image.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;

        if (width <= 0 || height <= 0) {
          resolve(e.target?.result as string);
          return;
        }

        // Calculate aspect-ratio scale
        const scale = Math.min(maxWidth / width, maxHeight / height, 1);
        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        // Remove white background if requested
        if (options.removeWhiteBg) {
          makeWhiteTransparent(ctx, targetWidth, targetHeight, options.threshold ?? 230);
        }

        // Export as PNG to preserve transparent signature & logo backgrounds
        const dataUrl = canvas.toDataURL('image/png');
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Failed to decode image file.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
};

/**
 * Takes an existing image data URL (or image URL) and removes the white background,
 * returning a transparent PNG data URL.
 */
export const cleanImageBackground = (
  dataUrl: string,
  threshold = 230
): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!dataUrl) {
      resolve('');
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const width = img.naturalWidth || img.width || 300;
      const height = img.naturalHeight || img.height || 150;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      makeWhiteTransparent(ctx, width, height, threshold);

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to process image for transparency.'));
    img.src = dataUrl;
  });
};

