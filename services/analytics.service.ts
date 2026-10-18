import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Analytics engine (PRD §29/§30/§38–§41).
// North-Star Metric: SUCCESSFULLY COLLECTED SURPLUS QUANTITY — never listing
// count. All ratios are division-by-zero safe (PRD §30).
// ---------------------------------------------------------------------------

function safeRatio(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10; // %, 1 decimal
}

export type ProviderAnalytics = {
  activeListings: number;
  mealsAvailable: number;
  mealsClaimed: number;
  mealsRecovered: number;
  successfulCollections: number;
  expiredQuantity: number;
  cancelledClaims: number;
  collectionSuccessRate: number;
  claimConversionRate: number;
  mealsRecoveredTrend: { date: string; meals: number }[];
  categoryBreakdown: { category: string; quantity: number }[];
};

export async function getProviderAnalytics(providerId: string): Promise<ProviderAnalytics> {
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [
    totalListings,
    listingsWithClaims,
    activeListings,
    mealsAvailableAgg,
    claimGroups,
    expiredTotalAgg,
    collectedOnExpiredAgg,
    recentCollected,
    categoryAgg,
  ] = await Promise.all([
    prisma.foodListing.count({ where: { providerId } }),
    prisma.foodListing.count({ where: { providerId, claims: { some: {} } } }),
    prisma.foodListing.count({
      where: {
        providerId,
        status: { in: ["AVAILABLE", "PARTIALLY_RESERVED", "FULLY_RESERVED", "PICKUP_IN_PROGRESS"] },
      },
    }),
    prisma.foodListing.aggregate({
      where: {
        providerId,
        status: { in: ["AVAILABLE", "PARTIALLY_RESERVED"] },
      },
      _sum: { availableQuantity: true },
    }),
    prisma.claim.groupBy({
      by: ["status"],
      where: { listing: { providerId } },
      _count: { _all: true },
      _sum: { quantity: true },
    }),
    prisma.foodListing.aggregate({
      where: { providerId, status: "EXPIRED" },
      _sum: { totalQuantity: true },
    }),
    prisma.claim.aggregate({
      where: { listing: { providerId, status: "EXPIRED" }, status: "COLLECTED" },
      _sum: { quantity: true },
    }),
    prisma.claim.findMany({
      where: {
        listing: { providerId },
        status: "COLLECTED",
        collectedAt: { gte: fourteenDaysAgo },
      },
      select: { quantity: true, collectedAt: true },
    }),
    prisma.foodListing.groupBy({
      by: ["category"],
      where: { providerId },
      _sum: { totalQuantity: true },
    }),
  ]);

  let successfulCollections = 0;
  let mealsRecovered = 0;
  let mealsClaimed = 0;
  let cancelledClaims = 0;
  let noShowOrExpiredClaims = 0;

  for (const g of claimGroups) {
    const count = g._count._all;
    const qty = g._sum.quantity ?? 0;
    if (g.status === "COLLECTED") {
      successfulCollections += count;
      mealsRecovered += qty;
      mealsClaimed += qty;
    } else if (g.status === "RESERVED" || g.status === "PICKUP_IN_PROGRESS") {
      mealsClaimed += qty;
    } else if (g.status === "CANCELLED") {
      cancelledClaims += count;
    } else if (g.status === "NO_SHOW" || g.status === "EXPIRED") {
      noShowOrExpiredClaims += count;
    }
  }

  // 14-day recovery trend.
  const trendMap = new Map<string, number>();
  for (let i = 13; i >= 0; i -= 1) {
    const day = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    trendMap.set(day.toISOString().slice(0, 10), 0);
  }
  for (const claim of recentCollected) {
    if (claim.collectedAt) {
      const key = claim.collectedAt.toISOString().slice(0, 10);
      if (trendMap.has(key)) trendMap.set(key, (trendMap.get(key) ?? 0) + claim.quantity);
    }
  }

  const expiredQuantity = Math.max(
    0,
    (expiredTotalAgg._sum.totalQuantity ?? 0) - (collectedOnExpiredAgg._sum.quantity ?? 0)
  );

  return {
    activeListings,
    mealsAvailable: mealsAvailableAgg._sum.availableQuantity ?? 0,
    mealsClaimed,
    mealsRecovered,
    successfulCollections,
    expiredQuantity,
    cancelledClaims,
    collectionSuccessRate: safeRatio(
      successfulCollections,
      successfulCollections + cancelledClaims + noShowOrExpiredClaims
    ),
    claimConversionRate: safeRatio(listingsWithClaims, totalListings),
    mealsRecoveredTrend: Array.from(trendMap.entries()).map(([date, meals]) => ({
      date: date.slice(5),
      meals,
    })),
    categoryBreakdown: categoryAgg
      .map((c) => ({ category: c.category, quantity: c._sum.totalQuantity ?? 0 }))
      .sort((a, b) => b.quantity - a.quantity),
  };
}

export type RecipientAnalytics = {
  activeClaims: number;
  pastCollections: number;
  mealsCollected: number;
  cancelledClaims: number;
  reliabilityPercent: number;
  collectionHistory: { date: string; meals: number }[];
};

export async function getRecipientAnalytics(recipientId: string): Promise<RecipientAnalytics> {
  const [claimGroups, recent] = await Promise.all([
    prisma.claim.groupBy({
      by: ["status"],
      where: { recipientId },
      _count: { _all: true },
      _sum: { quantity: true },
    }),
    prisma.claim.findMany({
      where: {
        recipientId,
        status: "COLLECTED",
        collectedAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
      },
      select: { quantity: true, collectedAt: true },
    }),
  ]);

  let active = 0;
  let pastCollections = 0;
  let mealsCollected = 0;
  let cancelled = 0;
  let reservedTotals = 0;

  for (const g of claimGroups) {
    const count = g._count._all;
    const qty = g._sum.quantity ?? 0;
    if (["RESERVED", "PICKUP_IN_PROGRESS", "REQUESTED"].includes(g.status)) {
      active += count;
    } else if (g.status === "COLLECTED") {
      pastCollections += count;
      mealsCollected += qty;
      reservedTotals += count;
    } else if (g.status === "CANCELLED") {
      cancelled += count;
    } else if (g.status === "NO_SHOW" || g.status === "EXPIRED") {
      reservedTotals += count;
    }
  }

  const trendMap = new Map<string, number>();
  for (let i = 13; i >= 0; i -= 1) {
    const day = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    trendMap.set(day.toISOString().slice(0, 10), 0);
  }
  for (const claim of recent) {
    if (claim.collectedAt) {
      const key = claim.collectedAt.toISOString().slice(0, 10);
      if (trendMap.has(key)) trendMap.set(key, (trendMap.get(key) ?? 0) + claim.quantity);
    }
  }

  return {
    activeClaims: active,
    pastCollections,
    mealsCollected,
    cancelledClaims: cancelled,
    reliabilityPercent: safeRatio(pastCollections, reservedTotals),
    collectionHistory: Array.from(trendMap.entries()).map(([date, meals]) => ({
      date: date.slice(5),
      meals,
    })),
  };
}

export type AdminAnalytics = {
  activeProviders: number;
  verifiedRecipients: number;
  pendingRecipients: number;
  totalUsers: number;
  activeListings: number;
  expiredListings: number;
  totalListings: number;
  mealsRecovered: number;
  expiredQuantity: number;
  publishedQuantity: number;
  cancelledClaims: number;
  noShowClaims: number;
  collectionRate: number;
  noShowRate: number;
  claimConversionRate: number;
  expiryRate: number;
  averageTimeToFirstClaimMinutes: number | null;
  mealsRecoveredTrend: { date: string; meals: number }[];
  statusBreakdown: { status: string; count: number }[];
};

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [
    userGroups,
    statusAgg,
    claimGroups,
    expiredTotalQtyAgg,
    collectedOnExpiredAgg,
    publishedQtyAgg,
    listingsWithClaim,
    firstClaims,
    recentCollected,
  ] = await Promise.all([
    prisma.user.groupBy({
      by: ["role", "verificationStatus"],
      _count: { _all: true },
    }),
    prisma.foodListing.groupBy({
      by: ["status"],
      _count: { status: true },
    }),
    prisma.claim.groupBy({
      by: ["status"],
      _count: { _all: true },
      _sum: { quantity: true },
    }),
    prisma.foodListing.aggregate({
      where: { status: "EXPIRED" },
      _sum: { totalQuantity: true },
    }),
    prisma.claim.aggregate({
      where: { listing: { status: "EXPIRED" }, status: "COLLECTED" },
      _sum: { quantity: true },
    }),
    prisma.foodListing.aggregate({
      where: { createdAt: { gte: thirtyDaysAgo } },
      _sum: { totalQuantity: true },
    }),
    prisma.foodListing.count({ where: { claims: { some: {} } } }),
    prisma.claim.findMany({
      where: { listing: { createdAt: { gte: thirtyDaysAgo } } },
      select: { createdAt: true, listingId: true, listing: { select: { createdAt: true } } },
      orderBy: { createdAt: "asc" },
      distinct: ["listingId"],
    }),
    prisma.claim.findMany({
      where: { status: "COLLECTED", collectedAt: { gte: fourteenDaysAgo } },
      select: { quantity: true, collectedAt: true },
    }),
  ]);

  let activeProviders = 0;
  let verifiedRecipients = 0;
  let pendingRecipients = 0;
  let totalUsers = 0;

  for (const u of userGroups) {
    const count = u._count._all;
    totalUsers += count;
    if (u.role === "PROVIDER") activeProviders += count;
    if (u.role === "RECIPIENT" && u.verificationStatus === "VERIFIED") verifiedRecipients += count;
    if (u.role === "RECIPIENT" && u.verificationStatus === "PENDING") pendingRecipients += count;
  }

  let activeListings = 0;
  let expiredListings = 0;
  let totalListings = 0;
  for (const s of statusAgg) {
    const count = s._count.status;
    totalListings += count;
    if (["AVAILABLE", "PARTIALLY_RESERVED", "FULLY_RESERVED", "PICKUP_IN_PROGRESS"].includes(s.status)) {
      activeListings += count;
    } else if (s.status === "EXPIRED") {
      expiredListings += count;
    }
  }

  let collectedCount = 0;
  let mealsRecovered = 0;
  let cancelledClaims = 0;
  let noShowClaims = 0;
  for (const c of claimGroups) {
    const count = c._count._all;
    const qty = c._sum.quantity ?? 0;
    if (c.status === "COLLECTED") {
      collectedCount += count;
      mealsRecovered += qty;
    } else if (c.status === "CANCELLED") {
      cancelledClaims += count;
    } else if (c.status === "NO_SHOW") {
      noShowClaims += count;
    }
  }

  // Average time-to-first-claim: first claim per listing within window.
  const firstClaimPerListing = new Map<string, number>();
  for (const claim of firstClaims) {
    const deltaMin =
      (claim.createdAt.getTime() - claim.listing.createdAt.getTime()) / 60_000;
    const prev = firstClaimPerListing.get(claim.listingId);
    if (prev === undefined || deltaMin < prev) {
      firstClaimPerListing.set(claim.listingId, deltaMin);
    }
  }
  const avgFirstClaim =
    firstClaimPerListing.size > 0
      ? Math.round(
          (Array.from(firstClaimPerListing.values()).reduce((a, b) => a + b, 0) /
            firstClaimPerListing.size) *
            10
        ) / 10
      : null;

  const trendMap = new Map<string, number>();
  for (let i = 13; i >= 0; i -= 1) {
    const day = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    trendMap.set(day.toISOString().slice(0, 10), 0);
  }
  for (const claim of recentCollected) {
    if (claim.collectedAt) {
      const key = claim.collectedAt.toISOString().slice(0, 10);
      if (trendMap.has(key)) trendMap.set(key, (trendMap.get(key) ?? 0) + claim.quantity);
    }
  }

  const confirmedClaims = collectedCount + cancelledClaims + noShowClaims;
  const expiredQuantity = Math.max(
    0,
    (expiredTotalQtyAgg._sum.totalQuantity ?? 0) - (collectedOnExpiredAgg._sum.quantity ?? 0)
  );
  const publishedQuantity = publishedQtyAgg._sum.totalQuantity ?? 0;

  return {
    activeProviders,
    verifiedRecipients,
    pendingRecipients,
    totalUsers,
    activeListings,
    expiredListings,
    totalListings,
    mealsRecovered,
    expiredQuantity,
    publishedQuantity,
    cancelledClaims,
    noShowClaims,
    collectionRate: safeRatio(collectedCount, confirmedClaims),
    noShowRate: safeRatio(noShowClaims, confirmedClaims),
    claimConversionRate: safeRatio(listingsWithClaim, totalListings),
    expiryRate: safeRatio(expiredQuantity, publishedQuantity),
    averageTimeToFirstClaimMinutes: avgFirstClaim,
    mealsRecoveredTrend: Array.from(trendMap.entries()).map(([date, meals]) => ({
      date: date.slice(5),
      meals,
    })),
    statusBreakdown: statusAgg
      .map((s) => ({ status: s.status, count: s._count.status }))
      .sort((a, b) => b.count - a.count),
  };
}
