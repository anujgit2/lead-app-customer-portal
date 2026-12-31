"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Copy,
  Loader2,
  Mail,
  Phone,
  Save,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/PageShell";
import { Notice } from "@/components/portal/Notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/store/auth.store";
import { parseApiError } from "@/lib/api-error";
import { cn, formatDate, getInitials } from "@/lib/utils";
import type { User as UserType } from "@/types";

// ─── Schemas ──────────────────────────────────────────────────────────────────

const personalSchema = z.object({
  firstName: z.string().min(1, "Required"),
  lastName: z.string().min(1, "Required"),
  phone: z.string().regex(/^[+]?[\d\s\-().]{10,15}$/, "Invalid number"),
});

type PersonalFormData = z.infer<typeof personalSchema>;

function errorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message) || fallback;
  }
  return fallback;
}

function memberSinceLabel(createdAt?: string): string {
  if (!createdAt) return "—";
  try {
    return formatDate(createdAt);
  } catch {
    return "—";
  }
}

// ─── Header and identity ──────────────────────────────────────────────────────

/**
 * Share of the account's security checks that are done. Only checks the API
 * actually reports are counted, so the score never claims more than we know.
 */
function securityScore(profile: UserType): { percent: number; mobileVerified: boolean } {
  const checks = [profile.emailVerified, profile.phoneVerified];
  const done = checks.filter(Boolean).length;
  return { percent: Math.round((done / checks.length) * 100), mobileVerified: !!profile.phoneVerified };
}

function VerificationPill({ verified }: { verified?: boolean }) {
  return (
    <span className={cn("pill shrink-0", verified ? "ok" : "warn")}>{verified ? "Verified" : "Unverified"}</span>
  );
}

function DetailTile({
  icon: Icon,
  label,
  value,
  trailing,
  mono,
}: {
  icon: typeof Mail;
  label: string;
  value: string;
  trailing?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-[7px] border border-border bg-muted/40 p-3">
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 truncate">{label}</span>
        {trailing}
      </div>
      <p className={cn("truncate text-[13px] font-medium", mono && "font-mono text-xs")} title={value}>
        {value}
      </p>
    </div>
  );
}

function IdentityCard({ profile }: { profile: UserType }) {
  const fullName = [profile.firstName, profile.middleName, profile.lastName].filter(Boolean).join(" ");
  const memberSince = memberSinceLabel(profile.memberSince ?? profile.createdAt);
  const accountId = profile.accountId ?? "";

  const copyAccountId = async () => {
    if (!accountId) return;
    try {
      await navigator.clipboard.writeText(accountId);
      toast.success("Account ID copied");
    } catch {
      toast.error("Couldn’t copy the account ID");
    }
  };

  return (
    <section className="ap-card-edge" aria-labelledby="identity-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="h-11 w-11 shrink-0">
            <AvatarFallback className="bg-primary text-sm text-primary-foreground">
              {getInitials(profile.firstName, profile.lastName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="identity-heading" className="truncate text-[15px] font-semibold leading-[22px] tracking-tight">
                {fullName || "—"}
              </h2>
              {profile.status && (
                <span className={cn("pill", profile.status === "ACTIVE" ? "ok" : "neu")}>{profile.status}</span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Member since {memberSince}</p>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => void copyAccountId()} disabled={!accountId}>
          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
          Copy account ID
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <DetailTile
          icon={Mail}
          label="Email address"
          value={profile.email || "—"}
          trailing={<VerificationPill verified={profile.emailVerified} />}
        />
        <DetailTile
          icon={Phone}
          label="Mobile number"
          value={profile.phone || "Not added"}
          trailing={profile.phone ? <VerificationPill verified={profile.phoneVerified} /> : undefined}
        />
        <DetailTile icon={CalendarDays} label="Member since" value={memberSince} />
        <DetailTile icon={User} label="Account ID" value={accountId || "Not assigned"} mono />
      </div>
    </section>
  );
}

// ─── Section shell ────────────────────────────────────────────────────────────

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ap-card-edge" aria-labelledby={id}>
      <div className="mb-4">
        <h2 id={id} className="text-[15px] font-semibold leading-[22px] tracking-tight">
          {title}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

// ─── Personal details: name and phone, saved together ─────────────────────────

function PersonalContactSection({ profile }: { profile: UserType }) {
  const { setUser } = useAuthStore();
  const queryClient = useQueryClient();

  const values = {
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    phone: profile.phone ?? "",
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PersonalFormData>({
    resolver: zodResolver(personalSchema),
    defaultValues: values,
  });

  useEffect(() => {
    reset({
      firstName: profile.firstName ?? "",
      lastName: profile.lastName ?? "",
      phone: profile.phone ?? "",
    });
  }, [profile.firstName, profile.lastName, profile.phone, reset]);

  const onSubmit = async (data: PersonalFormData) => {
    try {
      const updated = await authService.updateProfile(data);
      setUser(updated);
      queryClient.setQueryData(["profile"], updated);
      toast.success("Details updated");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Failed to update your details"));
    }
  };

  return (
    <Section
      id="personal-heading"
      title="Personal details"
      description="The name on your loan applications and the mobile number we use to reach you. Save them together."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field">
            <Label htmlFor="firstName">First name</Label>
            <Input id="firstName" error={!!errors.firstName} {...register("firstName")} />
            {errors.firstName && <span className="err">{errors.firstName.message}</span>}
          </div>
          <div className="field">
            <Label htmlFor="lastName">Last name</Label>
            <Input id="lastName" error={!!errors.lastName} {...register("lastName")} />
            {errors.lastName && <span className="err">{errors.lastName.message}</span>}
          </div>

          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="email">Email address</Label>
              {profile.emailVerified && <span className="pill ok">Verified</span>}
            </div>
            <Input id="email" type="email" value={profile.email ?? ""} readOnly />
            <span className="text-xs text-muted-foreground">Email cannot be changed here.</span>
          </div>
          <div className="field">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="phone">Mobile number</Label>
              {profile.phone && <VerificationPill verified={profile.phoneVerified} />}
            </div>
            <Input id="phone" type="tel" error={!!errors.phone} {...register("phone")} />
            {errors.phone ? (
              <span className="err">{errors.phone.message}</span>
            ) : (
              <span className="text-xs text-muted-foreground">Changing the number marks it unverified.</span>
            )}
          </div>
        </div>

        {!profile.phoneVerified && (
          <Notice tone="warn" title="Verify your mobile number">
            Required for EMI reminders and disbursal OTPs. Sending the code isn’t available yet.
          </Notice>
        )}

        <div className="flex justify-end">
          <Button type="submit" loading={isSubmitting} disabled={!isDirty} className="w-full gap-2 sm:w-auto">
            <Save aria-hidden="true" className="h-4 w-4" />
            Save changes
          </Button>
        </div>
      </form>
    </Section>
  );
}

// ─── Account page ─────────────────────────────────────────────────────────────

export function ProfilePage() {
  const { user: storeUser, setUser } = useAuthStore();

  const { data: profile, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["profile"],
    queryFn: () => authService.getProfile(),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (profile) setUser(profile);
  }, [profile, setUser]);

  const displayUser = profile ?? storeUser;
  const loadingFirst = isLoading && !displayUser;
  const score = displayUser ? securityScore(displayUser) : null;

  return (
    <PageShell width="detail" className="gap-4">
      <div className="head">
        <div>
          <h1>Account &amp; security</h1>
          <p>Manage your personal details, contact verification and login credentials.</p>
        </div>
        {score && (
          <span className={cn("pill", score.mobileVerified ? "ok" : "warn")} data-testid="security-score">
            Security: {score.percent}%{score.mobileVerified ? "" : " · Verify mobile"}
          </span>
        )}
      </div>

      {isError && !displayUser ? (
        <Notice tone="bad" title="We couldn’t load your account." testId="profile-load-error">
          <button
            type="button"
            onClick={() => {
              void refetch();
            }}
            className="font-semibold underline underline-offset-[3px] hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Try again
          </button>
          {error ? <span className="block">{parseApiError(error).message}</span> : null}
        </Notice>
      ) : null}

      {loadingFirst ? (
        <>
          <section className="ap-card-edge" aria-busy="true">
            <div className="flex items-center gap-3">
              <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-muted" />
              <span className="min-w-0 flex-1 space-y-2">
                <span className="block h-3.5 w-2/3 animate-pulse rounded bg-muted" />
                <span className="block h-3 w-1/3 animate-pulse rounded bg-muted" />
              </span>
            </div>
          </section>
          <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
            <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
            <span className="text-sm">Loading account…</span>
          </div>
        </>
      ) : displayUser ? (
        <>
          <IdentityCard profile={displayUser} />
          <div className="grid items-start gap-4">
            <div className="flex flex-col gap-4">
              <PersonalContactSection profile={displayUser} />
            </div>
          </div>
        </>
      ) : null}
    </PageShell>
  );
}
