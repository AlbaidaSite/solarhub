import "server-only";

// Aviso por correo al staff mediante la API de Resend. Es opcional: sin las
// dos variables de entorno no hace nada y queda solo el aviso dentro de la app.
//
// Se envía desde onboarding@resend.dev, que no necesita dominio propio pero
// solo entrega al correo de la propia cuenta de Resend. El texto no debe
// llevar datos personales: los detalles se consultan en el panel.

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 5000;

export async function notifyStaffByEmail(subject: string, text: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = process.env.STAFF_NOTIFY_EMAIL?.trim();
  if (!apiKey || !to) return;

  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: "SolarHub <onboarding@resend.dev>", to: [to], subject, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) console.error("No se pudo enviar el aviso al staff: HTTP", res.status);
  } catch (err) {
    // El correo es un extra: nunca debe hacer fallar la solicitud.
    console.error("No se pudo enviar el aviso al staff:", err instanceof Error ? err.name : "error");
  }
}
