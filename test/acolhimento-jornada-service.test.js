import test from 'node:test';
import assert from 'node:assert/strict';

// Implementação direta isolada para validação das regras de negócio do Lote 01, 02, 03 e 04
function validarTransicao(jornada, etapaDestino, contexto) {
  const etapaAtual = jornada.etapa;

  if (etapaAtual === etapaDestino) {
    return { permitido: true };
  }

  if (etapaDestino === 'integrados') {
    // Lote 04: Não basta apenas ter member_id; deve ter status de admissão formal na Secretaria
    const isAdmitidoSecretaria =
      contexto?.membroAdmitidoSecretaria === true ||
      jornada?.status_secretaria === 'admitido' ||
      contexto?.statusSecretaria === 'admitido';

    if (!isAdmitidoSecretaria) {
      return {
        permitido: false,
        codigo: 'INTEGRACAO_SEM_MEMBRO_ADMITIDO',
        motivo: 'A etapa "Integrados" exige confirmação de admissão efetiva como membro ativo pela Secretaria, e não apenas o cadastro preliminar.',
        acaoRecomendada: 'encaminhar_secretaria',
      };
    }
    return { permitido: true };
  }

  if (etapaDestino === 'membresia') {
    if (etapaAtual === 'discipulado') {
      return { permitido: true };
    }
    const podeIrMembresiaDireta =
      contexto?.isCristaoDeclarado === true && contexto?.aprovacaoPastoralSecretaria === true;

    if (!podeIrMembresiaDireta) {
      return {
        permitido: false,
        codigo: 'MEMBRESIA_EXIGE_AVALIACAO_PASTORAL',
        motivo: 'Encaminhamento direto para Membresia exige declaração de cristão convertido e avaliação pastoral favorável.',
        acaoRecomendada: contexto?.temDecisaoFe ? 'iniciar_discipulado' : 'manter_relacionamento',
      };
    }
    return { permitido: true };
  }

  if (etapaDestino === 'discipulado') {
    if (contexto && contexto.temDecisaoFe === false && !contexto.isCristaoDeclarado) {
      return {
        permitido: false,
        codigo: 'DISCIPULADO_SEM_DECISAO',
        motivo: 'O Discipulado de 26 lições destina-se a pessoas com decisão de fé. Visitantes sem decisão devem permanecer em Relacionamento.',
        acaoRecomendada: 'manter_relacionamento',
      };
    }
    return { permitido: true };
  }

  return { permitido: true };
}

function validarMudancaSituacao(situacaoAtual, novaSituacao, motivo) {
  if (situacaoAtual === novaSituacao) {
    return { permitido: true };
  }
  if ((novaSituacao === 'pausada' || novaSituacao === 'encerrada') && (!motivo || motivo.trim().length < 3)) {
    return {
      permitido: false,
      codigo: 'MOTIVO_OBRIGATORIO',
      motivo: 'É obrigatório informar uma justificativa detalhada ao pausar ou encerrar uma jornada de acolhimento.',
    };
  }
  return { permitido: true };
}

function calcularStatusPrazo(prazoIso) {
  if (!prazoIso) return 'em_dia';
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const alvo = new Date(prazoIso);
  alvo.setHours(0, 0, 0, 0);

  const diffMs = alvo.getTime() - hoje.getTime();
  const diffDias = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDias < 0) return 'atrasado';
  if (diffDias === 0) return 'hoje';
  return 'em_dia';
}

function planejarBackfillAssistido(visitantesBrutos) {
  const mapa = new Map();

  for (const v of visitantesBrutos) {
    const tel = v.telefone ? v.telefone.replace(/\D/g, '') : '';
    const chave = tel || v.nome.trim().toLowerCase();

    if (!mapa.has(chave)) {
      mapa.set(chave, []);
    }
    mapa.get(chave).push(v);
  }

  const candidatos = [];

  for (const [chave, registros] of mapa.entries()) {
    const ordenados = [...registros].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    const primeiro = ordenados[0];
    const ultimo = ordenados[ordenados.length - 1];
    const totalVisitas = ordenados.length;
    const temConversao = ordenados.some((r) => !!r.converted_to_member_id);

    let etapaSugerida = 'novo_visitante';
    let observacao = 'Visitante de 1ª vez. Acolhimento inicial.';

    if (temConversao) {
      etapaSugerida = 'integrados';
      observacao = 'Já possui conversão registrada vinculada a membro oficial.';
    } else if (totalVisitas > 1) {
      etapaSugerida = 'relacionamento';
      observacao = `Visitante frequente com ${totalVisitas} visitas. Em acompanhamento contínuo.`;
    } else if (ultimo.igreja_origem || ultimo.is_ministro) {
      etapaSugerida = 'integracao';
      observacao = 'Possui vínculo prévio com outra igreja/ministério informado.';
    }

    candidatos.push({
      chave,
      nome: ultimo.nome,
      telefone: ultimo.telefone || null,
      totalVisitas,
      primeiraVisita: primeiro.created_at,
      ultimaVisita: ultimo.created_at,
      etapaSugerida,
      situacaoSugerida: 'ativa',
      temVinculoMembro: temConversao,
      observacao,
    });
  }

  return {
    totalRegistrosBrutos: visitantesBrutos.length,
    totalPessoasUnicas: candidatos.length,
    candidatos,
  };
}

// ─── TESTES DO LOTE 01 & 02 ───
test('Transição: transição neutra permitida', () => {
  const res = validarTransicao({ etapa: 'novo_visitante' }, 'novo_visitante');
  assert.equal(res.permitido, true);
});

test('Transição: bloqueio de integrados sem membro admitido na Secretaria', () => {
  const semMembro = validarTransicao({ etapa: 'membresia', member_id: null }, 'integrados');
  assert.equal(semMembro.permitido, false);
  assert.equal(semMembro.codigo, 'INTEGRACAO_SEM_MEMBRO_ADMITIDO');

  // Lote 04: Apenas ter member_id sem homologação de admissão na Secretaria NÃO permite avançar para integrados
  const comMemberNaoAdmitido = validarTransicao({ etapa: 'membresia', member_id: 'uuid-123', status_secretaria: 'pendente' }, 'integrados');
  assert.equal(comMemberNaoAdmitido.permitido, false);
  assert.equal(comMemberNaoAdmitido.codigo, 'INTEGRACAO_SEM_MEMBRO_ADMITIDO');
});

test('Transição: permissão de integrados com membro efetivamente admitido', () => {
  const res = validarTransicao({ etapa: 'membresia', member_id: 'uuid-123', status_secretaria: 'admitido' }, 'integrados');
  assert.equal(res.permitido, true);
});

test('Transição: encaminhamento direto para Membresia exige avaliação pastoral', () => {
  const semAprovacao = validarTransicao({ etapa: 'relacionamento' }, 'membresia', {
    isCristaoDeclarado: true,
    aprovacaoPastoralSecretaria: false,
  });
  assert.equal(semAprovacao.permitido, false);
  assert.equal(semAprovacao.codigo, 'MEMBRESIA_EXIGE_AVALIACAO_PASTORAL');

  const comAprovacao = validarTransicao({ etapa: 'integracao' }, 'membresia', {
    isCristaoDeclarado: true,
    aprovacaoPastoralSecretaria: true,
  });
  assert.equal(comAprovacao.permitido, true);
});

test('Transição: bloqueia discipulado sem decisão de fé', () => {
  const res = validarTransicao({ etapa: 'relacionamento' }, 'discipulado', {
    temDecisaoFe: false,
    isCristaoDeclarado: false,
  });
  assert.equal(res.permitido, false);
  assert.equal(res.codigo, 'DISCIPULADO_SEM_DECISAO');
});

// ─── TESTES DO LOTE 03: SITUAÇÃO, PRAZOS E EQUIPE ───
test('Lote 03: Mudança de situação exige motivo válido ao pausar ou encerrar', () => {
  const semMotivo = validarMudancaSituacao('ativa', 'pausada', '');
  assert.equal(semMotivo.permitido, false);
  assert.equal(semMotivo.codigo, 'MOTIVO_OBRIGATORIO');

  const comMotivoCurto = validarMudancaSituacao('ativa', 'encerrada', 'oi');
  assert.equal(comMotivoCurto.permitido, false);

  const comMotivoValido = validarMudancaSituacao('ativa', 'pausada', 'Mudou temporariamente de cidade');
  assert.equal(comMotivoValido.permitido, true);

  const reativarSemMotivo = validarMudancaSituacao('pausada', 'ativa', '');
  assert.equal(reativarSemMotivo.permitido, true);
});

test('Lote 03: Cálculo de status de prazos de tarefas pastorais', () => {
  const ontem = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const hoje = new Date().toISOString();
  const amanha = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  assert.equal(calcularStatusPrazo(ontem), 'atrasado');
  assert.equal(calcularStatusPrazo(hoje), 'hoje');
  assert.equal(calcularStatusPrazo(amanha), 'em_dia');
  assert.equal(calcularStatusPrazo(null), 'em_dia');
});

test('Backfill Assistido: agrupamento correto por telefone e identificação de visitas', () => {
  const sinteticos = [
    { id: '1', nome: 'Carlos Souza', telefone: '(11) 99999-1111', created_at: '2026-10-01' },
    { id: '2', nome: 'Carlos Souza', telefone: '11999991111', created_at: '2026-10-10' },
    { id: '3', nome: 'Aline Dias', telefone: '11988882222', created_at: '2026-10-12' },
  ];

  const plano = planejarBackfillAssistido(sinteticos);
  assert.equal(plano.totalRegistrosBrutos, 3);
  assert.equal(plano.totalPessoasUnicas, 2);

  const carlos = plano.candidatos.find(c => c.nome === 'Carlos Souza');
  assert.equal(carlos.totalVisitas, 2);
  assert.equal(carlos.etapaSugerida, 'relacionamento');
});
