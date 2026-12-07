import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TRAINING_APP_METADATA } from "@/lib/site";
import { SectorTrackPlayer } from "@/components/engagement/lesson-player";
import { LEARN } from "@/lib/learning-ui";
import { SECTOR_TRACK_CATALOG, SECTOR_TRACK_IDS } from "@/lib/micro-lessons";

export const dynamicParams = false;

export function generateStaticParams() {
  return SECTOR_TRACK_IDS.map((id) => ({ "sector-id": id }));
}

export async function generateMetadata({ params }: { params: Promise<{ "sector-id": string }> }): Promise<Metadata> {
  const { "sector-id": sectorId } = await params;
  const track = SECTOR_TRACK_CATALOG.find((t) => t.id === sectorId);
  if (!track) return {};
  return {
    ...TRAINING_APP_METADATA,
    title: `${track.title}｜有報の読み方入門`,
    description: track.intro.slice(0, 140),
    alternates: { canonical: `/learn/track/${track.id}` },
  };
}

/**
 * One sector track (JCE-229): five lessons practising the main course's readings inside one sector,
 * played with the same player. The reading — the track's introduction and each lesson's prose — is
 * server-rendered below the player, like the lesson pages (JCE-165); the questions, their answers
 * and every company figure stay in the player only.
 */
export default async function SectorTrackPage({ params }: { params: Promise<{ "sector-id": string }> }) {
  const { "sector-id": sectorId } = await params;
  const track = SECTOR_TRACK_CATALOG.find((t) => t.id === sectorId);
  if (!track) notFound();
  return (
    <div className="mx-auto max-w-2xl px-5 pt-6 pb-16 md:px-8">
      <div className="rounded-3xl border-2 bg-white p-5 sm:p-7" style={{ borderColor: LEARN.line, color: LEARN.ink }}>
        <SectorTrackPlayer sectorId={sectorId} />
        <section aria-label="トラックの読み物" className="mt-12 border-t pt-8" style={{ borderColor: LEARN.line }}>
          <h2 className="text-lg font-bold" style={{ color: LEARN.navy }}>{track.title}の読み物</h2>
          <p className="mt-2 text-sm leading-6" style={{ color: LEARN.ink }}>{track.intro}</p>
          {track.lessons.map((lesson) => (
            <div key={lesson.id} className="mt-6">
              <h3 className="font-bold" style={{ color: LEARN.navy }}>{lesson.title}</h3>
              {lesson.body.map((paragraph) => (
                <p key={paragraph.slice(0, 24)} className="mt-1.5 text-sm leading-6" style={{ color: LEARN.ink }}>{paragraph}</p>
              ))}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
