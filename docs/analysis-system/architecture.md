# 全体の構成

**いまの「静的サイト＋ビルド時の計算＋Gitが正本」を保ち、その上に足す。** 新しいサーバーや分析DBは作らない。同じ commit からは必ず同じ結果が
出るので、再現性の要件をそのまま満たすためである。

```
取得（scripts/indicators, scripts/research）
  → 検証（書けなければ前の値のまま）
  → JSON（src/data）…… 正本。変更は全部 Git に残る
  → 計算（src/lib、ビルド時）…… 指標・分解・感応度
  → 分析ファイル（/analysis-data/{区分}.json）…… 画面と印刷が同じものを読む
  → 画面：企業ページ・分析レポート／印刷：同じページ
```

| 部品 | 置き場所 | 新規か |
|---|---|---|
| 経済指標の取得 | `scripts/indicators/` | 拡張 |
| 系列の台帳 | `src/data/indicators/catalog.json` | 新規 |
| 業界↔指標の対応 | `src/data/industry-indicators.json` | 項目を足す |
| 財務指標 | `src/lib/statement-metrics.ts` | 拡張（作り直さない） |
| 感応度 | `src/lib/company-sensitivity.ts`（計算は `series-math.ts` を使う） | 新規 |
| 試算（DCF） | `src/lib/scenario.ts`＋画面の部品。読者の端末だけで動く | 新規 |
| レポート | `src/components/company/company-report.tsx` | 章を足す |

## 守ること

- 計算は1か所。画面・印刷・CSVで別に計算しない。
- 読者が入れた仮定は送信しない（不変条件7の保存先だけを使う）。
- 無料と有料の境界は変えない。新しい章は、いまの分析レポートと同じ扱いにする。
- 1つの系列・1社の失敗で、他を止めない（JCE-448）。
