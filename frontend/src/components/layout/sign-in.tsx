import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/store/auth";

export function SignIn() {
  const { dialog, setDialog, signIn, mode } = useAuth(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const { t } = useT();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try { await signIn(String(f.get("email")), String(f.get("password"))); toast.success(`Signed in as ${useAuth.getState().user?.role}`); }
    catch (x) { setError(x instanceof TypeError ? "The server cannot be reached." : (x as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <Dialog open={dialog} onOpenChange={(o) => { setDialog(o); setError(""); }}>
      <DialogContent
        title={t("Sign in")}
        description={mode === "supabase" ? t("Sign in with your organization Supabase account.") : t("Sign in with an authorized account to run predictions, cluster comparisons, and reports.")}
        className="w-[min(94vw,400px)]"
      >
        <form onSubmit={submit} className="grid gap-4">
          <div><Label htmlFor="si-email">{t("Email")}</Label><Input id="si-email" name="email" type="email" autoComplete="username" required autoFocus /></div>
          <div><Label htmlFor="si-pass">{t("Password")}</Label><Input id="si-pass" name="password" type="password" autoComplete="current-password" required /></div>
          {error && <p role="alert" className="text-sm text-danger-text">{error}</p>}
          <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{t("Sign in")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
