import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { companyShareText, SHARE_IMAGE_COMPANIES, SHARE_IMAGE_SIZE, SHARE_IMAGE_TAGLINE } from "@/lib/company-share-image";
import { companyRepository } from "@/lib/repositories";

/**
 * A company page's share image (JCE-476), drawn at build time. A route of its own rather than an `opengraph-image`
 * file beside the page: that file attaches itself to every company, and only some have an image. The address also
 * falls outside /companies/*, so the images stay in the main Worker's slice and need no content-type repair.
 */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  // The .png suffix must be part of the param, or the static export writes extensionless files.
  return SHARE_IMAGE_COMPANIES.map((id) => ({ image: `${id}.png` }));
}

const NAVY = "#14284b";
const INK = "#1c1c1c";
const MUTED = "#6b6b6b";
const SEAL = "#b8312f";

/** Width in full-width characters, near enough to choose a type size. */
const widthOf = (text: string) => [...text].reduce((n, ch) => n + (ch.charCodeAt(0) < 256 ? 0.56 : 1), 0);

export async function GET(_request: Request, { params }: { params: Promise<{ image: string }> }) {
  const company = await companyRepository.get((await params).image.replace(/\.png$/, ""));
  const text = company && companyShareText(company);
  if (!text) return new Response("Not found", { status: 404 });
  const font = await readFile(join(process.cwd(), "src/assets/fonts/og/noto-sans-jp-bold-subset.ttf"));

  // One line as large as it fits, up to 84px; a name too long for 50px wraps at 58px instead.
  const oneLine = Math.floor(1040 / widthOf(text.name));
  const wraps = oneLine < 50;
  const nameSize = wraps ? 58 : Math.min(84, oneLine);
  const summarySize = wraps || text.summary.length > 60 ? 33 : 38;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#faf8f3", padding: "52px 72px 44px", fontFamily: "Noto Sans JP", color: INK }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ width: 8, height: 34, background: SEAL, marginRight: 16 }} />
          <div style={{ fontSize: 28 }}>日本企業百科事典</div>
          <div style={{ fontSize: 24, color: MUTED, marginLeft: "auto" }}>{SHARE_IMAGE_TAGLINE}</div>
        </div>
        <div style={{ display: "flex", fontSize: nameSize, lineHeight: 1.2, color: NAVY, marginTop: 40 }}>{text.name}</div>
        <div style={{ display: "flex", fontSize: summarySize, lineHeight: 1.55, marginTop: 24 }}>{text.summary}</div>
        <div style={{ display: "flex", flexWrap: "wrap", marginTop: "auto" }}>
          {text.businesses.map((name) => (
            <div key={name} style={{ display: "flex", fontSize: 25, color: NAVY, border: `2px solid ${NAVY}`, borderRadius: 8, padding: "6px 18px", marginRight: 14, marginTop: 10 }}>{name}</div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 21, color: MUTED, marginTop: 22 }}>
          <div>{text.source}</div>
          <div>kigyo-hyakka.com</div>
        </div>
      </div>
    ),
    { ...SHARE_IMAGE_SIZE, fonts: [{ name: "Noto Sans JP", data: font, style: "normal", weight: 700 }] },
  );
}
