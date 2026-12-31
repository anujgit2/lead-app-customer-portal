"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Files,
  User,
  Users,
  LogOut,
  Menu,
  X,
  Loader2,
  Briefcase,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth.store";
import { authService } from "@/services/auth.service";
import { getInitials } from "@/lib/utils";
import { isIdleLocked, subscribeIdleLock } from "@/lib/idle-lock";
import { clearFullSession, hasAccessToken, subscribeAuthStorage } from "@/lib/session";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { BUSINESS_LOAN_HREF, useBusinessLoanEntry } from "@/features/loan-application/useBusinessLoanEntry";

// Overview (dashboard) is hidden from the menu; its route still exists.
type NavItem = {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Loan types grouped under one menu; the parent href is the Apply for loan page. */
  children?: { label: string; href: string }[];
};

const NAV_ITEMS: NavItem[] = [
  {
    label: "Apply for loan",
    href: "/apply-for-loan/",
    icon: Briefcase,
    children: [
      { label: "Business loan", href: "/apply-for-loan/business/" },
      { label: "Personal loan", href: "/apply-for-loan/personal/" },
      { label: "Existing applications", href: "/applications/" },
    ],
  },
  { label: "Profiles", href: "/profiles", icon: Users },
  { label: "Documents", href: "/documents/dashboard/", icon: Files },
];

/** Exact-section match: "/profile" is active on /profile but not on /profiles. */
function isNavActive(pathname: string, href: string): boolean {
  const current = pathname.replace(/\/+$/, "");
  const base = href.replace(/\/+$/, "");
  return current === base || current.startsWith(`${base}/`);
}

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const businessLoan = useBusinessLoanEntry();
  const authorized = useSyncExternalStore(subscribeAuthStorage, hasAccessToken, () => false);
  const sessionLocked = useSyncExternalStore(subscribeIdleLock, isIdleLocked, () => false);

  useEffect(() => {
    // Read storage directly: the hydration snapshot is always `false`.
    // A locked session has no token on purpose — keep this page mounted.
    if (sessionLocked || hasAccessToken()) return;
    clearFullSession();
    router.replace("/auth/login");
  }, [router, authorized, sessionLocked]);

  const handleLogout = async () => {
    await authService.logout();
    toast.success("Logged out successfully");
    router.push("/");
  };

  const initials = user ? getInitials(user.firstName, user.lastName) : "U";

  if (!authorized && !sessionLocked) {
    return (
      <div className="grid min-h-screen place-items-center bg-background" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="sr-only">Checking your session</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-40 bg-background px-3 pb-2 pt-3 sm:px-5">
      <header className="relative mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-2 rounded-full border border-border bg-card px-2 shadow-md min-[901px]:px-3">
        <div className="flex min-w-0 items-center gap-2 min-[901px]:gap-4">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="min-[901px]:hidden [&_svg]:size-5"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </Button>

          <Link href="/dashboard" aria-label="Loantris home" className="flex min-w-0 items-center text-foreground">
            <img src="/brand/loantris-primary.svg" alt="Loantris" width={141} height={32} className="h-6 w-auto shrink-0" />
          </Link>

          <nav
            className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1 min-[901px]:flex"
            aria-label="Main"
          >
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              const pillClass = cn(
                "inline-flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150",
                active
                  ? "bg-primary-soft text-primary-soft-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              );
              if (item.children) {
                return (
                  <DropdownMenu key={item.href}>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className={pillClass} aria-current={active ? "page" : undefined}>
                        {item.label}
                        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {item.children.map((child) => (
                        <DropdownMenuItem
                          key={child.href}
                          onSelect={() => {
                            if (child.href === BUSINESS_LOAN_HREF) void businessLoan.open();
                            else router.push(child.href);
                          }}
                        >
                          {child.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={item.href === "/profiles" ? false : undefined}
                  aria-current={active ? "page" : undefined}
                  className={pillClass}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Account menu">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <div className="px-2.5 py-2">
                <p className="text-sm font-medium">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile">
                  <User className="h-4 w-4" />
                  Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem className="text-danger-strong" onSelect={() => void handleLogout()}>
                <LogOut className="h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-[70] min-[901px]:hidden">
          <div
            className="absolute inset-0 bg-[hsl(200_40%_6%/0.5)]"
            onClick={() => setMobileOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-72 flex-col gap-5 overflow-y-auto bg-card p-5 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <Link href="/dashboard" aria-label="Loantris home" className="flex items-center" onClick={() => setMobileOpen(false)}>
                <img src="/brand/loantris-primary.svg" alt="Loantris" width={141} height={32} className="h-6 w-auto shrink-0" />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="[&_svg]:size-5"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
              >
                <X />
              </Button>
            </div>
            <nav className="flex flex-col gap-0.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname.startsWith(item.href);
                const linkClass = cn(
                  "inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium",
                  active
                    ? "bg-primary-soft text-primary-soft-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                );
                return (
                  <React.Fragment key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={item.href === "/profiles" ? false : undefined}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={linkClass}
                    >
                      <item.icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                    {item.children
                      ? item.children.map((child) => (
                          <Link
                            key={child.href}
                            href={child.href}
                            onClick={(event) => {
                              setMobileOpen(false);
                              if (child.href === BUSINESS_LOAN_HREF) {
                                event.preventDefault();
                                void businessLoan.open();
                              }
                            }}
                            className="inline-flex h-9 items-center rounded-md pl-9 pr-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            {child.label}
                          </Link>
                        ))
                      : null}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <main>
        <div className="mx-auto max-w-screen-2xl">{children}</div>
      </main>
      {businessLoan.dialog}
    </div>
  );
}
