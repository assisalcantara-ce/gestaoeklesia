-- ==============================================================================
-- Migration: 20261128100000_fase1_acolhimento_jornada_contatos.sql
-- Módulo: Acolhimento > Visitantes (Lote 01 — Fundação da Jornada & Tarefas)
-- Gestão Eklésia — Produção
-- ==============================================================================
-- Regras e Invariantes:
-- 1. Transacional e idempotente (CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS).
-- 2. Identidade persistente por UUID e ministry_id (multi-tenant estrito).
-- 3. Não polui a tabela culto_visitantes com campos de acompanhamento.
-- 4. Constraint de unicidade parcial: exatamente 1 jornada ATIVA por pessoa/tenant.
-- 5. Etapas: novo_visitante, relacionamento, integracao, discipulado, membresia, integrados.
-- 6. Situações: ativa, pausada, encerrada.
-- 7. Contatos pastorais, tarefas, prazos, consentimento e preferências de canal.
-- 8. Histórico auditável e transição validada via RPC atômica SECURITY DEFINER.
-- 9. Políticas de RLS estritas com isolamento multi-tenant e escopo congregacional.
-- ==============================================================================

BEGIN;

-- 1. Timeouts de sessão defensivos para DDL seguro
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

-- ------------------------------------------------------------------------------
-- 2. Tabela Perene de Visitantes do Ministério (Identidade Persistente por UUID)
-- ------------------------------------------------------------------------------
-- Centraliza a identidade do visitante independente de visitas a cultos múltiplos.
CREATE TABLE IF NOT EXISTS public.acolhimento_visitantes (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id               UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  congregacao_origem_id     UUID REFERENCES public.congregacoes(id) ON DELETE SET NULL,
  
  -- Dados de identificação do visitante
  nome                      VARCHAR(255) NOT NULL,
  telefone                  VARCHAR(30),
  telefone_normalizado      VARCHAR(20),
  email                     VARCHAR(255),
  bairro                    VARCHAR(100),
  cidade                    VARCHAR(100),
  igreja_origem             VARCHAR(255),
  is_cristao_declarado      BOOLEAN NOT NULL DEFAULT false,
  
  -- Preferências de contato e consentimento LGPD
  canal_preferencial        VARCHAR(30) NOT NULL DEFAULT 'whatsapp' CHECK (canal_preferencial IN ('whatsapp', 'ligacao', 'presencial', 'email', 'indiferente')),
  horario_preferencial      VARCHAR(50),
  consentimento_lgpd        BOOLEAN NOT NULL DEFAULT true,
  data_consentimento        TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  
  -- Vínculos canônicos opcionais
  member_id                 UUID REFERENCES public.members(id) ON DELETE SET NULL,
  
  observacoes               TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_acolhimento_visitantes_tenant
  ON public.acolhimento_visitantes(ministry_id, congregacao_origem_id);

CREATE INDEX IF NOT EXISTS idx_acolhimento_visitantes_tel_norm
  ON public.acolhimento_visitantes(ministry_id, telefone_normalizado);

CREATE INDEX IF NOT EXISTS idx_acolhimento_visitantes_member
  ON public.acolhimento_visitantes(member_id)
  WHERE member_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 3. Tabela Principal de Jornada de Integração (acolhimento_jornadas)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acolhimento_jornadas (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id               UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  congregacao_id            UUID REFERENCES public.congregacoes(id) ON DELETE SET NULL,
  
  -- Identidade do visitante acolhido
  visitante_id              UUID NOT NULL REFERENCES public.acolhimento_visitantes(id) ON DELETE CASCADE,
  
  -- Primeiro culto/registro de origem que gerou o acolhimento (rastreabilidade opcional)
  culto_visitante_origem_id UUID REFERENCES public.culto_visitantes(id) ON DELETE SET NULL,
  
  -- Responsável pastoral / anfitrião designado
  responsavel_id            UUID REFERENCES public.members(id) ON DELETE SET NULL,
  
  -- Etapa no funil de acolhimento
  etapa                     VARCHAR(30) NOT NULL DEFAULT 'novo_visitante'
    CHECK (etapa IN ('novo_visitante', 'relacionamento', 'integracao', 'discipulado', 'membresia', 'integrados')),
  
  -- Situação do ciclo de vida da jornada
  situacao                  VARCHAR(20) NOT NULL DEFAULT 'ativa'
    CHECK (situacao IN ('ativa', 'pausada', 'encerrada')),
  
  -- Vínculo direto com jornada de Discipulado de 26 lições existente
  discipulado_jornada_id    UUID REFERENCES public.discipulado_jornadas(id) ON DELETE SET NULL,
  
  -- Vínculo com cadastro oficial de Membro da Secretaria
  member_id                 UUID REFERENCES public.members(id) ON DELETE SET NULL,
  
  -- Rastreamento de ações pastorais
  data_inicio               DATE NOT NULL DEFAULT CURRENT_DATE,
  data_ultimo_contato       TIMESTAMPTZ,
  proxima_acao_descricao    VARCHAR(255),
  proxima_acao_prazo        DATE,
  
  -- Encerramento e Auditoria
  motivo_encerramento       VARCHAR(50)
    CHECK (motivo_encerramento IS NULL OR motivo_encerramento IN (
      'integracao_concluida', 'mudanca_cidade', 'opcao_outra_igreja', 'desistencia', 'desconhecido', 'outro'
    )),
  detalhes_encerramento     TEXT,
  encerrado_em              TIMESTAMPTZ,
  encerrado_por             UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  observacoes               TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Invariante Mandatória: Exatamente 1 jornada ATIVA por visitante/tenant
CREATE UNIQUE INDEX IF NOT EXISTS uq_acolhimento_jornada_ativa_por_visitante
  ON public.acolhimento_jornadas(ministry_id, visitante_id)
  WHERE situacao = 'ativa';

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_tenant_etapa
  ON public.acolhimento_jornadas(ministry_id, etapa, situacao);

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_congregacao
  ON public.acolhimento_jornadas(ministry_id, congregacao_id);

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_responsavel
  ON public.acolhimento_jornadas(responsavel_id)
  WHERE responsavel_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_discipulado
  ON public.acolhimento_jornadas(discipulado_jornada_id)
  WHERE discipulado_jornada_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_prazo
  ON public.acolhimento_jornadas(ministry_id, proxima_acao_prazo)
  WHERE situacao = 'ativa' AND proxima_acao_prazo IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 4. Tabela de Histórico Auditável de Transições da Jornada
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acolhimento_jornada_historico (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id               UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  jornada_id                UUID NOT NULL REFERENCES public.acolhimento_jornadas(id) ON DELETE CASCADE,
  
  etapa_anterior            VARCHAR(30),
  etapa_nova                VARCHAR(30) NOT NULL,
  situacao_anterior         VARCHAR(20),
  situacao_nova             VARCHAR(20) NOT NULL,
  
  motivo_mudanca            TEXT,
  alterado_por              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornada_hist_jornada
  ON public.acolhimento_jornada_historico(jornada_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. Tabela de Contatos Pastorais e Interações (acolhimento_contatos)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acolhimento_contatos (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id               UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  congregacao_id            UUID REFERENCES public.congregacoes(id) ON DELETE SET NULL,
  jornada_id                UUID NOT NULL REFERENCES public.acolhimento_jornadas(id) ON DELETE CASCADE,
  visitante_id              UUID NOT NULL REFERENCES public.acolhimento_visitantes(id) ON DELETE CASCADE,
  
  realizado_por_id          UUID REFERENCES public.members(id) ON DELETE SET NULL,
  
  tipo_canal                VARCHAR(30) NOT NULL DEFAULT 'whatsapp'
    CHECK (tipo_canal IN ('whatsapp', 'ligacao', 'visita_presencial', 'visita_culto', 'mensagem_sms', 'email', 'outro')),
  
  data_contato              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  sucesso_contato           BOOLEAN NOT NULL DEFAULT true,
  resumo                    VARCHAR(255) NOT NULL,
  detalhes                  TEXT,
  
  -- Agendamento de retorno pastoral
  precisa_retorno           BOOLEAN NOT NULL DEFAULT false,
  data_prevista_retorno     DATE,
  
  created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_acolhimento_contatos_jornada
  ON public.acolhimento_contatos(jornada_id, data_contato DESC);

CREATE INDEX IF NOT EXISTS idx_acolhimento_contatos_visitante
  ON public.acolhimento_contatos(visitante_id);

-- ------------------------------------------------------------------------------
-- 6. Tabela de Tarefas e Ações Pastorais com Prazo (acolhimento_tarefas)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acolhimento_tarefas (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id               UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  congregacao_id            UUID REFERENCES public.congregacoes(id) ON DELETE SET NULL,
  jornada_id                UUID NOT NULL REFERENCES public.acolhimento_jornadas(id) ON DELETE CASCADE,
  
  titulo                    VARCHAR(255) NOT NULL,
  descricao                 TEXT,
  atribuido_a_id            UUID REFERENCES public.members(id) ON DELETE SET NULL,
  
  prioridade                VARCHAR(20) NOT NULL DEFAULT 'media'
    CHECK (prioridade IN ('baixa', 'media', 'alta', 'urgente')),
  
  status                    VARCHAR(20) NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'em_andamento', 'concluida', 'cancelada')),
  
  data_limite               DATE NOT NULL,
  concluida_em              TIMESTAMPTZ,
  concluida_por             UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  observacoes_conclusao     TEXT,
  
  created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_acolhimento_tarefas_jornada
  ON public.acolhimento_tarefas(jornada_id, status);

CREATE INDEX IF NOT EXISTS idx_acolhimento_tarefas_prazo
  ON public.acolhimento_tarefas(ministry_id, data_limite)
  WHERE status IN ('pendente', 'em_andamento');

-- ------------------------------------------------------------------------------
-- 7. Funções de RLS e Segurança
-- ------------------------------------------------------------------------------
ALTER TABLE public.acolhimento_visitantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acolhimento_jornadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acolhimento_jornada_historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acolhimento_contatos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acolhimento_tarefas ENABLE ROW LEVEL SECURITY;

-- Helper RLS para verificar se o tenant possui a Feature Flag acolhimento_jornada_v2 ativa
-- Consulta tolerante a schema dinâmico via row_to_json sem exigir coluna rígida
CREATE OR REPLACE FUNCTION public.acolhimento_is_v2_enabled(p_ministry_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ministry JSONB;
BEGIN
  SELECT row_to_json(m)::jsonb INTO v_ministry
  FROM public.ministries m
  WHERE m.id = p_ministry_id;

  IF v_ministry IS NULL THEN
    RETURN false;
  END IF;

  -- Se houver feature_flags no jsonb de ministries
  IF v_ministry ? 'feature_flags' THEN
    IF jsonb_typeof(v_ministry->'feature_flags') = 'array' AND (v_ministry->'feature_flags') ? 'acolhimento_jornada_v2' THEN
      RETURN true;
    ELSIF jsonb_typeof(v_ministry->'feature_flags') = 'object' AND (v_ministry->'feature_flags'->>'acolhimento_jornada_v2')::boolean IS TRUE THEN
      RETURN true;
    END IF;
  END IF;

  IF (v_ministry->>'acolhimento_jornada_v2')::boolean IS TRUE THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- Helper RLS de leitura/escrita para Acolhimento
CREATE OR REPLACE FUNCTION public.acolhimento_has_permission(p_ministry_id UUID, p_congregacao_id UUID, p_is_write BOOLEAN DEFAULT false)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.ministries m
    WHERE m.id = p_ministry_id AND m.user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.ministry_users mu
    WHERE mu.user_id = auth.uid()
      AND mu.ministry_id = p_ministry_id
      AND COALESCE(mu.is_active, true) = true
      AND (
        -- Perfil geral tem acesso a todas as congregações
        mu.congregacao_id IS NULL
        -- Ou perfil local restrito à sua congregação
        OR p_congregacao_id IS NULL
        OR mu.congregacao_id = p_congregacao_id
      )
  );
$$;

-- Políticas acolhimento_visitantes
DROP POLICY IF EXISTS "acolhimento_visitantes_select" ON public.acolhimento_visitantes;
CREATE POLICY "acolhimento_visitantes_select" ON public.acolhimento_visitantes
  FOR SELECT TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_origem_id, false));

DROP POLICY IF EXISTS "acolhimento_visitantes_insert" ON public.acolhimento_visitantes;
CREATE POLICY "acolhimento_visitantes_insert" ON public.acolhimento_visitantes
  FOR INSERT TO authenticated
  WITH CHECK (public.acolhimento_has_permission(ministry_id, congregacao_origem_id, true));

DROP POLICY IF EXISTS "acolhimento_visitantes_update" ON public.acolhimento_visitantes;
CREATE POLICY "acolhimento_visitantes_update" ON public.acolhimento_visitantes
  FOR UPDATE TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_origem_id, true))
  WITH CHECK (public.acolhimento_has_permission(ministry_id, congregacao_origem_id, true));

-- Políticas acolhimento_jornadas
DROP POLICY IF EXISTS "acolhimento_jornadas_select" ON public.acolhimento_jornadas;
CREATE POLICY "acolhimento_jornadas_select" ON public.acolhimento_jornadas
  FOR SELECT TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_id, false));

DROP POLICY IF EXISTS "acolhimento_jornadas_insert" ON public.acolhimento_jornadas;
CREATE POLICY "acolhimento_jornadas_insert" ON public.acolhimento_jornadas
  FOR INSERT TO authenticated
  WITH CHECK (public.acolhimento_has_permission(ministry_id, congregacao_id, true));

DROP POLICY IF EXISTS "acolhimento_jornadas_update" ON public.acolhimento_jornadas;
CREATE POLICY "acolhimento_jornadas_update" ON public.acolhimento_jornadas
  FOR UPDATE TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_id, true))
  WITH CHECK (public.acolhimento_has_permission(ministry_id, congregacao_id, true));

-- Políticas acolhimento_jornada_historico
DROP POLICY IF EXISTS "acolhimento_jornada_hist_select" ON public.acolhimento_jornada_historico;
CREATE POLICY "acolhimento_jornada_hist_select" ON public.acolhimento_jornada_historico
  FOR SELECT TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, NULL, false));

DROP POLICY IF EXISTS "acolhimento_jornada_hist_insert" ON public.acolhimento_jornada_historico;
CREATE POLICY "acolhimento_jornada_hist_insert" ON public.acolhimento_jornada_historico
  FOR INSERT TO authenticated
  WITH CHECK (public.acolhimento_has_permission(ministry_id, NULL, true));

-- Políticas acolhimento_contatos
DROP POLICY IF EXISTS "acolhimento_contatos_select" ON public.acolhimento_contatos;
CREATE POLICY "acolhimento_contatos_select" ON public.acolhimento_contatos
  FOR SELECT TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_id, false));

DROP POLICY IF EXISTS "acolhimento_contatos_insert" ON public.acolhimento_contatos;
CREATE POLICY "acolhimento_contatos_insert" ON public.acolhimento_contatos
  FOR INSERT TO authenticated
  WITH CHECK (public.acolhimento_has_permission(ministry_id, congregacao_id, true));

-- Políticas acolhimento_tarefas
DROP POLICY IF EXISTS "acolhimento_tarefas_select" ON public.acolhimento_tarefas;
CREATE POLICY "acolhimento_tarefas_select" ON public.acolhimento_tarefas
  FOR SELECT TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_id, false));

DROP POLICY IF EXISTS "acolhimento_tarefas_all" ON public.acolhimento_tarefas;
CREATE POLICY "acolhimento_tarefas_all" ON public.acolhimento_tarefas
  FOR ALL TO authenticated
  USING (public.acolhimento_has_permission(ministry_id, congregacao_id, true))
  WITH CHECK (public.acolhimento_has_permission(ministry_id, congregacao_id, true));

-- ------------------------------------------------------------------------------
-- 8. RPC Atômica de Transição de Etapa com Bloqueio Pessimista (Anti-Concorrência)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transicionar_etapa_jornada_rpc(
  p_jornada_id UUID,
  p_nova_etapa VARCHAR,
  p_nova_situacao VARCHAR DEFAULT NULL,
  p_motivo TEXT DEFAULT NULL,
  p_proxima_acao VARCHAR DEFAULT NULL,
  p_prazo_proxima_acao DATE DEFAULT NULL,
  p_novo_responsavel_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_jornada RECORD;
  v_user_id UUID := auth.uid();
  v_etapa_anterior VARCHAR;
  v_situacao_anterior VARCHAR;
  v_situacao_final VARCHAR;
BEGIN
  -- 1. Obter jornada com lock exclusivo
  SELECT * INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  -- 2. Validar permissão
  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Permissão insuficiente para alterar a jornada.');
  END IF;

  v_etapa_anterior := v_jornada.etapa;
  v_situacao_anterior := v_jornada.situacao;
  v_situacao_final := COALESCE(p_nova_situacao, v_jornada.situacao);

  -- 3. Regra de Negócio: Integrados só pode ser alcançada se houver vínculo com membro admitido
  IF p_nova_etapa = 'integrados' AND v_jornada.member_id IS NULL THEN
    RETURN jsonb_build_object(
      'sucesso', false,
      'codigo', 'INTEGRACAO_SEM_MEMBRESIA',
      'mensagem', 'Não é permitido avançar para "Integrados" sem admissão prévia oficial de membresia na Secretaria.'
    );
  END IF;

  -- 4. Atualizar registro da jornada
  UPDATE public.acolhimento_jornadas
  SET etapa = p_nova_etapa,
      situacao = v_situacao_final,
      responsavel_id = COALESCE(p_novo_responsavel_id, responsavel_id),
      proxima_acao_descricao = COALESCE(p_proxima_acao, proxima_acao_descricao),
      proxima_acao_prazo = COALESCE(p_prazo_proxima_acao, proxima_acao_prazo),
      encerrado_em = CASE WHEN v_situacao_final = 'encerrada' THEN timezone('utc', now()) ELSE NULL END,
      encerrado_por = CASE WHEN v_situacao_final = 'encerrada' THEN v_user_id ELSE NULL END,
      updated_at = timezone('utc', now())
  WHERE id = p_jornada_id;

  -- 5. Registrar histórico auditável
  INSERT INTO public.acolhimento_jornada_historico (
    ministry_id,
    jornada_id,
    etapa_anterior,
    etapa_nova,
    situacao_anterior,
    situacao_nova,
    motivo_mudanca,
    alterado_por
  ) VALUES (
    v_jornada.ministry_id,
    p_jornada_id,
    v_etapa_anterior,
    p_nova_etapa,
    v_situacao_anterior,
    v_situacao_final,
    p_motivo,
    v_user_id
  );

  RETURN jsonb_build_object(
    'sucesso', true,
    'jornada_id', p_jornada_id,
    'etapa_anterior', v_etapa_anterior,
    'etapa_nova', p_nova_etapa,
    'situacao', v_situacao_final
  );
END;
$$;

COMMIT;
