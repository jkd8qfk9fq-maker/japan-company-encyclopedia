import { DEFAULT_LOCALE, LOCALES } from "@/lib/i18n";
import { NIGHT_PALETTE, PALETTES, STORAGE_KEYS } from "./storage";

/**
 * The pre-paint theme script, as a string for an inline <script>.
 *
 * It lives in the storage layer (CLAUDE.md invariant 7: localStorage is read
 * only from src/lib/storage/) even though it cannot import this module at
 * runtime — it must run synchronously before first paint, before any bundle
 * loads. So it re-implements the one read it needs, defensively: it accepts
 * "light", "dark" or "system" for the theme and one of PALETTES for the palette (JCE-339, JCE-349; 夜の書斎 is
 * always dark); with nothing stored, or any failure (blocked storage, bad JSON), it
 * shows the house theme, A in its light variant (operator, 2026-12-22). "system" follows the OS preference.
 *
 * JCE-123: the same read sets the interface language — `data-lang` (which `localeCss` keys on) and `lang` — so a
 * reader who chose English never sees the Japanese labels flash first. Only a known locale is accepted.
 *
 * JCE-444: `data-pro` likewise, so a reader in プロ表示 never sees the hidden blocks flash first.
 */
export const THEME_SCRIPT = `(function(){try{var t="light",p="kinari",s=null;try{s=JSON.parse(localStorage.getItem(${JSON.stringify(
  STORAGE_KEYS.settings,
)})||"{}");if(s&&(s.theme==="light"||s.theme==="dark"||s.theme==="system"))t=s.theme;if(s&&${JSON.stringify(PALETTES)}.indexOf(s.palette)>=0)p=s.palette}catch(e){}var d=p===${JSON.stringify(NIGHT_PALETTE)}||t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.setAttribute("data-palette",p);r.style.colorScheme=d?"dark":"light";if(s&&s.professional===true)r.setAttribute("data-pro","");var l=s&&s.language;if(${JSON.stringify(LOCALES.filter((l) => l !== DEFAULT_LOCALE))}.indexOf(l)>=0){r.setAttribute("data-lang",l);r.lang=l}}catch(e){}})()`;
