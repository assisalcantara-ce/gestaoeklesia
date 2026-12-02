-- Lote 04/06: Proteção atômica de limites comerciais EXCLUSIVA para o plano Junior
-- Alinhada ao schema real de produção (ministry_users, members, congregacoes).
-- Arquivo preparado localmente para homologação. NÃO aplicado em produção.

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

  -- Prioriza subscription_plan_id; usa ministries.plan apenas como fallback quando sp.slug for nulo
  SELECT
    COALESCE(NULLIF(LOWER(TRIM(sp.slug)), ''), LOWER(TRIM(COALESCE(m.plan, '')))),
    COALESCE(sp.max_members, 0),
    COALESCE(sp.max_ministerios, 0),
    COALESCE(sp.max_users, 0)
  INTO v_effective_slug, v_max_members, v_max_ministerios, v_max_users
  FROM public.ministries m
  LEFT JOIN public.subscription_plans sp ON sp.id = m.subscription_plan_id
  WHERE m.id = NEW.ministry_id;

  -- Saída antecipada antes de qualquer lock para os demais planos (preserva upgrades)
  IF v_effective_slug <> 'junior' THEN
    RETURN NEW;
  END IF;

  -- Lock na linha do ministério para garantir atomicidade em cadastros/importações concorrentes
  PERFORM 1 FROM public.ministries WHERE id = NEW.ministry_id FOR UPDATE;

  IF TG_TABLE_NAME = 'ministry_users' AND v_max_users > 0 THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.ministry_users
    WHERE ministry_id = NEW.ministry_id;

    IF v_current_count >= v_max_users THEN
      RAISE EXCEPTION 'Limite de usuários administrativos do plano Junior atingido (máximo: %).', v_max_users
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF TG_TABLE_NAME = 'members' AND v_max_members > 0 THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.members
    WHERE ministry_id = NEW.ministry_id;

    IF v_current_count >= v_max_members THEN
      RAISE EXCEPTION 'Limite de membros do plano Junior atingido (máximo: %).', v_max_members
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF TG_TABLE_NAME = 'congregacoes' AND v_max_ministerios > 0 THEN
    SELECT COUNT(*) INTO v_current_count
    FROM public.congregacoes
    WHERE ministry_id = NEW.ministry_id;

    IF v_current_count >= v_max_ministerios THEN
      RAISE EXCEPTION 'Limite de igrejas do plano Junior atingido (máximo: %).', v_max_ministerios
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_users ON public.ministry_users;
CREATE TRIGGER trg_enforce_max_users
  BEFORE INSERT ON public.ministry_users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_limits_on_insert();

DROP TRIGGER IF EXISTS trg_enforce_max_members ON public.members;
CREATE TRIGGER trg_enforce_max_members
  BEFORE INSERT ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_limits_on_insert();

DROP TRIGGER IF EXISTS trg_enforce_max_ministerios ON public.congregacoes;
CREATE TRIGGER trg_enforce_max_ministerios
  BEFORE INSERT ON public.congregacoes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_limits_on_insert();
