import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-4 py-16">
      <div className="rounded-3xl glass-card p-6 md:p-10">
      <p className="eyebrow">Not Found</p>
      <h1 className="mt-4 font-serif text-3xl font-semibold">ページが見つかりませんでした。</h1>
      <p className="prose-ja mt-6 text-muted-foreground">
        お探しの企業やページは、まだ掲載されていないか、アドレスが変わった可能性があります。
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/companies" className="inline-flex min-h-11 items-center rounded-full glass-button px-5 text-sm">企業一覧へ</Link>
        <Link href="/search" className="inline-flex min-h-11 items-center rounded-full glass-button px-5 text-sm">検索する</Link>
      </div>
      </div>
    </section>
  );
}
