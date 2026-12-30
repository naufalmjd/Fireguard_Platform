import { Select } from "@/components/ui/controls";
import { useRegions } from "@/hooks/queries";

/** World regions first, then countries. With cellsOnly, only countries that contain sample cells. */
export function RegionSelect({ value, onChange, cellsOnly, all = "Whole world", className, id }: { value: number | null; onChange: (id: number | null) => void; cellsOnly?: boolean; all?: string; className?: string; id?: string }) {
  const r = useRegions().data;
  const options = r ? [...r.world, ...r.countries.filter((c) => !cellsOnly || c.cells > 0)].map((x) => ({ value: String(x.id), label: x.name })) : [];
  return <Select id={id} label="Region" value={value == null ? null : String(value)} onChange={(v) => onChange(v ? +v : null)} options={options} all={all} className={className} />;
}
