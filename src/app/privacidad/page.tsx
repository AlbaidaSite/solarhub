import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StarBackground } from "@/components/StarBackground";
import ContactReveal from "@/components/legal/ContactReveal";
import { MIN_AGE, POLICY_UPDATED } from "@/constants/legal";
import { DELETION_DAYS } from "@/lib/accountDeletion";

export const metadata: Metadata = {
  title: "SolarHub - Política de privacidad",
  robots: { index: false },
};

// Página pública: src/middleware.ts la excluye para que se pueda leer con y
// sin sesión. Lo que dice tiene que cumplirlo el código: si cambia qué datos
// se guardan, quién los ve o qué servicios se usan, actualízala.

const DATA_ROWS: ReactNode[][] = [
  [
    "Solicitud de registro: correo, contraseña, nombre, nombre de usuario y mensaje",
    "Decidir si te damos acceso y crear tu cuenta",
    "Pasos previos que tú solicitas, art. 6.1.b",
  ],
  [
    "Perfil: tu nombre, nombre de usuario, correo y foto",
    "Gestionar tu cuenta y mostrarte a los demás miembros",
    "Prestarte el servicio, art. 6.1.b",
  ],
  [
    "Actividad: cromos, intercambios, pines con su ubicación, fotos y vídeos, eventos que publicas o te interesan, partidas y logros",
    "Ofrecerte las funciones de SolarHub",
    "Prestarte el servicio, art. 6.1.b",
  ],
  [
    "Datos técnicos: dirección IP y registros de acceso",
    "Mantener la web segura y resolver fallos",
    "Interés legítimo en la seguridad, art. 6.1.f",
  ],
];

const PROVIDER_ROWS: ReactNode[][] = [
  ["Supabase", "Base de datos, cuentas, fotos y correos de confirmación", "Servidores en París (Francia)"],
  ["Vercel", "Aloja la web", "Estados Unidos y red mundial"],
  ["Bunny", "Aloja y reproduce los vídeos", "Eslovenia (UE) y red mundial"],
  [
    "Esri y jsDelivr",
    "Imágenes del mapa. Tu navegador las descarga directamente, así que reciben tu IP",
    "Red mundial",
  ],
];

export default function PrivacidadPage() {
  return (
    <div className="h-dvh bg-black relative overflow-hidden">
      <StarBackground />
      <main className="relative z-10 h-full overflow-y-auto">
        <article className="mx-auto max-w-2xl px-6 py-10 flex flex-col gap-10 text-zinc-300 leading-relaxed">
          <header className="flex flex-col gap-3">
            <Link
              href="/"
              className="self-start inline-flex items-center gap-1 text-white/60 hover:text-white transition-colors text-sm"
            >
              <ArrowLeft size={16} /> Volver a SolarHub
            </Link>
            <h1 className="text-3xl font-bold text-white">Política de privacidad</h1>
            <p className="text-sm text-zinc-400">Última actualización: {POLICY_UPDATED}</p>
          </header>

          <Section title="Quién es responsable de tus datos">
            <p>
              El responsable es la persona que administra SolarHub, una plataforma privada y sin
              ánimo de lucro. Puedes escribirle para cualquier duda sobre tus datos:{" "}
              <ContactReveal withName />.
            </p>
            <noscript>
              <p>Para ver el nombre y el correo del responsable necesitas activar JavaScript.</p>
            </noscript>
          </Section>

          <Section title="Qué datos usamos y para qué">
            <Table head={["Datos", "Para qué", "Base jurídica (RGPD)"]} rows={DATA_ROWS} />
            <p>
              El mensaje de la solicitud y la foto son opcionales. El resto de datos de la solicitud
              son necesarios: sin ellos no podemos crear tu cuenta. Tu contraseña se guarda cifrada
              y no podemos leerla.
            </p>
            <p>
              No vendemos tus datos, no los usamos para publicidad y no tomamos decisiones
              automatizadas sobre ti.
            </p>
          </Section>

          <Section title="Quién puede verlos">
            <ul className="list-disc pl-5 flex flex-col gap-2">
              <li>
                <strong className="text-white">Los demás miembros:</strong> tu nombre, nombre de
                usuario, foto, colección, pines y los eventos que publicas. También pueden consultar
                qué eventos te interesan, tus puntuaciones y tus logros.
              </li>
              <li>
                <strong className="text-white">El equipo que administra SolarHub:</strong> además, tu
                correo, el mensaje de tu solicitud y el estado de tu cuenta.
              </li>
              <li>
                <strong className="text-white">Cualquiera que tenga el enlace directo</strong> a una
                foto o a la miniatura de un vídeo puede abrirla, aunque no tenga cuenta.
              </li>
            </ul>
          </Section>

          <Section title="Proveedores que nos prestan servicio">
            <Table head={["Proveedor", "Qué hace", "Dónde"]} rows={PROVIDER_ROWS} />
            <p>
              Algunos proveedores pueden tratar datos fuera del Espacio Económico Europeo. En ese
              caso se aplican las garantías que prevé el RGPD, como las cláusulas contractuales tipo
              de la Comisión Europea o el Marco de Privacidad de Datos UE-EE. UU.
            </p>
          </Section>

          <Section title="Cuánto tiempo los guardamos">
            <ul className="list-disc pl-5 flex flex-col gap-2">
              <li>
                <strong className="text-white">Solicitudes denegadas:</strong> las revisamos cada 6
                meses y borramos las que ya no hacen falta. Puedes pedir que borremos la tuya antes.
              </li>
              <li>
                <strong className="text-white">Cuentas activas o desactivadas:</strong> hasta que
                pidas el borrado. Desactivar una cuenta solo bloquea el acceso; no borra los datos.
              </li>
              <li>
                <strong className="text-white">Cuando pides el borrado:</strong> borramos tus datos en
                menos de {DELETION_DAYS} días. Solo conservamos las fechas de la solicitud y del
                borrado, sin nada que te identifique.
              </li>
            </ul>
          </Section>

          <Section title="Cómo pedir que borremos tus datos">
            <p>
              En tu perfil, pulsa «Editar» y después «Solicitar borrado de mis datos». Si no puedes
              entrar, o si enviaste una solicitud de registro que no se ha aprobado, escríbenos desde
              la dirección con la que te registraste: <ContactReveal />.
            </p>
            <p>
              Borraremos tu cuenta, tu colección, tus intercambios y tus pines con sus fotos y vídeos.
              Los eventos que hayas publicado, con sus fotos, se conservan sin autor. Si alguno te
              identifica, dínoslo y lo borraremos también.
            </p>
          </Section>

          <Section title="Tus derechos">
            <p>
              Puedes pedirnos acceder a tus datos, corregirlos, borrarlos, llevártelos a otro
              servicio, limitar su uso u oponerte a él. Escríbenos y te responderemos en un plazo
              máximo de un mes.
            </p>
            <p>
              Si crees que no hemos tratado bien tus datos, puedes reclamar ante la{" "}
              <a
                href="https://www.aepd.es"
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-300 underline hover:text-amber-200"
              >
                Agencia Española de Protección de Datos
              </a>
              .
            </p>
          </Section>

          <Section title="Fotos de otras personas">
            <p>
              Antes de subir una foto o un vídeo en el que se reconozca a alguien, pídele permiso. Si
              apareces en una imagen y quieres que la quitemos, escríbenos.
            </p>
          </Section>

          <Section title="Menores">
            <p>
              Si tienes menos de {MIN_AGE} años, necesitas la autorización de tu madre, padre o tutor
              para usar SolarHub.
            </p>
          </Section>

          <Section title="Cookies y almacenamiento en tu dispositivo">
            <p>
              Usamos las cookies necesarias para mantener tu sesión iniciada y guardamos en tu
              navegador si prefieres ocultar los cumpleaños del calendario. No usamos cookies de
              publicidad ni de análisis.
            </p>
          </Section>

          <Section title="Cambios">
            <p>
              Si cambiamos algo importante, lo avisaremos en la web y actualizaremos la fecha de
              arriba.
            </p>
          </Section>
        </article>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/15">
      <table className="w-full min-w-md text-sm text-left">
        <thead className="bg-white/10 text-white/80">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {rows.map((row, i) => (
            <tr key={i} className="align-top">
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
