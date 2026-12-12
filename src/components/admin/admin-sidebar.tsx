"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { AdminLogoutButton } from "@/components/admin/admin-logout-button";

const navItems = [
  { tab: "gallery", label: "Gallery" },
  { tab: "blog", label: "Blog" },
  { tab: "news", label: "News" },
  { tab: "popup", label: "Popup" },
  { tab: "shareholders", label: "Shareholders" },
] as const;

function resolveTab(raw: string | null): string {
  if (raw === "dashboard" || raw === "about") return "gallery";
  if (raw && navItems.some((item) => item.tab === raw)) return raw;
  return "gallery";
}

export function AdminSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = resolveTab(searchParams.get("tab"));
  const onAdmin = pathname === "/admin" || pathname?.startsWith("/admin/");

  return (
    <aside className="relative z-40 flex w-full flex-col bg-brand-blue text-white md:fixed md:inset-y-0 md:left-0 md:w-56">
      <div className="border-b border-white/10 px-5 py-4 md:py-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-cyan">
          Unitech
        </p>
        <p className="mt-1 font-heading text-lg font-bold tracking-tight text-white">
          Admin
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 px-3 py-3 md:flex-1 md:flex-col md:gap-0.5 md:py-4" aria-label="Admin navigation">
        {navItems.map((item) => {
          const isActive = onAdmin && activeTab === item.tab;
          return (
            <Link
              key={item.tab}
              href={`/admin?tab=${item.tab}`}
              className={cn(
                "block rounded-[4px] px-3 py-2.5 text-sm font-medium transition-colors",
                isActive ?
                  "bg-white/10 text-brand-cyan"
                : "text-white/70 hover:bg-white/5 hover:text-white",
              )}
              aria-current={isActive ? "page" : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-3 py-3">
        <AdminLogoutButton />
      </div>
    </aside>
  );
}
