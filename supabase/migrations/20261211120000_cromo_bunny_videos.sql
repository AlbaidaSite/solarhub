-- =====================================================================
-- CROMOS: vídeos de los cromos animados, alojados en Bunny Stream
-- =====================================================================
-- Un cromo animado guarda el GUID de sus dos vídeos (anverso y dorso) en
-- la biblioteca de cromos de Bunny Stream, distinta de la de los pins.
-- front_img y back_img siguen siendo obligatorias y hacen de póster.
-- Un cromo es animado entero: las dos caras o ninguna.
--
-- Retrocompatible: columnas nullable (NULL = cromo estático) y sin
-- cambios en las RPC create_cromo_full / update_cromo_full; el servidor
-- escribe los GUID con un UPDATE aparte, justo después de la RPC.
--
-- RLS no cambia: las políticas de cromo (cromo_select_auth,
-- cromo_write_staff) son por fila y cubren las columnas nuevas.
-- =====================================================================

alter table public.cromo
  add column if not exists front_bunny_video_id uuid unique,
  add column if not exists back_bunny_video_id  uuid unique;

comment on column public.cromo.front_bunny_video_id is
  'GUID del vídeo del anverso en la biblioteca de cromos de Bunny Stream. NULL = cromo estático.';
comment on column public.cromo.back_bunny_video_id is
  'GUID del vídeo del dorso en la biblioteca de cromos de Bunny Stream. NULL = cromo estático.';

alter table public.cromo
  drop constraint if exists cromo_bunny_videos_pair;
alter table public.cromo
  add constraint cromo_bunny_videos_pair
  check ((front_bunny_video_id is null) = (back_bunny_video_id is null));
