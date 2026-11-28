'use client';

import { useState, useMemo } from 'react';
import Section from '@/components/Section';
import {
  MessageSquare,
  Phone,
  Calendar,
  CheckCircle2,
  Sparkles,
  Plus,
  Clock,
  AlertCircle,
  UserCheck,
  CheckSquare,
} from 'lucide-react';
import { VisitanteDrawerData } from './VisitanteFichaDrawer';
import { CanalContatoAcolhimento, ResponsavelOpcao } from '@/types/acolhimento';

interface AcompanhamentosTabProps {
  visitantes: VisitanteDrawerData[];
  onSelectVisitante: (visitante: VisitanteDrawerData) => void;
  onRegistrarContato?: (
    visitanteId: string,
    tipoCanal: CanalContatoAcolhimento,
    resumo: string,
    detalhes?: string,
    sucesso?: boolean,
    proximaAcao?: string,
    proximaAcaoPrazo?: string
  ) => Promise<void>;
  responsaveisDisponiveis?: ResponsavelOpcao[];
}

export default function AcompanhamentosTab({
  visitantes,
  onSelectVisitante,
  onRegistrarContato,
}: AcompanhamentosTabProps) {
  const [modalNovoAcompanhamento, setModalNovoAcompanhamento] = useState(false);
  const [visitanteSelecionadoId, setVisitanteSelecionadoId] = useState('');
  const [tipoCanal, setTipoCanal] = useState<CanalContatoAcolhimento>('whatsapp');
  const [resumo, setResumo] = useState('');
  const [detalhes, setDetalhes] = useState('');
  const [sucessoContato, setSucessoContato] = useState(true);
  const [proximaAcao, setProximaAcao] = useState('');
  const [proximaAcaoPrazo, setProximaAcaoPrazo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [filtroAba, setFiltroAba] = useState<'todos' | 'pendentes' | 'atrasados' | 'com_tarefa'>('todos');

  // Notificação local
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Status de prazo
  const hoje = useMemo(() => {
    const h = new Date();
    h.setHours(0, 0, 0, 0);
    return h;
  }, []);

  // Métricas do Acompanhamento Pastoral
  const metricas = useMemo(() => {
    let pendentesHoje = 0;
    let atrasados = 0;
    let semResponsavel = 0;
    let comProximaAcao = 0;

    visitantes.forEach((v) => {
      if (!v.responsavel_id) semResponsavel++;
      if (v.proxima_acao) comProximaAcao++;
      if (v.proxima_acao_prazo) {
        const p = new Date(v.proxima_acao_prazo);
        p.setHours(0, 0, 0, 0);
        if (p < hoje) atrasados++;
        else if (p.getTime() === hoje.getTime()) pendentesHoje++;
      }
    });

    return { pendentesHoje, atrasados, semResponsavel, comProximaAcao, total: visitantes.length };
  }, [visitantes, hoje]);

  // Lista filtrada
  const visitantesFiltrados = useMemo(() => {
    return visitantes.filter((v) => {
      if (filtroAba === 'pendentes') {
        if (!v.proxima_acao_prazo) return false;
        const p = new Date(v.proxima_acao_prazo);
        p.setHours(0, 0, 0, 0);
        return p.getTime() === hoje.getTime();
      }
      if (filtroAba === 'atrasados') {
        if (!v.proxima_acao_prazo) return false;
        const p = new Date(v.proxima_acao_prazo);
        p.setHours(0, 0, 0, 0);
        return p < hoje;
      }
      if (filtroAba === 'com_tarefa') {
        return !!v.proxima_acao;
      }
      return true;
    });
  }, [visitantes, filtroAba, hoje]);

  const handleSalvarAcompanhamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resumo.trim() || !visitanteSelecionadoId) return;

    setSubmitting(true);
    try {
      if (onRegistrarContato) {
        await onRegistrarContato(
          visitanteSelecionadoId,
          tipoCanal,
          resumo,
          detalhes,
          sucessoContato,
          proximaAcao || undefined,
          proximaAcaoPrazo || undefined
        );
      }
      setFeedback({ type: 'success', msg: 'Registro pastoral salvo com sucesso na jornada do visitante.' });
      setModalNovoAcompanhamento(false);
      setResumo('');
      setDetalhes('');
      setProximaAcao('');
      setProximaAcaoPrazo('');
      setVisitanteSelecionadoId('');
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao registrar contato.';
      setFeedback({ type: 'error', msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback Operacional */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-xs font-semibold animate-fadeIn ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        </div>
      )}

      {/* Indicadores Estratégicos de Acompanhamento Pastoral */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div
          onClick={() => setFiltroAba('pendentes')}
          className={`p-4 bg-white border rounded-2xl shadow-2xs transition cursor-pointer ${
            filtroAba === 'pendentes' ? 'border-amber-400 ring-1 ring-amber-400' : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-amber-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Ações Para Hoje</span>
            <Clock className="h-4 w-4" />
          </div>
          <span className="text-2xl font-black text-slate-800">{metricas.pendentesHoje}</span>
          <p className="text-[10px] text-slate-400 mt-0.5">Contatos previstos para hoje</p>
        </div>

        <div
          onClick={() => setFiltroAba('atrasados')}
          className={`p-4 bg-white border rounded-2xl shadow-2xs transition cursor-pointer ${
            filtroAba === 'atrasados' ? 'border-rose-400 ring-1 ring-rose-400' : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-rose-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Atrasados</span>
            <AlertCircle className="h-4 w-4" />
          </div>
          <span className="text-2xl font-black text-slate-800">{metricas.atrasados}</span>
          <p className="text-[10px] text-slate-400 mt-0.5">Com prazo estourado</p>
        </div>

        <div
          onClick={() => setFiltroAba('com_tarefa')}
          className={`p-4 bg-white border rounded-2xl shadow-2xs transition cursor-pointer ${
            filtroAba === 'com_tarefa' ? 'border-blue-400 ring-1 ring-blue-400' : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-blue-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Com Próxima Ação</span>
            <CheckSquare className="h-4 w-4" />
          </div>
          <span className="text-2xl font-black text-slate-800">{metricas.comProximaAcao}</span>
          <p className="text-[10px] text-slate-400 mt-0.5">Tarefas planejadas ativas</p>
        </div>

        <div
          onClick={() => setFiltroAba('todos')}
          className={`p-4 bg-white border rounded-2xl shadow-2xs transition cursor-pointer ${
            filtroAba === 'todos' ? 'border-slate-400 ring-1 ring-slate-400' : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Sem Responsável</span>
            <UserCheck className="h-4 w-4" />
          </div>
          <span className="text-2xl font-black text-slate-800">{metricas.semResponsavel}</span>
          <p className="text-[10px] text-slate-400 mt-0.5">Visitantes aguardando cuidador</p>
        </div>
      </div>

      {/* Cabeçalho de Ações */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-blue-600" />
            Central de Contatos e Interações Pastorais
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Registro com consentimento de ligações, WhatsApp, visitas domiciliares e conversas presenciais
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalNovoAcompanhamento(true)}
          className="px-3.5 py-2 bg-[#062E6F] hover:bg-[#154A92] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Novo Contato Pastoral
        </button>
      </div>

      {/* Lista de Acompanhamentos Ativos por Visitante */}
      <Section title={`Visitantes no Escopo (${visitantesFiltrados.length})`}>
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
          {visitantesFiltrados.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs italic">
              Nenhum visitante encontrado para o filtro selecionado.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visitantesFiltrados.slice(0, 20).map((v) => {
                const isAtrasado =
                  v.proxima_acao_prazo && new Date(v.proxima_acao_prazo) < hoje;

                return (
                  <div
                    key={v.id}
                    className="p-4 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-800 text-sm">{v.nome}</span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {v.etapa_jornada}
                        </span>
                        {isAtrasado && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                            Atrasado
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-slate-500 text-[11px]">
                        <span className="flex items-center gap-1">
                          <UserCheck className="h-3 w-3 text-slate-400" />
                          {v.responsavel_nome || 'Sem cuidador'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {v.telefone || 'Sem telefone'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          Última visita: {v.data_ultima_visita ? new Date(v.data_ultima_visita).toLocaleDateString('pt-BR') : '-'}
                        </span>
                      </div>

                      {v.proxima_acao && (
                        <div className="pt-1 flex items-center gap-2 text-[11px]">
                          <span className="font-bold text-slate-600">📌 Próxima ação:</span>
                          <span className="text-slate-700">{v.proxima_acao}</span>
                          {v.proxima_acao_prazo && (
                            <span className="text-slate-400">
                              (Prazo: {new Date(v.proxima_acao_prazo).toLocaleDateString('pt-BR')})
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {v.telefone && (
                        <a
                          href={`https://wa.me/55${v.telefone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-xl text-xs transition flex items-center gap-1 cursor-pointer"
                          title="Abrir WhatsApp para conversa manual (não conta como contato registrado automaticamente)"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectVisitante(v)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
                      >
                        Ficha & Contatos
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Section>

      {/* Modal de Registro de Novo Acompanhamento Pastoral */}
      {modalNovoAcompanhamento && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-fadeIn">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Registrar Contato Pastoral Efetivo
            </h3>
            <p className="text-xs text-slate-500">
              Registros pastorais alimentam a linha do tempo da jornada e definem o histórico pastoral do visitante.
            </p>

            <form onSubmit={handleSalvarAcompanhamento} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-bold mb-1">Selecionar Visitante *</label>
                <select
                  value={visitanteSelecionadoId}
                  onChange={(e) => setVisitanteSelecionadoId(e.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                >
                  <option value="">Selecione o visitante...</option>
                  {visitantes.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nome} {v.telefone ? `(${v.telefone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Canal de Contato</label>
                  <select
                    value={tipoCanal}
                    onChange={(e) => setTipoCanal(e.target.value as CanalContatoAcolhimento)}
                    className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="ligacao">Ligação Telefônica</option>
                    <option value="visita_presencial">Visita Presencial</option>
                    <option value="visita_culto">Conversa no Culto</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-bold mb-1">Resultado do Contato</label>
                  <select
                    value={sucessoContato ? 'sim' : 'nao'}
                    onChange={(e) => setSucessoContato(e.target.value === 'sim')}
                    className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                  >
                    <option value="sim">Contato Realizado / Atendido</option>
                    <option value="nao">Não Atendeu / Sem Resposta</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">Resumo do Contato / Ação *</label>
                <input
                  type="text"
                  placeholder="Ex: Ligação de boas-vindas e oração pela família"
                  value={resumo}
                  onChange={(e) => setResumo(e.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">Detalhes Pastorais (Confidencial)</label>
                <textarea
                  rows={2}
                  placeholder="Anotações pastorais, pedidos de oração..."
                  value={detalhes}
                  onChange={(e) => setDetalhes(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Próxima Ação (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ex: Convidar para o PG / Célula"
                    value={proximaAcao}
                    onChange={(e) => setProximaAcao(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-bold mb-1">Prazo da Próxima Ação</label>
                  <input
                    type="date"
                    value={proximaAcaoPrazo}
                    onChange={(e) => setProximaAcaoPrazo(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalNovoAcompanhamento(false)}
                  disabled={submitting}
                  className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !resumo.trim() || !visitanteSelecionadoId}
                  className="px-4 py-2 bg-[#062E6F] hover:bg-[#154A92] text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Salvando...' : 'Salvar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
