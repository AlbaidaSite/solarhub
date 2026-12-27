"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { DELETION_DAYS } from "@/lib/accountDeletion";
import { cancelDeletionAction, requestDeletionAction } from "../deletionActions";

export interface PendingDeletion {
  requestedOn: string;
  deadline: string;
}

export default function DeletionRequestSection({
  pending,
  isSuperuser,
}: {
  pending: PendingDeletion | null;
  isSuperuser: boolean;
}) {
  const [step, setStep] = useState<"confirm1" | "confirm2" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (action: typeof requestDeletionAction) => {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (res.ok) setStep(null);
      else setError(res.error);
    });
  };

  if (pending) {
    return (
      <div
        role="status"
        className="w-full rounded-xl border border-amber-300/40 bg-amber-300/5 p-4 flex flex-col items-center gap-3 text-center"
      >
        <p className="text-sm text-white/80 leading-relaxed">
          Pediste borrar tus datos el {pending.requestedOn}. Se borrarán en menos de{" "}
          {DELETION_DAYS} días, antes del <strong className="text-white">{pending.deadline}</strong>.
        </p>
        <button
          type="button"
          onClick={() => run(cancelDeletionAction)}
          disabled={isPending}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          {isPending ? "Cancelando…" : "Cancelar solicitud"}
        </button>
        {error && <p className="text-red-400 text-sm">{error}</p>}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setStep("confirm1");
        }}
        disabled={isSuperuser}
        className="flex items-center gap-2 text-sm text-white/60 hover:text-red-400 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:hover:text-white/60"
      >
        <Trash2 size={14} />
        Solicitar borrado de mis datos
      </button>
      {isSuperuser && (
        <p className="text-xs text-white/60 text-center">
          Antes hay que retirarte el rol de superusuario desde Supabase.
        </p>
      )}

      {step && (
        <ConfirmDialog
          step={step}
          step1Message="Se borrarán tu cuenta, tu colección, tus intercambios y tus pines con sus fotos y vídeos. Los eventos que publicaste se conservan sin autor. Tus cromos físicos siguen siendo tuyos, pero otra persona podría registrarlos. ¿Quieres continuar?"
          step2Message={`Avisaremos al staff y tus datos se borrarán en menos de ${DELETION_DAYS} días. Hasta entonces puedes cancelar la solicitud; después no se puede deshacer.`}
          confirmLabel="Sí, continuar"
          pendingLabel="Enviando…"
          isPending={isPending}
          error={error}
          onAdvance={() => setStep("confirm2")}
          onConfirm={() => run(requestDeletionAction)}
          onCancel={() => setStep(null)}
        />
      )}
    </>
  );
}
