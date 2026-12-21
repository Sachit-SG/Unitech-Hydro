import { rejectIfNotAdmin } from "@/lib/admin-auth";
import { apiErrorResponse } from "@/lib/api-error";
import { toCsv } from "@/lib/shareholder-csv";
import { listApprovedForExport, requireShareholderService } from "@/lib/shareholders";
export const dynamic = "force-dynamic";

/** Approved shareholders as CSV, built fresh on each request. No ID numbers, date of birth or shares. */
export async function GET(request: Request) {
  try {
    const unauthorized = await rejectIfNotAdmin(request);
    if (unauthorized) return unauthorized;
    requireShareholderService();
    const rows = await listApprovedForExport();
    const csv = toCsv(
      ["Name", "Address", "Phone", "Register serial", "Show in public search", "Approved on"],
      rows.map((r) => [r.name, r.address, r.contact, r.register_serial ?? "", r.public_consent ? "Yes" : "No", r.reviewed_at ? new Date(r.reviewed_at as string).toISOString().slice(0, 10) : ""]),
    );
    const date = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="approved-shareholders-${date}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) { return apiErrorResponse(err, "admin-shareholders-export"); }
}
