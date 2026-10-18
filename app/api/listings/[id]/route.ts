import { prisma } from "@/lib/prisma";
import { requireUser, requireRole } from "@/lib/session";
import { updateListingSchema } from "@/lib/validators";
import { ok, fail, ERROR_CODES, withApi } from "@/lib/api";
import { getListing, updateListing } from "@/services/listing.service";
import { haversineDistanceKm } from "@/lib/distance";

export const dynamic = "force-dynamic";

// GET /api/listings/:id — single listing (PRD §38).
// Recipients may only see discoverable listings; providers see their own
// regardless of status; admins see everything.
export const GET = withApi<{ params: { id: string } }>(async (_req, { params }) => {
  const user = await requireUser();
  const listing = await getListing(params.id);
  if (!listing) {
    return fail(ERROR_CODES.NOT_FOUND, "Listing not found.", 404);
  }

  const [myClaim, provider, claimCount] = await Promise.all([
    prisma.claim.findFirst({
      where: {
        listingId: listing.id,
        recipientId: user.id,
        status: { in: ["RESERVED", "PICKUP_IN_PROGRESS", "COLLECTED"] },
      },
      select: { id: true, quantity: true, status: true },
    }),
    prisma.user.findUnique({
      where: { id: listing.providerId },
      select: { organisationName: true, latitude: true, longitude: true },
    }),
    prisma.claim.count({ where: { listingId: listing.id } }),
  ]);

  const isOwner = listing.providerId === user.id;
  const isAdmin = user.role === "ADMIN";
  const isDiscoverable = ["AVAILABLE", "PARTIALLY_RESERVED"].includes(listing.status);

  if (!isOwner && !isAdmin && !isDiscoverable && !myClaim) {
    return fail(ERROR_CODES.NOT_FOUND, "Listing not found.", 404);
  }

  const url = new URL(_req.url);
  const latParam = url.searchParams.get("latitude");
  const lngParam = url.searchParams.get("longitude");
  const lat = latParam != null && latParam !== "" ? Number(latParam) : NaN;
  const lng = lngParam != null && lngParam !== "" ? Number(lngParam) : NaN;
  const distanceKm =
    Number.isFinite(lat) && Number.isFinite(lng) && provider
      ? Math.round(
          haversineDistanceKm(
            { latitude: lat, longitude: lng },
            { latitude: listing.latitude, longitude: listing.longitude }
          ) * 10
        ) / 10
      : null;

  return ok({
    listing: {
      ...listing,
      preparedAt: listing.preparedAt.toISOString(),
      availableFrom: listing.availableFrom.toISOString(),
      pickupDeadline: listing.pickupDeadline.toISOString(),
      createdAt: listing.createdAt.toISOString(),
      updatedAt: listing.updatedAt.toISOString(),
    },
    providerOrganisation: provider?.organisationName ?? "Unknown provider",
    distanceKm,
    myClaim,
    claimCount,
  });
});

// PATCH /api/listings/:id — provider edits own listing (PRD §38/§47).
export const PATCH = withApi<{ params: { id: string } }>(async (req, { params }) => {
  const user = await requireRole("PROVIDER");
  const body = await req.json();
  const input = updateListingSchema.parse(body);
  const listing = await updateListing(params.id, user.id, input);
  return ok({ listing, message: "Listing updated." });
});
