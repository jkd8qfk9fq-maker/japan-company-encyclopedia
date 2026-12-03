import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseContent, revisionSchema } from "@/lib/content/schemas";
import type { Revision } from "@/types/revision";

/**
 * The correction revisions only (JCE-180): the updates feed (JCE-052) reads revisions for exactly one
 * thing — filings corrected after publication, whose ids end in -corrected / -correction — and the
 * articles build on that feed. Reading all eleven thousand revision files to find the ninety-seven
 * corrections would exhaust file handles in constrained environments, so this loader narrows by file
 * name first (the name is the id, checked against the content like FileRevisionRepository does) and
 * reads in small batches. SERVER ONLY.
 */
const CORRECTION_FILE = /-correct(ed|ion)(-\d+)?\.json$/;

export async function loadCorrectionRevisions(dir: string): Promise<Revision[]> {
  const files = (await readdir(dir)).filter((f) => CORRECTION_FILE.test(f));
  const revisions: Revision[] = [];
  for (let i = 0; i < files.length; i += 100) {
    const batch = await Promise.all(
      files.slice(i, i + 100).map(async (file) => {
        const revision = parseContent(revisionSchema, JSON.parse(await readFile(join(dir, file), "utf8")), `src/data/revisions/${file}`);
        if (`${revision.id}.json` !== file) throw new Error(`src/data/revisions/${file}: id "${revision.id}" does not match the file name`);
        return revision as Revision;
      }),
    );
    revisions.push(...batch);
  }
  return revisions;
}
