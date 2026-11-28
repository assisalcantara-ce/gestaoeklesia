'use client';

import { useState } from 'react';
import CrudDrawer from '@/components/shared/CrudDrawer';
import {
  User,
  Users,
  Phone,
  MapPin,
  Clock,
  Sparkles,
  MessageSquare,
  Church,
  BookOpen,
  PauseCircle,
  PlayCircle,
  XCircle,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import {
  EtapaJornadaAcolhimento,
  SituacaoJornadaAcolhimento,
  TipoCanalContato,
  PrioridadeTarefa,
  ResponsavelOpcao,
} from '@/types/acolhimento';

export interface ContatoPastoralItem {
  id: string;
  tipo_canal: TipoCanalContato;
  data_contato: string;
  sucesso: boolean;
  resumo: string;
  detalhes?: string | null;
  realizado_por_nome?: string | null;
  proxima_acao?: string | null;
  prazo_proxima_acao?: string | null;
}

export interface TarefaPastoralItem {
  id: string;
  titulo: string;
  descricao?: string | null;
  prioridade: PrioridadeTarefa;
  status: 'pendente' | 'em_andamento' | 'concluida' | 'cancelada';
  data_limite: string;
  atribuido_a_nome?: string | null;
}

export interface VisitanteDrawerData {
  id: string;
  nome: string;
  telefone: string | null;
  cidade: string | null;
  bairro: string | null;
  igreja_origem: string | null;
  total_visitas: number;
  data_primeira_visita: string;
  data_ultima_visita: string;
  ultimo_culto: string | null;
  is_ministro: boolean;
  cargo_ministerial: string | null;
  etapa_jornada: EtapaJornadaAcolhimento;
  situacao_jornada: SituacaoJornadaAcolhimento;
  responsavel_id?: string | null;
  responsavel_nome?: string | null;
  proxima_acao?: string | null;
  proxima_acao_prazo?: string | null;
  ultimo_contato?: string | null;
  ultimo_contato_em?: string | null;
  canal_preferencial?: string;
  consentimento_lgpd?: boolean;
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
  is_membro_ativo?: boolean;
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
  historico_visitas?: Array<{
    id: string;
    data: string;
    tipo_culto: string;
    congregacao: string;
    observacoes?: string | null;
  }>;
  contatos_pastorais?: ContatoPastoralItem[];
  contatos?: ContatoPastoralItem[];
  tarefas_pastorais?: TarefaPastoralItem[];
}

interface VisitanteFichaDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  visitante: VisitanteDrawerData | null;
  onAvancarEtapa: (visitanteId: string, novaEtapa: EtapaJornadaAcolhimento, motivo?: string) => Promise<void>;
  onAtribuirResponsavel?: (visitanteId: string, responsavelId: string, responsavelNome?: string) => Promise<void>;
  onRegistrarContato?: (visitanteId: string, contato: { tipo_canal: TipoCanalContato; resumo: string; detalhes?: string; proxima_acao?: string; prazo?: string }) => Promise<void>;
  onAlterarSituacao?: (visitanteId: string, novaSituacao: SituacaoJornadaAcolhimento, motivo: string, detalhes?: string) => Promise<void>;
  onEncaminharDiscipulado?: (visitanteId: string, cpf: string, dataDecisao: string, observacoes?: string) => Promise<void>;
  onEncaminharSecretaria?: (visitanteId: string, parecerPastoral: string, origem: 'cristao_declarado' | 'discipulo_concluido') => Promise<void>;
  onEncaminharCelula?: (visitanteId: string, celulaId: string, papel?: string) => Promise<void>;
  onGerenciarTarefa?: (operacao: 'criar' | 'concluir' | 'reagendar', dados: { tarefaId?: string; titulo?: string; prioridade?: PrioridadeTarefa; dataLimite?: string; obs?: string }) => Promise<void>;
  responsaveisDisponiveis?: ResponsavelOpcao[];
  celulasDisponiveis?: Array<{ id: string; nome: string; lider_nome?: string }>;
}

const ETAPA_LABELS: Record<EtapaJornadaAcolhimento, { label: string; badge: string }> = {
  novo_visitante: { label: 'Novo Visitante', badge: 'bg-sky-50 text-sky-800 border-sky-200' },
  relacionamento: { label: 'Relacionamento', badge: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  integracao: { label: 'Integração', badge: 'bg-purple-50 text-purple-800 border-purple-200' },
  discipulado: { label: 'Discipulado', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  membresia: { label: 'Membresia', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  integrados: { label: 'Integrados', badge: 'bg-teal-50 text-teal-800 border-teal-200' },
};

export default function VisitanteFichaDrawer({
  isOpen,
  onClose,
  visitante,
  onAvancarEtapa,
  onAtribuirResponsavel,
  onRegistrarContato,
  onAlterarSituacao,
  onEncaminharDiscipulado,
  onEncaminharSecretaria,
  onEncaminharCelula,
  onGerenciarTarefa,
  responsaveisDisponiveis = [],
  celulasDisponiveis = [],
}: VisitanteFichaDrawerProps) {
  const [submitting, setSubmitting] = useState(false);
  const [modalConfirmacao, setModalConfirmacao] = useState<{
    etapaDestino: EtapaJornadaAcolhimento;
    titulo: string;
    mensagem: string;
  } | null>(null);

  // Estados para Encaminhamento a Células (Lote 06)
  const [modalCelula, setModalCelula] = useState(false);
  const [celulaSelecionadaId, setCelulaSelecionadaId] = useState('');
  const [papelCelula, setPapelCelula] = useState('participante');

  // Estados para Atribuição de Responsável
  const [novoResponsavelId, setNovoResponsavelId] = useState('');
  const [salvandoResponsavel, setSalvandoResponsavel] = useState(false);

  // Estados para Registro de Contato Pastoral
  const [mostrarNovoContato, setMostrarNovoContato] = useState(false);
  const [canalContato, setCanalContato] = useState<TipoCanalContato>('whatsapp');
  const [resumoContato, setResumoContato] = useState('');
  const [detalhesContato, setDetalhesContato] = useState('');
  const [proximaAcao, setProximaAcao] = useState('');
  const [prazoProximaAcao, setPrazoProximaAcao] = useState('');

  // Estados para Tarefas Individuais
  const [mostrarNovaTarefa, setMostrarNovaTarefa] = useState(false);
  const [tituloTarefa, setTituloTarefa] = useState('');
  const [prioridadeTarefa, setPrioridadeTarefa] = useState<PrioridadeTarefa>('media');
  const [prazoTarefa, setPrazoTarefa] = useState('');

  // Estados para Encaminhamento ao Discipulado
  const [modalDiscipulado, setModalDiscipulado] = useState(false);
  const [cpfDiscipulado, setCpfDiscipulado] = useState('');
  const [dataDecisaoFe, setDataDecisaoFe] = useState(new Date().toISOString().split('T')[0]);
  const [obsDiscipulado, setObsDiscipulado] = useState('');

  // Estados para Encaminhamento à Secretaria
  const [modalSecretaria, setModalSecretaria] = useState(false);
  const [parecerSecretaria, setParecerSecretaria] = useState('');
  const [origemSecretaria, setOrigemSecretaria] = useState<'cristao_declarado' | 'discipulo_concluido'>('cristao_declarado');

  // Estados para Alteração de Situação (Pausar / Encerrar / Reativar)
  const [modalSituacao, setModalSituacao] = useState<{
    novaSituacao: SituacaoJornadaAcolhimento;
    titulo: string;
  } | null>(null);
  const [motivoSituacao, setMotivoSituacao] = useState('desistencia');
  const [detalhesSituacao, setDetalhesSituacao] = useState('');

  if (!visitante) return null;

  const getWhatsappLink = () => {
    if (!visitante.telefone) return '#';
    const numLimpo = visitante.telefone.replace(/\D/g, '');
    const msg = `Olá, ${visitante.nome}! A Paz do Senhor. Gostaríamos de saber como você está e nos colocar à disposição para o que precisar.`;
    return `https://wa.me/55${numLimpo}?text=${encodeURIComponent(msg)}`;
  };

  const handleSolicitarAvanco = (proximaEtapa: EtapaJornadaAcolhimento) => {
    if (proximaEtapa === 'discipulado') {
      setModalDiscipulado(true);
      return;
    }

    if (proximaEtapa === 'membresia') {
      setOrigemSecretaria(visitante.etapa_jornada === 'discipulado' ? 'discipulo_concluido' : 'cristao_declarado');
      setModalSecretaria(true);
      return;
    }

    if (proximaEtapa === 'integrados') {
      if (visitante.status_secretaria !== 'admitido' && !visitante.is_membro_ativo) {
        alert('A etapa "Integrados" exige que a pessoa já tenha sido formalmente admitida e homologada como membro pela Secretaria.');
        return;
      }
    }

    // Avanço padrão
    executarTransicao(proximaEtapa);
  };

  const executarTransicao = async (etapa: EtapaJornadaAcolhimento) => {
    setSubmitting(true);
    try {
      await onAvancarEtapa(visitante.id, etapa);
      setModalConfirmacao(null);
    } finally {
      setSubmitting(false);
    }
  };

  const etapaInfo = ETAPA_LABELS[visitante.etapa_jornada] || ETAPA_LABELS.novo_visitante;

  return (
    <>
      <CrudDrawer
        isOpen={isOpen}
        onClose={onClose}
        title={visitante.nome}
        subtitle={`Ficha Pastoral • ${visitante.total_visitas} ${visitante.total_visitas === 1 ? 'visita' : 'visitas'}`}
        size="xl"
      >
        <div className="space-y-6">
          {/* Card Principal de Status e Etapa */}
          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
                Etapa na Jornada
              </span>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${etapaInfo.badge}`}>
                <span className="w-2 h-2 rounded-full bg-current" />
                {etapaInfo.label}
              </span>
            </div>

            {/* Ação rápida WhatsApp */}
            {visitante.telefone && (
              <a
                href={getWhatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
              >
                <MessageSquare className="h-4 w-4" />
                WhatsApp
              </a>
            )}
          </div>

          {/* Dados Pessoais e Contato */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-blue-600" />
              Identificação & Contato
            </h4>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Telefone</span>
                <span className="font-semibold text-slate-700 flex items-center gap-1 mt-0.5">
                  <Phone className="h-3 w-3 text-slate-400" />
                  {visitante.telefone || 'Não informado'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Bairro / Cidade</span>
                <span className="font-semibold text-slate-700 flex items-center gap-1 mt-0.5">
                  <MapPin className="h-3 w-3 text-slate-400" />
                  {visitante.bairro || visitante.cidade ? `${visitante.bairro || ''} ${visitante.cidade ? `(${visitante.cidade})` : ''}` : 'Não informado'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Igreja de Origem</span>
                <span className="font-semibold text-slate-700 flex items-center gap-1 mt-0.5">
                  <Church className="h-3 w-3 text-slate-400" />
                  {visitante.igreja_origem || 'Nenhuma / Primeira Visita'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Perfil Eclesiástico</span>
                <span className="font-semibold text-slate-700 flex items-center gap-1 mt-0.5">
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  {visitante.is_ministro ? `Ministro (${visitante.cargo_ministerial || 'Geral'})` : 'Visitante Geral'}
                </span>
              </div>
            </div>
          </div>

          {/* Quadro de Visão Eclesiástica Consolidada (360°) */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Integração Eclesiástica Consolidada (360°)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              {/* 1. Acompanhamento */}
              <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-black block">Acompanhamento</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-block ${
                  visitante.situacao_jornada === 'ativa'
                    ? 'bg-emerald-100 text-emerald-800'
                    : visitante.situacao_jornada === 'pausada'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
                }`}>
                  {visitante.situacao_jornada}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {visitante.responsavel_nome ? `Resp: ${visitante.responsavel_nome}` : 'Sem cuidador'}
                </span>
              </div>

              {/* 2. Discipulado */}
              <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-black block">Discipulado (26L)</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-block ${
                  visitante.discipulado_progresso?.licoes_concluidas === 26
                    ? 'bg-emerald-100 text-emerald-800'
                    : visitante.discipulado_progresso
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {visitante.discipulado_progresso ? `${visitante.discipulado_progresso.licoes_concluidas}/26 Lições` : 'Não iniciado'}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {visitante.discipulado_progresso ? `Fase: ${visitante.discipulado_progresso.fase.replace('_', ' ')}` : 'Decisão pendente'}
                </span>
              </div>

              {/* 3. Batismo */}
              <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-black block">Batismo</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-block ${
                  visitante.discipulado_progresso?.situacao_batismo?.toLowerCase().includes('batizado')
                    ? 'bg-emerald-100 text-emerald-800'
                    : visitante.discipulado_progresso?.fase === 'preparacao_batismo'
                    ? 'bg-cyan-100 text-cyan-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {visitante.discipulado_progresso?.situacao_batismo || 'Pendente'}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">Requisito eclesiástico</span>
              </div>

              {/* 4. Membresia */}
              <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-black block">Membresia (Secretaria)</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-block ${
                  visitante.status_secretaria === 'admitido'
                    ? 'bg-emerald-100 text-emerald-800'
                    : visitante.status_secretaria === 'em_analise'
                    ? 'bg-blue-100 text-blue-800'
                    : visitante.status_secretaria === 'pendente'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {visitante.status_secretaria ? visitante.status_secretaria.toUpperCase() : 'Não encaminhado'}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {visitante.is_membro_ativo ? 'Membro ativo' : 'Aguardando admissão'}
                </span>
              </div>

              {/* 5. Célula */}
              <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-black block">Célula / Pequeno Grupo</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-block ${
                  visitante.celula_vinculo
                    ? 'bg-purple-100 text-purple-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {visitante.celula_vinculo ? visitante.celula_vinculo.nome : 'Sem Célula'}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {visitante.celula_vinculo ? `Líder: ${visitante.celula_vinculo.lider_nome || 'Designado'}` : 'Opcional (Não bloqueia)'}
                </span>
              </div>

              {/* 6. Departamentos */}
              <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-black block">Departamentos</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase inline-block ${
                  visitante.departamentos_vinculo && visitante.departamentos_vinculo.length > 0
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {visitante.departamentos_vinculo && visitante.departamentos_vinculo.length > 0
                    ? `${visitante.departamentos_vinculo.length} setor(es)`
                    : 'Sem ministério'}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {visitante.departamentos_vinculo?.[0]?.nome || 'Opcional (Não bloqueia)'}
                </span>
              </div>
            </div>
          </div>

          {/* Vínculo com Células & Encaminhamento Oficial */}
          <div className="bg-purple-50/70 border border-purple-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-purple-950 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="h-4 w-4 text-purple-700" />
                Célula / Pequeno Grupo Oficial
              </h4>
              <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                visitante.celula_vinculo ? 'bg-purple-200 text-purple-900' : 'bg-slate-200 text-slate-700'
              }`}>
                {visitante.celula_vinculo ? 'Participante Vinculado' : 'Aguardando Encaminhamento'}
              </span>
            </div>

            {visitante.celula_vinculo ? (
              <div className="grid grid-cols-2 gap-2 text-xs text-purple-900">
                <div>
                  <span className="text-purple-600 text-[10px] font-bold uppercase block">Célula</span>
                  <span className="font-semibold">{visitante.celula_vinculo.nome}</span>
                </div>
                <div>
                  <span className="text-purple-600 text-[10px] font-bold uppercase block">Líder</span>
                  <span className="font-semibold">{visitante.celula_vinculo.lider_nome || 'Líder da Célula'}</span>
                </div>
                <div>
                  <span className="text-purple-600 text-[10px] font-bold uppercase block">Papel</span>
                  <span className="font-semibold capitalize">{visitante.celula_vinculo.papel}</span>
                </div>
                <div>
                  <span className="text-purple-600 text-[10px] font-bold uppercase block">Frequência</span>
                  <span className="font-semibold">{visitante.celula_vinculo.frequencia_percentual ? `${visitante.celula_vinculo.frequencia_percentual}%` : 'Ativo'}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-purple-800 leading-relaxed">
                Este visitante ainda não possui vínculo com uma célula. A integração em células é incentivada pela liderança pastoral, sem ser um requisito impeditivo para conclusão da jornada.
              </p>
            )}

            <div className="pt-2 flex justify-end gap-2">
              {onEncaminharCelula && (
                <button
                  type="button"
                  onClick={() => {
                    setCelulaSelecionadaId(celulasDisponiveis[0]?.id || '');
                    setModalCelula(true);
                  }}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                >
                  <Users className="h-3.5 w-3.5" />
                  {visitante.celula_vinculo ? 'Alterar Célula' : 'Encaminhar para Célula'}
                </button>
              )}
              <a
                href="/celulas"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-white hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-xl text-xs font-bold transition shadow-2xs"
              >
                Abrir Módulo Células →
              </a>
            </div>
          </div>

          {/* Vínculo com Departamentos da Secretaria */}
          <div className="bg-teal-50/70 border border-teal-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-teal-950 uppercase tracking-wider flex items-center gap-1.5">
                <Church className="h-4 w-4 text-teal-700" />
                Departamentos & Ministérios (Secretaria)
              </h4>
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-teal-200 text-teal-900">
                Oficial da Secretaria
              </span>
            </div>

            {visitante.departamentos_vinculo && visitante.departamentos_vinculo.length > 0 ? (
              <div className="space-y-1.5">
                {visitante.departamentos_vinculo.map((dep) => (
                  <div
                    key={dep.id}
                    className="p-2 bg-white/80 border border-teal-200/70 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-teal-950">{dep.nome}</span>
                      <span className="text-[10px] text-teal-600 ml-1.5 font-semibold">({dep.sigla})</span>
                    </div>
                    <span className="text-[11px] font-semibold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-lg">
                      {dep.funcao || 'Membro do Departamento'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-teal-800 leading-relaxed">
                Nenhum departamento vinculado. Vínculos e cargos ministeriais são gerenciados no módulo oficial de Secretaria → Departamentos.
              </p>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <a
                href="/secretaria/departamentos"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-white hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-bold transition shadow-2xs"
              >
                Ver Departamentos na Secretaria →
              </a>
            </div>
          </div>
          {visitante.discipulado_progresso && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-amber-700" />
                  Discipulado Oficial (26 Lições CPAD)
                </h4>
                <span className="text-xs font-black text-amber-800">
                  {visitante.discipulado_progresso.licoes_concluidas} / {visitante.discipulado_progresso.total_licoes} lições
                </span>
              </div>
              <div className="w-full bg-amber-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-amber-600 h-2 rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.round((visitante.discipulado_progresso.licoes_concluidas / visitante.discipulado_progresso.total_licoes) * 100)}%`,
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-amber-900 pt-1 border-t border-amber-200/50">
                <div>
                  <span className="text-amber-700 block text-[10px] uppercase font-bold">Turma</span>
                  <span className="font-semibold">{visitante.discipulado_progresso.turma_nome || 'Sem turma vinculada'}</span>
                </div>
                <div>
                  <span className="text-amber-700 block text-[10px] uppercase font-bold">Discipulador/Professor</span>
                  <span className="font-semibold">{visitante.discipulado_progresso.discipulador_nome || 'Não designado'}</span>
                </div>
                <div>
                  <span className="text-amber-700 block text-[10px] uppercase font-bold">Fase & Status</span>
                  <span className="font-semibold capitalize">{visitante.discipulado_progresso.fase.replace('_', ' ')} ({visitante.discipulado_progresso.status})</span>
                </div>
                <div>
                  <span className="text-amber-700 block text-[10px] uppercase font-bold">Batismo / Frequência</span>
                  <span className="font-semibold">{visitante.discipulado_progresso.situacao_batismo || 'Pendente'} • {visitante.discipulado_progresso.frequencia_percentual ? `${visitante.discipulado_progresso.frequencia_percentual}%` : '100%'}</span>
                </div>
              </div>

              {/* Botão de Acesso Direto ao Prontuário do Discípulo */}
              <div className="pt-2 flex justify-end">
                <a
                  href={`/acolhimento/discipulado?busca=${encodeURIComponent(visitante.nome)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[11px] font-bold transition shadow-2xs"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Abrir Prontuário no Discipulado →
                </a>
              </div>
            </div>
          )}

          {/* Vínculo com a Secretaria (Membresia) */}
          {(visitante.etapa_jornada === 'membresia' || visitante.status_secretaria) && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                  <Church className="h-4 w-4 text-emerald-700" />
                  Integração com Secretaria (Membresia)
                </h4>
                <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                  visitante.status_secretaria === 'admitido'
                    ? 'bg-emerald-200 text-emerald-900 border border-emerald-300'
                    : visitante.status_secretaria === 'em_analise'
                    ? 'bg-blue-100 text-blue-900 border border-blue-200'
                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                }`}>
                  {visitante.status_secretaria === 'admitido'
                    ? 'Admitido Oficialmente'
                    : visitante.status_secretaria === 'em_analise'
                    ? 'Em Análise Pastoral'
                    : 'Pendente de Homologação'}
                </span>
              </div>
              {visitante.parecer_pastoral_secretaria && (
                <p className="text-xs text-emerald-900 bg-white/70 p-2 rounded-xl border border-emerald-200/60 italic">
                  "{visitante.parecer_pastoral_secretaria}"
                </p>
              )}
              <div className="pt-1 flex items-center justify-between text-[11px] text-emerald-800">
                <span>Vínculo de membro: <strong>{visitante.member_id ? 'Identificador ativo' : 'Aguardando admissão'}</strong></span>
                <a
                  href={`/secretaria/cadastros?busca=${encodeURIComponent(visitante.nome)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline hover:text-emerald-950"
                >
                  Ver na Secretaria →
                </a>
              </div>
            </div>
          )}

          {/* Responsável Pastoral & Atribuição */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-blue-600" />
                Responsável Pastoral pelo Acompanhamento
              </h4>
              <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">
                {visitante.responsavel_nome || 'Sem responsável atribuído'}
              </span>
            </div>

            {onAtribuirResponsavel && responsaveisDisponiveis.length > 0 && (
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                <select
                  value={novoResponsavelId}
                  onChange={(e) => setNovoResponsavelId(e.target.value)}
                  className="flex-1 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-slate-50 font-medium"
                >
                  <option value="">Designar / Alterar Responsável...</option>
                  {responsaveisDisponiveis.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome} {r.cargo ? `(${r.cargo})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!novoResponsavelId || salvandoResponsavel}
                  onClick={async () => {
                    const sel = responsaveisDisponiveis.find((r) => r.id === novoResponsavelId);
                    if (!sel) return;
                    setSalvandoResponsavel(true);
                    try {
                      await onAtribuirResponsavel(visitante.id, sel.id, sel.nome);
                      setNovoResponsavelId('');
                    } finally {
                      setSalvandoResponsavel(false);
                    }
                  }}
                  className="px-3 py-1.5 bg-[#062E6F] hover:bg-[#154A92] text-white rounded-xl text-xs font-bold disabled:opacity-50 transition cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            )}
          </div>

          {/* Tarefas e Pendências Pastorais Individuais */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                Tarefas do Acolhimento
              </h4>
              {onGerenciarTarefa && (
                <button
                  type="button"
                  onClick={() => setMostrarNovaTarefa(!mostrarNovaTarefa)}
                  className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova Tarefa
                </button>
              )}
            </div>

            {/* Formulário Inline de Nova Tarefa */}
            {mostrarNovaTarefa && onGerenciarTarefa && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Título da Tarefa *</label>
                  <input
                    type="text"
                    placeholder="Ex: Entregar Bíblia de presente / Agendar visita"
                    value={tituloTarefa}
                    onChange={(e) => setTituloTarefa(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Prioridade</label>
                    <select
                      value={prioridadeTarefa}
                      onChange={(e) => setPrioridadeTarefa(e.target.value as PrioridadeTarefa)}
                      className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                    >
                      <option value="baixa">Baixa</option>
                      <option value="media">Média</option>
                      <option value="alta">Alta</option>
                      <option value="urgente">Urgente</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Prazo Limite *</label>
                    <input
                      type="date"
                      value={prazoTarefa}
                      onChange={(e) => setPrazoTarefa(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMostrarNovaTarefa(false)}
                    className="px-2.5 py-1 border border-slate-200 text-slate-600 rounded-lg font-bold text-[11px]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!tituloTarefa.trim() || !prazoTarefa || submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onGerenciarTarefa('criar', {
                          titulo: tituloTarefa,
                          prioridade: prioridadeTarefa,
                          dataLimite: prazoTarefa,
                        });
                        setTituloTarefa('');
                        setPrazoTarefa('');
                        setMostrarNovaTarefa(false);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="px-3 py-1 bg-[#062E6F] text-white rounded-lg font-bold text-[11px] disabled:opacity-50"
                  >
                    Criar Tarefa
                  </button>
                </div>
              </div>
            )}

            {/* Lista de Tarefas da Ficha */}
            {visitante.tarefas_pastorais && visitante.tarefas_pastorais.length > 0 ? (
              <div className="space-y-2">
                {visitante.tarefas_pastorais.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className={`font-bold ${t.status === 'concluida' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                        {t.titulo}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        Prazo: {t.data_limite ? new Date(t.data_limite).toLocaleDateString('pt-BR') : '-'} • Prioridade: {t.prioridade}
                      </span>
                    </div>

                    {t.status !== 'concluida' && onGerenciarTarefa && (
                      <button
                        type="button"
                        onClick={() => onGerenciarTarefa('concluir', { tarefaId: t.id })}
                        className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-[10px] font-bold border border-emerald-200 transition cursor-pointer"
                      >
                        Concluir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">Nenhuma tarefa pendente para este visitante.</p>
            )}
          </div>

          {/* Timeline de Contatos Pastorais Real */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                Linha do Tempo de Contatos Pastorais
              </h4>
              {onRegistrarContato && (
                <button
                  type="button"
                  onClick={() => setMostrarNovoContato(!mostrarNovoContato)}
                  className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo Contato
                </button>
              )}
            </div>

            {/* Formulário Inline de Novo Contato Pastoral */}
            {mostrarNovoContato && onRegistrarContato && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Canal</label>
                    <select
                      value={canalContato}
                      onChange={(e) => setCanalContato(e.target.value as any)}
                      className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="ligacao">Ligação</option>
                      <option value="visita_presencial">Visita Presencial</option>
                      <option value="visita_culto">Conversa no Culto</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Prazo Próxima Ação</label>
                    <input
                      type="date"
                      value={prazoProximaAcao}
                      onChange={(e) => setPrazoProximaAcao(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Resumo da Conversa</label>
                  <input
                    type="text"
                    placeholder="Ex: Ligação de boas-vindas e agendamento de oração"
                    value={resumoContato}
                    onChange={(e) => setResumoContato(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Próximo Passo / Ação</label>
                  <input
                    type="text"
                    placeholder="Ex: Ligar na próxima sexta para convidar para o culto"
                    value={proximaAcao}
                    onChange={(e) => setProximaAcao(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-1.5 bg-white text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMostrarNovoContato(false)}
                    className="px-2.5 py-1 border border-slate-200 text-slate-600 rounded-lg font-bold text-[11px]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!resumoContato.trim() || submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onRegistrarContato(visitante.id, {
                          tipo_canal: canalContato,
                          resumo: resumoContato,
                          detalhes: detalhesContato,
                          proxima_acao: proximaAcao,
                          prazo: prazoProximaAcao,
                        });
                        setResumoContato('');
                        setDetalhesContato('');
                        setProximaAcao('');
                        setPrazoProximaAcao('');
                        setMostrarNovoContato(false);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="px-3 py-1 bg-[#062E6F] text-white rounded-lg font-bold text-[11px] disabled:opacity-50"
                  >
                    Registrar
                  </button>
                </div>
              </div>
            )}

            {/* Lista Cronológica de Contatos */}
            {visitante.contatos_pastorais && visitante.contatos_pastorais.length > 0 ? (
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto pr-1">
                {visitante.contatos_pastorais.map((c) => (
                  <div key={c.id} className="py-2 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">{c.resumo}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(c.data_contato).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500">
                      <span className="capitalize font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                        {c.tipo_canal.replace('_', ' ')}
                      </span>
                      {c.realizado_por_nome && <span>Por: {c.realizado_por_nome}</span>}
                    </div>
                    {c.proxima_acao && (
                      <p className="text-[10px] text-amber-800 bg-amber-50/60 p-1 rounded font-medium">
                        Próxima Ação: {c.proxima_acao} {c.prazo_proxima_acao ? `(Prazo: ${new Date(c.prazo_proxima_acao).toLocaleDateString('pt-BR')})` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">Nenhum contato pastoral registrado até o momento.</p>
            )}
          </div>

          {/* Gestão de Situação (Pausar / Encerrar / Reativar) */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center justify-between">
              <span>Situação do Acompanhamento</span>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                visitante.situacao_jornada === 'ativa'
                  ? 'bg-emerald-100 text-emerald-800'
                  : visitante.situacao_jornada === 'pausada'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-rose-100 text-rose-800'
              }`}>
                {visitante.situacao_jornada}
              </span>
            </h4>

            <div className="flex flex-wrap gap-2 pt-1">
              {visitante.situacao_jornada !== 'pausada' && (
                <button
                  type="button"
                  onClick={() => setModalSituacao({ novaSituacao: 'pausada', titulo: 'Pausar Acompanhamento' })}
                  className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  Pausar
                </button>
              )}

              {visitante.situacao_jornada !== 'ativa' && (
                <button
                  type="button"
                  onClick={() => setModalSituacao({ novaSituacao: 'ativa', titulo: 'Reativar Acompanhamento' })}
                  className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Reativar
                </button>
              )}

              {visitante.situacao_jornada !== 'encerrada' && (
                <button
                  type="button"
                  onClick={() => setModalSituacao({ novaSituacao: 'encerrada', titulo: 'Encerrar Acompanhamento' })}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Encerrar
                </button>
              )}
            </div>
          </div>

          {/* Modal de Confirmação de Mudança de Situação */}
          {modalSituacao && (
            <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2 text-xs">
              <h5 className="font-bold text-slate-800">{modalSituacao.titulo}</h5>
              {modalSituacao.novaSituacao === 'encerrada' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Motivo</label>
                  <select
                    value={motivoSituacao}
                    onChange={(e) => setMotivoSituacao(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-1.5 bg-slate-50 text-xs"
                  >
                    <option value="integracao_concluida">Integração Concluída</option>
                    <option value="mudanca_cidade">Mudança de Cidade</option>
                    <option value="opcao_outra_igreja">Opção por Outra Igreja</option>
                    <option value="desistencia">Desistência / Sem Interesse</option>
                    <option value="outro">Outro Motivo</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Justificativa / Detalhes</label>
                <textarea
                  rows={2}
                  placeholder="Informe a justificativa pastoral..."
                  value={detalhesSituacao}
                  onChange={(e) => setDetalhesSituacao(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-1.5 bg-slate-50 text-xs resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalSituacao(null)}
                  className="px-2.5 py-1 border border-slate-200 text-slate-600 rounded-lg font-bold text-[11px]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!detalhesSituacao.trim() || submitting}
                  onClick={async () => {
                    if (!onAlterarSituacao) return;
                    setSubmitting(true);
                    try {
                      await onAlterarSituacao(visitante.id, modalSituacao.novaSituacao, motivoSituacao, detalhesSituacao);
                      setModalSituacao(null);
                      setDetalhesSituacao('');
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="px-3 py-1 bg-[#062E6F] text-white rounded-lg font-bold text-[11px] disabled:opacity-50"
                >
                  Confirmar
                </button>
              </div>
            </div>
          )}

          {/* Histórico de Visitas */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              Histórico de Visitas Registradas
            </h4>

            {visitante.historico_visitas && visitante.historico_visitas.length > 0 ? (
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto pr-1">
                {visitante.historico_visitas.map((visita) => (
                  <div key={visita.id} className="py-2 flex items-start justify-between text-xs">
                    <div>
                      <span className="font-semibold text-slate-800">{visita.tipo_culto}</span>
                      <span className="text-[11px] text-slate-400 block">{visita.congregacao}</span>
                      {visita.observacoes && (
                        <p className="text-[10px] text-slate-500 italic mt-0.5">{visita.observacoes}</p>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {visita.data ? new Date(visita.data).toLocaleDateString('pt-BR') : '-'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">Nenhum histórico detalhado disponível.</p>
            )}
          </div>

          {/* Botões Guiados de Transição Pastoral */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Avanço Pastoral da Jornada
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visitante.etapa_jornada === 'novo_visitante' && (
                <button
                  type="button"
                  onClick={() => handleSolicitarAvanco('relacionamento')}
                  disabled={submitting}
                  className="p-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 rounded-xl text-xs font-bold border border-indigo-200 transition text-left"
                >
                  Mover para Relacionamento →
                </button>
              )}

              {(visitante.etapa_jornada === 'novo_visitante' || visitante.etapa_jornada === 'relacionamento') && (
                <button
                  type="button"
                  onClick={() => handleSolicitarAvanco('integracao')}
                  disabled={submitting}
                  className="p-2.5 bg-purple-50 hover:bg-purple-100 text-purple-800 rounded-xl text-xs font-bold border border-purple-200 transition text-left"
                >
                  Mover para Integração →
                </button>
              )}

              {visitante.etapa_jornada === 'integracao' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSolicitarAvanco('discipulado')}
                    disabled={submitting}
                    className="p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold border border-amber-200 transition text-left"
                  >
                    🌱 Iniciar Discipulado (Novo Convertido)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSolicitarAvanco('membresia')}
                    disabled={submitting}
                    className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold border border-emerald-200 transition text-left"
                  >
                    🏛️ Encaminhar à Membresia (Cristão)
                  </button>
                </>
              )}

              {visitante.etapa_jornada === 'discipulado' && (
                <button
                  type="button"
                  onClick={() => handleSolicitarAvanco('membresia')}
                  disabled={submitting}
                  className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold border border-emerald-200 transition text-left"
                >
                  🏛️ Encaminhar à Membresia após 26 Lições
                </button>
              )}

              {visitante.etapa_jornada === 'membresia' && (
                <button
                  type="button"
                  onClick={() => handleSolicitarAvanco('integrados')}
                  disabled={submitting}
                  className="p-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-xl text-xs font-bold border border-teal-200 transition text-left col-span-2"
                >
                  ✅ Concluir Integração (Após Homologação de Membro)
                </button>
              )}
            </div>
          </div>
        </div>
      </CrudDrawer>

      {/* Modal de Confirmação de Transição Guiada */}
      {modalConfirmacao && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-fadeIn">
            <h3 className="text-base font-bold text-slate-800">{modalConfirmacao.titulo}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{modalConfirmacao.mensagem}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalConfirmacao(null)}
                className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => executarTransicao(modalConfirmacao.etapaDestino)}
                disabled={submitting}
                className="px-4 py-2 bg-[#062E6F] hover:bg-[#154A92] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
              >
                Confirmar Transição
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Encaminhamento ao Discipulado (Decisão de Fé) */}
      {modalDiscipulado && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-fadeIn">
            <div className="flex items-center gap-2 text-amber-800">
              <BookOpen className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-900">Encaminhar ao Discipulado Oficial</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Registrar decisão de fé e matricular novo convertido nas 26 lições canônicas do módulo de Discipulado.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Data da Decisão de Fé *</label>
                <input
                  type="date"
                  value={dataDecisaoFe}
                  onChange={(e) => setDataDecisaoFe(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">CPF do Novo Convertido (Opcional se já cadastrado)</label>
                <input
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpfDiscipulado}
                  onChange={(e) => setCpfDiscipulado(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Observações Pastorais</label>
                <textarea
                  rows={2}
                  placeholder="Anotações sobre a decisão de fé, aconselhamento inicial..."
                  value={obsDiscipulado}
                  onChange={(e) => setObsDiscipulado(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalDiscipulado(false)}
                className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!dataDecisaoFe || submitting}
                onClick={async () => {
                  if (!onEncaminharDiscipulado) return;
                  setSubmitting(true);
                  try {
                    await onEncaminharDiscipulado(visitante.id, cpfDiscipulado, dataDecisaoFe, obsDiscipulado);
                    setModalDiscipulado(false);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50"
              >
                Confirmar Decisão de Fé & Discipulado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Encaminhamento à Secretaria (Admissão / Membresia) */}
      {modalSecretaria && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-fadeIn">
            <div className="flex items-center gap-2 text-emerald-800">
              <Church className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-900">Encaminhar à Secretaria (Membresia)</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {origemSecretaria === 'discipulo_concluido'
                ? 'Discípulo com requisitos de conclusão cumpridos. Enviar parecer pastoral para homologação de membro pela Secretaria.'
                : 'Cristão já convertido com histórico eclesiástico. Enviar parecer pastoral para homologação direta na Secretaria.'}
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Parecer Pastoral Favorável *</label>
                <textarea
                  rows={3}
                  placeholder="Descreva a avaliação pastoral, recomendação de membresia e histórico espiritual..."
                  value={parecerSecretaria}
                  onChange={(e) => setParecerSecretaria(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalSecretaria(false)}
                className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!parecerSecretaria.trim() || submitting}
                onClick={async () => {
                  if (!onEncaminharSecretaria) return;
                  setSubmitting(true);
                  try {
                    await onEncaminharSecretaria(visitante.id, parecerSecretaria, origemSecretaria);
                    setModalSecretaria(false);
                    setParecerSecretaria('');
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50"
              >
                Enviar à Secretaria
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Encaminhamento a Células (Lote 06) */}
      {modalCelula && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-fadeIn">
            <div className="flex items-center gap-2 text-purple-800">
              <Users className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-900">Encaminhar para Célula</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vincule o visitante a uma célula oficial. O visitante será incluído no registro do pequeno grupo para comunhão e pastoreio próximo.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Selecione a Célula *</label>
                {celulasDisponiveis.length > 0 ? (
                  <select
                    value={celulaSelecionadaId}
                    onChange={(e) => setCelulaSelecionadaId(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                  >
                    {celulasDisponiveis.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} {c.lider_nome ? `(Líder: ${c.lider_nome})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                    Nenhuma célula cadastrada encontrada nesta congregação. O cadastro pode ser feito no módulo Células.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Papel no Pequeno Grupo</label>
                <select
                  value={papelCelula}
                  onChange={(e) => setPapelCelula(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2 bg-slate-50 text-xs font-medium"
                >
                  <option value="participante">Participante / Frequentador</option>
                  <option value="anfitriao">Anfitrião</option>
                  <option value="estagiario">Líder em Treinamento</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalCelula(false)}
                className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!celulaSelecionadaId || submitting}
                onClick={async () => {
                  if (!onEncaminharCelula) return;
                  setSubmitting(true);
                  try {
                    await onEncaminharCelula(visitante.id, celulaSelecionadaId, papelCelula);
                    setModalCelula(false);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50"
              >
                Confirmar Encaminhamento
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
