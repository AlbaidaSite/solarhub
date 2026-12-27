"use client";

import { useState } from "react";
import { revealContact } from "@/constants/legal";

// Ni el nombre ni el correo están en el HTML: se descifran en el navegador
// al pulsar. withName añade el nombre del responsable.
export default function ContactReveal({ withName = false }: { withName?: boolean }) {
  const [contact, setContact] = useState<{ name: string; email: string } | null>(null);

  return (
    <span aria-live="polite">
      {contact ? (
        <>
          {withName && <strong className="text-white">{contact.name}, </strong>}
          <a href={`mailto:${contact.email}`} className="text-amber-300 hover:underline break-all">
            {contact.email}
          </a>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setContact(revealContact())}
          className="text-amber-300 underline hover:text-amber-200 cursor-pointer"
        >
          {withName ? "Mostrar nombre y correo" : "Mostrar correo"}
        </button>
      )}
    </span>
  );
}
