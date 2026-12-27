// @vitest-environment jsdom
// SUT: /privacidad, el aviso del registro y el correo de contacto protegido.

import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";

vi.mock("@/components/StarBackground", () => ({ StarBackground: () => null }));

import PrivacidadPage from "@/app/privacidad/page";
import ContactReveal from "@/components/legal/ContactReveal";
import RegisterPrivacyNotice from "@/components/legal/RegisterPrivacyNotice";
import { encodeHidden, revealContact } from "@/constants/legal";

beforeEach(() => cleanup());

describe("correo de contacto", () => {
  it("no está en el HTML del servidor", () => {
    const { name, email } = revealContact();
    const [user, domain] = email.split("@");
    const html = renderToString(<PrivacidadPage />) + renderToString(<RegisterPrivacyNotice />);
    expect(html).not.toContain(user);
    expect(html).not.toContain(domain);
    expect(html).not.toContain("mailto:");
    for (const word of name.split(" ")) expect(html).not.toContain(word);
  });

  it("aparece como enlace al pulsar y no envía el formulario", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <ContactReveal />
      </form>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mostrar correo" }));
    const link = screen.getByRole("link");
    expect(link.textContent).toMatch(/^[\w.+]+@[\w.]+\.\w+$/);
    expect(link).toHaveAttribute("href", `mailto:${link.textContent}`);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("con withName muestra también el nombre", async () => {
    render(<ContactReveal withName />);
    await userEvent.click(screen.getByRole("button", { name: "Mostrar nombre y correo" }));
    expect(screen.getByText(`${revealContact().name},`)).toBeInTheDocument();
  });

  it("encodeHidden no deja el texto en claro", () => {
    const text = "prueba@ejemplo.es";
    expect(String.fromCharCode(...encodeHidden(text).reverse())).not.toBe(text);
  });
});

describe("política de privacidad", () => {
  it("no deja marcadores sin rellenar", () => {
    const { container } = render(<PrivacidadPage />);
    expect(container.textContent).not.toMatch(/PENDIENTE|\{|\}|\[|\]|null|undefined/);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Política de privacidad");
  });

  it("el aviso del registro la abre en otra pestaña", () => {
    render(<RegisterPrivacyNotice />);
    const link = screen.getByRole("link", { name: "política de privacidad" });
    expect(link).toHaveAttribute("href", "/privacidad");
    expect(link).toHaveAttribute("target", "_blank");
  });
});
