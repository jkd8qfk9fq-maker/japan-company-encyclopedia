"use client";

// A Client Component: the name in the header follows the path — the encyclopedia's, or the training app's (JCE-108).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { T } from "@/components/i18n/t";
import { cn } from "@/lib/utils";
import { isTrainingPath } from "./navigation-items";

export function HeaderBrand({ siteName, siteNameEn, tagline, taglineEn, appName }: { siteName: string; siteNameEn: string; tagline: string; taglineEn: string; appName: string }) {
  const pathname = usePathname();
  const training = isTrainingPath(pathname);
  if (training) {
    return (
      <Link href="/learn" className="seal-mark flex flex-col py-1 leading-tight outline-offset-4">
        <span className="font-serif text-[1.25rem] font-semibold tracking-[0.08em] md:text-[1.5rem]">{appName}</span>
        <span className="text-[0.6875rem] text-muted-foreground md:text-xs"><T m={{ ja: `${siteName}の学習アプリ`, en: `Training app of ${siteNameEn}` }} /></span>
      </Link>
    );
  }
  // The front page's phone header also holds the search button: the name gives up the room, on two lines below 390px.
  const beside = pathname === "/";
  return (
    <Link href="/" className={cn("seal-mark flex flex-col py-1 leading-tight outline-offset-4", beside && "max-md:mr-auto max-md:ml-1 max-md:pl-2")}>
      <span className={cn("font-serif text-[1.125rem] font-semibold tracking-[0.03em] whitespace-nowrap md:text-[1.5rem] md:tracking-[0.08em] [&_[data-l=en]]:text-[0.9375rem] [&_[data-l=en]]:tracking-[0.02em] md:[&_[data-l=en]]:text-[1.25rem]", beside && "max-md:text-[0.9375rem] max-md:tracking-normal max-md:break-keep max-md:whitespace-normal max-[389px]:break-normal max-md:[&_[data-l=en]]:text-[0.8125rem] max-[389px]:w-[4em]")}><T m={{ ja: siteName, en: siteNameEn }} /></span>
      <span className="hidden text-xs whitespace-nowrap text-muted-foreground md:block"><T m={{ ja: tagline, en: taglineEn }} /></span>
    </Link>
  );
}
