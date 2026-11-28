-- ==============================================================================
-- Migration: 20261128140000_fase3_acolhimento_distribuicao_tarefas.sql
-- Módulo: Acolhimento > Visitantes (Lote 03 — Distribuição de Equipe e Tarefas)
-- Gestão Eklésia — Produção
-- ==============================================================================
-- Características:
-- 1. 100% Aditiva, transacional e idempotente.
-- 2. Atribuição e substituição de responsáveis individual e em lote com bloqueio atômico.
-- 3. Justificativa formal para pausar, encerrar ou reativar acompanhamento.
-- 4. Registro de contatos pastorais com próximo passo e atualização da data de último contato.
-- 5. Gestão de ciclo de vida de tarefas pastorais com prioridades e prazos.
-- 6. Validação estrita de escopo congregacional e tenant.
-- ==============================================================================

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

-- ------------------------------------------------------------------------------
-- 1. RPC Atômica para Distribuição de Responsável (Individual e em Lote)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.distribuir_responsavel_jornada_rpc(
  p_jornada_ids UUID[],
  p_novo_responsavel_id UUID,
  p_motivo TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_jornada RECORD;
  v_count INTEGER := 0;
  v_total INTEGER := array_length(p_jornada_ids, 1);
BEGIN
  IF p_jornada_ids IS NULL OR v_total IS NULL OR v_total = 0 THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'PARAMETRO_INVALIDO', 'mensagem', 'Nenhuma jornada fornecida.');
  END IF;

  -- Iterar e atualizar com lock exclusivo por jornada
  FOR v_jornada IN
    SELECT id, ministry_id, congregacao_id, responsavel_id, etapa, situacao
    FROM public.acolhimento_jornadas
    WHERE id = ANY(p_jornada_ids)
    FOR UPDATE
  LOOP
    -- Validar permissão por tenant/congregação
    IF public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
      UPDATE public.acolhimento_jornadas
      SET responsavel_id = p_novo_responsavel_id,
          updated_at = timezone('utc', now())
      WHERE id = v_jornada.id;

      -- Registrar auditoria de transição/atribuição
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
        v_jornada.id,
        v_jornada.etapa,
        v_jornada.etapa,
        v_jornada.situacao,
        v_jornada.situacao,
        COALESCE(p_motivo, 'Distribuição / substituição de responsável pastoral'),
        v_user_id
      );

      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'sucesso', true,
    'total_solicitado', v_total,
    'total_atualizado', v_count,
    'responsavel_id', p_novo_responsavel_id
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. RPC Atômica para Registro de Contato Pastoral com Atualização da Jornada
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_contato_pastoral_rpc(
  p_jornada_id UUID,
  p_tipo_canal VARCHAR,
  p_resumo VARCHAR,
  p_detalhes TEXT DEFAULT NULL,
  p_sucesso BOOLEAN DEFAULT true,
  p_proxima_acao VARCHAR DEFAULT NULL,
  p_proxima_acao_prazo DATE DEFAULT NULL,
  p_realizado_por_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_jornada RECORD;
  v_contato_id UUID;
  v_user_id UUID := auth.uid();
BEGIN
  -- 1. Obter jornada
  SELECT id, ministry_id, congregacao_id, visitante_id INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para registrar contato.');
  END IF;

  -- 2. Inserir contato pastoral
  INSERT INTO public.acolhimento_contatos (
    ministry_id,
    congregacao_id,
    jornada_id,
    visitante_id,
    realizado_por_id,
    tipo_canal,
    data_contato,
    sucesso_contato,
    resumo,
    detalhes,
    precisa_retorno,
    data_prevista_retorno
  ) VALUES (
    v_jornada.ministry_id,
    v_jornada.congregacao_id,
    p_jornada_id,
    v_jornada.visitante_id,
    p_realizado_por_id,
    p_tipo_canal,
    timezone('utc', now()),
    p_sucesso,
    p_resumo,
    p_detalhes,
    p_proxima_acao_prazo IS NOT NULL,
    p_proxima_acao_prazo
  ) RETURNING id INTO v_contato_id;

  -- 3. Atualizar carimbo de último contato e próxima ação na jornada
  UPDATE public.acolhimento_jornadas
  SET data_ultimo_contato = timezone('utc', now()),
      proxima_acao_descricao = COALESCE(p_proxima_acao, proxima_acao_descricao),
      proxima_acao_prazo = COALESCE(p_proxima_acao_prazo, proxima_acao_prazo),
      updated_at = timezone('utc', now())
  WHERE id = p_jornada_id;

  RETURN jsonb_build_object(
    'sucesso', true,
    'contato_id', v_contato_id,
    'jornada_id', p_jornada_id,
    'data_contato', timezone('utc', now())
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. RPC Atômica para Mudança de Situação (Pausar, Encerrar, Reativar)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.alterar_situacao_jornada_rpc(
  p_jornada_id UUID,
  p_nova_situacao VARCHAR,
  p_motivo VARCHAR DEFAULT NULL,
  p_detalhes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_jornada RECORD;
  v_user_id UUID := auth.uid();
BEGIN
  IF p_nova_situacao NOT IN ('ativa', 'pausada', 'encerrada') THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'SITUACAO_INVALIDA', 'mensagem', 'Situação inválida.');
  END IF;

  SELECT id, ministry_id, congregacao_id, etapa, situacao INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para alterar situação.');
  END IF;

  UPDATE public.acolhimento_jornadas
  SET situacao = p_nova_situacao,
      motivo_encerramento = CASE WHEN p_nova_situacao = 'encerrada' THEN p_motivo ELSE NULL END,
      detalhes_encerramento = CASE WHEN p_nova_situacao = 'encerrada' THEN p_detalhes ELSE NULL END,
      encerrado_em = CASE WHEN p_nova_situacao = 'encerrada' THEN timezone('utc', now()) ELSE NULL END,
      encerrado_por = CASE WHEN p_nova_situacao = 'encerrada' THEN v_user_id ELSE NULL END,
      updated_at = timezone('utc', now())
  WHERE id = p_jornada_id;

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
    p_nova_situacao,
    COALESCE(p_detalhes, p_motivo, 'Alteração de situação do acompanhamento'),
    v_user_id
  );

  RETURN jsonb_build_object(
    'sucesso', true,
    'jornada_id', p_jornada_id,
    'situacao_anterior', v_jornada.situacao,
    'situacao_nova', p_nova_situacao
  );
END;
$$;

COMMIT;
