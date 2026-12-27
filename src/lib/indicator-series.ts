import type { CompareSeries } from "@/components/indicators/panel";
import { pack } from "@/lib/series-math";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";
import type { Indicator } from "@/types/indicator";

const en = (ja: string) => UI_DICTIONARY_EN[ja] ?? ja;

/** SERVER ONLY (it reads the whole dictionary): what a chart in the browser needs of one indicator. */
export const seriesFor = (i: Indicator): CompareSeries => ({
  id: i.id, name: i.name, nameEn: en(i.name), unit: i.unit, unitEn: en(i.unit), source: i.source.name, sourceEn: en(i.source.name),
  frequency: i.frequency, updatedAt: i.updatedAt, packed: pack(i.observations, i.frequency),
});
