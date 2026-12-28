"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PREMIUM_FEATURES_OPEN, usePlan } from "@/lib/plan";
import { DIAGNOSIS_AXES, DIAGNOSIS_TYPES } from "@/lib/diagnosis-guide";

type DiagnosisRecord = {
  results: { param: string; savedAt: number }[];
  lastParam: string | null;
  typeCode: string | null;
  typeName: string | null;
  axes: number[] | null;
  topIndustries: { id: string; name: string; category: string }[];
  updatedAt: string;
};
type State =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "none" }
  | { kind: "ready"; diagnosis: DiagnosisRecord; personalizationConsent: boolean; premium: boolean }
  | { kind: "error" };


/** Strict career-support framing per axis letter (2026-12-28 buildup). */
const LETTER_GUIDE: Record<string, { fit: string; unfit: string; pr: string; flip: string; grow: string }> = {
  C: { fit: "変化の速い現場で、まず試して学ぶ進め方が合います。", unfit: "前例どおりが絶対で、提案が通りにくい環境では力を出しにくくなります。", pr: "新しいことに手を挙げ、結果まで持っていった経験を1つ", flip: "「飽きっぽい」ではなく「変化に気づいて先に動ける」", grow: "小さな試作を週1回つくり、結果を数字で振り返る" },
  S: { fit: "信頼を積み上げる仕事、長く同じ顧客・現場と向き合う進め方が合います。", unfit: "方針が頻繁に変わり、積み上げが評価されない環境では消耗します。", pr: "続けてきたことで周りの信頼を得た経験を1つ", flip: "「慎重すぎる」ではなく「任せて安心と言われる正確さ」", grow: "決めた期限の中で新しいやり方を1つだけ試す" },
  M: { fit: "製品・技術・形に残るものをつくる仕事で手応えを得やすいです。", unfit: "成果物が見えず、調整だけが続く役割では物足りなさが残ります。", pr: "自分の手で形にしたものと、その工夫を1つ", flip: "「こだわりが強い」ではなく「品質を最後まで守れる」", grow: "作ったものを人に見せ、使った人の反応を聞く" },
  L: { fit: "人・会社・情報のあいだに立ち、つないで価値を生む仕事が合います。", unfit: "一人で閉じた作業が長く続く環境では強みが出にくくなります。", pr: "人と人、課題と解決策をつないだ経験を1つ", flip: "「器用貧乏」ではなく「全体を見てつなげられる」", grow: "つないだ相手のその後まで追い、成果を確認する" },
  F: { fit: "使う人の顔と反応が見える仕事で、やる気が続きます。", unfit: "利用者との距離が遠く、反応が返ってこない仕事では実感を持ちにくくなります。", pr: "相手の反応を見て改善した経験を1つ", flip: "「目立ちたがり」ではなく「相手の反応を仕事に変えられる」", grow: "反応を感想で終わらせず、件数や割合で記録する" },
  B: { fit: "企業・産業・社会の基盤を支え、プロに頼られる仕事が合います。", unfit: "派手さだけが評価され、正確さや継続が見られない環境では評価されにくくなります。", pr: "裏方として全体を支え、トラブルを防いだ経験を1つ", flip: "「地味」ではなく「なくてはならない土台を守れる」", grow: "自分の仕事が誰の何を支えているか、言葉で説明できるようにする" },
  G: { fit: "海外の市場・拠点・人と関わる仕事で視野が広がります。", unfit: "国内の決まった範囲だけに閉じる仕事では物足りなさが残ることがあります。", pr: "異なる背景の人と関わり、違いを乗り越えた経験を1つ", flip: "「落ち着きがない」ではなく「未知の環境でも動ける」", grow: "英語で自分の専門を3分説明できるようにする" },
  R: { fit: "地域・国内に根を張り、暮らしと社会を支える仕事が合います。", unfit: "転勤や異動が頻繁で、土地や顧客との関係が積み上がらない環境では強みが出にくくなります。", pr: "身近な地域・人のために続けた経験を1つ", flip: "「保守的」ではなく「地域の信頼を積み上げられる」", grow: "地元の企業を決算で読み、地域経済の言葉で語れるようにする" },
};

function axisReading(value: number, axis: (typeof DIAGNOSIS_AXES)[number]): string {
  const pct = Math.round(((value + 1) / 2) * 100);
  const side = value >= 0 ? axis.positive : axis.negative;
  const strength = Math.abs(value) < 0.15 ? "ほぼ真ん中" : Math.abs(value) < 0.45 ? "やや" : Math.abs(value) < 0.75 ? "はっきり" : "強く";
  return strength === "ほぼ真ん中"
    ? `${axis.name}はほぼ真ん中（${pct}%）。${axis.positive.name}と${axis.negative.name}を場面で使い分けられる位置です。`
    : `${axis.name}は${strength}「${side.name}」寄り（${pct}%）。${side.description}。`;
}

function closeTypes(code: string | null) {
  if (!code || code.length !== 4) return [];
  return DIAGNOSIS_AXES.map((axis, i) => {
    const flipped = code.slice(0, i) + (code[i] === axis.positive.letter ? axis.negative.letter : axis.positive.letter) + code.slice(i + 1);
    const guide = DIAGNOSIS_TYPES[flipped];
    return guide ? { axis: axis.name, guide } : null;
  }).filter((x): x is NonNullable<typeof x> => x !== null);
}

/** How to read an interest industry's filings, by name pattern. Generic reading
 *  points only — no company figures, no ranking, no recommendation. */
function industryReading(name: string): { look: string[]; roles: string; talk: string } {
  const rules: [RegExp, { look: string[]; roles: string; talk: string }][] = [
    [/物流|陸運|運輸|倉庫|海運|空運/, { look: ["セグメント別の売上と利益（運ぶ・保管する・届けるのどこで稼ぐか）", "設備投資と減価償却（車両・倉庫への投資が利益を圧迫していないか）", "従業員数と人件費の動き（人手不足への対応が数字に出ているか）"], roles: "営業、運行・倉庫管理、物流企画、システム", talk: "「モノが届くまでの流れのどこを担う会社か」を事業セグメントで語る" }],
    [/システム|SI|ソフト|情報|IT|通信/, { look: ["受注残・売上高の伸び（仕事が先に積み上がっているか）", "営業利益率（人月商売か、製品・サービス型か）", "従業員数と平均給与（人を採れているか、単価が上がっているか）"], roles: "システムエンジニア、コンサルタント、営業、プロダクト", talk: "「誰の何の業務を、どう変える会社か」を顧客業界で語る" }],
    [/リース|カード|決済|金融|銀行|証券|保険/, { look: ["営業収益と利益の内訳（金利・手数料・リース料のどこで稼ぐか）", "自己資本と負債のバランス（お金を預かる・貸す商売の土台）", "貸倒れ・信用コストの注記（リスクの取り方）"], roles: "営業、審査・リスク管理、企画、システム", talk: "「誰にお金を回し、どこで手数料を得る会社か」を語る" }],
    [/広告|販促|メディア|出版|放送/, { look: ["売上高の内訳（広告・販促・コンテンツのどこが伸びているか）", "営業利益率（人件費と外注費の重さ）", "セグメントの入れ替え（新しい稼ぎ柱を作れているか）"], roles: "営業、プランナー、クリエイティブ、データ分析", talk: "「誰の何を、誰に届けて売上に変える会社か」を語る" }],
    [/デベロッパー|不動産|住宅|建設/, { look: ["セグメント別の利益（分譲・賃貸・管理のどこで稼ぐか）", "棚卸資産と有利子負債（土地・建物にいくら寝かせているか）", "受注・契約の残高（先の売上が見えているか）"], roles: "用地取得、開発企画、営業、管理、設計・施工管理", talk: "「どの街に、どんな価値を作る会社か」を物件と数字で語る" }],
    [/製造|機械|電機|自動車|部品|素材|化学|食品/, { look: ["セグメント別の売上と利益（何を作って稼ぐか）", "設備投資と研究開発費（次の製品への投資）", "海外売上高比率（どこで売れているか）"], roles: "設計・開発、生産技術、品質管理、営業", talk: "「何を作り、誰に売り、次に何へ投資している会社か」を語る" }],
    [/小売|卸売|商社|流通/, { look: ["売上総利益率（仕入れて売る力）", "在庫と店舗・拠点の動き（売場の効率）", "セグメント別の利益（どの商材・地域が稼ぐか）"], roles: "バイヤー、店舗運営、営業、物流・システム", talk: "「何を、どこから仕入れ、誰に売る会社か」を語る" }],
  ];
  for (const [re, guide] of rules) if (re.test(name)) return guide;
  return {
    look: ["セグメント別の売上と利益（何で稼ぐ会社か）", "営業利益と営業キャッシュフロー（利益が現金になっているか）", "従業員数と平均給与（人をどう使っているか）"],
    roles: "営業、企画、管理、専門職",
    talk: "「何で稼ぎ、次に何へ投資している会社か」を決算の言葉で語る",
  };
}

const WEEK_TASKS = [
  "興味産業を1つ選び、業界ページで決算データの全体像を読む",
  "その産業から企業を2社選び、比較ページで並べて違いを3つ書く",
  "気になった1社の企業ページで、事業セグメントと従業員数・平均給与を確認する",
  "自己PRの骨子（結論→経験→数字→再現性）を400字で書く",
  "面接質問2つに、声に出して各1分で答える",
  "志望動機を「なぜこの産業か／なぜこの会社か／なぜ自分か」で書く",
  "読んだ企業を保存し、次に読む1社を決める",
];


/**
 * /my-diagnosis (2026-12-28): the saved 企業タイプ診断 on the account. The type itself is
 * the normal plan's; the interest-optimised data (close industries' filings and reading
 * doors) is the premium boundary — open to everyone while PREMIUM_FEATURES_OPEN stands,
 * otherwise a paid plan (premium or analysis) opens it. Optimisation shows only with the
 * separate diagnosis-personalization consent (optional, revocable).
 */
export function MyDiagnosis() {
  const plan = usePlan();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<boolean[]>(() => {
    try {
      const raw = window.localStorage.getItem("my-diagnosis-week-tasks");
      if (raw) return WEEK_TASKS.map((_, i) => Boolean(JSON.parse(raw)[i]));
    } catch { /* local only */ }
    return WEEK_TASKS.map(() => false);
  });
  const [copied, setCopied] = useState(false);
  const toggleTask = (i: number) => {
    setChecked((prev) => {
      const next = prev.map((v, j) => (j === i ? !v : v));
      try { window.localStorage.setItem("my-diagnosis-week-tasks", JSON.stringify(next)); } catch { /* local only */ }
      return next;
    });
  };

  const load = async () => {
    try {
      const r = await fetch("/api/account/diagnosis");
      if (r.status === 401) return setState({ kind: "guest" });
      if (!r.ok) return setState({ kind: "error" });
      const data = (await r.json()) as { diagnosis: DiagnosisRecord | null; personalizationConsent: boolean; premium: boolean };
      if (!data.diagnosis) return setState({ kind: "none" });
      setState({ kind: "ready", diagnosis: data.diagnosis, personalizationConsent: data.personalizationConsent, premium: data.premium });
    } catch {
      setState({ kind: "error" });
    }
  };
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <p className="text-sm text-muted-foreground">読み込み中…</p>;
  if (state.kind === "guest")
    return (
      <div className="glass-card rounded-3xl p-4 md:p-6">
        <p className="text-sm leading-6">ログインすると、企業タイプ診断の結果をアカウントに保存して、ここに自分のタイプが表示されます。</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/account" className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">ログインする</Link>
          <a href="https://shindan.kigyo-hyakka.com/" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">診断をはじめる</a>
        </div>
      </div>
    );
  if (state.kind === "none")
    return (
      <div className="glass-card rounded-3xl p-4 md:p-6">
        <p className="text-sm leading-6">保存された診断結果はまだありません。診断を受けて、結果画面で「アカウントに保存」に同意すると、ここに自分のタイプが表示されます。</p>
        <a href="https://shindan.kigyo-hyakka.com/" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">診断をはじめる</a>
      </div>
    );
  if (state.kind === "error") return <p className="text-sm text-muted-foreground">読み込めませんでした。時間をおいて再度お試しください。</p>;

  const { diagnosis, personalizationConsent, premium } = state;
  const premiumOpen = PREMIUM_FEATURES_OPEN || premium || plan !== null;
  const guide = diagnosis.typeCode ? DIAGNOSIS_TYPES[diagnosis.typeCode] : undefined;
  const letters = (diagnosis.typeCode ?? "").split("");
  const letterGuides = letters.map((l) => LETTER_GUIDE[l]).filter(Boolean);
  const neighbours = closeTypes(diagnosis.typeCode);
  const sheetText = [
    `企業研究シート（${diagnosis.typeName ?? ""} ${diagnosis.typeCode ?? ""}）`,
    "会社名：", "何で稼ぐ会社か（セグメント）：", "売上・利益の動き：",
    "従業員数・平均給与・平均勤続年数：", "次に何へ投資しているか：",
    "自分のタイプと合う点：", "合わないかもしれない点：",
    "面接で聞きたいこと：", "志望動機の一文：",
  ].join("\n");
  const copySheet = async () => {
    try { await navigator.clipboard.writeText(sheetText); setCopied(true); } catch { setCopied(false); }
  };

  const setConsent = async (granted: boolean) => {
    setBusy(true);
    try {
      await fetch("/api/account/consents", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ purpose: "diagnosis-personalization", granted }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm("保存した診断結果を削除しますか？")) return;
    setBusy(true);
    try {
      await fetch("/api/account/diagnosis/delete", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-card rounded-3xl p-4 md:p-6" aria-label="自分のタイプ">
        <p className="text-xs font-semibold tracking-[0.2em] text-muted-foreground">あなたのタイプ</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold">
          {diagnosis.typeName ?? "診断結果"}
          {diagnosis.typeCode ? <span className="ml-2 text-sm text-muted-foreground">{diagnosis.typeCode}</span> : null}
        </h2>
        {guide ? (
          <>
            <p className="mt-2 text-sm font-semibold leading-6">{guide.catchphrase}</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{guide.personality}</p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="強み">
              {guide.strengths.map((strength) => (
                <li key={strength} className="rounded-full border border-border px-3 py-1 text-xs font-semibold">{strength}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm leading-6"><span className="font-bold">伸びしろ：</span>{guide.growth}</p>
          </>
        ) : null}
        {diagnosis.axes ? (
          <ul className="mt-4 space-y-3">
            {diagnosis.axes.map((value, i) => {
              const axis = DIAGNOSIS_AXES[i];
              if (!axis) return null;
              return (
                <li key={axis.id} className="text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-16 shrink-0 text-xs text-muted-foreground">{axis.negative.name}</span>
                    <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="absolute inset-y-0 left-1/2 w-px bg-border" aria-hidden />
                      <span className="block h-full bg-navy" style={{ width: `${Math.round(((value + 1) / 2) * 100)}%` }} />
                    </span>
                    <span className="w-16 shrink-0 text-right text-xs text-muted-foreground">{axis.positive.name}</span>
                    <span className="w-12 shrink-0 text-right tabular-nums">{Math.round(((value + 1) / 2) * 100)}%</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{axisReading(value, axis)}</p>
                </li>
              );
            })}
          </ul>
        ) : null}
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          %は「その軸のどちら寄りか」の位置です。50%が真ん中で、高いほど右の言葉、低いほど左の言葉に寄ります。優劣や点数ではありません。真ん中に近い軸ほど、場面で使い分けられる余地があります。
        </p>
        {neighbours.length ? (
          <div className="mt-4">
            <h3 className="text-sm font-bold">近いタイプ（1軸だけ違う）</h3>
            <ul className="mt-2 space-y-1 text-sm leading-6 text-muted-foreground">
              {neighbours.map(({ axis, guide: n }) => (
                <li key={n.code}>{axis}が逆なら「{n.name}（{n.code}）」。迷ったら、どちらの働き方が自分に近いかで選んでください。</li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="mt-4 text-xs text-muted-foreground">
          保存済み {diagnosis.results.length}件 ・ 最終更新 {diagnosis.updatedAt.slice(0, 10)}
          {diagnosis.results.length > 1 ? ` ・ 履歴 ${diagnosis.results.map((r) => new Date(r.savedAt).toISOString().slice(0, 10)).join("、")}` : ""}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          再診断は、経験が増えたとき（インターン・アルバイト・ゼミの役割が変わったとき）や、半年ほど空いたときが目安です。答えを覚えているうちの再診断は、変化ではなく記憶を測ります。
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href="https://shindan.kigyo-hyakka.com/" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">もう一度診断する</a>
          <button type="button" disabled={busy} onClick={remove} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">保存を削除</button>
        </div>
      </section>


      <section className="glass-card rounded-3xl p-4 md:p-6" aria-label="就活への変換">
        <h2 className="font-serif text-xl font-semibold">就活への変換</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          タイプ名をそのまま自己PRにしないでください。面接官が聞きたいのは、あなたの経験と再現性です。タイプは「経験の選び方」の地図として使います。
        </p>
        {letterGuides.length ? (
          <div className="mt-4 space-y-4 text-sm leading-6">
            <div>
              <h3 className="font-bold">向く働き方</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">{letterGuides.map((g, i) => <li key={i}>{g.fit}</li>)}</ul>
            </div>
            <div>
              <h3 className="font-bold">合わない環境（入る前に確認する）</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">{letterGuides.map((g, i) => <li key={i}>{g.unfit}</li>)}</ul>
              <p className="mt-1 text-muted-foreground">説明会では「配属・異動の頻度」「評価のされ方」「顧客との距離」を聞いて、ここに当てはまらないか確かめてください。</p>
            </div>
            <div>
              <h3 className="font-bold">自己PRの材料</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">{letterGuides.map((g, i) => <li key={i}>{g.pr}</li>)}</ul>
              <p className="mt-1 text-muted-foreground">書き方は「結論（強み）→ 経験 → 数字で結果 → 仕事での再現」。数字がない経験は、期間・人数・回数でも構いません。</p>
            </div>
            <div>
              <h3 className="font-bold">弱みの裏返し</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">{letterGuides.map((g, i) => <li key={i}>{g.flip}</li>)}</ul>
              <p className="mt-1 text-muted-foreground">裏返しだけで終わらせず、「だから○○で補っている」まで言えると弱み回答になります。</p>
            </div>
            <div>
              <h3 className="font-bold">軸を伸ばす行動</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">{letterGuides.map((g, i) => <li key={i}>{g.grow}</li>)}</ul>
            </div>
          </div>
        ) : null}
        {guide ? (
          <div className="mt-4 text-sm leading-6">
            <h3 className="font-bold">面接で聞かれやすいこと</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {guide.interviewQuestions.map((q) => <li key={q}>{q}</li>)}
              <li>なぜこの産業・この会社なのですか？（他社ではなくここである理由）</li>
              <li>入社後、最初の3年で何ができるようになりたいですか？</li>
            </ul>
            <p className="mt-2 text-muted-foreground">
              志望動機は「なぜこの産業か／なぜこの会社か／なぜ自分か」の3点がそろって初めて通ります。会社の数字（セグメント・従業員数・投資）を1つ入れると、調べたことが伝わります。
            </p>
          </div>
        ) : null}
      </section>

      <section className="glass-card rounded-3xl p-4 md:p-6" aria-label="最適化されたデータ">
        <h2 className="font-serif text-xl font-semibold">興味関心に合わせたデータ{PREMIUM_FEATURES_OPEN ? "" : "（プレミアム）"}</h2>
        {!personalizationConsent ? (
          <>
            <p className="mt-2 text-sm leading-6">
              診断結果と興味関心の分野を使って、決算データや読み方をあなた向けに最適化できます。使うのは診断タイプ・軸・近い産業だけで、メールアドレスや氏名は共有しません。同意は任意で、いつでも取り消せます。
            </p>
            <button type="button" disabled={busy} onClick={() => setConsent(true)} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">
              最適化に同意する
            </button>
          </>
        ) : !premiumOpen ? (
          <>
            <p className="mt-2 text-sm leading-6">
              興味関心の分野の決算データや、診断を含めた様々なデータから最適化された有益情報は、プレミアムプランで見られます。タイプ診断の表示は通常プランでも見られます。
            </p>
            <Link href="/premium" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">プレミアムを見る</Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-6">あなたのタイプに近い産業の決算データと、次に読む入口です。</p>
            <ul className="mt-4 space-y-3">
              {diagnosis.topIndustries.map((industry) => {
                const reading = industryReading(industry.name);
                return (
                  <li key={industry.id} className="rounded-2xl border border-border px-4 py-3">
                    <Link href={industry.category ? `/industries/${industry.category}` : "/industries"} className="flex min-h-11 items-center justify-between gap-3 text-sm font-bold">
                      <span>{industry.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">業界の決算データを見る →</span>
                    </Link>
                    <div className="text-sm leading-6">
                      <p className="font-semibold">決算で見る3点</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                        {reading.look.map((point) => <li key={point}>{point}</li>)}
                      </ul>
                      <p className="mt-2"><span className="font-semibold">職種の例：</span>{reading.roles}</p>
                      <p><span className="font-semibold">選考で語る材料：</span>{reading.talk}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6">
              <h3 className="font-serif text-lg font-semibold">次の一手（今週）</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">全部やる必要はありません。上から順に、終わったものに印を付けてください。印はこの端末にだけ保存されます。</p>
              <ul className="mt-3 space-y-2">
                {WEEK_TASKS.map((task, i) => (
                  <li key={task}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-border px-4 py-3 text-sm leading-6">
                      <input type="checkbox" checked={checked[i] ?? false} onChange={() => toggleTask(i)} className="mt-1 h-4 w-4 shrink-0" />
                      <span className={checked[i] ? "text-muted-foreground line-through" : ""}>{task}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">{checked.filter(Boolean).length} / {WEEK_TASKS.length} 完了</p>
              <div className="mt-4 space-y-2 text-sm leading-6">
                <p><span className="font-bold">読む順番：</span>業界ページで全体像 → 企業2社の比較 → 1社の事業セグメントと人的資本 → 開示タイムラインで直近の動き。</p>
                <p><span className="font-bold">比較の組み立て：</span>同じ産業で2社（違いが見える）＋ 別の産業で1社（自分の軸がどちら寄りか分かる）。数字の大小で優劣を決めず、「何で稼ぎ、どこへ投資しているか」の違いを書いてください。</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={copySheet} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">
                  {copied ? "コピーしました" : "企業研究シートをコピー"}
                </button>
                <Link href="/learn" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">決算の読み方を学ぶ</Link>
                <Link href="/disclosures" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">直近の開示を見る</Link>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/compare" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">企業を比較する</Link>
              <Link href="/discover" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">今日の3社</Link>
              <Link href="/analysis" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">分析で読む</Link>
            </div>
          </>
        )}
        {personalizationConsent ? (
          <button type="button" disabled={busy} onClick={() => setConsent(false)} className="mt-4 text-xs text-muted-foreground underline underline-offset-4">
            最適化の同意を取り消す
          </button>
        ) : null}
      </section>
    </div>
  );
}
