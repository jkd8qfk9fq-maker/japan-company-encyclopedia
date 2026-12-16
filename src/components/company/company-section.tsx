import { cn } from "@/lib/utils";

/**
 * One section of an entry: a small Latin eyebrow, a Japanese heading, content.
 * The eyebrow is decoration for sighted readers and hidden from assistive
 * technology, which gets the Japanese heading alone.
 */
export function CompanySection({
  id,
  eyebrow,
  title,
  lead,
  children,
  className,
  contentClassName,
  tone = "plain",
}: {
  id: string;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lead?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  tone?: "plain" | "paper";
}) {
  return (
    <section
      id={id}
      data-tab-panel={id}
      aria-labelledby={`${id}-heading`}
      className={cn(
        // 2026-11-28 (JCE-157): airier rhythm — the operator found the denser JCE-099 spacing cramped, so a
        // section gets more air above and below; the content itself is unchanged.
        "scroll-mt-28 py-10 md:py-16",
        tone === "paper" && "border-t border-border bg-paper",
        className,
      )}
    >
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        {eyebrow && (
          <p className="eyebrow" aria-hidden>
            {eyebrow}
          </p>
        )}
        <h2 id={`${id}-heading`} className="seal-mark mt-1 font-serif text-[1.25rem] leading-snug font-semibold md:text-[1.625rem]">
          {title}
        </h2>
        {lead && <div className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">{lead}</div>}
        <div className={cn("mt-7 md:mt-9", contentClassName)}>{children}</div>
      </div>
    </section>
  );
}
