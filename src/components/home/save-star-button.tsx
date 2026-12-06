"use client";

import { Star } from "lucide-react";
import { useLocalStore } from "@/hooks/use-local-store";
import { pushFavoritesIfEntitled } from "@/lib/account-favorites";
import { favoritesStore, toggleFavorite } from "@/lib/storage/stores";
import { cn } from "@/lib/utils";

/**
 * The ★ on a home company card (operator spec 2026-12-06): the same followed-companies list as the company
 * page's フォロー button, so a company saved here is already in the reader's マイ企業図鑑.
 */
export function SaveStarButton({ companyId, companyName }: { companyId: string; companyName: string }) {
  const favorites = useLocalStore(favoritesStore);
  const saved = favorites.includes(companyId);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`${companyName}を保存`}
      onClick={() => {
        toggleFavorite(companyId);
        void pushFavoritesIfEntitled();
      }}
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-full border backdrop-blur transition-colors",
        saved ? "border-ink bg-ink text-white" : "border-border bg-card/90 text-muted-foreground hover:text-foreground",
      )}
    >
      <Star className={cn("size-4", saved && "fill-current")} aria-hidden />
    </button>
  );
}
