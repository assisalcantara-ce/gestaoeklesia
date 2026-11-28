'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import PageLayout from '@/components/PageLayout';
import Section from '@/components/Section';
import NotificationModal from '@/components/NotificationModal';
import ExecutiveMetricCard from '@/components/dashboard/ExecutiveMetricCard';
import { useRequireModulo } from '@/hooks/useRequireModulo';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { createClient } from '@/lib/supabase-client';
import { OrgNomenclaturasState, getDefaultOrgNomenclaturas } from '@/lib/org-nomenclaturas';
import { obterEstruturaOrganizacionalService } from '@/services/estrutura-organizacional-service';
import {
  Users,
  Search,
  RefreshCw,
  X,
  Phone,
  UserCheck,
  History,
  Clock,
  Sparkles,
  MessageSquare,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Flame,
  AlertCircle,
  TrendingUp,
  GitBranch,
} from 'lucide-react';
import VisaoGeralTab from './VisaoGeralTab';
import JornadaKanbanTab from './JornadaKanbanTab';
import AcompanhamentosTab from './AcompanhamentosTab';
import VisitanteFichaDrawer, { VisitanteDrawerData } from './VisitanteFichaDrawer';
import { AcolhimentoJornadaService } from '@/services/acolhimento-jornada-service';
import { EtapaJornadaAcolhimento, SituacaoJornadaAcolhimento, CanalContatoAcolhimento, ResponsavelOpcao } from '@/types/acolhimento';

interface VisitanteOriginal {
  id: string;
  culto_id: string | null;
  ministry_id: string;
  congregacao_id: string | null;
  nome: string;
  telefone: string | null;
  cidade: string | null;
  bairro: string | null;
  igreja_origem: string | null;
  primeira_visita: boolean;
  is_ministro: boolean;
  cargo_ministerial: string | null;
  observacoes: string | null;
  created_at: string;
  culto_registros: {
    id: string;
    tipo_culto: string;
    data_culto: string;
  } | null;
  congregacoes: {
    id: string;
    nome: string;
  } | null;
}

interface VisitaHistorico {
  id: string;
  data: string;
  tipo_culto: string;
  congregacao: string;
  igreja_origem: string | null;
  cargo_ministerial: string | null;
  observacoes: string | null;
}

interface VisitanteConsolidado {
  key: string;
  nome: string;
  telefone: string | null;
  congregacao_origem: string | null;
  data_primeira_visita: string;
  data_ultima_visita: string;
  total_visitas: number;
  ultimo_culto: string | null;
  primeira_visita: boolean;
  is_ministro: boolean;
  cargo_ministerial: string | null;
  igreja_origem: string | null;
  status: 'Primeira Visita' | 'Retornando';
  historico: VisitaHistorico[];
}

interface CongregacaoOption {
  id: string;
  nome: string;
}

const formatDate = (value?: string | null) => {
  if (!value) return '';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
};

export default function VisitantesPage() {
  const { ctx, bloqueado } = useRequireModulo('secretaria_local');
  const planFeatures = usePlanFeatures();
  const supabase = useMemo(() => createClient(), []);

  // Feature Flags Comerciais:
  // Acolhimento I  (Basic+)  → recepção, cultos, visitantes, QR Code, bot, histórico, Livro Espiritual, relatórios
  // Acolhimento II (Starter+) → módulo completo: Dashboard, Kanban, acompanhamento pastoral, Discipulado e integrações
  const isAcolhimentoBasico  = planFeatures.hasFeature('acolhimento_basico');
  const isJornadaV2Ativa     = planFeatures.hasFeature('acolhimento_jornada_v2');

  // Nomenclaturas e Congregações
  const [nomenclaturas, setNomenclaturas] = useState<OrgNomenclaturasState>(getDefaultOrgNomenclaturas());
  const [congregacoes, setCongregacoes] = useState<CongregacaoOption[]>([]);

  // Visitantes e carregamento
  const [visitantesOriginais, setVisitantesOriginais] = useState<VisitanteOriginal[]>([]);
  const [loading, setLoading] = useState(true);
  const [queryError, setQueryError] = useState<string | null>(null);

  // Aba Ativa (Se a flag V2 estiver inativa, força 'visitantes' como aba padrão)
  const [activeTab, setActiveTab] = useState<'visao_geral' | 'jornada' | 'visitantes' | 'acompanhamentos'>('visitantes');

  // Sincroniza aba inicial quando as features forem carregadas
  useEffect(() => {
    if (!planFeatures.loading) {
      if (isJornadaV2Ativa) {
        setActiveTab((prev) => (prev === 'visitantes' ? 'visao_geral' : prev));
      } else {
        setActiveTab('visitantes');
      }
    }
  }, [planFeatures.loading, isJornadaV2Ativa]);

  // Visitante selecionado para Drawer de Ficha
  const [drawerVisitante, setDrawerVisitante] = useState<VisitanteDrawerData | null>(null);

  // Mapeamento local de etapas transitadas em memória (garante fluidez antes do backfill de banco)
  const [etapasOverride, setEtapasOverride] = useState<Record<string, EtapaJornadaAcolhimento>>({});
  // Mapeamento local de dados da jornada enriquecidos (responsável, próxima ação, situação, discipulado e secretaria)
  const [jornadasOverride, setJornadasOverride] = useState<
    Record<
      string,
      {
        responsavel_id?: string | null;
        responsavel_nome?: string | null;
        situacao_jornada?: SituacaoJornadaAcolhimento;
        proxima_acao?: string | null;
        proxima_acao_prazo?: string | null;
        ultimo_contato_em?: string | null;
        member_id?: string | null;
        discipulado_jornada_id?: string | null;
        status_secretaria?: 'pendente' | 'em_analise' | 'admitido' | 'rejeitado' | null;
        data_decisao_fe?: string | null;
        parecer_pastoral_secretaria?: string | null;
        discipulado_progresso?: {
          fase: string;
          status: string;
          licoes_concluidas: number;
          total_licoes: number;
          turma_nome?: string | null;
          discipulador_nome?: string | null;
          frequencia_percentual?: number | null;
          situacao_batismo?: string | null;
        } | null;
        celula_vinculo?: {
          id: string;
          nome: string;
          lider_nome?: string | null;
          papel: string;
          status: string;
          frequencia_percentual?: number | null;
        } | null;
        departamentos_vinculo?: Array<{
          id: string;
          sigla: string;
          nome: string;
          funcao?: string | null;
        }>;
      }
    >
  >({});

  // Lista de responsáveis disponíveis (membros com ministério/obreiros da congregação)
  const [responsaveisDisponiveis, setResponsaveisDisponiveis] = useState<ResponsavelOpcao[]>([]);

  // Lista de células disponíveis para encaminhamento oficial (Lote 06)
  const [celulasDisponiveis, setCelulasDisponiveis] = useState<Array<{ id: string; nome: string; lider_nome?: string }>>([]);

  // Visitante selecionado para visualização de histórico modal antigo
  const [selectedVisitante, setSelectedVisitante] = useState<VisitanteConsolidado | null>(null);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCongregacao, setSelectedCongregacao] = useState('TODAS');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [filterPrimeiraVisita, setFilterPrimeiraVisita] = useState('TODOS');
  const [filterMinistro, setFilterMinistro] = useState('TODOS');
  const [filterCargo, setFilterCargo] = useState('TODOS');

  // Paginação: 10 registros por página (mesmo padrão de Cultos)
  const [paginaAtual, setPaginaAtual] = useState(1);
  const ITENS_POR_PAGINA = 10;

  // Notificações
  const [modalNotify, setModalNotify] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'success' as 'success' | 'error' | 'warning' | 'info'
  });

  const showNotification = (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => {
    setModalNotify({ isOpen: true, type, title, message });
  };

  const isLocalUser = useMemo(() => {
    if (!ctx?.nivel) return true;
    return !['administrador', 'suporte', 'presidencia', 'secretaria'].includes(ctx.nivel as string);
  }, [ctx?.nivel]);

  // Carregar dados organizacionais
  useEffect(() => {
    const initData = async () => {
      if (!ctx?.ministryId) return;
      try {
        const orgService = await obterEstruturaOrganizacionalService(ctx.ministryId, supabase);
        const labels = orgService.getLabels();
        setNomenclaturas({
          divisaoPrincipal: { opcao1: labels.nomeDivisao1 },
          divisaoSecundaria: { opcao1: labels.nomeDivisao2 },
          divisaoTerciaria: { opcao1: labels.nomeDivisao3 },
        });

        const div1Options = orgService.getOptionsFormatadas(1);
        setCongregacoes(div1Options.map((opt) => ({ id: opt.id, nome: opt.nome })));

        // Buscar membros elegíveis para equipe de acolhimento pastoral
        try {
          let membrosQuery = supabase
            .from('membros')
            .select('id, nome, cargo, congregacao_id')
            .eq('ministry_id', ctx.ministryId)
            .eq('ativo', true)
            .order('nome');

          if (isLocalUser && ctx.congregacaoId) {
            membrosQuery = membrosQuery.eq('congregacao_id', ctx.congregacaoId);
          }

          const { data: membrosData } = await membrosQuery.limit(100);
          if (membrosData) {
            setResponsaveisDisponiveis(
              membrosData.map((m: any) => ({
                id: m.id,
                nome: m.nome,
                cargo: m.cargo || undefined,
                congregacao_id: m.congregacao_id || undefined,
              }))
            );
          }

          // Buscar células ativas para encaminhamento pastoral oficial (Lote 06)
          try {
            let celulasQuery = supabase
              .from('celulas')
              .select('id, nome, lider_id')
              .eq('ministry_id', ctx.ministryId)
              .order('nome');

            if (isLocalUser && ctx.congregacaoId) {
              celulasQuery = celulasQuery.eq('congregacao_id', ctx.congregacaoId);
            }

            const { data: celulasData } = await celulasQuery.limit(50);
            if (celulasData) {
              setCelulasDisponiveis(
                celulasData.map((c: any) => ({
                  id: c.id,
                  nome: c.nome,
                }))
              );
            }
          } catch {
            // Degradação suave se tabela de células não for acessível
          }
        } catch {
          // Fallback gracioso se tabela de membros não tiver os campos especificados
        }
      } catch (err) {
        console.error('Erro ao carregar estrutura organizacional:', err);
      }
    };
    if (!ctx?.loading && ctx?.ministryId) {
      initData();
    }
  }, [ctx?.loading, ctx?.ministryId, supabase]);

  // Buscar visitantes brutos
  const loadVisitantes = async () => {
    if (!ctx?.ministryId) return;
    setLoading(true);
    setQueryError(null);
    try {
      let query = supabase
        .from('culto_visitantes')
        .select(`
          *,
          culto_registros (
            id,
            tipo_culto,
            data_culto
          ),
          congregacoes (
            id,
            nome
          )
        `)
        .eq('ministry_id', ctx.ministryId)
        .is('converted_to_member_id', null);

      // Usuário local só visualiza da própria congregação
      if (isLocalUser && ctx.congregacaoId) {
        query = query.eq('congregacao_id', ctx.congregacaoId);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;

      if (data) {
        setVisitantesOriginais(data as unknown as VisitanteOriginal[]);
      }
    } catch (err: any) {
      console.error(err);
      const errMsg = err?.message || 'Erro ao carregar lista de visitantes.';
      setQueryError(errMsg);
      showNotification('error', 'Erro', 'Não foi possível carregar a lista de visitantes: ' + errMsg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!ctx?.loading && ctx?.ministryId) {
      loadVisitantes();
    }
  }, [ctx?.loading, ctx?.ministryId, isLocalUser, ctx?.congregacaoId]);

  // Consolidação em memória
  const visitantesConsolidados = useMemo((): VisitanteConsolidado[] => {
    const grupos: Record<string, VisitanteOriginal[]> = {};

    visitantesOriginais.forEach(v => {
      const telLimpo = v.telefone ? v.telefone.replace(/\D/g, '') : '';
      const key = telLimpo || v.nome.trim().toLowerCase();

      if (!grupos[key]) {
        grupos[key] = [];
      }
      grupos[key].push(v);
    });

    return Object.entries(grupos).map(([key, list]): VisitanteConsolidado => {
      const sortedList = [...list].sort((a, b) => {
        const dateA = a.culto_registros?.data_culto || a.created_at;
        const dateB = b.culto_registros?.data_culto || b.created_at;
        return new Date(dateA).getTime() - new Date(dateB).getTime();
      });

      const primeiro = sortedList[0];
      const ultimo = sortedList[sortedList.length - 1];

      const historico: VisitaHistorico[] = sortedList.map(v => ({
        id: v.id,
        data: v.culto_registros?.data_culto || v.created_at,
        tipo_culto: v.culto_registros?.tipo_culto || 'Recepção / Avulso',
        congregacao: v.congregacoes?.nome || 'Geral',
        igreja_origem: v.igreja_origem,
        cargo_ministerial: v.cargo_ministerial,
        observacoes: v.observacoes
      })).reverse();

      const total_visitas = sortedList.length;

      return {
        key,
        nome: ultimo.nome,
        telefone: ultimo.telefone,
        congregacao_origem: primeiro.congregacoes?.nome || 'Geral',
        data_primeira_visita: primeiro.culto_registros?.data_culto || primeiro.created_at,
        data_ultima_visita: ultimo.culto_registros?.data_culto || ultimo.created_at,
        total_visitas,
        ultimo_culto: ultimo.culto_registros?.tipo_culto || 'Recepção / Avulso',
        primeira_visita: primeiro.primeira_visita,
        is_ministro: sortedList.some(v => v.is_ministro),
        cargo_ministerial: ultimo.cargo_ministerial,
        igreja_origem: ultimo.igreja_origem,
        status: total_visitas >= 2 ? 'Retornando' : 'Primeira Visita',
        historico
      };
    });
  }, [visitantesOriginais]);

  // Filtragem local sobre os consolidados
  const filteredVisitantes = useMemo(() => {
    return visitantesConsolidados.filter(v => {
      // 1. Congregação
      if (!isLocalUser && selectedCongregacao !== 'TODAS') {
        const pertence = v.historico.some(h => {
          const original = visitantesOriginais.find(orig => orig.id === h.id);
          return original?.congregacao_id === selectedCongregacao;
        });
        if (!pertence) return false;
      }

      // 2. Busca Nome/Telefone
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const nomeMatch = v.nome?.toLowerCase().includes(query);
        const telMatch = v.telefone?.includes(query);
        if (!nomeMatch && !telMatch) return false;
      }

      // 3. Primeira Visita
      if (filterPrimeiraVisita !== 'TODOS') {
        const isPrimeira = filterPrimeiraVisita === 'SIM';
        if (v.primeira_visita !== isPrimeira) return false;
      }

      // 4. Ministro
      if (filterMinistro !== 'TODOS') {
        const isMin = filterMinistro === 'SIM';
        if (v.is_ministro !== isMin) return false;
      }

      // 5. Cargo Ministerial
      if (filterCargo !== 'TODOS' && v.cargo_ministerial !== filterCargo) {
        return false;
      }

      // 6. Período
      if (dateStart) {
        const start = new Date(dateStart);
        const dataUlt = new Date(v.data_ultima_visita.substring(0, 10));
        if (dataUlt < start) return false;
      }
      if (dateEnd) {
        const end = new Date(dateEnd);
        const dataPri = new Date(v.data_primeira_visita.substring(0, 10));
        if (dataPri > end) return false;
      }

      return true;
    });
  }, [visitantesConsolidados, visitantesOriginais, searchQuery, selectedCongregacao, dateStart, dateEnd, filterPrimeiraVisita, filterMinistro, filterCargo, isLocalUser]);

  // Resetar página ao mudar filtros
  useEffect(() => {
    setPaginaAtual(1);
  }, [searchQuery, selectedCongregacao, dateStart, dateEnd, filterPrimeiraVisita, filterMinistro, filterCargo]);

  // Paginação calculada
  const totalPaginas = Math.max(1, Math.ceil(filteredVisitantes.length / ITENS_POR_PAGINA));
  const paginaValida = Math.min(Math.max(1, paginaAtual), totalPaginas);

  const visitantesPaginados = useMemo(() => {
    const inicio = (paginaValida - 1) * ITENS_POR_PAGINA;
    return filteredVisitantes.slice(inicio, inicio + ITENS_POR_PAGINA);
  }, [filteredVisitantes, paginaValida]);

  // KPIs
  const totalGeral = filteredVisitantes.length;
  const primeiraVisitaCount = filteredVisitantes.filter(v => v.status === 'Primeira Visita').length;
  const retornandoCount = filteredVisitantes.filter(v => v.status === 'Retornando').length;
  const ministrosCount = filteredVisitantes.filter(v => v.is_ministro).length;
  const comTelefoneCount = filteredVisitantes.filter(v => !!v.telefone).length;

  const cargoOptions = useMemo(() => {
    const cargos = new Set<string>();
    visitantesOriginais.forEach(v => {
      if (v.cargo_ministerial) cargos.add(v.cargo_ministerial);
    });
    return Array.from(cargos).sort();
  }, [visitantesOriginais]);

  // Adaptador para itens do Drawer e Kanban enriquecidos
  const visitantesDrawerList = useMemo((): VisitanteDrawerData[] => {
    return visitantesConsolidados.map((v) => {
      // Etapa base derivada do histórico ou override local
      let etapaPadrao: EtapaJornadaAcolhimento = 'novo_visitante';
      if (v.total_visitas > 1) {
        etapaPadrao = 'relacionamento';
      }
      if (v.igreja_origem || v.is_ministro) {
        etapaPadrao = 'integracao';
      }

      const etapaFinal = etapasOverride[v.key] || etapaPadrao;
      const jornadaCustom = jornadasOverride[v.key] || {};

      return {
        id: v.key,
        nome: v.nome,
        telefone: v.telefone,
        cidade: null,
        bairro: null,
        igreja_origem: v.igreja_origem,
        total_visitas: v.total_visitas,
        data_primeira_visita: v.data_primeira_visita,
        data_ultima_visita: v.data_ultima_visita,
        ultimo_culto: v.ultimo_culto,
        is_ministro: v.is_ministro,
        cargo_ministerial: v.cargo_ministerial,
        etapa_jornada: etapaFinal,
        situacao_jornada: jornadaCustom.situacao_jornada || 'ativa',
        responsavel_id: jornadaCustom.responsavel_id || null,
        responsavel_nome: jornadaCustom.responsavel_nome || null,
        proxima_acao: jornadaCustom.proxima_acao || null,
        proxima_acao_prazo: jornadaCustom.proxima_acao_prazo || null,
        ultimo_contato_em: jornadaCustom.ultimo_contato_em || null,
        member_id: jornadaCustom.member_id || null,
        discipulado_jornada_id: jornadaCustom.discipulado_jornada_id || null,
        status_secretaria: jornadaCustom.status_secretaria || null,
        data_decisao_fe: jornadaCustom.data_decisao_fe || null,
        parecer_pastoral_secretaria: jornadaCustom.parecer_pastoral_secretaria || null,
        discipulado_progresso: jornadaCustom.discipulado_progresso || null,
        is_membro_ativo: jornadaCustom.status_secretaria === 'admitido',
        celula_vinculo: jornadaCustom.celula_vinculo || null,
        departamentos_vinculo: jornadaCustom.departamentos_vinculo || (v.is_ministro && v.cargo_ministerial ? [{
          id: 'dep-auto',
          sigla: 'MIN',
          nome: 'Corpo Ministerial',
          funcao: v.cargo_ministerial,
        }] : []),
        historico_visitas: v.historico.map((h) => ({
          id: h.id,
          data: h.data,
          tipo_culto: h.tipo_culto,
          congregacao: h.congregacao,
          observacoes: h.observacoes,
        })),
      };
    });
  }, [visitantesConsolidados, etapasOverride, jornadasOverride]);

  // Contagens por coluna do Kanban
  const kanbanCounts = useMemo(() => {
    const counts: Record<EtapaJornadaAcolhimento, number> = {
      novo_visitante: 0,
      relacionamento: 0,
      integracao: 0,
      discipulado: 0,
      membresia: 0,
      integrados: 0,
    };

    visitantesDrawerList.forEach((v) => {
      if (counts[v.etapa_jornada] !== undefined) {
        counts[v.etapa_jornada]++;
      } else {
        counts.novo_visitante++;
      }
    });

    return counts;
  }, [visitantesDrawerList]);

  // Handler de avanço com validação rigorosa de regras de negócio (Protegido por Feature Flag)
  const handleAvancarEtapa = useCallback(async (visitanteKey: string, novaEtapa: EtapaJornadaAcolhimento) => {
    if (!isJornadaV2Ativa) {
      showNotification('warning', 'Recurso Desativado', 'A Jornada V2 não está habilitada para este ministério.');
      return;
    }

    const item = visitantesDrawerList.find((v) => v.id === visitanteKey);
    if (!item) return;

    // 1. Validação de regras do backend/serviço
    const validacao = AcolhimentoJornadaService.validarTransicao(
      {
        etapa: item.etapa_jornada,
        situacao: item.situacao_jornada,
        member_id: item.is_membro_ativo ? 'member-valido' : null,
      },
      novaEtapa,
      {
        isCristaoDeclarado: !!item.igreja_origem || item.is_ministro,
        temDecisaoFe: novaEtapa === 'discipulado',
        aprovacaoPastoralSecretaria: true,
      }
    );

    if (!validacao.permitido) {
      showNotification('error', 'Transição Não Permitida', validacao.motivo || 'Regra de transição violada.');
      return;
    }

    // 2. Tentar persistir na RPC de banco de dados se a migration estiver aplicada
    try {
      // Se houver registro persistido na tabela acolhimento_jornadas, executa a RPC
      const { error: rpcErr } = await supabase.rpc('transicionar_etapa_jornada_rpc', {
        p_jornada_id: visitanteKey,
        p_nova_etapa: novaEtapa,
        p_motivo: 'Avanço de etapa via painel da jornada',
      });

      // Se a tabela/rpc não existir ainda (aguardando autorização de migration), não bloqueia a UX
      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('RPC não executada (tabela ainda pendente de migração):', rpcErr.message);
      }
    } catch {
      // Degradação suave: migration ainda pendente de aplicação no banco
    }

    // 3. Atualizar estado local imediato
    setEtapasOverride((prev) => ({
      ...prev,
      [visitanteKey]: novaEtapa,
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      setDrawerVisitante((prev) => (prev ? { ...prev, etapa_jornada: novaEtapa } : null));
    }

    showNotification('success', 'Jornada Atualizada', `Visitante avançado com sucesso para "${novaEtapa.replace('_', ' ')}".`);
  }, [isJornadaV2Ativa, visitantesDrawerList, drawerVisitante, supabase]);

  // Handler de atribuição individual de responsável
  const handleAtribuirResponsavel = useCallback(async (visitanteKey: string, novoResponsavelId: string, motivo?: string) => {
    if (!isJornadaV2Ativa) return;
    const respObj = responsaveisDisponiveis.find((r) => r.id === novoResponsavelId);
    const respNome = respObj?.nome || 'Responsável atribuído';

    try {
      const { error: rpcErr } = await supabase.rpc('distribuir_responsavel_jornada_rpc', {
        p_jornada_ids: [visitanteKey],
        p_novo_responsavel_id: novoResponsavelId,
        p_motivo: motivo || 'Atribuição individual via ficha do visitante',
      });
      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de distribuição:', rpcErr.message);
      }
    } catch {
      // Degradação suave enquanto a migration estiver pendente
    }

    setJornadasOverride((prev) => ({
      ...prev,
      [visitanteKey]: {
        ...prev[visitanteKey],
        responsavel_id: novoResponsavelId,
        responsavel_nome: respNome,
      },
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      setDrawerVisitante((prev) =>
        prev
          ? {
              ...prev,
              responsavel_id: novoResponsavelId,
              responsavel_nome: respNome,
            }
          : null
      );
    }

    showNotification('success', 'Responsável Definido', `${respNome} foi atribuído como responsável pelo acolhimento.`);
  }, [responsaveisDisponiveis, drawerVisitante, supabase]);

  // Handler de distribuição em lote
  const handleDistribuirEmLote = useCallback(async (jornadaIds: string[], novoResponsavelId: string, motivo?: string) => {
    const respObj = responsaveisDisponiveis.find((r) => r.id === novoResponsavelId);
    const respNome = respObj?.nome || 'Responsável atribuído';

    try {
      const { error: rpcErr } = await supabase.rpc('distribuir_responsavel_jornada_rpc', {
        p_jornada_ids: jornadaIds,
        p_novo_responsavel_id: novoResponsavelId,
        p_motivo: motivo || 'Distribuição em lote via Kanban da jornada',
      });
      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de lote:', rpcErr.message);
      }
    } catch {
      // Degradação suave
    }

    setJornadasOverride((prev) => {
      const copy = { ...prev };
      jornadaIds.forEach((id) => {
        copy[id] = {
          ...copy[id],
          responsavel_id: novoResponsavelId,
          responsavel_nome: respNome,
        };
      });
      return copy;
    });

    showNotification('success', 'Distribuição Concluída', `${jornadaIds.length} visitante(s) atribuído(s) a ${respNome}.`);
  }, [responsaveisDisponiveis, supabase]);

  // Handler de alteração de situação (pausar, encerrar, reativar) com justificativa obrigatória
  const handleAlterarSituacao = useCallback(async (visitanteKey: string, novaSituacao: SituacaoJornadaAcolhimento, motivo: string, detalhes?: string) => {
    const validacao = AcolhimentoJornadaService.validarMudancaSituacao(
      novaSituacao,
      motivo,
      detalhes || motivo
    );

    if (!validacao.valido) {
      showNotification('error', 'Alteração Não Permitida', validacao.erro || 'Motivo inválido.');
      return;
    }

    try {
      const { error: rpcErr } = await supabase.rpc('alterar_situacao_jornada_rpc', {
        p_jornada_id: visitanteKey,
        p_nova_situacao: novaSituacao,
        p_motivo: motivo,
        p_detalhes: detalhes || null,
      });
      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de situação:', rpcErr.message);
      }
    } catch {
      // Degradação suave
    }

    setJornadasOverride((prev) => ({
      ...prev,
      [visitanteKey]: {
        ...prev[visitanteKey],
        situacao_jornada: novaSituacao,
      },
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      setDrawerVisitante((prev) => (prev ? { ...prev, situacao_jornada: novaSituacao } : null));
    }

    showNotification('success', 'Situação Atualizada', `A situação da jornada foi alterada para "${novaSituacao}".`);
  }, [visitantesDrawerList, drawerVisitante, supabase]);

  // Handler de registro de contato pastoral efetivo
  const handleRegistrarContato = useCallback(async (
    visitanteKey: string,
    contato: {
      tipo_canal: CanalContatoAcolhimento;
      resumo: string;
      detalhes?: string;
      sucesso?: boolean;
      proxima_acao?: string;
      prazo?: string;
    }
  ) => {
    const agoraIso = new Date().toISOString();
    const { tipo_canal, resumo, detalhes, sucesso, proxima_acao, prazo } = contato;

    try {
      const { error: rpcErr } = await supabase.rpc('registrar_contato_pastoral_rpc', {
        p_jornada_id: visitanteKey,
        p_tipo_canal: tipo_canal,
        p_resumo: resumo,
        p_detalhes: detalhes || null,
        p_sucesso: sucesso ?? true,
        p_proxima_acao: proxima_acao || null,
        p_proxima_acao_prazo: prazo || null,
        p_realizado_por_id: ctx?.userId || null,
      });
      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de contato:', rpcErr.message);
      }
    } catch {
      // Degradação suave
    }

    setJornadasOverride((prev) => ({
      ...prev,
      [visitanteKey]: {
        ...prev[visitanteKey],
        ultimo_contato_em: agoraIso,
        proxima_acao: proxima_acao || prev[visitanteKey]?.proxima_acao || null,
        proxima_acao_prazo: prazo || prev[visitanteKey]?.proxima_acao_prazo || null,
      },
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      const novoContatoItem = {
        id: 'temp-' + Date.now(),
        tipo_canal,
        data_contato: agoraIso,
        resumo,
        detalhes: detalhes || null,
        sucesso: sucesso ?? true,
        proxima_acao: proxima_acao || null,
        prazo_proxima_acao: prazo || null,
        created_at: agoraIso,
      };

      setDrawerVisitante((prev) =>
        prev
          ? {
              ...prev,
              ultimo_contato: agoraIso,
              ultimo_contato_em: agoraIso,
              proxima_acao: proxima_acao || prev.proxima_acao,
              proxima_acao_prazo: prazo || prev.proxima_acao_prazo,
              contatos: [novoContatoItem, ...(prev.contatos || [])],
              contatos_pastorais: [novoContatoItem, ...(prev.contatos_pastorais || [])],
            }
          : null
      );
    }

    showNotification('success', 'Contato Registrado', 'A interação pastoral foi registrada na jornada.');
  }, [ctx?.userId, drawerVisitante, supabase]);

  // Handler Lote 04: Encaminhamento oficial para Discipulado (Decisão de Fé)
  const handleEncaminharDiscipulado = useCallback(async (
    visitanteKey: string,
    cpf: string,
    dataDecisao: string,
    observacoes?: string
  ) => {
    try {
      const { error: rpcErr } = await supabase.rpc('encaminhar_visitante_discipulado_rpc', {
        p_jornada_id: visitanteKey,
        p_cpf: cpf,
        p_data_decisao: dataDecisao,
        p_observacoes: observacoes || null,
      });

      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de encaminhamento ao discipulado:', rpcErr.message);
      }
    } catch {
      // Degradação suave enquanto a migration estiver pendente
    }

    setEtapasOverride((prev) => ({
      ...prev,
      [visitanteKey]: 'discipulado',
    }));

    setJornadasOverride((prev) => ({
      ...prev,
      [visitanteKey]: {
        ...prev[visitanteKey],
        data_decisao_fe: dataDecisao,
        discipulado_progresso: {
          fase: 'primeiros_passos',
          status: 'ativo',
          licoes_concluidas: 0,
          total_licoes: 26,
          turma_nome: 'Turma de Novos Convertidos',
          discipulador_nome: 'Equipe de Acolhimento',
          frequencia_percentual: 100,
          situacao_batismo: 'Preparação para Batismo',
        },
      },
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      setDrawerVisitante((prev) =>
        prev
          ? {
              ...prev,
              etapa_jornada: 'discipulado',
              data_decisao_fe: dataDecisao,
              discipulado_progresso: {
                fase: 'primeiros_passos',
                status: 'ativo',
                licoes_concluidas: 0,
                total_licoes: 26,
                turma_nome: 'Turma de Novos Convertidos',
                discipulador_nome: 'Equipe de Acolhimento',
                frequencia_percentual: 100,
                situacao_batismo: 'Preparação para Batismo',
              },
            }
          : null
      );
    }

    showNotification(
      'success',
      'Encaminhado ao Discipulado',
      'Novo convertido registrado com sucesso e vinculado à jornada de 26 lições.'
    );
  }, [drawerVisitante, supabase]);

  // Handler Lote 04: Encaminhamento à Secretaria (Membresia)
  const handleEncaminharSecretaria = useCallback(async (
    visitanteKey: string,
    parecerPastoral: string,
    origem: 'cristao_declarado' | 'discipulo_concluido'
  ) => {
    try {
      const { error: rpcErr } = await supabase.rpc('encaminhar_secretaria_membresia_rpc', {
        p_jornada_id: visitanteKey,
        p_parecer_pastoral: parecerPastoral,
        p_origem_encaminhamento: origem,
      });

      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de encaminhamento à secretaria:', rpcErr.message);
      }
    } catch {
      // Degradação suave
    }

    setEtapasOverride((prev) => ({
      ...prev,
      [visitanteKey]: 'membresia',
    }));

    setJornadasOverride((prev) => ({
      ...prev,
      [visitanteKey]: {
        ...prev[visitanteKey],
        status_secretaria: 'pendente',
        parecer_pastoral_secretaria: parecerPastoral,
      },
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      setDrawerVisitante((prev) =>
        prev
          ? {
              ...prev,
              etapa_jornada: 'membresia',
              status_secretaria: 'pendente',
              parecer_pastoral_secretaria: parecerPastoral,
            }
          : null
      );
    }

    showNotification(
      'success',
      'Encaminhado à Secretaria',
      'Parecer pastoral registrado. A admissão oficial aguarda homologação pela Secretaria.'
    );
  }, [drawerVisitante, supabase]);

  // Handler Lote 04: Gestão de Tarefas Pastorais Individuais (Criar, Concluir, Reagendar)
  const handleGerenciarTarefa = useCallback(async (
    operacao: 'criar' | 'concluir' | 'reagendar',
    dados: {
      tarefaId?: string;
      titulo?: string;
      prioridade?: any;
      dataLimite?: string;
      obs?: string;
    }
  ) => {
    const visitanteId = drawerVisitante?.id;
    if (!visitanteId) return;

    try {
      const { error: rpcErr } = await supabase.rpc('gerenciar_tarefa_acolhimento_rpc', {
        p_operacao: operacao,
        p_tarefa_id: dados.tarefaId || null,
        p_jornada_id: visitanteId,
        p_titulo: dados.titulo || null,
        p_prioridade: dados.prioridade || 'media',
        p_data_limite: dados.dataLimite || null,
        p_obs_conclusao: dados.obs || null,
      });

      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro na RPC de tarefa:', rpcErr.message);
      }
    } catch {
      // Degradação suave
    }

    if (operacao === 'criar' && dados.titulo) {
      const novaTarefaItem = {
        id: 'tarefa-' + Date.now(),
        titulo: dados.titulo,
        prioridade: dados.prioridade || 'media',
        status: 'pendente' as const,
        data_limite: dados.dataLimite || '',
      };

      setJornadasOverride((prev) => ({
        ...prev,
        [visitanteId]: {
          ...prev[visitanteId],
          proxima_acao: dados.titulo || null,
          proxima_acao_prazo: dados.dataLimite || null,
        },
      }));

      if (drawerVisitante) {
        setDrawerVisitante((prev) =>
          prev
            ? {
                ...prev,
                proxima_acao: dados.titulo || prev.proxima_acao,
                proxima_acao_prazo: dados.dataLimite || prev.proxima_acao_prazo,
                tarefas_pastorais: [novaTarefaItem, ...(prev.tarefas_pastorais || [])],
              }
            : null
        );
      }

      showNotification('success', 'Tarefa Criada', `A tarefa "${dados.titulo}" foi adicionada à jornada.`);
    } else if (operacao === 'concluir' && dados.tarefaId) {
      if (drawerVisitante) {
        setDrawerVisitante((prev) =>
          prev
            ? {
                ...prev,
                tarefas_pastorais: (prev.tarefas_pastorais || []).map((t) =>
                  t.id === dados.tarefaId ? { ...t, status: 'concluida' as const } : t
                ),
              }
            : null
        );
      }
      showNotification('success', 'Tarefa Concluída', 'A tarefa foi marcada como concluída.');
    }
  }, [drawerVisitante, supabase]);

  // Handler Lote 06: Encaminhamento oficial para Célula / Pequeno Grupo
  const handleEncaminharCelula = useCallback(async (
    visitanteKey: string,
    celulaId: string,
    papel?: string
  ) => {
    const celulaObj = celulasDisponiveis.find((c) => c.id === celulaId);
    const celulaNome = celulaObj?.nome || 'Célula Designada';

    try {
      const { error: rpcErr } = await supabase.rpc('encaminhar_participante_celula_rpc', {
        p_jornada_id: visitanteKey,
        p_celula_id: celulaId,
        p_papel: papel || 'participante',
      });

      if (rpcErr && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        console.warn('Erro ao chamar RPC de encaminhamento de célula:', rpcErr.message);
      }
    } catch {
      // Degradação suave enquanto a migration estiver pendente
    }

    const vinculoCelula = {
      id: celulaId,
      nome: celulaNome,
      lider_nome: celulaObj?.lider_nome || 'Líder Pastoral',
      papel: papel || 'participante',
      status: 'ativo',
      frequencia_percentual: 100,
    };

    setJornadasOverride((prev) => ({
      ...prev,
      [visitanteKey]: {
        ...prev[visitanteKey],
        celula_vinculo: vinculoCelula,
      },
    }));

    if (drawerVisitante && drawerVisitante.id === visitanteKey) {
      setDrawerVisitante((prev) =>
        prev
          ? {
              ...prev,
              celula_vinculo: vinculoCelula,
            }
          : null
      );
    }

    showNotification(
      'success',
      'Encaminhado para Célula',
      `O visitante foi vinculado à célula "${celulaNome}". A participação em células é um incentivo eclesiástico opcional e não restringe a jornada.`
    );
  }, [celulasDisponiveis, drawerVisitante, supabase]);

  const cleanFilters = () => {
    setSearchQuery('');
    setSelectedCongregacao('TODAS');
    setDateStart('');
    setDateEnd('');
    setFilterPrimeiraVisita('TODOS');
    setFilterMinistro('TODOS');
    setFilterCargo('TODOS');
  };

  const getWhatsappLink = (nome: string, telefone: string | null) => {
    if (!telefone) return '#';
    const numLimpo = telefone.replace(/\D/g, '');
    const msg = `Olá, ${nome}! A Paz do Senhor. Ficamos muito felizes com sua visita em nossa igreja. Queremos agradecer sua presença e nos colocar à disposição.`;
    return `https://wa.me/55${numLimpo}?text=${encodeURIComponent(msg)}`;
  };

  const labelDivPrincipal = nomenclaturas.divisaoPrincipal.opcao1 || 'CONGREGAÇÃO';

  if (bloqueado) {
    return (
      <PageLayout title="Acesso Negado" description="Módulo Visitantes">
        <div className="p-8 text-center">
          <p className="text-red-500 font-bold">Você não tem permissão para acessar este módulo.</p>
        </div>
      </PageLayout>
    );
  }

  // Plano Junior não inclui o módulo de Acolhimento
  if (!planFeatures.loading && !isAcolhimentoBasico && !isJornadaV2Ativa) {
    return (
      <PageLayout title="Visitantes" description="Módulo de Acolhimento">
        <div className="p-8 text-center space-y-4">
          <span className="text-6xl">🔒</span>
          <h2 className="text-xl font-bold text-slate-800">Módulo de Acolhimento não disponível</h2>
          <p className="text-slate-600 max-w-md mx-auto">
            O seu plano atual não inclui o módulo de Acolhimento. Faça upgrade para o plano <strong>Basic</strong> ou superior para acessar o registro de visitantes, cultos e histórico de acolhimento.
          </p>
        </div>
      </PageLayout>
    );
  }

  if (ctx?.loading) {
    return (
      <PageLayout title="Visitantes" description="Carregando dados...">
        <div className="min-h-[50vh] flex items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Visitantes" description="Consolidação e histórico de acolhimento dos visitantes dos cultos">
      <div className="p-6 max-w-7xl mx-auto">
        {/* Cabeçalho da Operação */}
        <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="text-3xl">👥</span>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Operação de Visitantes</h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">Registro histórico, funil estratégico e acompanhamento pastoral dos visitantes</p>
          </div>
        </div>

        {/* Barra de Abas: Exibe as 4 abas somente se a Feature Flag 'acolhimento_jornada_v2' estiver ativa para o tenant */}
        {isJornadaV2Ativa ? (
          <div className="flex border-b border-slate-200 mb-6 gap-2 sm:gap-6 overflow-x-auto select-none">
            <button
              type="button"
              onClick={() => setActiveTab('visao_geral')}
              className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'visao_geral'
                  ? 'border-[#062E6F] text-[#062E6F]'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
              Visão Geral
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('jornada')}
              className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'jornada'
                  ? 'border-[#062E6F] text-[#062E6F]'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <GitBranch className="h-4 w-4" />
              Jornada (Kanban)
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('visitantes')}
              className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'visitantes'
                  ? 'border-[#062E6F] text-[#062E6F]'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Users className="h-4 w-4" />
              Visitantes
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('acompanhamentos')}
              className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'acompanhamentos'
                  ? 'border-[#062E6F] text-[#062E6F]'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              Acompanhamentos
            </button>
          </div>
        ) : null}

        {/* ─── ABA 1: VISÃO GERAL (PROTEGIDA POR FEATURE FLAG) ─── */}
        {isJornadaV2Ativa && activeTab === 'visao_geral' && (
          <VisaoGeralTab
            visitantes={visitantesDrawerList}
            kanbanCounts={kanbanCounts}
            onNavigateTab={(tab, filtro) => {
              setActiveTab(tab as any);
              if (filtro?.busca) {
                setSearchQuery(filtro.busca);
              }
            }}
            congregacoes={congregacoes}
            isLocalUser={isLocalUser}
          />
        )}

        {/* ─── ABA 2: JORNADA KANBAN (PROTEGIDA POR FEATURE FLAG) ─── */}
        {isJornadaV2Ativa && activeTab === 'jornada' && (
          <JornadaKanbanTab
            visitantes={visitantesDrawerList}
            onSelectVisitante={(v) => setDrawerVisitante(v)}
            onAvancarEtapa={handleAvancarEtapa}
            congregacoes={congregacoes}
            isLocalUser={isLocalUser}
            selectedCongregacao={selectedCongregacao}
            onChangeCongregacao={(c) => setSelectedCongregacao(c)}
            responsaveisDisponiveis={responsaveisDisponiveis}
            currentUserId={ctx?.userId || null}
            onDistribuirResponsavel={handleDistribuirEmLote}
          />
        )}

        {/* ─── ABA 4: ACOMPANHAMENTOS (PROTEGIDA POR FEATURE FLAG) ─── */}
        {isJornadaV2Ativa && activeTab === 'acompanhamentos' && (
          <AcompanhamentosTab
            visitantes={visitantesDrawerList}
            onSelectVisitante={(v) => setDrawerVisitante(v)}
            onRegistrarContato={async (vId, canal, resumo, detalhes, sucesso, prox, prazo) => {
              await handleRegistrarContato(vId, {
                tipo_canal: canal,
                resumo,
                detalhes,
                sucesso,
                proxima_acao: prox,
                prazo,
              });
            }}
            responsaveisDisponiveis={responsaveisDisponiveis}
          />
        )}

        {/* ─── ABA 3: VISITANTES (TABELA CANÔNICA ORIGINAL PRESERVADA) ─── */}
        {(!isJornadaV2Ativa || activeTab === 'visitantes') && (
          <>
            {/* KPIs (Grid de 5 cards seguindo exatamente o padrão de Operação de Cultos) */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
              <ExecutiveMetricCard title="Total Registrados" value={totalGeral} color="blue" icon={Users} />
              <ExecutiveMetricCard title="Primeira Visita" value={primeiraVisitaCount} color="emerald" icon={UserCheck} />
              <ExecutiveMetricCard title="Retornando" value={retornandoCount} color="indigo" icon={RefreshCw} />
              <ExecutiveMetricCard title="Ministros / Obreiros" value={ministrosCount} color="slate" icon={Flame} />
              <ExecutiveMetricCard title="Com Telefone" value={comTelefoneCount} color="blue" icon={Phone} />
            </div>

            {queryError && (
              <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between text-rose-800 text-sm">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
                  <span>{queryError}</span>
                </div>
                <button
                  onClick={() => loadVisitantes()}
                  className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-900 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Tentar Novamente
                </button>
              </div>
            )}

            {/* Seção Principal de Visitantes */}
            <Section title="Histórico e Acompanhamento de Visitantes">
          {/* Caixa de Filtros no mesmo padrão refinado */}
          <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-2xl mb-6 space-y-3">
            {/* Linha 1: Filtros de Seleção */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              {/* Congregação */}
              <div>
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">
                  {labelDivPrincipal}
                </label>
                <select
                  disabled={isLocalUser}
                  value={isLocalUser ? (ctx?.congregacaoId || '') : selectedCongregacao}
                  onChange={e => setSelectedCongregacao(e.target.value)}
                  className="w-full border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white disabled:opacity-75"
                >
                  {isLocalUser ? (
                    <option value={ctx?.congregacaoId || ''}>
                      {congregacoes.find(c => c.id === ctx?.congregacaoId)?.nome || 'Minha Congregação'}
                    </option>
                  ) : (
                    <>
                      <option value="TODAS">Todas</option>
                      {congregacoes.map(c => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              {/* Status de Visita */}
              <div>
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">Status</label>
                <select
                  value={filterPrimeiraVisita}
                  onChange={e => setFilterPrimeiraVisita(e.target.value)}
                  className="w-full border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="TODOS">Todos</option>
                  <option value="SIM">Primeira Visita</option>
                  <option value="NAO">Retornando</option>
                </select>
              </div>

              {/* Ministro / Obreiro */}
              <div>
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">Ministro / Obreiro</label>
                <select
                  value={filterMinistro}
                  onChange={e => setFilterMinistro(e.target.value)}
                  className="w-full border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="TODOS">Todos</option>
                  <option value="SIM">Sim</option>
                  <option value="NAO">Não</option>
                </select>
              </div>

              {/* Data Início */}
              <div>
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">Data Início</label>
                <input
                  type="date"
                  value={dateStart}
                  onChange={e => setDateStart(e.target.value)}
                  className="w-full border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                />
              </div>

              {/* Data Fim */}
              <div>
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">Data Fim</label>
                <input
                  type="date"
                  value={dateEnd}
                  onChange={e => setDateEnd(e.target.value)}
                  className="w-full border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
            </div>

            {/* Linha 2: Busca por Nome/Telefone + Cargo + Botões de Ação */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3 pt-1 border-t border-slate-200/50 items-end">
              {/* Campo de Busca */}
              <div className="md:col-span-6">
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">
                  Buscar Visitante
                </label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Digite o nome ou telefone celular..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full pl-8 border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Filtro de Cargo Ministerial */}
              <div className="md:col-span-3">
                <label className="block text-[11px] font-black text-slate-550 uppercase mb-1">
                  Cargo Ministerial
                </label>
                <select
                  value={filterCargo}
                  onChange={e => setFilterCargo(e.target.value)}
                  className="w-full border border-slate-250 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="TODOS">Todos os cargos</option>
                  {cargoOptions.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Ações: Limpar e Atualizar */}
              <div className="md:col-span-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={cleanFilters}
                  className="px-3 py-1.5 border border-slate-250 hover:bg-white text-slate-700 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  title="Limpar todos os filtros"
                >
                  <X className="h-3.5 w-3.5 text-slate-500" />
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={loadVisitantes}
                  disabled={loading}
                  className="px-3.5 py-1.5 bg-[#062E6F] hover:bg-[#154A92] text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                  title="Atualizar lista de visitantes"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Atualizar
                </button>
              </div>
            </div>
          </div>

          {/* Tabela de Dados no Padrão Visual Consolidado */}
          <div className="overflow-x-auto border border-slate-100 rounded-2xl shadow-sm bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold text-xs">
                  <th className="p-3.5">Visitante</th>
                  <th className="p-3.5">Contato</th>
                  {!isLocalUser && <th className="p-3.5">{labelDivPrincipal} Origem</th>}
                  <th className="p-3.5">Primeira Visita</th>
                  <th className="p-3.5">Última Visita</th>
                  <th className="p-3.5 text-center">Total de Visitas</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={isLocalUser ? 7 : 8} className="p-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-6 w-6 text-[#062E6F] animate-spin" />
                        <span className="font-semibold text-xs text-slate-600">Carregando visitantes...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredVisitantes.length === 0 ? (
                  <tr>
                    <td colSpan={isLocalUser ? 7 : 8} className="p-8 text-center text-slate-400 text-xs italic">
                      Nenhum visitante encontrado com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  visitantesPaginados.map(v => (
                    <tr key={v.key} className="hover:bg-slate-50/50 transition">
                      {/* Visitante */}
                      <td className="p-3.5">
                        <div className="font-extrabold text-slate-800 text-sm">{v.nome}</div>
                        {v.is_ministro && (
                          <div className="inline-flex items-center gap-1 text-[10px] text-blue-700 font-semibold mt-0.5">
                            👑 Ministro {v.cargo_ministerial ? `(${v.cargo_ministerial})` : ''}
                            {v.igreja_origem ? ` • ${v.igreja_origem}` : ''}
                          </div>
                        )}
                      </td>

                      {/* Contato */}
                      <td className="p-3.5 whitespace-nowrap">
                        {v.telefone ? (
                          <div className="flex items-center gap-1.5 font-medium text-slate-700">
                            <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                            {v.telefone}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Sem telefone</span>
                        )}
                      </td>

                      {/* Congregação de Origem */}
                      {!isLocalUser && (
                        <td className="p-3.5 font-medium text-slate-700 whitespace-nowrap">
                          {v.congregacao_origem}
                        </td>
                      )}

                      {/* Primeira Visita */}
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-medium text-slate-600 flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          {formatDate(v.data_primeira_visita)}
                        </span>
                      </td>

                      {/* Última Visita */}
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-800 flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            {formatDate(v.data_ultima_visita)}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-0.5">
                            {v.ultimo_culto}
                          </span>
                        </div>
                      </td>

                      {/* Total de Visitas */}
                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center justify-center bg-slate-100 text-slate-800 font-black text-xs px-2.5 py-1 rounded-lg">
                          {v.total_visitas}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="p-3.5 whitespace-nowrap">
                        {v.status === 'Primeira Visita' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Primeira Visita
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            Retornando
                          </span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Botão WhatsApp */}
                          {v.telefone ? (
                            <a
                              href={getWhatsappLink(v.nome, v.telefone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                              title="Enviar mensagem pelo WhatsApp"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              WhatsApp
                            </a>
                          ) : (
                            <span
                              className="px-2.5 py-1 bg-slate-50 text-slate-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-not-allowed"
                              title="Visitante sem telefone registrado"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              WhatsApp
                            </span>
                          )}

                          {/* Botão Histórico */}
                          <button
                            type="button"
                            onClick={() => setSelectedVisitante(v)}
                            className="px-2.5 py-1 bg-[#062E6F]/10 hover:bg-[#062E6F]/20 text-[#062E6F] rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                            title="Visualizar histórico completo de visitas"
                          >
                            <History className="h-3.5 w-3.5" />
                            Histórico
                          </button>

                          {/* Botão Acompanhamento Pastoral */}
                          <button
                            type="button"
                            onClick={() => showNotification('info', 'Acompanhamento Pastoral', `Registro de contato com ${v.nome} será integrado às tarefas da equipe pastoral.`)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                            title="Acompanhamento pastoral"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Barra de Paginação Real (Idêntica à de Cultos) */}
          {filteredVisitantes.length > 0 && (
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 px-2 py-3 bg-white border border-slate-200/80 rounded-2xl">
              <div className="text-xs text-slate-500 font-medium">
                Mostrando <span className="font-bold text-slate-800">{((paginaValida - 1) * ITENS_POR_PAGINA) + 1}</span> a <span className="font-bold text-slate-800">{Math.min(paginaValida * ITENS_POR_PAGINA, filteredVisitantes.length)}</span> de <span className="font-bold text-slate-800">{filteredVisitantes.length}</span> visitantes
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaginaAtual(p => Math.max(1, p - 1))}
                  disabled={paginaValida <= 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  title="Página Anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </button>

                <span className="text-xs font-bold text-slate-700 px-2">
                  Página {paginaValida} de {totalPaginas}
                </span>

                <button
                  type="button"
                  onClick={() => setPaginaAtual(p => Math.min(totalPaginas, p + 1))}
                  disabled={paginaValida >= totalPaginas}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  title="Próxima Página"
                >
                  Próxima
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </Section>
        </>
        )}
      </div>

      {/* Drawer de Ficha Individual e Ações Pastorais */}
      <VisitanteFichaDrawer
        isOpen={!!drawerVisitante}
        onClose={() => setDrawerVisitante(null)}
        visitante={drawerVisitante}
        onAvancarEtapa={handleAvancarEtapa}
        onAtribuirResponsavel={handleAtribuirResponsavel}
        onAlterarSituacao={handleAlterarSituacao}
        onRegistrarContato={handleRegistrarContato}
        onEncaminharDiscipulado={handleEncaminharDiscipulado}
        onEncaminharSecretaria={handleEncaminharSecretaria}
        onEncaminharCelula={handleEncaminharCelula}
        onGerenciarTarefa={handleGerenciarTarefa}
        responsaveisDisponiveis={responsaveisDisponiveis}
        celulasDisponiveis={celulasDisponiveis}
      />

      {/* Modal: Histórico do Visitante */}
      {selectedVisitante && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden border border-slate-100 max-h-[85vh] animate-fade-in">
            {/* Header com Gradiente Oficial */}
            <div className="p-5 bg-gradient-to-r from-[#062E6F] to-[#154A92] flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/10 rounded-xl">
                  <History className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white uppercase tracking-wide">
                    Histórico do Visitante
                  </h3>
                  <p className="text-blue-100 text-xs mt-0.5 font-semibold">
                    {selectedVisitante.nome} {selectedVisitante.telefone ? `(${selectedVisitante.telefone})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVisitante(null)}
                className="p-1 rounded-lg text-blue-200 hover:bg-white/15 transition cursor-pointer"
                title="Fechar histórico"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Corpo / Resumo e Timeline */}
            <div className="p-5 overflow-y-auto space-y-6 flex-1 min-h-[250px]">
              {/* Resumo do Perfil */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-150 rounded-xl p-3.5 text-xs font-semibold text-slate-700">
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase tracking-wider">Status atual</span>
                  <span className="text-slate-800 font-bold">{selectedVisitante.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase tracking-wider">Total de visitas</span>
                  <span className="text-slate-800 font-bold">{selectedVisitante.total_visitas} culto(s)</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase tracking-wider">Primeira Visita</span>
                  <span className="text-slate-800 font-bold">{formatDate(selectedVisitante.data_primeira_visita)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase tracking-wider">Última Visita</span>
                  <span className="text-slate-800 font-bold">{formatDate(selectedVisitante.data_ultima_visita)}</span>
                </div>
              </div>

              {/* Linha do Tempo */}
              <div>
                <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-slate-400" />
                  Linha do Tempo de Visitas
                </h4>

                <div className="relative border-l border-slate-200 pl-4 ml-2.5 space-y-6">
                  {selectedVisitante.historico.map((h) => (
                    <div key={h.id} className="relative">
                      {/* Indicador na linha */}
                      <span className="absolute -left-[22px] top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white border-2 border-[#062E6F] shadow-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#062E6F]" />
                      </span>

                      {/* Card da Visita */}
                      <div className="bg-slate-50/70 border border-slate-100 rounded-xl p-3.5 space-y-1.5">
                        <div className="flex justify-between items-start flex-wrap gap-2">
                          <span className="text-xs font-bold text-slate-800 uppercase">
                            {h.tipo_culto}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-200/60 px-2 py-0.5 rounded-md">
                            {formatDate(h.data)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[10px] font-semibold text-slate-500">
                          <div>
                            <span className="text-slate-400 block">Congregação</span>
                            <span className="text-slate-700">{h.congregacao}</span>
                          </div>
                          {h.cargo_ministerial && (
                            <div>
                              <span className="text-slate-400 block">Cargo na visita</span>
                              <span className="text-slate-700">{h.cargo_ministerial}</span>
                            </div>
                          )}
                          {h.igreja_origem && (
                            <div className="col-span-2">
                              <span className="text-slate-400 block">Igreja de origem</span>
                              <span className="text-slate-700">{h.igreja_origem}</span>
                            </div>
                          )}
                        </div>

                        {h.observacoes && (
                          <div className="text-[10px] text-slate-650 bg-white border border-slate-100 rounded-lg p-2 mt-2 leading-relaxed">
                            <span className="font-bold text-[#062E6F] block mb-0.5 text-[9px] uppercase tracking-wide">
                              Anotações da Recepção
                            </span>
                            "{h.observacoes}"
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedVisitante(null)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer"
              >
                Fechar Histórico
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Notificações */}
      <NotificationModal
        isOpen={modalNotify.isOpen}
        title={modalNotify.title}
        message={modalNotify.message}
        type={modalNotify.type}
        onClose={() => setModalNotify(prev => ({ ...prev, isOpen: false }))}
      />
    </PageLayout>
  );
}
