import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { ShareholderForm } from "@/components/shareholders/shareholder-form";
import { PlantProfile } from "@/components/shareholders/plant-profile";
import { shareholderFeatureEnabled, shareholderDirectoryEnabled } from "@/lib/shareholders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shareholder Form", description: "Submit shareholder details and search the approved shareholder directory.", robots: { index: false, follow: false } };
export default function FormPage() {
  return (
    <PageShell title="Shareholder services">
      <div className="lg:grid lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-7">
          <ShareholderForm enabled={shareholderFeatureEnabled()} directoryEnabled={shareholderDirectoryEnabled()} />
        </div>
        <aside aria-label="About the plant" className="pb-4 lg:col-span-5 lg:py-14">
          <div className="max-w-md lg:sticky lg:top-28 lg:max-w-none">
            <PlantProfile />
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
