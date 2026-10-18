import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Dashboard aggregation (PRD §41/§42/§43): real DB numbers only — never
// hardcoded production metrics (PRD §41).
// ---------------------------------------------------------------------------

export async function getProviderDashboard(providerId: string) {
  const now = new Date();
  const [activeListingsRows, listingGroups, claimGroups, recentClaims, recentNotifications] =
    await Promise.all([
      prisma.foodListing.findMany({
        where: {
          providerId,
          status: {
            in: ["AVAILABLE", "PARTIALLY_RESERVED", "FULLY_RESERVED", "PICKUP_IN_PROGRESS"],
          },
        },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { _count: { select: { claims: true } } },
      }),
      prisma.foodListing.groupBy({
        by: ["status"],
        where: { providerId },
        _count: { _all: true },
        _sum: { availableQuantity: true },
      }),
      prisma.claim.groupBy({
        by: ["status"],
        where: { listing: { providerId } },
        _count: { _all: true },
        _sum: { quantity: true },
      }),
      prisma.claim.findMany({
        where: { listing: { providerId } },
        orderBy: { createdAt: "desc" },
        take: 15,
        include: {
          listing: { select: { foodName: true, unit: true, pickupDeadline: true } },
          recipient: { select: { organisationName: true } },
        },
      }),
      prisma.notification.findMany({
        where: { userId: providerId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

  let activeCount = 0;
  let mealsAvailable = 0;
  let expiredListings = 0;
  for (const g of listingGroups) {
    if (
      ["AVAILABLE", "PARTIALLY_RESERVED", "FULLY_RESERVED", "PICKUP_IN_PROGRESS"].includes(
        g.status
      )
    ) {
      activeCount += g._count._all;
      mealsAvailable += g._sum.availableQuantity ?? 0;
    } else if (g.status === "EXPIRED") {
      expiredListings += g._count._all;
    }
  }

  let mealsClaimed = 0;
  let successfulCollections = 0;
  let mealsRecovered = 0;
  for (const c of claimGroups) {
    const qty = c._sum.quantity ?? 0;
    if (c.status === "COLLECTED") {
      successfulCollections += c._count._all;
      mealsRecovered += qty;
      mealsClaimed += qty;
    } else if (c.status === "RESERVED" || c.status === "PICKUP_IN_PROGRESS") {
      mealsClaimed += qty;
    }
  }

  return {
    metrics: {
      activeListings: activeCount,
      mealsAvailable,
      mealsClaimed,
      successfulCollections,
      mealsRecovered,
      expiredListings,
    },
    activeListings: activeListingsRows.map((l) => ({
      id: l.id,
      foodName: l.foodName,
      status: l.status,
      totalQuantity: l.totalQuantity,
      availableQuantity: l.availableQuantity,
      unit: l.unit,
      pickupDeadline: l.pickupDeadline.toISOString(),
      claimCount: l._count.claims,
    })),
    recentClaims: recentClaims.map((c) => ({
      id: c.id,
      quantity: c.quantity,
      status: c.status,
      foodName: c.listing.foodName,
      recipientOrg: c.recipient.organisationName,
      createdAt: c.createdAt.toISOString(),
      pickupDeadline: c.listing.pickupDeadline.toISOString(),
      expired: c.listing.pickupDeadline.getTime() <= now.getTime(),
    })),
    notifications: recentNotifications.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      read: n.read,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function getRecipientDashboard(recipientId: string) {
  const now = new Date();
  const [activeClaimsRows, upcomingDeadlines, collectedAgg, recentCollections, notifications] =
    await Promise.all([
      prisma.claim.findMany({
        where: {
          recipientId,
          status: { in: ["RESERVED", "PICKUP_IN_PROGRESS"] },
          listing: { pickupDeadline: { gt: now } },
        },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: {
          listing: {
            select: {
              foodName: true,
              unit: true,
              pickupDeadline: true,
              status: true,
              latitude: true,
              longitude: true,
              pickupAddress: true,
            },
          },
        },
      }),
      prisma.claim.count({
        where: {
          recipientId,
          status: { in: ["RESERVED", "PICKUP_IN_PROGRESS"] },
          listing: { pickupDeadline: { gt: now } },
        },
      }),
      prisma.claim.aggregate({
        where: { recipientId, status: "COLLECTED" },
        _count: { _all: true },
        _sum: { quantity: true },
      }),
      prisma.claim.findMany({
        where: { recipientId, status: "COLLECTED" },
        orderBy: { collectedAt: "desc" },
        take: 10,
        include: { listing: { select: { foodName: true, unit: true } } },
      }),
      prisma.notification.findMany({
        where: { userId: recipientId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

  return {
    metrics: {
      activeClaims: upcomingDeadlines,
      upcomingDeadlines,
      mealsCollected: collectedAgg._sum.quantity ?? 0,
      pastCollections: collectedAgg._count._all,
    },
    activeClaims: activeClaimsRows.map((c) => ({
      id: c.id,
      quantity: c.quantity,
      status: c.status,
      foodName: c.listing.foodName,
      unit: c.listing.unit,
      pickupDeadline: c.listing.pickupDeadline.toISOString(),
      pickupAddress: c.listing.pickupAddress,
      latitude: c.listing.latitude,
      longitude: c.listing.longitude,
    })),
    pastCollections: recentCollections.map((c) => ({
      id: c.id,
      quantity: c.quantity,
      foodName: c.listing.foodName,
      unit: c.listing.unit,
      collectedAt: (c.collectedAt ?? c.createdAt).toISOString(),
    })),
    notifications: notifications.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      read: n.read,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function getAdminDashboard() {
  const [users, listings, claims, auditLogs] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, name: true, email: true, role: true, organisationName: true, verificationStatus: true, createdAt: true },
    }),
    prisma.foodListing.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { provider: { select: { organisationName: true } }, _count: { select: { claims: true } } },
    }),
    prisma.claim.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        listing: { select: { foodName: true } },
        recipient: { select: { organisationName: true } },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { user: { select: { name: true, organisationName: true, role: true } } },
    }),
  ]);

  return {
    users,
    listings,
    claims,
    // Normalize so client pages can always read actor.name — system
    // generated events (userId null / user deleted) fall back to "System".
    auditLogs: auditLogs.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      createdAt: log.createdAt.toISOString(),
      actor: log.user
        ? {
            name: log.user.name,
            organisation: log.user.organisationName,
            role: log.user.role,
          }
        : { name: "System", organisation: "Get Fed", role: "SYSTEM" },
    })),
  };
}
