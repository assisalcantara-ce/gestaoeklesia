-- Migration incremental: estende a proteção atômica de limites comerciais ao plano Basic
-- Sem modificar migrations já aplicadas. NÃO aplicada em produção.

CREATE OR REPLACE FUNCTION public.enforce_plan_limits_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_effective_slug TEXT := '';
  v_max_members INTEGER := 0;
  v_max_ministerios INTEGER := 0;
  v_max_users INTEGER := 0;
  v_current_count INTEGER := 0;
BEGIN
  IF NEW.ministry_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT
    COALESCE(NULLIF(LOWER(TRIM(sp.slug)), ''), LOWER(TRIM(COALESCE(m.plan, '')))),
    COALESCE(sp.max_members, 0),
    COALESCE(sp.max_ministerios, 0),
    COALESCE(sp.max_users, 0)
  INTO v_effective_slug, v_max_members, v_max_ministerios, v_max_users
  FROM public.ministries m
  LEFT JOIN public.subscription_plans sp ON sp.id = m.subscription_plan_id
  WHERE m.id = NEW.ministry_id;

  -- Saída antecipada antes de qualquer lock para planos superiores (Starter, Intermediário, Profissional)
  IF v_effective_slug NOT IN ('junior', 'basic', 'basico') THEN
    RETURN NEW;
  END IF;

  PERFORM 1 FROM public.ministries WHERE id = NEW.ministry_id FOR UPDATE;

  IF TG_TABLE_NAME = 'ministry_users' AND v_max_users > 0 THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.ministry_users
    WHERE ministry_id = NEW.ministry_id;

    IF v_current_count >= v_max_users THEN
      RAISE EXCEPTION 'Limite de usuários administrativos do plano atingido (máximo: %).', v_max_users
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF TG_TABLE_NAME = 'members' AND v_max_members > 0 THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.members
    WHERE ministry_id = NEW.ministry_id;

    IF v_current_count >= v_max_members THEN
      RAISE EXCEPTION 'Limite de membros do plano atingido (máximo: %).', v_max_members
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF TG_TABLE_NAME = 'congregacoes' AND v_max_ministerios > 0 THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.congregacoes
    WHERE ministry_id = NEW.ministry_id;

    IF v_current_count >= v_max_ministerios THEN
      RAISE EXCEPTION 'Limite de igrejas do plano atingido (máximo: %).', v_max_ministerios
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
