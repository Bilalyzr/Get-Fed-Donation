import crypto from "crypto";
import { NextResponse } from "next/server";
import { expireOverdueListings, sendPickupReminders } from "@/lib/expiry";
import { cleanupTrackingSessions } from "@/services/tracking.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ---------------------------------------------------------------------------
// GET /api/cron/expiry — Vercel Cron entrypoint (PRD §17/§26).
// Runs ~every minute in production via vercel.json. Secured with CRON_SECRET
// (Authorization: Bearer <CRON_SECRET>) when configured; Vercel Cron calls
// include this header automatically when CRON_SECRET env is set.
// ---------------------------------------------------------------------------

function verifyBearerSecret(authHeader: string | null, secret: string): boolean {
  if (!authHeader) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authHeader);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function GET(req: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", message: "CRON_SECRET is not configured." },
      { status: 401 }
    );
  }
  if (secret) {
    const auth = req.headers.get("authorization");
    if (!verifyBearerSecret(auth, secret)) {
      return NextResponse.json(
        { success: false, code: "UNAUTHORIZED", message: "Invalid cron secret." },
        { status: 401 }
      );
    }
  }

  try {
    const [expiry, reminders, trackingCleanup] = await Promise.all([
      expireOverdueListings(),
      sendPickupReminders(),
      cleanupTrackingSessions(),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        expiredListings: expiry.processed,
        remindersSent: reminders.sent,
        trackingSessionsStopped: trackingCleanup.stopped,
      },
    });
  } catch (error) {
    console.error("[cron] expiry run failed:", error);
    return NextResponse.json(
      { success: false, code: "INTERNAL_ERROR", message: "Cron run failed." },
      { status: 500 }
    );
  }
}
