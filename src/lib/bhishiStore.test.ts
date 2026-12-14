import { describe, expect, it } from "vitest";
import { normalizeBhishiAttendance } from "@/lib/bhishiStore";

describe("normalizeBhishiAttendance", () => {
  it("preserves paid statuses and adds missing members as pending", () => {
    const members = [
      { id: "paid-member", name: "Paid", contact: "", shares: 1 },
      { id: "new-member", name: "New", contact: "", shares: 1 },
    ];

    expect(
      normalizeBhishiAttendance(members, [{ memberId: "paid-member", paid: true }]),
    ).toEqual([
      { memberId: "paid-member", paid: true },
      { memberId: "new-member", paid: false },
    ]);
  });
});
