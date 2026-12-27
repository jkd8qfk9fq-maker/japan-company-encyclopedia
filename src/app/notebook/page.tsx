import type { Metadata } from "next";
import { T } from "@/components/i18n/t";
import { NotebookTool } from "@/components/notebook/notebook-tool";

export const metadata: Metadata = {
  title: "分析ノート",
  description: "自分で選んだ会社を並べ、見たい数値と自分の計算式で比べ、仮説と根拠を書き留められます。",
  alternates: { canonical: "/notebook" },
  robots: { index: false, follow: true },
};

/** 分析ノート (JCE-395): static page; the table is computed in the browser from /screening.json and kept there. */
export default function NotebookPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <h1 className="font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "分析ノート", en: "Analysis notebook" }} /></h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "会社を自分で選んで並べ、見たい数値と自分の計算式で比べ、考えたことを書き留める場所です。ノートはこの端末の中に保存し、共有しない限り公開されません。", en: "Line up the companies you choose, compare them by the figures and formulas you want, and write down what you think. Notebooks are kept on this device and stay private unless you share one." }} /></p>
      <div className="mt-8"><NotebookTool /></div>
    </div>
  );
}
