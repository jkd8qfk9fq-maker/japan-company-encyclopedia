/**
 * Generates the PWA icons from one SVG.
 *
 * The mark (JCE-168): a building rising out of an open book — a company read
 * from its encyclopedia. One bold paper-white glyph on deep navy, with the
 * site's seal colour only in the bookmark. No lettering, so it needs no font
 * and reads at 48px on a home screen. Drawn as geometry on a 100-unit grid,
 * following the app-icon style the operator chose (one thick symbol, solid
 * ground, high contrast).
 *
 * `sharp` arrives with Next.js; this script adds no dependency. Run it only
 * when the mark changes: `node scripts/generate-icons.mjs`. The PNGs are
 * committed so the build never depends on this script.
 */
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const NAVY = "#0E2A52";
const PAPER = "#FAF8F4";
const SEAL = "#C64824";

/** `safe` shrinks the mark into the maskable safe zone (inner 80% circle). */
function markSvg({ size, safe }) {
  const scale = safe ? 0.62 : 0.8;
  const s = size * scale;
  const ox = (size - s) / 2;
  const oy = (size - s) / 2;
  const u = s / 100; // design on a 100-unit grid
  const px = (v) => ox + v * u;
  const py = (v) => oy + v * u;
  const rect = (x, y, w, h, fill) =>
    `<rect x="${px(x)}" y="${py(y)}" width="${w * u}" height="${h * u}" fill="${fill}"/>`;
  // Open book: two pages meeting at the spine (50, 64) → (50, 92).
  const page =
    "M50 64 C41 53 24 48 6 52 L6 84 C24 80 41 84 50 92 Z " +
    "M50 64 C59 53 76 48 94 52 L94 84 C76 80 59 84 50 92 Z";
  const bookTop = "M6 52 C24 48 41 53 50 64 C59 53 76 48 94 52";
  const windows = [39.5, 54.5]
    .flatMap((x) => [14, 24, 34].map((y) => rect(x, y, 6, 6, NAVY)))
    .join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${safe ? 0 : size * 0.22}" fill="${NAVY}"/>
  <g transform="translate(${ox} ${oy}) scale(${u})">
    <rect x="34" y="8" width="32" height="54" fill="${PAPER}"/>
    <path d="${page}" fill="${PAPER}"/>
    <polygon points="17,51.6 23,52.4 23,68 20,65.2 17,68" fill="${SEAL}"/>
    <path d="${bookTop}" stroke="${NAVY}" stroke-width="2.2" fill="none"/>
    <path d="M50 64 L50 92" stroke="${NAVY}" stroke-width="2.2" fill="none"/>
  </g>
  ${windows}
</svg>`;
}

const out = new URL("../public/icons/", import.meta.url);
await mkdir(out, { recursive: true });

const targets = [
  { name: "icon-192.png", size: 192, safe: false },
  { name: "icon-512.png", size: 512, safe: false },
  { name: "icon-maskable-512.png", size: 512, safe: true },
  { name: "apple-touch-icon.png", size: 180, safe: true },
];

for (const { name, size, safe } of targets) {
  const png = await sharp(Buffer.from(markSvg({ size, safe }))).png().toBuffer();
  await writeFile(new URL(name, out), png);
  console.log(`wrote public/icons/${name}`);
}

await writeFile(new URL("icon.svg", out), markSvg({ size: 512, safe: false }));
console.log("wrote public/icons/icon.svg");
