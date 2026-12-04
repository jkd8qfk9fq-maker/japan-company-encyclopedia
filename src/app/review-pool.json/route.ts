import { buildQuizPool } from "@/lib/engagement-data";
import { buildLessonQuestions } from "@/lib/lesson-questions";
import { buildMicroCourse, buildReviewPool } from "@/lib/micro-lessons";
import { companyRepository } from "@/lib/repositories";

/**
 * The review pool (JCE-191): the questions the review session draws variations of a due reading from —
 * the pools' unbound questions, fixed for a given build of the data like the course beside it.
 */
export const dynamic = "force-static";

export async function GET() {
  const companies = await companyRepository.list();
  const pool = buildQuizPool(companies);
  const lessonPool = buildLessonQuestions(companies);
  return Response.json(buildReviewPool(pool, lessonPool, buildMicroCourse(pool, lessonPool)));
}
