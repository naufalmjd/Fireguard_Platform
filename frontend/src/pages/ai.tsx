import { useCallback, useState } from "react";
import { axisX, axisY, Chart, legend, type Palette } from "@/components/charts/chart";
import { Empty, Facts, Load, PageHeader, Panel, Risk, Status, Table, Td, Th } from "@/components/common";
import { Segmented } from "@/components/ui/controls";
import { TermTip } from "@/components/ui/overlay";
import { useModels, usePredictionHistory } from "@/hooks/queries";
import { API } from "@/lib/api";
import { number, percent, position, RISK, stamp } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Model } from "@/types";

const NAMES: Record<string, string> = {
  accuracy: "Accuracy",
  precision: "Precision",
  recall: "Recall",
  f1: "F1-score",
  roc_auc: "ROC-AUC",
  brier: "Brier score",
  mae: "MAE",
  rmse: "RMSE",
  r2: "R²",
  silhouette: "Silhouette",
  noise_share: "Outside clusters",
  burned_percent_anomaly: "Burned land when flagged",
  burned_percent_normal: "Burned land otherwise",
};
const HELP: Record<string, string> = {
  accuracy: "Share of all test predictions that matched the observed fire class.",
  precision: "When the model predicts fire risk, how often fire actually occurred.",
  recall: "Share of actual fire months that the model successfully caught.",
  f1: "Harmonic balance between precision and recall (0 to 1, higher is better).",
  roc_auc: "Area Under the ROC Curve (0.5 = random guessing, 1.0 = perfect ranking).",
  brier: "Mean squared error of predicted probabilities (0 is best calibration).",
  mae: "Mean Absolute Error between predicted and observed fire density.",
  rmse: "Root Mean Squared Error, penalizing large forecast misses more strongly.",
  r2: "Coefficient of determination showing variance explained by the regression.",
  silhouette: "Cluster cohesion vs separation (-1 to +1, higher means tighter clusters).",
};
const LOWER = new Set(["mae", "rmse", "brier"]);
const show = (k: string, v: number | undefined) => (v == null ? "Not applicable" : ["accuracy", "precision", "recall", "noise_share"].includes(k) ? percent(v, 1) : k.startsWith("burned") ? `${number(v, 2)}%` : number(v, 3));

function Confusion({ m, labels }: { m: number[][]; labels: string[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="num w-full min-w-[300px] border-separate border-spacing-1 text-center text-sm">
        <thead>
          <tr>
            <th className="pb-1 text-right text-xs font-semibold uppercase tracking-wider text-subtle">Actual</th>
            {labels.map((l) => <th key={l} className="pb-1 text-xs font-semibold uppercase tracking-wider text-subtle">{l}</th>)}
          </tr>
        </thead>
        <tbody>
          {m.map((r, i) => {
            const s = r.reduce((a, b) => a + b, 0) || 1;
            return (
              <tr key={i}>
                <th className="w-24 whitespace-nowrap pr-3 text-right font-medium">{labels[i]}</th>
                {r.map((v, j) => {
                  const p = v / s;
                  return (
                    <td key={j} className="rounded-md border border-border/50 py-3" style={{ background: `color-mix(in srgb, var(${i === j ? "--data" : "--fire"}) ${Math.round(8 + 42 * p)}%, var(--surface))` }}>
                      <span className="block font-semibold">{percent(p)}</span>
                      <span className="text-xs text-subtle">{number(v)}</span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-subtle">Columns show the prediction. Shares add up to 100% per row.</p>
    </div>
  );
}

function Detail({ m }: { m: Model }) {
  const e = m.evaluation, keys = Object.keys(m.metrics), better = e.comparison;
  const roc = useCallback((p: Palette) => ({ legend: legend(p), grid: { top: 36, left: 20, bottom: 24 }, tooltip: { trigger: "item" }, xAxis: { ...axisY(p), min: 0, max: 1, interval: 0.25, name: "False positive rate", nameLocation: "middle", nameGap: 28, nameTextStyle: { color: p.subtle } }, yAxis: { ...axisY(p), min: 0, max: 1, interval: 0.25, name: "True positive rate", nameLocation: "middle", nameGap: 36, nameTextStyle: { color: p.subtle } },
    series: [{ type: "line", name: m.name, data: e.roc, symbol: "none", itemStyle: { color: p.info }, lineStyle: { width: 2 } }, { type: "line", name: "Baseline", data: e.roc_baseline, symbol: "none", itemStyle: { color: p.subtle }, lineStyle: { width: 2 } }] }), [m, e]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={m.name} note={m.task} action={<Status value={m.status} />}>
        <Facts items={[["Version", <span className="code">{m.version}</span>], ["Trained", <span className="code">{stamp(m.trained_at)}</span>], ["Dataset", m.dataset], ...(e.samples ? [["Test samples", number(e.samples)] as [string, string]] : []), ...(e.baseline ? [["Baseline", e.baseline] as [string, string]] : []), ...(e.eps_km ? [["Search radius", `${e.eps_km} km`], ["Minimum detections", String(e.min_samples)], ["Clusters found", number(e.clusters)]] as [string, string][] : []), ...(e.anomalies ? [["Flagged since 2022", `${number(e.anomalies)} cell-months, ${percent(e.share, 1)}`] as [string, string]] : []), ...(e.regional_rmse ? [["RMSE of regional trends", number(e.regional_rmse, 3)] as [string, string]] : []), ...(e.unseen_blocks_auc ? [["ROC-AUC in unseen areas", e.unseen_blocks_auc.map((x) => number(x, 3)).join(", ")] as [string, string]] : [])]} />
        {m.notes && <p className="mt-3 rounded-md bg-muted/70 px-3 py-2 text-sm leading-relaxed">{m.notes}</p>}
      </Panel>
      <Panel title="Evaluation" note={better ? `${better.metric}: ${number(better.value, 3)} (95% CI ${number(better.interval[0], 3)}–${number(better.interval[1], 3)}). ${better.better ? "Outperforms baseline." : "Not proven better than baseline."}` : undefined} flush>
        <Table className="mt-2" head={<><Th>Metric</Th><Th className="text-right">{m.name}</Th>{Object.keys(m.baseline).length > 0 && <Th className="text-right">Baseline</Th>}</>}>
          {keys.map((k) => {
            const label = NAMES[k] ?? k;
            return (
              <tr key={k}>
                <Td>
                  {HELP[k] ? <TermTip term={label} explanation={HELP[k]} /> : label}
                  {LOWER.has(k) && <span className="text-xs text-subtle">, lower is better</span>}
                </Td>
                <Td className="text-right font-semibold">{show(k, m.metrics[k])}</Td>
                {Object.keys(m.baseline).length > 0 && <Td className="text-right text-subtle">{show(k, m.baseline[k])}</Td>}
              </tr>
            );
          })}
        </Table>
        {e.note && <p className="px-5 pb-4 pt-2 text-xs text-subtle">{e.note}</p>}
      </Panel>
      {e.confusion && e.labels && <Panel title="Confusion matrix"><Confusion m={e.confusion} labels={e.labels} /></Panel>}
      {e.roc && <Panel title="ROC curve"><Chart option={roc} height={300} label="ROC curve" /></Panel>}
      {m.code === "cnn" && (
        <Panel title="Test images" note="Top row burned, bottom row not burned, according to the satellite burned area product" className="lg:col-span-2">
          <div className="overflow-x-auto rounded-md bg-white p-1">
            <img src={`${API}/models/cnn/samples`} alt="Twelve Sentinel-2 patches. Burned patches look red or dark, unburned ones green." className="min-w-[680px] w-full" />
          </div>
        </Panel>
      )}
    </div>
  );
}

export default function AiAnalytics() {
  const q = useModels(), hist = usePredictionHistory(), [code, setCode] = useState("random_forest");
  const features = useCallback((p: Palette) => { const f = (q.data?.importance.features ?? []).slice(0, 14).reverse(); return { grid: { right: 48 }, tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (v: number) => number(v, 4) }, xAxis: { ...axisY(p), splitNumber: 3 }, yAxis: axisX(p, { data: f.map((x) => FEATURE[x.feature] ?? x.feature), axisLabel: { color: p.text, fontSize: 12, hideOverlap: false } }), series: [{ type: "bar", data: f.map((x) => x.mean), barWidth: "62%", itemStyle: { color: p.primary, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: p.subtle, fontSize: 12, formatter: (x: { value: number }) => number(x.value, 4) } }] }; }, [q.data]);
  return (
    <>
      <PageHeader title="AI Analytics" description="How the six machine learning models were trained, how well they generalize, and where their limits lie." />
      <Load q={q} kind="panel" height={600}>
        {(d) => {
          const m = d.models.find((x) => x.code === code) ?? d.models[0];
          return (
            <>
              <Segmented wrap label="Model" value={m.code} onChange={setCode} options={d.models.map((x) => ({ value: x.code, label: x.name }))} className="mb-4 w-full sm:w-auto" />
              <Detail m={m} />
              <div className="mt-4 grid gap-4">
                <Panel title="Model comparison" note="Scores are comparable only between models sharing the same task. Random Forest, XGBoost and LSTM share the same test months." flush>
                  <Table className="mt-2" head={<><Th>Model</Th><Th>Status</Th>{["accuracy", "precision", "recall", "f1", "roc_auc", "rmse"].map((k) => <Th key={k} className="text-right">{NAMES[k]}</Th>)}<Th>Against baseline</Th></>}>
                    {d.models.map((x) => (
                      <tr key={x.code} tabIndex={0} onClick={() => { setCode(x.code); scrollTo({ top: 0, behavior: "smooth" }); }} onKeyDown={(e) => e.key === "Enter" && setCode(x.code)} className={cn("cursor-pointer transition-colors hover:bg-muted/70", x.code === m.code && "bg-accent")}>
                        <Td className="whitespace-nowrap font-medium">{x.name}</Td>
                        <Td><Status value={x.status} /></Td>
                        {["accuracy", "precision", "recall", "f1", "roc_auc", "rmse"].map((k) => <Td key={k} className="text-right">{x.metrics[k] == null ? <span className="text-subtle" title="Not applicable">n/a</span> : show(k, x.metrics[k])}</Td>)}
                        <Td className="whitespace-nowrap">{x.evaluation.comparison ? (x.evaluation.comparison.better ? <span className="font-medium text-success-text">Better</span> : <span className="text-warning-text">Not proven</span>) : <span className="text-subtle">No labels</span>}</Td>
                      </tr>
                    ))}
                  </Table>
                </Panel>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Panel title="Feature importance" note={`Random Forest. ${d.importance.method}, ${number(d.importance.rows)} test rows.`}><Chart option={features} height={400} label="Feature importance" /></Panel>
                  <Panel title="Prediction history" note="Live inference requests executed on this server" flush>
                    <Load q={hist} kind="table" height={300} empty={(h) => !h.length && <Empty title="No predictions requested yet">Open Fire Risk Prediction, select a sample cell, and run the models.</Empty>}>
                      {(h) => (
                        <Table className="mt-2 max-h-[400px] overflow-y-auto" head={<><Th>Time</Th><Th>Cell</Th><Th>Result</Th><Th className="text-right">ms</Th></>}>
                          {h.map((x) => (
                            <tr key={x.id}>
                              <Td className="code whitespace-nowrap">{stamp(x.requested_at)}</Td>
                              <Td>{x.region ?? "Unknown"}<span className="code block whitespace-nowrap text-subtle">{x.latitude != null && position(x.latitude, x.longitude!)}</span></Td>
                              <Td>{x.status === "completed" ? <><Risk level={RISK.indexOf(x.risk as never)} /><span className="block text-xs text-subtle">{percent(x.probability)}</span></> : <span className="text-warning-text">{x.message || x.status}</span>}</Td>
                              <Td className="text-right">{number(x.duration_ms)}</Td>
                            </tr>
                          ))}
                        </Table>
                      )}
                    </Load>
                  </Panel>
                </div>
              </div>
            </>
          );
        }}
      </Load>
    </>
  );
}
const FEATURE: Record<string, string> = { ld: "Fire density, this month", ld_lag1: "Fire density, 1 month ago", ld_lag2: "Fire density, 2 months ago", ld_target_tahun_lalu: "Fire density, target month last year", ld_rata12: "Mean fire density, 12 months", klim_ld_target: "Usual fire density in target month", klim_p_target: "Usual fire frequency in target month", bakar12_lag3: "Burned share, 12 months", suhu: "Air temperature", titikembun: "Dew point", hujan: "Rain, ERA5", lengastanah: "Soil moisture", p_suhumaks: "Maximum temperature", p_rh: "Relative humidity", p_angin: "Wind speed", p_vpd: "Vapour pressure deficit", p_harikering: "Dry days", p_deretkering: "Longest dry spell", hujan3: "Rain, 3 months", hujan12: "Rain, 12 months", ndvi: "NDVI", d_ndvi: "NDVI change", anom_suhu: "Temperature anomaly", anom_lengastanah: "Soil moisture anomaly", anom_ndvi: "NDVI anomaly", anom_p_vpd: "Dryness anomaly", anom_p_hujan: "Rain anomaly", anom_p_angin: "Wind anomaly", fraksi_veg: "Vegetation share", fraksi_hutan: "Forest share", elevasi: "Elevation", lereng: "Slope", log_pop: "Population density", abs_lat: "Distance from equator", sin_target: "Season, sine", cos_target: "Season, cosine" };
