import { useEffect, useState } from "react";
import { Fund } from "@/lib/store";
import MembersTab from "@/components/MembersTab";
import MonthsTab from "@/components/MonthsTab";
import { Users, CalendarDays, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  fund: Fund;
  onUpdate: (fund: Fund) => void;
  onRootStateChange?: (isRoot: boolean) => void;
}

const FundDashboard = ({ fund, onUpdate, onRootStateChange }: Props) => {
  const [view, setView] = useState<"months" | "members">("months");
  const [isMonthDetail, setIsMonthDetail] = useState(false);
  const [memberFormRequest, setMemberFormRequest] = useState(0);

  const totalPool = fund.members.reduce((s, m) => s + m.shares * fund.sharePrice, 0);

  const handleMembersClick = () => {
    setView("members");

    if (view === "members" || fund.members.length === 0) {
      setMemberFormRequest((current) => current + 1);
    }
  };

  useEffect(() => {
    onRootStateChange?.(view === "months" && !isMonthDetail);
  }, [view, isMonthDetail, onRootStateChange]);

  return (
    <div className="space-y-4">
      <div className="glass-card p-4">
        <h2 className="font-display text-xl font-bold">{fund.name}</h2>
        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mt-1">
          <span>₹{fund.sharePrice.toLocaleString()}/share</span>
          <span>{fund.members.length} members</span>
          <span className="text-primary font-medium">Pool: ₹{totalPool.toLocaleString()}</span>
        </div>
      </div>

      <div className="glass-card p-1.5 flex w-full max-w-sm items-center gap-1.5 mx-auto">
        <Button
          variant={view === "months" ? "default" : "ghost"}
          size="sm"
          className="gap-2 h-9 flex-1 rounded-md"
          onClick={() => setView("months")}
        >
          <CalendarDays className="w-4 h-4" /> Months
        </Button>
        <Button
          variant={view === "members" ? "default" : "ghost"}
          size="sm"
          className="gap-2 h-9 flex-1 rounded-md"
          onClick={handleMembersClick}
        >
          <Users className="w-4 h-4" /> Members
        </Button>
      </div>

      {view === "months" ? (
        <MonthsTab fund={fund} onUpdate={onUpdate} onDetailStateChange={setIsMonthDetail} />
      ) : (
        <div className="space-y-3">
          <MembersTab
            fund={fund}
            onUpdate={onUpdate}
            openAddDialogSignal={memberFormRequest}
          />
          <div className="flex justify-center pt-1">
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 rounded-full px-4 border border-border/60 bg-secondary/35 text-foreground hover:bg-secondary/55"
              onClick={() => setView("months")}
              aria-label="Back to months"
              title="Back to months"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Months
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FundDashboard;
