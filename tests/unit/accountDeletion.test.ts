import { describe, expect, it } from "vitest";
import {
  daysLeftLabel,
  deletionDaysLeft,
  deletionDeadline,
  formatDeletionDate,
} from "@/lib/accountDeletion";

const REQUESTED = "2026-12-26T10:00:00Z";

describe("plazo de borrado de datos", () => {
  it("vence 30 días después de la solicitud", () => {
    expect(deletionDeadline(REQUESTED).toISOString()).toBe("2027-01-25T10:00:00.000Z");
  });

  it("cuenta los días que quedan y pasa a negativo al vencer", () => {
    expect(deletionDaysLeft(REQUESTED, new Date(REQUESTED))).toBe(30);
    expect(deletionDaysLeft(REQUESTED, new Date("2027-01-25T09:00:00Z"))).toBe(0);
    expect(deletionDaysLeft(REQUESTED, new Date("2027-01-25T10:00:01Z"))).toBe(-1);
  });

  it("lo explica en texto, no solo con color", () => {
    expect(daysLeftLabel(-1)).toBe("Vencida");
    expect(daysLeftLabel(0)).toBe("Vence en menos de un día");
    expect(daysLeftLabel(1)).toBe("Queda 1 día");
    expect(daysLeftLabel(12)).toBe("Quedan 12 días");
  });

  it("muestra la fecha en hora de Madrid", () => {
    expect(formatDeletionDate(new Date("2026-12-26T23:30:00Z"))).toBe("27 de diciembre de 2026");
  });
});
