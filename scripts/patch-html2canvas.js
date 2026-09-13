import fs from 'node:fs';
import path from 'node:path';

const files = [
  'node_modules/html2canvas/dist/html2canvas.esm.js',
  'node_modules/html2canvas/dist/html2canvas.js',
  'node_modules/html2canvas/dist/lib/css/types/color.js',
];

const target = 'throw new Error("Attempting to parse an unsupported color function \\"" + value.name + "\\"");';
const replacement = 'return (typeof COLORS !== "undefined" && COLORS.TRANSPARENT) || (typeof exports !== "undefined" && exports.COLORS && exports.COLORS.TRANSPARENT) || 0;';

let patchedCount = 0;
for (const relPath of files) {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (fs.existsSync(fullPath)) {
    let content = fs.readFileSync(fullPath, 'utf8');
    if (content.includes(target)) {
      content = content.replace(target, replacement);
      fs.writeFileSync(fullPath, content, 'utf8');
      patchedCount++;
      console.log(`[patch-html2canvas] Patched unsupported color error in ${relPath}`);
    } else if (content.includes(replacement)) {
      console.log(`[patch-html2canvas] Already patched in ${relPath}`);
    }
  }
}
console.log(`[patch-html2canvas] Done. Patched ${patchedCount} files.`);
