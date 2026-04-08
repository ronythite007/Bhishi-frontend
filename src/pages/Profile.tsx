import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, User, Mail, Phone, Building2, KeyRound, Eye, EyeOff, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";

export default function Profile() {
  const { user, updatePassword } = useAuth();
  const navigate = useNavigate();

  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwShowNew, setPwShowNew] = useState(false);
  const [pwShowConfirm, setPwShowConfirm] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  const handleUpdatePassword = async () => {
    setPwError(null);
    setPwSuccess(false);
    if (pwNew.length < 6) { setPwError("Password must be at least 6 characters."); return; }
    if (pwNew !== pwConfirm) { setPwError("Passwords do not match."); return; }
    setPwLoading(true);
    const { error } = await updatePassword(pwNew);
    setPwLoading(false);
    if (error) { setPwError(error); return; }
    setPwSuccess(true);
    setPwNew("");
    setPwConfirm("");
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border/40 bg-background/90 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 text-left"
            onClick={() => navigate("/")}
            aria-label="Go to home"
          >
            <div className="h-9 w-9 rounded-lg gradient-primary grid place-items-center shadow-lg shadow-primary/20">
              <Coins className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <p className="font-display font-semibold leading-none">Chitti Bhishi</p>
              <p className="text-xs text-muted-foreground">Smart chit management</p>
            </div>
          </button>
        </div>
      </header>

      <div className="p-4 max-w-2xl mx-auto space-y-6 animate-fade-in-up">
        {/* Back */}
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
          onClick={() => navigate("/")}
        >
          <ArrowLeft className="w-4 h-4" /> Back to Funds
        </Button>

        <div>
          <h1 className="text-2xl font-bold font-display">My Profile</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Your account details and password settings.</p>
        </div>

        {/* Account info */}
        <div className="glass-card p-5 space-y-3">
          <h2 className="text-sm font-semibold font-display uppercase tracking-wide text-muted-foreground">Account Info</h2>
          <div className="grid grid-cols-1 gap-2">
            {user?.user_metadata?.full_name && (
              <div className="flex items-center gap-3 rounded-lg bg-secondary/40 border border-border/30 px-4 py-3">
                <User className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Full Name</p>
                  <p className="text-sm font-medium">{user.user_metadata.full_name}</p>
                </div>
              </div>
            )}
            {user?.email && (
              <div className="flex items-center gap-3 rounded-lg bg-secondary/40 border border-border/30 px-4 py-3">
                <Mail className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Email</p>
                  <p className="text-sm font-medium">{user.email}</p>
                </div>
              </div>
            )}
            {user?.user_metadata?.contact && (
              <div className="flex items-center gap-3 rounded-lg bg-secondary/40 border border-border/30 px-4 py-3">
                <Phone className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Contact</p>
                  <p className="text-sm font-medium">{user.user_metadata.contact}</p>
                </div>
              </div>
            )}
            {user?.user_metadata?.org_name && (
              <div className="flex items-center gap-3 rounded-lg bg-secondary/40 border border-border/30 px-4 py-3">
                <Building2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Organization</p>
                  <p className="text-sm font-medium">{user.user_metadata.org_name}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Change password */}
        <div className="glass-card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold font-display uppercase tracking-wide text-muted-foreground flex items-center gap-2">
              <KeyRound className="w-4 h-4" /> Change Password
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">Choose a strong new password for your account.</p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Input
                type={pwShowNew ? "text" : "password"}
                placeholder="New password (min. 6 characters)"
                value={pwNew}
                onChange={(e) => { setPwNew(e.target.value); setPwError(null); setPwSuccess(false); }}
                className="pr-10"
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setPwShowNew((v) => !v)}
                tabIndex={-1}
                aria-label={pwShowNew ? "Hide" : "Show"}
              >
                {pwShowNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="relative">
              <Input
                type={pwShowConfirm ? "text" : "password"}
                placeholder="Confirm new password"
                value={pwConfirm}
                onChange={(e) => { setPwConfirm(e.target.value); setPwError(null); setPwSuccess(false); }}
                className="pr-10"
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setPwShowConfirm((v) => !v)}
                tabIndex={-1}
                aria-label={pwShowConfirm ? "Hide" : "Show"}
              >
                {pwShowConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {pwError && (
              <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2">{pwError}</p>
            )}
            {pwSuccess && (
              <p className="text-sm text-primary bg-primary/10 border border-primary/20 rounded-md px-3 py-2">Password updated successfully!</p>
            )}

            <Button
              className="w-full gap-2"
              disabled={pwLoading || !pwNew}
              onClick={handleUpdatePassword}
            >
              <KeyRound className="w-4 h-4" />
              {pwLoading ? "Updating…" : "Update Password"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
