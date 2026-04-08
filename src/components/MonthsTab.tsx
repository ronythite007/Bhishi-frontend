import { useEffect, useMemo, useState } from "react";
import { Fund, getCurrentMonth, formatMonth } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { CalendarDays, Pencil, Trash2, MoreVertical } from "lucide-react";
import MonthDetail from "@/components/MonthDetail";
import AppPagination from "@/components/AppPagination";
import { usePagination } from "@/hooks/usePagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const MONTHS_PAGE_SIZE = 6;

interface Props {
  fund: Fund;
  onUpdate: (fund: Fund) => void;
  onDetailStateChange?: (isInDetail: boolean) => void;
}

const MonthsTab = ({ fund, onUpdate, onDetailStateChange }: Props) => {
  const [activeMonth, setActiveMonth] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | undefined>();
  const [editingMonth, setEditingMonth] = useState<string | null>(null);
  const [editMonthValue, setEditMonthValue] = useState(getCurrentMonth());

  const monthOptions = useMemo(() => {
    const options: string[] = [];
    const base = new Date();
    base.setDate(1);
    for (let i = -12; i < 24; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
      options.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    return options;
  }, []);

  const formatCycleDate = (month: string) => {
    const [year, mon] = month.split("-");
    const date = new Date(Number(year), Number(mon) - 1, 15);
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const createMonth = (month: string) => {
    if (!month) return false;
    const exists = fund.ledgers.find((l) => l.month === month);
    if (exists) return false;

    const ledger = {
      month,
      entries: fund.members.map((m) => ({ memberId: m.id, paid: false })),
      done: false,
    };
    onUpdate({ ...fund, ledgers: [...fund.ledgers, ledger] });
    return true;
  };

  const handleMonthSelect = (month: string) => {
    createMonth(month);
    setSelectedMonth(undefined);
  };

  const startMonthEdit = (month: string) => {
    setEditingMonth(month);
    setEditMonthValue(month);
  };

  const saveMonthEdit = () => {
    if (!editingMonth || !editMonthValue) return;

    const targetExists = fund.ledgers.some((l) => l.month === editMonthValue && l.month !== editingMonth);
    if (targetExists) {
      window.alert("This month already exists.");
      return;
    }

    onUpdate({
      ...fund,
      ledgers: fund.ledgers.map((l) =>
        l.month === editingMonth
          ? {
              ...l,
              month: editMonthValue,
            }
          : l,
      ),
      history: fund.history.map((h) =>
        h.month === editingMonth
          ? {
              ...h,
              month: editMonthValue,
            }
          : h,
      ),
    });
    setEditingMonth(null);
  };

  const deleteMonth = (month: string) => {
    const confirmed = window.confirm(`Delete ${formatMonth(month)}?`);
    if (!confirmed) return;

    onUpdate({
      ...fund,
      ledgers: fund.ledgers.filter((l) => l.month !== month),
      history: fund.history.filter((h) => h.month !== month),
    });

    if (activeMonth === month) {
      setActiveMonth(null);
    }
  };

  // Sort months descending
  const sortedLedgers = [...fund.ledgers].sort((a, b) => b.month.localeCompare(a.month));
  const {
    page,
    totalPages,
    pageItems: pagedLedgers,
    goToPage,
  } = usePagination(sortedLedgers, MONTHS_PAGE_SIZE);

  useEffect(() => {
    onDetailStateChange?.(activeMonth !== null);
  }, [activeMonth, onDetailStateChange]);

  if (activeMonth) {
    const ledger = fund.ledgers.find((l) => l.month === activeMonth);
    if (!ledger) {
      setActiveMonth(null);
      return null;
    }
    return (
      <MonthDetail
        fund={fund}
        month={activeMonth}
        onUpdate={onUpdate}
        onBack={() => setActiveMonth(null)}
      />
    );
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {fund.members.length === 0 ? (
        <div className="glass-card p-6 text-center">
          <p className="text-muted-foreground text-sm">Add members first before creating months.</p>
        </div>
      ) : (
        <>
          <div className="flex justify-center">
            <Select value={selectedMonth} onValueChange={handleMonthSelect}>
              <SelectTrigger className="h-8 w-[170px] text-xs bg-secondary/30 border-border/50">
                <SelectValue placeholder="Add a month" />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((month) => {
                  const exists = fund.ledgers.some((l) => l.month === month);
                  return (
                    <SelectItem key={month} value={month} disabled={exists}>
                      {formatMonth(month)} {exists ? "(added)" : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {sortedLedgers.length === 0 ? (
            <div className="glass-card p-6 text-center">
              <CalendarDays className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-muted-foreground text-sm">No months created yet. Add a month above to start.</p>
              <p className="text-muted-foreground text-xs mt-1">Cycle date auto set to 15th.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {pagedLedgers.map((ledger) => {
                const paid = ledger.entries.filter((e) => e.paid).length;
                const total = ledger.entries.length;
                const collected = fund.members
                  .filter((m) => ledger.entries.find((e) => e.memberId === m.id)?.paid)
                  .reduce((s, m) => s + m.shares * fund.sharePrice, 0);
                const totalPool = fund.members.reduce((s, m) => s + m.shares * fund.sharePrice, 0);

                return (
                  <button
                    key={ledger.month}
                    onClick={() => setActiveMonth(ledger.month)}
                    className="relative overflow-hidden w-full glass-card p-4 text-left hover:border-primary/50 transition-colors flex items-center justify-between"
                  >
                    {ledger.done && (
                      <div className="absolute right-0 top-0">
                        <div className="bg-primary text-primary-foreground text-[10px] font-semibold uppercase tracking-wide px-3 py-1 rounded-bl-md shadow-md">
                          Done
                        </div>
                      </div>
                    )}
                    <div>
                      <h3 className="font-display font-semibold">{formatMonth(ledger.month)}</h3>
                      <div className="flex gap-3 text-xs text-muted-foreground mt-1">
                        <span>{paid}/{total} paid</span>
                        <span>15th: {formatCycleDate(ledger.month)}</span>
                        <span className="text-primary font-medium">
                          ₹{collected.toLocaleString()} / ₹{totalPool.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full bg-secondary/40 text-muted-foreground hover:text-foreground"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenuItem onClick={() => startMonthEdit(ledger.month)}>
                            <Pencil className="mr-2 h-4 w-4" /> Edit Month
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => deleteMonth(ledger.month)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Delete Month
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </button>
                );
              })}

              <div className="mt-3 space-y-2">
                <p className="text-xs text-muted-foreground text-center">
                  Showing {(page - 1) * MONTHS_PAGE_SIZE + 1}-{Math.min(page * MONTHS_PAGE_SIZE, sortedLedgers.length)} of {sortedLedgers.length} months
                </p>
                <AppPagination page={page} totalPages={totalPages} onPageChange={goToPage} />
              </div>
            </div>
          )}

          <Dialog open={Boolean(editingMonth)} onOpenChange={(open) => !open && setEditingMonth(null)}>
            <DialogContent className="glass-card border-border/60 sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="font-display">Edit Month</DialogTitle>
                <DialogDescription>
                  Select a new month. Cycle date remains fixed on 15th.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <Select value={editMonthValue} onValueChange={setEditMonthValue}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select month" />
                  </SelectTrigger>
                  <SelectContent>
                    {monthOptions.map((month) => (
                      <SelectItem key={month} value={month}>
                        {formatMonth(month)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <DialogFooter>
                  <Button type="button" variant="secondary" onClick={() => setEditingMonth(null)}>
                    Cancel
                  </Button>
                  <Button type="button" onClick={saveMonthEdit}>
                    Save Changes
                  </Button>
                </DialogFooter>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
};

export default MonthsTab;
