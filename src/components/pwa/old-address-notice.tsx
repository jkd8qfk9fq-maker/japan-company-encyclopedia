"use client";

// A Client Component: only the browser knows which address the page was opened at, and whether it is a home-screen app.
import { useEffect, useState } from "react";
import { T } from "@/components/i18n/t";
import { isOldAddress, newAddress } from "@/lib/old-address";
import { accountStore, favoritesStore, followedIndustriesStore, planStore, savedScreeningsStore } from "@/lib/storage/stores";
import { isInstalled } from "@/lib/push";

/**
 * At the old address (JCE-426) a browser with nothing saved simply moves to the new one. A home-screen app cannot be
 * moved, and lists saved at one address are not visible at another, so those readers are told what to do instead.
 */
export function OldAddressNotice() {
  const [notice, setNotice] = useState<{ href: string; app: boolean } | null>(null);
  useEffect(() => {
    if (!isOldAddress(window.location.hostname)) return;
    const href = newAddress(window.location);
    const saved = favoritesStore.get().length + followedIndustriesStore.get().length + savedScreeningsStore.get().length > 0 || planStore.get() !== null || accountStore.get() !== null;
    const app = isInstalled();
    if (!app && !saved) window.location.replace(href);
    else queueMicrotask(() => setNotice({ href, app }));
  }, []);
  if (!notice) return null;
  return (
    <div role="status" className="mx-3 mt-2 rounded-3xl glass-card px-5 py-3 text-sm leading-6 [--glass-tint:var(--accent)]">
      <p className="font-medium"><T m={{ ja: "このサイトのアドレスが変わりました", en: "This site has a new address" }} /></p>
      <p className="mt-1">
        {notice.app ? (
          <T m={{ ja: "このアプリは古いアドレスのままなので、有報の検索などが動きません。Safari などのブラウザで kigyo-hyakka.com を開き、共有ボタンから「ホーム画面に追加」をして、古いアイコンを消してください。保存した企業とログインは、新しいアプリには移りません。", en: "This app still uses the old address, so the filing search and some other features do not work. Open kigyo-hyakka.com in a browser such as Safari, choose Add to Home Screen from the share button, and delete the old icon. Saved companies and your sign-in do not move to the new app." }} />
        ) : (
          <T m={{ ja: "古いアドレスでは、有報の検索などが動きません。保存した企業は、設定の「別の端末で引き継ぐ」で新しいアドレスへ移せます。", en: "The filing search and some other features do not work at the old address. You can move saved companies to the new one with Move to another device in Settings." }} />
        )}
      </p>
      <p className="mt-1 flex flex-wrap gap-x-5">
        <a href={notice.href} className="link-ink inline-flex min-h-11 items-center"><T m={{ ja: "新しいアドレスで開く", en: "Open at the new address" }} /></a>
        {!notice.app && <a href="/settings/" className="link-ink inline-flex min-h-11 items-center"><T m={{ ja: "設定を開く", en: "Open Settings" }} /></a>}
      </p>
    </div>
  );
}
