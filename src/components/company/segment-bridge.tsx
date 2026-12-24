import { T } from "@/components/i18n/t";
import type { BridgeBar } from "@/lib/segment-change";
import { cn } from "@/lib/utils";

/**
 * A bridge drawn as rows (JCE-360): a phone reads a business's full name beside its bar, where upright columns would cut it.
 * Position alone carries the size and the sign is printed with every figure, so no colour has to be told apart.
 */
export function SegmentBridge({ bars, title, titleEn, note, noteEn }: { bars: BridgeBar[]; title: string; titleEn: string; note: string; noteEn: string }) {
  const low = Math.min(0, ...bars.flatMap((b) => [b.from, b.to]));
  const high = Math.max(0, ...bars.flatMap((b) => [b.from, b.to]));
  // Steps of a few percent disappear beside two full totals: the axis may then start above zero, and says so.
  const steps = bars.filter((b) => b.kind === "step").flatMap((b) => [b.from, b.to]);
  const tight = steps.length > 0 && low === 0 && bars[0]?.kind === "total" ? Math.min(...steps, bars[0].to, bars.at(-1)!.to) : 0;
  const start = tight > high * 0.5 ? tight - (high - tight) * 0.5 : low;
  // 億円 would round a small company's businesses to 0.
  const unit = Math.max(high, -low) < 10_000_000_000 ? { yen: 1_000_000, ja: "百万円", en: " (¥M)" } : { yen: 100_000_000, ja: "億円", en: " (¥100M)" };
  const amount = (value: number) => Math.round(Math.abs(value) / unit.yen).toLocaleString("ja-JP");
  const signed = (value: number) => (amount(value) === "0" ? "0" : `${value < 0 ? "▲" : "+"}${amount(value)}`);
  const at = (value: number) => ((Math.max(value, start) - start) / (high - start || 1)) * 100;
  return (
    <figure className="m-0 mt-6">
      <figcaption>
        <h3 className="font-serif text-lg font-semibold"><T m={{ ja: title, en: titleEn }} /></h3>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">
          <T m={{ ja: note, en: noteEn }} />
          {start > 0 && <T m={{ ja: "差が見えるように、棒の左端は0ではありません。", en: " Bars do not start at zero, so that the differences can be seen." }} />}
        </p>
      </figcaption>
      <dl className="grid gap-2 text-sm">
        {bars.map((bar) => {
          const [left, right] = [at(Math.min(bar.from, bar.to)), at(Math.max(bar.from, bar.to))];
          return (
            <div key={bar.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 sm:grid-cols-[13rem_minmax(0,1fr)_7rem] sm:items-center">
              <dt className={cn("min-w-0 break-words", bar.kind === "total" && "font-semibold")}>{bar.nameEn ? <T m={{ ja: bar.name, en: bar.nameEn }} /> : bar.name}</dt>
              <dd className={cn("figures text-right sm:order-3", bar.kind === "total" && "font-semibold")}>
                {bar.kind === "total" ? `${bar.value < 0 ? "▲" : ""}${amount(bar.value)}` : signed(bar.value)}
                <span className="text-xs text-muted-foreground"><T m={{ ja: unit.ja, en: unit.en }} /></span>
              </dd>
              <dd aria-hidden className="relative col-span-2 h-3 bg-muted sm:order-2 sm:col-span-1">
                <span
                  className={cn("absolute inset-y-0", bar.kind === "total" ? "bg-foreground/70" : bar.value < 0 ? "border border-foreground/60 bg-background" : "bg-primary")}
                  style={{ left: `${Math.min(left, 99.6)}%`, width: `${Math.max(right - left, 0.4)}%` }}
                />
              </dd>
            </div>
          );
        })}
      </dl>
    </figure>
  );
}
