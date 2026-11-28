-- =============================================================================
-- Migration: Adequação Comercial do Módulo de Acolhimento por Plano
-- Data: 2026-11-28
-- Descrição: Implementa a matriz comercial DEFINITIVA do Acolhimento:
--   • Junior:   sem Acolhimento (nenhuma flag de tenant pode alterar)
--   • Basic:    Acolhimento I — recepção, cultos, visitantes, QR Code, bot, histórico, Livro Espiritual, relatórios
--               Acolhimento II BLOQUEADO COMERCIALMENTE — irrevogável por flag de tenant
--   • Starter+: Acolhimento II completo — liberado automaticamente por plano
--
-- IMPORTANTE: Esta migration apenas define/atualiza funções helper.
--             Não altera dados existentes, não cria tabelas, não aplica RLS.
--             Segura para executar em produção sem risco de rollback de dados.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. acolhimento_has_basic_plan(p_ministry_id)
--    Verifica se o ministério tem acesso ao Acolhimento I (Basic+).
--    Retorna false para Junior. Retorna true para Basic e superiores.
--    Nenhuma flag de tenant altera este resultado para o plano Junior.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION acolhimento_has_basic_plan(p_ministry_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_slug      TEXT;
  v_plan_name      TEXT;
  v_plan_id        UUID;
BEGIN
  SELECT
    LOWER(COALESCE(sp.slug, m.plan, '')),
    LOWER(COALESCE(sp.name, '')),
    sp.id
  INTO v_plan_slug, v_plan_name, v_plan_id
  FROM ministries m
  LEFT JOIN subscription_plans sp ON sp.id = m.subscription_plan_id
  WHERE m.id = p_ministry_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Junior: bloqueio absoluto — sem Acolhimento por contrato
  IF v_plan_id = 'b958c5c1-24dc-40b2-9b89-6e576055d288'
     OR v_plan_slug LIKE '%junior%'
     OR v_plan_name LIKE '%junior%' THEN
    RETURN FALSE;
  END IF;

  -- Qualquer plano que não seja Junior tem Acolhimento I
  IF v_plan_slug IS NOT NULL AND v_plan_slug <> '' THEN
    RETURN TRUE;
  END IF;

  -- Sem plano identificado: negar por segurança
  RETURN FALSE;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. acolhimento_is_v2_enabled(p_ministry_id) — versão definitiva
--    Regras comerciais IRREVOGÁVEIS:
--      • Junior  → FALSE — sem Acolhimento por contrato
--      • Basic   → FALSE — Acolhimento II bloqueado comercialmente (nenhuma flag muda isso)
--      • Starter+→ TRUE  — liberado automaticamente por plano
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION acolhimento_is_v2_enabled(p_ministry_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_slug      TEXT;
  v_plan_name      TEXT;
  v_plan_id        UUID;
  v_plan_price     NUMERIC;
  v_plan_max_users INTEGER;
BEGIN
  SELECT
    LOWER(COALESCE(sp.slug, m.plan, '')),
    LOWER(COALESCE(sp.name, '')),
    sp.id,
    COALESCE(sp.price_monthly, 0),
    COALESCE(sp.max_users, 0)
  INTO v_plan_slug, v_plan_name, v_plan_id, v_plan_price, v_plan_max_users
  FROM ministries m
  LEFT JOIN subscription_plans sp ON sp.id = m.subscription_plan_id
  WHERE m.id = p_ministry_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- ── BLOQUEIOS COMERCIAIS ABSOLUTOS ──────────────────────────────────────
  -- Junior: sem Acolhimento — irrevogável
  IF v_plan_id = 'b958c5c1-24dc-40b2-9b89-6e576055d288'
     OR v_plan_slug LIKE '%junior%'
     OR v_plan_name LIKE '%junior%' THEN
    RETURN FALSE;
  END IF;

  -- Basic: Acolhimento I apenas — Acolhimento II bloqueado comercialmente
  -- Nenhum campo modulos[], feature_flags ou flag direta pode alterar este resultado.
  IF v_plan_id = '187a57b1-b4cb-4f40-8517-6527df1d10c4'
     OR v_plan_slug = 'basic'
     OR v_plan_slug = 'basico'
     OR v_plan_slug LIKE '%basic%'
     OR v_plan_slug LIKE '%basico%'
     OR v_plan_name LIKE '%básico%'
     OR v_plan_name LIKE '%basico%' THEN
    RETURN FALSE;
  END IF;

  -- ── LIBERAÇÕES POR PLANO ─────────────────────────────────────────────────
  -- Starter e superiores: Acolhimento II liberado automaticamente por plano
  IF v_plan_id = '503104e9-d532-433f-98b5-c7345152e275'  -- Starter (ID oficial)
     OR v_plan_id = '39c12fb2-dd08-4327-9411-f8bf4c0a226d' -- Intermediário (ID oficial)
     OR v_plan_id = '3eed6a7e-f5dc-42e7-a976-de79fd397f3c' -- Profissional (ID oficial)
     OR v_plan_slug LIKE '%starter%'
     OR v_plan_slug LIKE '%intermediar%'
     OR v_plan_slug LIKE '%profissional%'
     OR v_plan_slug LIKE '%professional%'
     OR v_plan_slug LIKE '%expert%'
     OR v_plan_slug LIKE '%enterprise%'
     OR v_plan_max_users >= 3
     OR v_plan_price >= 100 THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. acolhimento_has_permission — atualizado com p_require_v2
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION acolhimento_has_permission(
  p_ministry_id      UUID,
  p_user_id          UUID,
  p_congregacao_id   UUID DEFAULT NULL,
  p_require_v2       BOOLEAN DEFAULT FALSE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nivel TEXT;
BEGIN
  -- 1. Verificação de plano
  IF p_require_v2 THEN
    IF NOT acolhimento_is_v2_enabled(p_ministry_id) THEN
      RETURN FALSE;
    END IF;
  ELSE
    IF NOT acolhimento_has_basic_plan(p_ministry_id) THEN
      RETURN FALSE;
    END IF;
  END IF;

  -- 2. Verificação de acesso do usuário
  SELECT nivel INTO v_nivel
  FROM ministry_users
  WHERE ministry_id = p_ministry_id AND user_id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM ministries WHERE id = p_ministry_id AND user_id = p_user_id) THEN
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  IF v_nivel IN ('administrador', 'suporte', 'presidencia', 'secretaria', 'secretario_geral', 'admin_geral') THEN
    RETURN TRUE;
  END IF;

  IF p_congregacao_id IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1 FROM ministry_users
      WHERE ministry_id = p_ministry_id
        AND user_id = p_user_id
        AND congregacao_id = p_congregacao_id
    );
  END IF;

  RETURN TRUE;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Grants de execução
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION acolhimento_has_basic_plan(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION acolhimento_is_v2_enabled(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION acolhimento_has_permission(UUID, UUID, UUID, BOOLEAN) TO authenticated, service_role;

-- =============================================================================
-- Fim da migration
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. acolhimento_has_basic_plan(p_ministry_id)
--    Verifica se o ministério tem acesso ao Acolhimento I (Basic+).
--    Retorna true para qualquer plano que não seja Junior/sem plano.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION acolhimento_has_basic_plan(p_ministry_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_slug      TEXT;
  v_plan_name      TEXT;
  v_plan_id        UUID;
  v_ministry_modulos TEXT[];
  v_plan_modulos   TEXT[];
BEGIN
  -- Busca informações do plano do ministério
  SELECT
    LOWER(COALESCE(sp.slug, m.plan, '')),
    LOWER(COALESCE(sp.name, '')),
    sp.id,
    m.modulos,
    sp.modulos
  INTO v_plan_slug, v_plan_name, v_plan_id, v_ministry_modulos, v_plan_modulos
  FROM ministries m
  LEFT JOIN subscription_plans sp ON sp.id = m.subscription_plan_id
  WHERE m.id = p_ministry_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Junior: bloqueado por ID, slug ou nome
  IF v_plan_id = 'b958c5c1-24dc-40b2-9b89-6e576055d288'
     OR v_plan_slug LIKE '%junior%'
     OR v_plan_name LIKE '%junior%' THEN
    RETURN FALSE;
  END IF;

  -- Sobrescrita explícita via modulos do ministério ou do plano
  IF v_ministry_modulos IS NOT NULL AND (
    'acolhimento_basico'       = ANY(v_ministry_modulos) OR
    'acolhimento i'            = ANY(v_ministry_modulos) OR
    'acolhimento_jornada_v2'   = ANY(v_ministry_modulos)
  ) THEN
    RETURN TRUE;
  END IF;

  IF v_plan_modulos IS NOT NULL AND (
    'acolhimento_basico'       = ANY(v_plan_modulos) OR
    'acolhimento_jornada_v2'   = ANY(v_plan_modulos)
  ) THEN
    RETURN TRUE;
  END IF;

  -- Qualquer plano identificado que não seja Junior tem Acolhimento I
  IF v_plan_slug IS NOT NULL AND v_plan_slug <> '' THEN
    RETURN TRUE;
  END IF;

  -- Sem plano identificado: negar por segurança
  RETURN FALSE;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. acolhimento_is_v2_enabled(p_ministry_id) — versão revisada
--    Verifica se o ministério tem acesso ao Acolhimento II (Starter+).
--    Regras:
--      • Junior  → FALSE (sem Acolhimento)
--      • Basic   → FALSE por plano; TRUE somente se flag explícita no array modulos
--      • Starter+→ TRUE por plano
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION acolhimento_is_v2_enabled(p_ministry_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_slug      TEXT;
  v_plan_name      TEXT;
  v_plan_id        UUID;
  v_plan_price     NUMERIC;
  v_plan_max_users INTEGER;
  v_ministry_modulos TEXT[];
  v_plan_modulos   TEXT[];
BEGIN
  SELECT
    LOWER(COALESCE(sp.slug, m.plan, '')),
    LOWER(COALESCE(sp.name, '')),
    sp.id,
    COALESCE(sp.price_monthly, 0),
    COALESCE(sp.max_users, 0),
    m.modulos,
    sp.modulos
  INTO v_plan_slug, v_plan_name, v_plan_id, v_plan_price, v_plan_max_users,
       v_ministry_modulos, v_plan_modulos
  FROM ministries m
  LEFT JOIN subscription_plans sp ON sp.id = m.subscription_plan_id
  WHERE m.id = p_ministry_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Junior: sempre bloqueado (sem Acolhimento)
  IF v_plan_id = 'b958c5c1-24dc-40b2-9b89-6e576055d288'
     OR v_plan_slug LIKE '%junior%'
     OR v_plan_name LIKE '%junior%' THEN
    RETURN FALSE;
  END IF;

  -- Sobrescrita explícita por array de modulos do ministério (flag de tenant)
  -- Válida para Basic (exceção pontual) e qualquer plano
  IF v_ministry_modulos IS NOT NULL AND (
    'acolhimento_jornada_v2' = ANY(v_ministry_modulos) OR
    'acolhimento_v2'         = ANY(v_ministry_modulos) OR
    'jornada_acolhimento'    = ANY(v_ministry_modulos) OR
    'acolhimento ii'         = ANY(v_ministry_modulos) OR
    'acolhimento avancado'   = ANY(v_ministry_modulos)
  ) THEN
    RETURN TRUE;
  END IF;

  -- Sobrescrita explícita por array de modulos do plano
  IF v_plan_modulos IS NOT NULL AND (
    'acolhimento_jornada_v2' = ANY(v_plan_modulos)
  ) THEN
    RETURN TRUE;
  END IF;

  -- Basic: bloqueado por plano (apenas flag de tenant acima pode ativar)
  IF v_plan_id = '187a57b1-b4cb-4f40-8517-6527df1d10c4'
     OR v_plan_slug = 'basic'
     OR v_plan_slug = 'basico'
     OR v_plan_slug LIKE '%basic%'
     OR v_plan_slug LIKE '%basico%'
     OR v_plan_name LIKE '%básico%'
     OR v_plan_name LIKE '%basico%' THEN
    RETURN FALSE;
  END IF;

  -- Starter e superiores: liberado por plano
  -- Identificação por slug, ID oficial ou preço
  IF v_plan_id = '503104e9-d532-433f-98b5-c7345152e275'  -- Starter (ID oficial)
     OR v_plan_id = '39c12fb2-dd08-4327-9411-f8bf4c0a226d' -- Intermediário (ID oficial)
     OR v_plan_id = '3eed6a7e-f5dc-42e7-a976-de79fd397f3c' -- Profissional (ID oficial)
     OR v_plan_slug LIKE '%starter%'
     OR v_plan_slug LIKE '%intermediar%'
     OR v_plan_slug LIKE '%profissional%'
     OR v_plan_slug LIKE '%professional%'
     OR v_plan_slug LIKE '%expert%'
     OR v_plan_slug LIKE '%enterprise%'
     OR v_plan_max_users >= 3
     OR v_plan_price >= 100 THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Atualização do helper existente acolhimento_has_permission para
--    distinguir entre Acolhimento I (p_require_v2 = false) e II (p_require_v2 = true)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION acolhimento_has_permission(
  p_ministry_id      UUID,
  p_user_id          UUID,
  p_congregacao_id   UUID DEFAULT NULL,
  p_require_v2       BOOLEAN DEFAULT FALSE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nivel TEXT;
BEGIN
  -- 1. Verificação de plano:
  --    Se requer V2 (Acolhimento II), checar acolhimento_is_v2_enabled
  --    Caso contrário, checar acolhimento_has_basic_plan
  IF p_require_v2 THEN
    IF NOT acolhimento_is_v2_enabled(p_ministry_id) THEN
      RETURN FALSE;
    END IF;
  ELSE
    IF NOT acolhimento_has_basic_plan(p_ministry_id) THEN
      RETURN FALSE;
    END IF;
  END IF;

  -- 2. Verificação de acesso do usuário
  SELECT nivel INTO v_nivel
  FROM ministry_users
  WHERE ministry_id = p_ministry_id AND user_id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    -- Fallback: owner direto
    IF EXISTS (SELECT 1 FROM ministries WHERE id = p_ministry_id AND user_id = p_user_id) THEN
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  -- Administradores e secretaria têm acesso pleno
  IF v_nivel IN ('administrador', 'suporte', 'presidencia', 'secretaria', 'secretario_geral', 'admin_geral') THEN
    RETURN TRUE;
  END IF;

  -- Usuários locais: somente se pertencerem à mesma congregação
  IF p_congregacao_id IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1 FROM ministry_users
      WHERE ministry_id = p_ministry_id
        AND user_id = p_user_id
        AND congregacao_id = p_congregacao_id
    );
  END IF;

  RETURN TRUE;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Grants de execução
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION acolhimento_has_basic_plan(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION acolhimento_is_v2_enabled(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION acolhimento_has_permission(UUID, UUID, UUID, BOOLEAN) TO authenticated, service_role;

-- =============================================================================
-- Fim da migration
-- =============================================================================
