import ContactReveal from "./ContactReveal";

export default function RegisterPrivacyNotice() {
  return (
    <p className="text-sm text-zinc-400 leading-relaxed">
      La persona que administra SolarHub usará estos datos para tramitar tu solicitud y, si se aprueba, gestionar tu
      cuenta. Aunque no se apruebe, puedes consultarlos, corregirlos o pedir que los borremos
      escribiéndole: <ContactReveal withName />. Más información en la{" "}
      {/* En otra pestaña, para no perder lo escrito en el formulario. */}
      <a
        href="/privacidad"
        target="_blank"
        rel="noopener"
        className="text-amber-300 underline hover:text-amber-200"
      >
        política de privacidad
      </a>
      .
    </p>
  );
}
