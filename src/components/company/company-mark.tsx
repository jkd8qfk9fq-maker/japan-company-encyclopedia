/**
 * The mark beside a company's name in a list (2026-11-23 redesign; logos
 * JCE-320). A 64×44 frame — wide enough for a wordmark, the shape the operator
 * approved on 2026-12-20 — holding the company's own logo when one was taken
 * from its official site, and otherwise the first character of the name set
 * in the house serif, so every entry keeps the same anchor.
 *
 * The logo is shown for identification only, beside the name: unmodified,
 * contained on white at its own aspect ratio, never cropped or recoloured.
 * It is decoration for a screen reader (the name stands next to it), hence
 * alt="" inside an aria-hidden frame. Whether a logo exists is decided on
 * the server (src/lib/company-logos.ts) and arrives as a boolean, because
 * cards also render in the browser and the registry must not ship there.
 */
export function CompanyMark({
  name,
  companyId,
  hasLogo = false,
}: {
  name: string;
  companyId?: string;
  hasLogo?: boolean;
}) {
  if (hasLogo && companyId) {
    return (
      <span
        aria-hidden
        className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1"
      >
        {/* A plain img, not next/image: the file is a small pre-sized WebP in the static export, served
            from the company shard (public/companies/<id>/logo.webp), and the optimizer has no server
            to run on. Fixed width/height keep the frame from shifting while it loads. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/companies/${companyId}/logo.webp`}
          alt=""
          width={64}
          height={44}
          loading="lazy"
          className="max-h-full max-w-full object-contain"
        />
      </span>
    );
  }
  const glyph = companyInitial(name);
  return (
    <span
      aria-hidden
      className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-border bg-gradient-to-br from-secondary to-card font-serif text-lg font-semibold text-foreground shadow-inner"
    >
      {glyph}
    </span>
  );
}

/** The initial-letter fallback, shared with the company page hero (JCE-320改). */
export function companyInitial(name: string): string {
  return Array.from(name.replace(/^[（(]株[）)]|^株式会社/, "").trim())[0] ?? "・";
}
