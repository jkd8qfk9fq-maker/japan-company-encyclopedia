# 特集・記事の写真の出典

## Pexels

Pexels（https://www.pexels.com）の写真で、Pexels License のもとで使っている（クレジット表記は不要）。
取得日 2026-12-09（`feature-human-capital-disclosure.jpg` のみ2026-12-17取得）。`images.pexels.com` から 1600×640 に切り出した。リポジトリのpush経路がUTF-8テキストのみのため、JPEGは `data/` 配下のbase64テキストモジュールとして持ち、ビルド時に `/magazine-images/<名前>.jpg` として書き出す（JCE-167の前例、JCE-263）。下表のファイル名はその名前。

特集・記事ごとに違う写真を使う（2026-12-09 指示）。同じ写真を複数の特集・記事で使い回さない。
特集は固定の割り当て、週次・月次の記事は `article-pool-*` から記事IDで決定的に選ぶ。
割り当ては `index.ts`、使い回しがないことは `tests/magazine-images.test.ts` が守る。

| ファイル | 割り当て | 写真 |
|---|---|---|
| `feature-average-salary-by-industry.jpg` | 特集 | https://www.pexels.com/photo/7433933/ |
| `feature-salary-and-tenure-by-industry.jpg` | 特集 | https://www.pexels.com/photo/7652046/ |
| `feature-average-tenure-by-industry.jpg` | 特集 | https://www.pexels.com/photo/4872018/ |
| `feature-employees-by-industry.jpg` | 特集 | https://www.pexels.com/photo/4483860/ |
| `feature-employee-scale-distribution.jpg` | 特集 | https://www.pexels.com/photo/4481328/ |
| `feature-five-year-employee-growth.jpg` | 特集 | https://www.pexels.com/photo/7654411/ |
| `feature-five-year-revenue-growth.jpg` | 特集 | https://www.pexels.com/photo/30670627/ |
| `feature-revenue-scale-distribution.jpg` | 特集 | https://www.pexels.com/photo/6863833/ |
| `feature-industry-company-counts.jpg` | 特集 | https://www.pexels.com/photo/4382241/ |
| `feature-headquarters-concentration.jpg` | 特集 | https://www.pexels.com/photo/31416353/ |
| `feature-founding-decades.jpg` | 特集 | https://www.pexels.com/photo/96414/ |
| `feature-overseas-sales-geography.jpg` | 特集 | https://www.pexels.com/photo/1554646/ |
| `feature-segment-concentration.jpg` | 特集 | https://www.pexels.com/photo/19492667/ |
| `feature-revenue-per-employee-by-industry.jpg` | 特集 | https://www.pexels.com/photo/16045333/ |
| `feature-capital-investment-and-depreciation.jpg` | 特集 | https://www.pexels.com/photo/6525848/ |
| `feature-research-and-development-intensity.jpg` | 特集 | https://www.pexels.com/photo/4031688/ |
| `feature-equity-ratio-by-industry.jpg` | 特集 | https://www.pexels.com/photo/8296970/ |
| `feature-net-margin-and-loss-making.jpg` | 特集 | https://www.pexels.com/photo/7580861/ |
| `feature-how-many-companies-pay-dividends.jpg` | 特集 | https://www.pexels.com/photo/8296974/ |
| `feature-human-capital-disclosure.jpg` | 特集 | https://www.pexels.com/photo/8550655/ |
| `feature-working-conditions.jpg` | 特集 | https://www.pexels.com/photo/8250826/ |
| `features-hero.jpg` | 特集一覧のヘッダー帯 | https://www.pexels.com/photo/7651922/ |
| `article-pool-01.jpg` | 記事プール | https://www.pexels.com/photo/7580827/ |
| `article-pool-02.jpg` | 記事プール | https://www.pexels.com/photo/8297487/ |
| `article-pool-03.jpg` | 記事プール | https://www.pexels.com/photo/7163390/ |
| `article-pool-04.jpg` | 記事プール | https://www.pexels.com/photo/7438100/ |
| `article-pool-05.jpg` | 記事プール | https://www.pexels.com/photo/5673519/ |
| `article-pool-06.jpg` | 記事プール | https://www.pexels.com/photo/15030654/ |
| `article-pool-07.jpg` | 記事プール | https://www.pexels.com/photo/3075996/ |
| `article-pool-08.jpg` | 記事プール | https://www.pexels.com/photo/13766343/ |
| `article-pool-09.jpg` | 記事プール | https://www.pexels.com/photo/32459956/ |
| `article-pool-10.jpg` | 記事プール | https://www.pexels.com/photo/18848593/ |
| `article-pool-11.jpg` | 記事プール | https://www.pexels.com/photo/4487449/ |
| `article-pool-12.jpg` | 記事プール | https://www.pexels.com/photo/4483773/ |
