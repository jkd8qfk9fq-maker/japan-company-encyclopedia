import type { QuizQuestion } from "@/lib/engagement-data";
import { LESSON_GUIDES } from "@/lib/lesson-guide";
import type { LessonQuestion, QuestionTable } from "@/lib/lesson-questions";
import { STRUCTURE_QUESTION_BY_ID } from "@/lib/structure-questions";

/**
 * The micro-lesson layer (JCE-082, course rebuilt in JCE-090, learn block added in JCE-091): short
 * lessons — first the stumbling point, the concept and a guided reading of the real thing, then two
 * questions — arranged into units, on top of the twelve-step course (JCE-072). The
 * hybrid design in one structure: the units teach the basics, and the readings are practised on real
 * companies' filings, so what is learned is used again on the numbers the earnings digest (決算定期便)
 * later brings back.
 *
 * Of Duolingo's mechanics only three are taken: the micro-lesson with an instant quiz, a gentle weekly
 * progress count (nothing is lost by missing a week), and a spaced review queue. Leagues, hearts and daily
 * pressure are deliberately not taken (docs/decisions.md, JCE-082).
 *
 * The JCE-090 rebuild follows the stumbling-point design: the course is ordered by where a first reader
 * of a filing actually gets stuck — the five stages of profit, why the last line moves, the consolidated
 * yardstick, the balance sheet as a photograph of one day, the two statements' connection, and finally
 * the map of the filing itself. A question asks for a reading — a stage, a section, a procedure, a
 * relation — never for a value the next period replaces. Questions come from three
 * sources: the generated per-company pool (src/lib/lesson-questions.ts, figures printed as filed, with
 * citations), the authored structure questions (src/lib/structure-questions.ts, no company figures, the
 * general basis named instead), and the comparison pool's company-identification questions
 * (src/lib/engagement-data.ts), kept as material for reading a company's business before predicting.
 *
 * The binding is a pure function of the pools, so a lesson means the same questions on every build and
 * for every reader. Lesson prose teaches how a filing is read in general; it states no company fact.
 * Every figure a reader meets arrives inside a generated question, from the entries, with its source.
 *
 * JCE-145 rebuilds the course's climb on the operator's direction: progression modelled on how
 * bookkeeping is learned — graded levels, each level's units building on the last — and more content,
 * under one premise: the goal is to read and analyse a filing, not to memorise the arrangement of its
 * rows. The units are grouped into four levels （入門級 the P/L's shape and meaning, 基礎級 the
 * consolidated yardstick and the two statements' link, 実践級 the real filing, 分析級 analysis itself).
 * The three authored "order" questions and the generated row-finding questions are no longer bound
 * into any lesson: what a lesson asks now is what the figures say — a margin's move, the stage or the
 * business that drove a change, the relation among the cash-flow figures. Two analysis units
 * (reading-changes, reading-business-and-cash) are added at the top level, and lessons whose pools
 * supply a third reading take one.
 */

export type MicroQuestion = {
  id: string;
  /** The reading the question practises — the training history groups by it. */
  kind: string;
  prompt: string;
  /** The prompt in English, carried from the pool question it came from (JCE-148); authored and lesson questions have none yet. */
  promptEn?: string;
  clue?: string;
  /** How the question is answered: pick one, or arrange the options into the filing's own order. */
  format?: "choice" | "order";
  /** An excerpt of a company's table, printed figures as filed, when the reading uses the real thing. */
  table?: QuestionTable;
  options: { id: string; label: string; labelEn?: string }[];
  answer: string;
  explain: string;
  /** The company the question is about — null for an authored structure question, which is about no company. */
  companyId: string | null;
  companyName?: string;
  /** The primary industry of the company the question is about, carried from the pool question (JCE-192): the review session's cross-sector supply reads it. */
  industry?: string | null;
  /**
   * Set only on a client-side copy built by the review player: this step re-asks the question with this
   * id at the end of the session it was missed in (the retry loop, JCE-192). Never in the served course.
   */
  retryOf?: string;
  /** The filing records the figures rest on. Empty for an authored structure question: it states no company fact. */
  sourceIds: string[];
  /** The citation shown with the question: a filing's title, or the general basis of a structure question. */
  sourceTitle: string;
  /** The period the figures belong to, shown beside the question wherever a figure appears. Empty when no figure appears. */
  period: string;
};

export type MicroLesson = {
  id: string;
  title: string;
  /** A reader-facing estimate of the minutes the lesson takes — learn block and questions together (JCE-091). */
  minutes: number;
  /** The moment this lesson unsticks, shown before anything is taught (JCE-091, src/lib/lesson-guide.ts). */
  stumble?: string;
  /** Short paragraphs teaching the concept before the questions. General method only — no company facts. */
  body: string[];
  /** An authored diagram of the statement's form, shown with the concept prose (JCE-091). Structure only. */
  diagram?: QuestionTable;
  /** The guided reading of the real thing, read after the concept and before the questions (JCE-091). */
  guide?: string[];
  /**
   * The excerpt the guided reading walks through: a bound question's table when one carries one, else the
   * lesson's authored excerpt of the form. Printed figures as filed, or items and sections only.
   */
  guideTable?: QuestionTable;
  /** The citation of the excerpt above, when it is a bound question's table. */
  guideCite?: { period: string; sourceTitle: string };
  questions: MicroQuestion[];
};

export type MicroUnit = {
  id: string;
  title: string;
  /** The graded level the unit belongs to (JCE-145): the course climbs 入門級 → 基礎級 → 実践級 → 分析級， the way bookkeeping study climbs its grades. */
  level: string;
  intro: string;
  lessons: MicroLesson[];
  /** Units whose structure is fixed but whose lessons are not written yet: titles only, shown as 準備中. */
  plannedLessons: string[];
};

type LessonSpec = {
  id: string;
  title: string;
  minutes: number;
  body: string[];
  /** Question slots, filled in order. A pool/lesson slot takes questions of a kind; an authored slot names one structure question. */
  slots: ({ from: "pool" | "lesson"; kind: string; count: number; fallbacks?: string[] } | { from: "authored"; questionId: string })[];
};

/**
 * Level 0 (JCE-233, design 2026-12-04 §③): the mock-shop unit below the entry unit. The course used
 * to start by meeting real companies; a reader who cannot yet tell sales from what is left had no
 * rung to stand on. This unit teaches that one distinction — sold, spent, left, and cash moving at
 * its own timing — on a fictional festival stall. Every amount is a teaching example, labelled
 * 架空の模擬店の例題 in the prose, the prompts and the citations; no real company's figure appears,
 * and the next unit returns to printed figures with their sources. The operator confirmed this
 * boundary on 2026-12-08.
 */
const UNIT_SHOP: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "mock-shop",
  title: "お店の段：模擬店で見る、売上と残り",
  level: "準備級",
  intro: "決算書の前に、学園祭の模擬店で「売れたお金」「かかったお金」「残り」の区別をつける単元です。ここに出てくる店と金額は、すべて教材用の架空の作例で、実在企業の数字ではありません。次の単元からは、実在の上場企業の印字値で同じ読み方を確かめます。",
  lessons: [
    {
      id: "shop-sales",
      title: "売れたお金は、まだ残りではない",
      minutes: 5,
      body: [
        "架空の模擬店の例題です。学園祭で焼きそばを売る店を思い浮かべてください。1個500円で20個売れれば、売れたお金の合計は10,000円です。これが「売上」です（金額は教材用の作例で、実在企業の数字ではありません）。",
        "ただし、10,000円がそのまま残るわけではありません。材料代など、かかったお金を引く前の金額だからです。「売上」と「残り」は別物——この区別が、会社の決算書を読むときの出発点になります。",
        "売上の内訳を分けて数えることも、この区別の練習になります。何が何個売れたかを分けて記録すると、売れたお金の合計がどの品目から来たのかが分かります。合計だけを見ると、中心の品目が入れ替わった変化に気づけません。",
        "比べるときも、売上と残りを分けてください。売れたお金が増えた年でも、かかったお金がそれ以上に増えれば残りは減ります。増えたのが売上なのか残りなのかを言い分けることが、決算の見出しを読む最初の手順です。",
      ],
      slots: [
        { from: "authored", questionId: "story-sales-total" },
        { from: "authored", questionId: "story-sales-not-profit" },
      ],
    },
    {
      id: "shop-costs",
      title: "かかったお金を、全部引く",
      minutes: 5,
      body: [
        "架空の模擬店の例題の続きです。かかるお金は材料代だけではありません。出店料、包材代——売るためにかかったお金を全部引いて、初めて「残り」が分かります（金額は教材用の作例です）。",
        "売上が増えても、かかったお金がそれ以上に増えれば、残りは減ります。会社の決算でいう「増収」と「増益」が別の話なのは、このためです。売上と残り、両方を見るのが読み方です。",
        "かかったお金を漏れなく挙げる手順は、売る前・売る間・売った後の順にたどることです。仕入れ、運搬、包材、場所代——発生する場面ごとに挙げると、材料代だけに目が向く読み方を避けられます。模擬店でも会社でも、費用の拾い方は同じです。",
        "費用は、売上との関係でも分けられます。売れた量に連れて増える費用と、売れなくてもかかる費用です。この分け方が見えると、売上が減った年に残りがどれだけ減るのかを、費用の側から読めるようになります。",
      ],
      slots: [
        { from: "authored", questionId: "story-other-costs" },
        { from: "authored", questionId: "story-sales-up-profit-down" },
      ],
    },
    {
      id: "shop-cash",
      title: "残りと、手元の現金は違う",
      minutes: 5,
      body: [
        "架空の模擬店の例題の続きです。材料代は前日に払い、売上は当日に受け取る——払う時期と受け取る時期がずれると、「残り」と「手元の現金」は食い違います。残りが出ていても、現金が足りない瞬間がありえます（金額は教材用の作例です）。",
        "売れ残りも同じです。仕入れた材料は、売れ残って捨てても、払ったお金は戻りません。会社の決算書でも、利益と現金の流れは別の表で読み、在庫は貸借対照表に残ります。",
        "現金の動きを読む手順は、払う日と受け取る日を時系列に並べることです。残りは期間全体の計算ですが、現金は日ごとの残高です。並べてみると、残りが出る計算でも途中で現金が細る日があることが分かります。",
        "会社ではこの並びがキャッシュ・フロー計算書に置かれます。利益と現金の差は、売掛金の増減や在庫の増減として橋渡しされます。模擬店の「払う時期と受け取る時期のずれ」が、そのまま実物の表の読み方につながります。",
      ],
      slots: [
        { from: "authored", questionId: "story-cash-timing" },
        { from: "authored", questionId: "story-unsold-stock" },
      ],
    },
    {
      id: "shop-borrow",
      title: "借りるお金は、売上ではない",
      minutes: 5,
      body: [
        "架空の模擬店の例題の続きです。材料を買うお金を借りると、手元の現金は増えますが、それは売上でも儲けでもありません。後で返す約束が、一緒に増えているからです（金額は教材用の作例です）。",
        "返すときも、借りたお金そのものを返す分は費用ではありません。残りを減らすのは、借りるためにかかった利息の分です。会社の貸借対照表では借入金が負債に、損益計算書では支払利息が費用に置かれます。",
        "借りたお金を読む手順は、受け取った額と返す約束を対で見ることです。現金が増えた理由が売上なのか借入なのかを分けると、手元の厚みが事業から来たのか約束から来たのかが分かります。模擬店の現金の増減も、理由で分けて記録してください。",
        "返す時期の近さも読みどころです。すぐに返す約束と先に返す約束では、現金への圧力が違います。会社の貸借対照表で借入が流動と固定に分かれて並ぶのは、この時期の違いを示すためです。",
      ],
      slots: [
        { from: "authored", questionId: "story-borrowed-not-sales" },
        { from: "authored", questionId: "story-interest-is-cost" },
      ],
    },
    {
      id: "shop-to-company",
      title: "模擬店から、会社へ",
      minutes: 5,
      body: [
        "架空の模擬店を、1年間続く会社に置き換えます。売れたお金の合計は売上高、かかったお金を引いた残りは利益、手元の現金と借りたお金は期末の写真——貸借対照表——に置かれます。大きさと期間が変わるだけで、骨格は同じです。",
        "次の単元からは、作例を離れて実在の上場企業と出会います。数字はすべて決算書の印字値で、出典と対象期間が付きます。模擬店でつけた「売上と残りの区別」を持って、実物を読んでいきましょう。",
        "模擬店と会社の違いは、期間と関係者の広がりにあります。会社では株主から集めたお金、取引先への未払い、税金など、模擬店になかった項目が表に並びます。骨格は同じでも、項目の顔ぶれは増えます。知らない行は、売上・費用・資産・負債のどれに近いかで置き場所を確かめてください。",
        "実物の表では、数字の横に単位と対象期間が付きます。模擬店の作例と違い、印字値は出典に遡れることが前提です。数字を読む前に、単位・期間・連結か単体かを確認する手順を持って、次の単元に進んでください。",
      ],
      slots: [
        { from: "authored", questionId: "story-shop-to-company" },
        { from: "authored", questionId: "story-what-statements-record" },
      ],
    },
  ],
};

/**
 * The entry unit (JCE-199, design phase 2): before any statement is read, the reader meets companies
 * themselves — what a company sells, how big it is, what its sales are made of and where, and how the
 * current year is moving. Its material is the comparison pool the twelve-step course (JCE-072) already
 * draws from, re-bound as the main course's lowest rung, so the course now starts one level below the
 * profit map: a first-time reader's first questions are about companies, not about the names of the
 * stages. The questions are the pool's own, with their citations; the unit adds only its prose.
 */
const UNIT_ZERO: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "meeting-companies",
  title: "会社と出会う：何を売っている会社か",
  level: "入門級（前段）",
  intro: "決算書の読み方の前に、会社そのものと出会う単元です。何を売っている会社か、大きさはどれくらいか、売上の中身と広がりはどうか——実在の上場企業の事業の説明と印字値で確かめます。ここで出会った会社が、この先の単元で読む表の主になります。",
  lessons: [
    {
      id: "what-they-sell",
      title: "その会社は、何を売っているか",
      minutes: 5,
      body: [
        "会社を読む最初の一歩は、「何を売っている会社か」を言葉で言えることです。有価証券報告書の「事業の内容」には、会社自身の言葉で事業が書かれています。名前を知っている会社でも、実際に何を売っているかは、読んでみると意外なことがあります。",
        "ここでは、事業の説明から、その会社を見分けます。説明文の核になる事業の言葉——何を作り、何を売り、誰に届けているか——を拾うのが、この読み方です。",
        "事業の説明を読むときは、会社名や業種名から連想する姿と、説明文が実際に挙げる事業とを分けてください。同じ業種に分類されていても、作る側か、売る側か、貸す側かで、売上の立ち方は違います。説明文の中の動詞——製造する、販売する、提供する、貸し付ける——が、その会社の立ち位置を示します。",
        "もう1つの手順は、事業が1つか複数かを確認することです。複数の事業を挙げる会社では、どの事業が中心かは説明文だけでは分かりません。中心の重さは、後の単元で学ぶ事業別の売上の内訳で確かめます。言葉で姿をつかみ、内訳で重さを確かめる。この順序が、会社を読む型の第一歩です。",
      ],
      slots: [
        { from: "pool", kind: "describe", count: 2 },
      ],
    },
    {
      id: "how-big",
      title: "大きさを比べる：売上と利益",
      minutes: 5,
      body: [
        "会社の大きさは、売上と利益の印字値で比べられます。1社だけの数字では「大きい」も「小さい」も言えませんが、2社を並べると、大きさの感覚がつかめます。",
        "比べるときに大切なのは、同じ期の数字同士を並べることです。ここでは金額そのものを覚えるのではなく、並べて比べる読み方を確かめます。",
        "大きさの比べ方には、物差しの選び方が含まれます。売上は事業の規模、利益は残りの大きさ、従業員数は人の規模で、同じ会社でも物差しごとに順序は入れ替わります。「大きい会社」という一言の裏に、どの物差しで見たのかを置くことが、比べる読み方の前提です。",
        "比べる相手の選び方も結果を変えます。業界全体と比べるのか、売上の近い会社と並べるのかで、見える姿は違います。百科事典の企業ページで業界中央値と並べるのは順位付けのためではなく、1社だけの数字に物差しを与えるためです。数字と一緒に、比べた相手と対象期を確認してください。",
      ],
      slots: [
        { from: "pool", kind: "revenue", count: 2 },
      ],
    },
    {
      id: "sales-inside-out",
      title: "売上の内訳と広がり",
      minutes: 6,
      body: [
        "売上は、1つの数字であると同時に、中身に分かれています。事業別の内訳を見ると、会社の売上の重心——いちばん大きな事業——が分かります。重心の事業が何かで、その会社の決算の読みどころが変わります。",
        "舞台の広がりも、売上から読めます。国内だけの会社と、売上の半分が海外の会社では、為替や海外の景気の影響の受け方が違います。内訳と広がり——この2つが、会社の姿の輪郭です。",
        "内訳を読む手順は、事業別の売上を大きい順に並べ、合計に対する重さを確認することです。事業の数が多くても、中心の事業はたいてい限られます。重心の事業を言葉で言えることが、会社の姿をつかむ第一歩です。",
        "広がりの読みでは、地域別の内訳があるかどうかを確認してください。開示の形は会社ごとに違い、地域別が事業別の中に含まれることもあります。内訳の区分が前期と同じかも合わせて見ると、比べられる内訳かどうかが分かります。",
      ],
      slots: [
        { from: "pool", kind: "segment", count: 1 },
        { from: "pool", kind: "overseas", count: 1 },
      ],
    },
    {
      id: "this-years-move",
      title: "いまの動きを見る",
      minutes: 6,
      body: [
        "通期の決算を待たなくても、会社の「いま」は四半期の数字で読めます。四半期は、1年を4つに分けた期間の決算で、決算短信で発表されます。",
        "四半期の読み方で大切なのは、比べる相手です。直前の四半期と比べると季節の波に惑わされるため、前年の同じ時期と比べます。この比べ方は、後の単元で実物の表を読むときにも、そのまま使います。",
        "四半期の数字を読むときは、累計か単独の3か月かを確認してください。決算短信の表は期首からの累計で並ぶことが多く、直近の3か月だけの動きは累計同士の引き算で読めます。期間の長さを取り違えると、増減の意味が変わります。",
        "通期の会社予想と並べる読み方もあります。累計の進み具合を予想の全体と比べると、残りの期間にどれだけの数字が必要かが見えます。ただし季節の波のある会社では、単純な割合では読めません。前年の同じ時期の進み具合と並べて確認してください。",
      ],
      slots: [
        { from: "pool", kind: "quarterly", count: 2 },
      ],
    },
  ],
};

const UNIT_ONE: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "five-profits",
  title: "利益は5つある：P/Lの骨格",
  level: "入門級",
  intro: "損益計算書の骨格を読む単元です。「利益」は1つではなく、売上から最後の利益まで、費用を引くたびに名前が変わります。その並びと段の差が読めれば、決算の見出しに振り回されなくなります。",
  lessons: [
    {
      id: "pl-map",
      title: "売上から純利益までの地図",
      minutes: 4,
      body: [
        "損益計算書は、売上から費用を順に引いていく「段階計算」の表です。売上総利益、営業利益、経常利益、税引前当期純利益、当期純利益——段階ごとに名前の違う利益が並び、それぞれが別のものを測っています。",
        "読み方のコツは、最下段だけを見ないことです。どの段で増えたのか、どの段で減ったのか。まず地図——各段が何を測っているか——を押さえてから、実在の会社の表で確かめます。",
        "各段の役割を言葉にすると、売上総利益は「売れた商品・サービスそのものの採算」、営業利益は「本業の事業活動の採算」、経常利益は「利息や配当など本業の外も含めた通常の採算」、税引前当期純利益は「一度きりの損益まで含めた採算」、当期純利益は「税金を引いた最後の残り」です。名前が違うのは、測っている範囲が違うからです。見出しの「増益」がどの段の話か分からないままでは、その増え方が本業によるものか、一度きりの売却益によるものかも分かりません。",
        "読む順序は、上から下へ1段ずつです。売上高が前期と比べてどう動いたか、その動きが売上総利益まで残っているか、販管費を引いた営業利益ではどうか。段と段の差（原価、販管費、営業外損益、特別損益、税金）に理由のありかがあります。最下段の増減だけを見て理由を推測するのではなく、差が開いた段まで遡る——これが損益計算書の基本の読み方です。なお、IFRSや金融業の表では段の並びや名前が異なります。その違いは後の単元で扱います。まず日本基準の一般的な形の地図を押さえてください。",
      ],
      slots: [
        { from: "authored", questionId: "diagram-first-step" },
        { from: "authored", questionId: "diff-revenue-gross" },
        { from: "lesson", kind: "relation-stages", count: 1 },
        { from: "lesson", kind: "label-reading", count: 1 },
      ],
    },
    {
      id: "gross-vs-operating",
      title: "粗利と営業利益の境目：販管費",
      minutes: 3,
      body: [
        "売上から売上原価を引いた残りが売上総利益（粗利）です。そこから販売費及び一般管理費——人件費、広告費、研究開発費など——を引くと営業利益になります。粗利と営業利益の境目は、この販管費です。",
        "粗利率が高い会社が「儲かっている会社」とは限りません。研究開発や広告に大きく使う会社は、粗利が高くても営業利益が薄くなります。2つの段を分けて見るのが読み方です。",
        "販管費の中身は、注記や附属明細表で内訳が開示されることがあります。人件費、研究開発費、広告宣伝費、減価償却費——どの項目が大きいかで、その会社が何に使って事業を回しているかが読めます。販管費の合計だけでは見えない、使い方の姿です。",
        "前期と比べるときは、粗利と営業利益のどちらが動いたかを分けてください。粗利率が保たれたまま営業利益率が下がった年は、販管費の段に理由があります。逆に販管費が横ばいで営業利益が減った年は、原価の段を見ます。段ごとに理由のありかを切り分けることが、この境目を読む意味です。",
      ],
      slots: [
        { from: "authored", questionId: "diff-gross-operating" },
        { from: "lesson", kind: "relation-stages", count: 1 },
        { from: "lesson", kind: "detail-sga", count: 1 },
      ],
    },
    {
      id: "operating-vs-ordinary",
      title: "営業利益と経常利益の差：営業外損益",
      minutes: 4,
      body: [
        "経常利益は、営業利益に営業外損益を足し引きしたものです。営業外に入るのは、支払利息、受取配当金、為替差損益など、本業の外の損益です。「経常」という言葉を日常語の「通常の」と読むと、この段は見えなくなります。",
        "借入の重い会社は、本業が健全でも支払利息で経常利益が薄くなります。逆に、配当収入で経常利益が膨らむ会社もあります。営業利益と経常利益の差は、会社の資金の借り方を映す段です。",
        "営業外損益の内訳は、損益計算書の本体に項目名で並びます。支払利息、受取利息、受取配当金、為替差損益——どの項目が差を作っているかを項目名まで読むのが手順です。差の大きさだけでは、借入の利息なのか為替の動きなのかは分かりません。",
        "前期と比べるときは、営業利益の増減と経常利益の増減を分けてください。営業利益が横ばいで経常利益だけが動いた年は、営業外の段に理由があります。本業の動きと本業の外の動きを分けることが、この段を読む意味です。",
      ],
      slots: [
        { from: "authored", questionId: "diff-operating-ordinary" },
        { from: "lesson", kind: "label-reading", count: 1 },
        { from: "lesson", kind: "margin-shift", count: 1 },
      ],
    },
    {
      id: "find-the-stages",
      title: "実物の表で、段階を読む",
      minutes: 3,
      body: [
        "地図が頭に入ったら、実在の会社の表で確かめます。有価証券報告書の巻頭にある「主要な経営指標等の推移」は本体の要約で、売上、中間の利益、純利益が並んでいます。",
        "ここで問うのは、金額そのものではなく、数字が何を言っているかです。2期分を並べて利益率の動きを読む、中間の行の名前から物差しを読む——金額は期が変われば変わりますが、この読み方はどの会社の表でもそのまま使えます。",
        "要約の表を読む手順は、まず行の名前を上から順にたどることです。売上高、営業利益、経常利益、純利益——名前の並びが、その会社の物差しと段階の形を示します。金額を見る前に名前を読むと、基準や業種による形の違いにも気づけます。",
        "要約で気になった段は、本体の損益計算書で内訳を確かめてください。要約は入口であり、理由は本体と注記にあります。要約で場所を絞り、本体で理由を読む。この往復が、実物の表を読む型です。",
      ],
      slots: [
        { from: "lesson", kind: "margin-shift", count: 1 },
        { from: "authored", questionId: "classify-interest" },
        { from: "lesson", kind: "label-reading", count: 1 },
      ],
    },
    {
      id: "where-gaps-open",
      title: "差がつく場所を読む：段階と内訳",
      minutes: 4,
      body: [
        "2期分の段階利益を並べると、「どこで差がついたか」が読めます。売上が伸びたのに中間の利益が伸びない年は、原価や販管費の段に理由があります。逆に、最終利益だけが大きく動いた年は、その下の段に理由があります。",
        "売上の内訳（事業別情報）も、差の場所を教えてくれます。いちばん大きな事業が何かで、会社の重心が見えます。段階と内訳——この2つの「場所」を読むのが、この単元の仕上げです。",
        "差の場所を絞る手順は、段階ごとの増減額を上から順に比べることです。売上の増減と粗利の増減が大きく離れた年は原価の段、粗利と営業利益が離れた年は販管費の段に理由があります。離れた場所が、次に読む内訳を教えてくれます。",
        "事業別の内訳でも同じ手順が使えます。全体の増減と事業ごとの増減を並べ、差を作った事業を特定します。段階の差と事業の差を重ねると、理由のありかが段と事業の両面から絞れます。1つの見出しで結論を出さず、場所を特定してから内訳を読んでください。",
      ],
      slots: [
        { from: "lesson", kind: "relation-stages", count: 1 },
        { from: "lesson", kind: "segment-top", count: 1 },
        { from: "lesson", kind: "segment-driver", count: 1 },
      ],
    },
  ],
};

const UNIT_TWO: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "why-net-moves",
  title: "最終利益が動く理由：特別損益・税金・赤字の段階",
  level: "入門級",
  intro: "最終利益は、本業以外の理由でも大きく動きます。一度きりの損益、税金、そして赤字の「段」。最終利益の増減を見たときに、その理由を切り分ける読み方を身につける単元です。",
  lessons: [
    {
      id: "special-items-gap",
      title: "経常利益と最終利益の差：特別損益",
      minutes: 4,
      body: [
        "経常利益の下には、特別利益・特別損失が置かれます。固定資産の売却益、減損損失、災害損失など、その年だけの「一度きり」の損益です。",
        "最終利益が過去最高でも、その理由が本社ビルの売却益なら、来期は再現しません。最終利益の増減を見たら、まず経常利益と比べて、差がこの段で生まれていないかを確かめるのが読み方です。",
        "特別損益の内訳は、損益計算書の本体か注記に項目名で並びます。固定資産売却益、投資有価証券売却益、減損損失、事業構造改善費用——項目名そのものが、その年に何が起きたかを語ります。金額の大きさだけでなく、項目名まで読むのが手順です。",
        "ただし「一度きり」と決めつけないことも大切です。同じ項目が何年も続けて現れる会社では、その損益は実質的に毎年の姿の一部です。1年だけの表ではなく、数期分を並べて同じ項目が繰り返されていないかを確認してください。繰り返しが見えたら、経常利益だけでなく特別損益を含めた姿で読む必要があります。",
      ],
      slots: [
        { from: "authored", questionId: "diff-ordinary-net" },
        { from: "lesson", kind: "relation-stages", count: 1 },
        { from: "lesson", kind: "detail-special", count: 1 },
      ],
    },
    {
      id: "where-tax-sits",
      title: "税金は、どこで引かれるか",
      minutes: 3,
      body: [
        "税金は、利益が出た後に引かれます。特別損益まで含めた税引前当期純利益から、法人税等（法人税・住民税・事業税と、法人税等調整額）を引いた残りが当期純利益です。",
        "だから税引前と当期純利益の差は「何かの費用が増えた」のではありません。前期との比較で最終利益が動いたときは、税金の段の動きと業績の動きを混同しないことが大切です。",
        "法人税等の内訳は、法人税・住民税・事業税と法人税等調整額に分かれて並びます。調整額は、会計の利益と税金の計算のずれをならす項目です。税金の段が大きく動いた年は、どちらの項目が動いたかを分けて確認してください。",
        "税引前利益が増えたのに最終利益が減る年もあります。税金の段の動きが業績の動きを上回った形です。最終利益の増減を見たら、税引前の段まで遡って、業績の動きと税金の動きを分けて読むことが手順です。",
      ],
      slots: [
        { from: "authored", questionId: "diff-pretax-net" },
        { from: "lesson", kind: "relation-stages", count: 1 },
      ],
    },
    {
      id: "shades-of-red",
      title: "赤字の段階を読む",
      minutes: 4,
      body: [
        "「赤字」には段階があります。本業そのものが赤字の営業赤字、利息などで赤字になる経常赤字、一度きりの損失や税金で赤字になる最終赤字。深刻さはまったく違います。",
        "利益がマイナスになると、行の名前自体が「営業損失」「経常損失」に変わります。別の項目が現れたのではなく、同じ段の赤字です。ニュースで「赤字」と見たら、まずどの段の赤字かを確かめてください。",
        "赤字の段を特定する手順は、損益計算書を上からたどり、初めてマイナスになる段を探すことです。営業の段で黒字でも経常の段で赤字になる年、経常まで黒字でも特別損失で最終赤字になる年があります。初めて赤字になる場所が、理由のありかです。",
        "数期分を並べると、赤字の段の移動も読めます。最終赤字が続いた会社で営業の段が黒字に戻る年は、回復の順序が見える年です。1期の赤字の有無だけでなく、どの段まで戻ったかを確認してください。",
      ],
      slots: [
        { from: "authored", questionId: "concept-red-stage" },
        { from: "lesson", kind: "relation-stages", count: 1 },
      ],
    },
    {
      id: "record-profit-anatomy",
      title: "「過去最高益」の内訳を読む",
      minutes: 4,
      body: [
        "「過去最高益」の見出しは、最終利益の話であることがほとんどです。その内訳——本業の経常利益が伸びたのか、一度きりの売却益が乗ったのか——で、意味は正反対になります。",
        "減損損失も同じです。大きな特別損失で最終赤字になっても、本業は黒字という年は珍しくありません。見出しの数字を、段階の読みで分解するのがこの単元の仕上げです。",
        "見出しを分解する手順は、最終利益・経常利益・営業利益の増減を並べることです。3つの段がそろって伸びた年と、最終利益だけが伸びた年では、内訳が違います。特別利益の項目名まで確認すると、一度きりの分がどれだけ乗っているかが分かります。",
        "「過去最高」がどの期間との比較かも確認してください。比較の範囲は見出しでは省略されることがあります。数期分の推移と並べて、最高の水準がどの段で作られたのかを読むことが、見出しに惑わされない手順です。",
      ],
      slots: [
        { from: "authored", questionId: "classify-impairment" },
        { from: "lesson", kind: "relation-stages", count: 1 },
        { from: "lesson", kind: "detail-special", count: 1 },
      ],
    },
  ],
};

const UNIT_THREE: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "consolidated-yardstick",
  title: "連結という物差し",
  level: "基礎級",
  intro: "同じ会社に、連結と単体、基準の違う表が並ぶ理由を読む単元です。最下段の長い名前、IFRSに経常利益がない理由、銀行の表の形——「物差し」の違いを見分けられるようにします。",
  lessons: [
    {
      id: "consolidated-vs-parent",
      title: "連結と単体、2つの数字",
      minutes: 4,
      body: [
        "有価証券報告書には、連結財務諸表と単体（個別）の財務諸表の両方が載っています。連結は子会社を含めたグループ全体、単体は提出会社だけの数字です。",
        "持株会社では、単体の売上は子会社からの配当や手数料が中心で、連結の売上とは桁が違います。従業員数にも連結と提出会社の2種類があります。どの数字を見ているのか——それを常に意識するのが、この単元の土台です。",
        "連結は、親会社と子会社の取引を相殺したうえで、グループを1つの会社として見た数字です。子会社への売上はグループの外への売上ではないため消え、残るのは外部との取引です。単体は提出会社だけの数字で、子会社への売上も配当収入もそのまま入ります。同じ「売上高」という名前でも、範囲が違えば別の数字です。2社の売上を比べるときも、連結同士・単体同士でそろえることが前提になります。",
        "従業員数・平均年間給与・平均勤続年数・平均年齢は、特に取り違えやすい項目です。有価証券報告書の「従業員の状況」には連結の従業員数と提出会社の状況が並び、給与や勤続年数、人的資本開示の各比率は提出会社（単体）の値です。持株会社では単体の従業員が本社の専門職に限られ、給与や勤続年数が高く出ることがあります。数字を見たら「連結か、提出会社か」を確認する。百科事典の企業ページでも、この区別を項目名に明記しています。",
      ],
      slots: [
        { from: "authored", questionId: "concept-consolidated" },
        { from: "lesson", kind: "growth-employees", count: 1 },
        { from: "lesson", kind: "label-reading", count: 1 },
      ],
    },
    {
      id: "the-long-name",
      title: "最下段の長い名前",
      minutes: 4,
      body: [
        "連結損益計算書の最下段は、「当期純利益」ではなく「親会社株主に帰属する当期純利益」です。その上には「非支配株主に帰属する当期純利益」の行があります。",
        "連結は子会社の損益を100%取り込みますが、子会社の株主には親会社以外もいます。グループ全体の利益から、非支配株主の取り分を引いた残りが、親会社の株主の取り分です。名前の長さは、この二段構えの表れです。",
        "非支配株主持分が大きい会社では、グループ全体の純利益と親会社株主に帰属する当期純利益の差も大きくなります。子会社を100%所有していない形——合弁や上場子会社を持つ形——では、この二段構えが数字に表れます。最下段の名前が長い会社ほど、この差を確認する価値があります。",
        "純利益率のような計算値を作るときも、分子は最下段の「親会社株主に帰属する当期純利益」を使うのが百科事典の約束です。グループ全体の利益で割ると、別の割合になります。計算値を見たら、分子にどの行を使ったかを確認してください。行の名前が、計算の範囲を決めています。",
      ],
      slots: [
        { from: "authored", questionId: "concept-parent-share" },
        { from: "lesson", kind: "label-reading", count: 1 },
      ],
    },
    {
      id: "forms-change-with-standard",
      title: "基準が違うと、形が違う",
      minutes: 4,
      body: [
        "IFRSや米国基準の損益計算書には、経常利益がありません。段階ごとの表示が要件ではなく、特別損益の区分も認められていないためです。最上段の名前も、売上収益・営業収益・収益など会社ごとに異なります。",
        "日本基準の「型」を覚えただけだと、IFRSの表は壊れて見えます。行の名前——経常利益があるか、税引前の利益か——が、その会社の物差しを教えてくれます。",
        "基準を見分ける手順は、財務諸表の注記で採用する会計基準を確認することです。日本基準、IFRS、米国基準では、行の名前と段階の形が違います。比べる前に基準をそろえることが、会社同士を並べる前提になります。",
        "基準が変わった年は、同じ会社でも形が変わります。移行の年には注記に説明が置かれ、前期の数値が新しい形に組み替えて併記されることがあります。増減を読む前に、形の変化と事業の変化を分けてください。",
      ],
      slots: [
        { from: "lesson", kind: "label-reading", count: 1 },
        { from: "authored", questionId: "concept-no-ordinary-ifrs" },
        { from: "lesson", kind: "margin-shift", count: 1 },
      ],
    },
    {
      id: "forms-change-with-industry",
      title: "業種で姿が違う",
      minutes: 3,
      body: [
        "銀行・保険・証券などの損益計算書は、いちばん上が「経常収益」で、売上原価や売上総利益の段がありません。金融業は、経常収益・経常費用・経常利益を直接並べる様式なのです。",
        "製造業や小売業の表を「標準形」として覚えると、金融業の決算で粗利や営業利益を探して迷います。業種ごとに様式が違うことを知っているだけで、初見の表にも迷わなくなります。",
        "業種の様式を見分ける手順は、最上段の行の名前を確認することです。売上高か、経常収益か、営業収益か——名前が、その業種の収益の捉え方を示します。知らない様式では、まず名前の並びを上からたどってください。",
        "業種が違う会社同士を比べるときは、共通する段で比べます。粗利の段がない業種では粗利率は作れません。比べられる項目だけを並べ、作れない計算値は作らないことが、様式の違いを踏まえた読み方です。",
      ],
      slots: [
        { from: "authored", questionId: "concept-bank-form" },
        { from: "lesson", kind: "label-reading", count: 1 },
        { from: "lesson", kind: "relation-stages", count: 1 },
      ],
    },
  ],
};

const UNIT_FOUR: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "balance-sheet-photo",
  title: "B/Sは一時点の写真：左右と流動／固定",
  level: "基礎級",
  intro: "貸借対照表の骨格を読む単元です。期末日という一時点の残高であること、左が使い道で右が調達であること、流動と固定の分かれ目、そして借金の探し方までを扱います。",
  lessons: [
    {
      id: "flow-and-stock",
      title: "フローとストック",
      minutes: 4,
      body: [
        "損益計算書は1年間の流れ（フロー）、貸借対照表は期末日という一時点の残高（ストック）です。2つの表は同じ「決算書」として並びますが、種類が違います。",
        "貸借対照表の現金は「1年間で増えた現金」ではなく、期末日にあった現金です。期末の一瞬の姿であること——期中に膨らんだり縮んだりした結果の1枚の写真であることを押さえてください。",
        "フローとストックは、足し算の仕方が違います。売上高は四半期を積み上げれば1年分になりますが、期末の現金や借入金の残高は、四半期末の値を足しても意味を持ちません。比べるときも、フローは「前期の同じ期間」と、ストックは「前期末・前年同期末という時点」と比べます。期間の長さが違うフロー同士（四半期と通期など）をそのまま比べるのも、同じ種類の読み違いです。",
        "2つの表は、利益を通じてつながっています。損益計算書で出た当期純利益は、配当として出ていく分を除き、貸借対照表の純資産に積み上がります。逆に、貸借対照表の借入金の残高は、損益計算書の支払利息の大きさと関係します。流れの表で「何が起きたか」を読み、残高の表で「その結果、何が残っているか」を読む。この役割分担が、決算書全体を読む土台になります。",
      ],
      slots: [
        { from: "authored", questionId: "concept-stock-flow" },
        { from: "lesson", kind: "relation-net-assets", count: 1 },
        { from: "lesson", kind: "detail-working-capital", count: 1 },
      ],
    },
    {
      id: "left-and-right",
      title: "左は使い道、右は調達",
      minutes: 3,
      body: [
        "貸借対照表の左側（資産の部）は資金の使い道、右側（負債の部・純資産の部）は資金の調達元です。調達した資金が、どのような形で存在しているかを示す表なので、左右の合計は必ず一致します。",
        "この構造が見えると、貸借対照表は「財産の一覧」ではなくなります。借金で資産を膨らませた会社と、自己資金で持つ会社は、同じ大きさでも中身が違うことが読めます。",
        "左右の読みは、変化で読むとさらに見えます。資産が増えた年は、右側のどこが増えたか——借入か、利益の積み上がりか、株主からの調達か——を並べて確認します。左の増加と右の増加は同額です。その対応をたどることが、貸借対照表の増減を読む手順です。",
        "逆に、資産の合計が変わらない年でも中身は入れ替わります。現金が減って設備が増えた、売掛金が増えて在庫が減った——合計の横ばいは「何も起きていない」ことではありません。合計と内訳の両方を見ることが、この表の読み方です。",
      ],
      slots: [
        { from: "authored", questionId: "classify-payables-section" },
        { from: "authored", questionId: "concept-balance" },
      ],
    },
    {
      id: "current-or-fixed",
      title: "流動と固定を分ける、2つの物差し",
      minutes: 4,
      body: [
        "流動と固定の分かれ目は「1年以内」だけではありません。仕入れて、売って、代金を回収するという営業の循環の中にあるもの（売掛金・棚卸資産・買掛金など）は、1年を超えても流動に区分されます。正常営業循環基準と1年基準の、二重の物差しです。",
        "この分かれ目を知らないと、流動資産の大きさだけで「資金繰りは安心」と誤読します。逆に、1年以内に返す借入が流動負債側にどれだけあるかも、同じ物差しで読む項目です。",
        "区分を読む手順は、項目ごとに営業の循環の中にあるかどうかを確かめることです。売掛金や棚卸資産は循環の中にあるため流動に、設備は循環の外で長く使うため固定に置かれます。置き場所には、事業の中での役割が表れています。",
        "流動資産と流動負債を並べる読み方もあります。1年以内に現金になる見込みの資産と、1年以内に返す負債の対応です。ただし循環の中の項目が含まれるため、単純な大小だけで結論は出せません。内訳の項目名まで読んでください。",
      ],
      slots: [
        { from: "authored", questionId: "classify-receivable" },
        { from: "authored", questionId: "classify-borrowing-due" },
        { from: "lesson", kind: "detail-borrowings", count: 1 },
      ],
    },
    {
      id: "assets-not-cash",
      title: "資産なのに、現金ではないもの",
      minutes: 4,
      body: [
        "売掛金は、まだ受け取っていない代金です。棚卸資産は、まだ売れていない在庫です。それでも「資産」に並ぶのは、将来現金になる見込みのある価値だからです。",
        "だから、利益が出ても現金が増えないことがあります。売上は計上されても回収は後——その分は売掛金の形で残ります。在庫の膨張も「事業拡大」とは限らず、売れ残りの積み上がりかもしれません。",
        "売掛金と棚卸資産は、売上との関係で読む項目です。売上が伸びた年に売掛金や在庫が同じように増えるのは、事業の拡大に伴う姿でありえます。一方、売上が横ばいのまま在庫だけが膨らむ年は、売れ残りや仕入の先行など、理由を確かめる必要のある姿です。単独の増減ではなく、売上と並べた増減で読んでください。",
        "現金との関係は、キャッシュ・フロー計算書が橋渡しをします。利益が出たのに営業キャッシュフローが小さい年は、売掛金の増加や在庫の増加が、その差の理由として並びます。損益計算書の利益、貸借対照表の残高、キャッシュ・フローの流れ——3つの表を往復することが、現金でない資産を読む型です。",
      ],
      slots: [
        { from: "authored", questionId: "concept-ar-inventory" },
        { from: "authored", questionId: "concept-black-ink" },
        { from: "lesson", kind: "detail-working-capital", count: 1 },
      ],
    },
    {
      id: "find-all-borrowings",
      title: "借金を、全部探す",
      minutes: 3,
      body: [
        "「借金はいくらか」は、貸借対照表の1行では読めません。短期借入金と1年内返済予定の長期借入金は流動負債に、社債と長期借入金は固定負債に、返済期限で分かれて並ぶからです。",
        "固定負債の長期借入金だけを見ると、借入の総額を少なく読みます。借金の重さを読む手順は、流動と固定に分かれた借入の行を全部拾って合計することです。",
        "借入を拾う手順は、流動負債と固定負債の両方で借入の行を探すことです。短期借入金、1年内返済予定の長期借入金、社債、長期借入金——返済期限で分かれた行を合計して、初めて借入の総額が読めます。注記には返済予定の内訳が置かれることもあります。",
        "総額の次は、返済時期の分布を読んでください。近い時期に返済が集中する形と、長く分散した形では、現金への圧力が違います。借入の増減を営業キャッシュフローと並べると、返済の原資の姿も見えてきます。",
      ],
      slots: [
        { from: "authored", questionId: "procedure-borrowings" },
        { from: "authored", questionId: "classify-debt-split" },
        { from: "lesson", kind: "detail-borrowings", count: 1 },
      ],
    },
  ],
};

const UNIT_FIVE: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "two-statements-linked",
  title: "2つの表はつながっている：純資産と利益の行き先",
  level: "基礎級",
  intro: "損益計算書の利益が、貸借対照表の純資産に積み上がる接続を読む単元です。純資産の中身、利益の行き先、割合の作り方、見えない資産と帳簿価額までを扱います。",
  lessons: [
    {
      id: "inside-net-assets",
      title: "純資産の中身",
      minutes: 4,
      body: [
        "純資産の部に入っているのは、株主資本だけではありません。有価証券の評価差額や為替の換算差額などの「評価・換算差額等」、新株予約権、そして非支配株主持分も含まれます。",
        "だから「純資産」と「自己資本」は同じではありません。会社が公表する自己資本比率の分子は、純資産から非支配株主持分などを除いた自己資本です。自分で出した割合と会社の公表値が合わないときは、この違いを疑ってください。",
        "評価・換算差額等は、利益を通らずに純資産を動かす部分です。保有する有価証券の値上がりや、海外子会社の換算に使う為替レートの変化で、損益計算書に現れないまま純資産が増減します。純資産の増減が当期純利益と合わない年は、まずこの部分と配当を確認してください。",
        "株主資本等変動計算書は、その内訳を1年分並べた表です。利益の積み上がり、配当、自己株式の取得、評価差額の動きが、純資産の期首から期末までをつなぎます。純資産の中身を知りたいときは、貸借対照表の残高と、この変動の表を並べて読むのが手順です。",
      ],
      slots: [
        { from: "authored", questionId: "concept-net-assets-vs-equity" },
        { from: "authored", questionId: "classify-nci" },
        { from: "lesson", kind: "relation-net-assets", count: 1 },
      ],
    },
    {
      id: "profit-piles-up",
      title: "利益は、純資産に積み上がる",
      minutes: 4,
      body: [
        "損益計算書の当期純利益は、貸借対照表の純資産の部の「利益剰余金」に積み上がっていきます。2つの表は、この行でつながっています。配当は、この利益剰余金から出ます。",
        "「利益が出ているのに純資産が増えていない」年は、配当や自己株式の取得、評価差額の減少が理由かもしれません。純利益と純資産の増減を並べて読むのが、接続の読み方です。",
        "積み上がりを確かめる手順は、株主資本等変動計算書で利益剰余金の期首から期末までをたどることです。当期純利益の積み上がり、配当による減少が、1年分並んでいます。損益計算書の最終行と貸借対照表の残高をつなぐ表です。",
        "長く続く会社では、利益剰余金の厚みがこれまでの利益の蓄積を示します。ただし配当や自己株式の取得で減るため、厚みだけでは稼ぐ力は読めません。毎期の純利益と合わせて、積み上がりの速度を確認してください。",
      ],
      slots: [
        { from: "authored", questionId: "concept-retained-earnings" },
        { from: "lesson", kind: "relation-net-assets", count: 1 },
      ],
    },
    {
      id: "net-assets-share",
      title: "純資産が、総資産のどれだけか",
      minutes: 3,
      body: [
        "純資産を総資産で割ると、調達した資金のうち返す必要のない部分の割合が出ます（計算値）。総資産は調達の総額と同じ大きさなので、この割合は調達の「質」の読みです。",
        "ここで大切なのは、割合の作り方を問うことであって、水準の良し悪しを判定することではありません。業種によって水準は大きく違い、金融業は構造的に低くなります。もう1つ、1人あたり売上のような計算値も、組み合わせる数字の物差しを揃えることが手順の核心です。",
        "割合を作る手順は、分子と分母の範囲をそろえることです。純資産には非支配株主持分が含まれるため、自己資本比率とは分子が違います。計算値を見たら、どの行を分子に使ったかを確認してください。名前の違いが、割合の意味の違いです。",
        "前期と比べるときは、割合の変化の理由を分子と分母に分けてください。利益の積み上がりで分子が増えたのか、借入の返済で分母が減ったのかで、姿は違います。割合の動きを金額の動きに遡ることが、計算値を読む型です。",
      ],
      slots: [
        { from: "authored", questionId: "procedure-net-assets-share" },
        { from: "authored", questionId: "procedure-per-employee" },
      ],
    },
    {
      id: "invisible-assets",
      title: "見えない資産：のれんと無形固定資産",
      minutes: 4,
      body: [
        "会社を買収したとき、買った金額のうち受け入れた資産・負債を上回る部分は「のれん」として資産に載ります。買った会社の稼ぐ力への対価です。ソフトウェアなどの無形固定資産と並んで、「目に見えない資産」の代表です。",
        "日本基準でのれんは、少しずつ償却されて費用になり、消えていきます。買収した事業が想定ほど稼げなくなると、減損で一度に大きく消えます。大型買収の数年後の巨額の特別損失は、この形で現れます。",
        "のれんを読む手順は、貸借対照表の無形固定資産の内訳と注記を確認することです。買収のたびに生じるため、金額の増加は買収の印です。償却の期間や減損の判定に関する注記に、その会社の前提が書かれています。",
        "総資産に対する重さも確認してください。のれんが資産の大きな部分を占める会社では、減損が起きた年に純資産への影響も大きくなります。金額そのものより、資産全体の中での位置で読むことが手順です。",
      ],
      slots: [
        { from: "authored", questionId: "classify-goodwill" },
        { from: "authored", questionId: "concept-goodwill" },
        { from: "lesson", kind: "detail-goodwill", count: 1 },
      ],
    },
    {
      id: "book-value",
      title: "資産の金額は、買った値段ではない",
      minutes: 3,
      body: [
        "建物や機械は、買った金額から減価償却の累計を引いた「帳簿価額」で貸借対照表に載ります。表に並ぶ金額の中心は純額で、買った金額と累計額は、会社によって表の中に3行で並ぶことも、注記や附属明細表の側にあることもあります。",
        "帳簿価額の小さい古い工場は「価値が低い」のではなく、長く使ってきた姿です。減価償却費は毎期、売上原価や販管費の中の費用として損益計算書にも現れます。資産が減っていく動きと費用は、同じことの両面です。",
        "帳簿価額を読む手順は、取得原価と減価償却累計額の開示場所を探すことです。表の中に並ぶ会社もあれば、注記や附属明細表にある会社もあります。累計額と取得原価の関係から、設備がどれだけ使われてきたかの目安が読めます。",
        "設備投資の支出と並べると、更新の姿も見えます。減価償却で帳簿価額が減る速度と、新しい投資で増える速度の関係です。1年だけでは読めないため、数期分を並べて順序をたどってください。",
      ],
      slots: [
        { from: "authored", questionId: "concept-depreciation" },
        { from: "authored", questionId: "concept-depreciation-pl" },
        { from: "lesson", kind: "detail-depreciation", count: 1 },
      ],
    },
  ],
};

const UNIT_SIX: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "reading-the-real-thing",
  title: "実物で読む：有報の地図と、予測へ",
  level: "実践級",
  intro: "仕上げの単元です。有価証券報告書のどこに何があるかという地図、単位と符号の約束、比べられない年の見分け方を押さえ、最後に手がかりを読んでから予測する形へ進みます。",
  lessons: [
    {
      id: "map-of-the-filing",
      title: "有報の地図：要約と本体",
      minutes: 4,
      body: [
        "巻頭の「主要な経営指標等の推移」は、有報全体の要約です。ここにあるのは売上、中間の利益1行、純利益、総資産、純資産など限られた項目で、営業利益や特別損益の内訳、B/Sの内訳は第一部の財務諸表の本体と注記にあります。",
        "四半期の出どころも地図のうちです。第1・第3四半期は決算短信、中間期は半期報告書、通期は有価証券報告書。四半期の「進捗率」という言葉も、本来は決算短信の会社予想と比べる物差しで、前年の実績と比べる目安とは別物です。",
        "有価証券報告書の構成は、大きく「企業の概況」「事業の状況」「提出会社の状況」「経理の状況」に分かれます。事業の内容や経営方針、事業等のリスクは前半に、財務諸表と注記は「経理の状況」にあります。巻頭の「主要な経営指標等の推移」は5期分の要約で、売上高・中間の利益1行・当期純利益・総資産・純資産・従業員数などが並びます。要約に営業利益の行がない会社でも、本体の損益計算書には営業利益が載っています。要約にないことは、開示されていないことではありません。",
        "探し物の場所を決める手順は、知りたい数字の種類から入ることです。5期の推移なら巻頭の要約、利益の段階や特別損益の内訳なら損益計算書の本体、借入金の明細やセグメント情報なら注記、従業員の状況や人的資本開示なら「提出会社の状況」です。百科事典の企業ページは要約と本体の印字値を並べ直したもので、各数字の出典と対象期を明記しています。元の場所が分かれば、数字の意味も確かめられます。",
      ],
      slots: [
        { from: "authored", questionId: "procedure-where-stages" },
        { from: "authored", questionId: "procedure-progress-yardstick" },
        { from: "lesson", kind: "quarterly-direction", count: 1 },
      ],
    },
    {
      id: "units-and-triangles",
      title: "単位と△を読む",
      minutes: 4,
      body: [
        "有価証券報告書の金額は百万円単位が基本で、マイナスは「△」で表します。括弧書きは内数を示すこともあります。表記法そのものが、最初の壁です。",
        "桁を1つ読み違えれば、会社の規模を10倍に誤読します。対策は「値を当てる訓練」ではなく、単位と符号を最初に確かめる手順です。地域別の表のような実物の抜粋でも、まず単位と、どの金額が何の合計なのかを確認します。",
        "単位の読み違いは、表の途中で単位が変わるときに起きやすくなります。財務諸表の本体は百万円単位でも、1株当たりの金額は円、従業員数は人、比率は%です。同じページに並んでいても、単位は項目ごとに違います。金額を比べる前に「この数字の単位は何か」を確認し、比べる相手と単位をそろえることが、桁の誤読を防ぐ唯一の手順です。百科事典では金額を億円などの読みやすい単位に直して表示しますが、元の印字値と単位は出典で確かめられます。",
        "符号の約束も表ごとに確認します。マイナスは「△」で表すのが有価証券報告書の慣習で、百科事典でも減少や損失には「▲」を使います。括弧書きは、内数（そのうちの内訳）を示す場合と、マイナスを示す場合があり、注記で区別します。「－」はゼロではなく、その項目の印字がない・該当がないことを表すことがあります。ゼロと印字なしを区別することは、数字がない会社を「0の会社」と誤読しないための基本です。",
      ],
      slots: [
        { from: "authored", questionId: "procedure-unit-check" },
        { from: "lesson", kind: "region-find", count: 1 },
      ],
    },
    {
      id: "years-that-dont-compare",
      title: "比べられない年がある",
      minutes: 4,
      body: [
        "決算の数字は、いつも前期とそのまま比べられるわけではありません。会計基準の変更、連結範囲の変更、事業の分離があると、増減が事業の動きではなく物差しや範囲の変化で生じます。",
        "四半期の比べ方も同じ単元の話です。比べる相手は直前の四半期ではなく、前年の同じ時期——季節の波を避けるためです。比べる前に「比べられる年か、比べる相手は合っているか」を確かめるのが手順です。",
        "比べられない年には、印が付いています。会計基準の変更や連結範囲の変更は注記に書かれ、決算期の変更では期間の長さ自体が変わります。増減率が大きく出た年ほど、まず注記で物差しや範囲の変化がないかを確認してください。事業の動きと、物差しの変化は分けて読む必要があります。",
        "事業を分離したり買収したりした年も同じです。売上の増加が買収した会社の売上を取り込んだ結果なのか、既存の事業が伸びた結果なのかで、意味は違います。会社がその内訳を説明している場合は、その説明と数字を並べて読みます。説明がない部分は、推測で埋めずに「範囲が変わった年」として読むことが、正確な読み方です。",
      ],
      slots: [
        { from: "authored", questionId: "concept-comparability" },
        { from: "authored", questionId: "procedure-quarter-compare" },
        { from: "lesson", kind: "quarterly-direction", count: 1 },
      ],
    },
    {
      id: "predict-with-clues",
      title: "仕上げ：手がかりを読んで、予測する",
      minutes: 6,
      body: [
        "仕上げは、予測の作法です。手がかりのない二択はコイン投げで、読み方を何も教えません。まず、その会社が何を売っている会社か（事業の姿）を言葉で押さえ、次に前期までの構造——最大の事業の重さや、数字の動き——を読んでから、方向を決めます。",
        "ここでの予測はレッスンの中の練習です。実際の次の決算への予測は、各社のページの「次の決算の予測と照合」に記録でき、開示が出ると印字値と照合されます。予測→開示→照合の繰り返しが、読み方を本物にしていきます。",
        "予測の前にそろえる手がかりは、事業の姿、最大の事業の重さ、前期までの利益率の動きの3つです。手がかりを言葉で書き出してから方向を決めると、予測の根拠が後で確かめられます。根拠のない予測は、照合しても読み方の改善につながりません。",
        "照合のときは、方向が当たったかどうかだけでなく、理由が合っていたかを確認してください。方向は合っても理由が違えば、読み方はまだ安定していません。手がかりと結果の対応を記録することが、予測の練習の本体です。",
      ],
      slots: [
        { from: "pool", kind: "describe", count: 2 },
        { from: "lesson", kind: "growth-revenue", count: 1 },
        { from: "lesson", kind: "growth-profit", count: 1 },
      ],
    },
  ],
};

const UNIT_SEVEN: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "reading-changes",
  title: "増減と利益率を読む",
  level: "分析級",
  intro: "分析級の入口です。1期の数字を見る読み方から、2期を並べて「何が、どれだけ、どの段で動いたか」を読む読み方へ進みます。利益率の変化と、段階ごとの増減の比べ方が、この単元の道具です。",
  lessons: [
    {
      id: "two-period-reading",
      title: "2期並べる読み方",
      minutes: 4,
      body: [
        "分析の基本の型は、2期を並べることです。1期だけの表は「大きさ」しか語りませんが、前期と並べると「動き」が読めます。増減額と増減率、そして利益率——比べる道具はこの3つです。",
        "この単元ではまず、利益率の動きと、段階ごとの増減の比べ方を1問ずつ確かめます。どちらも、金額そのものを覚える問題ではありません。2つの数字の関係を読む問題です。",
        "2期を並べるときは、まず対象期と範囲をそろえます。連結同士か、期間の長さは同じか、会計基準や連結範囲の変更はないか。この前提が崩れた2期の増減は、事業の動きとは読めません。前提の確認が、分析の最初の手順です。",
        "道具の使い分けも型の一部です。増減額は「どれだけ動いたか」、増減率は「元の大きさに対してどれだけか」、利益率は「売上に対してどれだけ残ったか」を語ります。大きな会社では小さな増減率でも増減額は大きく、小さな会社ではその逆が起きます。3つを並べて初めて、動きの姿が立体になります。",
      ],
      slots: [
        { from: "lesson", kind: "margin-shift", count: 1 },
        { from: "lesson", kind: "stage-driver", count: 1 },
      ],
    },
    {
      id: "reading-margin-shift",
      title: "利益率の変化を読む",
      minutes: 4,
      body: [
        "利益が増えても、利益率が下がっている年があります。売上がそれ以上に伸びれば、利益の額は増えても、売上に対する割合は下がるからです。額と割合は、別のことを語ります。",
        "利益率の変化は「ポイント」で読みます。10%から12%への変化は「2ポイントの上昇」で、率そのものの伸び（+20%）とは区別します。この区別が、増益の見出しを額と割合の両面から読む作法です。",
        "利益率の変化を読む手順は、分子の利益と分母の売上の増減を分けることです。売上の伸びが利益の伸びを上回れば利益率は下がり、その逆では上がります。割合の動きを、2つの金額の動きに分解して確認してください。",
        "段階ごとの利益率を並べると、変化の場所も絞れます。粗利率が保たれたまま営業利益率が下がった年は販管費の段、粗利率自体が下がった年は原価の段に理由があります。割合と段階を重ねることが、利益率を読む型です。",
      ],
      slots: [
        { from: "lesson", kind: "margin-shift", count: 2 },
      ],
    },
    {
      id: "which-stage-moved",
      title: "どの段が動かしたか",
      minutes: 4,
      body: [
        "純利益が動いた理由は、段階ごとの増減を比べると見えてきます。各段階の増減額を並べ、いちばん大きく動いた段を探す——それが「どの段が動かしたか」の読み方です。",
        "段階は積み上がりです。上の段の変化は下の段の変化に含まれます。だから比べるのは、各段そのものの増減額です。いちばん上の段だけが大きく動いた年と、下の段で差が開いた年では、理由のありかが違います。",
        "段を特定する手順は、各段階の増減額を表に並べ、隣り合う段同士の差を見ることです。営業利益の増減と経常利益の増減が離れていれば営業外の段、経常と最終が離れていれば特別損益や税金の段に理由があります。差が開いた場所が、次に読む内訳です。",
        "増減率だけで比べると、小さな段の大きな率に目を奪われます。金額の増減と率の増減を並べて、最終利益の動きへの寄与の大きさで読んでください。寄与の大きな段から内訳を読む順序が、手順の核心です。",
      ],
      slots: [
        { from: "lesson", kind: "stage-driver", count: 2 },
      ],
    },
    {
      id: "toward-prediction",
      title: "予想→照合への接続",
      minutes: 5,
      body: [
        "利益の増減は、2つの力に分けられます。売上が増減した分と、利益率が変化した分です。この分解が読めると、「増益」という一言の裏側——量で稼いだのか、割合で稼いだのか——が見えます。",
        "この分解は、各社のページの予測→照合でも使われています。開示前に分解の型で予想を立て、開示後に印字値と照合する。その繰り返しの入口として、分解を読む問題を置きます。",
        "分解の手順は、利益の増減を売上の増減による分と利益率の変化による分に分けることです。売上が伸びて利益率が下がった年と、売上が縮んで利益率が上がった年では、同じ増益でも中身が違います。2つの力の向きを分けて記録してください。",
        "予想を立てるときも、売上と利益率を別々に置くと照合が具体的になります。開示後にどちらの置き方が外れたかを確認でき、次の予想の手がかりになります。分解は、読むためだけでなく予想と照合をつなぐ型です。",
      ],
      slots: [
        { from: "pool", kind: "decompose", count: 2 },
        { from: "lesson", kind: "stage-driver", count: 1 },
      ],
    },
  ],
};

const UNIT_EIGHT: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] } = {
  id: "reading-business-and-cash",
  title: "事業とお金の流れを読む",
  level: "分析級",
  intro: "仕上げの分析級です。会社全体の数字を、事業ごとと、お金の流れとに分けて読みます。どの事業が全体を動かしたか、投資と利益がどう関係しているか——意味の層の3つの問いに、自分の読みで答える単元です。",
  lessons: [
    {
      id: "segment-changes",
      title: "事業別の増減",
      minutes: 4,
      body: [
        "会社全体の増減は、事業ごとの増減の合計です。事業別の売上を2期並べると、全体の動きをいちばん大きく動かした事業が見えます。伸びた事業と縮んだ事業が相殺し合う年もあるため、合計だけでは読めません。",
        "読む手順は、事業ごとの増減額を出し、合計の増減と比べることです。合計の半分以上を1つの事業が占めていれば、その年の会社の動きは、その事業の動きです。",
        "事業別の増減を読むときは、セグメントの区分が前期と同じかを確認してください。区分が変わった場合、前期の数値も新しい区分に組み替えて併記されることがあります。組み替えられた前期と比べることで、同じ区分同士の増減が読めます。区分の変更そのものも、会社が事業の見方を変えた印として読めます。",
        "売上の増減と利益の増減は、事業ごとにずれることがあります。売上が伸びた事業の利益が減る年、売上が縮んだ事業の利益が増える年——そのずれに、価格や原価、費用の動きが現れます。事業別の売上と利益を並べて読むことが、会社全体の増減の理由に近づく手順です。",
      ],
      slots: [
        { from: "lesson", kind: "segment-driver", count: 1 },
        { from: "lesson", kind: "segment-top", count: 1 },
      ],
    },
    {
      id: "heavy-and-profitable",
      title: "儲かっている事業・重い事業",
      minutes: 4,
      body: [
        "事業の「重さ」は、売上の構成比で読みます。いちばん大きな事業が売上のどれだけを占めるかで、会社の重心が分かります。重心の事業の増減は、そのまま会社全体の増減の主役になります。",
        "このレッスンでは、構成比の読み（最大の事業）と増減の読み（全体を動かした事業）を並べます。重い事業が全体を動かしているときと、軽い事業の大きな変化が目立つときとでは、決算の読みどころが変わります。",
        "重さと増減を重ねる手順は、事業ごとの構成比と増減額を同じ表に並べることです。重い事業の小さな変化は全体を大きく動かし、軽い事業の大きな変化は全体への寄与が限られます。構成比と増減の両方を見て、全体への寄与で読んでください。",
        "事業別の利益率も並べると、重さと残りの関係が見えます。売上の重心の事業と利益の重心の事業がずれる会社もあります。売上と利益で重心を分けて確認することが、事業の姿を読む手順です。",
      ],
      slots: [
        { from: "lesson", kind: "segment-driver", count: 1 },
        { from: "lesson", kind: "segment-top", count: 1 },
      ],
    },
    {
      id: "investment-and-profit",
      title: "投資と利益の関係",
      minutes: 4,
      body: [
        "設備投資を増やす会社は、減価償却費が後から増え、利益が薄く見える時期があります。投資の大きさそのものは、損益計算書ではなくキャッシュ・フロー計算書に印字されます。",
        "読み方は3つの数字の関係です。設備投資が減価償却費を上回るか下回るか、そしてその支出を営業キャッシュフローがまかなえているか。この2つの関係が、その年の投資の姿を語ります。",
        "投資の読みでは、金額の置き場所を分けてください。設備投資の支出はキャッシュ・フロー計算書の投資活動に、減価償却費は損益計算書の費用の中とキャッシュ・フロー計算書の調整項目に現れます。同じ「投資」でも、支出の年と費用になる年はずれます。そのずれが、投資した年に利益が薄く見えるとは限らない理由です。",
        "投資が利益につながったかどうかは、1年では読めません。設備が稼働して売上に現れるまでには時間がかかり、減価償却費はその間も毎期かかります。数期分を並べて、投資の支出、減価償却費、売上の動きの順序をたどることが、この関係を読む型です。結論を急がず、順序を確認してください。",
      ],
      slots: [
        { from: "lesson", kind: "cf-investment", count: 2 },
      ],
    },
    {
      id: "capstone-three-questions",
      title: "総合演習：3つの問いに答える",
      minutes: 6,
      body: [
        "仕上げは、意味の層の3つの問いを、自分の読みでたどる演習です。儲かっているかは段階と利益率で、何が儲かっているかは事業別の増減で、何に力を入れているかは投資とお金の流れで読みます。",
        "3問は別々の会社の表から出ます。1社を深く読む前に、読み方の型そのものが身についているかを確かめる演習です。型が入れば、初めて見る会社の決算でも、同じ順序で読めます。",
        "3つの問いに答える手順は、順序を固定することです。まず段階と利益率で全体の姿を、次に事業別の増減で理由の場所を、最後に投資とお金の流れで将来への支出を確認します。順序が固定されると、初めての会社でも読み落としが減ります。",
        "答えを言葉で書き出すことも演習の一部です。数字を並べるだけでなく、どの段・どの事業・どの支出が根拠かを言えることが、型が身についた印です。根拠を指せない答えは、表に戻って場所を特定し直してください。",
      ],
      slots: [
        { from: "lesson", kind: "segment-driver", count: 1 },
        { from: "lesson", kind: "cf-investment", count: 1 },
        { from: "lesson", kind: "stage-driver", count: 1 },
      ],
    },
  ],
};

const UNITS = [UNIT_SHOP, UNIT_ZERO, UNIT_ONE, UNIT_TWO, UNIT_THREE, UNIT_FOUR, UNIT_FIVE, UNIT_SIX, UNIT_SEVEN, UNIT_EIGHT];

/**
 * Every lesson id in the course, derived from the unit specs above — the single source the static
 * export's generateStaticParams reads, so the pre-rendered lesson pages can never drift from the course
 * the specs define (a hand-kept list in the page is what left /learn/lesson/[lesson-id] out of the export
 * and failed the JCE-088 deploy until this was added).
 */
export const MICRO_LESSON_IDS: string[] = UNITS.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));

/**
 * The public reading catalogue: everything of a lesson that is prose, derived from the same unit specs
 * and learn-block guides the player binds — never from the question pools. A lesson's questions, the
 * excerpt a bound question lifts into its walkthrough and every company figure stay out of it on
 * purpose: the reading pages (/learn/lesson/<id>, server-rendered and listed in the sitemap) publish
 * the theme, the unit's introduction, the stumbling point, the concept prose, the authored diagram of
 * the statement's form and the guided reading's method text, and nothing that needs the app — or an
 * entitlement — to mean anything. The authored guideTable is structure only (items and sections, no
 * figures), like the diagrams.
 */
export type PublicLesson = {
  id: string;
  title: string;
  minutes: number;
  stumble?: string;
  body: string[];
  diagram?: QuestionTable;
  guide: string[];
  guideTable?: QuestionTable;
};

export type PublicUnit = {
  id: string;
  title: string;
  level: string;
  intro: string;
  lessons: PublicLesson[];
};

export const LESSON_CATALOG: PublicUnit[] = UNITS.map((unit) => ({
  id: unit.id,
  title: unit.title,
  level: unit.level,
  intro: unit.intro,
  lessons: unit.lessons.map((spec) => {
    const guide = LESSON_GUIDES[spec.id];
    return {
      id: spec.id,
      title: spec.title,
      minutes: guide?.minutes ?? spec.minutes,
      stumble: guide?.stumble,
      body: spec.body,
      diagram: guide?.diagram,
      guide: guide?.guide ?? [],
      guideTable: guide?.guideTable,
    };
  }),
}));

/** One lesson of the public catalogue with its unit and its neighbours in course order. */
export function findPublicLesson(id: string): { unit: PublicUnit; lesson: PublicLesson; prev: PublicLesson | null; next: PublicLesson | null } | null {
  const flat = LESSON_CATALOG.flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })));
  const at = flat.findIndex((x) => x.lesson.id === id);
  if (at < 0) return null;
  return {
    unit: flat[at]!.unit,
    lesson: flat[at]!.lesson,
    prev: at > 0 ? flat[at - 1]!.lesson : null,
    next: at < flat.length - 1 ? flat[at + 1]!.lesson : null,
  };
}

const fromPool = (q: QuizQuestion): MicroQuestion => ({
  id: q.id,
  kind: q.kind,
  prompt: q.prompt,
  promptEn: q.promptEn,
  clue: q.clue,
  options: q.options,
  answer: q.answer,
  explain: q.explain,
  companyId: q.answer,
  industry: q.industry,
  // A pool question carries its citation like a lesson question does (JCE-085): dropping it here is what left
  // eleven questions in /lessons.json without a source or a period.
  sourceIds: q.sourceIds,
  sourceTitle: q.sourceTitle,
  period: q.period,
});

const fromLesson = (q: LessonQuestion): MicroQuestion => ({
  id: q.id,
  kind: q.kind,
  prompt: q.prompt,
  clue: q.clue,
  table: q.table,
  options: q.options,
  answer: q.answer,
  explain: q.explain,
  companyId: q.companyId,
  companyName: q.companyName,
  industry: q.industry,
  sourceIds: q.sourceIds,
  sourceTitle: q.sourceTitle,
  period: q.period,
});

const fromAuthored = (questionId: string): MicroQuestion | undefined => {
  const q = STRUCTURE_QUESTION_BY_ID.get(questionId);
  if (!q) return undefined;
  return {
    id: q.id,
    kind: q.kind,
    prompt: q.prompt,
    format: q.kind === "order" ? "order" : "choice",
    options: q.options,
    answer: q.answer,
    explain: q.explain,
    // An authored question states no company fact: no company, no records, no period. Its citation is the
    // general basis named in sourceTitle (JCE-090).
    companyId: null,
    sourceIds: [],
    sourceTitle: q.sourceTitle,
    period: "",
  };
};

/**
 * The course: nine units bound to questions (the JCE-090 rebuild, graded into four levels,
 * extended with the two analysis units in JCE-145 and opened by the entry unit in JCE-199; the `plannedLessons` form remains for
 * any future unit whose structure is fixed before its lessons are written). Within a generated slot,
 * questions are taken in pool order, preferring an industry the lesson has not used yet, and no question
 * is bound to two lessons. A slot the pools cannot fill leaves the lesson shorter — never padded with a
 * written question.
 */
export function buildMicroCourse(pool: QuizQuestion[], lessonPool: LessonQuestion[]): MicroUnit[] {
  const used = new Set<string>();
  const take = (spec: LessonSpec): MicroQuestion[] => {
    const out: MicroQuestion[] = [];
    const industries = new Set<string>();
    for (const slot of spec.slots) {
      if (slot.from === "authored") {
        const q = fromAuthored(slot.questionId);
        if (q && !used.has(q.id)) {
          used.add(q.id);
          out.push(q);
        }
        continue;
      }
      const source: (QuizQuestion | LessonQuestion)[] = slot.from === "pool" ? pool.filter((q) => q.kind === slot.kind) : lessonPool.filter((q) => q.kind === slot.kind);
      const industryOf = (q: QuizQuestion | LessonQuestion) => q.industry;
      const picked: (QuizQuestion | LessonQuestion)[] = [];
      for (const q of source) {
        if (picked.length >= slot.count || used.has(q.id)) continue;
        const industry = industryOf(q);
        if (industry && industries.has(industry)) continue;
        if (industry) industries.add(industry);
        picked.push(q);
      }
      for (const q of source) {
        if (picked.length >= slot.count) break;
        if (used.has(q.id) || picked.includes(q)) continue;
        picked.push(q);
      }
      for (const q of picked) {
        used.add(q.id);
        out.push(slot.from === "pool" ? fromPool(q as QuizQuestion) : fromLesson(q as LessonQuestion));
      }
    }
    return out;
  };

  const bind = (unit: { id: string; title: string; level: string; intro: string; lessons: LessonSpec[] }): MicroUnit => ({
    id: unit.id,
    title: unit.title,
    level: unit.level,
    intro: unit.intro,
    lessons: unit.lessons.map((spec) => {
      const questions = take(spec);
      // The learn block (JCE-091, src/lib/lesson-guide.ts): the stumbling point, the concept diagram and
      // the guided reading are authored per lesson; the excerpt the reading walks through is the first
      // bound question's table when one carries one — the same excerpt the question then asks about —
      // and falls back to the lesson's authored excerpt of the form when none does.
      const guide = LESSON_GUIDES[spec.id];
      const tableQuestion = guide?.liftGuideTable === false ? undefined : questions.find((q) => q.table);
      return {
        id: spec.id,
        title: spec.title,
        minutes: guide?.minutes ?? spec.minutes,
        stumble: guide?.stumble,
        body: spec.body,
        diagram: guide?.diagram,
        guide: guide?.guide ?? [],
        guideTable: tableQuestion?.table ?? guide?.guideTable,
        guideCite: tableQuestion ? { period: tableQuestion.period, sourceTitle: tableQuestion.sourceTitle } : undefined,
        questions,
      };
    }),
    plannedLessons: [],
  });
  return UNITS.map(bind);
}

/** How many unbound questions of one kind the review pool carries at most (JCE-192). */
export const REVIEW_POOL_PER_KIND = 10;

/**
 * The review pool (JCE-192, design §1.3): the questions the review session draws variations from —
 * generated questions the course did not bind, plus the authored structure questions it did not bind
 * (the retired order questions stay out, as everywhere since JCE-145). The binding is the same pure
 * function of the pools as the course, capped per kind with the same industry-spreading preference, so
 * the pool is fixed for a given build and small enough to serve beside the course. A question the
 * course bound is never repeated here: the course itself is the session's other supply.
 */
export function buildReviewPool(pool: QuizQuestion[], lessonPool: LessonQuestion[], course: MicroUnit[], tracks: SectorTrack[] = []): MicroQuestion[] {
  const bound = new Set<string>();
  for (const unit of course) for (const lesson of unit.lessons) for (const q of lesson.questions) bound.add(q.id);
  // Sector-track questions (JCE-229) join the review universe whole: a track answer enters the same
  // review queue as a course answer, so the session must be able to serve the question itself when it
  // comes due, and the track's companies stay in the variation supply after graduation (design §2.4).
  // They are excluded from the per-kind picks below so no question appears twice in the file.
  const trackQuestions = tracks.flatMap((track) => track.lessons.flatMap((lesson) => lesson.questions));
  for (const q of trackQuestions) bound.add(q.id);

  const out: MicroQuestion[] = [];
  const takeKind = (source: (QuizQuestion | LessonQuestion)[], convert: (q: never) => MicroQuestion) => {
    const byKind = new Map<string, (QuizQuestion | LessonQuestion)[]>();
    for (const q of source) {
      if (bound.has(q.id)) continue;
      const list = byKind.get(q.kind) ?? [];
      list.push(q);
      byKind.set(q.kind, list);
    }
    for (const candidates of byKind.values()) {
      const industries = new Set<string>();
      const picked: (QuizQuestion | LessonQuestion)[] = [];
      for (const q of candidates) {
        if (picked.length >= REVIEW_POOL_PER_KIND) break;
        const industry = q.industry;
        if (industry && industries.has(industry)) continue;
        if (industry) industries.add(industry);
        picked.push(q);
      }
      for (const q of candidates) {
        if (picked.length >= REVIEW_POOL_PER_KIND) break;
        if (!picked.includes(q)) picked.push(q);
      }
      for (const q of picked) out.push(convert(q as never));
    }
  };
  takeKind(pool, fromPool);
  takeKind(lessonPool, fromLesson);
  for (const authored of STRUCTURE_QUESTION_BY_ID.values()) {
    if (authored.kind === "order" || bound.has(authored.id)) continue;
    const q = fromAuthored(authored.id);
    if (q) out.push(q);
  }
  out.push(...trackQuestions);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Sector tracks (JCE-229, design phase 3): the same readings, practised inside one sector.
//
// The trial runs two tracks — retail and IT, the two sectors whose registered companies and segment
// data are thick enough for five lessons of three questions (measured 2026-12-05: retail 311 released
// companies, IT 532). A track is five lessons in the design's fixed shape: meet the sector's companies
// (T1), the places where its tables take their shape (T2), one reading repeated across three companies
// (T3), comparisons inside the sector (T4), and a capstone on companies the track has not used yet
// (T5). The questions are the pools' own, filtered to the sector and bound after the main course, so
// no question is bound twice and every figure keeps its citation and period. A slot whose kind the
// sector's pool cannot fill falls to its named fallback kinds — the lesson stays three questions
// rather than shrinking, and never pads with a written question.
//
// Retail's quarterly records are thin (72 of 311 companies; 190 more hold an interim half only), so
// the retail T2 reads the year's movement through the pool's quarterly question, whose generator
// already substitutes the interim half (中間期, from the 半期報告書) where no quarter is held
// (src/lib/quarterly.ts). The lesson prose says so, so a 中間期 label in the explanation is expected,
// not a surprise.
//
// The prose states no sector fact: it teaches where to look and how to compare, in general terms.
// Every company fact a reader meets arrives inside a generated question, from the entries, with its
// source — the same rule the main course keeps.

export type SectorTrack = {
  /** The sector's industry id — also the track's route segment (/learn/track/<id>). */
  id: string;
  title: string;
  intro: string;
  lessons: MicroLesson[];
};

type TrackSpec = { id: string; title: string; intro: string; lessons: LessonSpec[] };

const RETAIL_TRACK: TrackSpec = {
  id: "retail",
  title: "小売の読み方トラック",
  intro: "小売の会社の決算だけを使って、本編の読み方を一巡するトラックです。何を売っている会社か、売上の内訳と利益率、そして中間期の数字まで——同じセクターの会社で繰り返すことで、読み方の型が定着します。問題はすべて、登録企業の印字値と事業の説明から作られています。",
  lessons: [
    {
      id: "retail-track-meet",
      title: "小売の会社と出会う",
      minutes: 5,
      body: [
        "トラックの最初は、会社と出会うところからです。事業の説明から、その会社が何を売っているかを見分け、2社の売上の大きさを比べます。",
        "同じ「小売」という分類の中でも、売っているものも大きさも会社ごとに違います。分類の名前で決めつけず、1社ずつ事業の言葉を読むのが、このトラックの出発点です。",
        "事業の説明を読むときは、まず販売の形を探します。店舗で売るのか、通信販売で売るのか、ほかの会社の店へ卸すのか。次に、扱う品目の言葉（食品、衣料、家具、医薬品など）を拾います。販売の形と品目がそろうと、その会社が何を売っているかを一文で言えるようになります。売上の大きさは、そのあとで見ます。",
        "取り違えやすいのは、店の看板と会社の名前が違う場合です。事業の説明には、会社名とは別の店名や業態名が並ぶことがあります。売上を比べるときは、どちらの会社の数字も同じ物差し（連結か単体か）で、同じ年度のものかを確かめます。物差しや年度がずれたままでは、大きさの違いを正しく読めません。",
      ],
      slots: [
        { from: "pool", kind: "describe", count: 2, fallbacks: ["revenue"] },
        { from: "pool", kind: "revenue", count: 1, fallbacks: ["describe"] },
      ],
    },
    {
      id: "retail-track-form",
      title: "内訳・利益率・中間期を見る",
      minutes: 6,
      body: [
        "小売の会社を読むときの3つの場所を確かめます。売上の内訳（いちばん大きな事業はどれか）、利益率の変化（額と割合は別のことを語ります）、そして年の途中の動きです。",
        "年の途中の動きは、四半期の数字で読むのが基本ですが、四半期の記録を持たない会社では、中間期（半期報告書の半年分の数字）で代替します。解説に「中間期」と出てきたら、それは半期の累計を前年の同じ時期と比べた数字です。比べる相手が前年の同じ時期である点は、四半期でも中間期でも同じです。",
        "読む順序は、内訳、利益率、年の途中の順です。内訳では、事業の区分が店舗の業態ごとか、地域ごとか、売る品目ごとかをまず確かめます。区分の切り方が分かれば、いちばん大きな事業が何を指しているかが読めます。利益率は、同じ区分の利益を売上で割った計算値として、前の年と並べて読みます。",
        "中間期の数字で取り違えやすいのは、半年分の累計を一年分の数字と並べてしまうことです。中間期は前年の中間期と、通期は前年の通期と比べます。季節によって売れ方が変わる品目を扱う会社では、上半期と下半期で動きが違うこともあります。解説に出る期間の名前を、比べる前に必ず確かめます。",
      ],
      slots: [
        { from: "lesson", kind: "segment-top", count: 1, fallbacks: ["segment-driver", "relation-stages"] },
        { from: "lesson", kind: "margin-shift", count: 1, fallbacks: ["relation-stages"] },
        { from: "pool", kind: "quarterly", count: 1, fallbacks: ["revenue", "segment"] },
      ],
    },
    {
      id: "retail-track-repeat",
      title: "同じ読みを3社で繰り返す：利益率の変化",
      minutes: 6,
      body: [
        "ここでは、利益率の変化の読みを、小売の3社で繰り返します。利益の額が増えても、売上がそれ以上に伸びれば利益率は下がります。額と割合を分けて読む型を、会社を替えて3回使います。",
        "同じ読みを別の会社で使うことが、定着の仕組みです。1社で分かったつもりでも、会社が変わると手が止まる場所が出てきます。その場所が、次の復習の材料になります。",
        "三社で繰り返すときは、毎回同じ手順を踏みます。まず売上の増減の向き、次に利益の増減の向き、最後に利益率の向きを確かめます。解説や事業の説明に店舗や業態の言葉が出ていたら、売上と利益の動きを読み分ける手がかりとして控えておきます。向きを三つ並べて書き出すと、額と割合がずれた場所がはっきりします。",
        "手が止まりやすいのは、利益が減ったのに利益率が上がる場合です。売上がそれ以上に減れば、割合は上がります。逆の向きも同じ理屈です。会社が替わっても、比べているのが額か割合かを声に出して確かめます。三社目で迷った場所は、一社目と二社目のどこで同じ読みをしたかを振り返る手がかりになります。",
      ],
      slots: [{ from: "lesson", kind: "margin-shift", count: 3, fallbacks: ["relation-stages", "growth-revenue"] }],
    },
    {
      id: "retail-track-compare",
      title: "小売の中で比べる",
      minutes: 6,
      body: [
        "セクターの中の比較です。いちばん大きな事業が売上に占める割合、売上の大きさ、そして利益の増減が売上の増減と利益率の変化のどちらで動いたか——3つの比べ方を、小売の会社同士で確かめます。",
        "比べるときは、同じ期の数字同士を並べ、計算値には式が付いていることを確認します。順位を付けるためではなく、会社の姿の違いを読むための比較です。",
        "小売の会社同士を比べるときは、まず内訳の区分の切り方を見比べます。一方が業態ごと、もう一方が地域ごとに区分していれば、いちばん大きな事業の割合は同じ意味を持ちません。区分の名前を並べてから割合を読み、売上の大きさは同じ年度の同じ物差しで並べます。決算期の月が違う会社同士では、比べている期間のずれも確かめます。",
        "利益の増減の分解では、売上の増減による部分と利益率の変化による部分を分けて読みます。二社の利益が同じ向きに動いていても、その理由が同じとは限りません。一方は売上が動かし、もう一方は利益率が動かしたということがあります。比べるのは額の大きさではなく、動き方の違いです。",
      ],
      slots: [
        { from: "pool", kind: "segment", count: 1, fallbacks: ["revenue"] },
        { from: "pool", kind: "revenue", count: 1, fallbacks: ["describe"] },
        { from: "pool", kind: "decompose", count: 1, fallbacks: ["segment", "revenue"] },
      ],
    },
    {
      id: "retail-track-capstone",
      title: "卒業演習：初めての会社で通して読む",
      minutes: 7,
      body: [
        "仕上げは、このトラックでまだ出会っていない小売の会社で、3つの読みを通して問います。どの事業が全体を動かしたか、投資とお金の流れはどう関係しているか、どの段が利益を動かしたか。",
        "初めての会社でも同じ順序で読めること——それがこのトラックの卒業の形です。卒業の条件は、この演習で3問中2問以上と、トラックで使った読み方の定着です。条件の進み具合はトラックのページに表示されます。",
        "初めての会社では、事業の説明で販売の形と品目を確かめてから、内訳の表に進みます。どの事業が全体を動かしたかは、事業ごとの売上の増減を並べ、全体の増減と同じ向きに動いた区分を探して読みます。次にキャッシュ・フロー計算書で投資の行を見て、店舗や設備にお金を使ったかを確かめ、最後に利益の段を上から順に見ます。",
        "取り違えやすいのは、投資の流れを、同じ年の利益への効き目として読むことです。店舗や設備への投資は、使った年の利益にすぐ表れるとは限りません。利益を動かした段を読むときは、売上総利益、営業利益、経常利益のどこで変化が生まれたかを確かめ、解説の言葉と段の数字が同じ向きを指しているかも見ます。",
      ],
      slots: [
        { from: "lesson", kind: "segment-driver", count: 1, fallbacks: ["segment-top"] },
        { from: "lesson", kind: "cf-investment", count: 1, fallbacks: ["detail-depreciation", "relation-net-assets"] },
        { from: "lesson", kind: "stage-driver", count: 1, fallbacks: ["margin-shift", "relation-stages"] },
      ],
    },
  ],
};

const IT_TRACK: TrackSpec = {
  id: "it",
  title: "IT・ソフトウェアの読み方トラック",
  intro: "IT・ソフトウェアの会社の決算だけを使って、本編の読み方を一巡するトラックです。何を売っている会社か、表の様式と物差し、売上の内訳と利益率——同じセクターの会社で繰り返すことで、読み方の型が定着します。問題はすべて、登録企業の印字値と事業の説明から作られています。",
  lessons: [
    {
      id: "it-track-meet",
      title: "IT・ソフトウェアの会社と出会う",
      minutes: 5,
      body: [
        "トラックの最初は、会社と出会うところからです。事業の説明から、その会社が何を売っているかを見分け、2社の売上の大きさを比べます。",
        "同じ「IT・ソフトウェア」という分類の中でも、売っているものも大きさも会社ごとに違います。分類の名前で決めつけず、1社ずつ事業の言葉を読むのが、このトラックの出発点です。",
        "IT・ソフトウェアの事業の説明は、売るものが目に見えにくいぶん、言葉の読み分けが要ります。自社の製品を使ってもらう対価なのか、依頼を受けて作る受託の対価なのか、人を送って作業する対価なのか。説明の中で「提供」「開発」「運用」などの言葉がどこに掛かっているかを追うと、売っているものの形が見えてきます。",
        "確認したいのは、同じ言葉が会社ごとに別のものを指すことです。「サービス」という語が、利用料を指す会社もあれば、作業の請負を指す会社もあります。言葉だけで同じ事業と決めず、説明の続きでお金をもらう相手と仕組みを確かめます。売上の大きさを比べるのは、その仕組みを読んでからです。",
      ],
      slots: [
        { from: "pool", kind: "describe", count: 2, fallbacks: ["revenue"] },
        { from: "pool", kind: "revenue", count: 1, fallbacks: ["describe"] },
      ],
    },
    {
      id: "it-track-form",
      title: "様式・内訳・利益率を見る",
      minutes: 6,
      body: [
        "表の形を読む場所を確かめます。行の名前が教える物差し（連結か単体か、どの会計基準か）、売上の内訳（いちばん大きな事業はどれか）、そして利益率の変化です。",
        "物差しが違う表同士をそのまま比べると、増減の理由を取り違えます。まず行の名前で物差しを確認し、それから内訳と割合を読む——この順序を、このセクターの会社の表で確かめます。",
        "行の名前を読むときは、表の見出しと行の言葉の両方を見ます。見出しには連結か単体かが書かれ、行の名前が「売上収益」なら国際会計基準、「売上高」なら日本の基準という手がかりになります。物差しが分かったら、内訳の区分が製品ごとか、提供の形ごとか、顧客の業種ごとかを確かめます。",
        "確認したいのは、利益の行の名前が会社ごとに違うことです。日本の基準の営業利益と、国際会計基準で印字される利益の行は、含まれるものが同じとは限りません。利益率を前の年と比べるときは、同じ会社の同じ行同士で比べ、会計基準が変わった年は、その境目をまたいで並べていないかを確かめます。",
      ],
      slots: [
        { from: "lesson", kind: "label-reading", count: 1, fallbacks: ["relation-stages"] },
        { from: "lesson", kind: "segment-top", count: 1, fallbacks: ["segment-driver", "relation-stages"] },
        { from: "lesson", kind: "margin-shift", count: 1, fallbacks: ["relation-stages"] },
      ],
    },
    {
      id: "it-track-repeat",
      title: "同じ読みを3社で繰り返す：利益率の変化",
      minutes: 6,
      body: [
        "ここでは、利益率の変化の読みを、IT・ソフトウェアの3社で繰り返します。利益の額が増えても、売上がそれ以上に伸びれば利益率は下がります。額と割合を分けて読む型を、会社を替えて3回使います。",
        "同じ読みを別の会社で使うことが、定着の仕組みです。1社で分かったつもりでも、会社が変わると手が止まる場所が出てきます。その場所が、次の復習の材料になります。",
        "IT・ソフトウェアの会社で繰り返すときは、利益率を読む前に、どの行の利益を使っているかを毎回確かめます。会社が替わると、利益の行の名前や会計基準が変わることがあるからです。行の名前を確かめたら、売上の向き、利益の向き、利益率の向きの順に読みます。手順を固定すると、会社ごとの違いだけが目に入ります。",
        "取り違えやすいのは、利益率の変化を、そのまま事業の変化と読んでしまうことです。表に並ぶ売上と利益が同じ物差しかを確かめ、内訳の区分が前の年と同じかも見ます。区分の組み替えがあった年は、前の年の数字が組み替え後の形で示されているかを、注記や解説の言葉で確かめてから比べます。",
      ],
      slots: [{ from: "lesson", kind: "margin-shift", count: 3, fallbacks: ["relation-stages", "growth-revenue"] }],
    },
    {
      id: "it-track-compare",
      title: "IT・ソフトウェアの中で比べる",
      minutes: 6,
      body: [
        "セクターの中の比較です。いちばん大きな事業が売上に占める割合、売上の大きさ、そして利益の増減が売上の増減と利益率の変化のどちらで動いたか——3つの比べ方を、同じセクターの会社同士で確かめます。",
        "比べるときは、同じ期の数字同士を並べ、計算値には式が付いていることを確認します。順位を付けるためではなく、会社の姿の違いを読むための比較です。",
        "IT・ソフトウェアの会社同士を比べるときは、表の物差しをそろえることから始めます。会計基準が違えば、売上の行も利益の行も名前と中身が変わることがあります。内訳では、区分が製品ごとか、提供の形ごとか、顧客の業種ごとかを確かめ、切り方の違う区分の割合を同じ意味のものとして並べないようにします。",
        "分解の読みで確かめたいのは、計算に使った利益の行がどれかです。売上の増減による部分と利益率の変化による部分は、同じ行の利益から計算されたものでなければ、二社の間で並べられません。式と行の名前を見てから、どちらの要因が利益を動かしたかを会社ごとに読み、その違いを会社の姿の違いとして受け取ります。",
      ],
      slots: [
        { from: "pool", kind: "segment", count: 1, fallbacks: ["revenue"] },
        { from: "pool", kind: "revenue", count: 1, fallbacks: ["describe"] },
        { from: "pool", kind: "decompose", count: 1, fallbacks: ["segment", "revenue"] },
      ],
    },
    {
      id: "it-track-capstone",
      title: "卒業演習：初めての会社で通して読む",
      minutes: 7,
      body: [
        "仕上げは、このトラックでまだ出会っていないIT・ソフトウェアの会社で、3つの読みを通して問います。どの事業が全体を動かしたか、投資とお金の流れはどう関係しているか、どの段が利益を動かしたか。",
        "初めての会社でも同じ順序で読めること——それがこのトラックの卒業の形です。卒業の条件は、この演習で3問中2問以上と、トラックで使った読み方の定着です。条件の進み具合はトラックのページに表示されます。",
        "初めての会社では、事業の説明で売っているものの形を確かめ、行の名前で物差しを確かめてから、内訳の表に進みます。どの事業が全体を動かしたかは、区分ごとの増減を全体の増減と並べて読みます。投資の行では、設備への支出のほかに、ソフトウェアのような形のない資産への支出がどの行に入っているかを見ます。",
        "最後の段で気をつけたいのは、様式によって印字される利益の段が違う点です。国際会計基準の表では、日本の基準と同じ段がすべて印字されるとは限りません。どの段が利益を動かしたかを読むときは、印字されている段だけを上から順にたどり、ない段を補って考えないようにします。三問を通して、物差しを確かめる手順を最初に置けたかを振り返ります。",
      ],
      slots: [
        { from: "lesson", kind: "segment-driver", count: 1, fallbacks: ["segment-top"] },
        { from: "lesson", kind: "cf-investment", count: 1, fallbacks: ["detail-depreciation", "relation-net-assets"] },
        { from: "lesson", kind: "stage-driver", count: 1, fallbacks: ["margin-shift", "relation-stages"] },
      ],
    },
  ],
};

const TRACK_SPECS: TrackSpec[] = [RETAIL_TRACK, IT_TRACK];

/** Every sector track id, derived from the specs — the static export's generateStaticParams reads this. */
export const SECTOR_TRACK_IDS: string[] = TRACK_SPECS.map((t) => t.id);

/** The public reading catalogue of the tracks: titles, introductions and lesson prose, never questions. */
export const SECTOR_TRACK_CATALOG: { id: string; title: string; intro: string; lessons: { id: string; title: string; minutes: number; body: string[] }[] }[] =
  TRACK_SPECS.map((track) => ({
    id: track.id,
    title: track.title,
    intro: track.intro,
    lessons: track.lessons.map((spec) => ({ id: spec.id, title: spec.title, minutes: spec.minutes, body: spec.body })),
  }));

/**
 * Bind the sector tracks to the pools, after the main course: a question the course bound is never
 * reused here, and no question serves two track lessons. Within a track, companies are not repeated
 * while the sector's pool can supply a fresh one — which is also what makes the capstone's companies
 * unseen, as the design asks. The binding is a pure function of the pools, like the course's.
 */
export function buildSectorTracks(pool: QuizQuestion[], lessonPool: LessonQuestion[], course: MicroUnit[]): SectorTrack[] {
  const used = new Set<string>();
  for (const unit of course) for (const lesson of unit.lessons) for (const q of lesson.questions) used.add(q.id);

  return TRACK_SPECS.map((track) => {
    const usedCompanies = new Set<string>();
    const lessons = track.lessons.map((spec): MicroLesson => {
      const questions: MicroQuestion[] = [];
      for (const slot of spec.slots) {
        if (slot.from === "authored") continue; // tracks practise on the sector's companies only
        let remaining = slot.count;
        const kinds = [slot.kind, ...(slot.fallbacks ?? [])];
        // Fresh companies first, then any company the pool still offers. The capstone's companies must be unseen, so there a
        // fresh company under a fallback kind comes before a seen one under the named kind (new filings can thin a kind out).
        const passes = spec === track.lessons.at(-1) ? [...kinds.map((kind) => ({ kind, freshOnly: true })), ...kinds.map((kind) => ({ kind, freshOnly: false }))] : kinds.flatMap((kind) => [{ kind, freshOnly: true }, { kind, freshOnly: false }]);
        for (const { kind, freshOnly } of passes) {
          if (remaining <= 0) break;
          const source: (QuizQuestion | LessonQuestion)[] =
            slot.from === "pool" ? pool.filter((q) => q.kind === kind && q.industry === track.id) : lessonPool.filter((q) => q.kind === kind && q.industry === track.id);
          const companyOf = (q: QuizQuestion | LessonQuestion) => (slot.from === "pool" ? (q as QuizQuestion).answer : (q as LessonQuestion).companyId);
          for (const q of source) {
            if (remaining <= 0) break;
            if (used.has(q.id)) continue;
            if (freshOnly && usedCompanies.has(companyOf(q))) continue;
            used.add(q.id);
            usedCompanies.add(companyOf(q));
            questions.push(slot.from === "pool" ? fromPool(q as QuizQuestion) : fromLesson(q as LessonQuestion));
            remaining -= 1;
          }
        }
      }
      return { id: spec.id, title: spec.title, minutes: spec.minutes, body: spec.body, guide: [], questions };
    });
    return { id: track.id, title: track.title, intro: track.intro, lessons };
  });
}
