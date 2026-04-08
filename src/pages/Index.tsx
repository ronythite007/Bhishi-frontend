import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Fund } from "@/lib/store";
import FundDashboard from "@/components/FundDashboard";
import { Plus, ArrowLeft, Coins, Search, MoreVertical, Pencil, Trash2, Menu, House, FolderOpen, Sun, Moon, Palette, LogOut, CircleUserRound, Users, CalendarDays, IndianRupee, TrendingUp, FileCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AppPagination from "@/components/AppPagination";
import { usePagination } from "@/hooks/usePagination";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/apiClient";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const FUNDS_PAGE_SIZE = 6;

const Index = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [funds, setFunds] = useState<Fund[]>([]);
  const [isLoadingFunds, setIsLoadingFunds] = useState(true);
  const [activeFundId, setActiveFundId] = useState<string | null>(null);
  const [showFundBack, setShowFundBack] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    return (localStorage.getItem("theme") as "dark" | "light") || "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.add("light");
      root.classList.remove("dark");
    } else {
      root.classList.remove("light");
      root.classList.add("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  const [searchQuery, setSearchQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [editingFundId, setEditingFundId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFunds = normalizedQuery
    ? funds.filter((fund) => fund.name.toLowerCase().includes(normalizedQuery))
    : funds;

  const {
    page: fundsPage,
    totalPages: totalFundPages,
    pageItems: pagedFunds,
    goToPage: goToFundsPage,
  } = usePagination(filteredFunds, FUNDS_PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;

    const loadFundsFromApi = async () => {
      setActiveFundId(null);
      setIsLoadingFunds(true);

      try {
        const remoteFunds = await apiRequest<Fund[]>("/api/funds");
        if (!cancelled) {
          setFunds(remoteFunds);
        }
      } catch {
        if (!cancelled) {
          setFunds([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingFunds(false);
        }
      }
    };

    void loadFundsFromApi();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const updateFund = (updated: Fund) => {
    setFunds((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));

    void apiRequest<Fund>(`/api/funds/${updated.id}`, {
      method: "PUT",
      body: JSON.stringify(updated),
    })
      .then((serverFund) => {
        setFunds((prev) => prev.map((f) => (f.id === serverFund.id ? serverFund : f)));
      })
      .catch(() => {
        // Keep optimistic state in UI even if save fails; next reload syncs server state.
      });
  };

  const createFund = async () => {
    if (!newName.trim() || !newPrice) return;

    try {
      const fund = await apiRequest<Fund>("/api/funds", {
        method: "POST",
        body: JSON.stringify({
          name: newName.trim(),
          sharePrice: Number(newPrice),
        }),
      });

      setFunds((prev) => [...prev, fund]);
      setNewName("");
      setNewPrice("");
      setShowForm(false);
    } catch {
      // Leave dialog open so user can retry.
    }
  };

  const startEditFund = (fund: Fund) => {
    setEditingFundId(fund.id);
    setEditName(fund.name);
    setEditPrice(String(fund.sharePrice));
  };

  const saveFundEdit = () => {
    if (!editingFundId || !editName.trim() || !editPrice) return;
    setFunds((prev) =>
      prev.map((f) =>
        f.id === editingFundId
          ? {
              ...f,
              name: editName.trim(),
              sharePrice: Number(editPrice),
            }
          : f,
      ),
    );
    setEditingFundId(null);
  };

  const deleteFund = (fundId: string) => {
    const toDelete = funds.find((f) => f.id === fundId);
    if (!toDelete) return;
    const confirmed = window.confirm(`Delete fund "${toDelete.name}"? This will remove members, months, and history.`);
    if (!confirmed) return;
    setFunds((prev) => prev.filter((f) => f.id !== fundId));
    void apiRequest<boolean>(`/api/funds/${fundId}`, { method: "DELETE" }).catch(() => {
      // Keep optimistic removal in UI even if delete request fails.
    });
  };

  const activeFund = funds.find((f) => f.id === activeFundId);
  const goHome = () => {
    setActiveFundId(null);
    setShowSearch(false);
  };

  if (isLoadingFunds) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-12 w-12 rounded-xl gradient-primary grid place-items-center shadow-lg shadow-primary/20 animate-pulse">
            <Coins className="w-6 h-6 text-primary-foreground" />
          </div>
          <p className="text-sm">Loading funds from server...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border/40 bg-background/90 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 text-left"
            onClick={goHome}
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

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" className="rounded-full" aria-label="Open menu">
                <Menu className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[180px]">
              <DropdownMenuLabel>Navigation</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={goHome}>
                <House className="mr-2 h-4 w-4" /> Home
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  goHome();
                  setShowForm(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" /> New Fund
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  goHome();
                  setShowSearch((prev) => !prev);
                }}
              >
                <Search className="mr-2 h-4 w-4" /> Toggle Search
              </DropdownMenuItem>
              {activeFund && (
                <DropdownMenuItem onClick={goHome}>
                  <FolderOpen className="mr-2 h-4 w-4" /> Funds List
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/bhishi")}>
                <FileCheck className="mr-2 h-4 w-4" /> Bhishi
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/profile")}>
                <CircleUserRound className="mr-2 h-4 w-4" /> Profile
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Palette className="mr-2 h-4 w-4" /> Theme
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem
                    onClick={() => setTheme("light")}
                    className={theme === "light" ? "bg-accent text-accent-foreground font-medium" : ""}
                  >
                    <Sun className="mr-2 h-4 w-4" /> Light
                    {theme === "light" && <span className="ml-auto text-xs">✓</span>}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setTheme("dark")}
                    className={theme === "dark" ? "bg-accent text-accent-foreground font-medium" : ""}
                  >
                    <Moon className="mr-2 h-4 w-4" /> Dark
                    {theme === "dark" && <span className="ml-auto text-xs">✓</span>}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => void signOut()}
              >
                <LogOut className="mr-2 h-4 w-4" /> Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className={`p-4 max-w-2xl mx-auto min-h-[calc(100vh-72px)] ${!activeFund && funds.length === 0 ? "flex flex-col justify-center" : ""}`}>
        {activeFund ? (
          <>
            <FundDashboard
              fund={activeFund}
              onUpdate={updateFund}
              onRootStateChange={setShowFundBack}
            />
            {showFundBack && (
              <div className="flex justify-center pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
                  onClick={goHome}
                  aria-label="Back to funds"
                  title="Back to funds"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Funds
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Hero */}
            <div className="mb-6 animate-fade-in-up">
              <div className="glass-card p-6 relative overflow-hidden">
                {/* subtle background glow */}
                <div className="pointer-events-none absolute -top-10 -right-10 w-48 h-48 rounded-full bg-primary/10 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-8 -left-8 w-36 h-36 rounded-full bg-accent/10 blur-3xl" />

                <div className="relative">
                  <div className="text-center mb-1">
                    <p className="text-xs text-muted-foreground">
                      {user?.user_metadata?.full_name
                        ? `Welcome back, ${user.user_metadata.full_name}`
                        : "Manage your chit funds with ease"}
                    </p>
                  </div>

                  {/* Stats row */}
                  {funds.length > 0 && (
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-secondary/50 border border-border/40 px-3 py-2.5 flex flex-col gap-0.5">
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Funds</p>
                        <p className="text-lg font-bold font-display leading-none">{funds.length}</p>
                      </div>
                      <div className="rounded-xl bg-secondary/50 border border-border/40 px-3 py-2.5 flex flex-col gap-0.5">
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Members</p>
                        <p className="text-lg font-bold font-display leading-none">
                          {funds.reduce((s, f) => s + f.members.length, 0)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-primary/15 border border-primary/30 px-3 py-2.5 flex flex-col gap-0.5">
                        <p className="text-[10px] uppercase tracking-wide text-primary/80">Total Pool</p>
                        <p className="text-lg font-bold font-display leading-none text-primary">
                          ₹{funds.reduce((s, f) => s + f.members.reduce((ms, m) => ms + m.shares * f.sharePrice, 0), 0).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Search + New Fund */}
            <div className="flex items-center gap-2 mb-4 animate-fade-in-up">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Search funds…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button className="gap-1.5 shrink-0" onClick={() => setShowForm(true)}>
                <Plus className="w-3.5 h-3.5" /> New Fund
              </Button>
            </div>

            <div className="space-y-3">
              {pagedFunds.map((fund) => {
                const totalPool = fund.members.reduce((s, m) => s + m.shares * fund.sharePrice, 0);
                const activeMonths = fund.ledgers.length;
                return (
                <button
                  key={fund.id}
                  onClick={() => setActiveFundId(fund.id)}
                  className="w-full glass-card p-4 text-left hover:border-primary/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display font-semibold text-base leading-snug truncate">{fund.name}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">₹{fund.sharePrice.toLocaleString()} / share</p>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full bg-secondary/40 text-muted-foreground hover:text-foreground flex-shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenuItem onClick={() => startEditFund(fund)}>
                            <Pencil className="mr-2 h-4 w-4" /> Edit Fund
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => deleteFund(fund.id)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Delete Fund
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {/* Stats chips */}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/60 border border-border/40 px-2.5 py-1 text-xs text-muted-foreground">
                        <Users className="w-3 h-3" />
                        {fund.members.length} member{fund.members.length !== 1 ? "s" : ""}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/60 border border-border/40 px-2.5 py-1 text-xs text-muted-foreground">
                        <CalendarDays className="w-3 h-3" />
                        {activeMonths} month{activeMonths !== 1 ? "s" : ""}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/30 px-2.5 py-1 text-xs font-semibold text-primary">
                        <TrendingUp className="w-3 h-3" />
                        Pool ₹{totalPool.toLocaleString()}
                      </span>
                    </div>
                </button>
                );
              })}
            </div>

            {filteredFunds.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs text-muted-foreground text-center">
                  Showing {(fundsPage - 1) * FUNDS_PAGE_SIZE + 1}-{Math.min(fundsPage * FUNDS_PAGE_SIZE, filteredFunds.length)} of {filteredFunds.length} funds
                </p>
                <AppPagination
                  page={fundsPage}
                  totalPages={totalFundPages}
                  onPageChange={goToFundsPage}
                />
              </div>
            )}

            {filteredFunds.length === 0 && funds.length > 0 && (
              <p className="text-sm text-muted-foreground text-center mt-6">
                No funds found for your search.
              </p>
            )}

            {funds.length === 0 && (
              <div className="glass-card p-8 text-center animate-fade-in-up">
                <div className="h-14 w-14 rounded-2xl gradient-primary grid place-items-center mx-auto mb-4 shadow-lg shadow-primary/20">
                  <Coins className="w-7 h-7 text-primary-foreground" />
                </div>
                <h3 className="font-display font-semibold text-base mb-1">No funds yet</h3>
                <p className="text-sm text-muted-foreground mb-4">Create your first chit fund to get started.</p>
                <Button className="gap-2" onClick={() => setShowForm(true)}>
                  <Plus className="w-4 h-4" /> Create Fund
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Create New Fund</DialogTitle>
            <DialogDescription>
              Add fund details to start tracking monthly collections.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createFund();
            }}
          >
            <Input
              placeholder="Fund Name (e.g. 2026 Rohan Fund)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
            />
            <Input
              type="number"
              placeholder="Share Price (e.g. 3000)"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
            />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Fund</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingFundId)} onOpenChange={(open) => !open && setEditingFundId(null)}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Edit Fund</DialogTitle>
            <DialogDescription>
              Update fund name and share price.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveFundEdit();
            }}
          >
            <Input
              placeholder="Fund Name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              autoFocus
            />
            <Input
              type="number"
              placeholder="Share Price"
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
            />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditingFundId(null)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default Index;
