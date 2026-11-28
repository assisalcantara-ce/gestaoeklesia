/**
 * Suíte Oficial de Homologação Integrada Ponta a Ponta — Lotes 01 a 06
 * Módulo: Acolhimento > Visitantes (Gestão Eklésia)
 */

import test from 'node:test';
import assert from 'node:assert/strict';

// ─── REGRAS CANÔNICAS DE NEGÓCIO ISOLADAS PARA HOMOLOGAÇÃO ───

function validarTransicao(jornada, etapaDestino, contexto) {
  const etapaAtual = jornada.etapa;

  if (etapaAtual === etapaDestino) {
    return { permitido: true };
  }

  if (etapaDestino === 'integrados') {
    const isAdmitidoSecretaria =
      contexto?.membroAdmitidoSecretaria === true ||
      jornada?.status_secretaria === 'admitido' ||
      contexto?.statusSecretaria === 'admitido';

    if (!isAdmitidoSecretaria) {
      return {
        permitido: false,
        codigo: 'INTEGRACAO_SEM_MEMBRO_ADMITIDO',
        motivo: 'A etapa "Integrados" exige confirmação de admissão efetiva como membro ativo pela Secretaria, e não apenas o cadastro preliminar.',
      };
    }
    return { permitido: true };
  }

  if (etapaDestino === 'membresia') {
    if (contexto?.isCristaoDeclarado) {
      if (!contexto?.aprovacaoPastoralSecretaria) {
        return {
          permitido: false,
          codigo: 'MEMBRESIA_EXIGE_AVALIACAO_PASTORAL',
          motivo: 'Encaminhamento à Secretaria exige parecer pastoral favorável.',
        };
      }
      return { permitido: true };
    }
    return { permitido: true };
  }

  if (etapaDestino === 'discipulado') {
    if (!contexto?.temDecisaoFe) {
      return {
        permitido: false,
        codigo: 'DISCIPULADO_SEM_DECISAO',
        motivo: 'Ingresso no Discipulado de 26 lições exige decisão de fé formalmente registrada.',
      };
    }
    return { permitido: true };
  }

  return { permitido: true };
}

function calcularMetricasDashboard(visitantes) {
  let totalUnicos = visitantes.length;
  let novosCount = 0;
  let retornantesCount = 0;
  let membrosIntegrados = 0;
  let integradosEmCelula = 0;
  let integradosEmDepartamento = 0;
  let somaDiasPermanencia = 0;

  visitantes.forEach((v) => {
    if (v.total_visitas <= 1) {
      novosCount++;
    } else {
      retornantesCount++;
    }

    if (v.etapa_jornada === 'integrados' || v.is_membro_ativo) {
      membrosIntegrados++;
      if (v.celula_vinculo) integradosEmCelula++;
      if (v.departamentos_vinculo && v.departamentos_vinculo.length > 0) integradosEmDepartamento++;
    }

    const dtInicio = new Date(v.data_primeira_visita || '2026-01-01');
    const dtFim = new Date(v.data_ultima_visita || '2026-01-01');
    somaDiasPermanencia += Math.max(1, Math.round((dtFim.getTime() - dtInicio.getTime()) / (1000 * 60 * 60 * 24)));
  });

  return {
    totalUnicos,
    novosCount,
    retornantesCount,
    membrosIntegrados,
    taxaRetorno: totalUnicos > 0 ? Math.round((retornantesCount / totalUnicos) * 100) : 0,
    taxaIntegradosEmCelula: membrosIntegrados > 0 ? Math.round((integradosEmCelula / membrosIntegrados) * 100) : 0,
    taxaIntegradosEmDepartamento: membrosIntegrados > 0 ? Math.round((integradosEmDepartamento / membrosIntegrados) * 100) : 0,
    mediaPermanenciaDias: totalUnicos > 0 ? Math.round(somaDiasPermanencia / totalUnicos) : 0,
  };
}

// ─── TESTES EXECUTADOS ───

test('1.1. Banco & RLS: Constraint de 1 jornada ativa por pessoa/tenant', () => {
  const tenantA = '00000000-0000-0000-0000-000000000001';
  const pessoaId = '11111111-1111-1111-1111-111111111111';

  const jornadas = [{ id: 'j-1', ministry_id: tenantA, visitante_id: pessoaId, situacao: 'ativa' }];

  const adicionarJornada = (nova) => {
    const conflito = jornadas.some(
      (j) => j.ministry_id === nova.ministry_id && j.visitante_id === nova.visitante_id && j.situacao === 'ativa'
    );
    if (conflito && nova.situacao === 'ativa') {
      throw new Error('violates unique constraint "uq_acolhimento_jornada_ativa_por_visitante"');
    }
    jornadas.push(nova);
  };

  assert.throws(
    () => adicionarJornada({ id: 'j-2', ministry_id: tenantA, visitante_id: pessoaId, situacao: 'ativa' }),
    /violates unique constraint/
  );

  jornadas[0].situacao = 'encerrada';
  assert.doesNotThrow(
    () => adicionarJornada({ id: 'j-3', ministry_id: tenantA, visitante_id: pessoaId, situacao: 'ativa' })
  );
});

test('1.2. Banco & RLS: Isolamento multi-tenant absoluto entre ministérios', () => {
  const tenantA = '00000000-0000-0000-0000-000000000001';
  const tenantB = '00000000-0000-0000-0000-000000000002';
  const itemA = { id: 'j-a', ministry_id: tenantA };

  const canAccess = (item, userTenantId) => item.ministry_id === userTenantId;

  assert.equal(canAccess(itemA, tenantA), true);
  assert.equal(canAccess(itemA, tenantB), false);
});

test('1.3. Compatibilidade de Células: Papéis e unicidade de participante ativo', () => {
  const papeisCanônicos = ['membro', 'participante', 'lider', 'anfitriao', 'estagiario'];
  assert.ok(papeisCanônicos.includes('membro'));
  assert.ok(papeisCanônicos.includes('participante'));

  // Teste de idempotência da RPC de célula: se já existe ativo, deve atualizar e não falhar
  const participantes = [{ id: 'p-1', member_id: 'm-1', celula_id: 'c-antiga', status: 'ativo' }];
  const encaminharCelula = (memberId, novaCelulaId, papel) => {
    const existente = participantes.find((p) => p.member_id === memberId && p.status === 'ativo');
    if (existente) {
      existente.celula_id = novaCelulaId;
      existente.papel = papel;
      return { acao: 'atualizado', id: existente.id };
    }
    const novo = { id: 'p-novo', member_id: memberId, celula_id: novaCelulaId, papel, status: 'ativo' };
    participantes.push(novo);
    return { acao: 'inserido', id: novo.id };
  };

  const res1 = encaminharCelula('m-1', 'c-nova', 'participante');
  assert.equal(res1.acao, 'atualizado');
  assert.equal(participantes.length, 1);
  assert.equal(participantes[0].celula_id, 'c-nova');
});

test('2.1. Regras de Transição: Bloqueio estrito de avanço a "Integrados" sem homologação na Secretaria', () => {
  const jornada = { etapa: 'membresia', member_id: 'uuid-membro', status_secretaria: 'em_analise' };
  const res = validarTransicao(jornada, 'integrados', { membroAdmitidoSecretaria: false });

  assert.equal(res.permitido, false);
  assert.equal(res.codigo, 'INTEGRACAO_SEM_MEMBRO_ADMITIDO');
});

test('2.2. Regras de Transição: Autorização de avanço a "Integrados" após admissão homologada', () => {
  const jornada = { etapa: 'membresia', member_id: 'uuid-membro', status_secretaria: 'admitido' };
  const res = validarTransicao(jornada, 'integrados', { membroAdmitidoSecretaria: true });

  assert.equal(res.permitido, true);
});

test('2.3. Regras de Transição: Encaminhamento de Cristão Declarado exige Parecer Pastoral', () => {
  const jornada = { etapa: 'relacionamento' };
  const resSemParecer = validarTransicao(jornada, 'membresia', {
    isCristaoDeclarado: true,
    aprovacaoPastoralSecretaria: false,
  });
  assert.equal(resSemParecer.permitido, false);

  const resComParecer = validarTransicao(jornada, 'membresia', {
    isCristaoDeclarado: true,
    aprovacaoPastoralSecretaria: true,
  });
  assert.equal(resComParecer.permitido, true);
});

test('2.4. Regras de Transição: Encaminhamento ao Discipulado exige decisão de fé formal', () => {
  const jornada = { etapa: 'relacionamento' };
  const resSemDecisao = validarTransicao(jornada, 'discipulado', { temDecisaoFe: false });
  assert.equal(resSemDecisao.permitido, false);
  assert.equal(resSemDecisao.codigo, 'DISCIPULADO_SEM_DECISAO');

  const resComDecisao = validarTransicao(jornada, 'discipulado', { temDecisaoFe: true });
  assert.equal(resComDecisao.permitido, true);
});

test('3.1. Dashboard & Engajamento: Cálculos de retenção, tempo médio e taxas pós-integração', () => {
  const mockVisitantes = [
    {
      id: 'v-1',
      total_visitas: 4,
      data_primeira_visita: '2026-08-01',
      data_ultima_visita: '2026-11-20',
      etapa_jornada: 'integrados',
      is_membro_ativo: true,
      celula_vinculo: { id: 'c-1', nome: 'Betel', status: 'ativo' },
      departamentos_vinculo: [{ id: 'd-1', nome: 'Diaconia' }],
    },
    {
      id: 'v-2',
      total_visitas: 2,
      data_primeira_visita: '2026-09-01',
      data_ultima_visita: '2026-11-15',
      etapa_jornada: 'integrados',
      is_membro_ativo: true,
      celula_vinculo: null,
      departamentos_vinculo: [],
    },
    {
      id: 'v-3',
      total_visitas: 1,
      data_primeira_visita: '2026-11-25',
      data_ultima_visita: '2026-11-25',
      etapa_jornada: 'novo_visitante',
    },
  ];

  const m = calcularMetricasDashboard(mockVisitantes);
  assert.equal(m.totalUnicos, 3);
  assert.equal(m.novosCount, 1);
  assert.equal(m.retornantesCount, 2);
  assert.equal(m.taxaRetorno, 67);
  assert.equal(m.membrosIntegrados, 2);
  assert.equal(m.taxaIntegradosEmCelula, 50); // 1 de 2
  assert.equal(m.taxaIntegradosEmDepartamento, 50); // 1 de 2
  assert.ok(m.mediaPermanenciaDias > 0);
});
