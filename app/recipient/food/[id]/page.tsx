"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Clock3,
  MapPin,
  Utensils,
  Navigation,
  AlertTriangle,
  ShieldAlert,
  QrCode,
  ArrowLeft,
  Building2,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { CountdownTimer } from "@/components/CountdownTimer";
import { ClaimModal } from "@/components/ClaimModal";
import { MapViewDynamic } from "@/components/MapView";

type Detail = {
  listing: {
    id: string;
    foodName: string;
    description: string;
    category: string;
    totalQuantity: number;
    availableQuantity: number;
    unit: string;
    preparedAt: string;
    availableFrom: string;
    pickupDeadline: string;
    pickupAddress: string;
    latitude: number;
    longitude: number;
    status: string;
    allergenNotes: string | null;
    packagingType: string | null;
    notes: string | null;
  };
  providerOrganisation: string;
  distanceKm: number | null;
  myClaim: { id: string; quantity: number; status: string } | null;
};

export default function FoodDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/listings/${params.id}`);
      const json = await res.json();
      if (json.success && json.data.listing) {
        setData(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="skeleton h-8 w-48 rounded-xl" />
        <div className="skeleton h-80 rounded-3xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-zen-border bg-white p-12 text-center shadow-subtle">
        <h2 className="font-serif text-lg font-bold text-ink">Listing Unavailable</h2>
        <p className="mt-1 text-xs text-zen-muted">
          This surplus batch is no longer active or has been removed.
        </p>
        <Link
          href="/recipient/food"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-primary-hover transition-colors"
        >
          <span>Back to Discovery</span>
        </Link>
      </div>
    );
  }

  const l = data.listing;
  const verified = session?.user?.verificationStatus === "VERIFIED";
  const claimable =
    ["AVAILABLE", "PARTIALLY_RESERVED"].includes(l.status) &&
    l.availableQuantity > 0 &&
    new Date(l.pickupDeadline).getTime() > Date.now();
  const directionsUrl = `https://www.openstreetmap.org/directions?to=${l.latitude}%2C${l.longitude}#map=15/${l.latitude}/${l.longitude}`;
  const availablePct =
    l.totalQuantity > 0
      ? Math.max(0, Math.min(100, Math.round((l.availableQuantity / l.totalQuantity) * 100)))
      : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/recipient/food"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-zen-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Surplus Discovery</span>
        </Link>
      </div>

      <div className="rounded-3xl border border-zen-border bg-white p-6 sm:p-8 shadow-subtle space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-serif font-bold text-ink">{l.foodName}</h1>
              <StatusBadge status={l.status} size="md" />
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-mono text-zen-muted">
              <Building2 className="h-3.5 w-3.5 text-primary" />
              <span>Provided by <strong className="text-ink">{data.providerOrganisation}</strong></span>
            </p>
          </div>
          {data.distanceKm != null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary-faint/60 px-3 py-1 text-xs font-mono font-bold text-primary">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              {data.distanceKm} km away
            </span>
          )}
        </div>

        <p className="text-sm leading-relaxed text-zen-text font-sans">{l.description}</p>

        {/* Portion Availability Bar */}
        <div className="rounded-2xl border border-zen-border bg-page/40 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="flex items-center gap-1.5 font-bold text-ink">
              <Utensils className="h-4 w-4 text-primary" aria-hidden />
              <span>
                {l.availableQuantity} of {l.totalQuantity} {l.unit.toLowerCase()} available
              </span>
            </span>
            <span className="text-primary font-semibold">{availablePct}% remaining</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-soft">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${availablePct}%` }}
            />
          </div>
        </div>

        <dl className="grid gap-4 text-xs font-mono sm:grid-cols-2 pt-2 border-t border-zen-border">
          <div className="flex items-start gap-2.5">
            <Clock3 className="mt-0.5 h-4 w-4 text-primary shrink-0" aria-hidden />
            <div>
              <dt className="font-serif font-bold text-ink text-sm">Pickup Deadline</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2 text-zen-text">
                {new Date(l.pickupDeadline).toLocaleString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
                <CountdownTimer deadline={l.pickupDeadline} expiredLabel="Window closed" />
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 text-primary shrink-0" aria-hidden />
            <div>
              <dt className="font-serif font-bold text-ink text-sm">Pickup Service Dock</dt>
              <dd className="mt-1 text-zen-text">{l.pickupAddress}</dd>
            </div>
          </div>

          <div>
            <dt className="font-serif font-bold text-ink text-sm">Prepared Timestamp</dt>
            <dd className="mt-1 text-zen-text">
              {new Date(l.preparedAt).toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </dd>
          </div>

          {l.packagingType && (
            <div>
              <dt className="font-serif font-bold text-ink text-sm">Packaging Format</dt>
              <dd className="mt-1 text-zen-text font-sans">{l.packagingType}</dd>
            </div>
          )}

          {l.allergenNotes && (
            <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <dt className="font-serif font-bold text-amber-900 text-xs flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden />
                <span>Allergen & Dietary Declarations</span>
              </dt>
              <dd className="mt-1 text-xs text-amber-900 font-sans">{l.allergenNotes}</dd>
            </div>
          )}

          {l.notes && (
            <div className="sm:col-span-2">
              <dt className="font-serif font-bold text-ink text-sm">Pickup Instructions</dt>
              <dd className="mt-1 text-zen-text font-sans">{l.notes}</dd>
            </div>
          )}
        </dl>

        <div className="overflow-hidden rounded-2xl border border-zen-border">
          <MapViewDynamic
            center={{ latitude: l.latitude, longitude: l.longitude }}
            markers={[
              {
                id: l.id,
                latitude: l.latitude,
                longitude: l.longitude,
                label: l.foodName,
                sublabel: l.pickupAddress,
              },
            ]}
            height="220px"
            zoom={15}
          />
        </div>
      </div>

      {/* Actions */}
      {data.myClaim ? (
        <div className="rounded-3xl border border-primary/30 bg-primary-faint/40 p-6 shadow-subtle flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-serif text-base font-bold text-ink">
              You reserved {data.myClaim.quantity} {l.unit.toLowerCase()}
            </p>
            <p className="mt-0.5 text-xs font-mono text-zen-muted">
              Status: {data.myClaim.status.replace(/_/g, " ")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/recipient/tracking/${data.myClaim.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zen-border bg-white px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface-soft transition-all"
            >
              <Navigation className="h-4 w-4 text-primary" />
              <span>Live Track</span>
            </Link>
            <Link
              href={`/recipient/qr?claim=${data.myClaim.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white shadow-soft hover:bg-primary-hover transition-all"
            >
              <QrCode className="h-4 w-4" />
              <span>Show Pickup QR</span>
            </Link>
          </div>
        </div>
      ) : !verified ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden />
          <p className="text-xs leading-relaxed">
            Your organisation must be verified by an administrator before you can claim food.
          </p>
        </div>
      ) : claimable ? (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setClaiming(true)}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-white shadow-soft hover:bg-primary-hover active:scale-[0.99] transition-all"
          >
            <Utensils className="h-4 w-4" aria-hidden />
            <span>Reserve Portions Now</span>
          </button>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-zen-border bg-white px-5 py-3.5 text-sm font-semibold text-ink shadow-subtle hover:bg-surface-soft transition-all"
          >
            <Navigation className="h-4 w-4 text-primary" aria-hidden />
            <span>Open Route</span>
          </a>
        </div>
      ) : (
        <p className="rounded-2xl border border-zen-border bg-white p-6 text-center text-xs font-mono text-zen-muted">
          This listing is {l.status.toLowerCase().replace(/_/g, " ")} and can no longer be claimed.
        </p>
      )}

      {claiming && (
        <ClaimModal
          food={{
            id: l.id,
            foodName: l.foodName,
            category: l.category,
            totalQuantity: l.totalQuantity,
            availableQuantity: l.availableQuantity,
            unit: l.unit,
            preparedAt: l.preparedAt,
            pickupDeadline: l.pickupDeadline,
            pickupAddress: l.pickupAddress,
            providerOrganisation: data.providerOrganisation,
            distanceKm: data.distanceKm,
            status: l.status,
          }}
          onClose={() => setClaiming(false)}
          onClaimed={(claimId) => {
            setClaiming(false);
            router.push(`/recipient/qr?claim=${claimId}`);
          }}
        />
      )}
    </div>
  );
}
