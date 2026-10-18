import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { recipientPreferenceSchema } from "@/lib/validators";
import { ok, withApi } from "@/lib/api";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchRecipientProfileSchema = z.object({
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  preferences: recipientPreferenceSchema.optional(),
});

// GET /api/recipient/profile — profile + preferences (PRD §36/§38).
export const GET = withApi(async () => {
  const user = await requireRole("RECIPIENT", "PROVIDER", "ADMIN");

  const [profile, existingPreference] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        organisationName: true,
        verificationStatus: true,
        latitude: true,
        longitude: true,
        createdAt: true,
      },
    }),
    user.role === "RECIPIENT"
      ? prisma.recipientPreference.findUnique({ where: { userId: user.id } })
      : Promise.resolve(null),
  ]);

  let preference = existingPreference;
  if (user.role === "RECIPIENT" && !preference) {
    preference = await prisma.recipientPreference.create({ data: { userId: user.id } });
  }

  return ok({
    profile: profile
      ? { ...profile, createdAt: profile.createdAt.toISOString() }
      : null,
    preference,
  });
});

// PATCH /api/recipient/profile — update location and matching preferences.
export const PATCH = withApi(async (req: Request) => {
  const user = await requireRole("RECIPIENT");

  const body = await req.json();
  const { latitude, longitude, preferences } = patchRecipientProfileSchema.parse(body);

  if (latitude != null || longitude != null) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(latitude != null ? { latitude } : {}),
        ...(longitude != null ? { longitude } : {}),
      },
    });
  }

  let preference = null;
  if (preferences) {
    preference = await prisma.recipientPreference.upsert({
      where: { userId: user.id },
      update: {
        maxDistanceKm: preferences.maxDistanceKm,
        minimumQuantity: preferences.minimumQuantity,
        maximumQuantity: preferences.maximumQuantity,
        availableFrom: preferences.availableFrom || null,
        availableUntil: preferences.availableUntil || null,
      },
      create: {
        userId: user.id,
        maxDistanceKm: preferences.maxDistanceKm,
        minimumQuantity: preferences.minimumQuantity,
        maximumQuantity: preferences.maximumQuantity,
        availableFrom: preferences.availableFrom || null,
        availableUntil: preferences.availableUntil || null,
      },
    });
  }

  return ok({ preference, message: "Profile updated." });
});
