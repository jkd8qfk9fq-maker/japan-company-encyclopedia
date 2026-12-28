// Type guide data for /my-diagnosis, mirrored from the 企業タイプ診断 definitions
// (shindan types.json / axes.json, 2026-12-28). Wording is the diagnosis's own;
// career framing is added in my-diagnosis.tsx. No scores or rankings.
export type DiagnosisTypeGuide = {
  code: string; label: string; name: string; catchphrase: string;
  personality: string; strengths: string[]; growth: string;
  interviewQuestions: string[];
};
export const DIAGNOSIS_TYPES: Record<string, DiagnosisTypeGuide> = {
  CMFG: {"code": "CMFG", "label": "クリエイター", "name": "世界に驚きを届けるクリエイター", "catchphrase": "まだ誰も見たことのないものを、世界中の手のひらへ。", "personality": "思いついたらすぐ試作するひらめき型。人の「わあ！」という反応が何よりの原動力。", "strengths": ["発想力", "試作のスピード", "人を楽しませる演出"], "growth": "勢いで走り出すぶん、細部の詰めは仲間に頼ると力が倍になる。", "interviewQuestions": ["アイデアを形にして、人の反応を得た経験はありますか？", "思いつきで始めて失敗したとき、どう立て直しましたか？"]},
  CMFR: {"code": "CMFR", "label": "職人", "name": "街に新しさを灯す職人", "catchphrase": "身近な毎日を、ひと工夫でもっと楽しく。", "personality": "身の回りの「ちょっと不便」を見つけては作り変える改良家。地元の人の声をよく聞く。", "strengths": ["観察力", "改良のアイデア", "手を動かす行動力"], "growth": "目の前の人に集中するぶん、仕組みとして広げる視点を持つと影響が大きくなる。", "interviewQuestions": ["身の回りで改善したことを一つ教えてください。", "その改善を、もっと多くの人に広げるとしたらどうしますか？"]},
  CMBG: {"code": "CMBG", "label": "技術開拓者", "name": "未来を設計する技術開拓者", "catchphrase": "見えないところで、世界の当たり前を書き換える。", "personality": "最先端の技術に目がない探究者。表には出なくても、世界中の製品の中に自分の技術が入っていることに燃える。", "strengths": ["探究心", "論理的な設計", "長期の粘り強さ"], "growth": "技術に没頭しがちなので、使う人の顔を思い浮かべると説明力が上がる。", "interviewQuestions": ["専門的な内容を、知らない人にどう説明しますか？", "長く取り組んで成果が出なかった時期を、どう過ごしましたか？"]},
  CMBR: {"code": "CMBR", "label": "エンジニア", "name": "現場を革新するエンジニア", "catchphrase": "現場の「当たり前」を、もっと速く、もっと安全に。", "personality": "工場や工事現場に足を運び、自分の目で課題を確かめる実践派。新しい道具の導入にためらいがない。", "strengths": ["現場感覚", "課題発見", "実行力"], "growth": "自分で解決しがちなので、仕組みを人に任せると現場全体が変わる。", "interviewQuestions": ["自分の目で確かめて気づいたことはありますか？", "周りを巻き込んで仕組みを変えた経験はありますか？"]},
  CLFG: {"code": "CLFG", "label": "プロデューサー", "name": "世界をつなぐプロデューサー", "catchphrase": "良いものと、それを待つ世界中の人を出会わせる。", "personality": "流行と人の気持ちを読むのが得意な企画屋。国や文化の違いも面白がって飛び込む。", "strengths": ["企画力", "発信力", "異文化への柔軟さ"], "growth": "次々と新しい企画に移るので、一つを育て切る経験が自信になる。", "interviewQuestions": ["あなたが企画したもので、いちばん反響があったものは？", "考え方の違う人と一緒に進めた経験を教えてください。"]},
  CLFR: {"code": "CLFR", "label": "仕掛け人", "name": "街を盛り上げる仕掛け人", "catchphrase": "この街に、新しい「行きたい」をつくる。", "personality": "人を巻き込むのが上手なムードメーカー。お店やサービスで、地域ににぎわいを生み出したい。", "strengths": ["巻き込む力", "接客・コミュニケーション", "トレンド感覚"], "growth": "楽しさを優先しがちなので、数字で振り返る習慣が企画を強くする。", "interviewQuestions": ["人を巻き込むときに、意識していることは何ですか？", "盛り上がった企画を、数字で振り返るとどうでしたか？"]},
  CLBG: {"code": "CLBG", "label": "交渉人", "name": "国境を越える交渉人", "catchphrase": "世界のどこかの「必要」と「供給」を、一本の線で結ぶ。", "personality": "大きな取引を動かすことに燃える行動派。語学と人脈を武器に、国をまたいで話をまとめる。", "strengths": ["交渉力", "情報収集力", "決断の速さ"], "growth": "スケールの大きさを追うぶん、細かな実務を支える仲間への感謝が信頼を生む。", "interviewQuestions": ["意見が対立したとき、どうやって合意をつくりましたか？", "海外や異文化の人と関わった経験はありますか？"]},
  CLBR: {"code": "CLBR", "label": "参謀", "name": "地域の挑戦を支える参謀", "catchphrase": "挑戦する会社の、いちばん近くの味方でいたい。", "personality": "会社や人の課題を聞き出し、解決策を組み立てる相談役。新しい手法の提案が好き。", "strengths": ["傾聴力", "提案力", "スピード感"], "growth": "提案が先走ることがあるので、相手の決めるペースに合わせると成果が長続きする。", "interviewQuestions": ["人から相談されやすいのは、なぜだと思いますか？", "提案が受け入れられなかったとき、どうしましたか？"]},
  SMFG: {"code": "SMFG", "label": "名匠", "name": "品質で信頼を築く名匠", "catchphrase": "何年使っても「やっぱりこれ」と言われるものを。", "personality": "一つの製品を磨き続けるこだわり派。世界中の人が安心して手に取れる品質を守り抜く。", "strengths": ["品質へのこだわり", "継続力", "細部への注意"], "growth": "完璧を求めすぎることがあるので、早めに人に見せると改善が速くなる。", "interviewQuestions": ["あなたが妥協しないこだわりは何ですか？", "完璧を目指して時間が足りなくなったとき、どう判断しましたか？"]},
  SMFR: {"code": "SMFR", "label": "ものづくり職人", "name": "暮らしを守るものづくり職人", "catchphrase": "毎日の食卓と暮らしに、変わらないおいしさと安心を。", "personality": "身近な人の毎日を支えたい、まじめで温かい人。決められた手順をきちんと守れる。", "strengths": ["誠実さ", "丁寧な仕事", "安全への意識"], "growth": "慎重さゆえに意見を控えがち。気づいた改善点を口にすると現場が良くなる。", "interviewQuestions": ["続けてきたことで、周りから信頼された経験はありますか？", "手順の中で、改善できると気づいたことはありますか？"]},
  SMBG: {"code": "SMBG", "label": "匠", "name": "世界の土台を支える匠", "catchphrase": "世界中のものづくりは、この素材から始まる。", "personality": "素材や部品のように、あらゆる産業の土台になるものを黙々と作り続ける職人肌。", "strengths": ["専門性", "忍耐力", "責任感"], "growth": "寡黙になりがちなので、自分の仕事の価値を言葉にすると周りの理解が深まる。", "interviewQuestions": ["裏方として支えた経験を教えてください。", "自分の仕事の価値を、どう周りに伝えていますか？"]},
  SMBR: {"code": "SMBR", "label": "守り手", "name": "社会インフラの守り手", "catchphrase": "明日も同じように電気がつき、道が通れるように。", "personality": "インフラや建物を確実につくり、守ることに誇りを持つ。チームで動く大きな現場が得意。", "strengths": ["計画力", "チームワーク", "安全管理"], "growth": "前例を重んじるぶん、新しい技術を取り入れる姿勢が現場を強くする。", "interviewQuestions": ["チームで計画どおりに進めるために、何をしましたか？", "予定外のトラブルが起きたとき、どう対応しましたか？"]},
  SLFG: {"code": "SLFG", "label": "ホスト", "name": "世界の旅を支えるホスト", "catchphrase": "どこの国から来た人にも、変わらない安心を。", "personality": "おもてなしの心を持つ気配り上手。決められた基準を守りながら、世界中のお客さまを迎える。", "strengths": ["ホスピタリティ", "語学への意欲", "落ち着き"], "growth": "相手に合わせすぎることがあるので、自分の提案を出すと評価が上がる。", "interviewQuestions": ["相手の期待を超えた対応をした経験はありますか？", "あなた自身の提案で、サービスを良くしたことはありますか？"]},
  SLFR: {"code": "SLFR", "label": "コンシェルジュ", "name": "街の毎日を支えるコンシェルジュ", "catchphrase": "いつもの場所で、いつもの安心を届けたい。", "personality": "地域の人の顔と名前を覚えている、頼れる身近な存在。長く続く関係を大切にする。", "strengths": ["親しみやすさ", "信頼関係づくり", "きめ細かさ"], "growth": "変化を避けがちなので、新しいサービスを試す一歩が地域の役に立つ。", "interviewQuestions": ["長く続く人間関係を築くために、大切にしていることは？", "新しいやり方を取り入れた経験はありますか？"]},
  SLBG: {"code": "SLBG", "label": "コーディネーター", "name": "世界の流れを整えるコーディネーター", "catchphrase": "モノもお金も、世界中を予定どおりに届ける。", "personality": "複雑な段取りを正確に組み立てる調整役。海外の拠点ともそつなく連携する。", "strengths": ["段取り力", "正確さ", "調整力"], "growth": "完璧な計画にこだわりすぎず、想定外を楽しむ余裕を持つと強くなる。", "interviewQuestions": ["複数のことを同時に進めるとき、どう管理していますか？", "計画が崩れたとき、どう立て直しましたか？"]},
  SLBR: {"code": "SLBR", "label": "守護者", "name": "地域経済の守護者", "catchphrase": "地域の会社と暮らしを、お金と信頼で支える。", "personality": "堅実で、約束を必ず守る人。地域の会社や家庭を長い目で支えることにやりがいを感じる。", "strengths": ["信頼性", "堅実な判断", "長期的な視点"], "growth": "慎重さが強みだが、ときには新しい仕組みに挑戦すると支え方が広がる。", "interviewQuestions": ["人から任されて、責任を持ってやり遂げたことは？", "新しいことに挑戦したくなったのは、どんなときですか？"]},
};

export type DiagnosisAxis = {
  id: string; name: string; question: string;
  positive: { letter: string; name: string; description: string };
  negative: { letter: string; name: string; description: string };
};
export const DIAGNOSIS_AXES: DiagnosisAxis[] = [
  {"id": "drive", "name": "動き方", "question": "変化に飛び込むか、積み上げを守るか", "positive": {"letter": "C", "name": "挑戦", "description": "新しい市場や手法に早く踏み出し、変化を成長の機会にする"}, "negative": {"letter": "S", "name": "安定", "description": "築いてきた仕組みと信頼を守り、着実に積み上げる"}},
  {"id": "role", "name": "価値の生み方", "question": "モノを生み出すか、人やモノをつなぐか", "positive": {"letter": "M", "name": "つくる", "description": "製品・設備・技術そのものを生み出して価値にする"}, "negative": {"letter": "L", "name": "つなぐ", "description": "サービス・流通・金融で、人や会社のあいだをつなぎ価値にする"}},
  {"id": "audience", "name": "届ける相手", "question": "人に直接届けるか、社会や産業を裏から支えるか", "positive": {"letter": "F", "name": "表舞台", "description": "消費者や利用者に直接届き、日常の中で目に触れる"}, "negative": {"letter": "B", "name": "縁の下", "description": "企業・産業・社会の基盤を支え、プロに頼られる"}},
  {"id": "stage", "name": "活躍の舞台", "question": "世界を相手にするか、地域に根を張るか", "positive": {"letter": "G", "name": "世界", "description": "海外の市場や拠点と関わり、国境を越えて価値を届ける"}, "negative": {"letter": "R", "name": "地域", "description": "国内や身近な地域に根を張り、暮らしと社会を支える"}},
];
