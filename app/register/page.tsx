"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus, AlertTriangle, Building2, Store, HeartHandshake, Loader2, ArrowRight, Eye, EyeOff, Crosshair, CheckCircle2 } from "lucide-react";
import { registerSchema, type RegisterInput } from "@/lib/validators";
import { Logo } from "@/components/Logo";
import { BackButton } from "@/components/BackButton";
import { FadeContent } from "@/components/reactbits";

const inputClass =
  "block w-full rounded-lg border-0 bg-page/70 px-3.5 py-2.5 text-sm text-ink ring-1 ring-inset ring-zen-border placeholder:text-zen-faint focus:ring-2 focus:ring-inset focus:ring-primary";

export default function RegisterPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (status === "authenticated" && session?.user) {
      const role = session.user.role;
      let target = "/recipient/dashboard";
      if (role === "PROVIDER") target = "/provider/dashboard";
      else if (role === "ADMIN") target = "/admin";
      router.replace(target);
    }
  }, [status, session, router]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      organisationName: "",
      password: "",
      role: "PROVIDER",
    },
  });

  const role = watch("role");

  function captureLocation() {
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8_000 }
    );
  }

  async function onSubmit(data: RegisterInput) {
    setServerError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setServerError(json.message ?? "Registration failed.");
        return;
      }
      if (data.role === "RECIPIENT") {
        setPendingVerification(true);
      } else {
        router.push("/login");
      }
    } catch {
      setServerError("Network error — please try again.");
    }
  }

  if (pendingVerification) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center bg-page px-4 font-sans antialiased text-zen-text selection:bg-primary-faint selection:text-ink">
        <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center overflow-hidden">
          <div className="h-[420px] w-[620px] rounded-full bg-primary-faint/40 blur-[120px]" />
        </div>
        <FadeContent>
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-zen-border bg-white p-8 text-center shadow-soft">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary-hover via-primary to-primary-soft" aria-hidden />
            <span className="inline-flex rounded-2xl bg-amber-50 p-3 text-amber-700 ring-1 ring-amber-300" aria-hidden>
              <HeartHandshake className="h-7 w-7" />
            </span>
            <h1 className="mt-4 text-2xl font-serif font-bold text-ink">Almost there!</h1>
            <p className="mt-2 text-sm leading-relaxed text-zen-muted">
              Your recipient account was created. An administrator must verify
              your organisation before you can claim food. Sign in to check your
              verification status.
            </p>
            <div className="mt-6">
              <Link
                href="/login"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-page transition-all hover:bg-primary-hover shadow-subtle active:scale-[0.98]"
              >
                <span>Go to sign in</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </FadeContent>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-page px-4 py-10 font-sans antialiased text-zen-text selection:bg-primary-faint selection:text-ink">
      {/* Ambient palette glow (matches landing hero + login) */}
      <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center overflow-hidden">
        <div className="h-[420px] w-[620px] rounded-full bg-primary-faint/40 blur-[120px]" />
        <div className="absolute -top-10 right-10 h-64 w-64 rounded-full bg-warm/60 blur-[100px]" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="mb-6 flex justify-start">
          <BackButton fallbackHref="/" label="Back to home" />
        </div>
        <FadeContent>
          <div className="mb-6 flex flex-col items-center text-center">
            <Link href="/" aria-label="Get Fed home" className="transition-transform duration-200 hover:scale-[1.02]">
              <Logo size={52} />
            </Link>
            <div className="mt-4 inline-flex items-center rounded-full border border-primary/25 bg-page/80 px-3.5 py-1 text-xs font-mono font-bold uppercase tracking-wider text-primary">
              Create an Account
            </div>
            <h1 className="mt-2 text-2xl font-serif font-bold text-ink sm:text-3xl">
              Join <span className="text-primary italic font-serif">Get Fed</span>
            </h1>
            <p className="mt-1.5 text-sm text-zen-muted">
              Coordinate surplus food before the pickup window closes.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="relative space-y-4 overflow-hidden rounded-2xl border border-zen-border bg-white p-6 shadow-soft sm:p-8"
            noValidate
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary-hover via-primary to-primary-soft" aria-hidden />
            {serverError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden />
                <span>{serverError}</span>
              </p>
            )}

            {/* Role picker */}
            <fieldset>
              <legend className="mb-1.5 block text-sm font-medium text-zen-text">
                I am joining as
              </legend>
              <div className="grid grid-cols-2 gap-3">
                <label
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium transition-all ${
                    role === "PROVIDER"
                      ? "border-primary bg-primary/10 text-primary-hover font-semibold ring-1 ring-primary-soft"
                      : "border-zen-border bg-white text-zen-muted hover:border-zen-border-strong hover:bg-surface-soft"
                  }`}
                >
                  <input type="radio" value="PROVIDER" className="sr-only" {...register("role")} />
                  <Store className="h-5 w-5" aria-hidden />
                  Provider
                  <span className="text-[11px] font-normal text-zen-muted">I have surplus food</span>
                </label>
                <label
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium transition-all ${
                    role === "RECIPIENT"
                      ? "border-primary bg-primary/10 text-primary-hover font-semibold ring-1 ring-primary-soft"
                      : "border-zen-border bg-white text-zen-muted hover:border-zen-border-strong hover:bg-surface-soft"
                  }`}
                >
                  <input type="radio" value="RECIPIENT" className="sr-only" {...register("role")} />
                  <HeartHandshake className="h-5 w-5" aria-hidden />
                  Recipient
                  <span className="text-[11px] font-normal text-zen-muted">I collect surplus food</span>
                </label>
              </div>
              {role === "RECIPIENT" && (
                <p className="mt-2 text-xs text-amber-700">
                  Recipient organisations require admin verification before claiming.
                </p>
              )}
            </fieldset>

            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-zen-text">
                Your name
              </label>
              <input id="name" className={inputClass} placeholder="Priya Sharma" autoComplete="name" {...register("name")} />
              {errors.name && <p className="mt-1 text-xs text-rose-600" role="alert">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="organisationName" className="mb-1.5 block text-sm font-medium text-zen-text">
                <Building2 className="mr-1 inline h-4 w-4" aria-hidden />
                Organisation
              </label>
              <input
                id="organisationName"
                className={inputClass}
                placeholder={role === "PROVIDER" ? "Central Canteen" : "Sunshine NGO"}
                autoComplete="organization"
                {...register("organisationName")}
              />
              {errors.organisationName && (
                <p className="mt-1 text-xs text-rose-600" role="alert">{errors.organisationName.message}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-zen-text">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  className={inputClass}
                  placeholder="you@organisation.org"
                  autoComplete="email"
                  {...register("email")}
                />
                {errors.email && <p className="mt-1 text-xs text-rose-600" role="alert">{errors.email.message}</p>}
              </div>
              <div>
                <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-zen-text">
                  Phone
                </label>
                <input
                  id="phone"
                  type="tel"
                  className={inputClass}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  {...register("phone")}
                />
                {errors.phone && <p className="mt-1 text-xs text-rose-600" role="alert">{errors.phone.message}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-zen-text">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  className={`${inputClass} pr-10`}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zen-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600" role="alert">{errors.password.message}</p>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-zen-border bg-page/40 px-3.5 py-2.5 text-xs">
              <div className="text-zen-muted">
                {coords ? (
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    GPS anchored ({coords.latitude.toFixed(3)}, {coords.longitude.toFixed(3)})
                  </span>
                ) : (
                  <span>Anchor your campus GPS for instant distance matching</span>
                )}
              </div>
              <button
                type="button"
                onClick={captureLocation}
                disabled={locating}
                className="inline-flex items-center gap-1 rounded-lg border border-zen-border bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-soft transition-all"
              >
                {locating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5 text-primary" />
                )}
                <span>{coords ? "Update GPS" : "Use GPS"}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-page transition-all hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 shadow-subtle active:scale-[0.98]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  <span>Creating account…</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" aria-hidden />
                  <span>Create account</span>
                </>
              )}
            </button>

            <p className="text-center text-sm text-zen-muted">
              Already registered?{" "}
              <Link
                href="/login"
                className="font-semibold text-primary hover:text-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                Sign in
              </Link>
            </p>
          </form>
        </FadeContent>
      </div>
    </div>
  );
}
