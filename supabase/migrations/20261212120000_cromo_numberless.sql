-- =====================================================================
-- CROMOS: etiqueta is_numberless (cromos sin número visible)
-- =====================================================================
-- Un cromo con is_numberless = true no muestra su número a los usuarios.
-- Sigue teniendo `cromo.number` (NOT NULL, único por categoría+variante)
-- porque el álbum lo ordena por él; el panel de staff lo sigue mostrando.
--
-- create_cromo_full / update_cromo_full reciben el nuevo parámetro
-- p_is_numberless. Se borran las firmas antiguas antes de crearlas de
-- nuevo: con las dos firmas vivas, una llamada sin p_is_numberless sería
-- ambigua. El parámetro lleva DEFAULT false, así que el código anterior
-- sigue funcionando entre aplicar esta migración y desplegar.
--
-- RLS no cambia: las políticas de cromo_labels (cromo_labels_select_auth,
-- cromo_labels_write_staff) son por fila y cubren la columna nueva.
-- =====================================================================

alter table public.cromo_labels
  add column if not exists is_numberless boolean not null default false;

comment on column public.cromo_labels.is_numberless is
  'true = el número del cromo no se muestra a los usuarios (sí en staff). El número sigue sirviendo para ordenar.';


-- ─── create_cromo_full ────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.create_cromo_full(
  text, text, int, int, int, int, text, text,
  int, boolean, boolean, text, text, int[], int[]
);

CREATE OR REPLACE FUNCTION public.create_cromo_full(
  p_name            text,
  p_description     text,
  p_number          int,
  p_variant         int,
  p_category_id     int,
  p_rarity_id       int,
  p_how_to          text,
  p_how_to_extended text,
  p_copies          int,
  p_allow_multiple  boolean,
  p_for_loukou      boolean,
  p_front_img       text,
  p_back_img        text,
  p_artist_ids      int[],
  p_codes           int[],
  p_is_numberless   boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_labels_id int;
  v_cromo_id  int;
  v_conflicts int[];
BEGIN
  IF NOT public.is_staff() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No autorizado.');
  END IF;

  IF COALESCE(array_length(p_codes, 1), 0) <> p_copies THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Codes desincronizados con copias.'
    );
  END IF;

  -- Conflict check: codes ya en uso en esta categoría.
  -- Se hace antes de los inserts para devolver la lista completa de codes
  -- en conflicto y no solo el primero (que es lo que detectaría la unique
  -- constraint).
  SELECT array_agg(uc.code ORDER BY uc.code)
  INTO   v_conflicts
  FROM   unique_cromo uc
  JOIN   cromo c ON c.id = uc.cromo_id
  WHERE  c.category_id = p_category_id
    AND  uc.code = ANY(p_codes);

  IF v_conflicts IS NOT NULL AND cardinality(v_conflicts) > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error',
      'Los siguientes codes ya existen en esta categoría: '
        || array_to_string(v_conflicts, ', ')
    );
  END IF;

  -- Inserts atómicos: el bloque BEGIN/EXCEPTION es una subtransacción,
  -- cualquier error rompe TODO lo hecho hasta este punto.
  INSERT INTO cromo_labels (
    has_owners, hide_til_registered, for_loukou, allow_multiple_users, is_numberless
  )
  VALUES (false, false, p_for_loukou, p_allow_multiple, COALESCE(p_is_numberless, false))
  RETURNING id INTO v_labels_id;

  INSERT INTO cromo (
    category_id, rarity_id, labels_id, name,
    front_img, back_img, description,
    number, variant, copies,
    how_to, how_to_extended
  )
  VALUES (
    p_category_id, p_rarity_id, v_labels_id, p_name,
    p_front_img, p_back_img, p_description,
    p_number, p_variant, p_copies,
    p_how_to, p_how_to_extended
  )
  RETURNING id INTO v_cromo_id;

  IF COALESCE(array_length(p_artist_ids, 1), 0) > 0 THEN
    INSERT INTO cromo_artist (cromo_id, artist_id)
    SELECT v_cromo_id, unnest(p_artist_ids);
  END IF;

  -- copy_number 1..N viene de WITH ORDINALITY sobre el array de codes.
  INSERT INTO unique_cromo (cromo_id, code, copy_number)
  SELECT v_cromo_id, c.code, c.copy_number
  FROM   unnest(p_codes) WITH ORDINALITY AS c(code, copy_number);

  RETURN jsonb_build_object('ok', true, 'cromo_id', v_cromo_id);

EXCEPTION
  WHEN unique_violation THEN
    IF SQLERRM ILIKE '%cromo_category_id_number_variant_key%' THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Ya existe un cromo con este número en esta categoría. ¿Es esto una variante?'
      );
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Error creando cromo: ' || SQLERRM
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_cromo_full(
  text, text, int, int, int, int, text, text,
  int, boolean, boolean, text, text, int[], int[], boolean
) TO authenticated;


-- ─── update_cromo_full ────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.update_cromo_full(
  int, int, text, text, int, int, int, int, text, text,
  int, boolean, boolean, text, text, int[], int[]
);

CREATE OR REPLACE FUNCTION public.update_cromo_full(
  p_cromo_id        int,
  p_labels_id       int,
  p_name            text,
  p_description     text,
  p_number          int,
  p_variant         int,
  p_category_id     int,
  p_rarity_id       int,
  p_how_to          text,
  p_how_to_extended text,
  p_copies          int,
  p_allow_multiple  boolean,
  p_for_loukou      boolean,
  p_front_img       text,
  p_back_img        text,
  p_artist_ids      int[],
  p_codes           int[],
  p_is_numberless   boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No autorizado.');
  END IF;

  IF COALESCE(array_length(p_codes, 1), 0) <> p_copies THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Codes desincronizados con copias.'
    );
  END IF;

  UPDATE cromo_labels
  SET    allow_multiple_users = p_allow_multiple,
         for_loukou           = p_for_loukou,
         is_numberless        = COALESCE(p_is_numberless, false)
  WHERE  id = p_labels_id;

  UPDATE cromo
  SET    category_id     = p_category_id,
         rarity_id       = p_rarity_id,
         name            = p_name,
         front_img       = p_front_img,
         back_img        = p_back_img,
         description     = p_description,
         number          = p_number,
         variant         = p_variant,
         copies          = p_copies,
         how_to          = p_how_to,
         how_to_extended = p_how_to_extended
  WHERE  id = p_cromo_id;

  -- cromo_artist: borramos todos y reinsertamos los nuevos. Más simple
  -- que diffear y suficiente porque la tabla es solo un join.
  DELETE FROM cromo_artist WHERE cromo_id = p_cromo_id;

  IF COALESCE(array_length(p_artist_ids, 1), 0) > 0 THEN
    INSERT INTO cromo_artist (cromo_id, artist_id)
    SELECT p_cromo_id, unnest(p_artist_ids);
  END IF;

  -- 1) borrar las filas que ya no entran tras reducir copies.
  DELETE FROM unique_cromo
  WHERE  cromo_id   = p_cromo_id
    AND  copy_number > p_copies;

  -- 2) upsert del listado final, indexado por (cromo_id, copy_number).
  --    El conflicto entre copies dentro del mismo cromo lo evita la
  --    unique constraint (cromo_id, copy_number); el conflicto cross-
  --    cromo por mismo code en misma categoría lo gestiona unique_cromo.
  INSERT INTO unique_cromo (cromo_id, code, copy_number)
  SELECT p_cromo_id, c.code, c.copy_number
  FROM   unnest(p_codes) WITH ORDINALITY AS c(code, copy_number)
  ON CONFLICT (cromo_id, copy_number) DO UPDATE
    SET code = EXCLUDED.code;

  RETURN jsonb_build_object('ok', true);

EXCEPTION
  WHEN unique_violation THEN
    IF SQLERRM ILIKE '%cromo_category_id_number_variant_key%' THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Ya existe un cromo con este número en esta categoría. ¿Es esto una variante?'
      );
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Error actualizando cromo: ' || SQLERRM
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_cromo_full(
  int, int, text, text, int, int, int, int, text, text,
  int, boolean, boolean, text, text, int[], int[], boolean
) TO authenticated;
