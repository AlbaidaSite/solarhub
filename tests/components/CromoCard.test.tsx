// @vitest-environment jsdom
// SUT: src/app/(app)/cromos/components/CromoCard.tsx
//
// Un cromo que no se tiene se pinta con la imagen DE VERDAD y un filtro
// CSS en gris. Arrastrarla fuera de la página o abrirla con el botón
// derecho devolvía el original a todo color, así que la rejilla del álbum
// filtraba esos dos gestos. Es un cierre de atajos, no una protección:
// la URL sigue estando en la red.

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, createEvent, fireEvent } from "@testing-library/react";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { src, alt, className, draggable, onContextMenu } = props as {
      src: string;
      alt: string;
      className?: string;
      draggable?: boolean;
      onContextMenu?: (e: React.MouseEvent) => void;
    };
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        draggable={draggable}
        onContextMenu={onContextMenu}
      />
    );
  },
}));

// vanilla-tilt se carga con import() dinámico y toca el DOM real; el
// componente ya ignora el fallo, así que se le da uno silencioso.
vi.mock("vanilla-tilt", () => ({ default: { init: vi.fn() } }));

import CromoCard from "@/app/(app)/cromos/components/CromoCard";

const baseCromo = {
  id: 1,
  name: "Test Cromo",
  front_thumb: "front-thumb.webp",
  ownershipState: "owned" as const,
  isImageLocked: false,
  how_to: null,
};

beforeEach(cleanup);

describe("CromoCard · imagen de un cromo que no se tiene", () => {
  it("no se puede arrastrar ni abrir con el botón derecho", () => {
    render(<CromoCard cromo={{ ...baseCromo, ownershipState: "never_owned" }} />);

    const img = screen.getByAltText("Test Cromo");
    expect(img).toHaveAttribute("draggable", "false");

    const menu = createEvent.contextMenu(img);
    fireEvent(img, menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it("un cromo ya devuelto (formerly_owned) sigue protegido", () => {
    render(<CromoCard cromo={{ ...baseCromo, ownershipState: "formerly_owned" }} />);
    expect(screen.getByAltText("Test Cromo")).toHaveAttribute("draggable", "false");
  });

  it("el cromo propio se puede arrastrar y abrir con el botón derecho", () => {
    render(<CromoCard cromo={baseCromo} />);

    const img = screen.getByAltText("Test Cromo");
    expect(img).toHaveAttribute("draggable", "true");

    const menu = createEvent.contextMenu(img);
    fireEvent(img, menu);
    expect(menu.defaultPrevented).toBe(false);
  });
});

// ─── Animación al pasar el ratón ──────────────────────────────────────────────
// Quieta con su póster y el icono Film; el <video> no existe hasta el primer
// hover con ratón (cero descargas). Al salir: pausa, vuelta a 0 y póster.

describe("CromoCard · cromo animado", () => {
  const animated = { ...baseCromo, front_video_album: "https://cdn/front/play_480p.mp4" };

  function mockMatchMedia({ hover = true, reducedMotion = false } = {}) {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion")
        ? reducedMotion
        : query.includes("hover: hover")
          ? hover
          : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  }

  let play: ReturnType<typeof vi.spyOn>;
  let pause: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mockMatchMedia();
    play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });

  afterEach(() => {
    play.mockRestore();
    pause.mockRestore();
  });

  const card = () => screen.getByRole("button", { name: "Test Cromo" });
  const video = () => document.querySelector("video");
  const hover = (pointerType = "mouse") => fireEvent.pointerEnter(card(), { pointerType });
  const leave = (pointerType = "mouse") => fireEvent.pointerLeave(card(), { pointerType });

  it("estático: ni icono ni vídeo, igual que antes", () => {
    render(<CromoCard cromo={baseCromo} />);
    hover();
    expect(screen.queryByTestId("cromo-film-icon")).not.toBeInTheDocument();
    expect(video()).toBeNull();
    expect(play).not.toHaveBeenCalled();
  });

  it("animado: icono Film y ningún <video> hasta el hover", () => {
    render(<CromoCard cromo={animated} />);
    expect(screen.getByTestId("cromo-film-icon")).toBeInTheDocument();
    expect(video()).toBeNull();
  });

  it("hover con ratón → play(); salir → pause() y vuelta al fotograma 0", () => {
    render(<CromoCard cromo={animated} />);
    hover();
    const v = video()!;
    expect(v).toHaveAttribute("src", animated.front_video_album);
    expect(v.muted).toBe(true);
    expect(play.mock.contexts).toContain(v);
    expect(screen.getByTestId("cromo-film-icon").className).toContain("opacity-0");

    v.currentTime = 1.5;
    const setTime = vi.spyOn(v, "currentTime", "set");
    leave();
    expect(pause.mock.contexts).toContain(v);
    expect(setTime).toHaveBeenCalledWith(0);
    expect(v.className).toContain("opacity-0");
    expect(screen.getByTestId("cromo-film-icon").className).toContain("opacity-100");
  });

  it("hover táctil: nunca se anima ni se descarga", () => {
    render(<CromoCard cromo={animated} />);
    hover("touch");
    expect(video()).toBeNull();
    expect(play).not.toHaveBeenCalled();
  });

  it("sin hover de verdad (móvil): nunca se anima y el icono se queda", () => {
    mockMatchMedia({ hover: false });
    render(<CromoCard cromo={animated} />);
    hover();
    expect(video()).toBeNull();
    expect(play).not.toHaveBeenCalled();
    expect(screen.getByTestId("cromo-film-icon").className).toContain("opacity-100");
  });

  it("con movimiento reducido: nunca se anima", () => {
    mockMatchMedia({ reducedMotion: true });
    render(<CromoCard cromo={animated} />);
    hover();
    expect(play).not.toHaveBeenCalled();
  });

  it("con un detalle abierto encima: nunca se anima", () => {
    render(<CromoCard cromo={animated} isModalOpen />);
    hover();
    expect(play).not.toHaveBeenCalled();
  });

  it("bloqueado: ni icono ni vídeo aunque llegue URL", () => {
    render(<CromoCard cromo={{ ...animated, isImageLocked: true, ownershipState: "never_owned" }} />);
    hover();
    expect(screen.queryByTestId("cromo-film-icon")).not.toBeInTheDocument();
    expect(video()).toBeNull();
  });

  it("no poseído: el vídeo lleva el mismo gris", () => {
    render(<CromoCard cromo={{ ...animated, ownershipState: "formerly_owned" }} />);
    hover();
    expect(video()!.className).toContain("grayscale");
  });
});
