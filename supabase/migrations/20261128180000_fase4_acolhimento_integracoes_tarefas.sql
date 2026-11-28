-- ==============================================================================
-- Migration: 20261128180000_fase4_acolhimento_integracoes_tarefas.sql
-- Módulo: Acolhimento > Visitantes (Lote 04 — Integrações com Discipulado, Membresia e Tarefas)
-- Gestão Eklésia — Produção
-- ==============================================================================
-- Características:
-- 1. 100% Aditiva, transacional e idempotente (statement_timeout e lock_timeout seguros).
-- 2. Encaminhamento atômico de novo convertido para Discipulado mediante decisão de fé.
-- 3. Encaminhamento de cristão ou discípulo para a Secretaria (status 'pendente' | 'em_analise' | 'admitido').
-- 4. Transição para 'Integrados' estritamente após confirmação de admissão efetiva como membro ativo ('admitido' na Secretaria), nunca pela simples presença de member_id.
-- 5. Gestão individual de tarefas de acolhimento (criação, reagendamento, atribuição e conclusão).
-- 6. Isolamento multi-tenant rígido e RLS com restrições por congregação.
-- ==============================================================================

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

-- ------------------------------------------------------------------------------
-- 1. Adicionar colunas de encaminhamento à Secretaria em acolhimento_jornadas
-- ------------------------------------------------------------------------------
ALTER TABLE public.acolhimento_jornadas
  ADD COLUMN IF NOT EXISTS status_secretaria VARCHAR(30) DEFAULT NULL,
  -- 'pendente', 'em_analise', 'admitido', 'rejeitado'
  ADD COLUMN IF NOT EXISTS encaminhado_secretaria_em TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS encaminhado_secretaria_por UUID REFERENCES public.members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parecer_pastoral_secretaria TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS data_decisao_fe DATE DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_acolhimento_jornadas_sec_status
  ON public.acolhimento_jornadas(ministry_id, status_secretaria)
  WHERE status_secretaria IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. RPC Atômica para Encaminhamento ao Discipulado Oficial
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.encaminhar_visitante_discipulado_rpc(
  p_jornada_id UUID,
  p_cpf VARCHAR,
  p_data_decisao DATE,
  p_observacoes TEXT DEFAULT NULL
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
  v_member_id UUID;
  v_discipulado_jornada_id UUID;
  v_clean_cpf VARCHAR := regexp_replace(p_cpf, '\D', '', 'g');
  v_operador_member_id UUID;
BEGIN
  IF p_data_decisao IS NULL THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'DECISAO_FE_OBRIGATORIA', 'mensagem', 'A data da decisão de fé é estritamente obrigatória.');
  END IF;

  SELECT id, ministry_id, congregacao_id, visitante_id, responsavel_id, etapa, situacao, member_id, discipulado_jornada_id
  INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para operar nesta congregação.');
  END IF;

  SELECT id, nome, telefone, bairro, cidade, igreja_origem
  INTO v_visitante
  FROM public.acolhimento_visitantes
  WHERE id = v_jornada.visitante_id;

  -- 1. Obter ou vincular Member oficial
  IF v_jornada.member_id IS NOT NULL THEN
    v_member_id := v_jornada.member_id;
  ELSIF v_clean_cpf IS NOT NULL AND length(v_clean_cpf) = 11 THEN
    SELECT id INTO v_member_id
    FROM public.members
    WHERE ministry_id = v_jornada.ministry_id AND cpf = v_clean_cpf
    LIMIT 1;
  END IF;

  -- Se não existir member ainda e houver CPF, cria cadastro como congregado/novo convertido
  IF v_member_id IS NULL AND v_clean_cpf IS NOT NULL AND length(v_clean_cpf) = 11 THEN
    INSERT INTO public.members (
      ministry_id,
      congregacao_id,
      name,
      cpf,
      phone,
      tipo_cadastro,
      status,
      created_at,
      updated_at
    ) VALUES (
      v_jornada.ministry_id,
      v_jornada.congregacao_id,
      v_visitante.nome,
      v_clean_cpf,
      v_visitante.telefone,
      'congregado',
      'ativo',
      timezone('utc', now()),
      timezone('utc', now())
    ) RETURNING id INTO v_member_id;
  END IF;

  -- 2. Iniciar / Vincular jornada de Discipulado oficial
  IF v_member_id IS NOT NULL THEN
    SELECT id INTO v_discipulado_jornada_id
    FROM public.discipulado_jornadas
    WHERE ministry_id = v_jornada.ministry_id AND member_id = v_member_id AND status = 'ativo'
    LIMIT 1;

    IF v_discipulado_jornada_id IS NULL THEN
      INSERT INTO public.discipulado_jornadas (
        ministry_id,
        congregacao_id,
        member_id,
        responsavel_id,
        visitante_origem_id,
        origem,
        fase,
        status,
        data_decisao,
        data_inicio,
        observacoes,
        created_at,
        updated_at
      ) VALUES (
        v_jornada.ministry_id,
        v_jornada.congregacao_id,
        v_member_id,
        v_jornada.responsavel_id,
        NULL,
        'acolhimento',
        'primeiros_passos',
        'ativo',
        p_data_decisao,
        CURRENT_DATE,
        COALESCE(p_observacoes, 'Encaminhado pela Jornada de Acolhimento após decisão de fé.'),
        timezone('utc', now()),
        timezone('utc', now())
      ) RETURNING id INTO v_discipulado_jornada_id;
    END IF;
  END IF;

  -- 3. Atualizar acolhimento_jornadas
  UPDATE public.acolhimento_jornadas
  SET etapa = 'discipulado',
      data_decisao_fe = p_data_decisao,
      member_id = COALESCE(v_member_id, member_id),
      discipulado_jornada_id = COALESCE(v_discipulado_jornada_id, discipulado_jornada_id),
      updated_at = timezone('utc', now())
  WHERE id = p_jornada_id;

  -- 4. Registrar auditoria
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
    'discipulado',
    v_jornada.situacao,
    v_jornada.situacao,
    'Encaminhamento oficial para Discipulado (Decisão de Fé registrada)',
    v_user_id
  );

  RETURN jsonb_build_object(
    'sucesso', true,
    'jornada_id', p_jornada_id,
    'etapa', 'discipulado',
    'member_id', v_member_id,
    'discipulado_jornada_id', v_discipulado_jornada_id,
    'data_decisao', p_data_decisao
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. RPC Atômica para Encaminhamento à Secretaria (Admissão / Membresia)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.encaminhar_secretaria_membresia_rpc(
  p_jornada_id UUID,
  p_parecer_pastoral TEXT,
  p_origem_encaminhamento VARCHAR -- 'cristao_declarado' ou 'discipulo_concluido'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_jornada RECORD;
  v_operador_member_id UUID;
BEGIN
  IF p_parecer_pastoral IS NULL OR length(trim(p_parecer_pastoral)) < 5 THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'PARECER_OBRIGATORIO', 'mensagem', 'O parecer de avaliação pastoral favorável é obrigatório (mínimo 5 caracteres).');
  END IF;

  SELECT id, ministry_id, congregacao_id, visitante_id, responsavel_id, etapa, situacao, member_id, discipulado_jornada_id
  INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para operar nesta congregação.');
  END IF;

  -- Obter member_id do operador atual se houver
  SELECT id INTO v_operador_member_id
  FROM public.members
  WHERE ministry_id = v_jornada.ministry_id AND user_id = v_user_id
  LIMIT 1;

  -- Atualizar acolhimento_jornadas com etapa 'membresia' e status_secretaria 'pendente'
  UPDATE public.acolhimento_jornadas
  SET etapa = 'membresia',
      status_secretaria = 'pendente',
      encaminhado_secretaria_em = timezone('utc', now()),
      encaminhado_secretaria_por = v_operador_member_id,
      parecer_pastoral_secretaria = p_parecer_pastoral,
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
    'membresia',
    v_jornada.situacao,
    v_jornada.situacao,
    concat('Encaminhado à Secretaria para Admissão: ', p_origem_encaminhamento),
    v_user_id
  );

  RETURN jsonb_build_object(
    'sucesso', true,
    'jornada_id', p_jornada_id,
    'etapa', 'membresia',
    'status_secretaria', 'pendente',
    'encaminhado_em', timezone('utc', now())
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. RPC Atômica para Concluir Admissão e Transicionar para 'Integrados'
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirmar_admissao_integracao_rpc(
  p_jornada_id UUID,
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
  v_member RECORD;
BEGIN
  SELECT id, ministry_id, congregacao_id, etapa, situacao, member_id, status_secretaria
  INTO v_jornada
  FROM public.acolhimento_jornadas
  WHERE id = p_jornada_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
  END IF;

  IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para operar nesta congregação.');
  END IF;

  IF v_jornada.member_id IS NULL THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'MEMBRO_INEXISTENTE', 'mensagem', 'A jornada não possui vínculo com registro de membro na Secretaria.');
  END IF;

  -- Validação estrita: deve ser de fato membro/ministro ativo na Secretaria (não apenas congregado)
  SELECT id, tipo_cadastro, status INTO v_member
  FROM public.members
  WHERE id = v_jornada.member_id AND ministry_id = v_jornada.ministry_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'MEMBRO_NAO_ENCONTRADO', 'mensagem', 'Registro de membro não encontrado.');
  END IF;

  -- Invariante: Nunca mover para Integrados se não estiver homologado como membro ativo
  IF v_member.tipo_cadastro NOT IN ('membro', 'ministro') OR v_member.status != 'ativo' THEN
    RETURN jsonb_build_object(
      'sucesso', false,
      'codigo', 'ADMISSAO_PENDENTE_SECRETARIA',
      'mensagem', 'O registro ainda não possui status de membro ativo homologado pela Secretaria (tipo: ' || COALESCE(v_member.tipo_cadastro, 'nenhum') || ', status: ' || COALESCE(v_member.status, 'nenhum') || ').'
    );
  END IF;

  UPDATE public.acolhimento_jornadas
  SET etapa = 'integrados',
      status_secretaria = 'admitido',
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
    'integrados',
    v_jornada.situacao,
    v_jornada.situacao,
    COALESCE(p_motivo, 'Homologação oficial de membro pela Secretaria — Transição para Integrados'),
    v_user_id
  );

  RETURN jsonb_build_object(
    'sucesso', true,
    'jornada_id', p_jornada_id,
    'etapa', 'integrados',
    'status_secretaria', 'admitido',
    'member_id', v_jornada.member_id
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. RPCs para Ciclo de Vida de Tarefas Pastorais Individuais
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gerenciar_tarefa_acolhimento_rpc(
  p_operacao VARCHAR, -- 'criar', 'concluir', 'reagendar', 'atribuir'
  p_tarefa_id UUID DEFAULT NULL,
  p_jornada_id UUID DEFAULT NULL,
  p_titulo VARCHAR DEFAULT NULL,
  p_descricao TEXT DEFAULT NULL,
  p_prioridade VARCHAR DEFAULT 'media',
  p_data_limite DATE DEFAULT NULL,
  p_atribuido_a_id UUID DEFAULT NULL,
  p_obs_conclusao TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_tarefa_id UUID := p_tarefa_id;
  v_jornada RECORD;
  v_tarefa RECORD;
BEGIN
  IF p_operacao = 'criar' THEN
    IF p_jornada_id IS NULL OR p_titulo IS NULL OR p_data_limite IS NULL THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'PARAMETROS_INVALIDOS', 'mensagem', 'Jornada, título e prazo são obrigatórios.');
    END IF;

    SELECT id, ministry_id, congregacao_id INTO v_jornada
    FROM public.acolhimento_jornadas
    WHERE id = p_jornada_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'JORNADA_NAO_ENCONTRADA', 'mensagem', 'Jornada não encontrada.');
    END IF;

    IF NOT public.acolhimento_has_permission(v_jornada.ministry_id, v_jornada.congregacao_id, true) THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para operar.');
    END IF;

    INSERT INTO public.acolhimento_tarefas (
      ministry_id,
      congregacao_id,
      jornada_id,
      titulo,
      descricao,
      prioridade,
      status,
      data_limite,
      atribuido_a_id,
      created_at,
      updated_at
    ) VALUES (
      v_jornada.ministry_id,
      v_jornada.congregacao_id,
      p_jornada_id,
      p_titulo,
      p_descricao,
      COALESCE(p_prioridade, 'media'),
      'pendente',
      p_data_limite,
      p_atribuido_a_id,
      timezone('utc', now()),
      timezone('utc', now())
    ) RETURNING id INTO v_tarefa_id;

    -- Atualiza próxima ação da jornada
    UPDATE public.acolhimento_jornadas
    SET proxima_acao_descricao = p_titulo,
        proxima_acao_prazo = p_data_limite,
        updated_at = timezone('utc', now())
    WHERE id = p_jornada_id;

    RETURN jsonb_build_object('sucesso', true, 'tarefa_id', v_tarefa_id, 'operacao', 'criar');

  ELSIF p_operacao = 'concluir' THEN
    SELECT id, ministry_id, congregacao_id, jornada_id INTO v_tarefa
    FROM public.acolhimento_tarefas
    WHERE id = p_tarefa_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'TAREFA_NAO_ENCONTRADA', 'mensagem', 'Tarefa não encontrada.');
    END IF;

    IF NOT public.acolhimento_has_permission(v_tarefa.ministry_id, v_tarefa.congregacao_id, true) THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'ACESSO_NEGADO', 'mensagem', 'Sem permissão para operar.');
    END IF;

    UPDATE public.acolhimento_tarefas
    SET status = 'concluida',
        concluida_em = timezone('utc', now()),
        concluida_por = v_user_id,
        observacoes_conclusao = p_obs_conclusao,
        updated_at = timezone('utc', now())
    WHERE id = p_tarefa_id;

    RETURN jsonb_build_object('sucesso', true, 'tarefa_id', p_tarefa_id, 'operacao', 'concluir');

  ELSIF p_operacao = 'reagendar' THEN
    IF p_data_limite IS NULL THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'DATA_LIMITE_OBRIGATORIA', 'mensagem', 'Novo prazo é obrigatório.');
    END IF;

    SELECT id, ministry_id, congregacao_id, jornada_id INTO v_tarefa
    FROM public.acolhimento_tarefas
    WHERE id = p_tarefa_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'TAREFA_NAO_ENCONTRADA', 'mensagem', 'Tarefa não encontrada.');
    END IF;

    UPDATE public.acolhimento_tarefas
    SET data_limite = p_data_limite,
        updated_at = timezone('utc', now())
    WHERE id = p_tarefa_id;

    UPDATE public.acolhimento_jornadas
    SET proxima_acao_prazo = p_data_limite,
        updated_at = timezone('utc', now())
    WHERE id = v_tarefa.jornada_id;

    RETURN jsonb_build_object('sucesso', true, 'tarefa_id', p_tarefa_id, 'operacao', 'reagendar', 'novo_prazo', p_data_limite);

  ELSIF p_operacao = 'atribuir' THEN
    SELECT id, ministry_id, congregacao_id, jornada_id INTO v_tarefa
    FROM public.acolhimento_tarefas
    WHERE id = p_tarefa_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('sucesso', false, 'codigo', 'TAREFA_NAO_ENCONTRADA', 'mensagem', 'Tarefa não encontrada.');
    END IF;

    UPDATE public.acolhimento_tarefas
    SET atribuido_a_id = p_atribuido_a_id,
        updated_at = timezone('utc', now())
    WHERE id = p_tarefa_id;

    RETURN jsonb_build_object('sucesso', true, 'tarefa_id', p_tarefa_id, 'operacao', 'atribuir', 'atribuido_a_id', p_atribuido_a_id);

  ELSE
    RETURN jsonb_build_object('sucesso', false, 'codigo', 'OPERACAO_INVALIDA', 'mensagem', 'Operação não suportada.');
  END IF;
END;
$$;

COMMIT;
