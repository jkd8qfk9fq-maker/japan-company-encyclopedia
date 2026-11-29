/**
 * Derives the PWA icon sizes from the master artwork.
 *
 * The mark (JCE-168) is the operator-supplied raster artwork: an open book
 * whose right-hand pages rise into a skyline, in silver-white on a deep-blue
 * gradient squircle. It is a gradient illustration, so — unlike the previous
 * geometric mark — it is not drawn here. The master is `public/icons/icon-512.png`
 * (512×512, rounded corners, transparent outside); replace that one file with a
 * new master and run this script to re-derive the rest:
 *
 *   node scripts/generate-icons.mjs
 *
 * Derived files:
 *   icon-192.png          the master resized
 *   apple-touch-icon.png  180×180, flattened onto the presentation navy (iOS
 *                         rounds the corners itself, so it must be opaque)
 *   icon-maskable-512.png the master at 84% centred on the same navy, full bleed
 *
 * `sharp` arrives with Next.js; this script adds no dependency. The PNGs are
 * committed so the build never depends on this script.
 */
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { writeFile } from "node:fs/promises";

const NAVY = "#060D24";
const dir = new URL("../public/icons/", import.meta.url);
const master = await readFile(new URL("icon-512.png", dir));

await writeFile(new URL("icon-192.png", dir), await sharp(master).resize(192, 192).png().toBuffer());
console.log("wrote public/icons/icon-192.png");

await writeFile(
  new URL("apple-touch-icon.png", dir),
  await sharp(master).resize(180, 180).flatten({ background: NAVY }).png().toBuffer(),
);
console.log("wrote public/icons/apple-touch-icon.png");

const inner = await sharp(master).resize(430, 430).png().toBuffer();
await writeFile(
  new URL("icon-maskable-512.png", dir),
  await sharp({
    create: { width: 512, height: 512, channels: 4, background: NAVY },
  })
    .composite([{ input: inner, left: 41, top: 41 }])
    .png()
    .toBuffer(),
);
console.log("wrote public/icons/icon-maskable-512.png");
