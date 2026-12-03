import { describe, expect, it } from "vitest";
import type { Scheduled } from "../../api/notifications";
import { MAX_PENDING, notificationId, planNotifications, whenToDate } from "./plan";
import { localNow } from "../../api/notifications";

const item = (key: string, when: Scheduled["when"]): Scheduled => ({ key, kind: "meds", title: key, body: "", page: "health", when });

describe("planNotifications", () => {
  it("reads a time of day on the device's own clock", () => {
    const d = whenToDate({ date: "2026-12-05", time: "20:00" });
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 5, 20, 0]);
    expect(whenToDate({ at: "2026-12-05T14:30:00.000Z" }).toISOString()).toBe("2026-12-05T14:30:00.000Z");
  });

  it("drops past times, sorts by time, and caps what's pending", () => {
    const now = new Date(2026, 11, 5, 12, 0);
    const plan = planNotifications(
      [item("late", { date: "2026-12-05", time: "20:00" }), item("past", { date: "2026-12-05", time: "08:00" }), item("soon", { date: "2026-12-05", time: "13:00" })],
      now,
    );
    expect(plan.map((p) => p.key)).toEqual(["soon", "late"]);
    const many = Array.from({ length: 80 }, (_, i) => item(`k${i}`, { date: "2026-12-06", time: `${String(Math.floor(i / 4) + 1).padStart(2, "0")}:00` }));
    expect(planNotifications(many, now)).toHaveLength(MAX_PENDING);
  });

  it("gives each key the same positive int id every time", () => {
    expect(notificationId("med:a:2026-12-05:0")).toBe(notificationId("med:a:2026-12-05:0"));
    expect(notificationId("med:a:2026-12-05:0")).not.toBe(notificationId("med:a:2026-12-05:1"));
    expect(notificationId("x")).toBeGreaterThan(0);
    expect(notificationId("x")).toBeLessThan(2 ** 31);
  });

  it("formats the local clock the API reads", () => {
    expect(localNow(new Date(2026, 0, 2, 3, 4))).toBe("2026-01-02T03:04");
  });
});
