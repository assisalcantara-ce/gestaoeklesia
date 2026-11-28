/**
-- Gestão Eklésia — Tipos do Módulo Acolhimento > Visitantes (Lote 01)
*/

export type EtapaJornadaAcolhimento =
  | 'novo_visitante'
  | 'relacionamento'
  | 'integracao'
  | 'discipulado'
  | 'membresia'
  | 'integrados';

export type SituacaoJornadaAcolhimento = 'ativa' | 'pausada' | 'encerrada';

export type CanalPreferencial = 'whatsapp' | 'ligacao' | 'presencial' | 'email' | 'indiferente';

export type TipoCanalContato =
  | 'whatsapp'
  | 'ligacao'
  | 'visita_presencial'
  | 'visita_culto'
  | 'mensagem_sms'
  | 'email'
  | 'outro';

export type PrioridadeTarefa = 'baixa' | 'media' | 'alta' | 'urgente';

export type StatusTarefa = 'pendente' | 'em_andamento' | 'concluida' | 'cancelada';

export type MotivoEncerramentoJornada =
  | 'integracao_concluida'
  | 'mudanca_cidade'
  | 'opcao_outra_igreja'
  | 'desistencia'
  | 'desconhecido'
  | 'outro';

export interface AcolhimentoVisitante {
  id: string;
  ministry_id: string;
  congregacao_origem_id?: string | null;
  nome: string;
  telefone?: string | null;
  telefone_normalizado?: string | null;
  email?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  igreja_origem?: string | null;
  is_cristao_declarado: boolean;
  canal_preferencial: CanalPreferencial;
  horario_preferencial?: string | null;
  consentimento_lgpd: boolean;
  data_consentimento: string;
  member_id?: string | null;
  observacoes?: string | null;
  created_at: string;
  updated_at: string;
}

export type StatusSecretariaAcolhimento = 'pendente' | 'em_analise' | 'admitido' | 'rejeitado';

export interface AcolhimentoJornada {
  id: string;
  ministry_id: string;
  congregacao_id?: string | null;
  visitante_id: string;
  culto_visitante_origem_id?: string | null;
  responsavel_id?: string | null;
  etapa: EtapaJornadaAcolhimento;
  situacao: SituacaoJornadaAcolhimento;
  discipulado_jornada_id?: string | null;
  member_id?: string | null;
  status_secretaria?: StatusSecretariaAcolhimento | null;
  encaminhado_secretaria_em?: string | null;
  encerrado_por?: string | null;
  data_decisao_fe?: string | null;
  parecer_pastoral_secretaria?: string | null;
  celula_id?: string | null;
  celula_encaminhado_em?: string | null;
  celula_papel?: string | null;
  data_inicio: string;
  data_ultimo_contato?: string | null;
  proxima_acao_descricao?: string | null;
  proxima_acao_prazo?: string | null;
  motivo_encerramento?: MotivoEncerramentoJornada | null;
  detalhes_encerramento?: string | null;
  encerrado_em?: string | null;
  observacoes?: string | null;
  created_at: string;
  updated_at: string;
  
  // Relações em consultas compostas
  visitante?: AcolhimentoVisitante;
  responsavel?: {
    id: string;
    name: string;
    phone?: string | null;
    celular?: string | null;
  } | null;
  congregacao?: {
    id: string;
    nome: string;
  } | null;
  discipulado_progresso?: {
    fase: string;
    status: string;
    licoes_concluidas: number;
    total_licoes: number; // 26 lições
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

export interface AcolhimentoContato {
  id: string;
  ministry_id: string;
  congregacao_id?: string | null;
  jornada_id: string;
  visitante_id: string;
  realizado_por_id?: string | null;
  tipo_canal: TipoCanalContato;
  data_contato: string;
  sucesso_contato: boolean;
  resumo: string;
  detalhes?: string | null;
  precisa_retorno: boolean;
  data_prevista_retorno?: string | null;
  created_at: string;
}

export interface AcolhimentoTarefa {
  id: string;
  ministry_id: string;
  congregacao_id?: string | null;
  jornada_id: string;
  titulo: string;
  descricao?: string | null;
  atribuido_a_id?: string | null;
  prioridade: PrioridadeTarefa;
  status: StatusTarefa;
  data_limite: string;
  concluida_em?: string | null;
  concluida_por?: string | null;
  observacoes_conclusao?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ValidacaoTransicaoEtapa {
  permitido: boolean;
  codigo?: string;
  motivo?: string;
  acaoRecomendada?: 'encaminhar_secretaria' | 'iniciar_discipulado' | 'manter_relacionamento';
}

export type CanalContatoAcolhimento = TipoCanalContato;
export type FiltroEquipeAcolhimento = 'todos' | 'meus_visitantes' | 'sem_responsavel' | 'atrasados';

export interface ResponsavelOpcao {
  id: string;
  nome: string;
  cargo?: string | null;
  congregacao_id?: string | null;
  congregacao_nome?: string | null;
}

