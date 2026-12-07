import { buildQuizPool } from "@/lib/engagement-data";
import { buildLessonQuestions } from "@/lib/lesson-questions";
import { buildMicroCourse, buildReviewPool, buildSectorTracks } from "@/lib/micro-lessons";
import { companyRepository } from "@/lib/repositories";

/**
 * The review pool (JCE-192): the questions the review session draws variations of a due reading from —
 * the pools' unbound questions, fixed for a given build of the data like the course beside it. The
 * sector tracks' questions (JCE-229) are included whole, so a due track question can be served.
 */
export const dynamic = "force-static";

export async function GET() {
  const companies = await companyRepository.list();
  const pool = buildQuizPool(companies);
  const lessonPool = buildLessonQuestions(companies);
  const course = buildMicroCourse(pool, lessonPool);
  return Response.json(buildReviewPool(pool, lessonPool, course, buildSectorTracks(pool, lessonPool, course)));
}
