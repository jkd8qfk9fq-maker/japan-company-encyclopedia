import type { MicroQuestion } from "@/lib/micro-lessons";

/**
 * Staged hints (JCE-192, design 2026-12-04 §1.2). A question can be opened in stages: the first hint
 * says where to look, the second says what to compare. Both are built from the question's kind alone —
 * the method of the reading, stated in general — so a hint never carries a company fact and never
 * states the answer; the figures and the choice stay the reader's own work. (The design's third stage,
 * a verbalisation of the relation, is not templated: it waits for the authored type text of a later
 * phase.) Opening a hint is not penalised in any display; its only effect is on the review schedule,
 * which brings the question back sooner (src/lib/review-queue.ts).
 */

const BY_KIND: Record<string, [string, string]> = {
  "relation-stages": [
    "表の利益の行を、上から順に見ます。金額の大きさではなく、行と行の関係が問われています。",
    "隣り合う2つの段の差は、その間にある費用の大きさです。どの段とどの段の関係を問うているかを、行の名前で照らしてください。",
  ],
  "margin-shift": [
    "売上と、その利益の行を、2つの年について並べて見ます。",
    "利益率は「利益 ÷ 売上」の割合です。額が増えたかどうかではなく、割合が上がったか下がったかを見ます。",
  ],
  "stage-driver": [
    "各段階の利益について、前期と当期の2行を見ます。",
    "段ごとの増減額を比べ、いちばん大きく動いた段を探します。上の段の変化は下の段の変化に含まれている点に注意してください。",
  ],
  "label-reading": [
    "行の名前そのものを見ます。金額は見ません。",
    "名前に含まれる言葉——連結か単体か、誰に帰属するか、どの基準か——が、その表の物差しを教えてくれます。",
  ],
  "segment-top": [
    "事業別の売上の一覧を見ます。",
    "金額がいちばん大きい事業が、その会社の重心です。合計と比べると、重さの割合も確かめられます。",
  ],
  "segment-driver": [
    "事業別の売上を、2つの年について並べて見ます。",
    "事業ごとの増減額を出し、全体の増減と比べます。全体の半分以上を占める事業が、その年の主役です。",
  ],
  "cf-investment": [
    "キャッシュ・フロー計算書の、営業と投資の行を見ます。",
    "設備投資と減価償却費の大小、そしてその支出を営業キャッシュ・フローがまかなえているか——2つの関係で読みます。",
  ],
  "relation-net-assets": [
    "貸借対照表の純資産の部と、損益計算書の最下段を見ます。",
    "利益は純資産の中に積み上がっていきます。2つの数字の増減を並べて照らしてください。",
  ],
  "detail-sga": [
    "販管費の内訳の行を見ます。",
    "いちばん大きい項目はどれか、そしてその項目の前期との変化を見ます。",
  ],
  "detail-special": [
    "特別利益・特別損失の内訳の行を見ます。",
    "その年だけの「一度きり」の損益かどうかを、項目の名前と金額の大きさで読みます。",
  ],
  "detail-working-capital": [
    "流動資産の、現金以外の行を見ます。",
    "売掛金や棚卸資産は、まだ現金になっていない資産です。前期との増減が、利益と現金のずれを教えてくれます。",
  ],
  "detail-borrowings": [
    "流動負債と固定負債の、両方を見ます。",
    "借入の行は返済期限で分かれて並びます。1つの行だけでは借金の全体は読めません——全部の行を拾うのが手順です。",
  ],
  "detail-goodwill": [
    "無形固定資産の内訳の行を見ます。",
    "のれんは会社を買収したときに生じる資産です。残高がどう動いたかを見ます。",
  ],
  "detail-depreciation": [
    "有形固定資産の、取得価額・減価償却累計額・帳簿価額の3つの行を見ます。",
    "帳簿価額は、買った金額から累計額を引いた残りです。3つの行の関係を照らしてください。",
  ],
  "growth-revenue": [
    "問題の上にある「手がかり」を先に読みます。",
    "手がかりの数字の動きと、その会社の事業の姿から方向を決めます。当てにいくのではなく、手がかりの向きに沿うのが読み方です。",
  ],
  "growth-profit": [
    "問題の上にある「手がかり」を先に読みます。",
    "手がかりの数字の動きと、その会社の事業の姿から方向を決めます。当てにいくのではなく、手がかりの向きに沿うのが読み方です。",
  ],
  "growth-employees": [
    "問題の上にある「手がかり」を先に読みます。",
    "手がかりの数字の動きと、その会社の事業の姿から方向を決めます。当てにいくのではなく、手がかりの向きに沿うのが読み方です。",
  ],
  "quarterly-direction": [
    "問題の上にある「手がかり」を先に読みます。",
    "四半期の比べる相手は、直前の四半期ではなく前年の同じ時期です。手がかりはその比べ方で読んでください。",
  ],
  "region-find": [
    "地域別の表の、単位と合計の行を先に確かめます。",
    "どの金額が何の合計なのかを、行と列の名前で照らしてください。桁の読み違いが最初の壁です。",
  ],
  describe: [
    "選択肢の会社が、それぞれ何を売っている会社かを思い浮かべます。",
    "説明文の核になる事業の言葉が、どの会社のものかを照らしてください。",
  ],
  revenue: [
    "2社の売上と利益の数字を並べて見ます。",
    "比べるのは金額そのものの大小です。2つの数字が同じ期のものかどうかも確かめてください。",
  ],
  segment: [
    "事業別の売上の一覧を見ます。",
    "最大の事業の重さ（全体に占める割合）で読みます。",
  ],
  overseas: [
    "地域別の売上を見ます。",
    "海外の割合は「海外の売上 ÷ 全体の売上」で確かめられます。",
  ],
  quarterly: [
    "四半期の数字を、前年の同じ時期と並べます。",
    "比べる相手は直前の四半期ではありません。季節の波を避けるため、前年の同じ時期と比べます。",
  ],
  decompose: [
    "増益を、売上の増減の分と、利益率の変化の分の、2つに分けて考えます。",
    "額の変化は「量（売上）」と「割合（利益率）」の合計です。どちらの寄与が大きいかを見ます。",
  ],
};

const BY_AUTHORED_KIND: Record<string, [string, string]> = {
  "stage-diff": [
    "2つの利益の段の「間」にあるものを考えます。",
    "段と段の差になっているのは、その間にある費用や損益です。表の並びを思い浮かべてください。",
  ],
  classify: [
    "その項目が、表のどの区分の性格のものかを考えます。",
    "金額ではなく、項目の居場所（区分）を問うています。",
  ],
  procedure: [
    "何を知りたいのかを、問題の最初に戻って確かめます。",
    "手順の問題は、見る場所と、数字の組み合わせ方を問うています。",
  ],
  concept: [
    "レッスンの「読む」で扱った、その表の仕組みを思い出します。",
    "個別の金額ではなく、表の仕組みそのものを問うています。",
  ],
};

/** The staged hints a question carries: where to look, then what to compare. Empty when no template fits. */
export function hintsForQuestion(q: Pick<MicroQuestion, "kind" | "companyId">): string[] {
  const pair = q.companyId === null ? BY_AUTHORED_KIND[q.kind] : BY_KIND[q.kind];
  return pair ? [...pair] : [];
}
