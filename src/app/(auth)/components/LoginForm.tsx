"use client";

import { useState } from "react";
import { AtSign, Eye, EyeClosed } from "lucide-react";
import AuroraField from "@/components/ui/AuroraField";
import CornerButton from "@/components/ui/CornerButton";
import { safeRedirect } from "@/lib/safeRedirect";
import { loginAction } from "./loginActions";

export default function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const identifier = String(formData.get("identifier") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    const result = await loginAction(identifier, password);
    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }

    // Navegación completa para que toda la app arranque con la sesión nueva.
    const params = new URLSearchParams(window.location.search);
    window.location.href = safeRedirect(params.get("redirect"), window.location.origin);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full min-w-65 max-w-sm flex flex-col gap-10"
    >
      <h2 className="hidden md:block text-3xl font-bold text-white text-center mb-4">
        Inicia sesión
      </h2>

      <AuroraField
        type="text"
        name="identifier"
        placeholder="Email o usuario"
        icon={<AtSign size={20} strokeWidth={2.5} />}
        autoComplete="username"
        required
      />

      <AuroraField
        type={showPassword ? "text" : "password"}
        name="password"
        placeholder="Contraseña"
        icon={showPassword ? <EyeClosed size={20} strokeWidth={2.5} /> : <Eye size={20} strokeWidth={2.5} />}
        onIconClick={() => setShowPassword((s) => !s)}
        iconAriaLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
        autoComplete="current-password"
        required
      />

      {error && <p className="text-chip text-red-400 text-sm">{error}</p>}

      <CornerButton type="submit" disabled={loading} className="mt-4 self-center">
        {loading ? "Accediendo…" : "Acceder"}
      </CornerButton>
    </form>
  );
}
