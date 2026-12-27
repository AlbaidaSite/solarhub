-- =====================================================================
-- SOLICITUDES DE BORRADO DE DATOS + CIERRE DE CUENTAS INACTIVAS
-- =====================================================================
-- Nada de esto es automático: el usuario pide el borrado, el staff ve el
-- aviso y un superuser lo ejecuta a mano desde /staff/perfil. Desactivar
-- una cuenta (credentials.is_active = false) sigue conservando los datos.
--
-- Idempotente: se puede ejecutar más de una vez.
-- =====================================================================


-- =====================================================================
-- 1. deletion_request. Pendiente = completed_at IS NULL.
-- Al borrar la cuenta la fila se conserva sin identificar al usuario,
-- como constancia de que se atendió.
-- =====================================================================

create table if not exists public.deletion_request (
  id           int4 generated always as identity primary key,
  user_id      uuid null references public.profile(id) on delete set null,
  -- APP: lo pide el usuario. STAFF: lo registra el staff (en persona o por correo).
  channel      text not null default 'APP' check (channel in ('APP', 'STAFF')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz null
);

create unique index if not exists deletion_request_one_pending
  on public.deletion_request (user_id) where completed_at is null;

alter table public.deletion_request enable row level security;

drop policy if exists deletion_request_select_own on public.deletion_request;
create policy deletion_request_select_own
  on public.deletion_request for select to authenticated
  using (user_id = (select auth.uid()));

-- Las escrituras van siempre por server actions con service_role.
revoke all on public.deletion_request from anon, authenticated;
grant select on public.deletion_request to authenticated;
grant select, insert, update, delete on public.deletion_request to service_role;

create or replace function public.close_deletion_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.user_id is not null and new.user_id is null then
    new.completed_at := coalesce(new.completed_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_close_deletion_request on public.deletion_request;
create trigger trg_close_deletion_request
  before update of user_id on public.deletion_request
  for each row execute function public.close_deletion_request();


-- =====================================================================
-- 2. Claves foráneas hacia profile. Se localizan por columna y se
-- recrean con el nombre que ya tuvieran.
-- Los eventos se conservan sin autor; lo demás se borra con el perfil.
-- =====================================================================

alter table public.event alter column user_id drop not null;

do $$
declare
  t record;
  v_name text;
begin
  for t in
    select * from (values
      ('unique_ownership', 'user_id',      'cascade'),
      ('trade',            'initiator_id', 'cascade'),
      ('trade',            'recipient_id', 'cascade'),
      ('trade_offer',      'user_id',      'cascade'),
      ('pin',              'user_id',      'cascade'),
      ('game_saved_data',  'user_id',      'cascade'),
      ('user_achievement', 'user_id',      'cascade'),
      ('event',            'user_id',      'set null')
    ) as v(tbl, col, action)
  loop
    select c.conname into v_name
      from pg_constraint c
      join pg_attribute a
        on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f'
       and c.conrelid = format('public.%I', t.tbl)::regclass
       and c.confrelid = 'public.profile'::regclass
       and array_length(c.conkey, 1) = 1
       and a.attname = t.col;

    if v_name is null then
      v_name := t.tbl || '_' || t.col || '_fkey';
    else
      execute format('alter table public.%I drop constraint %I', t.tbl, v_name);
    end if;

    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references public.profile(id) on delete %s',
      t.tbl, v_name, t.col, t.action
    );
  end loop;
end;
$$;


-- =====================================================================
-- 3. Funciones para tramitar el borrado
-- =====================================================================

-- Lista de pendientes para el panel (mismo patrón que
-- get_pending_requests_staff: vacía si quien llama no es staff).
create or replace function public.get_pending_deletions_staff()
returns table (
  id           int,
  user_id      uuid,
  channel      text,
  requested_at timestamptz,
  username     text,
  name         text,
  email        text,
  is_superuser boolean,
  cromo_count  int,
  pin_count    int,
  event_titles text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    d.id, d.user_id, d.channel, d.requested_at,
    p.username::text, p.name::text, u.email::text,
    coalesce(c.is_superuser, false),
    (select count(*)::int from public.unique_ownership o where o.user_id = d.user_id),
    (select count(*)::int from public.pin pi where pi.user_id = d.user_id),
    coalesce(
      (select array_agg(e.title::text order by e.id) from public.event e where e.user_id = d.user_id),
      '{}'
    )
  from public.deletion_request d
  join public.profile p on p.id = d.user_id
  join auth.users u on u.id = d.user_id
  left join public.credentials c on c.user_id = d.user_id
  where d.completed_at is null
    and public.is_staff()
  order by d.requested_at;
$$;

revoke execute on function public.get_pending_deletions_staff() from public, anon;
grant execute on function public.get_pending_deletions_staff() to authenticated;

-- Ficheros personales de una cuenta. Parte de storage.objects además de
-- las filas, para alcanzar también subidas huérfanas (avatares antiguos,
-- fotos de pines que no llegaron a guardarse). No devuelve cromos/,
-- stickers/ ni event-images/, que se conservan, ni ficheros que cuelguen
-- del pin de otra persona.
create or replace function public.get_account_files(p_user uuid, p_bucket text)
returns table (kind text, ref text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'storage', o.name
    from storage.objects o
   where o.bucket_id = p_bucket
     and (
       o.name like 'profiles/' || p_user::text || '/%'
       or (
         o.owner_id = p_user::text
         and o.name like 'map-media/%'
         and not exists (
           select 1 from public.pin p
            where p.id::text = split_part(o.name, '/', 2)
              and p.user_id <> p_user
         )
       )
     )
  union
  select 'storage', m.path
    from public.map_media m
    join public.pin p on p.id = m.pin_id
   where p.user_id = p_user
     and m.path like 'map-media/%'
  union
  select 'bunny', m.bunny_video_id::text
    from public.map_media m
    join public.pin p on p.id = m.pin_id
   where p.user_id = p_user
     and m.bunny_video_id is not null;
$$;

-- Supabase no deja borrar a un usuario que sea dueño de ficheros: a los
-- que se conservan se les quita el propietario.
create or replace function public.release_storage_ownership(p_user uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update storage.objects
     set owner = null, owner_id = null
   where owner_id = p_user::text;
$$;

revoke execute on function public.get_account_files(uuid, text) from public, anon, authenticated;
revoke execute on function public.release_storage_ownership(uuid) from public, anon, authenticated;
grant execute on function public.get_account_files(uuid, text) to service_role;
grant execute on function public.release_storage_ownership(uuid) to service_role;


-- =====================================================================
-- 4. Una cuenta inactiva no lee ni escribe nada
-- Hasta ahora is_active solo lo comprobaban el login y el middleware:
-- con la anon key y su contraseña, una cuenta desactivada o sin aprobar
-- podía consultar la base de datos directamente.
-- =====================================================================

create or replace function public.is_active_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.credentials c
     where c.user_id = auth.uid() and c.is_active
  );
$$;

revoke execute on function public.is_active_account() from public, anon;
grant execute on function public.is_active_account() to authenticated;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((
    select c.is_active and (c.is_staff or c.is_superuser)
      from credentials c where c.user_id = auth.uid()
  ), false);
$$;

create or replace function public.is_superuser()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((
    select c.is_active and c.is_superuser
      from credentials c where c.user_id = auth.uid()
  ), false);
$$;

create or replace function public.is_garden_manager()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((
    select c.is_active and (c.is_garden_manager or c.is_superuser)
      from credentials c where c.user_id = auth.uid()
  ), false);
$$;

create or replace function public.is_loukou()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((
    select c.is_active and (c.is_loukou or c.is_superuser)
      from credentials c where c.user_id = auth.uid()
  ), false);
$$;

-- Política RESTRICTIVE: se suma (AND) a las que ya existen, sin tocarlas.
-- Quedan fuera credentials (el login lee ahí el propio is_active) y
-- deletion_request (solo se ve la propia).
-- OJO: las tablas que se creen después necesitan su propia política.
do $$
declare
  t record;
begin
  for t in
    select c.relname
      from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p')
       and c.relrowsecurity
       and c.relname not in ('credentials', 'deletion_request')
  loop
    execute format('drop policy if exists active_account_only on public.%I', t.relname);
    execute format(
      'create policy active_account_only on public.%I as restrictive for all to authenticated '
      'using ((select public.is_active_account())) with check ((select public.is_active_account()))',
      t.relname
    );
  end loop;
end;
$$;

drop policy if exists solarhub_active_account_only on storage.objects;
create policy solarhub_active_account_only
  on storage.objects as restrictive for all to authenticated
  using ((select public.is_active_account()))
  with check ((select public.is_active_account()));

-- Estaba pensada solo para service_role, pero sin este revoke la podía
-- ejecutar cualquiera.
revoke execute on function public.get_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.get_user_id_by_email(text) to service_role;
