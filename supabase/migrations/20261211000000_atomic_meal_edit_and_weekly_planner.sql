-- ============================================================================
-- Migración: Edición atómica de comidas (update_meal con logged_at/unit/ref)
--            y Planificador Semanal sincronizado en Supabase (weekly_meal_plans)
-- Fecha: 2026-12-11
-- ============================================================================

-- ============================================================================
-- 1. RPC ATÓMICA: public.update_meal (reemplaza firma 5-args para evitar PGRST203)
-- ============================================================================
DROP FUNCTION IF EXISTS public.update_meal(uuid, text, jsonb, text, timestamptz);

CREATE OR REPLACE FUNCTION public.update_meal(
  p_id uuid,
  p_meal_type text,
  p_items jsonb,
  p_notes text DEFAULT NULL,
  p_expected_updated_at timestamptz DEFAULT NULL,
  p_logged_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  saved public.meals;
  item jsonb;
  v_food text;
  v_grams numeric;
  v_unit text;
  v_calories numeric;
  v_protein numeric;
  v_carbs numeric;
  v_fat numeric;
  v_confidence numeric;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_meal_type IS NULL OR p_meal_type NOT IN ('desayuno', 'almuerzo', 'cena', 'snack') THEN
    RAISE EXCEPTION 'Tipo de comida inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO saved
  FROM public.meals
  WHERE id = p_id AND user_id = caller_id
  FOR UPDATE;

  IF saved.id IS NULL THEN
    RAISE EXCEPTION 'Comida no disponible' USING ERRCODE = '42501';
  END IF;

  IF p_expected_updated_at IS NOT NULL AND saved.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'Esta comida cambió en otro dispositivo. Vuelve a abrirla antes de guardar.'
      USING ERRCODE = 'PT409';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Items inválidos.' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 100 OR length(coalesce(p_notes, '')) > 2000 THEN
    RAISE EXCEPTION 'La comida debe tener entre 1 y 100 alimentos.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.meals
  SET meal_type = p_meal_type,
      notes = CASE WHEN p_notes IS NULL THEN notes ELSE nullif(trim(p_notes), '') END,
      logged_at = coalesce(p_logged_at, logged_at)
  WHERE id = p_id;

  DELETE FROM public.meal_items WHERE meal_id = p_id;

  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_food := coalesce(
      nullif(trim(coalesce(item->>'food', '')), ''),
      nullif(trim(coalesce(item->>'food_name', '')), '')
    );
    IF v_food IS NULL OR length(v_food) > 250 THEN
      RAISE EXCEPTION 'Nombre de alimento inválido.' USING ERRCODE = '22023';
    END IF;

    BEGIN
      v_grams := (item->>'grams')::numeric;
      v_calories := (item->>'calories')::numeric;
      v_protein := (item->>'protein')::numeric;
      v_carbs := (item->>'carbs')::numeric;
      v_fat := (item->>'fat')::numeric;
      v_confidence := CASE
        WHEN item ? 'confidence' AND item->>'confidence' IS NOT NULL AND item->>'confidence' <> ''
          THEN (item->>'confidence')::numeric
        ELSE NULL
      END;
    EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
      RAISE EXCEPTION 'Valores nutricionales inválidos para %.', v_food USING ERRCODE = '22023';
    END;

    IF v_grams IS NULL OR v_grams <= 0 OR v_grams > 20000
       OR v_calories IS NULL OR v_calories < 0 OR v_calories > 50000
       OR v_protein IS NULL OR v_protein < 0 OR v_protein > 10000
       OR v_carbs IS NULL OR v_carbs < 0 OR v_carbs > 10000
       OR v_fat IS NULL OR v_fat < 0 OR v_fat > 10000
    THEN
      RAISE EXCEPTION 'Valores fuera de rango para %.', v_food USING ERRCODE = '22023';
    END IF;

    v_unit := CASE WHEN (item->>'unit') IN ('g', 'ml') THEN (item->>'unit') ELSE 'g' END;

    INSERT INTO public.meal_items (
      meal_id,
      food_name,
      grams,
      unit,
      calories,
      protein,
      carbs,
      fat,
      confidence,
      ai_detected,
      nutrition_reference,
      label_info
    )
    VALUES (
      p_id,
      v_food,
      v_grams,
      v_unit,
      v_calories,
      v_protein,
      v_carbs,
      v_fat,
      v_confidence,
      coalesce((item->>'ai_detected')::boolean, false),
      NULLIF(item->'nutrition_reference', 'null'::jsonb),
      NULLIF(item->'label_info', 'null'::jsonb)
    );
  END LOOP;

  SELECT * INTO saved FROM public.meals WHERE id = p_id;
  RETURN to_jsonb(saved);
END;
$$;

REVOKE ALL ON FUNCTION public.update_meal(uuid, text, jsonb, text, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_meal(uuid, text, jsonb, text, timestamptz, timestamptz) TO authenticated;

-- ============================================================================
-- 2. TABLA WEEKLY_MEAL_PLANS (Planificador semanal sincronizado por usuario)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.weekly_meal_plans (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(plan) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_touch_updated_at ON public.weekly_meal_plans;
CREATE TRIGGER trg_touch_updated_at
  BEFORE UPDATE ON public.weekly_meal_plans
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.weekly_meal_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own weekly meal plan" ON public.weekly_meal_plans;
CREATE POLICY "Users can read own weekly meal plan"
  ON public.weekly_meal_plans FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own weekly meal plan" ON public.weekly_meal_plans;
CREATE POLICY "Users can insert own weekly meal plan"
  ON public.weekly_meal_plans FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own weekly meal plan" ON public.weekly_meal_plans;
CREATE POLICY "Users can update own weekly meal plan"
  ON public.weekly_meal_plans FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own weekly meal plan" ON public.weekly_meal_plans;
CREATE POLICY "Users can delete own weekly meal plan"
  ON public.weekly_meal_plans FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON public.weekly_meal_plans FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_meal_plans TO authenticated;
GRANT ALL ON public.weekly_meal_plans TO service_role;

NOTIFY pgrst, 'reload schema';
