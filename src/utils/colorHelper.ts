/**
 * Color conversion and DOM sanitization utilities for html2canvas compatibility.
 * Resolves: "Attempting to parse an unsupported color function 'oklch'"
 */

let cachedCanvas: HTMLCanvasElement | null = null;
let cachedCtx: CanvasRenderingContext2D | null = null;

function getCanvasCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cachedCanvas) {
    try {
      cachedCanvas = document.createElement('canvas');
      cachedCanvas.width = 1;
      cachedCanvas.height = 1;
      cachedCtx = cachedCanvas.getContext('2d', { willReadFrequently: true });
    } catch {
      return null;
    }
  }
  return cachedCtx;
}

/**
 * Analytical pure JavaScript fallback for OKLCH to sRGB conversion.
 * Formula: OKLCH -> OKLab -> Linear sRGB -> Gamma-corrected sRGB
 */
function oklchToRgbMath(oklchStr: string): string {
  try {
    // Matches oklch(L C H [/ A]) where:
    // L: 0..1 or 0%..100%
    // C: 0..0.4 or 0%..100%
    // H: 0..360 or with deg/rad/turn
    // A (optional): 0..1 or 0%..100%
    const match = oklchStr.match(
      /oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+(?:deg|rad|turn)?)\s*(?:\/\s*([\d.]+%?))?\s*\)/i
    );
    if (!match) return '#000000';

    const [, lStr, cStr, hStr, aStr] = match;

    const L = lStr.endsWith('%') ? parseFloat(lStr) / 100 : parseFloat(lStr);
    const C = cStr.endsWith('%') ? (parseFloat(cStr) / 100) * 0.4 : parseFloat(cStr);

    let H = parseFloat(hStr) || 0;
    if (hStr.endsWith('rad')) {
      H = (H * 180) / Math.PI;
    } else if (hStr.endsWith('turn')) {
      H = H * 360;
    }

    let alpha = 1;
    if (aStr) {
      alpha = aStr.endsWith('%') ? parseFloat(aStr) / 100 : parseFloat(aStr);
    }

    // Convert polar OKLCH to rectangular OKLab
    const hRad = (H * Math.PI) / 180;
    const a = C * Math.cos(hRad);
    const b = C * Math.sin(hRad);

    // Convert OKLab to LMS cone space
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    // Convert LMS to linear sRGB
    const rLinear = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const gLinear = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const bLinear = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

    // Apply sRGB transfer function (gamma correction)
    const toSRGB = (channel: number): number => {
      const clamped = Math.max(0, Math.min(1, channel));
      return clamped <= 0.0031308
        ? Math.round(clamped * 12.92 * 255)
        : Math.round((1.055 * Math.pow(clamped, 1 / 2.4) - 0.055) * 255);
    };

    const red = toSRGB(rLinear);
    const green = toSRGB(gLinear);
    const blue = toSRGB(bLinear);

    if (alpha < 1) {
      return `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`;
    }
    return `rgb(${red}, ${green}, ${blue})`;
  } catch {
    return '#000000';
  }
}

const MODERN_COLOR_REGEX = /(?:oklch|oklab|color-mix|lab|lch)\([^;}]+\)/gi;

function hasModernColor(str: string): boolean {
  return (
    str.includes('oklch') ||
    str.includes('oklab') ||
    str.includes('color-mix') ||
    str.includes('lab') ||
    str.includes('lch')
  );
}

/**
 * Converts any CSS modern color function (oklch, oklab, color-mix, lab, lch) to standard sRGB (hex or rgb/rgba).
 */
export function convertOklchToRgb(colorStr: string): string {
  if (!colorStr || !hasModernColor(colorStr)) return colorStr;

  // 1. Try browser native 2D Canvas parsing (Chrome 111+, Edge, Safari 16.4+, Firefox 113+)
  const ctx = getCanvasCtx();
  if (ctx) {
    try {
      ctx.fillStyle = '#000000';
      ctx.fillStyle = colorStr;
      if (ctx.fillStyle && !hasModernColor(ctx.fillStyle)) {
        return ctx.fillStyle;
      }
    } catch {
      // Fall through to JS math
    }
  }

  // 2. Pure JavaScript analytical conversion for oklch
  if (colorStr.includes('oklch')) {
    return oklchToRgbMath(colorStr);
  }

  return '#000000';
}

/**
 * Traverses a cloned DOM document and sanitizes all styles, converting
 * any Tailwind v4 oklch/oklab/color-mix colors into standard sRGB so html2canvas
 * can parse every element without throwing unsupported color errors.
 */
export function sanitizeClonedDocumentColors(clonedDoc: Document): void {
  // 1. Replace modern colors in all <style> blocks
  const styleTags = clonedDoc.querySelectorAll('style');
  styleTags.forEach((styleTag) => {
    if (styleTag.textContent && hasModernColor(styleTag.textContent)) {
      styleTag.textContent = styleTag.textContent.replace(MODERN_COLOR_REGEX, (match) => {
        return convertOklchToRgb(match);
      });
    }
  });

  // 2. Also sanitize cssRules in styleSheets if available
  try {
    Array.from(clonedDoc.styleSheets || []).forEach((sheet) => {
      try {
        const rules = Array.from(sheet.cssRules || []);
        rules.forEach((rule) => {
          const styleRule = rule as CSSStyleRule;
          if (styleRule.style) {
            for (let i = 0; i < styleRule.style.length; i++) {
              const prop = styleRule.style[i];
              const val = styleRule.style.getPropertyValue(prop);
              if (val && hasModernColor(val)) {
                const sanitized = val.replace(MODERN_COLOR_REGEX, (match) => convertOklchToRgb(match));
                styleRule.style.setProperty(prop, sanitized, styleRule.style.getPropertyPriority(prop));
              }
            }
          }
        });
      } catch {
        // Cross-origin stylesheet rules may not be accessible, safely ignored
      }
    });
  } catch {
    // Safely continue
  }

  // 3. Inspect elements and convert all color properties to inline standard rgb/hex
  const colorProperties = [
    'color',
    'background-color',
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
    'outline-color',
    'text-decoration-color',
    'box-shadow',
    'text-shadow',
    'caret-color',
    'accent-color',
    'fill',
    'stroke',
  ];

  const allElements = clonedDoc.querySelectorAll('*');
  const docView = clonedDoc.defaultView || (typeof window !== 'undefined' ? window : null);

  allElements.forEach((el) => {
    const htmlEl = el as HTMLElement;

    // Sanitize inline style attribute if present
    if (htmlEl.style && htmlEl.style.cssText && hasModernColor(htmlEl.style.cssText)) {
      htmlEl.style.cssText = htmlEl.style.cssText.replace(MODERN_COLOR_REGEX, (match) =>
        convertOklchToRgb(match)
      );
    }

    // Inspect computed style and override with inline RGB
    if (docView) {
      try {
        const computed = docView.getComputedStyle(el);
        if (computed) {
          for (const prop of colorProperties) {
            const val = computed.getPropertyValue(prop);
            if (val && hasModernColor(val)) {
              const sanitized = val.replace(MODERN_COLOR_REGEX, (match) => convertOklchToRgb(match));
              htmlEl.style.setProperty(prop, sanitized, 'important');
            }
          }
        }
      } catch {
        // Skip uncomputable nodes
      }
    }
  });
}
