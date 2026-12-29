-- Liberty en ruta: aprovisionamiento del proyecto Supabase dedicado (Free).
--
-- Ejecutar UNA vez en el SQL Editor del proyecto nuevo de Liberty
-- (nunca en el proyecto del blog). Es idempotente: se puede repetir.
--
-- Crea:
--   * bucket público  liberty-public  (fotos, historias, portada, temporales
--     de Instagram). Lectura por URL pública; listar/escribir exige la
--     clave secreta de servidor.
--   * bucket privado  liberty-private (mensajes, adjuntos y registros de
--     Instagram). Sin URL pública.
--   * tabla liberty_auth_records para los registros de acceso con
--     compare-and-swap (activación, contraseña, aprobaciones): el
--     almacenamiento de objetos no ofrece escritura condicional.
--
-- Sin políticas RLS para anon/authenticated: la clave publicable no puede
-- leer ni escribir nada; solo la clave secreta de servidor (sb_secret_… o
-- service_role) accede, y esa clave vive únicamente en variables de
-- entorno de Vercel (Production y Preview), nunca en el repositorio.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('liberty-public', 'liberty-public', true, 10485760,
   array['image/webp', 'image/jpeg', 'image/png', 'application/json']),
  ('liberty-private', 'liberty-private', false, 10485760,
   array['application/json', 'image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.liberty_auth_records (
  key text primary key,
  version uuid not null default gen_random_uuid(),
  data text not null,
  updated_at timestamptz not null default now()
);

alter table public.liberty_auth_records enable row level security;

-- Sin políticas: anon y authenticated no ven la tabla. La clave secreta
-- (service_role / sb_secret_) salta RLS por diseño de Supabase.
revoke all on table public.liberty_auth_records from anon, authenticated;
grant select, insert, update, delete on table public.liberty_auth_records to service_role;
