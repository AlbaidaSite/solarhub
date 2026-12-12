// @vitest-environment jsdom
// SUT: src/app/staff/components/StaffSearchBar.tsx y los listados que la usan
//   - CromoAdminList  (busca por nombre)
//   - ArtistAdminList (busca por nombre)
//   - UsersAdminList  (busca por nombre, usuario y correo; las solicitudes
//     pendientes no tienen búsqueda)
// Más el salto a la página 1 de AdminTable al cambiar la búsqueda.

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Las server actions arrastran el cliente de Supabase de servidor; aquí no
// se llaman, basta con stubs.
vi.mock("@/app/staff/cromos/actions", () => ({ deleteCromoAction: vi.fn() }));
vi.mock("@/app/staff/cromos/artistas/actions", () => ({
  deleteArtistAction: vi.fn(),
}));
vi.mock("@/app/staff/perfil/actions", () => ({
  updateUserCredentialsAction: vi.fn(),
  setUserActiveAction: vi.fn(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import CromoAdminList from "@/app/staff/cromos/components/CromoAdminList";
import ArtistAdminList from "@/app/staff/cromos/artistas/components/ArtistAdminList";
import UsersAdminList, { type UserRow } from "@/app/staff/perfil/components/UsersAdminList";

beforeEach(() => {
  vi.clearAllMocks();
  cleanup();
});

const searchBox = () => screen.getByRole("textbox", { name: "Buscar" });

// Nombres de la primera columna de cada tabla, en orden.
function firstColumn(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((tr) => within(tr).getAllByRole("cell")[0].textContent ?? "");
}

function cromo(id: number, name: string) {
  return { id, name, number: id, variant: 1, category: null };
}

describe("Staff · Cromos", () => {
  const cromos = [cromo(1, "Sol Naciente"), cromo(2, "Luna"), cromo(3, "Árbol Solar")];

  it("filtra por nombre sin distinguir mayúsculas ni tildes", async () => {
    render(<CromoAdminList cromos={cromos} />);
    await userEvent.type(searchBox(), "SOL");
    expect(firstColumn(screen.getByRole("table"))).toEqual(["Sol Naciente", "Árbol Solar"]);

    await userEvent.clear(searchBox());
    await userEvent.type(searchBox(), "arbol");
    expect(firstColumn(screen.getByRole("table"))).toEqual(["Árbol Solar"]);
  });

  it("no busca en otras columnas (el número no cuenta)", async () => {
    render(<CromoAdminList cromos={cromos} />);
    await userEvent.type(searchBox(), "2");
    expect(firstColumn(screen.getByRole("table"))).toEqual([]);
    expect(screen.getByText("Ningún cromo coincide con la búsqueda.")).toBeInTheDocument();
  });

  it("la X y Escape vacían la búsqueda", async () => {
    render(<CromoAdminList cromos={cromos} />);
    await userEvent.type(searchBox(), "luna");
    expect(firstColumn(screen.getByRole("table"))).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(searchBox()).toHaveValue("");
    expect(firstColumn(screen.getByRole("table"))).toHaveLength(3);

    await userEvent.type(searchBox(), "luna{Escape}");
    expect(searchBox()).toHaveValue("");
    expect(firstColumn(screen.getByRole("table"))).toHaveLength(3);
  });

  it("al buscar vuelve a la página 1", async () => {
    // 65 cromos → 3 páginas de 30. Los «Sol» quedan repartidos en dos páginas.
    const many = Array.from({ length: 65 }, (_, i) =>
      cromo(i + 1, i % 2 === 0 ? `Sol ${i + 1}` : `Luna ${i + 1}`),
    );
    render(<CromoAdminList cromos={many} />);

    await userEvent.click(screen.getByRole("button", { name: "3" }));
    expect(firstColumn(screen.getByRole("table"))[0]).toBe("Sol 61");

    await userEvent.type(searchBox(), "sol");
    expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");
    expect(firstColumn(screen.getByRole("table"))[0]).toBe("Sol 1");
  });
});

describe("Staff · Artistas", () => {
  it("filtra por nombre y no por la URL", async () => {
    render(
      <ArtistAdminList
        artists={[
          { id: 1, name: "Pepa Gómez", url: "https://instagram.com/luna" },
          { id: 2, name: "Luna Ruiz", url: null },
        ]}
      />,
    );
    await userEvent.type(searchBox(), "luna");
    expect(firstColumn(screen.getByRole("table"))).toEqual(["Luna Ruiz"]);

    await userEvent.clear(searchBox());
    await userEvent.type(searchBox(), "gomez");
    expect(firstColumn(screen.getByRole("table"))).toEqual(["Pepa Gómez"]);
  });
});

describe("Staff · Perfil · Usuarios", () => {
  const user = (id: string, name: string, username: string, email: string): UserRow => ({
    user_id: id,
    name,
    username,
    email,
    is_active: true,
    is_staff: false,
    is_superuser: false,
    is_loukou: false,
    is_garden_manager: false,
  });
  const users = [
    user("u-1", "José Pérez", "jperez", "jose@gmail.com"),
    user("u-2", "Ana López", "anita", "ana@solarhub.es"),
  ];

  const renderUsers = () => {
    render(<UsersAdminList rows={users} isSuperuser={false} />);
    return screen.getByRole("table");
  };

  it("busca por nombre sin distinguir tildes", async () => {
    const table = renderUsers();
    await userEvent.type(searchBox(), "perez");
    expect(firstColumn(table)).toEqual(["José Pérez"]);

    await userEvent.clear(searchBox());
    await userEvent.type(searchBox(), "nadie");
    expect(firstColumn(table)).toEqual([]);
    expect(
      screen.getByText("Ningún usuario coincide con la búsqueda o los filtros."),
    ).toBeInTheDocument();
  });

  it("busca por usuario, con o sin «@»", async () => {
    const table = renderUsers();
    await userEvent.type(searchBox(), "anita");
    expect(firstColumn(table)).toEqual(["Ana López"]);

    await userEvent.clear(searchBox());
    await userEvent.type(searchBox(), "@jper");
    expect(firstColumn(table)).toEqual(["José Pérez"]);
  });

  it("busca por correo", async () => {
    const table = renderUsers();
    await userEvent.type(searchBox(), "solarhub.es");
    expect(firstColumn(table)).toEqual(["Ana López"]);
  });

  it("se combina con los chips de filtro", async () => {
    const table = renderUsers();
    await userEvent.type(searchBox(), "gmail");
    expect(firstColumn(table)).toEqual(["José Pérez"]);

    await userEvent.click(screen.getByRole("button", { name: "Inactivos" }));
    expect(firstColumn(table)).toEqual([]);
  });
});
