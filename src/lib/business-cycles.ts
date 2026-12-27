/**
 * The official turning points since 2000 (JCE-442). Japan: 景気基準日付, set by the Cabinet Office's ESRI
 * (https://www.esri.cao.go.jp/jp/stat/di/hiduke.html). United States: NBER's dates as published in FRED's USREC. A turning
 * point is set years after the event, so nothing after the last pair means "not yet dated", not "no recession".
 */
export type Cycle = { peak: string; trough: string };

export const CYCLES: Record<"japan" | "us", Cycle[]> = {
  japan: [
    { peak: "2000-11-01", trough: "2002-01-01" },
    { peak: "2008-02-01", trough: "2009-03-01" },
    { peak: "2012-03-01", trough: "2012-11-01" },
    { peak: "2018-10-01", trough: "2020-05-01" },
  ],
  us: [
    { peak: "2001-03-01", trough: "2001-11-01" },
    { peak: "2007-12-01", trough: "2009-06-01" },
    { peak: "2020-02-01", trough: "2020-04-01" },
  ],
};

export type Region = "japan" | "us" | "world";
/** The exchange rate stands with Japan: it is read here against Japanese companies' results. */
export const regionOf = (id: string): Region => (id.startsWith("us-") ? "us" : /^(eurozone|oecd)-/.test(id) ? "world" : "japan");

/** A world series has no cycle of its own to shade. */
export const cyclesFor = (id: string): Cycle[] => {
  const region = regionOf(id);
  return region === "world" ? [] : CYCLES[region];
};
