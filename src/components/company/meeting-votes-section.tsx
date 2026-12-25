import { L } from "@/components/i18n/label";
import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";
import { formatDateJa } from "@/lib/utils/format";
import { proposalTitleEn } from "@/lib/proposal-title-en";
import type { MeetingVotes } from "@/types/filing-tables";
import { CompanySection } from "./company-section";

type Proposal = MeetingVotes["proposals"][number];
type Vote = Proposal["votes"][number];

const PROPOSED_BY = {
  shareholders: { ja: "株主が出した議案", en: "Proposed by shareholders" },
  both: { ja: "会社と株主の両方が出した議案", en: "Proposed by both the company and shareholders" },
} as const;

function Title({ proposal: { number, title, by } }: { proposal: Proposal }) {
  const en = proposalTitleEn(title);
  return (
    <>
      {number > 0 && <span className="text-muted-foreground"><T m={{ ja: `第${number}号　`, en: `No. ${number}  ` }} /></span>}
      {en ? <T m={{ ja: title, en }} /> : <L s={title} />}
      {by && <span className="block text-xs leading-5 text-muted-foreground"><T m={PROPOSED_BY[by]} /></span>}
    </>
  );
}

function Cells({ vote }: { vote: Vote }) {
  return (
    <>
      <td className="figures py-2 pl-3 text-right whitespace-nowrap">
        {vote.rate}%
        <span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: `賛成${vote.for.toLocaleString("ja-JP")}個`, en: `${vote.for.toLocaleString("en-US")} for` }} /></span>
        <span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: `反対${vote.against.toLocaleString("ja-JP")}個`, en: `${vote.against.toLocaleString("en-US")} against` }} /></span>
      </td>
      <td className="py-2 pl-3 text-right whitespace-nowrap">{vote.passed ? <T m={{ ja: "可決", en: "Passed" }} /> : <T m={{ ja: "否決", en: "Rejected" }} />}</td>
    </>
  );
}

function Meeting({ meeting }: { meeting: MeetingVotes }) {
  return (
    <>
      <table className="w-full text-sm">
        <caption className="mb-2 text-left text-xs font-semibold tracking-[0.12em] text-muted-foreground">
          <F s={formatDateJa(meeting.date)} />
          <T m={{ ja: "の株主総会", en: ": shareholders’ meeting" }} />
        </caption>
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-2 pr-3 text-left font-normal"><T m={{ ja: "議案", en: "Proposal" }} /></th>
            <th scope="col" className="py-2 pl-3 text-right font-normal whitespace-nowrap"><T m={{ ja: "賛成率", en: "In favour" }} /></th>
            <th scope="col" className="py-2 pl-3 text-right font-normal whitespace-nowrap"><T m={{ ja: "結果", en: "Result" }} /></th>
          </tr>
        </thead>
        {meeting.proposals.map((p) => (
          <tbody key={p.number}>
            {p.votes.length === 1 && !p.votes[0].who ? (
              <tr className="border-b border-border/60 align-top">
                <th scope="row" className="py-2 pr-3 text-left font-normal break-words"><Title proposal={p} /></th>
                <Cells vote={p.votes[0]} />
              </tr>
            ) : (
              <>
                <tr className="align-top"><th scope="rowgroup" colSpan={3} className="pt-3 pb-1 text-left font-normal break-words"><Title proposal={p} /></th></tr>
                {p.votes.map((v, i) => (
                  <tr key={i} className="border-b border-border/60 align-top">
                    <th scope="row" className="py-2 pr-3 pl-4 text-left font-normal break-words">{v.who ? <L s={v.who} /> : <T m={{ ja: "議案の全体", en: "The proposal as a whole" }} />}</th>
                    <Cells vote={v} />
                  </tr>
                ))}
              </>
            )}
          </tbody>
        ))}
      </table>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "出典: EDINET　", en: "Source: EDINET. " }} />
        <a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${meeting.docId}.pdf`} target="_blank" rel="noopener noreferrer" className="link-ink">
          <T m={{ ja: `臨時報告書（${meeting.docId}）`, en: `Extraordinary report (${meeting.docId})` }} />
        </a>
      </p>
    </>
  );
}

/** 株主総会の議決の結果 (JCE-419), the latest meeting open. In the filing's own order: never sorted by the share in favour. */
export function MeetingVotesSection({ meetings }: { meetings: MeetingVotes[] }) {
  if (meetings.length === 0) return null;
  const [latest, ...earlier] = meetings;
  return (
    <CompanySection
      id="meeting-votes"
      eyebrow="Shareholders’ votes"
      title={<T m={{ ja: "株主総会で何が決まったか", en: "What shareholders voted on" }} />}
      lead={<T m={{ ja: "株主総会は、株主が会社の大事なことを投票で決める場です。取締役を選ぶことや、配当の額などを決めます。会社が国に出した報告から、議案ごとの賛成の割合と結果を載せています。", en: "At a shareholders’ meeting, shareholders vote on important matters such as electing directors and setting dividends. This is the share in favour and the result of each proposal, from the company’s statutory report." }} />}
    >
      <div className="max-w-3xl">
        <Meeting meeting={latest} />
        {earlier.map((m) => (
          <details key={m.docId} className="mt-4 border-t border-border">
            <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground hover:text-foreground"><F s={formatDateJa(m.date)} /><T m={{ ja: "の株主総会を見る", en: ": show this meeting" }} /></summary>
            <Meeting meeting={m} />
          </details>
        ))}
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          <T m={{ ja: "賛成率は、会社が書いた数値のままです。計算のしかたは会社によって違うため、ほかの会社とそのまま比べられません。賛成・反対の個数は、当日出席した株主の一部を含まないことがあります。議案によって、可決に必要な割合が違います。", en: "The share in favour is as the company printed it. Companies calculate it differently, so it is not directly comparable between companies. The counts may leave out some shareholders who attended on the day. The share needed to pass differs by proposal. Titles without a standard translation, and names, are as printed in Japanese." }} />
        </p>
      </div>
    </CompanySection>
  );
}
