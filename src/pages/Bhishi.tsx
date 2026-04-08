import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { Bhishi as BhishiType } from "@/lib/bhishiStore";
import {
  loadAllBhishi,
  saveAllBhishi,
  generateBhishiId,
  totalShares,
  targetPot,
  getTotalBids,
  loadBhishiFromSupabase,
  queueBhishiSaveToSupabase,
  mergeBhishi,
} from "@/lib/bhishiStore";
import { useAuth } from "@/hooks/useAuth";
import BhishiLayout from "@/components/BhishiLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AppPagination from "@/components/AppPagination";
import { usePagination } from "@/hooks/usePagination";
import { Plus, Users, CalendarDays, IndianRupee, TrendingUp, Search, MoreVertical, Pencil, Trash2, FileCheck } from "lucide-react";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const BHISHI_PAGE_SIZE = 6;

const Bhishi = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [list, setList] = useState<BhishiType[]>(() => loadAllBhishi());
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const loadData = async () => {
      const local = loadAllBhishi();
      if (local.length > 0) {
        setList(local);
      }

      if (user?.id) {
        const remote = await loadBhishiFromSupabase(user.id);
        if (remote) {
          const merged = mergeBhishi(local, remote);
          setList(merged);
          saveAllBhishi(merged);
        }
      }
    };

    void loadData();
  }, [user?.id]);

  useEffect(() => {
    saveAllBhishi(list);

    if (user?.id) {
      void queueBhishiSaveToSupabase(list, user.id);
    }
  }, [list, user?.id]);

  const filtered = searchQuery.trim()
    ? list.filter((b) => b.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : list;

  const {
    page: bhishiPage,
    totalPages: totalBhishiPages,
    pageItems: pagedBhishi,
    goToPage: goToBhishiPage,
  } = usePagination(filtered, BHISHI_PAGE_SIZE);

  const createBhishi = () => {
    if (!newName.trim() || !newPrice) return;
    const b: BhishiType = {
      id: generateBhishiId(),
      name: newName.trim(),
      sharePrice: Number(newPrice),
      members: [],
      months: [],
      bonusPool: 0,
      totalUchalInterest: 0,
    };
    setList((prev) => [...prev, b]);
    setNewName("");
    setNewPrice("");
    setShowForm(false);
  };

  const startEdit = (b: BhishiType) => {
    setEditingId(b.id);
    setEditName(b.name);
    setEditPrice(String(b.sharePrice));
  };

  const saveEdit = () => {
    if (!editingId || !editName.trim() || !editPrice) return;
    setList((prev) =>
      prev.map((b) =>
        b.id === editingId ? { ...b, name: editName.trim(), sharePrice: Number(editPrice) } : b
      )
    );
    setEditingId(null);
  };

  const removeBhishi = (id: string) => {
    const b = list.find((x) => x.id === id);
    if (!b) return;
    if (!window.confirm(`Delete Bhishi "${b.name}"? All data will be lost.`)) return;
    setList((prev) => prev.filter((x) => x.id !== id));
  };

  return (
    <BhishiLayout>
      {/* Hero stats */}
      {list.length > 0 && (
        <div className="mb-4 animate-fade-in-up">
          <div className="glass-card p-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-secondary/50 border border-border/40 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Bhishi</p>
                <p className="text-lg font-bold font-display leading-none">{list.length}</p>
              </div>
              <div className="rounded-xl bg-primary/15 border border-primary/30 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wide text-primary/80">Members</p>
                <p className="text-lg font-bold font-display leading-none text-primary">
                  {list.reduce((s, b) => s + b.members.length, 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search + Create */}
      <div className="flex items-center gap-2 mb-4 animate-fade-in-up">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search bhishi…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button className="gap-1.5 shrink-0" onClick={() => setShowForm(true)}>
          <Plus className="w-3.5 h-3.5" /> Add Bhishi
        </Button>
      </div>

      {/* List */}
      <div className="space-y-3">
        {pagedBhishi.map((b) => {
          const ts = totalShares(b);
          const tp = targetPot(b);
          const totalBids = getTotalBids(b);
          const monthsDone = b.months.filter((m) => m.boli).length;
          return (
            <button
              key={b.id}
              onClick={() => navigate(`/bhishi/${b.id}`)}
              className="w-full glass-card p-4 text-left hover:border-primary/50 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display font-semibold text-base leading-snug truncate">{b.name}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    ₹{b.sharePrice.toLocaleString()} / share · {monthsDone}/{ts} months done
                  </p>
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
                    <DropdownMenuItem onClick={() => startEdit(b)}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => removeBhishi(b.id)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/60 border border-border/40 px-2.5 py-1 text-xs text-muted-foreground">
                  <Users className="w-3 h-3" /> {b.members.length} member{b.members.length !== 1 ? "s" : ""}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/60 border border-border/40 px-2.5 py-1 text-xs text-muted-foreground">
                  <CalendarDays className="w-3 h-3" /> {ts} share{ts !== 1 ? "s" : ""}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/30 px-2.5 py-1 text-xs font-semibold text-primary">
                  <TrendingUp className="w-3 h-3" /> Pool ₹{tp.toLocaleString()}
                </span>
                {totalBids > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 border border-accent/30 px-2.5 py-1 text-xs font-semibold text-accent">
                    <IndianRupee className="w-3 h-3" /> Bids ₹{totalBids.toLocaleString()}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs text-muted-foreground text-center">
            Showing {(bhishiPage - 1) * BHISHI_PAGE_SIZE + 1}-{Math.min(bhishiPage * BHISHI_PAGE_SIZE, filtered.length)} of {filtered.length} bhishi
          </p>
          <AppPagination
            page={bhishiPage}
            totalPages={totalBhishiPages}
            onPageChange={goToBhishiPage}
          />
        </div>
      )}

      {/* Empty state */}
      {list.length === 0 && (
        <div className="glass-card p-8 text-center animate-fade-in-up">
          <div className="h-14 w-14 rounded-2xl gradient-primary grid place-items-center mx-auto mb-4 shadow-lg shadow-primary/20">
            <FileCheck className="w-7 h-7 text-primary-foreground" />
          </div>
          <h3 className="font-display font-semibold text-base mb-1">No Bhishi yet</h3>
          <p className="text-sm text-muted-foreground mb-4">Create your first Bhishi to start managing.</p>
          <Button className="gap-2" onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Add Bhishi
          </Button>
        </div>
      )}

      {filtered.length === 0 && list.length > 0 && (
        <p className="text-sm text-muted-foreground text-center mt-6">No bhishi found for your search.</p>
      )}

      {/* Create dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Add New Bhishi</DialogTitle>
            <DialogDescription>Enter bhishi name and share price. Months will be calculated based on members' shares.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => { e.preventDefault(); createBhishi(); }}
          >
            <Input placeholder="Bhishi Name (e.g. 2026 Rohan Bhishi)" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
            <Input type="number" placeholder="Share Price (e.g. 15000)" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit">Create Bhishi</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={Boolean(editingId)} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Edit Bhishi</DialogTitle>
            <DialogDescription>Update name and share price.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => { e.preventDefault(); saveEdit(); }}
          >
            <Input placeholder="Bhishi Name" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
            <Input type="number" placeholder="Share Price" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditingId(null)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </BhishiLayout>
  );
};

export default Bhishi;
