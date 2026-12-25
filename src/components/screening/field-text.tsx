import type { useEnglish } from "@/hooks/use-english";
import { FIELD_IDS, FIELDS, FIELDS_EN, figureOf, isMore, reasonOf, type FieldId, type Reason, type ScreeningRow } from "@/lib/screening";
import { groupOf, isYen, MORE_GROUPS, type MoreGroup } from "@/lib/screening-more";
import { REGIONAL_ABSENCE } from "@/lib/regional-absence";
import { formatYen } from "@/lib/utils/format";

/** How a screening figure is named and printed: shared by 財務で探す and 分析ノート (JCE-395), so both say it alike. */
export type English = ReturnType<typeof useEnglish>;
export const fieldsOf = (l: English) => (l.en ? FIELDS_EN : FIELDS);

export const reasonText = (reason: Reason, t: English["t"]) =>
  reason === "absent" ? t("記載なし", "Not stated") : reason === "na" ? t("対象外", "Not applicable") : reason === "uncomputed" ? t("計算できない", "Cannot be computed") : t("未取得", "Not yet collected");

/** A figure as the row prints it; what is missing stays a word, never a zero or a dash that could read as one. */
export function figure(row: ScreeningRow, field: FieldId, { t, f }: English): string {
  const value = figureOf(row, field);
  if (value === null) return field === "overseas" && row.overseasAbsence ? t(REGIONAL_ABSENCE[row.overseasAbsence].short, REGIONAL_ABSENCE[row.overseasAbsence].shortEn) : reasonText(reasonOf(row, field), t);
  if (field === "revenue" || field === "operatingCashFlow" || field === "salary" || field === "backlog") return f(formatYen(value));
  if (field === "growth5y") return f(`${value.toFixed(2)}倍`);
  if (field === "employees") return f(`${value.toLocaleString("ja-JP")}人`);
  if (field === "growthStreak") return value === 0 ? t("なし", "None") : f(`${value}期`);
  if (isMore(field)) {
    if (isYen(field)) return f(formatYen(value));
    const { unit } = FIELDS[field];
    return unit === "%" ? `${value.toLocaleString("ja-JP")}%` : unit === "ポイント" ? t(`${value}pt`, `${value} pts`) : unit === "期" && value === 0 ? t("なし", "None") : unit === "月" ? t(`${value}月`, `month ${value}`) : unit === "点" ? value.toLocaleString("ja-JP") : f(`${value.toLocaleString("ja-JP")}${unit}`);
  }
  return `${value}%`;
}

/** The picker and the order list: the page's first figures, then the statement figures by subject. */
export function FieldOptions({ text, l }: { text: (f: FieldId) => string; l: English }) {
  return (
    <>
      <optgroup label={l.t("基本", "Basics")}>
        {FIELD_IDS.filter((f) => !isMore(f)).map((f) => <option key={f} value={f}>{text(f)}</option>)}
      </optgroup>
      {(Object.keys(MORE_GROUPS) as MoreGroup[]).map((g) => (
        <optgroup key={g} label={l.t(MORE_GROUPS[g].ja, MORE_GROUPS[g].en)}>
          {FIELD_IDS.filter((f) => isMore(f) && groupOf(f) === g).map((f) => <option key={f} value={f}>{text(f)}</option>)}
        </optgroup>
      ))}
    </>
  );
}
