import { useState, useRef, useCallback, useEffect } from "react";
import { Fund, WinnerDetail, WinnerRecord, fisherYatesShuffle } from "@/lib/store";
import { getSliceColor } from "@/lib/wheelColors";
import { Button } from "@/components/ui/button";
import { Plus, Minus, RotateCcw, Trophy, Check, X, Phone, Layers, PenLine } from "lucide-react";
import confetti from "canvas-confetti";
import AppPagination from "@/components/AppPagination";
import { usePagination } from "@/hooks/usePagination";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import SignatureBoardDialog from "@/components/SignatureBoardDialog";

const HISTORY_PAGE_SIZE = 5;

interface SpinWinner {
  memberId: string;
  name: string;
  contact: string;
  remainingShares: number;
  note?: string;
  signatureDataUrl?: string;
  signatureSignedAt?: string;
}

interface Props {
  fund: Fund;
  onUpdate: (fund: Fund) => void;
  month: string;
}

const SpinWheelTab = ({ fund, onUpdate, month }: Props) => {
  const [chitArray, setChitArray] = useState<string[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<SpinWinner | null>(null);
  const [selectedWinners, setSelectedWinners] = useState<SpinWinner[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [autoSpinRequested, setAutoSpinRequested] = useState(false);
  const [slicePopupMemberId, setSlicePopupMemberId] = useState<string | null>(null);
  const [isLightTheme, setIsLightTheme] = useState(() =>
    document.documentElement.classList.contains("light")
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);
  const animRef = useRef<number>(0);
  const monthHistory = fund.history.filter((record) => record.month === month);
  const sortedHistory = [...monthHistory].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
  const {
    page,
    totalPages,
    pageItems: pagedHistory,
    goToPage,
  } = usePagination(sortedHistory, HISTORY_PAGE_SIZE);

  const totalPool = fund.members.reduce((s, m) => s + m.shares * fund.sharePrice, 0);
  const winnersForPayout = winner ? [...selectedWinners, winner] : selectedWinners;
  const amountPerWinner = winnersForPayout.length > 0 ? totalPool / winnersForPayout.length : totalPool;
  const activeLedger = fund.ledgers.find((ledger) => ledger.month === month);
  const hasMonthHistory = monthHistory.length > 0;

  const getMemberById = (memberId: string) =>
    fund.members.find((member) => member.id === memberId);

  const getConfirmedWinsForMember = (memberId: string) =>
    fund.history.reduce((count, record) => {
      if (record.winnerDetails?.length) {
        return count + record.winnerDetails.filter((detail) => detail.memberId === memberId).length;
      }

      if (record.winnerIds?.length) {
        return count + record.winnerIds.filter((id) => id === memberId).length;
      }

      const member = getMemberById(memberId);
      if (!member) return count;
      return count + record.winners.filter((name) => name === member.name).length;
    }, 0);

  const getAvailableShares = (memberId: string) => {
    const member = getMemberById(memberId);
    if (!member) return 0;
    return Math.max(member.shares - getConfirmedWinsForMember(memberId), 0);
  };

  const addToWheel = (memberId: string) => {
    const member = getMemberById(memberId);
    if (!member) return;

    const currentCount = chitArray.filter((id) => id === memberId).length;
    const availableShares = getAvailableShares(memberId);
    if (currentCount >= availableShares) return;

    const newArr = fisherYatesShuffle([...chitArray, memberId]);
    setChitArray(newArr);
  };

  const removeFromWheel = (memberId: string) => {
    const idx = chitArray.indexOf(memberId);
    if (idx === -1) return;
    const newArr = [...chitArray];
    newArr.splice(idx, 1);
    setChitArray(fisherYatesShuffle(newArr));
  };

  const getMemberSliceCount = (memberId: string) =>
    chitArray.filter((id) => id === memberId).length;

  const drawWheel = useCallback((rotation: number) => {
    const canvas = canvasRef.current;
    if (!canvas || chitArray.length === 0) return;
    const ctx = canvas.getContext("2d")!;
    const size = canvas.width;
    const center = size / 2;
    const radius = center - 10;
    const isLight = document.documentElement.classList.contains("light");

    ctx.clearRect(0, 0, size, size);

    // Outer ring
    ctx.beginPath();
    ctx.arc(center, center, radius + 8, 0, 2 * Math.PI);
    if (isLight) {
      const ringGrad = ctx.createLinearGradient(0, 0, size, size);
      ringGrad.addColorStop(0, "hsl(165, 60%, 42%)");
      ringGrad.addColorStop(1, "hsl(175, 55%, 36%)");
      ctx.fillStyle = ringGrad;
    } else {
      // Minimal dark border — subtle neutral
      ctx.fillStyle = "hsl(220, 18%, 22%)";
    }
    ctx.fill();

    // Inner shadow gap between ring and slices
    ctx.beginPath();
    ctx.arc(center, center, radius + 1, 0, 2 * Math.PI);
    ctx.fillStyle = isLight ? "rgba(0,0,0,0.06)" : "rgba(0,0,0,0.5)";
    ctx.fill();

    const sliceAngle = (2 * Math.PI) / chitArray.length;

    chitArray.forEach((memberId, i) => {
      const member = getMemberById(memberId);
      if (!member) return;

      const start = rotation + i * sliceAngle;
      const end = start + sliceAngle;

      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = getSliceColor(i);
      ctx.fill();
      // Slice dividers — white in dark for visibility, white-translucent in light
      ctx.strokeStyle = isLight ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.22)";
      ctx.lineWidth = isLight ? 2.5 : 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(start + sliceAngle / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(10, Math.min(14, 200 / chitArray.length))}px "Space Grotesk", sans-serif`;
      ctx.shadowColor = isLight ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.5)";
      ctx.shadowBlur = isLight ? 4 : 3;
      const maxLen = chitArray.length > 12 ? 6 : 10;
      const label = member.name.length > maxLen ? member.name.slice(0, maxLen) + ".." : member.name;
      ctx.fillText(label, radius - 16, 4);
      ctx.restore();
    });

    // Center hub
    ctx.beginPath();
    ctx.arc(center, center, 26, 0, 2 * Math.PI);
    if (!isLight) {
      // Outer glow ring for dark mode
      ctx.fillStyle = "hsl(165, 70%, 46%)";
      ctx.shadowColor = "hsl(165, 70%, 46%)";
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.beginPath();
    ctx.arc(center, center, 22, 0, 2 * Math.PI);
    ctx.fillStyle = isLight ? "hsl(210, 20%, 97%)" : "hsl(220, 28%, 12%)";
    ctx.fill();
    ctx.strokeStyle = isLight ? "hsl(165, 65%, 42%)" : "hsl(165, 70%, 52%)";
    ctx.lineWidth = isLight ? 3 : 3.5;
    ctx.stroke();

    // Pointer arrow at top — large, bold, prominent
    const arrowW = 18;
    const arrowH = 32;
    const arrowTop = -4; // slightly outside the ring
    ctx.beginPath();
    ctx.moveTo(center - arrowW, arrowTop);
    ctx.lineTo(center + arrowW, arrowTop);
    ctx.lineTo(center, arrowTop + arrowH);
    ctx.closePath();
    ctx.shadowColor = isLight ? "rgba(0,80,60,0.45)" : "rgba(230,170,30,0.7)";
    ctx.shadowBlur = isLight ? 8 : 14;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = isLight ? "hsl(165, 65%, 32%)" : "hsl(45, 92%, 56%)";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    // Outline for contrast
    ctx.strokeStyle = isLight ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.65)";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();
  }, [chitArray, fund.members]);

  useEffect(() => {
    drawWheel(rotationRef.current);
  }, [chitArray, drawWheel]);

  // Redraw when theme class changes on <html>
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const light = document.documentElement.classList.contains("light");
      setIsLightTheme(light);
      drawWheel(rotationRef.current);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [drawWheel]);

  useEffect(() => {
    if (!showResult || !winner) return;

    confetti({
      particleCount: 60,
      spread: 65,
      startVelocity: 28,
      scalar: 0.8,
      origin: { y: 0.55 },
      colors: ["#22c997", "#e5a623", "#4a9eff"],
    });
  }, [showResult, winner]);

  const spin = () => {
    if (chitArray.length < 2 || spinning) return;
    setSpinning(true);
    setShowResult(false);

    const totalRotation = Math.PI * 2 * (5 + Math.random() * 5);
    const startTime = Date.now();
    const duration = 4000;
    const startRotation = rotationRef.current;

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentRotation = startRotation + totalRotation * eased;
      rotationRef.current = currentRotation;
      drawWheel(currentRotation);

      if (progress < 1) {
        animRef.current = requestAnimationFrame(animate);
      } else {
        const sliceAngle = (2 * Math.PI) / chitArray.length;
        const normalizedRotation = ((currentRotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        const pointerAngle = (2 * Math.PI - normalizedRotation + Math.PI * 1.5) % (2 * Math.PI);
        const winnerIndex = Math.floor(pointerAngle / sliceAngle) % chitArray.length;
        const winnerId = chitArray[winnerIndex];
        const winner = getMemberById(winnerId);
        if (!winner) {
          setSpinning(false);
          return;
        }

        const remainingShares = Math.max(getAvailableShares(winner.id) - 1, 0);
        setWinner({
          memberId: winner.id,
          name: winner.name,
          contact: winner.contact,
          remainingShares,
          note: "",
        });
        setShowResult(true);
        setSpinning(false);
      }
    };

    animRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => {
    if (!autoSpinRequested) return;

    if (chitArray.length < 2 || spinning) {
      setAutoSpinRequested(false);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setAutoSpinRequested(false);
      spin();
    }, 120);

    return () => window.clearTimeout(timeoutId);
  }, [autoSpinRequested, chitArray.length, spinning]);

  const handleDone = () => {
    if (!winner) return;

    const finalWinners = [...selectedWinners, winner];
    if (finalWinners.length === 0) return;

    const splitAmount = totalPool / finalWinners.length;
    const winnerCounts = new Map<string, number>();
    finalWinners.forEach((item) => {
      winnerCounts.set(item.memberId, (winnerCounts.get(item.memberId) ?? 0) + 1);
    });

    const winnerDetails: WinnerDetail[] = finalWinners.map((item) => {
      const member = getMemberById(item.memberId);
      const totalWinsForMember = winnerCounts.get(item.memberId) ?? 1;
      const priorWins = getConfirmedWinsForMember(item.memberId);
      const remainingShares = Math.max((member?.shares ?? 0) - priorWins - totalWinsForMember, 0);

      return {
        memberId: item.memberId,
        name: item.name,
        contact: item.contact,
        amountReceived: splitAmount,
        remainingShares,
        note: item.note?.trim() || undefined,
        signatureDataUrl: item.signatureDataUrl,
        signatureSignedAt: item.signatureSignedAt,
      };
    });

    const record: WinnerRecord = {
      date: new Date().toISOString(),
      winners: finalWinners.map((item) => item.name),
      winnerIds: finalWinners.map((item) => item.memberId),
      amount: totalPool,
      month,
      winnerDetails,
    };
    onUpdate({ ...fund, history: [...fund.history, record] });

    confetti({
      particleCount: 150,
      spread: 80,
      origin: { y: 0.6 },
      colors: ["#22c997", "#e5a623", "#4a9eff", "#ff6b6b"],
    });

    setChitArray([]);
    setWinner(null);
    setSelectedWinners([]);
    setShowResult(false);
    rotationRef.current = 0;
  };

  const markMonthDone = () => {
    onUpdate({
      ...fund,
      ledgers: fund.ledgers.map((ledger) =>
        ledger.month === month
          ? {
              ...ledger,
              done: true,
            }
          : ledger,
      ),
    });
  };

  const handleSpinAgain = () => {
    if (!winner || spinning) return;

    const winnerForRound = winner;

    setSelectedWinners((current) => [...current, winnerForRound]);

    setChitArray((current) => {
      const winnerIndex = current.indexOf(winnerForRound.memberId);
      if (winnerIndex === -1) return current;

      const next = [...current];
      next.splice(winnerIndex, 1);
      return fisherYatesShuffle(next);
    });

    setWinner(null);
    setShowSignatureDialog(false);
    setShowResult(false);
    setAutoSpinRequested(true);
  };

  const resetWheel = () => {
    setChitArray([]);
    setWinner(null);
    setSelectedWinners([]);
    setShowResult(false);
    rotationRef.current = 0;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (spinning || chitArray.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const center = canvas.width / 2;
    const radius = center - 10;
    const dx = x - center;
    const dy = y - center;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Ignore clicks outside the wheel or on the center hub
    if (dist > radius || dist < 26) return;

    const clickAngle = Math.atan2(dy, dx);
    const sliceAngle = (2 * Math.PI) / chitArray.length;
    const adjustedAngle = ((clickAngle - rotationRef.current) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const sliceIndex = Math.floor(adjustedAngle / sliceAngle) % chitArray.length;

    const memberId = chitArray[sliceIndex];
    if (memberId) setSlicePopupMemberId(memberId);
  };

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

  const getHistoryDetails = (record: WinnerRecord): WinnerDetail[] => {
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

    const winnersCount = Math.max(record.winners.length, 1);
    const splitAmount = record.amount / winnersCount;

    return record.winners.map((winnerName, index) => {
      const memberId = record.winnerIds?.[index] ?? "";
      const member = memberId ? getMemberById(memberId) : fund.members.find((item) => item.name === winnerName);
      const winsUpTo = member ? getWinsUpToRecord(member.id, record.date) : 0;

      return {
        memberId: member?.id ?? memberId,
        name: winnerName,
        contact: member?.contact ?? "",
        amountReceived: splitAmount,
        remainingShares: Math.max((member?.shares ?? 0) - winsUpTo, 0),
        note: "",
      };
    });
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Canvas */}
      <div className="glass-card p-4 flex flex-col items-center">
        <div className="relative w-full max-w-[320px] aspect-square drop-shadow-xl">
          <canvas
            ref={canvasRef}
            width={320}
            height={320}
            className="w-full aspect-square cursor-pointer"
            style={{ filter: isLightTheme ? "drop-shadow(0 8px 24px rgba(0,0,0,0.18))" : "none" }}
            onClick={handleCanvasClick}
            title={chitArray.length > 0 && !spinning ? "Click a slice to see member details" : undefined}
          />
          <Button
            onClick={spin}
            disabled={chitArray.length < 2 || spinning}
            className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-background bg-primary text-primary-foreground shadow-xl shadow-primary/40 font-display text-sm font-bold tracking-wide ring-2 ring-primary/30"
          >
            {spinning ? "..." : "SPIN"}
          </Button>
        </div>
        <div className="flex justify-end mt-4 w-full">
          <Button variant="secondary" size="icon" onClick={resetWheel}>
            <RotateCcw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Members list with +/- buttons */}
      <div className="glass-card p-4">
        <h3 className="font-display text-sm font-semibold mb-3">Add Members to Wheel</h3>
        <div className="space-y-2">
          {fund.members.map((m) => {
            const count = getMemberSliceCount(m.id);
            const availableShares = getAvailableShares(m.id);
            const remainingShares = availableShares - count;
            return (
              <div key={m.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-secondary/50 border border-border/30">
                <div>
                  <span className="text-sm font-medium">{m.name}</span>
                  <span className="text-xs text-muted-foreground ml-2">
                    ({availableShares} share{availableShares !== 1 ? "s" : ""})
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => removeFromWheel(m.id)}
                    disabled={spinning || count === 0}
                    className="h-7 w-7 p-0"
                  >
                    <Minus className="w-3 h-3" />
                  </Button>
                  <span className="text-sm font-medium w-6 text-center">{count}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => addToWheel(m.id)}
                    disabled={spinning || remainingShares === 0}
                    className="h-7 w-7 p-0"
                  >
                    <Plus className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* History */}
      {sortedHistory.length > 0 && (
        <div className="glass-card p-4">
          <h3 className="font-display text-sm font-semibold mb-2">History</h3>
          <div className="space-y-2">
            {pagedHistory.map((h, i) => (
              <div key={i} className="text-sm border-b border-border/30 pb-2 last:border-0">
                <div className="space-y-2">
                  {getHistoryDetails(h).map((detail) => (
                    <div key={`${h.date}-${detail.memberId || detail.name}`} className="rounded-lg bg-secondary/30 px-3 py-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-accent">{detail.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {detail.contact || "No contact"}
                          </p>
                        </div>
                        <p className="text-sm font-semibold">₹{detail.amountReceived.toLocaleString()}</p>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{detail.remainingShares} share{detail.remainingShares !== 1 ? "s" : ""} remaining</span>
                        <span>{new Date(h.date).toLocaleDateString()}</span>
                      </div>
                      {detail.note && (
                        <p className="mt-2 border-t border-border/30 pt-2 text-xs text-muted-foreground">
                          Note: {detail.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2">
            <p className="text-xs text-muted-foreground text-center">
              Showing {(page - 1) * HISTORY_PAGE_SIZE + 1}-{Math.min(page * HISTORY_PAGE_SIZE, sortedHistory.length)} of {sortedHistory.length} results
            </p>
            <AppPagination page={page} totalPages={totalPages} onPageChange={goToPage} />
          </div>
        </div>
      )}

      {/* Slice info popup */}
      <Dialog open={Boolean(slicePopupMemberId)} onOpenChange={(open) => !open && setSlicePopupMemberId(null)}>
        <DialogContent className="glass-card border-border/60 sm:max-w-xs">
          <DialogHeader>
            <DialogTitle className="font-display text-base">Member Details</DialogTitle>
            <DialogDescription className="sr-only">Details of the selected wheel slice</DialogDescription>
          </DialogHeader>
          {(() => {
            const m = slicePopupMemberId ? getMemberById(slicePopupMemberId) : null;
            if (!m) return null;
            const sliceCount = getMemberSliceCount(m.id);
            const available = getAvailableShares(m.id);
            const wins = getConfirmedWinsForMember(m.id);
            return (
              <div className="space-y-3 pt-1">
                <div className="rounded-xl bg-secondary/50 border border-border/40 p-4 text-center">
                  <p className="text-xl font-bold tracking-tight">{m.name}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-secondary/40 border border-border/30 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">Contact</p>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                      <p className="text-sm font-medium truncate">{m.contact || "—"}</p>
                    </div>
                  </div>
                  <div className="rounded-lg bg-secondary/40 border border-border/30 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">Total Shares</p>
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                      <p className="text-sm font-medium">{m.shares}</p>
                    </div>
                  </div>
                  <div className="rounded-lg bg-secondary/40 border border-border/30 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">On Wheel</p>
                    <p className="text-sm font-medium">{sliceCount} slice{sliceCount !== 1 ? "s" : ""}</p>
                  </div>
                  <div className="rounded-lg bg-secondary/40 border border-border/30 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">Available</p>
                    <p className="text-sm font-medium">{available} share{available !== 1 ? "s" : ""}</p>
                  </div>
                  <div className="col-span-2 rounded-lg bg-secondary/40 border border-border/30 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">Wins This Fund</p>
                    <p className="text-sm font-medium">{wins} win{wins !== 1 ? "s" : ""}</p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  className="w-full gap-2"
                  onClick={() => setSlicePopupMemberId(null)}
                >
                  <X className="w-4 h-4" /> Close
                </Button>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={showResult} onOpenChange={(open) => open && setShowResult(true)}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2 text-accent">
              <Trophy className="w-5 h-5" /> Congratulations
            </DialogTitle>
            <DialogDescription>
              Confirm this round or spin again to include more winners before final split.
            </DialogDescription>
          </DialogHeader>

          {winner && (
            <div className="space-y-3">
              <div className="rounded-xl border border-accent/30 bg-accent/10 p-4 text-center animate-fade-in-up">
                <p className="text-sm font-medium text-accent">Congratulations</p>
                <p className="mt-1 text-2xl font-bold tracking-tight">{winner.name}</p>
                <p className="mt-2 text-xs text-muted-foreground">Your name came out of the wheel.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border/40 bg-secondary/40 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Amount Received</p>
                  <p className="mt-1 text-base font-semibold">₹{amountPerWinner.toLocaleString()}</p>
                </div>
                <div className="rounded-xl border border-border/40 bg-secondary/40 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Shares Remaining</p>
                  <p className="mt-1 text-base font-semibold">{winner.remainingShares}</p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Short Note</p>
                <Textarea
                  value={winner.note ?? ""}
                  onChange={(e) =>
                    setWinner((current) =>
                      current
                        ? {
                            ...current,
                            note: e.target.value,
                          }
                        : current,
                    )
                  }
                  placeholder="Add a short note for transparency"
                  maxLength={200}
                  className="min-h-[84px] bg-secondary/35 border-border/50"
                />
              </div>

              <div className="space-y-2">
                {!winner.signatureDataUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 w-full gap-1.5 rounded-md border border-border/50 bg-background/35 px-3 text-xs font-medium text-foreground/90 hover:bg-background/55"
                    onClick={() => setShowSignatureDialog(true)}
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    Add Signature
                  </Button>
                )}
                {winner.signatureDataUrl && (
                  <div className="relative rounded-lg border border-border/40 bg-white p-2">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="absolute right-2 top-2 h-4 w-4 p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                      aria-label="Delete signature"
                      title="Delete signature"
                      onClick={() =>
                        setWinner((current) =>
                          current
                            ? {
                                ...current,
                                signatureDataUrl: undefined,
                                signatureSignedAt: undefined,
                              }
                            : current,
                        )
                      }
                    >
                      <X className="h-3 w-3" />
                    </Button>
                    <img
                      src={winner.signatureDataUrl}
                      alt={`${winner.name} signature`}
                      className="h-20 w-full rounded object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-border/40">
                <DialogFooter className="gap-3 sm:gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  className="min-w-[120px] mt-0"
                  onClick={handleSpinAgain}
                  disabled={chitArray.length - 1 < 2}
                >
                  Spin Again
                </Button>
                <Button type="button" onClick={handleDone} className="gap-1 min-w-[120px] mt-0 gradient-gold text-accent-foreground">
                  <Check className="w-3 h-3" /> Confirm
                </Button>
                </DialogFooter>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="glass-card p-3">
        <Button
          type="button"
          onClick={markMonthDone}
          disabled={!hasMonthHistory || Boolean(activeLedger?.done)}
          className="w-full"
          variant={activeLedger?.done ? "secondary" : "default"}
        >
          {activeLedger?.done ? "Month Marked As Done" : "Mark Done For This Month"}
        </Button>
        {!hasMonthHistory && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Confirm at least one winner before marking this month done.
          </p>
        )}
      </div>

      <SignatureBoardDialog
        open={showSignatureDialog}
        onOpenChange={setShowSignatureDialog}
        title={winner ? `Signature for ${winner.name}` : "Signature"}
        initialSignature={winner?.signatureDataUrl}
        onSave={(signatureDataUrl) => {
          setWinner((current) =>
            current
              ? {
                  ...current,
                  signatureDataUrl,
                  signatureSignedAt: new Date().toISOString(),
                }
              : current,
          );
        }}
      />
    </div>
  );
};

export default SpinWheelTab;
