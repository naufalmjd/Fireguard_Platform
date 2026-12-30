import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { useAuth, useCan } from "@/store/auth";
import type * as T from "@/types";

export interface HotspotFilters { date_from?: string | null; date_to?: string | null; country_id?: number | null; world_id?: number | null; satellite?: string | null; confidence?: string | null; risk?: number[]; intensity?: string[]; daynight?: string | null; q?: string }
const MIN = 60_000;
const mobile = matchMedia("(max-width: 767px)").matches;
export const POINT_LIMIT = mobile ? 12_000 : 40_000;
type P = Parameters<typeof get>[1];
const params = (f: object) => f as P;

export const useOverview = () => useQuery({ queryKey: ["overview"], queryFn: ({ signal }) => get<T.Overview>("/overview", {}, signal), refetchInterval: 5 * MIN });
export const useHistory = (region_id?: number | null) => useQuery({ queryKey: ["history", region_id ?? null], queryFn: ({ signal }) => get<{ region: string; rows: T.HistoryRow[] }>("/history", { region_id }, signal), placeholderData: keepPreviousData, staleTime: 30 * MIN });
export const useHotspots = (f: HotspotFilters, page: number, page_size: number, sort: string, order: string) =>
  useQuery({ queryKey: ["hotspots", f, page, page_size, sort, order], queryFn: ({ signal }) => get<T.HotspotPage>("/hotspots", params({ ...f, page, page_size, sort, order }), signal), placeholderData: keepPreviousData });
export const useHotspot = (id: number | null) => useQuery({ queryKey: ["hotspot", id], enabled: id != null, queryFn: ({ signal }) => get<T.Hotspot>(`/hotspots/${id}`, {}, signal), staleTime: 30 * MIN });
export const usePoints = (f: HotspotFilters = {}, enabled = true) => useQuery({ queryKey: ["points", f], enabled, queryFn: ({ signal }) => get<T.Points>("/hotspots/points", params({ ...f, limit: POINT_LIMIT }), signal), placeholderData: keepPreviousData, staleTime: 10 * MIN, structuralSharing: false });
export const useStats = (f: HotspotFilters = {}) => useQuery({ queryKey: ["stats", f], queryFn: ({ signal }) => get<T.HotspotStats>("/hotspots/stats", params(f), signal), placeholderData: keepPreviousData, staleTime: 5 * MIN });
export const useClusters = (world_id?: number | null) => useQuery({ queryKey: ["clusters", world_id ?? null], queryFn: ({ signal }) => get<T.Clusters>("/clusters", { world_id, limit: 1500 }, signal), placeholderData: keepPreviousData, staleTime: 10 * MIN });
export const useAnomalies = () => useQuery({ queryKey: ["anomalies"], queryFn: ({ signal }) => get<{ latest_period: string; items: T.Anomaly[] }>("/anomalies", { limit: 100 }, signal), staleTime: 30 * MIN });
export const useCells = (region_id?: number | null) => useQuery({ queryKey: ["cells", region_id ?? null], queryFn: ({ signal }) => get<T.Cells>("/cells", { region_id }, signal), placeholderData: keepPreviousData, staleTime: 30 * MIN });
export const useCell = (id: number | null) => useQuery({ queryKey: ["cell", id], enabled: id != null, queryFn: ({ signal }) => get<T.CellDetail>(`/cells/${id}`, {}, signal), staleTime: 30 * MIN });
export const useForecast = (region_id?: number | null) => useQuery({ queryKey: ["forecast", region_id ?? null], queryFn: ({ signal }) => get<T.Forecast>("/forecast", { region_id }, signal), placeholderData: keepPreviousData, staleTime: 30 * MIN });
export const useVegetation = (region_id?: number | null) => useQuery({ queryKey: ["vegetation", region_id ?? null], queryFn: ({ signal }) => get<T.Vegetation>("/vegetation", { region_id }, signal), placeholderData: keepPreviousData, staleTime: 30 * MIN });
export const useModels = () => useQuery({ queryKey: ["models"], queryFn: ({ signal }) => get<T.Models>("/models", {}, signal), staleTime: 30 * MIN });
export const useRegions = () => useQuery({ queryKey: ["regions"], queryFn: ({ signal }) => get<T.Regions>("/regions", {}, signal), staleTime: Infinity });
export const useBoundaries = () => useQuery({ queryKey: ["boundaries"], queryFn: ({ signal }) => get<GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { iso3: string; name: string; region: string | null }>>("/regions/boundaries", {}, signal), staleTime: Infinity, structuralSharing: false });
export const useServices = () => useQuery({ queryKey: ["services"], queryFn: ({ signal }) => get<T.Services>("/system/services", {}, signal), staleTime: 60_000, refetchInterval: 60_000, retry: 0 });
export const useLogs = (severity?: string | null, service?: string | null, limit = 100) => useQuery({ queryKey: ["logs", severity ?? null, service ?? null, limit], queryFn: ({ signal }) => get<{ services: string[]; items: T.LogItem[] }>("/system/logs", { severity, service, limit }, signal), placeholderData: keepPreviousData });
export const useSources = () => useQuery({ queryKey: ["sources"], queryFn: ({ signal }) => get<T.Source[]>("/sources", {}, signal) });
export const usePredictionHistory = () => useQuery({ queryKey: ["prediction-history"], queryFn: ({ signal }) => get<T.PredictionLog[]>("/predictions/history", { limit: 50 }, signal) });
export const useReports = () => { const on = useCan("analyst"), id = useAuth((s) => s.user?.id); return useQuery({ queryKey: ["reports", id], enabled: on, queryFn: ({ signal }) => get<T.Report[]>("/reports", {}, signal) }); };
export const useUsers = () => { const on = useCan("admin"), id = useAuth((s) => s.user?.id); return useQuery({ queryKey: ["users", id], enabled: on, queryFn: ({ signal }) => get<T.User[]>("/users", {}, signal) }); };
