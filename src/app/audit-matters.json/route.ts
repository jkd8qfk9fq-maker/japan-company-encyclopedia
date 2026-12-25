import { auditMatters } from "@/lib/audit-matters-data";

/** The titles behind /audit-matters (JCE-415), apart from the page: only a reader who opens it loads them. */
export const dynamic = "force-static";

export const GET = () => Response.json(auditMatters);
