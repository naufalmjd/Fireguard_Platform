import { X } from "lucide-react";
import { Facts, Risk, Skeleton } from "@/components/common";
import { useHotspot } from "@/hooks/queries";
import { confidence, intensity, latitude, longitude, number, stamp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Details of one detection, read from the API. */
export function HotspotCard({ id, onClose, className }: { id: number; onClose: () => void; className?: string }) {
  const q = useHotspot(id), h = q.data, { t } = useT();
  return (
    <div className={cn("w-[min(80vw,300px)] p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="code break-all text-sm font-semibold">{h?.code ?? t("Loading...")}</p><p className="text-sm text-subtle">{h ? (h.country ?? t("Offshore")) : " "}</p></div>
        <button type="button" onClick={onClose} aria-label={t("Close")} className="-mr-1.5 -mt-1.5 grid size-9 shrink-0 place-items-center rounded-md hover:bg-muted"><X className="size-4" /></button>
      </div>
      {q.error ? <p className="mt-2 text-sm text-danger-text">{q.error.message}</p> : !h ? <Skeleton className="mt-3 h-52" /> : (
        <Facts className="mt-1 [&>div]:py-1.5" items={[
          [t("Latitude"), <span className="code">{latitude(h.latitude, 5)}</span>], [t("Longitude"), <span className="code">{longitude(h.longitude, 5)}</span>], [t("Acquired"), <span className="code">{stamp(h.acquired_at)}</span>],
          [t("Brightness"), h.brightness_k == null ? t("No data") : `${number(h.brightness_k, 1)} K`], [t("Radiative power"), h.frp_mw == null ? t("No data") : `${number(h.frp_mw, 1)} MW, ${t(intensity(h.frp_mw)).toLowerCase()}`], [t("Confidence"), t(confidence(h.confidence))],
          [t("Satellite"), h.satellite], [t("Predicted risk"), <Risk level={h.risk_level} />],
        ]} />
      )}
      {h && h.risk_level == null && <p className="mt-1 text-sm text-subtle">{t("Risk is predicted for 600 sample cells. This detection lies outside them.")}</p>}
    </div>
  );
}
