"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/lib/plan";
import { T } from "@/components/i18n/t";

/**
 * The optional profile and the purpose-separated consents (JCE-313), on the account page.
 *
 * Three purposes, three separate choices: ① essential (registration and sign-in — required to
 * hold the account, withdrawn by deleting the registration), ② profile-analytics (storing the
 * optional profile below and counting it in aggregate), ③ third-party-sharing (sharing profile
 * attributes and reading tendencies with other companies — never the e-mail address, never a
 * name, which is not collected at all). ② and ③ start ungranted; registration and reading work
 * without them. Withdrawing ② deletes the stored profile in the same act (the Worker does it).
 */

type Segment = "student" | "worker" | "other" | "";
type Profile = {
  segment: Segment;
  university: string;
  faculty: string;
  grade: string;
  graduationYear: string;
  targetIndustries: string[];
  industry: string;
  jobType: string;
  ageBand: string;
};
type ConsentPurpose = "essential" | "profile-analytics" | "third-party-sharing";
type Consent = { purpose: ConsentPurpose; granted: boolean; version: string; updatedAt: string };

const EMPTY: Profile = {
  segment: "", university: "", faculty: "", grade: "", graduationYear: "",
  targetIndustries: [], industry: "", jobType: "", ageBand: "",
};
const INDUSTRIES = ["IT", "金融", "メーカー", "商社", "小売・流通", "医療・福祉", "教育", "メディア", "不動産・建設", "その他"];
const GRADES = ["大学1年", "大学2年", "大学3年", "大学4年", "大学院", "専門学校", "高校生", "その他"];
const AGE_BANDS = ["10代", "20代", "30代", "40代", "50代", "60代以上"];

const inputClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-base";
const labelClass = "block text-xs text-muted-foreground";

async function ask(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(path, init);
  const parsed = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(response.status));
  return parsed;
}
const put = (path: string, body: unknown) =>
  ask(path, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function ConsentDetail({ rows }: { rows: [string, string][] }) {
  return (
    <details className="mt-1">
      <summary className="min-h-11 cursor-pointer list-none py-2 text-xs text-muted-foreground underline underline-offset-4 [&::-webkit-details-marker]:hidden">
        <T m={{ ja: "詳細を見る（何を・誰に・何のため・保持期間・撤回方法）", en: "Details (what, to whom, why, retention, withdrawal)" }} />
      </summary>
      <dl className="space-y-1.5 pb-2 text-xs leading-5 text-muted-foreground">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[5.5rem_1fr] gap-2">
            <dt className="font-medium text-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function ProfileConsents() {
  const account = useAccount();
  const [profile, setProfile] = useState<Profile>(EMPTY);
  const [consents, setConsents] = useState<Consent[]>([]);
  const [profileConsent, setProfileConsent] = useState(false);
  const [sharingConsent, setSharingConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "saved" | "error">("idle");

  const signedIn = Boolean(account?.email);
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    queueMicrotask(() => setStatus("loading"));
    Promise.all([ask("/api/account/profile"), ask("/api/account/consents")]).then(
      ([p, c]) => {
        if (cancelled) return;
        const raw = (p.profile ?? null) as Record<string, unknown> | null;
        if (raw) {
          setProfile({
            segment: (raw.segment as Segment) ?? "",
            university: String(raw.university ?? ""), faculty: String(raw.faculty ?? ""),
            grade: String(raw.grade ?? ""),
            graduationYear: raw.graduationYear ? String(raw.graduationYear) : "",
            targetIndustries: Array.isArray(raw.targetIndustries) ? raw.targetIndustries.map(String) : [],
            industry: String(raw.industry ?? ""), jobType: String(raw.jobType ?? ""),
            ageBand: String(raw.ageBand ?? ""),
          });
        }
        const list = (Array.isArray(c.consents) ? c.consents : []) as Consent[];
        setConsents(list);
        setProfileConsent(list.some((x) => x.purpose === "profile-analytics" && x.granted));
        setSharingConsent(list.some((x) => x.purpose === "third-party-sharing" && x.granted));
        setStatus("idle");
      },
      () => { if (!cancelled) setStatus("error"); },
    );
    return () => { cancelled = true; };
  }, [signedIn]);

  if (!signedIn) return null;

  const consentOf = (purpose: ConsentPurpose) => consents.find((x) => x.purpose === purpose);
  const set = (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch }));
  const toggleIndustry = (name: string) =>
    set({ targetIndustries: profile.targetIndustries.includes(name)
      ? profile.targetIndustries.filter((x) => x !== name)
      : [...profile.targetIndustries, name] });

  const saveProfile = async () => {
    if (!profileConsent) return;
    setStatus("saving");
    try {
      await put("/api/account/profile", {
        consent: true,
        profile: {
          segment: profile.segment || null,
          university: profile.segment === "student" ? profile.university || null : null,
          faculty: profile.segment === "student" ? profile.faculty || null : null,
          grade: profile.segment === "student" ? profile.grade || null : null,
          graduationYear: profile.segment === "student" && profile.graduationYear ? Number(profile.graduationYear) : null,
          targetIndustries: profile.targetIndustries,
          industry: profile.segment === "worker" ? profile.industry || null : null,
          jobType: profile.segment === "worker" ? profile.jobType || null : null,
          ageBand: profile.segment === "worker" ? profile.ageBand || null : null,
        },
      });
      const c = await ask("/api/account/consents");
      setConsents((Array.isArray(c.consents) ? c.consents : []) as Consent[]);
      setStatus("saved");
    } catch { setStatus("error"); }
  };

  const saveSharing = async (granted: boolean) => {
    setSharingConsent(granted);
    setStatus("saving");
    try {
      const c = await put("/api/account/consents", { purpose: "third-party-sharing", granted });
      setConsents((Array.isArray(c.consents) ? c.consents : []) as Consent[]);
      setStatus("saved");
    } catch { setStatus("error"); }
  };

  const withdrawProfile = async () => {
    setStatus("saving");
    try {
      const c = await put("/api/account/consents", { purpose: "profile-analytics", granted: false });
      setConsents((Array.isArray(c.consents) ? c.consents : []) as Consent[]);
      setProfile(EMPTY);
      setProfileConsent(false);
      setStatus("saved");
    } catch { setStatus("error"); }
  };

  return (
    <section aria-labelledby="profile-consents" className="mt-12">
      <h2 id="profile-consents" className="font-serif text-xl font-semibold">
        <T m={{ ja: "あなたについて（任意）と、個人情報の同意", en: "About you (optional) and consent" }} />
      </h2>

      <div className="mt-4 space-y-4">
        <div className="rounded-md border border-border p-4">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked disabled className="h-5 w-5 shrink-0" />
            <span><T m={{ ja: "① 登録・ログインに必要な利用（必須）", en: "1. Registration and sign-in (required)" }} /></span>
          </label>
          <ConsentDetail rows={[
            ["何を", "メールアドレス、登録の経路、同意・登録完了・最終ログインの日時"],
            ["誰に", "本サイトの運営者（YUGENQ）のみ。他企業に共有しません"],
            ["何のため", "無料登録・ログインと、重要なお知らせのため"],
            ["保持期間", "登録中は削除まで。登録が完了しなかった控えは30日で自動削除"],
            ["撤回方法", "下の「登録を削除する」で撤回できます（アカウントも消えます）"],
          ]} />
          {consentOf("essential") && (
            <p className="text-xs text-muted-foreground">
              <T m={{ ja: `同意：${consentOf("essential")!.updatedAt.slice(0, 10)}（版 ${consentOf("essential")!.version}）`, en: `Consented ${consentOf("essential")!.updatedAt.slice(0, 10)} (version ${consentOf("essential")!.version})` }} />
            </p>
          )}
        </div>

        <div className="rounded-md border border-border p-4">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={profileConsent} onChange={(e) => setProfileConsent(e.target.checked)} className="h-5 w-5 shrink-0" />
            <span><T m={{ ja: "② プロフィール情報の保存と集計分析（任意）", en: "2. Storing your profile and aggregate analysis (optional)" }} /></span>
          </label>
          <ConsentDetail rows={[
            ["何を", "下のプロフィール（区分・大学・学部・学年・卒業予定年・志望／関心業界、または業種・職種・年代）。氏名・電話・住所は集めません"],
            ["誰に", "本サイトの運営者のみ。統計は個人を特定しない形（母数5未満の区分は表示しません）"],
            ["何のため", "読者に合った企業情報の改善と、読者層の統計的な把握"],
            ["保持期間", "同意を撤回するか登録を削除するまで"],
            ["撤回方法", "このチェックを外して「プロフィールを削除する」を押すと、保存したプロフィールも消えます"],
          ]} />

          <div className="mt-2 space-y-3">
            <div>
              <label htmlFor="profile-segment" className={labelClass}><T m={{ ja: "区分", en: "Segment" }} /></label>
              <select id="profile-segment" value={profile.segment} onChange={(e) => set({ segment: e.target.value as Segment })} className={inputClass}>
                <option value="">未回答</option>
                <option value="student">学生</option>
                <option value="worker">社会人</option>
                <option value="other">その他</option>
              </select>
            </div>
            {profile.segment === "student" && (
              <>
                <div><label htmlFor="profile-university" className={labelClass}>大学</label>
                  <input id="profile-university" value={profile.university} onChange={(e) => set({ university: e.target.value })} placeholder="例：○○大学" className={inputClass} /></div>
                <div><label htmlFor="profile-faculty" className={labelClass}>学部</label>
                  <input id="profile-faculty" value={profile.faculty} onChange={(e) => set({ faculty: e.target.value })} placeholder="例：経済学部" className={inputClass} /></div>
                <div><label htmlFor="profile-grade" className={labelClass}>学年</label>
                  <select id="profile-grade" value={profile.grade} onChange={(e) => set({ grade: e.target.value })} className={inputClass}>
                    <option value="">未回答</option>{GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select></div>
                <div><label htmlFor="profile-graduation" className={labelClass}>卒業予定年</label>
                  <input id="profile-graduation" value={profile.graduationYear} inputMode="numeric"
                    onChange={(e) => set({ graduationYear: e.target.value.replace(/[^\d]/g, "").slice(0, 4) })} placeholder="2028" className={inputClass} /></div>
              </>
            )}
            {profile.segment === "worker" && (
              <>
                <div><label htmlFor="profile-industry" className={labelClass}>業種</label>
                  <input id="profile-industry" value={profile.industry} onChange={(e) => set({ industry: e.target.value })} placeholder="例：情報通信" className={inputClass} /></div>
                <div><label htmlFor="profile-job" className={labelClass}>職種</label>
                  <input id="profile-job" value={profile.jobType} onChange={(e) => set({ jobType: e.target.value })} placeholder="例：営業" className={inputClass} /></div>
                <div><label htmlFor="profile-age" className={labelClass}>年代</label>
                  <select id="profile-age" value={profile.ageBand} onChange={(e) => set({ ageBand: e.target.value })} className={inputClass}>
                    <option value="">未回答</option>{AGE_BANDS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select></div>
              </>
            )}
            {profile.segment !== "" && profile.segment !== "other" && (
              <fieldset>
                <legend className={labelClass}>{profile.segment === "student" ? "志望業界（複数可）" : "関心業界（複数可）"}</legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {INDUSTRIES.map((name) => (
                    <button key={name} type="button" aria-pressed={profile.targetIndustries.includes(name)}
                      onClick={() => toggleIndustry(name)}
                      className={`min-h-11 rounded-full border px-3.5 text-sm ${profile.targetIndustries.includes(name) ? "border-foreground bg-foreground text-background" : "border-border"}`}>
                      {name}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <p className="flex flex-wrap gap-2">
              <button type="button" disabled={!profileConsent || status === "saving" || status === "loading"}
                onClick={() => void saveProfile()}
                className="min-h-11 rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50">
                <T m={{ ja: "②に同意してプロフィールを保存する", en: "Agree to 2 and save profile" }} />
              </button>
              <button type="button" disabled={status === "saving"} onClick={() => void withdrawProfile()}
                className="min-h-11 rounded-md border border-border px-4 py-2 text-sm">
                <T m={{ ja: "プロフィールを削除する（②の撤回）", en: "Delete profile (withdraw 2)" }} />
              </button>
            </p>
          </div>
        </div>

        <div className="rounded-md border border-border p-4">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={sharingConsent} disabled={status === "saving"}
              onChange={(e) => void saveSharing(e.target.checked)} className="h-5 w-5 shrink-0" />
            <span><T m={{ ja: "③ 他企業への共有（任意）", en: "3. Sharing with other companies (optional)" }} /></span>
          </label>
          <ConsentDetail rows={[
            ["何を", "プロフィール属性（大学・学部・学年・卒業予定年・志望／関心業界、業種・職種・年代）と、閲覧傾向の集計。メールアドレスと氏名は共有しません（氏名は集めていません）"],
            ["誰に", "共有先の企業と目的を明示したうえで、その範囲でのみ。共有先が決まるまでは提供しません"],
            ["何のため", "企業が読者層を理解し、採用・事業の情報発信を改善するため"],
            ["保持期間", "同意を撤回するか登録を削除するまで。集計は個人を特定しない形を原則とし、母数5未満の区分は出しません"],
            ["撤回方法", "このチェックを外すといつでも撤回できます。撤回後の共有は止まります。同意しなくても登録・閲覧はできます"],
          ]} />
          {consentOf("third-party-sharing") && (
            <p className="text-xs text-muted-foreground">
              {sharingConsent ? "同意中" : "撤回済み"}：{consentOf("third-party-sharing")!.updatedAt.slice(0, 10)}（版 {consentOf("third-party-sharing")!.version}）
            </p>
          )}
        </div>

        {status === "saved" && <p role="status" className="text-xs"><T m={{ ja: "保存しました。", en: "Saved." }} /></p>}
        {status === "error" && <p className="text-xs text-muted-foreground"><T m={{ ja: "保存できませんでした。しばらくしてからもう一度お試しください。", en: "Could not save. Please try again later." }} /></p>}
      </div>
    </section>
  );
}
