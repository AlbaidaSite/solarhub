// @vitest-environment jsdom
// SUT: src/app/staff/cromos/[id]/components/CromoEditForm.tsx con
//      src/app/staff/cromos/components/CromoMediaFields.tsx y useCromoMedia.ts
//
//   · El botón «Estático / Animado» cambia los campos y sus etiquetas.
//   · Un MP4 inválido muestra sus errores y bloquea el guardado.
//   · Un MP4 válido se sube a Bunny al guardar y la action recibe sus GUID.
//   · Guardar en «Estático» un cromo animado pide confirmación.
//
// La lectura de metadatos del navegador (mediaProbe) y la subida TUS se
// simulan; la cabecera del MP4 se lee de verdad de los fixtures.

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const routerPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/app/staff/cromos/[id]/actions", () => ({ updateCromoAction: vi.fn() }));
vi.mock("@/app/staff/cromos/crear/actions", () => ({ generateCodesAction: vi.fn() }));
vi.mock("@/app/staff/cromos/video-actions", () => ({
  prepareCromoVideoUploadsAction: vi.fn(),
  discardCromoVideosAction: vi.fn(),
}));
vi.mock("@/scripts/generator", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  downloadCromoCodesZip: vi.fn(),
}));
vi.mock("@/app/staff/lib/mediaProbe", () => ({
  readVideoMetadata: vi.fn(),
  readImageDimensions: vi.fn(),
}));
vi.mock("@/lib/bunny/tusUpload", () => ({ uploadToBunny: vi.fn() }));

import CromoEditForm from "@/app/staff/cromos/[id]/components/CromoEditForm";
import { updateCromoAction } from "@/app/staff/cromos/[id]/actions";
import { prepareCromoVideoUploadsAction } from "@/app/staff/cromos/video-actions";
import { readImageDimensions, readVideoMetadata } from "@/app/staff/lib/mediaProbe";
import { uploadToBunny } from "@/lib/bunny/tusUpload";

const NEW_FRONT = "11111111-2222-4333-8444-555555555555";
const NEW_BACK = "66666666-7777-4888-9999-000000000000";
const OLD_FRONT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OLD_BACK = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";

function mp4(name: string, fixture: string): File {
  // En jsdom import.meta.url no es una ruta del disco: se parte de la raíz.
  const bytes = readFileSync(resolve(process.cwd(), "tests/fixtures", fixture));
  return new File([bytes], name, { type: "video/mp4" });
}

function renderForm(
  opts: {
    frontVideoId?: string | null;
    backVideoId?: string | null;
    available?: boolean;
    hideTilRegistered?: boolean;
  } = {},
) {
  return render(
    <CromoEditForm
      cromoId={7}
      labelsId={3}
      initial={{
        name: "Alfa",
        description: "",
        number: "1",
        variant: "0",
        categoryId: "2",
        rarityId: "3",
        howTo: "",
        howToExtended: "",
        copies: "1",
        allowMultiple: false,
        forLoukou: false,
        isNumberless: false,
        hideTilRegistered: opts.hideTilRegistered ?? false,
        artistIds: [],
        frontImgPath: "cromos/alfa.webp",
        backImgPath: "cromos/alfa-back.webp",
        frontVideoId: opts.frontVideoId ?? null,
        backVideoId: opts.backVideoId ?? null,
      }}
      initialCodes={["123"]}
      categories={[{ id: 2, name: "Cat" }]}
      rarities={[{ id: 3, name: "Rara" }]}
      artists={[]}
      animationAvailable={opts.available ?? true}
    />,
  );
}

const fileInput = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const saveButton = () => screen.getByRole("button", { name: /guardar cambios|subiendo|guardando/i });
const sentForm = () => vi.mocked(updateCromoAction).mock.calls[0][2] as FormData;

beforeEach(() => {
  vi.clearAllMocks();
  cleanup();
  URL.createObjectURL = vi.fn(() => "blob:test/preview");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  // Póster 1642×2223 y vídeo con la misma proporción.
  vi.mocked(readImageDimensions).mockResolvedValue({ width: 1642, height: 2223 });
  vi.mocked(readVideoMetadata).mockImplementation(async (file: File) => ({
    mimeType: file.type,
    sizeBytes: file.size,
    durationSec: 1,
    width: 1200,
    height: 1624,
  }));
  vi.mocked(updateCromoAction).mockResolvedValue({ ok: true });
  vi.mocked(uploadToBunny).mockImplementation(async (_file, _auth, _mime, onProgress) => {
    onProgress(100);
  });
  vi.mocked(prepareCromoVideoUploadsAction).mockImplementation(async (sides) => ({
    ok: true,
    uploads: sides.map((side) => ({
      side,
      videoId: side === "front" ? NEW_FRONT : NEW_BACK,
      libraryId: "777",
      title: `cromo-${side}-1`,
      expires: 1,
      signature: "sig",
    })),
  }));
});

describe("Formulario de cromo · botón Estático / Animado", () => {
  it("estático: dos .webp con su nombre actual", () => {
    renderForm();
    expect(screen.getByRole("button", { name: "Estático" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Img. Frontal (.webp) — actual: alfa.webp")).toBeInTheDocument();
    expect(screen.getByText("Img. Dorso (.webp) — actual: alfa-back.webp")).toBeInTheDocument();
    expect(screen.queryByText(/\.mp4/)).not.toBeInTheDocument();
  });

  it("al pulsarlo pasa a «Animado»: pósters (.webp) y vídeos (.mp4)", async () => {
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Estático" }));
    expect(screen.getByRole("button", { name: "Animado" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Póster frontal (.webp) — actual: alfa.webp")).toBeInTheDocument();
    expect(screen.getByText("Póster del dorso (.webp) — actual: alfa-back.webp")).toBeInTheDocument();
    expect(fileInput(/^Vídeo frontal \(\.mp4\)/)).toHaveAttribute("accept", "video/mp4");
    expect(fileInput(/^Vídeo del dorso \(\.mp4\)/)).toHaveAttribute("accept", "video/mp4");
    // Sin vídeos todavía no se puede guardar.
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText(/Falta el vídeo frontal\./)).toBeInTheDocument();
  });

  it("sin biblioteca de cromos en Bunny, el botón está deshabilitado", () => {
    renderForm({ available: false });
    const toggle = screen.getByRole("button", { name: "Estático" });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("title", expect.stringContaining("BUNNY_CROMOS_"));
  });
});

describe("Formulario de cromo · vídeos", () => {
  it("un MP4 sin faststart muestra el error y bloquea el guardado", async () => {
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Estático" }));
    fireEvent.change(fileInput(/^Vídeo frontal/), {
      target: { files: [mp4("front.mp4", "cromo-sample-no-faststart.mp4")] },
    });
    fireEvent.change(fileInput(/^Vídeo del dorso/), {
      target: { files: [mp4("back.mp4", "cromo-sample.mp4")] },
    });

    // Bajo el campo y, resumido, bajo el botón de guardar.
    expect(await screen.findAllByText(/no está optimizado para web/)).toHaveLength(2);
    await waitFor(() => expect(screen.queryByText(/Comprobando/)).not.toBeInTheDocument());
    expect(saveButton()).toBeDisabled();
    expect(screen.getByLabelText("Vista previa del vídeo frontal")).toBeInTheDocument();
  });

  it("proporción distinta a la del póster de su cara → error", async () => {
    vi.mocked(readVideoMetadata).mockResolvedValue({
      mimeType: "video/mp4",
      sizeBytes: 1000,
      durationSec: 1,
      width: 1000,
      height: 1000,
    });
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Estático" }));
    fireEvent.change(fileInput(/^Vídeo frontal/), {
      target: { files: [mp4("front.mp4", "cromo-sample.mp4")] },
    });
    expect(await screen.findAllByText(/no tienen la misma proporción/)).toHaveLength(2);
  });

  it("MP4 válidos: se suben a Bunny al guardar y la action recibe sus GUID", async () => {
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Estático" }));
    // El mismo fichero en las dos caras: dos vídeos en Bunny.
    fireEvent.change(fileInput(/^Vídeo frontal/), {
      target: { files: [mp4("anim.mp4", "cromo-sample.mp4")] },
    });
    fireEvent.change(fileInput(/^Vídeo del dorso/), {
      target: { files: [mp4("anim.mp4", "cromo-sample.mp4")] },
    });
    await waitFor(() => expect(saveButton()).toBeEnabled());

    await userEvent.click(saveButton());

    await waitFor(() => expect(updateCromoAction).toHaveBeenCalledTimes(1));
    expect(prepareCromoVideoUploadsAction).toHaveBeenCalledWith(["front", "back"]);
    expect(uploadToBunny).toHaveBeenCalledTimes(2);
    const fd = sentForm();
    expect(fd.get("animated")).toBe("true");
    expect(fd.get("frontVideoId")).toBe(NEW_FRONT);
    expect(fd.get("backVideoId")).toBe(NEW_BACK);
    expect(routerPush).toHaveBeenCalledWith("/staff/cromos");
  });

  it("cromo ya animado: sin vídeos nuevos no sube nada y manda los GUID guardados", async () => {
    renderForm({ frontVideoId: OLD_FRONT, backVideoId: OLD_BACK });
    expect(screen.getByRole("button", { name: "Animado" })).toBeInTheDocument();
    expect(screen.getByText("Vídeo frontal (.mp4) — actual: guardado en Bunny")).toBeInTheDocument();

    await userEvent.click(saveButton());

    await waitFor(() => expect(updateCromoAction).toHaveBeenCalledTimes(1));
    expect(prepareCromoVideoUploadsAction).not.toHaveBeenCalled();
    const fd = sentForm();
    expect(fd.get("frontVideoId")).toBe(OLD_FRONT);
    expect(fd.get("backVideoId")).toBe(OLD_BACK);
  });
});

describe("Formulario de cromo · quitar la animación", () => {
  it("guardar en «Estático» un cromo animado pide confirmación antes de llamar a la action", async () => {
    renderForm({ frontVideoId: OLD_FRONT, backVideoId: OLD_BACK });
    await userEvent.click(screen.getByRole("button", { name: "Animado" }));
    await userEvent.click(saveButton());

    expect(screen.getByText("¿Guardar este cromo como estático?")).toBeInTheDocument();
    expect(updateCromoAction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Quitar animación" }));
    expect(screen.getByText(/Se quitará la animación y se borrarán sus vídeos/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    await waitFor(() => expect(updateCromoAction).toHaveBeenCalledTimes(1));
    const fd = sentForm();
    expect(fd.get("animated")).toBe("false");
    expect(fd.get("frontVideoId")).toBeNull();
  });

  it("cancelar no guarda", async () => {
    renderForm({ frontVideoId: OLD_FRONT, backVideoId: OLD_BACK });
    await userEvent.click(screen.getByRole("button", { name: "Animado" }));
    await userEvent.click(saveButton());
    await userEvent.click(screen.getByRole("button", { name: "No" }));
    expect(updateCromoAction).not.toHaveBeenCalled();
  });

  it("un cromo estático guarda sin confirmación", async () => {
    renderForm();
    await userEvent.click(saveButton());
    await waitFor(() => expect(updateCromoAction).toHaveBeenCalledTimes(1));
    expect(sentForm().get("animated")).toBe("false");
  });
});

describe("Formulario de cromo · etiquetas", () => {
  it("carga «Oculto?» de la base de datos y lo envía al guardar", async () => {
    renderForm({ hideTilRegistered: true });
    expect(screen.getByRole("checkbox", { name: /Oculto\?/ })).toBeChecked();
    await userEvent.click(saveButton());
    await waitFor(() => expect(updateCromoAction).toHaveBeenCalledTimes(1));
    expect(sentForm().get("hideTilRegistered")).toBe("true");
  });

  it("desmarcar «Oculto?» y marcar «Sin número?» se envían al guardar", async () => {
    renderForm({ hideTilRegistered: true });
    await userEvent.click(screen.getByRole("checkbox", { name: /Oculto\?/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Sin número\?/ }));
    await userEvent.click(saveButton());
    await waitFor(() => expect(updateCromoAction).toHaveBeenCalledTimes(1));
    expect(sentForm().get("hideTilRegistered")).toBe("false");
    expect(sentForm().get("isNumberless")).toBe("true");
  });
});
