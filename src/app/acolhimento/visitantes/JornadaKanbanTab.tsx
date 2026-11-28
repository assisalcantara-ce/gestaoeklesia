'use client';

import { useState, useMemo } from 'react';
import {
  Search,
  ChevronRight,
  LayoutGrid,
  List,
  UserCheck,
  Clock,
  AlertCircle,
  CheckSquare,
  Users,
} from 'lucide-react';
import { EtapaJornadaAcolhimento, FiltroEquipeAcolhimento, ResponsavelOpcao } from '@/types/acolhimento';
import { VisitanteDrawerData } from './VisitanteFichaDrawer';

interface JornadaKanbanTabProps {
  visitantes: VisitanteDrawerData[];
  onSelectVisitante: (visitante: VisitanteDrawerData) => void;
  onAvancarEtapa: (visitanteId: string, novaEtapa: EtapaJornadaAcolhimento) => Promise<void>;
  congregacoes: Array<{ id: string; nome: string }>;
  isLocalUser: boolean;
  selectedCongregacao: string;
  onChangeCongregacao: (val: string) => void;
  responsaveisDisponiveis?: ResponsavelOpcao[];
  currentUserId?: string | null;
  onDistribuirResponsavel?: (jornadaIds: string[], novoResponsavelId: string, motivo?: string) => Promise<void>;
}

const COLUNAS: Array<{
  id: EtapaJornadaAcolhimento;
  titulo: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  headerBg: string;
}> = [
  { id: 'novo_visitante', titulo: 'Novo Visitante', badgeBg: 'bg-sky-100', badgeText: 'text-sky-800', borderColor: 'border-sky-300', headerBg: 'bg-sky-50/60' },
  { id: 'relacionamento', titulo: 'Relacionamento', badgeBg: 'bg-indigo-100', badgeText: 'text-indigo-800', borderColor: 'border-indigo-300', headerBg: 'bg-indigo-50/60' },
  { id: 'integracao', titulo: 'Integração', badgeBg: 'bg-purple-100', badgeText: 'text-purple-800', borderColor: 'border-purple-300', headerBg: 'bg-purple-50/60' },
  { id: 'discipulado', titulo: 'Discipulado', badgeBg: 'bg-amber-100', badgeText: 'text-amber-800', borderColor: 'border-amber-300', headerBg: 'bg-amber-50/60' },
  { id: 'membresia', titulo: 'Membresia', badgeBg: 'bg-emerald-100', badgeText: 'text-emerald-800', borderColor: 'border-emerald-300', headerBg: 'bg-emerald-50/60' },
  { id: 'integrados', titulo: 'Integrados', badgeBg: 'bg-teal-100', badgeText: 'text-teal-800', borderColor: 'border-teal-300', headerBg: 'bg-teal-50/60' },
];

export default function JornadaKanbanTab({
  visitantes,
  onSelectVisitante,
  onAvancarEtapa,
  congregacoes,
  isLocalUser,
  selectedCongregacao,
  onChangeCongregacao,
  responsaveisDisponiveis = [],
  currentUserId,
  onDistribuirResponsavel,
}: JornadaKanbanTabProps) {
  const [busca, setBusca] = useState('');
  const [situacaoFiltro, setSituacaoFiltro] = useState<string>('TODAS');
  const [filtroEquipe, setFiltroEquipe] = useState<FiltroEquipeAcolhimento>('todos');
  const [viewModeMobile, setViewModeMobile] = useState<'kanban' | 'lista'>('kanban');

  // Seleção múltipla para distribuição em lote
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalLoteOpen, setModalLoteOpen] = useState(false);
  const [responsavelLoteId, setResponsavelLoteId] = useState('');
  const [motivoLote, setMotivoLote] = useState('');
  const [loadingLote, setLoadingLote] = useState(false);

  // Status de prazo do próximo contato / ação
  const getStatusPrazo = (prazoStr?: string | null) => {
    if (!prazoStr) return null;
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const alvo = new Date(prazoStr);
    alvo.setHours(0, 0, 0, 0);

    const diffMs = alvo.getTime() - hoje.getTime();
    const diffDias = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDias < 0) return { label: 'Atrasado', color: 'bg-rose-100 text-rose-800 border-rose-200' };
    if (diffDias === 0) return { label: 'Hoje', color: 'bg-amber-100 text-amber-800 border-amber-200' };
    return { label: `Em ${diffDias}d`, color: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  // Filtragem composta
  const visitantesFiltrados = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    return visitantes.filter((v) => {
      // 1. Busca textual
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const nomeMatch = v.nome?.toLowerCase().includes(q);
        const telMatch = v.telefone?.includes(q);
        if (!nomeMatch && !telMatch) return false;
      }

      // 2. Situação da jornada
      if (situacaoFiltro !== 'TODAS' && v.situacao_jornada !== situacaoFiltro) {
        return false;
      }

      // 3. Filtros rápidos de equipe
      if (filtroEquipe === 'sem_responsavel' && v.responsavel_id) {
        return false;
      }
      if (filtroEquipe === 'meus_visitantes') {
        if (!currentUserId || v.responsavel_id !== currentUserId) return false;
      }
      if (filtroEquipe === 'atrasados') {
        if (!v.proxima_acao_prazo) return false;
        const prazo = new Date(v.proxima_acao_prazo);
        prazo.setHours(0, 0, 0, 0);
        if (prazo >= hoje) return false;
      }

      return true;
    });
  }, [visitantes, busca, situacaoFiltro, filtroEquipe, currentUserId]);

  // Agrupamento por coluna do Kanban
  const colunasData = useMemo(() => {
    const mapa: Record<EtapaJornadaAcolhimento, VisitanteDrawerData[]> = {
      novo_visitante: [],
      relacionamento: [],
      integracao: [],
      discipulado: [],
      membresia: [],
      integrados: [],
    };

    visitantesFiltrados.forEach((v) => {
      const etapa = v.etapa_jornada || 'novo_visitante';
      if (mapa[etapa]) {
        mapa[etapa].push(v);
      } else {
        mapa.novo_visitante.push(v);
      }
    });

    return mapa;
  }, [visitantesFiltrados]);

  // Contadores para os filtros de equipe
  const contadoresEquipe = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    let semResp = 0;
    let meus = 0;
    let atrasados = 0;

    visitantes.forEach((v) => {
      if (!v.responsavel_id) semResp++;
      if (currentUserId && v.responsavel_id === currentUserId) meus++;
      if (v.proxima_acao_prazo) {
        const p = new Date(v.proxima_acao_prazo);
        p.setHours(0, 0, 0, 0);
        if (p < hoje) atrasados++;
      }
    });

    return { semResp, meus, atrasados, total: visitantes.length };
  }, [visitantes, currentUserId]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelecionarTodosVisiveis = () => {
    if (selectedIds.length === visitantesFiltrados.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visitantesFiltrados.map((v) => v.id));
    }
  };

  const handleConfirmarDistribuicaoLote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!responsavelLoteId || selectedIds.length === 0 || !onDistribuirResponsavel) return;

    setLoadingLote(true);
    try {
      await onDistribuirResponsavel(selectedIds, responsavelLoteId, motivoLote);
      setSelectedIds([]);
      setModalLoteOpen(false);
      setMotivoLote('');
      setResponsavelLoteId('');
    } finally {
      setLoadingLote(false);
    }
  };

  const getProximaEtapa = (etapa: EtapaJornadaAcolhimento): EtapaJornadaAcolhimento | null => {
    switch (etapa) {
      case 'novo_visitante':
        return 'relacionamento';
      case 'relacionamento':
        return 'integracao';
      case 'integracao':
        return 'discipulado';
      case 'discipulado':
        return 'membresia';
      case 'membresia':
        return 'integrados';
      case 'integrados':
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra de Filtros de Equipe de Acolhimento */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFiltroEquipe('todos')}
            className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filtroEquipe === 'todos'
                ? 'bg-[#062E6F] text-white shadow-2xs'
                : 'bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span>Todos</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-black">
              {contadoresEquipe.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFiltroEquipe('meus_visitantes')}
            className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filtroEquipe === 'meus_visitantes'
                ? 'bg-[#062E6F] text-white shadow-2xs'
                : 'bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Meus Visitantes</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-black">
              {contadoresEquipe.meus}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFiltroEquipe('sem_responsavel')}
            className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filtroEquipe === 'sem_responsavel'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-white border border-slate-200/80 text-amber-700 hover:bg-amber-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Sem Responsável</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-black">
              {contadoresEquipe.semResp}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFiltroEquipe('atrasados')}
            className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              filtroEquipe === 'atrasados'
                ? 'bg-rose-600 text-white shadow-2xs'
                : 'bg-white border border-slate-200/80 text-rose-700 hover:bg-rose-50'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            <span>Atrasados</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/15 font-black">
              {contadoresEquipe.atrasados}
            </span>
          </button>
        </div>

        {/* Botão de Distribuição em Lote */}
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 animate-fadeIn">
            <span className="text-xs font-bold text-slate-700">
              {selectedIds.length} selecionado(s)
            </span>
            <button
              type="button"
              onClick={() => setModalLoteOpen(true)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              Atribuir Responsável em Lote
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-400 hover:text-slate-600 underline cursor-pointer"
            >
              Limpar
            </button>
          </div>
        )}
      </div>

      {/* Barra de Filtros e Busca Compacta */}
      <div className="bg-white border border-slate-200/80 p-3.5 rounded-2xl shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-2">
          <button
            type="button"
            onClick={handleSelecionarTodosVisiveis}
            className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600 transition"
            title="Selecionar/Desmarcar todos visíveis"
          >
            <CheckSquare className="h-3.5 w-3.5" />
          </button>

          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nome ou celular..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="w-full pl-8.5 pr-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            />
          </div>

          {!isLocalUser && (
            <select
              value={selectedCongregacao}
              onChange={(e) => onChangeCongregacao(e.target.value)}
              className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-slate-50 font-medium focus:bg-white"
            >
              <option value="TODAS">Todas as Congregações</option>
              {congregacoes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          )}

          <select
            value={situacaoFiltro}
            onChange={(e) => setSituacaoFiltro(e.target.value)}
            className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-slate-50 font-medium focus:bg-white"
          >
            <option value="TODAS">Todas as Situações</option>
            <option value="ativa">Ativas</option>
            <option value="pausada">Pausadas</option>
            <option value="encerrada">Encerradas</option>
          </select>
        </div>

        {/* Alternador de visualização no Mobile */}
        <div className="flex items-center justify-end gap-1.5 md:hidden">
          <button
            type="button"
            onClick={() => setViewModeMobile('kanban')}
            className={`p-1.5 rounded-lg border text-xs font-bold ${
              viewModeMobile === 'kanban' ? 'bg-[#062E6F] text-white border-[#062E6F]' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewModeMobile('lista')}
            className={`p-1.5 rounded-lg border text-xs font-bold ${
              viewModeMobile === 'lista' ? 'bg-[#062E6F] text-white border-[#062E6F]' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Visualização Alternativa em Lista para Mobile */}
      {viewModeMobile === 'lista' && (
        <div className="md:hidden space-y-2">
          {visitantesFiltrados.map((v) => (
            <div
              key={v.id}
              onClick={() => onSelectVisitante(v)}
              className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-2 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-bold text-xs text-slate-900">{v.nome}</h4>
                  <span className="text-[10px] text-slate-500">{v.telefone || 'Sem telefone'}</span>
                </div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-blue-800">
                  {v.etapa_jornada}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quadro Kanban Responsivo */}
      <div className={`overflow-x-auto pb-4 ${viewModeMobile === 'lista' ? 'hidden md:block' : 'block'}`}>
        <div className="flex gap-3.5 min-w-[1250px] items-start">
          {COLUNAS.map((col) => {
            const itens = colunasData[col.id] || [];
            const proximaEtapa = getProximaEtapa(col.id);

            return (
              <div
                key={col.id}
                className="flex-1 bg-slate-50/70 border border-slate-200/90 rounded-2xl flex flex-col min-w-[200px] max-w-[230px] overflow-hidden shadow-2xs"
              >
                {/* Cabeçalho da Coluna */}
                <div className={`p-3 border-b border-slate-200/70 ${col.headerBg} flex items-center justify-between`}>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-xs text-slate-800 tracking-tight">{col.titulo}</span>
                  </div>
                  <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${col.badgeBg} ${col.badgeText}`}>
                    {itens.length}
                  </span>
                </div>

                {/* Lista de Cards da Coluna */}
                <div className="p-2 space-y-2 min-h-[380px] max-h-[620px] overflow-y-auto">
                  {itens.length === 0 ? (
                    <div className="p-6 text-center text-slate-300 text-xs italic">
                      Nenhum visitante nesta etapa.
                    </div>
                  ) : (
                    itens.map((v) => {
                      const iniciais = v.nome
                        .split(' ')
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                        .toUpperCase();

                      const isSelected = selectedIds.includes(v.id);
                      const prazoBadge = getStatusPrazo(v.proxima_acao_prazo);

                      return (
                        <div
                          key={v.id}
                          className={`p-3 bg-white hover:bg-slate-50/80 border rounded-xl shadow-2xs transition-all group flex flex-col justify-between ${
                            isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200/80 hover:border-slate-300'
                          }`}
                        >
                          <div className="space-y-2">
                            {/* Checkbox de Seleção e Topo */}
                            <div className="flex items-start gap-2">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelect(v.id)}
                                className="mt-1 rounded text-blue-600 focus:ring-0 cursor-pointer"
                              />

                              <div
                                onClick={() => onSelectVisitante(v)}
                                className="cursor-pointer flex items-start gap-2 flex-1 min-w-0"
                              >
                                <div className="w-7 h-7 rounded-lg bg-blue-100/80 text-blue-800 flex items-center justify-center font-black text-[11px] shrink-0 border border-blue-200/60">
                                  {iniciais}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h4 className="text-xs font-bold text-slate-800 truncate group-hover:text-blue-700 transition">
                                    {v.nome}
                                  </h4>
                                  <span className="text-[10px] text-slate-400 block truncate">
                                    {v.telefone || 'Sem contato'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Responsável e Indicadores do Lote 03 */}
                            <div className="space-y-1 pt-1 border-t border-slate-100 text-[10px]">
                              <div className="flex items-center justify-between text-slate-500">
                                <span className="flex items-center gap-1 truncate max-w-[120px]">
                                  <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{v.responsavel_nome || 'Sem responsável'}</span>
                                </span>
                                {v.situacao_jornada === 'pausada' && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold uppercase text-[9px]">
                                    Pausada
                                  </span>
                                )}
                              </div>

                              {/* Próxima Ação e Prazo */}
                              {v.proxima_acao && (
                                <div className="flex items-center justify-between gap-1 pt-0.5">
                                  <span className="truncate text-slate-600 font-medium" title={v.proxima_acao}>
                                    📌 {v.proxima_acao}
                                  </span>
                                  {prazoBadge && (
                                    <span className={`px-1.5 py-0.2 rounded border font-bold text-[9px] shrink-0 ${prazoBadge.color}`}>
                                      {prazoBadge.label}
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Último Contato */}
                              {v.ultimo_contato_em && (
                                <div className="text-[9px] text-slate-400 flex items-center gap-1">
                                  <Clock className="h-2.5 w-2.5" />
                                  <span>Contato {new Date(v.ultimo_contato_em).toLocaleDateString('pt-BR')}</span>
                                </div>
                              )}
                            </div>

                            {/* Badges compactas */}
                            <div className="flex flex-wrap gap-1 pt-1">
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {v.total_visitas} {v.total_visitas === 1 ? 'visita' : 'visitas'}
                              </span>

                              {v.is_ministro && (
                                <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  👑 {v.cargo_ministerial || 'Ministro'}
                                </span>
                              )}

                              {v.discipulado_progresso && (
                                <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  🌱 {v.discipulado_progresso.licoes_concluidas}/26 lições {v.discipulado_progresso.turma_nome ? `• ${v.discipulado_progresso.turma_nome}` : ''}
                                </span>
                              )}

                              {v.status_secretaria && (
                                <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                                  v.status_secretaria === 'admitido'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : v.status_secretaria === 'em_analise'
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  🏛️ Sec: {v.status_secretaria === 'admitido' ? 'Admitido' : v.status_secretaria === 'em_analise' ? 'Em Análise' : 'Pendente'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Ação Inferior */}
                          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => onSelectVisitante(v)}
                              className="text-[10px] font-bold text-slate-500 hover:text-blue-700 transition cursor-pointer"
                            >
                              Ver Ficha
                            </button>

                            {proximaEtapa && (
                              <button
                                type="button"
                                onClick={() => onAvancarEtapa(v.id, proximaEtapa)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md transition cursor-pointer"
                                title={`Avançar para ${proximaEtapa}`}
                              >
                                Avançar
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal de Distribuição de Responsável em Lote */}
      {modalLoteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-fadeIn">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-600" />
              Atribuir Responsável em Lote
            </h3>
            <p className="text-xs text-slate-500">
              Você selecionou <strong>{selectedIds.length}</strong> visitante(s) para receber um responsável pelo acolhimento pastoral.
            </p>

            <form onSubmit={handleConfirmarDistribuicaoLote} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-600 font-bold mb-1">Novo Responsável *</label>
                <select
                  value={responsavelLoteId}
                  onChange={(e) => setResponsavelLoteId(e.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                >
                  <option value="">Selecione o membro responsável...</option>
                  {responsaveisDisponiveis.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome} {r.cargo ? `(${r.cargo})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">Motivo / Orientação (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ex: Distribuição para integração pastoral da congregação"
                  value={motivoLote}
                  onChange={(e) => setMotivoLote(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalLoteOpen(false)}
                  disabled={loadingLote}
                  className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loadingLote || !responsavelLoteId}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {loadingLote ? 'Distribuindo...' : 'Confirmar Distribuição'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
