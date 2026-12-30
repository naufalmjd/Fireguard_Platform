import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DownloadCloud, LoaderCircle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Callout, Empty, Facts, Load, PageHeader, Panel, Status, Table, Td, Th } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/controls";
import { useLogs, useServices, useSources } from "@/hooks/queries";
import { send } from "@/lib/api";
import { day, number, stamp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuth, useCan } from "@/store/auth";
import { useLive } from "@/store/live";

export default function System() {
  const s = useServices(), live = useLive(), [severity, setSeverity] = useState<string | null>(null), [service, setService] = useState<string | null>(null), logs = useLogs(severity, service), sources = useSources(), admin = useCan("admin"), accounts = useAuth((s) => s.accounts), client = useQueryClient();
  const ingest = useMutation({ mutationFn: () => send("POST", "/ingestion/run", { days: 1 }), onSuccess: () => { toast.success("Download from FIRMS started"); client.invalidateQueries({ queryKey: ["services"] }); }, onError: (e) => toast.error(e.message) });
  const check = useMutation({ mutationFn: () => send("POST", "/system/sources/check"), onSuccess: () => toast.success("Checking all sources"), onError: (e) => toast.error(e.message) });
  const g = s.data?.ingestion;
  return (
    <>
      <PageHeader title="System Monitoring" description={<>Live operational checks refreshed every 30 seconds.{s.data && <> Last checked <span className="code">{stamp(s.data.checked_at)}</span>.</>}</>}>
        <Button variant="outline" size="sm" onClick={() => s.refetch()} disabled={s.isFetching}><RefreshCw className={cn(s.isFetching && "animate-spin")} />Check again</Button>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title="Services" flush>
          <Load q={s} kind="table" height={320}>
            {(d) => (
              <Table className={cn("mt-2", s.isError && "opacity-50")} head={<><Th>Service</Th><Th>Status</Th><Th className="text-right">Response</Th><Th>Details</Th></>}>
                {d.services.map((x) => (
                  <tr key={x.code}>
                    <Td className="whitespace-nowrap font-medium">{x.name}</Td>
                    <Td><Status value={s.isError ? "unknown" : x.status} /></Td>
                    <Td className="whitespace-nowrap text-right">{x.latency_ms == null ? <span className="text-subtle">Not timed</span> : `${number(x.latency_ms, 1)} ms`}</Td>
                    <Td className="min-w-56">{x.detail}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Load>
          {s.isError && s.data && <p role="alert" className="border-t px-5 py-3 text-sm text-danger-text">{s.error.message} Showing the last successful check.</p>}
        </Panel>
        <div className="grid content-start gap-4">
          <Panel title="Live channel"><Facts items={[["WebSocket", <Status value={live.status === "open" ? "online" : live.status === "closed" ? "offline" : "unknown"} />], ["Last message", <span className="code">{live.lastMessage ? stamp(live.lastMessage) : "None"}</span>], ["Active clients", live.clients ?? "Unknown"]]} /></Panel>
          <Panel title="FIRMS ingestion">
            <Facts items={[["Schedule", !g ? "Unknown" : !g.configured ? "Inactive" : g.interval_minutes ? `Every ${g.interval_minutes} minutes` : "Manual only"], ["Last run", <span className="code">{g?.last_run ? stamp(g.last_run) : "Never"}</span>], ["Last result", g?.last_result ? `${number(g.last_result.found)} received, ${number(g.last_result.new)} new` : "None"]]} />
            {g?.last_error && <p className="mt-2 text-sm text-warning-text">{g.last_error}</p>}
            {admin ? (
              <>
                <Button className="mt-3 w-full" onClick={() => ingest.mutate()} disabled={ingest.isPending || g?.running || !g?.configured}>
                  {ingest.isPending || g?.running ? <LoaderCircle className="animate-spin" /> : <DownloadCloud />}Download new detections
                </Button>
                {g && !g.configured && <Callout tone="warning" className="mt-3 px-3 py-2 text-xs">Configure the NASA FIRMS API key on the server environment to enable live satellite ingestion.</Callout>}
              </>
            ) : (
              <p className="mt-2 text-xs text-subtle">
                {g && !g.configured ? "Automated NASA FIRMS ingestion is currently inactive on this server." : accounts ? "Administrators can trigger an immediate satellite download." : null}
              </p>
            )}
          </Panel>
        </div>
        <Panel title="Data sources" note="Upstream availability test from this server" flush className="lg:col-span-2" action={admin && <Button size="sm" variant="outline" onClick={() => check.mutate()} disabled={check.isPending}><RefreshCw />Test all</Button>}>
          <Load q={sources} kind="table">
            {(d) => (
              <Table className="mt-2" head={<><Th>Source</Th><Th>Status</Th><Th>Latest data</Th><Th>Checked</Th><Th>Licence</Th></>}>
                {d.map((x) => (
                  <tr key={x.id} className={cn(!x.is_enabled && "opacity-55")}>
                    <Td className="min-w-52"><span className="font-medium">{x.name}</span><span className="block text-xs text-subtle">{x.provider}, {x.access_method}</span></Td>
                    <Td>{x.is_enabled ? <Status value={x.last_status} /> : "Disabled"}</Td>
                    <Td className="whitespace-nowrap">{x.last_data_at ? day(x.last_data_at) : "Not tracked"}</Td>
                    <Td className="code whitespace-nowrap">{x.last_checked_at ? stamp(x.last_checked_at) : "Not checked"}</Td>
                    <Td className="min-w-52">{x.license}{x.doi && <> <a href={`https://doi.org/${x.doi}`} target="_blank" rel="noreferrer" className="code block w-fit pointer-coarse:py-2 text-info-text underline underline-offset-2">{x.doi}</a></>}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Load>
        </Panel>
        <Panel
          title="Event log"
          flush
          className="lg:col-span-2"
          action={
            <div className="flex flex-wrap gap-2">
              <Select className="h-9 w-34" label="Severity" all="All levels" value={severity} onChange={setSeverity} options={["info", "warning", "error"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
              <Select className="h-9 w-36" label="Service" all="All services" value={service} onChange={setService} options={(logs.data?.services ?? []).map((v) => ({ value: v, label: v }))} />
            </div>
          }
        >
          <Load q={logs} kind="table" empty={(d) => !d.items.length && <Empty title="No events match">Choose another severity level or service.</Empty>}>
            {(d) => (
              <Table className="mt-2 max-h-[420px] overflow-y-auto" head={<><Th>Time</Th><Th>Service</Th><Th>Event</Th><Th>Severity</Th><Th>Status</Th></>}>
                {d.items.map((x) => (
                  <tr key={x.id}>
                    <Td className="code whitespace-nowrap">{stamp(x.timestamp)}</Td>
                    <Td className="whitespace-nowrap">{x.service}</Td>
                    <Td className="min-w-64 break-words">{x.event}</Td>
                    <Td className={cn("font-semibold uppercase text-xs", x.severity === "error" ? "text-danger-text" : x.severity === "warning" ? "text-warning-text" : "text-info-text")}>{x.severity}</Td>
                    <Td>{x.status}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Load>
        </Panel>
      </div>
    </>
  );
}
