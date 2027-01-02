import { figureEn } from "@/lib/figure-en";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";

/**
 * SERVER ONLY. The English of a label a filing prints (JCE-362): a table's column head, a line, a region or a plainly
 * named business. The reviewed dictionary first, then the exact form of a figure, then the few fixed ways filings put
 * known words together (a year and 実績, a line and its unit, a trade and 事業). Whole words only: one unknown word and
 * the label stays as printed — a business's own name is never guessed.
 */
const fold = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").replace(/[－−‐–]/g, "-");

/** Words of the filings' tables. Regions and trades in their ordinary English; nothing here is a company's own name. */
const WORDS: Record<string, string> = {
  // 地域
  日本: "Japan", 国内: "Domestic", 海外: "Overseas", アジア: "Asia", 東アジア: "East Asia", 東南アジア: "Southeast Asia", "アジア・パシフィック": "Asia Pacific", "アジア・オセアニア": "Asia and Oceania",
  中国: "China", 台湾: "Taiwan", 韓国: "South Korea", タイ: "Thailand", ベトナム: "Vietnam", インド: "India", インドネシア: "Indonesia", マレーシア: "Malaysia", フィリピン: "Philippines", シンガポール: "Singapore",
  欧州: "Europe", ヨーロッパ: "Europe", ドイツ: "Germany", 英国: "United Kingdom", 北米: "North America", 米州: "Americas", 米国: "United States", アメリカ: "United States", 南米: "South America", 中南米: "Latin America", 北中米: "North and Central America", 中東: "Middle East", オセアニア: "Oceania", 豪州: "Australia",
  // 事業の種類
  建設: "Construction", 建築: "Building construction", 土木: "Civil engineering", 建築請負: "Building contracting", 設備工: "Facility construction", 建設コンサルタント: "Construction consulting", 建材: "Building materials", 住宅: "Housing", リフォーム: "Renovation",
  不動産: "Real estate", 不動産賃貸: "Real estate leasing", 不動産販売: "Real estate sales", 不動産開発: "Real estate development", 不動産管理: "Property management", 賃貸: "Leasing",
  エンジニアリング: "Engineering", プラント: "Plant", 環境: "Environmental", 再生可能エネルギー: "Renewable energy", エネルギー: "Energy", 電力: "Electric power", ガス: "Gas",
  産業機械: "Industrial machinery", 工作機械: "Machine tools", 計測機器: "Measuring instruments", 精密機器: "Precision equipment", 電子部品: "Electronic components", 電子機器: "Electronic equipment", 電気機器: "Electrical equipment", 半導体: "Semiconductors", エレクトロニクス: "Electronics", デバイス: "Devices", 自動車部品: "Automotive parts", 自動車: "Automotive", 輸送用機器: "Transportation equipment", 金型: "Molds and dies", バルブ: "Valves", ポンプ: "Pumps", プラスチック成形: "Plastic molding",
  化学品: "Chemicals", 化成品: "Chemical products", ファインケミカル: "Fine chemicals", 機能性材料: "Functional materials", 貴金属: "Precious metals", 鉄鋼: "Steel", 紙パルプ: "Paper and pulp", 繊維: "Textiles",
  医薬品: "Pharmaceuticals", 医薬品開発: "Drug development", 医療機器: "Medical devices", 介護: "Nursing care", 子育て支援: "Childcare support", 教育: "Education", 人材派遣: "Temporary staffing", 人材紹介: "Recruitment",
  食品: "Food", 食品製造販売: "Food manufacturing and sales", 水産食品: "Seafood products", 加工食品: "Processed foods", 菓子: "Confectionery", 飲料: "Beverages", 飲食: "Restaurants", 小売: "Retail", 卸売: "Wholesale", 商品販売: "Merchandise sales", 通信販売: "Mail order",
  物流: "Logistics", 倉庫: "Warehousing", 冷蔵: "Cold storage", 運輸: "Transportation", 外航海運業: "Ocean shipping", 海運: "Shipping", 金融: "Finance", 広告: "Advertising", 印刷: "Printing", 出版: "Publishing",
  情報サービス: "Information services", システム開発: "System development", システム: "Systems", ソフトウェア: "Software", ソフトウエア: "Software", ITソリューション: "IT solutions", ITサービス: "IT services", SI: "System integration", ソリューション: "Solutions", ソリューションサービス: "Solution services", ネットワークソリューション: "Network solutions", クラウドソリューション: "Cloud solutions", クラウド: "Cloud", セキュリティ: "Security", デジタルトランスフォーメーション: "Digital transformation", コンサルティング: "Consulting", プロフェッショナルサービス: "Professional services", モバイル: "Mobile", 受託開発: "Contract development",
  ゲーム: "Games", コンテンツ: "Content", メディア: "Media", エンターテインメント: "Entertainment", アミューズメント: "Amusement", その他: "Other",
  設計サービス: "Design services", メンテナンスサービス: "Maintenance services", 警備: "Security services", メンテナンス: "Maintenance",
  // 主要な顧客に出てくる官公庁など（各機関の公式の英語名）
  国土交通省: "Ministry of Land, Infrastructure, Transport and Tourism", 防衛省: "Ministry of Defense", 官公庁: "Government agencies", 個人: "Individual", 全国農業協同組合連合会: "ZEN-NOH (National Federation of Agricultural Cooperative Associations)", アマゾンジャパン合同会社: "Amazon Japan G.K.", "アマゾンジャパン(同)": "Amazon Japan G.K.",
  // 目標と実績の表
  合計: "Total", 計: "Total", 同上: "Same as above", 指標: "Measure", 経営指標: "Management measure", 主要指標: "Main measures", 財務指標: "Financial measure", 連結指標: "Consolidated measure", 目標とする経営指標: "Target measure", 主要目標: "Main target", 項目: "Item", 区分: "Category", 内容: "Description",
  実績: "Actual", 実績値: "Actual", 計画: "Plan", 計画値: "Plan", 当初計画: "Initial plan", 期首計画: "Plan at start of year", 目標: "Target", 目標値: "Target", 数値目標: "Numerical target", 目標数値: "Target figure", 予想: "Forecast", 予想値: "Forecast", 業績予想: "Earnings forecast", 見込: "Expected", 見通し: "Outlook", 参考: "Reference", 最終目標: "Final target", 中間目標: "Interim target", 当期実績: "Actual, this year", 前期実績: "Actual, previous year",
  計画比: "vs. plan", 目標比: "vs. target", 前期比: "vs. previous year", 前年比: "vs. previous year", 前年度比: "vs. previous year", 前年同期比: "vs. same period last year", 達成率: "Achievement rate", 進捗率: "Progress rate", 増減: "Change", 増減額: "Change (amount)", 増減率: "Change (%)", 差異: "Difference", 年平均成長率: "CAGR",
  当連結会計年度: "Current fiscal year", 前連結会計年度: "Previous fiscal year", 当事業年度: "Current fiscal year", 前事業年度: "Previous fiscal year", 当期: "Current year", 前期: "Previous year",
  配当性向: "Dividend payout ratio", 総還元性向: "Total payout ratio", 売上高営業利益率: "Operating margin", 営業利益率: "Operating margin", 売上高経常利益率: "Ordinary income margin", 経常利益率: "Ordinary income margin", 営業収益経常利益率: "Ordinary income margin", 売上高当期純利益率: "Net profit margin", 当期純利益率: "Net profit margin", 売上総利益率: "Gross margin", 完成工事総利益率: "Gross margin on completed construction", 事業利益率: "Business profit margin", セグメント利益: "Segment profit", セグメント利益率: "Segment profit margin", コア営業利益: "Core operating income", コア業務純益: "Core net business income", 償却前営業利益: "Operating income before depreciation", 売上高成長率: "Revenue growth", 売上高CAGR: "Revenue CAGR", 自己資本比率: "Equity ratio", 受注高: "Orders received", 受注残高: "Order backlog", 営業損失: "Operating loss", 投下資本利益率: "Return on invested capital", 株主還元: "Shareholder returns", 自己株式取得: "Share buybacks", EBITDAマージン: "EBITDA margin", "D/Eレシオ": "D/E ratio", "ネットD/Eレシオ": "Net D/E ratio", "1株当たり当期純利益": "Earnings per share", "1株当たり配当金": "Dividend per share", "1株当たり配当額": "Dividend per share", 設備投資額: "Capital expenditure", 研究開発費: "R&D expenses", 売上高研究開発費比率: "R&D to revenue ratio", 海外売上高比率: "Overseas sales ratio", 従業員数: "Employees",
};
/** Places the filings divide their sales and assets by (JCE-414), beside those in WORDS. */
const PLACES: Record<string, string> = {
  本邦: "Japan", 国外: "Overseas", 欧米: "Europe and the United States", 香港: "Hong Kong", 上海: "Shanghai", 中国本土: "Mainland China", 中華人民共和国: "China", "中華民国(台湾)": "Taiwan", 中華圏: "Greater China", 大韓民国: "South Korea", タイ国: "Thailand", タイ王国: "Thailand", タイランド: "Thailand", アセアン: "ASEAN", ASEAN: "ASEAN", 北東アジア: "Northeast Asia", 南アジア: "South Asia", 極東: "Far East", アジアパシフィック: "Asia Pacific", アジア大洋州: "Asia and Oceania", 太平洋地域: "Pacific", 大洋州: "Oceania", インド共和国: "India", フィリピン共和国: "Philippines", カンボジア: "Cambodia", ミャンマー: "Myanmar", バングラデシュ: "Bangladesh", スリランカ: "Sri Lanka",
  フランス: "France", 仏国: "France", イタリア: "Italy", スペイン: "Spain", オランダ: "Netherlands", オランダ王国: "Netherlands", イギリス: "United Kingdom", ベルギー: "Belgium", スイス: "Switzerland", オーストリア: "Austria", ポーランド: "Poland", チェコ: "Czech Republic", ハンガリー: "Hungary", アイルランド: "Ireland", デンマーク: "Denmark", スロバキア: "Slovakia", セルビア: "Serbia", トルコ: "Turkey", ロシア: "Russia", CIS: "CIS", EMEA: "EMEA", APAC: "APAC",
  アメリカ合衆国: "United States", 北アメリカ: "North America", 南アメリカ: "South America", 南北アメリカ: "North and South America", 北南米: "North and South America", 中米: "Central America", 北中南米: "North, Central and South America", メキシコ: "Mexico", カナダ: "Canada", ブラジル: "Brazil", チリ: "Chile", パナマ: "Panama", パナマ共和国: "Panama", ハワイ: "Hawaii", カリフォルニア: "California",
  オーストラリア: "Australia", ニュージーランド: "New Zealand", アフリカ: "Africa", 中近東: "Middle East", イスラエル: "Israel", サウジアラビア: "Saudi Arabia", UAE: "UAE", アラブ首長国連邦: "United Arab Emirates", リベリア: "Liberia", ガボン: "Gabon",
};
/** In WORDS, the entries before the trades: only these may be put together with one another as places. */
const MORE_PLACES = new Set("日本 国内 海外 アジア 東アジア 東南アジア アジア・パシフィック アジア・オセアニア 中国 台湾 韓国 タイ ベトナム インド インドネシア マレーシア フィリピン シンガポール 欧州 ヨーロッパ ドイツ 英国 北米 米州 米国 アメリカ 南米 中南米 北中米 中東 オセアニア 豪州".split(" "));

/** A place, or places put together the ways filings do: 「その他アジア」(the rest of it)「アジア他」「アジアその他」(it and more)「アジア(中国を除く)」「欧州・中東・アフリカ」. */
function placeEn(s: string): string | undefined {
  if (Object.hasOwn(PLACES, s)) return PLACES[s];
  if (MORE_PLACES.has(s)) return WORDS[s];
  if (/^その他の?(国又は)?地域$/.test(s)) return "Other regions";
  const noted = /^(.+?)\(注\d*\)\d*$/.exec(s);
  if (noted) return placeEn(noted[1]);
  const but = /^(.+?)\((.+?)(を除く|除く|を含む|含む)\)$/.exec(s);
  if (but) {
    const [whole, part] = [placeEn(but[1]), placeEn(but[2])];
    return whole && part && `${whole} (${but[3].endsWith("除く") ? "excluding" : "including"} ${part})`;
  }
  const other = /^その他の?(.+)$/.exec(s)?.[1];
  if (other) {
    const en = placeEn(other);
    return en && `Other ${en === "Overseas" ? "overseas" : en}`;
  }
  const more = /^(.+?)・?(その他|他|ほか|等)$/.exec(s);
  if (more) {
    const en = placeEn(more[1]);
    return en && `${en} and others`;
  }
  const parts = s.split(/[・、,/]|および|及び/);
  if (parts.length < 2) return undefined;
  const all = parts.map(placeEn);
  return all.every((p) => p !== undefined) ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : undefined;
}

const UNITS: Record<string, string> = { 百万円: "¥ million", 千円: "¥ thousand", 億円: "¥100 million", 円: "yen", "%": "%", 倍: "×", 件: "count", 社: "companies", 人: "people", 名: "people", 店: "stores", ポイント: "points" };

const known = new Map<string, string>();
/** Two spellings of one label that the dictionary words differently: neither is chosen by the folded form. */
const unclear = new Set<string>();
for (const [ja, en] of Object.entries(UI_DICTIONARY_EN)) {
  const key = fold(ja);
  if (known.has(key) && known.get(key) !== en) unclear.add(key);
  known.set(key, en);
}

const YEAR = /^((?:19|20)\d{2}年\d{1,2}月期|(?:19|20)\d{2}年度?)(.*)$/;
const yearEn = (s: string) => (s.endsWith("年度") ? `FY${s.slice(0, 4)}` : figureEn(s));
const lower = (en: string) => (/^[A-Z][a-z]/.test(en) ? en[0].toLowerCase() + en.slice(1) : en);

function words(s: string): string | undefined {
  if (Object.hasOwn(WORDS, s)) return WORDS[s];
  const exact = unclear.has(s) ? undefined : known.get(s);
  if (exact) return exact;
  const figure = figureEn(s);
  if (figure !== s) return figure;
  const place = placeEn(s);
  if (place) return place;
  // 売上高(百万円) / 計画比(%) / (百万円) / 2026年3月期(実績) / 投下資本利益率(ROIC)
  const paren = /^(.*?)\(([^()]+)\)$/.exec(s);
  if (paren) {
    const [, base, inner] = paren;
    const inside = UNITS[inner] ?? words(inner) ?? (/^[A-Z&/]+$/.test(inner) ? inner : undefined);
    const outside = base === "" ? "" : words(base);
    return inside !== undefined && outside !== undefined ? `${outside}${outside ? " " : ""}(${inside})` : undefined;
  }
  const year = YEAR.exec(s);
  if (year?.[2]) {
    const kind = Object.hasOwn(WORDS, year[2]) ? WORDS[year[2]] : undefined;
    return kind && `${yearEn(year[1])} ${lower(kind)}`;
  }
  if (year) return yearEn(year[1]);
  const span = /^(当連結会計年度|前連結会計年度|当事業年度|前事業年度)(.+)$/.exec(s);
  if (span) return Object.hasOwn(WORDS, span[2]) ? `${WORDS[span[1]]}, ${lower(WORDS[span[2]])}` : undefined;
  const trade = /^(.+?)(?:の)?(?:関連)?事業$/.exec(s);
  if (trade && Object.hasOwn(WORDS, trade[1])) return trade[1] === "その他" ? "Other businesses" : `${WORDS[trade[1]]} business`;
  const group = /^連結(.+)$/.exec(s);
  const line = group && words(group[1]);
  return line ? `Consolidated ${lower(line)}` : undefined;
}

const seen = new Map<string, string | undefined>();
/** The English of a printed label, or undefined when any part of it is not known. */
/** The one fixed note of a page that carries figures only (figuresOnlyNoteText, JCE-211). */
function delistedNoteEn(ja: string): string | undefined {
  const m = /^かつて上場していた企業です(?:（(\d+年\d+月\d+日)に上場廃止）)?。このページは財務数値のみを掲載しています。数値は(\d+年\d+月期)の有価証券報告書に基づきます。$/.exec(ja);
  return m ? `A formerly listed company${m[1] ? ` (delisted on ${figureEn(m[1])})` : ""}. This page carries financial figures only, from the annual securities report for the ${figureEn(m[2])}.` : undefined;
}

export function labelEn(ja: string): string | undefined {
  if (Object.hasOwn(UI_DICTIONARY_EN, ja)) return UI_DICTIONARY_EN[ja];
  if (!seen.has(ja)) {
    const en = figureEn(ja) !== ja ? figureEn(ja) : (delistedNoteEn(ja) ?? words(fold(ja)));
    seen.set(ja, en === ja ? undefined : en);
  }
  return seen.get(ja);
}
