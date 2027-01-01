import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Leaf, LoaderCircle, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Facts, Gate, Load, PageHeader, Panel, Table, Td, Th } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Segmented, Select, Switch } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import { useSources, useUsers } from "@/hooks/queries";
import { send } from "@/lib/api";
import { day, number } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { playAlertChime, type SoundMode } from "@/lib/sound";
import { useAuth, useCan } from "@/store/auth";
import { useUi, type BaseMap, type Theme } from "@/store/ui";
import type { Source, User } from "@/types";

const ROLES = [{ value: "viewer", label: "Viewer" }, { value: "analyst", label: "Analyst" }, { value: "admin", label: "Administrator" }];

function NewUser() {
  const [open, setOpen] = useState(false), [role, setRole] = useState("viewer"), client = useQueryClient();
  const add = useMutation({ mutationFn: (b: object) => send<User>("POST", "/users", b), onSuccess: (u) => { toast.success(`Account ${u.email} created`); client.invalidateQueries({ queryKey: ["users"] }); setOpen(false); } });
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); add.mutate({ ...Object.fromEntries(new FormData(e.currentTarget)), role }); };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); add.reset(); }}>
      <DialogTrigger asChild><Button size="sm"><Plus />Add account</Button></DialogTrigger>
      <DialogContent title="Add account">
        <form onSubmit={submit} className="grid gap-4">
          <div><Label htmlFor="u-name">Name</Label><Input id="u-name" name="full_name" autoComplete="off" /></div>
          <div><Label htmlFor="u-mail">Email</Label><Input id="u-mail" name="email" type="email" required autoComplete="off" /></div>
          <div><Label htmlFor="u-pass">Password</Label><Input id="u-pass" name="password" type="password" minLength={10} required autoComplete="new-password" /><p className="mt-1 text-xs text-subtle">At least 10 characters.</p></div>
          <div><Label>Role</Label><Select label="Role" value={role} onChange={(v) => setRole(v!)} options={ROLES} /></div>
          {add.isError && <p role="alert" className="text-sm text-danger-text">{add.error.message}</p>}
          <Button type="submit" disabled={add.isPending}>{add.isPending && <LoaderCircle className="animate-spin" />}Add account</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Users() {
  const q = useUsers(), me = useAuth((s) => s.user), mode = useAuth((s) => s.mode), client = useQueryClient();
  const [pending, setPending] = useState<{ user: User; role?: string; is_active?: boolean } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, ...b }: { id: string; role?: string; is_active?: boolean }) => send<User>("PATCH", `/users/${id}`, b),
    onSuccess: () => { toast.success("Account updated"); client.invalidateQueries({ queryKey: ["users"] }); setPending(null); },
    onError: (e) => { toast.error(e.message); setPending(null); },
  });
  return (
    <>
      <Panel title="Accounts" note={mode === "supabase" ? "New people appear here after their first sign-in through Supabase." : "Accounts stored on this server"} action={mode === "local" && <NewUser />} flush>
        <Load q={q} kind="table">
          {(d) => (
            <Table className="mt-2" head={<><Th>Account</Th><Th>Role</Th><Th>Since</Th><Th>Active</Th></>}>
              {d.map((u) => (
                <tr key={u.id}>
                  <Td><span className="font-medium">{u.full_name || u.email}</span>{u.full_name && <span className="block text-xs text-subtle">{u.email}</span>}</Td>
                  <Td><Select className="h-9 w-40" label={`Role of ${u.email}`} value={u.role} disabled={u.id === me?.id} onChange={(role) => role && role !== u.role && setPending({ user: u, role })} options={ROLES} /></Td>
                  <Td className="whitespace-nowrap">{day(u.created_at)}</Td>
                  <Td><Switch label={`${u.email} is active`} checked={u.is_active} disabled={u.id === me?.id} onChange={(is_active) => setPending({ user: u, is_active })} /></Td>
                </tr>
              ))}
            </Table>
          )}
        </Load>
      </Panel>
      <ConfirmDialog
        open={pending != null}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.role ? "Change account role?" : pending?.is_active ? "Reactivate account?" : "Deactivate account?"}
        description={
          pending
            ? pending.role
              ? `Change ${pending.user.email} from ${ROLES.find((r) => r.value === pending.user.role)?.label} to ${ROLES.find((r) => r.value === pending.role)?.label}?`
              : `${pending.is_active ? "Allow" : "Block"} ${pending.user.email} from signing in and running protected operations?`
            : ""
        }
        confirmLabel={pending?.is_active === false ? "Deactivate" : "Apply change"}
        danger={pending?.is_active === false}
        busy={save.isPending}
        onConfirm={() => pending && save.mutate({ id: pending.user.id, role: pending.role, is_active: pending.is_active })}
      />
    </>
  );
}

function Sources() {
  const q = useSources(), client = useQueryClient(), [pending, setPending] = useState<{ source: Source; is_enabled: boolean } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, is_enabled }: { id: number; is_enabled: boolean }) => send("PATCH", `/sources/${id}`, { is_enabled }),
    onSuccess: () => { toast.success("Data source updated"); ["sources", "overview"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); setPending(null); },
    onError: (e) => { toast.error(e.message); setPending(null); },
  });
  return (
    <>
      <Panel title="Data sources" note="Disabled sources are excluded from health checks. Turning off the FIRMS Area API pauses scheduled satellite downloads.">
        <Load q={q} kind="table">
          {(d) => (
            <ul>
              {d.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-4 border-b py-2.5 last:border-0">
                  <label htmlFor={`s-${s.id}`} className="min-w-0 cursor-pointer"><span className="block font-medium">{s.name}</span><span className="text-xs text-subtle">{s.notes}</span></label>
                  <Switch
                    id={`s-${s.id}`}
                    label={s.name}
                    checked={s.is_enabled}
                    onChange={(is_enabled) => {
                      if (!is_enabled) setPending({ source: s, is_enabled: false });
                      else save.mutate({ id: s.id, is_enabled: true });
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Load>
      </Panel>
      <ConfirmDialog
        open={pending != null}
        onOpenChange={(o) => !o && setPending(null)}
        title={`Disable ${pending?.source.name ?? "data source"}?`}
        description={
          pending?.source.code === "firms_api"
            ? "Disabling the FIRMS Area API stops scheduled satellite hotspot downloads for everyone using this server until it is enabled again."
            : `Health monitoring for ${pending?.source.name} will pause across the platform until re-enabled.`
        }
        confirmLabel="Disable source"
        danger
        busy={save.isPending}
        onConfirm={() => pending && save.mutate({ id: pending.source.id, is_enabled: pending.is_enabled })}
      />
    </>
  );
}

export default function SettingsPage() {
  const { theme, setTheme, baseMap, setBaseMap, soundAlerts, setSoundAlerts, thresholds } = useUi();
  const { t, lang, setLang } = useT();
  const { user, signOut, setDialog, accounts } = useAuth(), admin = useCan("admin"), [confirmOut, setConfirmOut] = useState(false);
  const changeSound = (m: SoundMode) => { setSoundAlerts(m); if (m !== "off") playAlertChime(m === "errors" ? "error" : "event", true); };

  return (
    <>
      <PageHeader title={t("Settings")} description={accounts ? "Display, language, and audio preferences stay in this browser. Accounts and data sources apply server-wide." : "Preferences below are saved locally in this browser."} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={t("Display & notifications")}>
          <div className="grid gap-5">
            <div>
              <Label>{t("Language")}</Label>
              <Segmented label={t("Language")} value={lang} onChange={setLang} options={[{ value: "en", label: "English (EN)" }, { value: "id", label: "Bahasa Indonesia (ID)" }]} />
            </div>
            <div><Label>{t("Theme")}</Label><Segmented label={t("Theme")} value={theme} onChange={(v: Theme) => setTheme(v)} options={[{ value: "light", label: t("Light") }, { value: "dark", label: t("Dark") }, { value: "system", label: t("Match device") }]} /></div>
            <div className="max-w-xs"><Label>{t("Default base map")}</Label><Select label={t("Base map")} value={baseMap} onChange={(v) => setBaseMap(v as BaseMap)} options={[{ value: "auto", label: t("Follow theme") }, { value: "light", label: t("Light") }, { value: "dark", label: t("Dark") }, { value: "satellite", label: "Satellite" }, { value: "terrain", label: "Terrain" }]} /></div>
            <div>
              <Label>{t("Operational audio alerts")}</Label>
              <Segmented label={t("Operational audio alerts")} value={soundAlerts} onChange={changeSound} options={[{ value: "off", label: t("Muted") }, { value: "errors", label: t("Critical errors") }, { value: "all", label: t("All live events") }]} />
              <p className="mt-1.5 text-xs text-subtle">Synthesizes a soft chime when the live WebSocket channel reports service errors or new satellite updates (throttled to once every 30 seconds).</p>
            </div>
          </div>
        </Panel>

        <div className="grid content-start gap-4">
          {accounts && (
            <Panel title={t("Your account")}>
              {user ? (
                <>
                  <Facts items={[[t("Name"), user.full_name || "—"], [t("Email"), user.email], [t("Role"), ROLES.find((r) => r.value === user.role)!.label]]} />
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setConfirmOut(true)}>{t("Sign out")}</Button>
                </>
              ) : (
                <>
                  <p className="text-sm text-subtle">{t("Sign in with an authorized account to run predictions, cluster comparisons, and reports.")}</p>
                  <Button size="sm" className="mt-3" onClick={() => setDialog(true)}>{t("Sign in")}</Button>
                </>
              )}
            </Panel>
          )}

          <Panel title={t("Domain thresholds")} note="NDVI">
            <p className="text-sm text-subtle">
              <span className="code text-foreground">Bare &lt; {number(thresholds.bare, 2)}</span> · <span className="code text-foreground">Sparse &lt; {number(thresholds.sparse, 2)}</span> · <span className="code text-foreground">Moderate &lt; {number(thresholds.moderate, 2)}</span>
            </p>
            <Button asChild variant="outline" size="sm" className="mt-3">
              <Link to="/vegetation"><Leaf />{t("Adjust live on Vegetation Analysis")}<ArrowRight /></Link>
            </Button>
          </Panel>
        </div>

        {admin ? <div className="lg:col-span-2"><Sources /></div> : accounts && <Panel title={t("Administration")} className="lg:col-span-2"><Gate role="admin">{null}</Gate></Panel>}
        {admin && <div className="lg:col-span-2"><Users /></div>}
      </div>
      <ConfirmDialog
        open={confirmOut}
        onOpenChange={setConfirmOut}
        title={t("Sign out of FireGuard?")}
        description={user ? user.email : ""}
        confirmLabel={t("Sign out")}
        danger
        onConfirm={() => { setConfirmOut(false); signOut(); }}
      />
    </>
  );
}
