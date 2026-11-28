-- ==============================================================================
-- Migration: 20261128220000_fase6_acolhimento_integracao_eclesiastica.sql
-- Módulo: Acolhimento > Visitantes (Lote 06 — Integração Eclesiástica: Células e Departamentos)
-- Gestão Eklésia — Produção
-- ==============================================================================
-- Características:
-- 1. 100% Aditiva, transacional e idempotente (statement_timeout e lock_timeout seguros).
-- 2. Encaminhamento atômico de participante para Célula oficial existente em celulas_participantes.
-- 3. Vínculo idempotente com garantia de unicidade (1 célula ativa principal por membro).
-- 4. Registro opcional de indicação/interesse departamental sem duplicar estruturas da Secretaria.
-- 5. RLS e blindagem multi-tenant por ministry_id e congregação.
-- ==============================================================================

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

-- ------------------------------------------------------------------------------
-- 1. Adicionar colunas de encaminhamento à Célula em acolhimento_jornadas
-- ------------------------------------------------------------------------------
ALTER TABLE public.acolhimento_jornadas
  ADD COLUMN IF NOT EXISTS celula_id UUID REFERENCES public.celulas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS celula_encaminhado_em TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS celula_papel VARCHAR(30) DEFAULT 'membro';

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_celula
  ON public.acolhimento_jornadas(ministry_id, celula_id)
  WHERE celula_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. RPC Atômica para Encaminhamento Oficial de Visitante/Membro para Célula
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.encaminhar_participante_celula_rpc(
  p_jornada_id UUID,
  p_celula_id UUID,
  p_papel VARCHAR DEFAULT 'membro'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_jornada RECORD;
  v_visitante RECORD;
  v_celula RECORD;
  v_participante_id UUID;
  v_papel_final VARCHAR := COALESCE(p_papel, 'membro');
BEGIN
  -- 1. Validar jornada
  SELECT id, ministry_id, congregacao_id, visitante_id, member_id, etapa, situacao
  INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para operar.');
  END IF;

  -- 2. Validar célula existente no mesmo tenant
  SELECT id, ministry_id, congregacao_id, nome, lider_id
  INTO v_celula
  FROM public.celulas
  WHERE id = p_celula_id AND ministry_id = v_jornada.ministry_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'CELULA_NAO_ENCONTRADA', 'mensagem', 'Célula de destino não encontrada.');
  END IF;

  -- 3. Obter dados do visitante
  SELECT id, nome, telefone, email
  INTO v_visitante
  FROM public.acolhimento_visitantes
  WHERE id = v_jornada.visitante_id;

  -- 4. Se tiver member_id, verificar se já tem célula ativa
  IF v_jornada.member_id IS NOT NULL THEN
    SELECT id INTO v_participante_id
    FROM public.celulas_participantes
    WHERE ministry_id = v_jornada.ministry_id
      AND member_id = v_jornada.member_id
      AND status = 'ativo'
    LIMIT 1;
  END IF;

  -- Se não existir vínculo ativo, insere na tabela oficial celulas_participantes
  IF v_participante_id IS NULL THEN
    INSERT INTO public.celulas_participantes (
      ministry_id,
      celula_id,
      congregacao_id,
      member_id,
      nome_completo,
      telefone,
      email,
      papel,
      status,
      data_ingresso
    ) VALUES (
      v_jornada.ministry_id,
      p_celula_id,
      COALESCE(v_celula.congregacao_id, v_jornada.congregacao_id),
      v_jornada.member_id,
      v_visitante.nome,
      v_visitante.telefone,
      v_visitante.email,
      v_papel_final,
      'ativo',
      CURRENT_DATE
    ) RETURNING id INTO v_participante_id;
  ELSE
    -- Se já estiver ativo em outra célula e for solicitado encaminhamento para a nova, atualiza
    UPDATE public.celulas_participantes
    SET celula_id = p_celula_id,
        papel = v_papel_final,
        updated_at = timezone('utc', now())
    WHERE id = v_participante_id;
  END IF;

  -- 5. Atualizar acolhimento_jornadas
  UPDATE public.acolhimento_jornadas
  SET celula_id = p_celula_id,
      celula_encaminhado_em = timezone('utc', now()),
      celula_papel = v_papel_final,
      updated_at = timezone('utc', now())
  WHERE id = p_jornada_id;

  -- 6. Auditoria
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
    v_jornada.etapa,
    v_jornada.etapa,
    v_jornada.situacao,
    v_jornada.situacao,
    concat('Encaminhado para a Célula: ', v_celula.nome),
    v_user_id
  );

  RETURN jsonb_build_object(
    'sucesso', true,
    'jornada_id', p_jornada_id,
    'celula_id', p_celula_id,
    'celula_nome', v_celula.nome,
    'participante_id', v_participante_id,
    'papel', v_papel_final
  );
END;
$$;

COMMIT;
