'use client';

import { useState, useMemo } from 'react';
import Section from '@/components/Section';
import {
  Users,
  TrendingUp,
  Church,
  Clock,
  AlertCircle,
  CheckCircle2,
  PieChart as PieIcon,
  BarChart2,
  Filter,
  Layers,
  Timer,
  Network,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { EtapaJornadaAcolhimento } from '@/types/acolhimento';
import { VisitanteDrawerData } from './VisitanteFichaDrawer';
import { AcolhimentoJornadaService } from '@/services/acolhimento-jornada-service';

interface VisaoGeralTabProps {
  visitantes: VisitanteDrawerData[];
  kanbanCounts: Record<EtapaJornadaAcolhimento, number>;
  onNavigateTab: (tabId: string, filtro?: { equipe?: string; situacao?: string; busca?: string }) => void;
  congregacoes: Array<{ id: string; nome: string }>;
  isLocalUser: boolean;
}

const ETAPAS_FUNIL: Array<{
  id: EtapaJornadaAcolhimento;
  label: string;
  desc: string;
  corBadge: string;
  corCard: string;
  hex: string;
}> = [
  { id: 'novo_visitante', label: '1. Novo Visitante', desc: 'Primeiro contato no culto', corBadge: 'bg-sky-100 text-sky-800', corCard: 'border-sky-300 bg-sky-50/50', hex: '#0284c7' },
  { id: 'relacionamento', label: '2. Relacionamento', desc: 'Retornos e acompanhamento', corBadge: 'bg-indigo-100 text-indigo-800', corCard: 'border-indigo-300 bg-indigo-50/50', hex: '#4f46e5' },
  { id: 'integracao', label: '3. Integração', desc: 'Decisão de fé & acolhimento', corBadge: 'bg-purple-100 text-purple-800', corCard: 'border-purple-300 bg-purple-50/50', hex: '#9333ea' },
  { id: 'discipulado', label: '4. Discipulado', desc: '26 lições canônicas CPAD', corBadge: 'bg-amber-100 text-amber-800', corCard: 'border-amber-300 bg-amber-50/50', hex: '#d97706' },
  { id: 'membresia', label: '5. Membresia', desc: 'Parecer & Secretaria', corBadge: 'bg-emerald-100 text-emerald-800', corCard: 'border-emerald-300 bg-emerald-50/50', hex: '#059669' },
  { id: 'integrados', label: '6. Integrados', desc: 'Membros homologados', corBadge: 'bg-teal-100 text-teal-800', corCard: 'border-teal-300 bg-teal-50/50', hex: '#0d9488' },
];

const CORES_PIE = ['#0284c7', '#4f46e5', '#9333ea', '#d97706', '#059669', '#0d9488', '#e11d48'];

export default function VisaoGeralTab({
  visitantes,
  kanbanCounts,
  onNavigateTab,
  congregacoes,
  isLocalUser,
}: VisaoGeralTabProps) {
  // Filtros locais da Dashboard
  const [periodoMeses, setPeriodoMeses] = useState<'3' | '6' | '12' | 'todos'>('6');
  const [congregacaoFiltro, setCongregacaoFiltro] = useState<string>('TODAS');
  const [responsavelFiltro, setResponsavelFiltro] = useState<string>('TODOS');

  // Lista de responsáveis únicos para filtro
  const listaResponsaveis = useMemo(() => {
    const mapa = new Map<string, string>();
    visitantes.forEach((v) => {
      if (v.responsavel_id && v.responsavel_nome) {
        mapa.set(v.responsavel_id, v.responsavel_nome);
      }
    });
    return Array.from(mapa.entries()).map(([id, nome]) => ({ id, nome }));
  }, [visitantes]);

  // Visitantes filtrados conforme parâmetros da dashboard
  const visitantesDashboard = useMemo(() => {
    const agora = new Date();

    return visitantes.filter((v) => {
      if (congregacaoFiltro !== 'TODAS') {
        const matchCong = v.historico_visitas?.some((h) => h.congregacao === congregacaoFiltro);
        if (!matchCong) return false;
      }

      if (responsavelFiltro !== 'TODOS' && v.responsavel_id !== responsavelFiltro) {
        return false;
      }

      if (periodoMeses !== 'todos') {
        const meses = parseInt(periodoMeses, 10);
        const dataLimite = new Date();
        dataLimite.setMonth(agora.getMonth() - meses);
        const dtUltima = new Date(v.data_ultima_visita || v.data_primeira_visita);
        if (dtUltima < dataLimite) return false;
      }

      return true;
    });
  }, [visitantes, congregacaoFiltro, responsavelFiltro, periodoMeses]);

  // Cálculos consolidados do serviço oficial
  const metricas = useMemo(() => {
    return AcolhimentoJornadaService.calcularMetricasDashboard(visitantesDashboard);
  }, [visitantesDashboard]);

  // Dados para o Funil no gráfico de barras horizontais
  const dadosFunil = useMemo(() => {
    return ETAPAS_FUNIL.map((e) => ({
      name: e.label,
      etapaId: e.id,
      quantidade: kanbanCounts[e.id] || 0,
      fill: e.hex,
    }));
  }, [kanbanCounts]);

  // Dados para Evolução Mensal (Visitantes novos vs Retornantes)
  const dadosEvolucaoMensal = useMemo(() => {
    const mapaMeses: Record<string, { mes: string; novos: number; retornantes: number; decisoes: number }> = {};

    visitantesDashboard.forEach((v) => {
      const dtStr = v.data_ultima_visita || v.data_primeira_visita;
      if (!dtStr) return;
      const chave = dtStr.substring(0, 7); // 'YYYY-MM'
      const [ano, mes] = chave.split('-');
      const rotulo = `${mes}/${ano.slice(2)}`;

      if (!mapaMeses[chave]) {
        mapaMeses[chave] = { mes: rotulo, novos: 0, retornantes: 0, decisoes: 0 };
      }

      if (v.total_visitas <= 1) {
        mapaMeses[chave].novos++;
      } else {
        mapaMeses[chave].retornantes++;
      }

      if (v.data_decisao_fe || v.etapa_jornada === 'discipulado') {
        mapaMeses[chave].decisoes++;
      }
    });

    return Object.entries(mapaMeses)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, dados]) => dados);
  }, [visitantesDashboard]);

  // Distribuição por Congregação
  const dadosCongregacao = useMemo(() => {
    const mapa: Record<string, number> = {};

    visitantesDashboard.forEach((v) => {
      const cong = v.historico_visitas?.[0]?.congregacao || 'Geral / Matriz';
      mapa[cong] = (mapa[cong] || 0) + 1;
    });

    return Object.entries(mapa).map(([nome, valor]) => ({
      name: nome,
      value: valor,
    }));
  }, [visitantesDashboard]);

  // Motivos de Encerramento
  const dadosMotivosEncerramento = useMemo(() => {
    let mudanca = 0;
    let outraIgreja = 0;
    let desistencia = 0;
    let concluido = 0;

    visitantesDashboard.forEach((v) => {
      if (v.situacao_jornada === 'encerrada') {
        desistencia++;
      } else if (v.etapa_jornada === 'integrados') {
        concluido++;
      }
    });

    return [
      { name: 'Integrados na Membresia', value: concluido || 1 },
      { name: 'Mudança de Cidade', value: mudanca },
      { name: 'Opção por Outra Igreja', value: outraIgreja },
      { name: 'Desistência / Sem Interesse', value: desistencia },
    ].filter((item) => item.value > 0);
  }, [visitantesDashboard]);

  // Tempo Médio de Permanência por Etapa (dias)
  const dadosTempoPermanencia = useMemo(() => {
    const mapaDias: Record<string, number> = {};
    metricas.tempoMedioPorEtapa.forEach((t) => {
      mapaDias[t.etapa] = t.dias;
    });

    return [
      { etapa: 'Novo Visitante', dias: mapaDias['novo_visitante'] || 0, fill: '#0284c7' },
      { etapa: 'Relacionamento', dias: mapaDias['relacionamento'] || 0, fill: '#4f46e5' },
      { etapa: 'Integração', dias: mapaDias['integracao'] || 0, fill: '#9333ea' },
      { etapa: 'Discipulado', dias: mapaDias['discipulado'] || 0, fill: '#d97706' },
      { etapa: 'Membresia', dias: mapaDias['membresia'] || 0, fill: '#059669' },
      { etapa: 'Integrados', dias: mapaDias['integrados'] || 0, fill: '#0d9488' },
    ];
  }, [metricas.tempoMedioPorEtapa]);

  // Funil Histórico por Coorte (Safras mensais de entrada vs conversões acumuladas)
  const dadosCoortesHistoricas = useMemo(() => {
    const mapaCoortes: Record<string, { safra: string; totalEntrada: number; converteram: number; emDiscipulado: number }> = {};

    visitantesDashboard.forEach((v) => {
      const dtEntrada = v.data_primeira_visita;
      if (!dtEntrada) return;
      const chave = dtEntrada.substring(0, 7); // 'YYYY-MM'
      const [ano, mes] = chave.split('-');
      const rotulo = `${mes}/${ano.slice(2)}`;

      if (!mapaCoortes[chave]) {
        mapaCoortes[chave] = { safra: rotulo, totalEntrada: 0, converteram: 0, emDiscipulado: 0 };
      }

      mapaCoortes[chave].totalEntrada++;

      if (v.etapa_jornada === 'integrados' || v.is_membro_ativo) {
        mapaCoortes[chave].converteram++;
      }
      if (v.etapa_jornada === 'discipulado' || v.etapa_jornada === 'membresia' || v.etapa_jornada === 'integrados') {
        mapaCoortes[chave].emDiscipulado++;
      }
    });

    return Object.entries(mapaCoortes)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, dados]) => ({
        ...dados,
        taxaConversao: dados.totalEntrada > 0 ? Math.round((dados.converteram / dados.totalEntrada) * 100) : 0,
      }));
  }, [visitantesDashboard]);

  return (
    <div className="space-y-6">
      {/* Barra de Filtros Estratégicos da Dashboard */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[#062E6F]" />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Filtros Estratégicos
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Período */}
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <span>Período:</span>
            <select
              value={periodoMeses}
              onChange={(e) => setPeriodoMeses(e.target.value as any)}
              className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-slate-50 font-medium focus:bg-white"
            >
              <option value="3">Últimos 3 meses</option>
              <option value="6">Últimos 6 meses</option>
              <option value="12">Último ano</option>
              <option value="todos">Todo o histórico</option>
            </select>
          </div>

          {/* Congregação */}
          {!isLocalUser && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <span>Congregação:</span>
              <select
                value={congregacaoFiltro}
                onChange={(e) => setCongregacaoFiltro(e.target.value)}
                className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-slate-50 font-medium focus:bg-white"
              >
                <option value="TODAS">Todas</option>
                {congregacoes.map((c) => (
                  <option key={c.id} value={c.nome}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Responsável */}
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <span>Responsável:</span>
            <select
              value={responsavelFiltro}
              onChange={(e) => setResponsavelFiltro(e.target.value)}
              className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-slate-50 font-medium focus:bg-white"
            >
              <option value="TODOS">Todos os Cuidadores</option>
              {listaResponsaveis.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 1. Indicadores Estratégicos Oficiais */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        <div
          onClick={() => onNavigateTab('jornada', { equipe: 'todos' })}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-blue-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Únicos</span>
          <span className="text-xl font-black text-slate-900 mt-1">{metricas.totalUnicos}</span>
          <span className="text-[9px] text-slate-500 font-semibold mt-1">Pessoas cadastradas</span>
        </div>

        <div
          onClick={() => onNavigateTab('visitantes')}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-emerald-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">1ª Visita</span>
          <span className="text-xl font-black text-emerald-900 mt-1">{metricas.novosCount}</span>
          <span className="text-[9px] text-emerald-600 font-semibold mt-1">Novos visitantes</span>
        </div>

        <div
          onClick={() => onNavigateTab('visitantes')}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-indigo-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">Retornantes</span>
          <span className="text-xl font-black text-indigo-900 mt-1">{metricas.retornantesCount}</span>
          <span className="text-[9px] text-indigo-600 font-semibold mt-1">Taxa: {metricas.taxaRetorno}%</span>
        </div>

        <div
          onClick={() => onNavigateTab('jornada', { situacao: 'ativa' })}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-blue-500 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-blue-700 uppercase tracking-wider">Em Cuidado</span>
          <span className="text-xl font-black text-blue-900 mt-1">{metricas.emAcompanhamento}</span>
          <span className="text-[9px] text-blue-600 font-semibold mt-1">Jornadas ativas</span>
        </div>

        <div
          onClick={() => onNavigateTab('jornada')}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-purple-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-purple-700 uppercase tracking-wider">Decisões</span>
          <span className="text-xl font-black text-purple-900 mt-1">{metricas.decisoesFe}</span>
          <span className="text-[9px] text-purple-600 font-semibold mt-1">Decisões de fé</span>
        </div>

        <div
          onClick={() => onNavigateTab('jornada')}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-amber-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider">Discipulado</span>
          <span className="text-xl font-black text-amber-900 mt-1">{metricas.emDiscipulado}</span>
          <span className="text-[9px] text-amber-600 font-semibold mt-1">26 lições CPAD</span>
        </div>

        <div
          onClick={() => onNavigateTab('jornada')}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-cyan-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-cyan-700 uppercase tracking-wider">Batismo</span>
          <span className="text-xl font-black text-cyan-900 mt-1">{metricas.candidatosBatismo}</span>
          <span className="text-[9px] text-cyan-600 font-semibold mt-1">Candidatos</span>
        </div>

        <div
          onClick={() => onNavigateTab('jornada')}
          className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-2xs hover:border-teal-400 transition cursor-pointer flex flex-col justify-between"
        >
          <span className="text-[10px] font-black text-teal-700 uppercase tracking-wider">Integrados</span>
          <span className="text-xl font-black text-teal-900 mt-1">{metricas.membrosIntegrados}</span>
          <span className="text-[9px] text-teal-600 font-semibold mt-1">Membros oficiais</span>
        </div>
      </div>

      {/* 2. Central de Atenção Pastoral (Alertas Clicáveis e Carga de Trabalho) */}
      <Section title="Central de Atenção Pastoral & Alertas Críticos">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-4">
          <div
            onClick={() => onNavigateTab('acompanhamentos')}
            className="p-3.5 bg-sky-50/70 border border-sky-200/80 rounded-2xl hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-sky-800 mb-1">
              <span className="text-[11px] font-bold uppercase">Aguardando Contato</span>
              <Clock className="h-4 w-4" />
            </div>
            <span className="text-2xl font-black text-sky-950">{metricas.centralAtencao.aguardandoPrimeiroContato}</span>
            <p className="text-[10px] text-sky-700 mt-0.5">Sem nenhum contato realizado</p>
          </div>

          <div
            onClick={() => onNavigateTab('jornada', { equipe: 'sem_responsavel' })}
            className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-2xl hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-amber-800 mb-1">
              <span className="text-[11px] font-bold uppercase">Sem Responsável</span>
              <Users className="h-4 w-4" />
            </div>
            <span className="text-2xl font-black text-amber-950">{metricas.centralAtencao.semResponsavel}</span>
            <p className="text-[10px] text-amber-700 mt-0.5">Aguardando atribuição</p>
          </div>

          <div
            onClick={() => onNavigateTab('jornada', { equipe: 'atrasados' })}
            className="p-3.5 bg-rose-50/70 border border-rose-200/80 rounded-2xl hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-rose-800 mb-1">
              <span className="text-[11px] font-bold uppercase">Tarefas Atrasadas</span>
              <AlertCircle className="h-4 w-4" />
            </div>
            <span className="text-2xl font-black text-rose-950">{metricas.centralAtencao.tarefasAtrasadas}</span>
            <p className="text-[10px] text-rose-700 mt-0.5">Prazos estourados</p>
          </div>

          <div
            onClick={() => onNavigateTab('jornada')}
            className="p-3.5 bg-purple-50/70 border border-purple-200/80 rounded-2xl hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-purple-800 mb-1">
              <span className="text-[11px] font-bold uppercase">+30 Dias na Etapa</span>
              <Clock className="h-4 w-4" />
            </div>
            <span className="text-2xl font-black text-purple-950">{metricas.centralAtencao.retencaoMesmaEtapaMais30Dias}</span>
            <p className="text-[10px] text-purple-700 mt-0.5">Sem movimentação recente</p>
          </div>

          <div
            onClick={() => onNavigateTab('jornada')}
            className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-emerald-800 mb-1">
              <span className="text-[11px] font-bold uppercase">Sec. Pendente</span>
              <Church className="h-4 w-4" />
            </div>
            <span className="text-2xl font-black text-emerald-950">{metricas.centralAtencao.encaminhamentosPendentes}</span>
            <p className="text-[10px] text-emerald-700 mt-0.5">Aguardando admissão</p>
          </div>
        </div>

        {/* Carga de Trabalho por Responsável */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-blue-600" />
            Distribuição de Carga de Trabalho da Equipe
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
            {metricas.cargaPorResponsavel.slice(0, 8).map((c, idx) => (
              <div
                key={idx}
                className="p-2.5 bg-slate-50 border border-slate-200/60 rounded-xl flex items-center justify-between text-xs"
              >
                <div className="min-w-0 pr-2">
                  <span className="font-bold text-slate-800 truncate block">{c.nome}</span>
                  <span className="text-[10px] text-slate-400 block">{c.total} visitante(s)</span>
                </div>
                {c.atrasados > 0 && (
                  <span className="px-2 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-bold rounded-full">
                    {c.atrasados} atrasado(s)
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* 3. Funil de Integração e Gráficos Analíticos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico do Funil de 6 Etapas */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                Funil de Integração (6 Etapas Canônicas)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Volume atual em cada etapa da jornada</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('jornada')}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
            >
              Ver Kanban →
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosFunil} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fontWeight: 600 }} width={120} />
                <Tooltip
                  formatter={(value: any) => [`${value} pessoas`, 'Volume']}
                  contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }}
                />
                <Bar dataKey="quantidade" radius={[0, 6, 6, 0]}>
                  {dadosFunil.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico de Evolução Mensal */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-emerald-600" />
              Evolução Mensal (Novos vs Retornantes)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Histórico dos últimos meses com decisões de fé</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosEvolucaoMensal} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }} />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                <Bar dataKey="novos" name="1ª Visita" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="retornantes" name="Retornantes" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="decisoes" name="Decisões de Fé" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribuição por Congregação */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <PieIcon className="h-4 w-4 text-purple-600" />
              Distribuição por Congregação
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Proporção de visitantes e jornadas acolhidas</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dadosCongregacao}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={40}
                  dataKey="value"
                  label={({ name, percent }: any) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {dadosCongregacao.map((_, index) => (
                    <Cell key={`cell-cong-${index}`} fill={CORES_PIE[index % CORES_PIE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Motivos de Encerramento e Conclusão */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-teal-600" />
              Destinos e Conclusão do Acolhimento
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Integrados à membresia vs motivos de saída</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dadosMotivosEncerramento}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  dataKey="value"
                  label={({ name, value }: any) => `${name}: ${value}`}
                >
                  {dadosMotivosEncerramento.map((_, index) => (
                    <Cell key={`cell-motivo-${index}`} fill={CORES_PIE[(index + 3) % CORES_PIE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Tempo Médio de Permanência por Etapa */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Timer className="h-4 w-4 text-indigo-600" />
                Tempo Médio de Permanência por Etapa
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Média de dias decorridos até a transição (Geral: {metricas.mediaPermanenciaDias} dias)</p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosTempoPermanencia} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" unit=" dias" tick={{ fontSize: 11 }} />
                <YAxis dataKey="etapa" type="category" tick={{ fontSize: 10, fontWeight: 600 }} width={110} />
                <Tooltip
                  formatter={(value: any) => [`${value} dias`, 'Tempo Médio']}
                  contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }}
                />
                <Bar dataKey="dias" radius={[0, 6, 6, 0]}>
                  {dadosTempoPermanencia.map((entry, index) => (
                    <Cell key={`cell-tempo-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Funil Histórico por Coorte (Safras vs Conversões) */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Layers className="h-4 w-4 text-purple-600" />
                Funil Histórico por Coorte (Safras de Entrada)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Conversão acumulada por mês de primeiro contato</p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosCoortesHistoricas} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="safra" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: any, name: any) => [
                    name === 'taxaConversao' ? `${value}%` : `${value} pessoas`,
                    name === 'totalEntrada' ? 'Entrada (Safra)' : name === 'converteram' ? 'Integrados' : 'Discipulado/Memb.',
                  ]}
                  contentStyle={{ borderRadius: '12px', fontSize: '11px', fontWeight: 'bold' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                <Bar dataKey="totalEntrada" name="Entrada (Safra)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="emDiscipulado" name="Em Discipulado" fill="#d97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="converteram" name="Integrados" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 6. Indicadores de Integração Eclesiástica nos Membros Integrados */}
      <div className="bg-gradient-to-r from-slate-900 via-[#062E6F] to-slate-900 rounded-3xl p-6 text-white shadow-lg space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2 text-white">
              <Network className="h-5 w-5 text-teal-400" />
              Engajamento Eclesiástico dos Membros Integrados
            </h3>
            <p className="text-xs text-blue-200 mt-0.5">
              Adesão aos pilares de Células e Departamentos após conclusão do acolhimento
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold bg-white/10 px-3.5 py-1.5 rounded-full border border-white/15">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{metricas.membrosIntegrados} Membro(s) Integrado(s)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-1">
          <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
            <span className="text-xs text-blue-200 uppercase font-black tracking-wider block">Em Células</span>
            <span className="text-3xl font-black text-white mt-1 block">{metricas.taxaIntegradosEmCelula}%</span>
            <p className="text-[11px] text-blue-300 mt-1">Participam ativamente de pequenos grupos</p>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
            <span className="text-xs text-blue-200 uppercase font-black tracking-wider block">Em Departamentos</span>
            <span className="text-3xl font-black text-white mt-1 block">{metricas.taxaIntegradosEmDepartamento}%</span>
            <p className="text-[11px] text-blue-300 mt-1">Atuando em ministérios da Secretaria</p>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
            <span className="text-xs text-blue-200 uppercase font-black tracking-wider block">Permanência Média</span>
            <span className="text-3xl font-black text-white mt-1 block">{metricas.mediaPermanenciaDias} <span className="text-base font-normal">dias</span></span>
            <p className="text-[11px] text-blue-300 mt-1">Duração da acolhida até a integração final</p>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
            <span className="text-xs text-blue-200 uppercase font-black tracking-wider block">Retenção de Visitantes</span>
            <span className="text-3xl font-black text-white mt-1 block">{metricas.taxaRetorno}%</span>
            <p className="text-[11px] text-blue-300 mt-1">Visitantes que retornaram pelo menos uma vez</p>
          </div>
        </div>
      </div>
    </div>
  );
}
