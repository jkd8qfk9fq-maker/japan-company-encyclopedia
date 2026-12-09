"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useLocalStore } from "@/hooks/use-local-store";
import { pushFavoritesIfEntitled, reconcileFavorites, type AccountFavorites } from "@/lib/account-favorites";
import { refreshAccount, useAccount } from "@/lib/plan";
import { favoritesStore, toggleFavorite } from "@/lib/storage/stores";
import { T } from "@/components/i18n/t";

/**
 * マイ企業図鑑 (JCE-174): the followed companies, on the マイページ — each one a link to its page,
 * each one removable here. The list is the browser's store, as everywhere on the site; what the
 * account adds is the meeting point. A reader signed in with an active plan reconciles with the
 * account's list when this section opens (the union of JCE-065, so a first sign-in on a device
 * brings what that device already held), and removals here travel the same way follows do. A
 * reader without a plan keeps the list in this browser and is told, once, that carrying it across
 * devices is a premium feature. Company names resolve through the search index, the same light
 * id-and-title list the header's search reads.
 */

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type CompanyName = { id: string; name: string };

let namesRequest: Promise<Map<string, string>> | null = null;
function loadNames(): Promise<Map<string, string>> {
  namesRequest ??= fetch(`${BASE_PATH}/search-index.json`)
    .then(async (r) => {
      const entries = (r.ok ? await r.json() : []) as { kind?: string; id?: string; title?: string }[];
      const map = new Map<string, string>();
      for (const entry of entries) {
        if (entry.kind === "company" && typeof entry.id === "string" && typeof entry.title === "string") map.set(entry.id, entry.title);
      }
      return map;
    })
    .catch(() => {
      namesRequest = null;
      return new Map<string, string>();
    });
  return namesRequest;
}

type SyncState = "waiting" | AccountFavorites["status"];

export function MyCollection() {
  const favorites = useLocalStore(favoritesStore);
  const account = useAccount();
  const [names, setNames] = useState<Map<string, string> | null>(null);
  const [sync, setSync] = useState<SyncState>("waiting");
  const reconciledFor = useRef<string | null>(null);

  useEffect(() => {
    void loadNames().then(setNames);
    if (!account) void refreshAccount();
  }, [account]);

  useEffect(() => {
    const email = account?.email;
    if (!email || reconciledFor.current === email) return;
    reconciledFor.current = email;
    reconcileFavorites().then(
      (result) => setSync(result.status),
      () => setSync("error"),
    );
  }, [account?.email]);

  // Ids that no longer resolve (a removed entry, a tampered value) are skipped once the index has
  // actually arrived; while it is loading — or if it could not be fetched — the id itself stands in.
  const items: CompanyName[] = favorites
    .map((id) => ({ id, name: names?.get(id) ?? id }))
    .filter((company) => (names === null || names.size === 0 ? true : names.has(company.id)));

  const remove = (companyId: string) => {
    toggleFavorite(companyId);
    void pushFavoritesIfEntitled();
  };

  return (
    <section aria-labelledby="my-collection" className="mt-12">
      <h2 id="my-collection" className="font-serif text-xl font-semibold">
        <T m={{ ja: "マイ企業図鑑", en: "My company collection" }} />
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "フォロー（保存）した企業の一覧です。企業ページの「フォロー」から増やせます。", en: "The companies you follow (save). Add more from the Follow button on any company page." }} />
      </p>
      {/* JCE-203 (解決案6): the loop back is already automatic — a followed company's new filing,
          once read into the site, is what the prediction panel on its page checks a left
          prediction against. This line only says so, here where the followed companies stand. */}
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "フォローした会社の新しい決算がこのサイトに載れば、その会社のページで、置いておいた予測の答え合わせが見られます。新しい決算は", en: "When a followed company's new filing is read into this site, that company's page shows the answer check for any prediction you left there. New filings line up in " }} />{" "}
        <Link href="/notifications" className="underline underline-offset-4">
          <T m={{ ja: "お知らせ", en: "Notifications" }} />
        </Link>
        <T m={{ ja: "に並びます。", en: "." }} />
      </p>

      {account?.email && sync === "ok" && (
        <p role="status" className="mt-3 text-sm leading-6">
          <T m={{ ja: "この端末の保存は、アカウントと同期されています。別の端末でも、同じメールアドレスでログインすれば同じ一覧が使えます。", en: "This device's list is synced with your account. Sign in with the same address on another device and the same list is there." }} />
        </p>
      )}
      {account?.email && sync === "plan" && (
        <p className="mt-3 max-w-2xl text-sm leading-6">
          <T m={{ ja: "いまの保存はこの端末の中だけにあります。端末をまたいだ一括管理は、プレミアムの機能です。", en: "Your list currently lives only in this device. Carrying it across devices is a Premium feature." }} />{" "}
          <Link href="/premium" className="underline underline-offset-4">
            <T m={{ ja: "プレミアムで開くものを見る", en: "See what Premium opens" }} />
          </Link>
        </p>
      )}
      {!account?.email && account !== null && (
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "いまの保存はこの端末の中だけにあります。プレミアムに申し込んだ方が上のアカウントでログインすると、保存した企業を端末をまたいで一括管理できます。", en: "Your list currently lives only in this device. Subscribers who sign in above can manage their saved companies across devices in one place." }} />
        </p>
      )}
      {account?.email && sync === "error" && (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "アカウントとの同期を確認できませんでした。この端末の保存はそのまま使えます。", en: "Could not confirm the sync with your account. This device's list keeps working as it is." }} />
        </p>
      )}

      {items.length === 0 ? (
        <p className="mt-5 text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "まだ保存した企業がありません。気になる企業のページで「フォロー」を押すと、ここに並びます。", en: "No saved companies yet. Press Follow on a company page and it will line up here." }} />
        </p>
      ) : (
        <ul className="mt-5 grid gap-2">
          {items.map((company) => (
            <li key={company.id} className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2">
              <Link href={`/companies/${company.id}`} className="min-h-11 min-w-0 flex-1 content-center text-sm font-medium hover:underline hover:underline-offset-4">
                {company.name}
              </Link>
              <button
                type="button"
                onClick={() => remove(company.id)}
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
                <T m={{ ja: "保存を解除", en: "Remove" }} />
                <span className="sr-only">：{company.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
