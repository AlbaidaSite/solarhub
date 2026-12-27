// @vitest-environment jsdom
// SUT: denegadas en UsersAdminList y latestDeniedRequests.

import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/app/staff/perfil/actions", () => ({
  updateUserCredentialsAction: vi.fn(),
  setUserActiveAction: vi.fn(),
}));
vi.mock("@/app/staff/perfil/deletionActions", () => ({ registerDeletionRequestAction: vi.fn() }));

import UsersAdminList, { type UserRow } from "@/app/staff/perfil/components/UsersAdminList";
import { latestDeniedRequests } from "@/app/staff/perfil/lib/deniedRequests";

const user = (name: string, is_active: boolean): UserRow => ({
  user_id: name,
  name,
  username: name.toLowerCase(),
  email: `${name.toLowerCase()}@x.y`,
  is_active,
  is_staff: false,
  is_superuser: false,
  is_loukou: false,
  is_garden_manager: false,
});

const rows = [user("Ana", true), user("Berta", false), user("Carla", false), user("Dora", false)];
const denied = { Berta: "2026-05-01T10:00:00Z", Dora: "2026-01-01T10:00:00Z" };
const names = () =>
  screen.getAllByRole("row").slice(1).map((r) => r.querySelector("td")?.textContent);

beforeEach(() => cleanup());

describe("denegadas en la lista de usuarios", () => {
  it("están ocultas hasta pulsar el botón y entonces salen primero, la más antigua antes", async () => {
    render(<UsersAdminList rows={rows} deniedRequests={denied} isSuperuser />);
    expect(names()).toEqual(["Ana", "Carla"]);
    await userEvent.click(screen.getByRole("button", { name: "Ver denegadas (2)" }));
    expect(names()).toEqual(["Dora", "Berta", "Ana", "Carla"]);
    await userEvent.click(screen.getByRole("button", { name: "Ocultar denegadas (2)" }));
    expect(names()).toEqual(["Ana", "Carla"]);
  });

  it("la búsqueda también las filtra", async () => {
    render(<UsersAdminList rows={rows} deniedRequests={denied} isSuperuser />);
    await userEvent.click(screen.getByRole("button", { name: /Ver denegadas/ }));
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar" }), "dora");
    expect(names()).toEqual(["Dora"]);
  });

  it("sin denegadas no hay botón", () => {
    render(<UsersAdminList rows={rows} isSuperuser />);
    expect(screen.queryByRole("button", { name: /denegadas/ })).toBeNull();
  });
});

describe("latestDeniedRequests", () => {
  it("solo mira la última solicitud de cada usuario", () => {
    const r = (user_id: string, is_approved: boolean | null) => ({
      user_id, is_approved, request_date: "2026-01-01T00:00:00Z",
    });
    expect(
      Object.keys(latestDeniedRequests([r("a", null), r("a", false), r("b", false), r("b", true), r("c", true)])),
    ).toEqual(["b"]);
  });
});
