-- =====================================================================
-- PORTAL G18 · 04 · PRIMER USUARIO (Gerencia General)
-- Antes de ejecutar: en Supabase › Authentication › Users › Add user ›
-- Create new user, cree su usuario con su correo y una contraseña, y marque
-- «Auto Confirm User». Luego reemplace el correo de abajo y ejecute.
-- =====================================================================
insert into public.perfiles (id, usuario, nombre, email, rol)
select id, 'wilfredo', 'Wilfredo', email, 'gg'
from auth.users
where email = lower('ESCRIBA-AQUI-SU-CORREO');

-- Verificación: debe mostrar una fila con rol gg.
select usuario, nombre, email, rol from public.perfiles;
