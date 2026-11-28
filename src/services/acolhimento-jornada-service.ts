/**
 * Serviço de Negócio e Governança da Jornada de Acolhimento
 * Gestão Eklésia — Lote 01: Fundação da Jornada & Regras de Transição
 *
 * Invariantes Rígidas:
 * 1. Transições controladas e auditáveis (sem avanço indiscriminado).
 * 2. Cristãos já convertidos podem ser encaminhados diretamente à Secretaria (etapa 'membresia') mediante avaliação pastoral.
 * 3. Novos convertidos seguem obrigatoriamente pelo Discipulado de 26 lições (etapa 'discipulado').
 * 4. Visitantes sem decisão de fé permanecem em acolhimento e relacionamento (etapa 'relacionamento').
 * 5. Conclusão das 26 lições NÃO implica admissão automática (permanece em discipulado/membresia até homologação pela Secretaria).
 * 6. "Integrados" somente após admissão efetiva como membro (member_id obrigatório e tipo_cadastro 'membro').
 * 7. Sem duplicidade pedagógica ou cadastral: consulta discipulado_jornadas e members.
 */

import {
  AcolhimentoJornada,
  EtapaJornadaAcolhimento,
  SituacaoJornadaAcolhimento,
  ValidacaoTransicaoEtapa,
} from '@/types/acolhimento';

export class AcolhimentoJornadaService {
  /**
   * Valida rigorosamente as regras de transição de etapa no backend antes da persistência.
   */
  public static validarTransicao(
    jornada: Pick<AcolhimentoJornada, 'etapa' | 'situacao' | 'member_id' | 'discipulado_jornada_id' | 'status_secretaria'>,
    etapaDestino: EtapaJornadaAcolhimento,
    contexto?: {
      isCristaoDeclarado?: boolean;
      temDecisaoFe?: boolean;
      aprovacaoPastoralSecretaria?: boolean;
      discipuladoConcluido?: boolean;
      membroAdmitidoSecretaria?: boolean;
      statusSecretaria?: string;
    }
  ): ValidacaoTransicaoEtapa {
    const etapaAtual = jornada.etapa;

    // Se já está na etapa destino, é uma operação neutra permitida
    if (etapaAtual === etapaDestino) {
      return { permitido: true };
    }

    // Regra 1: Para ir a "Integrados", é estritamente obrigatório ter membro admitido na Secretaria
    // NUNCA mover para Integrados apenas pela existência de member_id (deve estar admitido na Secretaria)
    if (etapaDestino === 'integrados') {
      const isAdmitidoSecretaria =
        contexto?.membroAdmitidoSecretaria === true ||
        jornada.status_secretaria === 'admitido' ||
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

    // Regra 2: Para ir direto a "Membresia" sem passar por Discipulado, é necessária avaliação pastoral de cristão já convertido
    if (etapaDestino === 'membresia') {
      if (etapaAtual === 'discipulado') {
        // Vindo do discipulado: Lições concluídas habilitam o encaminhamento para membresia
        return { permitido: true };
      }

      // Vindo de etapas anteriores (Novo Visitante, Relacionamento, Integração):
      const podeIrMembresiaDireta =
        contexto?.isCristaoDeclarado === true && contexto?.aprovacaoPastoralSecretaria === true;

      if (!podeIrMembresiaDireta) {
        return {
          permitido: false,
          codigo: 'MEMBRESIA_EXIGE_AVALIACAO_PASTORAL',
          motivo: 'Encaminhamento direto para Membresia exige declaração de cristão convertido e parecer pastoral favorável da congregação.',
          acaoRecomendada: contexto?.temDecisaoFe ? 'iniciar_discipulado' : 'manter_relacionamento',
        };
      }
      return { permitido: true };
    }

    // Regra 3: Para ir a "Discipulado", deve haver decisão de fé / novo convertido
    if (etapaDestino === 'discipulado') {
      if (contexto && contexto.temDecisaoFe === false && !contexto.isCristaoDeclarado) {
        return {
          permitido: false,
          codigo: 'DISCIPULADO_SEM_DECISAO',
          motivo: 'O Discipulado de 26 lições destina-se a pessoas com decisão de fé registrada. Visitantes sem decisão devem permanecer em Relacionamento.',
          acaoRecomendada: 'manter_relacionamento',
        };
      }
      return { permitido: true };
    }

    return { permitido: true };
  }

  /**
   * Normaliza telefone brasileiro mantendo consistência de busca.
   */
  public static normalizarTelefone(telefone?: string | null): string {
    if (!telefone) return '';
    const digits = telefone.replace(/\D/g, '');
    if (digits.startsWith('55') && digits.length >= 12) {
      return digits.slice(2);
    }
    return digits;
  }

  /**
   * Gera especificação do plano de backfill assistido (modo somente análise, sem escrita).
   * Identifica visitantes únicos em culto_visitantes e projeta o estado da jornada sem inferir decisões de fé.
   */
  public static planejarBackfillAssistido(
    visitantesBrutos: Array<{
      id: string;
      nome: string;
      telefone?: string | null;
      igreja_origem?: string | null;
      is_ministro?: boolean;
      created_at: string;
      converted_to_member_id?: string | null;
    }>
  ) {
    const mapa = new Map<string, typeof visitantesBrutos>();

    for (const v of visitantesBrutos) {
      const tel = this.normalizarTelefone(v.telefone);
      const chave = tel || v.nome.trim().toLowerCase();

      if (!mapa.has(chave)) {
        mapa.set(chave, []);
      }
      mapa.get(chave)!.push(v);
    }

    const candidatos: Array<{
      chave: string;
      nome: string;
      telefone: string | null;
      totalVisitas: number;
      primeiraVisita: string;
      ultimaVisita: string;
      etapaSugerida: EtapaJornadaAcolhimento;
      situacaoSugerida: SituacaoJornadaAcolhimento;
      temVinculoMembro: boolean;
      observacao: string;
    }> = [];

    for (const [chave, registros] of mapa.entries()) {
      const ordenados = [...registros].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const primeiro = ordenados[0];
      const ultimo = ordenados[ordenados.length - 1];
      const totalVisitas = ordenados.length;
      const temConversao = ordenados.some((r) => !!r.converted_to_member_id);

      let etapaSugerida: EtapaJornadaAcolhimento = 'novo_visitante';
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

  /**
   * Determina o status de vencimento de um prazo (atrasado, hoje ou futuro)
   */
  public static calcularStatusPrazo(prazoIso?: string | null): 'atrasado' | 'hoje' | 'futuro' | 'sem_prazo' {
    if (!prazoIso) return 'sem_prazo';
    const hojeStr = new Date().toISOString().split('T')[0];
    const prazoStr = prazoIso.split('T')[0];
    if (prazoStr < hojeStr) return 'atrasado';
    if (prazoStr === hojeStr) return 'hoje';
    return 'futuro';
  }

  /**
   * Valida justificativa obrigatória para alteração de situação (pausar ou encerrar)
   */
  public static validarMudancaSituacao(
    situacaoDestino: SituacaoJornadaAcolhimento,
    motivo?: string | null,
    justificativa?: string | null
  ): { valido: boolean; erro?: string } {
    if (situacaoDestino === 'ativa') {
      return { valido: true };
    }

    if (situacaoDestino === 'pausada') {
      if (!justificativa || justificativa.trim().length < 5) {
        return { valido: false, erro: 'Para pausar o acompanhamento, informe uma justificativa válida (mínimo 5 caracteres).' };
      }
      return { valido: true };
    }

    if (situacaoDestino === 'encerrada') {
      if (!motivo) {
        return { valido: false, erro: 'Informe o motivo do encerramento do acompanhamento.' };
      }
      if (!justificativa || justificativa.trim().length < 5) {
        return { valido: false, erro: 'Informe os detalhes do encerramento (mínimo 5 caracteres).' };
      }
      return { valido: true };
    }

    return { valido: true };
  }

  /**
   * Calcula as métricas consolidadas e indicadores da Central de Atenção Pastoral
   */
  public static calcularMetricasDashboard(
    visitantes: Array<{
      id: string;
      nome: string;
      telefone?: string | null;
      etapa_jornada: EtapaJornadaAcolhimento;
      situacao_jornada: SituacaoJornadaAcolhimento;
      responsavel_id?: string | null;
      responsavel_nome?: string | null;
      total_visitas: number;
      data_primeira_visita: string;
      data_ultima_visita: string;
      proxima_acao?: string | null;
      proxima_acao_prazo?: string | null;
      ultimo_contato_em?: string | null;
      data_decisao_fe?: string | null;
      status_secretaria?: string | null;
      discipulado_progresso?: {
        fase: string;
        licoes_concluidas: number;
        total_licoes: number;
        situacao_batismo?: string | null;
      } | null;
      celula_vinculo?: {
        id: string;
        nome: string;
        lider_nome?: string | null;
        papel: string;
        status: string;
      } | null;
      departamentos_vinculo?: Array<{
        id: string;
        sigla: string;
        nome: string;
        funcao?: string | null;
      }>;
    }>
  ) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const totalUnicos = visitantes.length;
    let novosCount = 0;
    let retornantesCount = 0;
    let emAcompanhamento = 0;
    let decisoesFe = 0;
    let emDiscipulado = 0;
    let candidatosBatismo = 0;
    let encaminhadosSecretaria = 0;
    let membrosIntegrados = 0;

    // Indicadores da Central de Atenção Pastoral
    let aguardandoPrimeiroContato = 0;
    let semResponsavel = 0;
    let tarefasAtrasadas = 0;
    let retencaoMesmaEtapaMais30Dias = 0;
    let encaminhamentosPendentes = 0;

    // Carga de trabalho por responsável
    const cargaPorResponsavel: Record<string, { nome: string; total: number; atrasados: number }> = {};

    // Métricas Lote 06: Tempo médio e Engajamento dos Integrados
    let somaDiasPermanencia = 0;
    let totalPermanenciaCalculada = 0;
    let integradosEmCelula = 0;
    let integradosEmDepartamento = 0;

    // Tempo médio estimado por etapa (em dias)
    const tempoPorEtapa: Record<EtapaJornadaAcolhimento, { somaDias: number; count: number }> = {
      novo_visitante: { somaDias: 0, count: 0 },
      relacionamento: { somaDias: 0, count: 0 },
      integracao: { somaDias: 0, count: 0 },
      discipulado: { somaDias: 0, count: 0 },
      membresia: { somaDias: 0, count: 0 },
      integrados: { somaDias: 0, count: 0 },
    };

    visitantes.forEach((v) => {
      if (v.total_visitas <= 1) novosCount++;
      else retornantesCount++;

      if (v.situacao_jornada === 'ativa') emAcompanhamento++;

      if (v.data_decisao_fe || v.etapa_jornada === 'discipulado') decisoesFe++;
      if (v.etapa_jornada === 'discipulado') emDiscipulado++;

      if (
        v.discipulado_progresso?.fase === 'preparacao_batismo' ||
        v.discipulado_progresso?.situacao_batismo?.toLowerCase().includes('batismo')
      ) {
        candidatosBatismo++;
      }

      if (v.etapa_jornada === 'membresia' || v.status_secretaria) encaminhadosSecretaria++;
      if (v.etapa_jornada === 'integrados' && v.status_secretaria === 'admitido') {
        membrosIntegrados++;
        if (v.celula_vinculo && v.celula_vinculo.status === 'ativo') integradosEmCelula++;
        if (v.departamentos_vinculo && v.departamentos_vinculo.length > 0) integradosEmDepartamento++;
      }

      // Cálculo de permanência
      const dtInicio = new Date(v.data_primeira_visita);
      const dtFim = new Date(v.data_ultima_visita || hoje);
      const diasJornada = Math.max(1, Math.round((dtFim.getTime() - dtInicio.getTime()) / (1000 * 60 * 60 * 24)));
      somaDiasPermanencia += diasJornada;
      totalPermanenciaCalculada++;

      if (tempoPorEtapa[v.etapa_jornada]) {
        tempoPorEtapa[v.etapa_jornada].somaDias += diasJornada;
        tempoPorEtapa[v.etapa_jornada].count++;
      }

      // Alertas da Central Pastoral
      if (!v.ultimo_contato_em && v.situacao_jornada === 'ativa') aguardandoPrimeiroContato++;
      if (!v.responsavel_id && v.situacao_jornada === 'ativa') semResponsavel++;

      if (v.proxima_acao_prazo) {
        const p = new Date(v.proxima_acao_prazo);
        p.setHours(0, 0, 0, 0);
        if (p < hoje) tarefasAtrasadas++;
      }

      // Mais de 30 dias na jornada sem avançar
      const dtUlt = new Date(v.data_ultima_visita || v.data_primeira_visita);
      const diffDias = Math.round((hoje.getTime() - dtUlt.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDias > 30 && v.situacao_jornada === 'ativa') {
        retencaoMesmaEtapaMais30Dias++;
      }

      if (v.status_secretaria === 'pendente' || v.status_secretaria === 'em_analise') {
        encaminhamentosPendentes++;
      }

      // Carga
      const respId = v.responsavel_id || 'sem_responsavel';
      const respNome = v.responsavel_nome || 'Sem Responsável';
      if (!cargaPorResponsavel[respId]) {
        cargaPorResponsavel[respId] = { nome: respNome, total: 0, atrasados: 0 };
      }
      cargaPorResponsavel[respId].total++;
      if (v.proxima_acao_prazo) {
        const p = new Date(v.proxima_acao_prazo);
        p.setHours(0, 0, 0, 0);
        if (p < hoje) cargaPorResponsavel[respId].atrasados++;
      }
    });

    const taxaRetorno = totalUnicos > 0 ? Math.round((retornantesCount / totalUnicos) * 100) : 0;
    const mediaPermanenciaDias = totalPermanenciaCalculada > 0 ? Math.round(somaDiasPermanencia / totalPermanenciaCalculada) : 0;
    const taxaIntegradosEmCelula = membrosIntegrados > 0 ? Math.round((integradosEmCelula / membrosIntegrados) * 100) : 0;
    const taxaIntegradosEmDepartamento = membrosIntegrados > 0 ? Math.round((integradosEmDepartamento / membrosIntegrados) * 100) : 0;

    const tempoMedioPorEtapa = (Object.keys(tempoPorEtapa) as EtapaJornadaAcolhimento[]).map((etapa) => {
      const item = tempoPorEtapa[etapa];
      return {
        etapa,
        dias: item.count > 0 ? Math.round(item.somaDias / item.count) : 0,
        totalPessoas: item.count,
      };
    });

    return {
      totalUnicos,
      novosCount,
      retornantesCount,
      taxaRetorno,
      emAcompanhamento,
      decisoesFe,
      emDiscipulado,
      candidatosBatismo,
      encaminhadosSecretaria,
      membrosIntegrados,
      mediaPermanenciaDias,
      taxaIntegradosEmCelula,
      taxaIntegradosEmDepartamento,
      tempoMedioPorEtapa,
      centralAtencao: {
        aguardandoPrimeiroContato,
        semResponsavel,
        tarefasAtrasadas,
        retencaoMesmaEtapaMais30Dias,
        encaminhamentosPendentes,
      },
      cargaPorResponsavel: Object.values(cargaPorResponsavel).sort((a, b) => b.total - a.total),
    };
  }
}
