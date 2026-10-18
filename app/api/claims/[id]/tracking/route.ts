import { requireRole } from "@/lib/session";
import { ok, withApi, rateLimit, clientKey, fail, ERROR_CODES } from "@/lib/api";
import { getTrackingState } from "@/services/tracking.service";

export const dynamic = "force-dynamic";

// GET /api/claims/[claimId]/tracking — recipient owner, listing provider, or admin
// (spec §6). Coordinates are returned only for an active eligible
// session; otherwise recipientLocation is null.
export const GET = withApi<{ params: { id: string } }>(async (req, { params }) => {
  // Provider polling hits this every 5s — allow generous reads.
  const limit = rateLimit(clientKey(req, "tracking-read"), 240, 60_000);
  if (!limit.allowed) {
    return fail(ERROR_CODES.RATE_LIMITED, "Too many tracking reads.", 429);
  }

  const user = await requireRole("RECIPIENT", "PROVIDER", "ADMIN");
  const state = await getTrackingState(params.id, user.id, user.role);
  return ok(state);
});
