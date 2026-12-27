-- =====================================================================
-- email_for_username(): solo el servidor
-- Cualquiera podía obtener el correo de una cuenta a partir de su nombre
-- de usuario, sin iniciar sesión. Ahora la llama loginAction con
-- service_role.
--
-- OJO: aplicar DESPUÉS de desplegar el código que usa loginAction. Con el
-- código anterior, entrar con nombre de usuario dejaría de funcionar.
-- =====================================================================

revoke execute on function public.email_for_username(text) from public, anon, authenticated;
grant execute on function public.email_for_username(text) to service_role;
