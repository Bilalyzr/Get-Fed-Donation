import { prisma } from "@/lib/prisma";
import { audit, AUDIT_ACTIONS } from "@/lib/audit";
import { createNotifications } from "@/lib/notifications";
import { stopTrackingForClaim } from "@/services/tracking.service";

// ---------------------------------------------------------------------------
// Expiry engine (PRD §17/§25/§26).
// Finds listings whose pickup deadline has passed and marks them EXPIRED,
// zeroes availability, expires outstanding claims, notifies stakeholders.
// Invoked by the cron job (/api/cron/expiry) roughly every minute and also
// lazily before discovery reads.
// ---------------------------------------------------------------------------

export type ExpiryResult = {
  processed: number;
  listings: { id: string; foodName: string }[];
};

const EXPIRABLE_STATUSES = [
  "AVAILABLE",
  "PARTIALLY_RESERVED",
  "FULLY_RESERVED",
  "PICKUP_IN_PROGRESS",
] as const;

export async function expireOverdueListings(
  now = new Date()
): Promise<ExpiryResult> {
  const overdue = await prisma.foodListing.findMany({
    where: {
      pickupDeadline: { lte: now },
      status: { in: [...EXPIRABLE_STATUSES] },
    },
    include: { claims: true },
    take: 100,
  });

  const processedNames: { id: string; foodName: string }[] = [];

  for (const listing of overdue) {
    const expired = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "FoodListing" WHERE id = ${listing.id} FOR UPDATE`;
      const current = await tx.foodListing.findUnique({
        where: { id: listing.id },
        include: { claims: true },
      });
      if (
        !current ||
        !EXPIRABLE_STATUSES.includes(current.status as (typeof EXPIRABLE_STATUSES)[number])
      ) {
        return false;
      }

      await tx.foodListing.update({
        where: { id: current.id },
        data: { status: "EXPIRED", availableQuantity: 0 },
      });

      const activeClaims = current.claims.filter(
        (c) => c.status === "RESERVED" || c.status === "PICKUP_IN_PROGRESS" || c.status === "REQUESTED"
      );

      if (activeClaims.length > 0) {
        await tx.claim.updateMany({
          where: { id: { in: activeClaims.map((c) => c.id) } },
          data: { status: "EXPIRED", cancelledAt: now },
        });
        for (const claim of activeClaims) {
          await stopTrackingForClaim(claim.id, "STOPPED", null, "listing_expired", tx);
        }
      }

      await audit(
        tx,
        AUDIT_ACTIONS.LISTING_EXPIRED,
        "FoodListing",
        current.id,
        current.providerId,
        {
          foodName: current.foodName,
          wastedQuantity: current.availableQuantity,
          activeClaimsExpired: activeClaims.length,
        }
      );

      await createNotifications(tx, [
        {
          userId: current.providerId,
          title: "Listing expired",
          message: `Your listing "${current.foodName}" has passed its pickup deadline and is no longer claimable.`,
          type: "LISTING_EXPIRED",
        },
        ...activeClaims.map((claim) => ({
          userId: claim.recipientId,
          title: "Listing expired",
          message: `"${current.foodName}" expired before pickup. Your reservation for ${claim.quantity} was closed.`,
          type: "LISTING_EXPIRED" as const,
        })),
      ]);

      return true;
    });

    if (expired) {
      processedNames.push({ id: listing.id, foodName: listing.foodName });
    }
  }

  return { processed: processedNames.length, listings: processedNames };
}

// ---------------------------------------------------------------------------
// Pickup reminders (PRD §25 #4): notify recipients with a RESERVED claim
// whose listing deadline falls within the next 30 minutes, at most once per
// claim/listing window.
// ---------------------------------------------------------------------------

export async function sendPickupReminders(
  now = new Date()
): Promise<{ sent: number }> {
  const windowEnd = new Date(now.getTime() + 30 * 60_000);
  const dedupeSince = new Date(now.getTime() - 45 * 60_000);

  const upcoming = await prisma.claim.findMany({
    where: {
      status: "RESERVED",
      listing: {
        pickupDeadline: { gt: now, lte: windowEnd },
      },
    },
    include: { listing: true },
  });

  if (upcoming.length === 0) return { sent: 0 };

  // Deduplicate against recent PICKUP_REMINDER notifications so the 1-minute
  // cron never spams recipients every minute for 30 minutes.
  const recipientIds = Array.from(new Set(upcoming.map((c) => c.recipientId)));
  const recentReminders = await prisma.notification.findMany({
    where: {
      userId: { in: recipientIds },
      type: "PICKUP_REMINDER",
      createdAt: { gte: dedupeSince },
    },
    select: { userId: true, message: true },
  });

  const payloads = [];
  for (const claim of upcoming) {
    const marker = `"${claim.listing.foodName}" (${claim.quantity} ${claim.listing.unit.toLowerCase()})`;
    const alreadySent = recentReminders.some(
      (n) => n.userId === claim.recipientId && n.message.includes(marker)
    );
    if (alreadySent) continue;

    const minutesLeft = Math.max(
      1,
      Math.round(
        (claim.listing.pickupDeadline.getTime() - now.getTime()) / 60_000
      )
    );
    payloads.push({
      userId: claim.recipientId,
      title: "Pickup reminder",
      message: `Pickup deadline in ~${minutesLeft} minutes for ${marker}. Please head to ${claim.listing.pickupAddress}.`,
      type: "PICKUP_REMINDER" as const,
    });
  }

  if (payloads.length > 0) {
    await createNotifications(prisma, payloads);
  }

  return { sent: payloads.length };
}
