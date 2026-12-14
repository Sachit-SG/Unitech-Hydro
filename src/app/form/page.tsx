import type { Metadata } from "next";
import Image from "next/image";
import { PageShell } from "@/components/page-shell";
import { ShareholderForm } from "@/components/shareholders/shareholder-form";
import { shareholderFeatureEnabled, shareholderDirectoryEnabled } from "@/lib/shareholders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shareholder Form", description: "Submit shareholder details and search the approved shareholder directory.", robots: { index: false, follow: false } };
export default function FormPage() {
  return (
    <PageShell title="Shareholder services">
      <ShareholderForm
        enabled={shareholderFeatureEnabled()}
        directoryEnabled={shareholderDirectoryEnabled()}
        aside={
          // Paper colour is baked in as the page's glacier tone, so the sketch has no visible box.
          // unoptimized keeps that exact colour instead of letting the image optimizer re-encode it.
          <Image
            src="/images/shareholders/headworks-sketch.webp"
            alt="Pen-and-ink sketch of the Upper Phawa Khola headworks and settling channel"
            width={880}
            height={1320}
            unoptimized
            className="block h-auto w-full"
          />
        }
      />
    </PageShell>
  );
}
