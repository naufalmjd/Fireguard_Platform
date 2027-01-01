import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileJson, FileSpreadsheet, FileText, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Empty, Gate, Load, PageHeader, Panel, Table, Td, Th } from "@/components/common";
import { RegionSelect } from "@/components/region-select";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { useOverview, useReports } from "@/hooks/queries";
import { download, send } from "@/lib/api";
import { bytes, day, stamp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { saveFile } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import type { Report } from "@/types";

type Format = Report["format"];
const ABOUT: Record<Format, string> = {
  pdf: "Summary briefing with fire activity, monthly history, risk, vegetation, sources and caveats.",
  csv: "One row per sample cell with its forecast and latest environmental conditions.",
  geojson: "Sample cells and up to 50,000 detections formatted for GIS software.",
};
const ICON = { pdf: FileText, csv: FileSpreadsheet, geojson: FileJson };

function Form() {
  const { t } = useT();
  const [url, setUrl] = useSearchParams();
  const region = url.get("region") ? Number(url.get("region")) : null;
  const setRegion = (r: number | null) => setUrl(r != null ? { region: String(r) } : {}, { replace: true });

  const latest = useOverview().data?.latest_detection?.slice(0, 10), client = useQueryClient(), [format, setFormat] = useState<Format>("pdf");
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), end = to || latest || "", start = from || (end ? `${+end.slice(0, 4) - 1}${end.slice(4)}`.replace("-02-29", "-02-28") : "");
  const make = useMutation({
    mutationFn: async () => { const r = await send<Report>("POST", "/reports", { region_id: region, period_start: start, period_end: end, format }); await fetchReport(r); return r; },
    onSuccess: (r) => { toast.success(`${r.title} created and downloaded`); client.invalidateQueries({ queryKey: ["reports"] }); },
    onError: (e) => toast.error(e.message),
  });
  const wrong = start && end && end < start;
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); make.mutate(); }}>
      <div><Label htmlFor="r-region">{t("Region")}</Label><RegionSelect id="r-region" value={region} onChange={setRegion} /></div>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <div><Label htmlFor="r-from">{t("From")}</Label><Input id="r-from" type="date" min="2015-01-01" value={start} onChange={(e) => setFrom(e.target.value)} required /></div>
        <div><Label htmlFor="r-to">{t("To")}</Label><Input id="r-to" type="date" min="2015-01-01" value={end} onChange={(e) => setTo(e.target.value)} required aria-invalid={!!wrong} /></div>
      </div>
      {wrong && <p role="alert" className="text-sm text-danger-text">The end date must not be before the start date.</p>}
      <div><Label>{t("Format")}</Label><Segmented label={t("Format")} value={format} onChange={setFormat} options={[{ value: "pdf", label: "PDF" }, { value: "csv", label: "CSV" }, { value: "geojson", label: "GeoJSON" }]} className="w-full" /><p className="mt-2 text-xs text-subtle">{ABOUT[format]}</p></div>
      <Button type="submit" disabled={make.isPending || !!wrong || !start}>{make.isPending && <LoaderCircle className="animate-spin" />}{t("Create report")}</Button>
    </form>
  );
}
const fetchReport = async (r: Report) => saveFile(await download(`/reports/${r.id}/file`), `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${r.period_start}-${r.period_end}.${r.format}`);

export default function Reports() {
  const on = useAuth((s) => s.accounts && s.downloads);
  return on ? <ReportPage /> : <Empty title="Reports are turned off" className="min-h-[60vh]">An administrator of this server can enable report exports.</Empty>;
}

function ReportPage() {
  const q = useReports(), { t } = useT();
  return (
    <>
      <PageHeader title={t("Reports")} description={t("Exportable briefings and spatial datasets compiled on demand from the database.")} />
      <Gate role="analyst">
        <div className="grid gap-4 lg:grid-cols-[350px_minmax(0,1fr)]">
          <Panel title={t("New report")} className="self-start"><Form /></Panel>
          <Panel title={t("Created reports")} flush>
            <Load q={q} kind="table" empty={(d) => !d.length && <Empty title={t("No reports yet")}>{t("New report")}</Empty>}>
              {(d) => (
                <Table className="mt-2" head={<><Th>{t("Reports")}</Th><Th>{t("Period")}</Th><Th>{t("Created")}</Th><Th className="text-right">{t("Size")}</Th><Th><span className="sr-only">Download</span></Th></>}>
                  {d.map((r) => {
                    const I = ICON[r.format];
                    return (
                      <tr key={r.id}>
                        <Td><span className="flex items-center gap-2.5 font-medium"><I className="size-4 shrink-0 text-subtle" />{r.region}, {r.format === "geojson" ? "GeoJSON" : r.format.toUpperCase()}</span></Td>
                        <Td className="whitespace-nowrap">{day(r.period_start)} to {day(r.period_end)}</Td>
                        <Td className="code whitespace-nowrap">{stamp(r.created_at)}</Td>
                        <Td className="whitespace-nowrap text-right">{bytes(r.size_bytes)}</Td>
                        <Td className="text-right"><Button size="iconSm" variant="ghost" aria-label={`Download ${r.title}`} onClick={() => fetchReport(r).catch((e) => toast.error(e.message))}><Download /></Button></Td>
                      </tr>
                    );
                  })}
                </Table>
              )}
            </Load>
          </Panel>
        </div>
      </Gate>
    </>
  );
}
