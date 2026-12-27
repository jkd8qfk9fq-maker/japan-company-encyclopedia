"use client";

// Client Components: they read the signed-in state and move the reader's own notebooks (JCE-445).

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import { useLocalStore } from "@/hooks/use-local-store";
import {
  clearAccountNotebooks, fetchShares, shareHash, shareNotebook, switchOff, switchOn, syncNotebooks, syncOn, unsent, unshareNotebook,
  type Share, type SyncResult,
} from "@/lib/account-notebooks";
import type { Notebook } from "@/lib/notebook";
import { refreshAccount, useAccount } from "@/lib/plan";
import { notebooksStore, notebookSyncStore } from "@/lib/storage/stores";

const pill = "inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm hover:border-foreground disabled:opacity-50";
const main = "min-h-11 rounded-full bg-navy px-5 text-sm font-medium text-white disabled:opacity-50";
/** Long enough that a sentence is one request, short enough that closing the page soon after rarely leaves it behind. */
const PAUSE = 8000;

function useStanding() {
  const account = useAccount();
  // The clock is read once, on arrival: a plan that ends while the page is open is refused by the Worker anyway.
  const [now] = useState(() => Date.now());
  useEffect(() => { if (!account) void refreshAccount(); }, [account]);
  return { email: account?.email ?? null, active: !!account?.email && !!account.plan && account.plan.paidUntil > now };
}

/** アカウントへの保存: off until the reader presses the button that says what will be kept. */
export function AccountSave() {
  const { t } = useEnglish();
  const { email, active } = useStanding();
  const books = useLocalStore(notebooksStore);
  const sync = useLocalStore(notebookSyncStore);
  const on = syncOn(sync, email);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [busy, setBusy] = useState(false);
  const waiting = on && unsent(books, sync);

  const run = useCallback(async () => {
    setBusy(true);
    const r = await syncNotebooks((name) => `${(name || t("名前のないノート", "Untitled notebook")).slice(0, 40)}${t("（この端末の版）", " (this device)")}`);
    setResult((old) => ({ state: r.state, copies: r.copies + (old?.copies ?? 0) }));
    setBusy(false);
  }, [t]);

  const latest = useRef(run);
  useEffect(() => { latest.current = run; }, [run]);
  // On arrival and whenever the reader comes back to the tab: another device may have written since.
  useEffect(() => {
    if (!on) return;
    const pull = () => { if (document.visibilityState === "visible") void latest.current(); };
    const first = window.setTimeout(pull, 0);
    document.addEventListener("visibilitychange", pull);
    return () => { window.clearTimeout(first); document.removeEventListener("visibilitychange", pull); };
  }, [on]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => void latest.current(), PAUSE);
    return () => window.clearTimeout(timer);
  }, [waiting, books]);

  const clear = async () => {
    if (!window.confirm(t("アカウントに保存したノートと、共有しているリンクをすべて消します。この端末のノートは残ります。", "This removes every notebook kept on your account and every shared link. The notebooks on this device stay."))) return;
    setBusy(true);
    const ok = await clearAccountNotebooks();
    setResult(ok ? null : { state: "error", copies: 0 });
    setBusy(false);
  };

  const status = busy ? t("アカウントと合わせています…", "Syncing with your account…")
    : result?.state === "plan" ? t("プランの期間が終わっているため、新しい変更はこの端末だけに保存しています。アカウントのノートは引き続き読めます。", "Your plan has ended, so new changes stay on this device. Notebooks already on the account can still be read.")
    : result?.state === "signed-out" ? t("ログインの期限が切れています。変更はこの端末に保存しています。", "Your sign-in has expired. Changes are kept on this device.")
    : result?.state === "full" ? t("アカウントに置けるノートの上限（50冊）に達しています。使わないノートを消してください。", "Your account holds its limit of 50 notebooks. Please delete some you no longer use.")
    : result?.state === "storage" ? t("この端末の保存領域がいっぱいで、アカウントのノートを取り込めませんでした。", "This device is out of storage, so the account’s notebooks could not be brought in.")
    : result?.state === "error" ? t("アカウントに保存できませんでした。変更はこの端末に残っています。", "It could not be saved to your account. Your changes are kept on this device.")
    : waiting ? t("この端末に保存しました。まもなくアカウントにも保存します。", "Saved on this device; your account follows shortly.")
    : t("アカウントに保存しました。同じメールアドレスでログインすれば、別の端末でも続きから使えます。", "Saved to your account. Sign in with the same address to continue on another device.");

  return (
    <section aria-label={t("ノートの保存先", "Where notebooks are kept")} className="rounded-xl border border-border px-4 py-3 text-sm leading-6 print:hidden">
      {on ? (
        <>
          <p role="status">{status}</p>
          {(result?.copies ?? 0) > 0 && <p>{t("ほかの端末でも同じノートが書き換えられていたため、この端末の内容を「（この端末の版）」として別に残しました。", "The same notebook had also been changed on another device, so this device’s version was kept separately as “(this device)”.")}</p>}
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">{t("アカウントへの保存を変える", "Change saving to the account")}<ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" /></summary>
            <div className="flex flex-wrap gap-2 pb-2">
              <button type="button" disabled={busy} onClick={() => void run()} className={pill}>{t("いま保存する", "Save now")}</button>
              <button type="button" disabled={busy} onClick={() => { switchOff(); setResult(null); }} className={pill}>{t("この端末では保存をやめる", "Stop on this device")}</button>
              <button type="button" disabled={busy} onClick={() => void clear()} className={pill}>{t("アカウントの控えと共有を消す", "Remove copies and shares from the account")}</button>
            </div>
          </details>
        </>
      ) : (
        <>
          <p>{t("ノートはこの端末だけに保存しています。", "Notebooks are kept on this device only.")}{result?.state === "emptied" && t("アカウントに控えがなくなっていたため、アカウントへの保存を止めました。この端末のノートはそのまま残っています。", " The account no longer holds any copy, so saving to it was stopped. The notebooks on this device are untouched.")}</p>
          {active ? (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 font-medium">{t("アカウントにも保存して、別の端末で続きを使う", "Keep them on your account too, and continue on other devices")}<ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" /></summary>
              <p className="max-w-2xl pb-3 text-muted-foreground">{t("会社のリスト・計算式・メモ・保存した資料を、アカウントに保存します。見られるのは本人だけで、共有しない限り公開されません。いつでもやめて、控えを消せます。", "Your company lists, formulas, notes and saved materials will be stored with your account. Only you can see them unless you share one. You can stop and remove the copies at any time.")}</p>
              <button type="button" onClick={() => { if (!switchOn()) setResult({ state: "storage", copies: 0 }); }} className={`${main} mb-2`}>{t("アカウントに保存する", "Save to my account")}</button>
            </details>
          ) : (
            <>
            <p className="text-muted-foreground">
              {email
                ? t("プレミアムでは、ノートをアカウントに保存して別の端末で続きを使えます。リンクでの共有もできます。", "With Premium, notebooks are kept on your account, continue on other devices, and can be shared by link.")
                : t("プレミアムに申し込んだ方は、ログインするとノートをアカウントに保存し、別の端末で続きを使えます。", "Premium readers can sign in to keep notebooks on their account and continue on other devices.")}
            </p>
            <p className="flex flex-wrap gap-x-5 text-muted-foreground">
              <Link href="/premium" className="inline-flex min-h-11 items-center underline underline-offset-4">{t("プレミアムを見る", "See Premium")}</Link>
              {!email && <Link href="/account" className="inline-flex min-h-11 items-center underline underline-offset-4">{t("ログインする", "Sign in")}</Link>}
            </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** 共有: one notebook at a time, private until the reader has read what will be visible and agreed to it. */
export function ShareBox({ book, shares, setShares }: { book: Notebook; shares: Share[]; setShares: (shares: Share[]) => void }) {
  const { t } = useEnglish();
  const { email, active } = useStanding();
  const [whole, setWhole] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const share = shares.find((s) => s.notebookId === book.id);

  if (!email || (!active && !share)) return null;
  const link = share && `${window.location.origin}/notebook/${shareHash(share.token)}`;
  const failed = t("うまくいきませんでした。時間をおいて、もう一度お試しください。", "That did not work. Please try again after a while.");

  const publish = async () => {
    setBusy(true);
    const r = await shareNotebook(book, whole);
    if (typeof r === "string") setSaid(r === "plan" ? t("共有にはプレミアムが必要です。", "Sharing needs Premium.") : r === "signed-out" ? t("ログインの期限が切れています。もう一度ログインしてください。", "Your sign-in has expired. Please sign in again.") : failed);
    else { setShares(r.shares); setSaid(t("共有を始めました。リンクをコピーして、見せたい人に送れます。", "Shared. Copy the link and send it to whoever should see it.")); }
    setAgreed(false);
    setBusy(false);
  };
  const stop = async () => {
    setBusy(true);
    const left = await unshareNotebook(book.id);
    if (left) setShares(left);
    setSaid(left ? t("共有をやめました。リンクを開いても、もう表示されません。", "Sharing has stopped. The link no longer opens the notebook.") : failed);
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link!); setSaid(t("リンクをコピーしました。", "Link copied.")); }
    catch { setSaid(t("コピーできませんでした。上のリンクを選んでコピーしてください。", "It could not be copied. Please select the link above.")); }
  };

  return (
    <section className="rounded-xl border border-border p-4 text-sm leading-6 print:hidden">
      <h2 className="font-serif text-lg font-semibold">{t("このノートを共有する", "Share this notebook")}</h2>
      {share ? (
        <>
          <p className="mt-1">{t(`共有中です（${share.consentAt.slice(0, 10)}時点の写し・${share.whole ? "メモと資料を含む" : "表だけ"}）。このあとの変更は、下の「共有する内容を更新」を押すまで公開されません。`, `Shared: a copy from ${share.consentAt.slice(0, 10)}, ${share.whole ? "with notes and materials" : "table only"}. Later changes stay private until you update it below.`)}</p>
          <p className="mt-2 rounded-md bg-muted px-3 py-2 text-xs break-all select-all">{link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy()} className={main}>{t("リンクをコピー", "Copy the link")}</button>
            <button type="button" disabled={busy} onClick={() => void stop()} className={pill}>{t("共有をやめる", "Stop sharing")}</button>
          </div>
        </>
      ) : (
        <p className="mt-1">{t("いまは非公開です。共有すると、その時点の写しをリンクで見せられます。", "This notebook is private. Sharing shows a copy as it is now to anyone with the link.")}</p>
      )}
      {active && (
        <details className="group mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 font-medium">{share ? t("共有する内容を更新", "Update what is shared") : t("共有の準備をする", "Prepare to share")}<ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" /></summary>
          <fieldset className="mt-1">
            <legend className="text-xs text-muted-foreground">{t("見せる範囲", "What to show")}</legend>
            {([[false, t("表だけ（ノートの名前・会社・数値・計算式）", "Table only (notebook name, companies, figures, formulas)")], [true, t(`メモと保存した資料も含める（資料${book.clips.length}件）`, `Notes and saved materials too (${book.clips.length} items)`)]] as const).map(([value, text]) => (
              <label key={String(value)} className="flex min-h-11 items-center gap-3"><input type="radio" name="share-range" checked={whole === value} onChange={() => { setWhole(value); setAgreed(false); }} className="size-4 shrink-0" /><span>{text}</span></label>
            ))}
          </fieldset>
          <label className="mt-1 flex min-h-11 items-start gap-3 py-2"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 size-4 shrink-0" /><span>{t("選んだ範囲を、リンクを知っている人なら誰でも見られるようになることに同意します。名前やメールアドレスは表示されません。", "I agree that anyone with the link can see what I chose above. My name and e-mail address are not shown.")}</span></label>
          <button type="button" disabled={!agreed || busy} onClick={() => void publish()} className={`${main} mt-1`}>{share ? t("この内容に更新する", "Update to this version") : t("同意して共有する", "Agree and share")}</button>
        </details>
      )}
      <p role="status" className="mt-2 text-xs text-muted-foreground">{said}</p>
    </section>
  );
}

/** The shares of a signed-in reader, asked once: the notebook's screen and its delete button both need them. */
export function useShares(): [Share[], (shares: Share[]) => void] {
  const email = useAccount()?.email;
  const [shares, setShares] = useState<Share[]>([]);
  useEffect(() => { if (email) void fetchShares().then((s) => { if (s) setShares(s); }); }, [email]);
  return [shares, setShares];
}
