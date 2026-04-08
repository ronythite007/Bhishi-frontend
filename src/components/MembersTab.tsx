import { useEffect, useState } from "react";
import { Fund, Member, generateId } from "@/lib/store";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, UserPlus, Trash2, Pencil, MoreVertical } from "lucide-react";
import AppPagination from "@/components/AppPagination";
import { usePagination } from "@/hooks/usePagination";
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

const MEMBERS_PAGE_SIZE = 8;

interface Props {
  fund: Fund;
  onUpdate: (fund: Fund) => void;
  openAddDialogSignal?: number;
}

const MembersTab = ({ fund, onUpdate, openAddDialogSignal = 0 }: Props) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [shares, setShares] = useState("1");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editContact, setEditContact] = useState("");
  const [editShares, setEditShares] = useState("1");
  const {
    page,
    totalPages,
    pageItems: pagedMembers,
    goToPage,
  } = usePagination(fund.members, MEMBERS_PAGE_SIZE);

  useEffect(() => {
    if (openAddDialogSignal > 0) {
      setShowForm(true);
    }
  }, [openAddDialogSignal]);

  const getMemberStats = (member: Member) => {
    const stats = fund.history.reduce(
      (acc, record) => {
        if (record.winnerDetails?.length) {
          const memberDetails = record.winnerDetails.filter((detail) => detail.memberId === member.id);
          if (memberDetails.length > 0) {
            acc.totalWins += memberDetails.length;
            acc.totalMoney += memberDetails.reduce((sum, detail) => sum + detail.amountReceived, 0);
          }
          return acc;
        }

        if (record.winnerIds?.length) {
          const winsInRecord = record.winnerIds.filter((id) => id === member.id).length;
          if (winsInRecord > 0) {
            acc.totalWins += winsInRecord;
            acc.totalMoney += record.amount / Math.max(record.winnerIds.length, 1) * winsInRecord;
          }
          return acc;
        }

        const winsByName = record.winners.filter((name) => name === member.name).length;
        if (winsByName > 0) {
          acc.totalWins += winsByName;
          acc.totalMoney += record.amount / Math.max(record.winners.length, 1) * winsByName;
        }

        return acc;
      },
      { totalWins: 0, totalMoney: 0 },
    );

    const totalWins = stats.totalWins;
    const totalMoney = stats.totalMoney;
    const remainingShares = Math.max(member.shares - totalWins, 0);

    return {
      totalWins,
      totalMoney,
      remainingShares,
    };
  };

  const addMember = () => {
    if (!name.trim()) return;
    const member: Member = {
      id: generateId(),
      name: name.trim(),
      contact: contact.trim(),
      shares: Math.max(1, Number(shares) || 1),
    };
    onUpdate({ ...fund, members: [...fund.members, member] });
    setName("");
    setContact("");
    setShares("1");
    setShowForm(false);
  };

  const removeMember = (id: string) => {
    const member = fund.members.find((m) => m.id === id);
    const confirmed = member ? window.confirm(`Delete member \"${member.name}\"?`) : true;
    if (!confirmed) return;

    onUpdate({
      ...fund,
      members: fund.members.filter((m) => m.id !== id),
      ledgers: fund.ledgers.map((l) => ({
        ...l,
        entries: l.entries.filter((e) => e.memberId !== id),
      })),
    });
  };

  const startEditMember = (member: Member) => {
    setEditingMemberId(member.id);
    setEditName(member.name);
    setEditContact(member.contact);
    setEditShares(String(member.shares));
  };

  const saveMemberEdit = () => {
    if (!editingMemberId || !editName.trim()) return;
    onUpdate({
      ...fund,
      members: fund.members.map((m) =>
        m.id === editingMemberId
          ? {
              ...m,
              name: editName.trim(),
              contact: editContact.trim(),
              shares: Math.max(1, Number(editShares) || 1),
            }
          : m,
      ),
    });
    setEditingMemberId(null);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <Button onClick={() => setShowForm(true)} className="w-full gap-2" variant="secondary">
        <UserPlus className="w-4 h-4" /> {fund.members.length === 0 ? "Add First Member" : "Add Member"}
      </Button>

      {fund.members.length > 0 && (
        <div className="glass-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-muted-foreground">
              {fund.members.length} Member{fund.members.length !== 1 ? "s" : ""}
            </h3>
          </div>
          <div className="space-y-2">
            {pagedMembers.map((m) => {
              const stats = getMemberStats(m);

              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between py-3 px-3 rounded-lg bg-secondary/50 border border-border/30"
                >
                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.contact && `${m.contact} · `}{m.shares} share{m.shares > 1 ? "s" : ""} · ₹{(m.shares * fund.sharePrice).toLocaleString()}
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
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full bg-secondary/40 text-muted-foreground hover:text-foreground"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => startEditMember(m)}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit Member
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => removeMember(m.id)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete Member
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })}
          </div>

          <div className="mt-4 space-y-2">
            <p className="text-xs text-muted-foreground text-center">
              Showing {(page - 1) * MEMBERS_PAGE_SIZE + 1}-{Math.min(page * MEMBERS_PAGE_SIZE, fund.members.length)} of {fund.members.length} members
            </p>
            <AppPagination page={page} totalPages={totalPages} onPageChange={goToPage} />
          </div>
        </div>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Add Member</DialogTitle>
            <DialogDescription>
              Enter member details and number of shares.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              addMember();
            }}
          >
            <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <Input placeholder="Contact (optional)" value={contact} onChange={(e) => setContact(e.target.value)} />
            <Input type="number" placeholder="Number of Shares" value={shares} onChange={(e) => setShares(e.target.value)} min="1" />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gap-1">
                <Plus className="w-3 h-3" /> Add Member
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingMemberId)} onOpenChange={(open) => !open && setEditingMemberId(null)}>
        <DialogContent className="glass-card border-border/60 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Edit Member</DialogTitle>
            <DialogDescription>
              Update member details.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMemberEdit();
            }}
          >
            <Input placeholder="Name" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
            <Input placeholder="Contact (optional)" value={editContact} onChange={(e) => setEditContact(e.target.value)} />
            <Input type="number" placeholder="Number of Shares" value={editShares} onChange={(e) => setEditShares(e.target.value)} min="1" />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditingMemberId(null)}>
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

export default MembersTab;
