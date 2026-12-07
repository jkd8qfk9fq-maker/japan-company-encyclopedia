import { buildQuizPool } from "@/lib/engagement-data";
import { buildLessonQuestions } from "@/lib/lesson-questions";
import { buildMicroCourse, buildSectorTracks } from "@/lib/micro-lessons";
import { companyRepository } from "@/lib/repositories";

/**
 * The sector tracks (JCE-229): five lessons per trial sector, bound to the pools' questions for that
 * sector after the main course — fixed for a given build of the data, like /lessons.json beside it.
 */
export const dynamic = "force-static";

export async function GET() {
  const companies = await companyRepository.list();
  const pool = buildQuizPool(companies);
  const lessonPool = buildLessonQuestions(companies);
  return Response.json(buildSectorTracks(pool, lessonPool, buildMicroCourse(pool, lessonPool)));
}
