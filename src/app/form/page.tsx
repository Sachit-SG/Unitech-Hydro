import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { ShareholderForm } from "@/components/shareholders/shareholder-form";
import { shareholderFeatureEnabled, shareholderDirectoryEnabled } from "@/lib/shareholders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shareholder Form", description: "Submit shareholder details and search the approved shareholder directory.", robots: { index: false, follow: false } };
export default function FormPage() {
  return <PageShell title="Shareholder services"><ShareholderForm enabled={shareholderFeatureEnabled()} directoryEnabled={shareholderDirectoryEnabled()} /></PageShell>;
}
