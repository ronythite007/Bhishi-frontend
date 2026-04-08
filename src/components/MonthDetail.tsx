import { useMemo, useState } from "react";
import { Fund, WinnerDetail, formatMonth } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, PenLine, Target, X } from "lucide-react";
import SpinWheelTab from "@/components/SpinWheelTab";
import SignatureBoardDialog from "@/components/SignatureBoardDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Props {
  fund: Fund;
  month: string;
  onUpdate: (fund: Fund) => void;
  onBack: () => void;
}

const MonthDetail = ({ fund, month, onUpdate, onBack }: Props) => {
  const [showSpin, setShowSpin] = useState(false);
  const [signingTarget, setSigningTarget] = useState<{
    historyIndex: number;
    detailIndex: number;
    winnerName: string;
  } | null>(null);

  const ledger = fund.ledgers.find((l) => l.month === month);
  if (!ledger) return null;

  const monthHistory = useMemo(
    () =>
      fund.history
        .map((record, historyIndex) => ({ record, historyIndex }))
        .filter(({ record }) => record.month === month)
        .sort((a, b) => new Date(b.record.date).getTime() - new Date(a.record.date).getTime()),
    [fund.history, month],
  );

  const getMemberById = (memberId: string) => fund.members.find((m) => m.id === memberId);

  const getWinsUpToRecord = (memberId: string, upToDate: string) =>
    fund.history.reduce((count, r) => {
      if (new Date(r.date) > new Date(upToDate)) return count;
      if (r.winnerDetails?.length) {
        return count + r.winnerDetails.filter((d) => d.memberId === memberId).length;
      }
      if (r.winnerIds?.length) {
        return count + r.winnerIds.filter((id) => id === memberId).length;
      }
      const member = getMemberById(memberId);
      if (!member) return count;
      return count + r.winners.filter((name) => name === member.name).length;
    }, 0);

  const getRecordDetails = (record: Fund["history"][number]): WinnerDetail[] => {
    if (record.winnerDetails?.length) {
      return record.winnerDetails.map((detail) => {
        const member = getMemberById(detail.memberId);
        const winsUpTo = getWinsUpToRecord(detail.memberId, record.date);

        return {
          ...detail,
          remainingShares: Math.max((member?.shares ?? 0) - winsUpTo, 0),
        };
      });
    }

    return record.winners.map((winnerName, winnerIndex) => {
      const memberId = record.winnerIds?.[winnerIndex] ?? "";
      const member = memberId ? fund.members.find((m) => m.id === memberId) : undefined;
      const winsUpTo = member ? getWinsUpToRecord(member.id, record.date) : 0;

      return {
        memberId,
        name: winnerName,
        contact: member?.contact ?? "",
        amountReceived: record.amount / Math.max(record.winners.length, 1),
        remainingShares: Math.max((member?.shares ?? 0) - winsUpTo, 0),
        note: "",
      };
    });
  };

  const saveSignatureForTarget = (signatureDataUrl: string) => {
    if (!signingTarget) return;

    const { historyIndex, detailIndex } = signingTarget;
    const targetRecord = fund.history[historyIndex];
    if (!targetRecord) return;

    const details = getRecordDetails(targetRecord);
    const updatedDetails = details.map((detail, index) =>
      index === detailIndex
        ? {
            ...detail,
            signatureDataUrl,
            signatureSignedAt: new Date().toISOString(),
          }
        : detail,
    );

    const updatedHistory = fund.history.map((record, index) =>
      index === historyIndex
        ? {
            ...record,
            winnerDetails: updatedDetails,
          }
        : record,
    );

    onUpdate({ ...fund, history: updatedHistory });
  };

  const signingInitialSignature = signingTarget
    ? getRecordDetails(fund.history[signingTarget.historyIndex] ?? { winners: [], amount: 0, date: "", month }).at(signingTarget.detailIndex)?.signatureDataUrl
    : undefined;

  const togglePaid = (memberId: string) => {
    const updatedLedgers = fund.ledgers.map((l) =>
      l.month === month
        ? {
            ...l,
            entries: (() => {
              const existingEntry = l.entries.find((e) => e.memberId === memberId);
              if (existingEntry) {
                return l.entries.map((e) =>
                  e.memberId === memberId ? { ...e, paid: !e.paid } : e
                );
              }

              // Backfill missing ledger rows so every member's status can be toggled.
              return [...l.entries, { memberId, paid: true }];
            })(),
          }
        : l
    );
    onUpdate({ ...fund, ledgers: updatedLedgers });
  };

  const totalPool = fund.members.reduce((s, m) => s + m.shares * fund.sharePrice, 0);
  const collected = fund.members
    .filter((m) => ledger.entries.find((e) => e.memberId === m.id)?.paid)
    .reduce((s, m) => s + m.shares * fund.sharePrice, 0);
  const progress = totalPool > 0 ? (collected / totalPool) * 100 : 0;

  if (showSpin) {
    return (
      <div className="space-y-4 animate-fade-in-up">
        <SpinWheelTab fund={fund} onUpdate={onUpdate} month={month} />
        <div className="flex justify-center pt-1">
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
            onClick={() => setShowSpin(false)}
            aria-label={`Back to ${formatMonth(month)}`}
            title={`Back to ${formatMonth(month)}`}
          >
            <ArrowLeft className="w-4 h-4" /> Back to Month Details
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Collection Status */}
      <div className="glass-card p-4">
        <h3 className="font-display font-semibold mb-1">{formatMonth(month)}</h3>
        <div className="flex justify-between text-sm text-muted-foreground mb-2">
          <span>Collection Status</span>
          <span className="text-primary font-medium">
            ₹{collected.toLocaleString()} / ₹{totalPool.toLocaleString()}
          </span>
        </div>
        <Progress value={progress} className="h-3" />
      </div>

      {/* Member checklist */}
      <div className="glass-card p-2">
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
            {fund.members.map((m) => {
              const entry = ledger.entries.find((e) => e.memberId === m.id);
              const paid = entry?.paid ?? false;
              const amount = m.shares * fund.sharePrice;

              return (
                <TableRow
                  key={m.id}
                  className={paid ? "bg-primary/10 hover:bg-primary/15 border-primary/25" : "bg-secondary/20 hover:bg-secondary/35"}
                >
                  <TableCell className="font-medium py-3">{m.name}</TableCell>
                  <TableCell className="py-3 text-muted-foreground">{m.shares}</TableCell>
                  <TableCell className={`py-3 text-right font-medium ${paid ? "text-primary" : "text-muted-foreground"}`}>
                    ₹{amount.toLocaleString()}
                  </TableCell>
                  <TableCell className="py-3 text-center">
                    <Button
                      size="sm"
                      variant="ghost"
                      className={`h-7 min-w-[92px] border ${paid ? "bg-primary text-primary-foreground border-primary hover:bg-primary/90" : "bg-warning/20 text-warning border-warning/50 hover:bg-warning/30"}`}
                      onClick={() => togglePaid(m.id)}
                    >
                      {paid ? "Paid" : "Pending"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Spin Wheel Button */}
      <Button
        onClick={() => setShowSpin(true)}
        className="w-full gap-2 gradient-gold text-accent-foreground font-display font-semibold"
      >
        <Target className="w-4 h-4" /> Open Spin Wheel
      </Button>

      {monthHistory.length > 0 && (
        <div className="glass-card p-4">
          <h3 className="font-display text-sm font-semibold mb-2">This Month History</h3>
          <div className="space-y-2">
            {monthHistory.map(({ record, historyIndex }, index) => {
              const details = getRecordDetails(record);

              return (
                <div key={`${record.date}-${index}`} className="rounded-lg bg-secondary/30 p-3">
                  <div className="space-y-2">
                    {details.map((detail, detailIndex) => (
                      <div key={`${record.date}-${detail.name}-${detailIndex}`} className="text-sm border-b border-border/30 pb-2 last:border-0">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-accent">{detail.name}</p>
                            <p className="text-xs text-muted-foreground">{detail.contact || "No contact"}</p>
                          </div>
                          <p className="font-semibold">₹{detail.amountReceived.toLocaleString()}</p>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {detail.remainingShares} share{detail.remainingShares !== 1 ? "s" : ""} remaining
                        </p>
                        {detail.note && (
                          <p className="mt-1 text-xs text-muted-foreground">Note: {detail.note}</p>
                        )}
                        <div className="mt-2 space-y-2">
                          {!detail.signatureDataUrl && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 gap-1.5 rounded-md border border-border/50 bg-background/35 px-3 text-xs font-medium text-foreground/90 hover:bg-background/55"
                              onClick={() =>
                                setSigningTarget({
                                  historyIndex,
                                  detailIndex,
                                  winnerName: detail.name,
                                })
                              }
                            >
                              <PenLine className="h-3.5 w-3.5" />
                              Add Signature
                            </Button>
                          )}
                          {detail.signatureDataUrl && (
                            <div className="relative rounded-lg border border-border/40 bg-white p-2">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="absolute right-2 top-2 h-4 w-4 p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                                aria-label="Delete signature"
                                title="Delete signature"
                                onClick={() => {
                                  const targetRecord = fund.history[historyIndex];
                                  if (!targetRecord) return;

                                  const detailsForRecord = getRecordDetails(targetRecord);
                                  const updatedDetails = detailsForRecord.map((entry, idx) =>
                                    idx === detailIndex
                                      ? {
                                          ...entry,
                                          signatureDataUrl: undefined,
                                          signatureSignedAt: undefined,
                                        }
                                      : entry,
                                  );

                                  const updatedHistory = fund.history.map((recordEntry, idx) =>
                                    idx === historyIndex
                                      ? {
                                          ...recordEntry,
                                          winnerDetails: updatedDetails,
                                        }
                                      : recordEntry,
                                  );

                                  onUpdate({ ...fund, history: updatedHistory });
                                }}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                              <img
                                src={detail.signatureDataUrl}
                                alt={`${detail.name} signature`}
                                className="h-16 w-full rounded object-contain"
                              />
                            </div>
                          )}
                          {detail.signatureSignedAt && (
                            <p className="text-[11px] text-muted-foreground">
                              Signed on {new Date(detail.signatureSignedAt).toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground text-right">
                      {new Date(record.date).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex justify-center pt-1">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
          onClick={onBack}
          aria-label="Back to months"
          title="Back to months"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Months
        </Button>
      </div>

      <SignatureBoardDialog
        open={Boolean(signingTarget)}
        onOpenChange={(open) => !open && setSigningTarget(null)}
        title={signingTarget ? `Signature for ${signingTarget.winnerName}` : "Signature"}
        initialSignature={signingInitialSignature}
        onSave={saveSignatureForTarget}
      />
    </div>
  );
};

export default MonthDetail;
