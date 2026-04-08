import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { Bhishi, BhishiMember } from "@/lib/bhishiStore";
import { useAuth } from "@/hooks/useAuth";
import {
  loadAllBhishi,
  saveAllBhishi,
  generateBhishiId,
  totalShares,
  targetPot,
  getMonthData,
  queueBhishiSaveToSupabase,
  getMonthUchalTotal,
  getMonthCollected,
  getTotalBids,
  getMemberStats,
} from "@/lib/bhishiStore";
import BhishiLayout from "@/components/BhishiLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AppPagination from "@/components/AppPagination";
import {
  ArrowLeft,
  Users,
  CalendarDays,
  Plus,
  Trash2,
  Pencil,
  MoreVertical,
  TrendingUp,
  IndianRupee,
  Wallet,
} from "lucide-react";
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

type Tab = "members" | "months" | "settlement";

const BhishiDetail = () => {
  const navigate = useNavigate();
  const { bhishiId } = useParams<{ bhishiId: string }>();
  const [bhishi, setBhishi] = useState<Bhishi | null>(null);
  const [tab, setTab] = useState<Tab>("members");
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberContact, setMemberContact] = useState("");
  const [memberShares, setMemberShares] = useState("1");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editContact, setEditContact] = useState("");
  const [editShares, setEditShares] = useState("1");
  const [membersPage, setMembersPage] = useState(1);
  const [monthsPage, setMonthsPage] = useState(1);

  useEffect(() => {
    const all = loadAllBhishi();
    setBhishi(all.find((b) => b.id === bhishiId) ?? null);
  }, [bhishiId]);

  const { user } = useAuth();

  const persist = (updated: Bhishi) => {
    setBhishi(updated);
    const all = loadAllBhishi();
    const next = all.map((b) => (b.id === updated.id ? updated : b));
    saveAllBhishi(next);

    if (user?.id) {
      void queueBhishiSaveToSupabase(next, user.id);
    }
  };

  if (!bhishi) {
    return (
      <BhishiLayout showBackTo={{ label: "Back to Bhishi", path: "/bhishi", position: "bottom" }}>
        <div className="text-center py-12">
          <p className="text-muted-foreground mb-3">Bhishi not found.</p>
          <Button variant="secondary" onClick={() => navigate("/bhishi")}>Go Back</Button>
        </div>
      </BhishiLayout>
    );
  }

  const ts = totalShares(bhishi);
  const tp = targetPot(bhishi);
  const totalBids = getTotalBids(bhishi);
  const remainingShares = 25 - ts;

  const addMember = () => {
    if (!memberName.trim()) return;
    const count = Math.max(1, Math.min(Number(memberShares) || 1, remainingShares));
    if (count <= 0) return;
    const member: BhishiMember = { id: generateBhishiId(), name: memberName.trim(), contact: memberContact.trim(), shares: count };
    const updated: Bhishi = { ...bhishi, members: [...bhishi.members, member] };
    const newTs = totalShares(updated);
    while (updated.months.length < newTs) {
      const next = updated.months.length + 1;
      updated.months.push({ monthNumber: next, attendance: [], uchals: [], boli: null, carryForwardAmount: 0 });
    }
    for (const m of updated.months) {
      m.attendance.push({ memberId: member.id, paid: false });
    }
    persist(updated);
    setMemberName("");
    setMemberContact("");
    setMemberShares("1");
    setShowMemberForm(false);
  };

  const removeMember = (memberId: string) => {
    const m = bhishi.members.find((x) => x.id === memberId);
    if (!m) return;
    if (!window.confirm(`Delete member "${m.name}"?`)) return;
    const updated: Bhishi = {
      ...bhishi,
      members: bhishi.members.filter((x) => x.id !== memberId),
      months: bhishi.months.map((mo) => ({
        ...mo,
        attendance: mo.attendance.filter((a) => a.memberId !== memberId),
        uchals: mo.uchals.filter((u) => u.memberId !== memberId),
        boli: mo.boli?.winnerId === memberId ? null : mo.boli,
      })),
    };
    persist(updated);
  };

  const startEditMember = (m: BhishiMember) => {
    setEditingMemberId(m.id);
    setEditName(m.name);
    setEditContact(m.contact);
    setEditShares(String(m.shares));
  };

  const saveMemberEdit = () => {
    if (!editingMemberId || !editName.trim()) return;
    const old = bhishi.members.find((x) => x.id === editingMemberId);
    if (!old) return;
    const newCount = Math.max(1, Math.min(Number(editShares) || 1, remainingShares + old.shares));

    const updated: Bhishi = {
      ...bhishi,
      members: bhishi.members.map((m) =>
        m.id === editingMemberId ? { ...m, name: editName.trim(), contact: editContact.trim(), shares: newCount } : m
      ),
    };

    const newTs = totalShares(updated);
    while (updated.months.length < newTs) {
      const next = updated.months.length + 1;
      updated.months.push({ monthNumber: next, attendance: [], uchals: [], boli: null, carryForwardAmount: 0 });
      const lastMonth = updated.months[updated.months.length - 1];
      for (const member of updated.members) {
        if (!lastMonth.attendance.find((a) => a.memberId === member.id)) {
          lastMonth.attendance.push({ memberId: member.id, paid: false });
        }
      }
    }

    persist(updated);
    setEditingMemberId(null);
  };

  const renderHeader = () => {
    return (
      <div className="space-y-4 animate-fade-in-up">
        <div className="glass-card p-6 mb-4">
          <h2 className="font-display text-xl font-bold mb-1">{bhishi.name}</h2>
          <p className="text-sm text-muted-foreground">
            ₹{bhishi.sharePrice.toLocaleString()}/share · {bhishi.members.length} members · {ts} shares
          </p>
          <p className="text-sm text-primary mt-2">Pool: ₹{tp.toLocaleString()}</p>
        </div>
      </div>
    );
  };

  const renderMembers = () => {
    const MEMBERS_PAGE_SIZE = 8;
    const totalMemberPages = Math.max(1, Math.ceil(bhishi.members.length / MEMBERS_PAGE_SIZE));
    const safeMembersPage = Math.min(membersPage, totalMemberPages);
    const pagedMembers = bhishi.members.slice((safeMembersPage - 1) * MEMBERS_PAGE_SIZE, safeMembersPage * MEMBERS_PAGE_SIZE);
    const goToMemberPage = (p: number) => setMembersPage(Math.min(Math.max(p, 1), totalMemberPages));

    return (
    <div className="space-y-4 animate-fade-in-up">
      <Button onClick={() => setShowMemberForm(true)} className="w-full gap-2" variant="secondary" disabled={remainingShares <= 0}>
        <Plus className="w-4 h-4" /> {bhishi.members.length === 0 ? "Add First Member" : "Add Member"}
      </Button>

      {bhishi.members.length > 0 && (
        <div className="glass-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-muted-foreground">
              {bhishi.members.length} Member{bhishi.members.length !== 1 ? "s" : ""}
            </h3>
            <span className="text-xs text-muted-foreground">{ts}/25 shares</span>
          </div>
          <div className="space-y-2">
            {pagedMembers.map((m) => {
              const stats = getMemberStats(bhishi, m.id);

              return (
                <div key={m.id} className="flex items-center justify-between py-3 px-3 rounded-lg bg-secondary/50 border border-border/30">
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.contact && `${m.contact} · `}{m.shares} share{m.shares > 1 ? "s" : ""} · ₹{(m.shares * bhishi.sharePrice).toLocaleString()}/month
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                      <span className="rounded-full bg-accent/10 px-2 py-1 text-accent">
                        {stats.totalWins} win{stats.totalWins !== 1 ? "s" : ""}
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-1">
                        ₹{stats.totalMoney.toLocaleString()} won
                      </span>
                      <span className="rounded-full bg-primary/10 px-2 py-1 text-primary">
                        {stats.remainingShares} share{stats.remainingShares !== 1 ? "s" : ""} remaining
                      </span>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full bg-secondary/40 text-muted-foreground hover:text-foreground"><MoreVertical className="w-4 h-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => startEditMember(m)}><Pencil className="mr-2 h-4 w-4" /> Edit Member</DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => removeMember(m.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete Member</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })}
          </div>

          {bhishi.members.length > MEMBERS_PAGE_SIZE && (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-muted-foreground text-center">
                Showing {(safeMembersPage - 1) * MEMBERS_PAGE_SIZE + 1}-{Math.min(safeMembersPage * MEMBERS_PAGE_SIZE, bhishi.members.length)} of {bhishi.members.length} members
              </p>
              <AppPagination page={safeMembersPage} totalPages={totalMemberPages} onPageChange={goToMemberPage} />
            </div>
          )}
        </div>
      )}

      {/* navigation is handled by bottom Back to Bhishi button */}

      <Dialog open={showMemberForm} onOpenChange={setShowMemberForm}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Add Member</DialogTitle>
            <DialogDescription>Max {remainingShares} shares remaining.</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); addMember(); }}>
            <Input placeholder="Name" value={memberName} onChange={(e) => setMemberName(e.target.value)} autoFocus />
            <Input placeholder="Contact (optional)" value={memberContact} onChange={(e) => setMemberContact(e.target.value)} />
            <div>
              <Label className="text-xs text-muted-foreground">Number of Shares</Label>
              <Input type="number" placeholder="Shares" value={memberShares} onChange={(e) => setMemberShares(e.target.value)} min="1" max={remainingShares} />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setShowMemberForm(false)}>Cancel</Button>
              <Button type="submit" className="gap-1"><Plus className="w-3 h-3" /> Add Member</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingMemberId)} onOpenChange={(open) => !open && setEditingMemberId(null)}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Edit Member</DialogTitle>
            <DialogDescription>Update member details.</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); saveMemberEdit(); }}>
            <Input placeholder="Name" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
            <Input placeholder="Contact (optional)" value={editContact} onChange={(e) => setEditContact(e.target.value)} />
            <div>
              <Label className="text-xs text-muted-foreground">Number of Shares</Label>
              <Input type="number" placeholder="Shares" value={editShares} onChange={(e) => setEditShares(e.target.value)} min="1" />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditingMemberId(null)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
  };

  const renderMonths = () => {
    const MONTHS_PAGE_SIZE = 6;
    const sortedMonths = [...bhishi.months].sort((a, b) => a.monthNumber - b.monthNumber);
    const totalMonthPages = Math.max(1, Math.ceil(sortedMonths.length / MONTHS_PAGE_SIZE));
    const safeMonthsPage = Math.min(monthsPage, totalMonthPages);
    const pagedMonths = sortedMonths.slice((safeMonthsPage - 1) * MONTHS_PAGE_SIZE, safeMonthsPage * MONTHS_PAGE_SIZE);
    const goToMonthPage = (p: number) => setMonthsPage(Math.min(Math.max(p, 1), totalMonthPages));

    const formatMonthLabel = (monthNum: number) => {
      const base = new Date();
      base.setDate(1);
      const d = new Date(base.getFullYear(), base.getMonth() + monthNum - 1, 1);
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    };

    return (
    <div className="space-y-4 animate-fade-in-up">
      {bhishi.members.length === 0 ? (
        <div className="glass-card p-6 text-center">
          <p className="text-muted-foreground text-sm">Add members first to generate months.</p>
          <Button variant="secondary" className="mt-3 gap-2" onClick={() => setTab("members")}>
            <Users className="w-4 h-4" /> Go to Members
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {pagedMonths.map((m) => {
              const paid = m.attendance.filter((a) => a.paid).length;
              const total = m.attendance.length;
              const collected = m.attendance.filter((a) => a.paid).length * bhishi.sharePrice;
              const totalPool = total * bhishi.sharePrice;

              return (
                <button
                  key={m.monthNumber}
                  onClick={() => navigate(`/bhishi/${bhishiId}/month/${m.monthNumber}`)}
                  className="relative overflow-hidden w-full glass-card p-4 text-left hover:border-primary/50 transition-colors flex items-center justify-between"
                >
                  {m.boli && (
                    <div className="absolute right-0 top-0">
                      <div className="bg-primary text-primary-foreground text-[10px] font-semibold uppercase tracking-wide px-3 py-1 rounded-bl-md shadow-md">
                        Done
                      </div>
                    </div>
                  )}
                  <div>
                    <h3 className="font-display font-semibold">{formatMonthLabel(m.monthNumber)}</h3>
                    <div className="flex gap-3 text-xs text-muted-foreground mt-1">
                      <span>{paid}/{total} paid</span>
                      {m.uchals.length > 0 && <span className="text-yellow-500">Has Uchal</span>}
                      <span className="text-primary font-medium">
                        ₹{collected.toLocaleString()} / ₹{totalPool.toLocaleString()}
                      </span>
                    </div>
                    {m.boli && (
                      <p className="text-xs text-primary mt-1">{m.boli.winnerName} won · Bid ₹{m.boli.winningBid.toLocaleString()}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {sortedMonths.length > MONTHS_PAGE_SIZE && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-muted-foreground text-center">
                Showing {(safeMonthsPage - 1) * MONTHS_PAGE_SIZE + 1}-{Math.min(safeMonthsPage * MONTHS_PAGE_SIZE, sortedMonths.length)} of {sortedMonths.length} months
              </p>
              <AppPagination page={safeMonthsPage} totalPages={totalMonthPages} onPageChange={goToMonthPage} />
            </div>
          )}
        </>
      )}

      {/* navigation is handled by bottom Back to Bhishi button */}
    </div>
  );
  };

  const renderSettlement = () => {
    const completed = bhishi.months.filter((m) => m.boli).length;
    const allDone = completed === ts && ts > 0;

    return (
      <div className="space-y-4 animate-fade-in-up">
        <div className="text-center py-8">
          <h2 className="font-display text-xl font-bold mb-2">Settlement</h2>
          <p className="text-sm text-muted-foreground">{allDone ? "All months completed." : `${completed}/${ts} months completed.`}</p>
        </div>

      {/* navigation is handled by bottom Back to Bhishi button */}
      </div>
    );
  };

  return (
    <BhishiLayout showBackTo={{ label: "Back to Bhishi", path: "/bhishi", position: "bottom" }}>
      <div className="w-full max-w-3xl mx-auto space-y-4 px-1 sm:px-2">
        {renderHeader()}
        {/* Tab bar */}
        <div className="glass-card p-1.5 flex w-full max-w-xl sm:max-w-2xl items-center gap-3 mx-auto mb-4">
          <Button variant={tab === "members" ? "default" : "ghost"} size="sm" className="gap-1.5 h-8 flex-1 rounded-md" onClick={() => setTab("members")}><Users className="w-3.5 h-3.5" /><span className="text-xs">Members</span></Button>
          <Button variant={tab === "months" ? "default" : "ghost"} size="sm" className="gap-1.5 h-8 flex-1 rounded-md" onClick={() => setTab("months")}><CalendarDays className="w-3.5 h-3.5" /><span className="text-xs">Months</span></Button>
          <Button variant={tab === "settlement" ? "default" : "ghost"} size="sm" className="gap-1.5 h-8 flex-1 rounded-md" onClick={() => setTab("settlement")}>
          <IndianRupee className="w-3.5 h-3.5" /><span className="text-xs">Settle</span>
        </Button>
      </div>

      {tab === "members" && renderMembers()}
      {tab === "months" && renderMonths()}
      {tab === "settlement" && renderSettlement()}
    </div>
    </BhishiLayout>
  );
};

export default BhishiDetail;
