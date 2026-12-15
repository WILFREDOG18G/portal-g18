-- =====================================================================
-- PORTAL G18 · 05 · DIRECTORIO DE NOMBRES Y TIEMPO REAL
-- =====================================================================

-- Nombres y roles de los usuarios activos, para mostrar quién solicitó o aprobó.
-- No expone correos ni teléfonos.
create or replace function public.directorio()
returns table (id uuid, nombre text, rol text, unidad text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre, p.rol, p.unidad from public.perfiles p
  where public.mi_rol() is not null
$$;
revoke all on function public.directorio() from anon, public;
grant execute on function public.directorio() to authenticated;

-- Cambios en vivo: cuando alguien aprueba o registra, los demás lo ven sin recargar.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.reportes, public.caja_items, public.aprobaciones;
  end if;
end $$;
