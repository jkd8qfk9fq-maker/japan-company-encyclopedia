import shard0Json from "@/data/meeting-votes-0.json";
import shard1Json from "@/data/meeting-votes-1.json";
import shard2Json from "@/data/meeting-votes-2.json";
import shard3Json from "@/data/meeting-votes-3.json";
import { meetingVotesSchema, parseContent } from "@/lib/content/schemas";
import type { MeetingVotes } from "@/types/filing-tables";

const shards = [shard0Json, shard1Json, shard2Json, shard3Json] as unknown as { companies: Record<string, MeetingVotes[]> }[];

/** Read at build time by the company page only; never import it from a client component (4MB). */
export const meetingVotes: Record<string, MeetingVotes[]> = parseContent(
  meetingVotesSchema,
  Object.assign({}, ...shards.map((s) => s.companies)),
  "src/data/meeting-votes-<n>.json",
);
