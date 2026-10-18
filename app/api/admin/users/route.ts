import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { ok, withApi } from "@/lib/api";
import type { Role, VerificationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const VALID_ROLES = new Set<Role>(["PROVIDER", "RECIPIENT", "ADMIN"]);
const VALID_STATUSES = new Set<VerificationStatus>([
  "PENDING",
  "VERIFIED",
  "REJECTED",
  "SUSPENDED",
]);

// GET /api/admin/users — user management list (PRD §38 admin, §43).
export const GET = withApi(async (req: Request) => {
  await requireRole("ADMIN");
  const url = new URL(req.url);
  const roleFilter = url.searchParams.get("role");
  const statusFilter = url.searchParams.get("status");
  const search = url.searchParams.get("q")?.trim();

  const validRole =
    roleFilter && VALID_ROLES.has(roleFilter as Role) ? (roleFilter as Role) : undefined;
  const validStatus =
    statusFilter && VALID_STATUSES.has(statusFilter as VerificationStatus)
      ? (statusFilter as VerificationStatus)
      : undefined;

  const users = await prisma.user.findMany({
    where: {
      ...(validRole ? { role: validRole } : {}),
      ...(validStatus ? { verificationStatus: validStatus } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { organisationName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      organisationName: true,
      verificationStatus: true,
      createdAt: true,
      _count: { select: { listings: true, claims: true } },
    },
  });

  return ok(users);
});
