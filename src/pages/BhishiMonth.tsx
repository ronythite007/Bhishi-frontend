import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { Bhishi, UchalEntry, BoliEntry } from "@/lib/bhishiStore";
import {
  loadAllBhishi,
  saveAllBhishi,
  generateBhishiId,
  expandShareIds,
  totalShares,
  targetPot,
  getMonthData,
  getMonthUchalTotal,
  getMonthCollected,
  getWinnersSet,
  queueBhishiSaveToSupabase,
} from "@/lib/bhishiStore";
import BhishiLayout from "@/components/BhishiLayout";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ClipboardCheck,
  HandCoins,
  Gavel,
  AlertTriangle,
  Users,
  Lock,
} from "lucide-react";

type MonthTab = "hajeri" | "uchal" | "boli";

const BhishiMonth = () => {
  const navigate = useNavigate();
  const { bhishiId, monthNumber: monthParam } = useParams<{ bhishiId: string; monthNumber: string }>();
  const monthNumber = Number(monthParam) || 1;
  const [bhishi, setBhishi] = useState<Bhishi | null>(null);
  const [tab, setTab] = useState<MonthTab>("hajeri");

  // Uchal form
  const [showUchalForm, setShowUchalForm] = useState(false);
  const [uchalMemberId, setUchalMemberId] = useState("");
  const [uchalAmount, setUchalAmount] = useState("");
  const [uchalInterestRate, setUchalInterestRate] = useState("2");
  const [uchalGuarantors, setUchalGuarantors] = useState<string[]>([]);

  // Boli form
  const [showBoliForm, setShowBoliForm] = useState(false);
  const [boliWinnerId, setBoliWinnerId] = useState("");
  const [boliWinningBid, setBoliWinningBid] = useState("");
  const [boliGuarantors, setBoliGuarantors] = useState<string[]>([]);
  const [attendanceInitialized, setAttendanceInitialized] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    const all = loadAllBhishi();
    setBhishi(all.find((b) => b.id === bhishiId) ?? null);
  }, [bhishiId]);

  useEffect(() => {
    if (!bhishi || attendanceInitialized) {
      return;
    }

    const md = getMonthData(bhishi, monthNumber);
    if (!md) {
      setAttendanceInitialized(true);
      return;
    }

    const normalizedAttendance = bhishi.members.map((member) => {
      const existing = md.attendance.find((a) => a.memberId === member.id);
      return existing ? existing : { memberId: member.id, paid: false };
    });

    const hasAllMembers = normalizedAttendance.length === bhishi.members.length;
    const allPaid = normalizedAttendance.length > 0 && normalizedAttendance.every((a) => a.paid);

    if (hasAllMembers && allPaid && !md.boli) {
      const resetAttendance = normalizedAttendance.map((a) => ({ ...a, paid: false }));
      const updated: Bhishi = {
        ...bhishi,
        months: bhishi.months.map((m) =>
          m.monthNumber !== monthNumber ? m : { ...m, attendance: resetAttendance }
        ),
      };
      persist(updated);
      setAttendanceInitialized(true);
      return;
    }

    const attendanceKey = JSON.stringify(md.attendance);
    const normalizedKey = JSON.stringify(normalizedAttendance);

    if (attendanceKey !== normalizedKey) {
      const updated: Bhishi = {
        ...bhishi,
        months: bhishi.months.map((m) =>
          m.monthNumber !== monthNumber ? m : { ...m, attendance: normalizedAttendance }
        ),
      };
      persist(updated);
    }

    setAttendanceInitialized(true);
  }, [bhishi, monthNumber, attendanceInitialized]);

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

  const md = getMonthData(bhishi, monthNumber);
  if (!md) {
    return (
      <BhishiLayout showBackTo={{ label: `Back to ${bhishi.name}`, path: `/bhishi/${bhishiId}`, position: "bottom" }}>
        <div className="text-center py-12">
          <p className="text-muted-foreground mb-3">Month not found.</p>
          <Button variant="secondary" onClick={() => navigate(`/bhishi/${bhishiId}`)}>Go Back</Button>
        </div>
      </BhishiLayout>
    );
  }

  const { members } = bhishi;
  const allShares = expandShareIds(members);
  const ts = totalShares(bhishi);
  const tp = targetPot(bhishi);
  const winnersSet = getWinnersSet(bhishi);
  const eligibleWinners = allShares.filter((s) => !winnersSet.has(s.id));
  const collected = getMonthCollected(bhishi, md);
  const uchalTotal = getMonthUchalTotal(md);
  const prevMonth = monthNumber > 1 ? getMonthData(bhishi, monthNumber - 1) : null;
  const carryForward = prevMonth ? prevMonth.carryForwardAmount : 0;

  // --- Actions ---

  const togglePaid = (memberId: string) => {
    const updated: Bhishi = {
      ...bhishi,
      months: bhishi.months.map((m) => {
        if (m.monthNumber !== monthNumber) return m;
        const existingEntry = m.attendance.find((a) => a.memberId === memberId);
        if (existingEntry) {
          return { ...m, attendance: m.attendance.map((a) => a.memberId === memberId ? { ...a, paid: !a.paid } : a) };
        } else {
          return { ...m, attendance: [...m.attendance, { memberId, paid: true }] };
        }
      }),
    };
    persist(updated);
  };

  const toggleUchalGuarantor = (memberId: string) => {
    setUchalGuarantors((prev) =>
      prev.includes(memberId) ? prev.filter((g) => g !== memberId) : prev.length < 3 ? [...prev, memberId] : prev
    );
  };

  const toggleBoliGuarantor = (shareId: string) => {
    setBoliGuarantors((prev) =>
      prev.includes(shareId) ? prev.filter((g) => g !== shareId) : prev.length < 3 ? [...prev, shareId] : prev
    );
  };

  const addUchal = () => {
    if (!uchalMemberId || !uchalAmount || uchalGuarantors.length < 3) return;
    const member = members.find((m) => m.id === uchalMemberId);
    if (!member) return;
    const amount = Number(uchalAmount);
    const rate = Number(uchalInterestRate) || 2;
    const monthlyInterest = Math.round((amount * rate) / 100);

    const uchal: UchalEntry = {
      id: generateBhishiId(),
      memberId: member.id,
      memberName: member.name,
      amount,
      interestRate: rate,
      monthlyInterest,
      guarantorIds: [...uchalGuarantors],
      monthNumber,
    };

    const updated: Bhishi = {
      ...bhishi,
      months: bhishi.months.map((m) => {
        if (m.monthNumber !== monthNumber) return m;
        return { ...m, uchals: [...m.uchals, uchal] };
      }),
    };
    persist(updated);
    setUchalMemberId("");
    setUchalAmount("");
    setUchalInterestRate("2");
    setUchalGuarantors([]);
    setShowUchalForm(false);
  };

  const removeUchal = (uchalId: string) => {
    const updated: Bhishi = {
      ...bhishi,
      months: bhishi.months.map((m) => {
        if (m.monthNumber !== monthNumber) return m;
        return { ...m, uchals: m.uchals.filter((u) => u.id !== uchalId) };
      }),
    };
    persist(updated);
  };

  const finalizeBoli = () => {
    if (!boliWinnerId || !boliWinningBid || boliGuarantors.length < 3) return;
    const winner = allShares.find((s) => s.id === boliWinnerId);
    if (!winner) return;
    const winningBid = Number(boliWinningBid);
    const payout = tp - winningBid - uchalTotal;
    const monthInterest = md.uchals.reduce((s, u) => s + u.monthlyInterest, 0);
    const bonus = winningBid + monthInterest;
    const nextCarryForward = Math.max(0, tp - collected + uchalTotal);

    const boli: BoliEntry = {
      winnerId: winner.id,
      winnerName: winner.name,
      winningBid,
      payout,
      guarantorIds: [...boliGuarantors],
    };

    const updated: Bhishi = {
      ...bhishi,
      months: bhishi.months.map((m) => {
        if (m.monthNumber !== monthNumber) return m;
        return { ...m, boli, carryForwardAmount: nextCarryForward };
      }),
      bonusPool: bhishi.bonusPool + bonus,
      totalUchalInterest: bhishi.totalUchalInterest + monthInterest,
    };
    persist(updated);
    setShowBoliForm(false);
    setBoliWinnerId("");
    setBoliWinningBid("");
    setBoliGuarantors([]);
  };

  // --- Renderers ---

  const renderHajeri = () => {
    const paidShares = md.attendance.reduce((sum, a) => {
      if (!a.paid) return sum;
      const member = members.find((m) => m.id === a.memberId);
      return sum + (member?.shares ?? 1);
    }, 0);
    const totalSharesForMonth = totalShares(bhishi);
    const targetCollected = tp;
    const percentage = targetCollected > 0 ? Math.round((collected / targetCollected) * 100) : 0;
    const progress = Math.min(100, Math.max(0, percentage));

    return (
      <div className="space-y-4 animate-fade-in-up">
        <div className="glass-card p-4">
          <h3 className="font-display font-semibold text-base mb-1">Hajeri — Attendance & Payment</h3>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <div className="rounded-xl bg-secondary/50 border border-border/40 px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Collected</p>
              <p className="text-lg font-bold font-display leading-none">₹{collected.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-primary/15 border border-primary/30 px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-primary/80">Target Pot</p>
              <p className="text-lg font-bold font-display leading-none text-primary">₹{tp.toLocaleString()}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">{paidShares}/{totalSharesForMonth} shares paid · ₹{bhishi.sharePrice.toLocaleString()}/share</p>
          <div className="mt-2">
            <Progress value={progress} className="h-2 rounded-full transition-all duration-500 ease-out" />
            <p className="text-[10px] text-muted-foreground mt-1">{percentage}% collected</p>
          </div>
          {carryForward > 0 && (
            <p className="text-xs text-yellow-500 mt-1 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Carry-forward: ₹{carryForward.toLocaleString()}</p>
          )}
        </div>

        <div className="glass-card p-4">
          <h4 className="font-display text-sm font-semibold text-muted-foreground mb-3">Payment Checklist</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead className="w-[90px]">Shares</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-[110px] text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => {
                const entry = md.attendance.find((a) => a.memberId === member.id);
                const isPaid = entry?.paid ?? false;
                const prevUchal = prevMonth?.uchals.filter((u) => u.memberId === member.id) ?? [];
                const uchalDue = prevUchal.reduce((sum, u) => sum + u.monthlyInterest, 0);
                const shareAmount = member.shares * bhishi.sharePrice;
                const perMemberCarry = carryForward > 0 && members.length > 0 ? Math.round(carryForward / members.length) : 0;
                const totalDue = shareAmount + uchalDue + perMemberCarry;

                return (
                  <TableRow
                    key={member.id}
                    className={isPaid ? "bg-primary/10 hover:bg-primary/15 border-primary/25" : "bg-secondary/20 hover:bg-secondary/35"}
                  >
                    <TableCell className="font-medium py-3">{member.name}</TableCell>
                    <TableCell className="py-3 text-muted-foreground">{member.shares}</TableCell>
                    <TableCell className={`py-3 text-right font-medium ${isPaid ? "text-primary" : "text-muted-foreground"}`}>
                      ₹{totalDue.toLocaleString()}
                      {uchalDue > 0 && <span className="text-yellow-500 ml-1 block text-xs">(incl ₹{uchalDue.toLocaleString()} uchal)</span>}
                    </TableCell>
                    <TableCell className="py-3 text-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        className={`h-7 min-w-[92px] border ${isPaid ? "bg-primary text-primary-foreground border-primary hover:bg-primary/90" : "bg-warning/20 text-warning border-warning/50 hover:bg-warning/30"}`}
                        onClick={() => togglePaid(member.id)}
                      >
                        {isPaid ? "Paid" : "Pending"}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  const renderUchal = () => (
    <div className="space-y-4 animate-fade-in-up">
      <div className="glass-card p-4">
        <h3 className="font-display font-semibold text-base mb-1">Uchal — Emergency Loans</h3>
        <p className="text-xs text-muted-foreground">Total Uchal: ₹{uchalTotal.toLocaleString()} (deducted from winner's payout)</p>
      </div>

      {md.uchals.length > 0 && (
        <div className="glass-card p-4">
          <h4 className="font-display text-sm font-semibold text-muted-foreground mb-3">Active Uchals</h4>
          <div className="space-y-2">
            {md.uchals.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2.5 px-3 rounded-lg bg-secondary/50 border border-border/30">
                <div>
                  <p className="text-sm font-medium">{u.memberName}</p>
                  <p className="text-xs text-muted-foreground">₹{u.amount.toLocaleString()} @ {u.interestRate}% · Interest ₹{u.monthlyInterest.toLocaleString()}/mo</p>
                  <p className="text-xs text-muted-foreground">Guarantors: {u.guarantorIds.map((gid) => members.find((m) => m.id === gid)?.name ?? gid).join(", ")}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeUchal(u.id)}>
                  <span className="text-xs">×</span>
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Button onClick={() => setShowUchalForm(true)} className="w-full gap-2" variant="secondary" disabled={md.boli !== null || members.length === 0}>
        <HandCoins className="w-4 h-4" /> Add Uchal
      </Button>

      <Dialog open={showUchalForm} onOpenChange={setShowUchalForm}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add Uchal</DialogTitle>
            <DialogDescription>Select member, amount, interest, and 3 guarantors.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground">Member</Label>
              <Select value={uchalMemberId} onValueChange={setUchalMemberId}>
                <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                <SelectContent>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-xs text-muted-foreground">Amount (₹)</Label><Input type="number" placeholder="Amount" value={uchalAmount} onChange={(e) => setUchalAmount(e.target.value)} /></div>
              <div><Label className="text-xs text-muted-foreground">Interest % / month</Label><Input type="number" placeholder="e.g. 2" value={uchalInterestRate} onChange={(e) => setUchalInterestRate(e.target.value)} /></div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Users className="w-3 h-3" /> 3 Guarantors (Jamindaar)
                <span className={uchalGuarantors.length >= 3 ? "text-primary ml-1" : "text-yellow-500 ml-1"}>({uchalGuarantors.length}/3)</span>
              </Label>
              <div className="mt-2 max-h-40 overflow-y-auto space-y-1 border border-border/40 rounded-lg p-2">
                {members.filter((m) => m.id !== uchalMemberId).map((m) => (
                  <div key={m.id} className={`flex items-center gap-2 py-1.5 px-2 rounded cursor-pointer hover:bg-secondary/60 ${uchalGuarantors.includes(m.id) ? "bg-primary/10" : ""}`} onClick={() => toggleUchalGuarantor(m.id)}>
                    <Checkbox checked={uchalGuarantors.includes(m.id)} className="pointer-events-none data-[state=checked]:bg-primary data-[state=checked]:border-primary" />
                    <span className="text-sm">{m.name}</span>
                  </div>
                ))}
              </div>
            </div>
            {uchalGuarantors.length < 3 && <p className="text-xs text-yellow-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Select 3 guarantors</p>}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setShowUchalForm(false)}>Cancel</Button>
            <Button onClick={addUchal} disabled={uchalGuarantors.length < 3 || !uchalMemberId || !uchalAmount}>Add Uchal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  const renderBoli = () => {
    const boli = md.boli;
    return (
      <div className="space-y-4 animate-fade-in-up">
        <div className="glass-card p-4">
          <h3 className="font-display font-semibold text-base mb-1">Boli / Auction — Payout</h3>
          <p className="text-xs text-muted-foreground">Payout = (₹{tp.toLocaleString()} - Bid) - Uchal ₹{uchalTotal.toLocaleString()}</p>
        </div>

        {boli ? (
          <div className="glass-card p-4 space-y-3">
            <div className="text-center py-4">
              <Gavel className="w-8 h-8 text-primary mx-auto mb-2" />
              <p className="font-display text-lg font-bold">{boli.winnerName}</p>
              <p className="text-sm text-muted-foreground">Winner of Month {monthNumber}</p>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Total Pot</span><span>₹{tp.toLocaleString()}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Winning Bid</span><span>₹{boli.winningBid.toLocaleString()}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Uchal Deductions</span><span>₹{uchalTotal.toLocaleString()}</span></div>
              <div className="border-t border-border/40 pt-2 flex justify-between text-sm">
                <span className="font-medium">Final Payout</span>
                <span className="font-bold text-primary">₹{boli.payout.toLocaleString()}</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Guarantors: {boli.guarantorIds.map((gid) => allShares.find((s) => s.id === gid)?.name ?? gid).join(", ")}</p>
          </div>
        ) : (
          <>
            {eligibleWinners.length === 0 ? (
              <div className="glass-card p-8 text-center"><p className="text-sm text-muted-foreground">All shares have won.</p></div>
            ) : (
              <Button onClick={() => setShowBoliForm(true)} className="w-full gap-2" variant="secondary"><Gavel className="w-4 h-4" /> Finalize Winner</Button>
            )}

            <Dialog open={showBoliForm} onOpenChange={setShowBoliForm}>
              <DialogContent className="glass-card border-border/60 sm:max-w-md max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="font-display">Finalize Month {monthNumber} Winner</DialogTitle>
                  <DialogDescription>Select winner, bid, and 3 guarantors.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">Winner</Label>
                    <Select value={boliWinnerId} onValueChange={setBoliWinnerId}>
                      <SelectTrigger><SelectValue placeholder="Select winner" /></SelectTrigger>
                      <SelectContent>{eligibleWinners.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Winning Bid (₹)</Label>
                    <Input type="number" placeholder="e.g. 70000" value={boliWinningBid} onChange={(e) => setBoliWinningBid(e.target.value)} />
                    {boliWinningBid && <p className="text-xs text-muted-foreground mt-1">Est. payout: ₹{(tp - Number(boliWinningBid) - uchalTotal).toLocaleString()}</p>}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users className="w-3 h-3" /> 3 Guarantors (Jamindaar)
                      <span className={boliGuarantors.length >= 3 ? "text-primary ml-1" : "text-yellow-500 ml-1"}>({boliGuarantors.length}/3)</span>
                    </Label>
                    <div className="mt-2 max-h-40 overflow-y-auto space-y-1 border border-border/40 rounded-lg p-2">
                      {allShares.filter((s) => s.id !== boliWinnerId).map((s) => (
                        <div key={s.id} className={`flex items-center gap-2 py-1.5 px-2 rounded cursor-pointer hover:bg-secondary/60 ${boliGuarantors.includes(s.id) ? "bg-primary/10" : ""}`} onClick={() => toggleBoliGuarantor(s.id)}>
                          <Checkbox checked={boliGuarantors.includes(s.id)} className="pointer-events-none data-[state=checked]:bg-primary data-[state=checked]:border-primary" />
                          <span className="text-sm">{s.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {boliGuarantors.length < 3 && <p className="text-xs text-yellow-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Select 3 guarantors</p>}
                </div>
                <DialogFooter>
                  <Button variant="secondary" onClick={() => setShowBoliForm(false)}>Cancel</Button>
                  <Button onClick={finalizeBoli} disabled={boliGuarantors.length < 3 || !boliWinnerId || !boliWinningBid}>Finalize Winner</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
    );
  };

  return (
    <BhishiLayout showBackTo={{ label: `Back to ${bhishi.name}`, path: `/bhishi/${bhishiId}`, position: "bottom" }}>
      {/* Month tabs */}
      <div className="glass-card p-1.5 flex w-full max-w-md items-center gap-1 mx-auto mb-4">
        <Button variant={tab === "hajeri" ? "default" : "ghost"} size="sm" className="gap-1.5 h-8 flex-1 rounded-md" onClick={() => setTab("hajeri")}><ClipboardCheck className="w-3.5 h-3.5" /><span className="text-xs">Hajeri</span></Button>
        <Button variant={tab === "uchal" ? "default" : "ghost"} size="sm" className="gap-1.5 h-8 flex-1 rounded-md" onClick={() => setTab("uchal")}><HandCoins className="w-3.5 h-3.5" /><span className="text-xs">Uchal</span></Button>
        <Button variant={tab === "boli" ? "default" : "ghost"} size="sm" className="gap-1.5 h-8 flex-1 rounded-md" onClick={() => setTab("boli")}><Gavel className="w-3.5 h-3.5" /><span className="text-xs">Boli</span></Button>
      </div>

      {tab === "hajeri" && renderHajeri()}
      {tab === "uchal" && renderUchal()}
      {tab === "boli" && renderBoli()}
    </BhishiLayout>
  );
};

export default BhishiMonth;
