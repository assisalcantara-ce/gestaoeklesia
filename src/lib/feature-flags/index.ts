/**
 * Arquitetura Oficial de Feature Flags — Gestão Eklésia SaaS
 * 
 * Desacopla o controle de licenciamento do nome (slug) dos planos.
 * Toda funcionalidade premium é controlada por uma chave de Feature Flag.
 */

export type FeatureFlag =
  | 'digital_collection'        // Arrecadação Digital (PIX/QR Code/Links)
  | 'financial_module'          // Tesouraria / Financeiro Base
  | 'advanced_finance'          // Financeiro Avançado (Presidência / Consolidado)
  | 'events_module'             // Módulo de Eventos
  | 'meetings_module'           // Módulo de Reuniões
  | 'agenda_module'             // Agenda do Ministério
  | 'ebd_module'                // Escola Bíblica Dominical (EBD) completa
  | 'missions_module'           // Módulo de Missões
  | 'employees_module'          // Gestão de Funcionários & RH
  | 'ordination_module'         // Comissão & Consagração de Obreiros
  | 'kids_module'               // Área Kids & Apresentação de Crianças
  | 'presidency_module'         // Módulo Presidência & Visão Corporativa
  | 'fiscal_council_module'     // Módulo Conselho Fiscal & Auditoria de Fechamentos
  | 'accounting_module'         // Módulo Contabilidade & Prestação de Contas Oficial
  | 'student_portal'            // Portal do Aluno (EBD)
  | 'teacher_portal'            // Portal do Professor (EBD)
  | 'mobile_app'                // Aplicativo Mobile
  | 'pastor_app'                // Aplicativo do Pastor (Mobile Executivo)
  | 'whatsapp_integration'      // WhatsApp Oficial
  | 'advanced_bi'               // BI Avançado & Relatórios Executivos
  | 'integrations'              // Integrações & APIs
  | 'ai_assistant'              // Assistente de IA
  | 'digital_signature'         // Assinatura Digital
  | 'ead_courses'               // Cursos EAD
  | 'premium_events'            // Eventos Premium
  // ─── Acolhimento (planos comerciais oficiais) ───────────────────────────────
  | 'acolhimento_basico'        // Acolhimento I  — Basic: recepção, cultos, visitantes, QR Code, bot, histórico, Livro Espiritual, relatórios
  | 'acolhimento_jornada_v2';   // Acolhimento II — Starter+: módulo completo (Dashboard, Kanban, acompanhamento pastoral, Discipulado, integrações)

export interface FeatureMetadata {
  key: FeatureFlag;
  label: string;
  description: string;
  minTier: 'basic' | 'starter' | 'intermediate' | 'professional' | 'expert';
}

/**
 * ==============================================================================
 * [TEMPORÁRIO PARA TESTES]
 * Liberação provisória do módulo Eventos para o 3º plano comercial oficial ('intermediario' / Intermediário).
 * Permite a realização de testes operacionais da Central de Eventos no plano intermediário.
 * 
 * Para reverter:
 * Altere LIBERACAO_TEMPORARIA_EVENTOS_PLANO_3 para false (ou restaure a configuração padrão).
 * ==============================================================================
 */
export const LIBERACAO_TEMPORARIA_EVENTOS_PLANO_3 = true;

/**
 * [TEMPORÁRIO PARA TESTES]
 * Identifica se um plano fornecido corresponde ao 3º plano comercial oficial ('intermediario' / 'Intermediário').
 */
export function isPlanoIntermediario(plan?: any): boolean {
  if (!plan) return false;
  const slug = String(plan.slug ?? plan.plan ?? '').toLowerCase().trim();
  const name = String(plan.name ?? '').toLowerCase().trim();
  const id = String(plan.id ?? plan.subscription_plan_id ?? '').toLowerCase().trim();
  return (
    slug === 'intermediario' ||
    slug === 'intermediário' ||
    slug.includes('intermediar') ||
    name === 'intermediário' ||
    name === 'intermediario' ||
    id === '39c12fb2-dd08-4327-9411-f8bf4c0a226d'
  );
}

/**
 * Catálogo central de metadados das Features da Plataforma.
 */
export const FEATURE_CATALOG: Record<FeatureFlag, FeatureMetadata> = {
  digital_collection: {
    key: 'digital_collection',
    label: 'Arrecadação Digital',
    description: 'Links de pagamento PIX, QR Codes e conciliação bancária automática.',
    minTier: 'intermediate',
  },
  financial_module: {
    key: 'financial_module',
    label: 'Módulo Financeiro & Tesouraria',
    description: 'Gestão de caixas, lançamentos e relatórios financeiros básicos.',
    minTier: 'basic',
  },
  advanced_finance: {
    key: 'advanced_finance',
    label: 'Financeiro Avançado & Consolidado',
    description: 'Prestação de contas corporativa, auditoria e consolidado de divisões.',
    minTier: 'professional',
  },
  events_module: {
    key: 'events_module',
    label: 'Módulo de Eventos',
    description: 'Gestão de inscrições, lotes de ingressos e check-in.',
    // [TEMPORÁRIO PARA TESTES]: Provisoriamente liberado para o 3º plano comercial ('intermediate')
    minTier: LIBERACAO_TEMPORARIA_EVENTOS_PLANO_3 ? 'intermediate' : 'professional',
  },
  meetings_module: {
    key: 'meetings_module',
    label: 'Módulo de Reuniões',
    description: 'Atas de reuniões, agendamentos e quórum.',
    minTier: 'intermediate',
  },
  agenda_module: {
    key: 'agenda_module',
    label: 'Agenda do Ministério',
    description: 'Planejamento ministerial anual e calendário de atividades.',
    minTier: 'starter',
  },
  ebd_module: {
    key: 'ebd_module',
    label: 'Escola Bíblica Dominical (EBD)',
    description: 'Gestão completa da EBD: turmas, chamada, alunos, professores, relatórios e certificados.',
    minTier: 'starter',
  },
  missions_module: {
    key: 'missions_module',
    label: 'Módulo de Missões',
    description: 'Gestão de projetos missionários, missionários sustentados, eventos e arrecadações.',
    minTier: 'starter',
  },
  employees_module: {
    key: 'employees_module',
    label: 'Gestão de Funcionários & RH',
    description: 'Cadastro de funcionários, funções, controle de acesso e folha de pagamentos.',
    minTier: 'intermediate',
  },
  ordination_module: {
    key: 'ordination_module',
    label: 'Comissão & Consagração de Obreiros',
    description: 'Gestão de comissões, processos de consagração, ordenação e filiação ministerial.',
    minTier: 'intermediate',
  },
  kids_module: {
    key: 'kids_module',
    label: 'Área Kids & Apresentação de Crianças',
    description: 'Gestão infantil, registros e certificados de apresentação de crianças.',
    minTier: 'intermediate',
  },
  presidency_module: {
    key: 'presidency_module',
    label: 'Módulo Presidência & Visão Corporativa',
    description: 'Gestão da presidência, consolidados regionais, conselho fiscal e atas da diretoria.',
    minTier: 'professional',
  },
  fiscal_council_module: {
    key: 'fiscal_council_module',
    label: 'Conselho Fiscal & Auditoria de Fechamentos',
    description: 'Análise de fechamentos mensais, emissão de pareceres oficiais e auditoria do conselho fiscal.',
    minTier: 'professional',
  },
  accounting_module: {
    key: 'accounting_module',
    label: 'Contabilidade & Prestação de Contas Oficial',
    description: 'Relatórios contábeis oficiais, prestação de contas mensal, balancetes e exportação para escritórios contábeis.',
    minTier: 'professional',
  },
  student_portal: {
    key: 'student_portal',
    label: 'Portal do Aluno',
    description: 'Acesso dos alunos aos conteúdos e presença da Escola Bíblica.',
    minTier: 'starter',
  },
  teacher_portal: {
    key: 'teacher_portal',
    label: 'Portal do Professor',
    description: 'Lançamento de chamadas e gestão de turmas da EBD.',
    minTier: 'starter',
  },
  mobile_app: {
    key: 'mobile_app',
    label: 'Aplicativo Mobile',
    description: 'Acesso nativo via aplicativo para membros e liderança.',
    minTier: 'professional',
  },
  pastor_app: {
    key: 'pastor_app',
    label: 'Aplicativo do Pastor',
    description: 'Acesso executivo mobile para pastores e presidentes.',
    minTier: 'starter',
  },
  whatsapp_integration: {
    key: 'whatsapp_integration',
    label: 'Integração WhatsApp Oficial',
    description: 'Notificações automáticas e comunicação via WhatsApp.',
    minTier: 'professional',
  },
  advanced_bi: {
    key: 'advanced_bi',
    label: 'BI Avançado & Analytics',
    description: 'Painéis executivos e análises preditivas de dados.',
    minTier: 'expert',
  },
  integrations: {
    key: 'integrations',
    label: 'APIs & Webhooks de Integração',
    description: 'Acesso a APIs públicas e webhooks para sistemas externos.',
    minTier: 'professional',
  },
  ai_assistant: {
    key: 'ai_assistant',
    label: 'Assistente de IA',
    description: 'Inteligência Artificial para suporte ao gerenciamento da igreja.',
    minTier: 'expert',
  },
  digital_signature: {
    key: 'digital_signature',
    label: 'Assinatura Digital',
    description: 'Assinatura eletrônica de documentos e cartas ministeriais.',
    minTier: 'expert',
  },
  ead_courses: {
    key: 'ead_courses',
    label: 'Cursos EAD & Treinamento',
    description: 'Plataforma de ensino a distância e capacitação de obreiros.',
    minTier: 'expert',
  },
  premium_events: {
    key: 'premium_events',
    label: 'Eventos Premium & Grandes Eixos',
    description: 'Suporte a convenções regionais e eventos de grande porte.',
    minTier: 'expert',
  },
  acolhimento_basico: {
    key: 'acolhimento_basico',
    label: 'Acolhimento I (Recepção & Visitantes)',
    description: 'Recepção, cultos, visitantes, QR Code, bot, histórico, Livro Espiritual e relatórios básicos.',
    minTier: 'basic',
  },
  acolhimento_jornada_v2: {
    key: 'acolhimento_jornada_v2',
    label: 'Acolhimento II (Jornada Kanban & Pastoral)',
    description: 'Jornada em 6 etapas, Dashboard estratégica, acompanhamento pastoral, Discipulado e integrações eclesiásticas.',
    minTier: 'starter', // Starter e superiores têm Acolhimento II completo por plano
  },
};

/** Mapeamento de apelidos em português para compatibilidade com a tabela subscription_plans.modulos */
const ALIAS_MAP: Record<string, FeatureFlag> = {
  'acolhimento_basico': 'acolhimento_basico',
  'acolhimento i': 'acolhimento_basico',
  'acolhimento basico': 'acolhimento_basico',
  'acolhimento_jornada_v2': 'acolhimento_jornada_v2',
  'jornada_acolhimento': 'acolhimento_jornada_v2',
  'acolhimento_v2': 'acolhimento_jornada_v2',
  'acolhimento ii': 'acolhimento_jornada_v2',
  'acolhimento avancado': 'acolhimento_jornada_v2',
  'acolhimento avançado': 'acolhimento_jornada_v2',
  'arrecadação digital': 'digital_collection',
  'arrecadacao digital': 'digital_collection',
  'módulo financeiro': 'financial_module',
  'tesouraria': 'financial_module',
  'tesouraria i': 'financial_module',
  'tesouraria ii': 'financial_module',
  'financeiro avançado': 'advanced_finance',
  'módulo de eventos': 'events_module',
  'eventos': 'events_module',
  'agenda do ministério': 'agenda_module',
  'agenda': 'agenda_module',
  'planejamento ministerial': 'agenda_module',
  'ebd': 'ebd_module',
  'escola bíblica': 'ebd_module',
  'escola biblica': 'ebd_module',
  'escola bíblica dominical': 'ebd_module',
  'escola biblica dominical': 'ebd_module',
  'missões': 'missions_module',
  'missoes': 'missions_module',
  'módulo de missões': 'missions_module',
  'modulo de missoes': 'missions_module',
  'funcionários': 'employees_module',
  'funcionarios': 'employees_module',
  'gestão de funcionários': 'employees_module',
  'rh': 'employees_module',
  'comissão': 'ordination_module',
  'comissao': 'ordination_module',
  'consagração': 'ordination_module',
  'consagracao': 'ordination_module',
  'comissão de consagração': 'ordination_module',
  'ordenação': 'ordination_module',
  'ordenacao': 'ordination_module',
  'área kids': 'kids_module',
  'area kids': 'kids_module',
  'kids': 'kids_module',
  'apresentação de crianças': 'kids_module',
  'apresentacao de criancas': 'kids_module',
  'crianças': 'kids_module',
  'criancas': 'kids_module',
  'reuniões': 'meetings_module',
  'reunioes': 'meetings_module',
  'módulo de reuniões': 'meetings_module',
  'modulo de reunioes': 'meetings_module',
  'atas de reuniões': 'meetings_module',
  'atas de reunioes': 'meetings_module',
  'presidência': 'presidency_module',
  'presidencia': 'presidency_module',
  'módulo presidência': 'presidency_module',
  'modulo presidencia': 'presidency_module',
  'conselho fiscal': 'fiscal_council_module',
  'conselho_fiscal': 'fiscal_council_module',
  'parecer fiscal': 'fiscal_council_module',
  'auditoria fiscal': 'fiscal_council_module',
  'contabilidade': 'accounting_module',
  'módulo contabilidade': 'accounting_module',
  'modulo contabilidade': 'accounting_module',
  'prestação de contas': 'accounting_module',
  'prestacao de contas': 'accounting_module',
  'prestação de contas oficial': 'accounting_module',
  'prestacao de contas oficial': 'accounting_module',
  'portal do aluno': 'student_portal',
  'portal do professor': 'teacher_portal',
  'aplicativo mobile': 'mobile_app',
  'aplicativo do pastor': 'pastor_app',
  'app do pastor': 'pastor_app',
  'pastor_app': 'pastor_app',
  'whatsapp oficial': 'whatsapp_integration',
  'bi avançado': 'advanced_bi',
  'integrações': 'integrations',
  'assistente de ia': 'ai_assistant',
  'assinatura digital': 'digital_signature',
  'cursos ead': 'ead_courses',
  'eventos premium': 'premium_events',
};

/**
 * Identifica explicitamente se o plano corresponde ao plano comercial Junior.
 */
export function isPlanoJunior(plan?: any): boolean {
  if (!plan) return false;
  const slug = String(plan.slug ?? plan.plan ?? '').toLowerCase().trim();
  const name = String(plan.name ?? '').toLowerCase().trim();
  const id = String(plan.id ?? plan.subscription_plan_id ?? '').toLowerCase().trim();
  return (
    id === 'b958c5c1-24dc-40b2-9b89-6e576055d288' ||
    slug === 'junior' ||
    slug.includes('junior') ||
    name.includes('junior')
  );
}

/**
 * Determina o nível de capacidade do plano (Tier -1 a 4) sem acoplamento a nomes fixos de slugs.
 * -1 = plano ausente/inválido (fail-closed) ou Junior (classificação explícita independente).
 */
export function getPlanTierRank(plan?: any): number {
  if (!plan) return -1;

  if (isPlanoJunior(plan)) {
    return -1;
  }

  const modulosList: string[] = Array.isArray(plan.modulos)
    ? plan.modulos.map((m: string) => String(m).toLowerCase().trim())
    : [];

  const price = Number(plan.price_monthly ?? 0);
  const maxUsers = Number(plan.max_users ?? 0);
  const slug = String(plan.slug ?? plan.plan ?? '').toLowerCase().trim();

  // Tier 4: Expert / Enterprise / Suporte a grandes igrejas
  if (price >= 900 && !slug.includes('profissional') && !slug.includes('intermediar') || maxUsers >= 500 || slug.includes('expert') || slug.includes('enterprise')) {
    return 4;
  }

  // Tier 3: Profissional / Expansão
  if (
    !isPlanoIntermediario(plan) &&
    (
      price >= 900 ||
      slug.includes('profissional') ||
      slug.includes('professional') ||
      plan.has_modulo_eventos ||
      modulosList.includes('presidência') ||
      modulosList.includes('presidencia') ||
      modulosList.includes('conselho fiscal') ||
      modulosList.includes('conselho_fiscal') ||
      modulosList.includes('contabilidade') ||
      modulosList.includes('prestação de contas') ||
      modulosList.includes('prestacao de contas')
    )
  ) {
    return 3;
  }

  // Tier 2: Intermediário
  if (
    !slug.includes('starter') &&
    !slug.includes('basic') &&
    !slug.includes('basico') &&
    (
      isPlanoIntermediario(plan) ||
      slug.includes('intermediar') ||
      (price >= 500 && maxUsers >= 15) ||
      modulosList.includes('arrecadação digital') ||
      modulosList.includes('arrecadacao digital') ||
      modulosList.includes('funcionários') ||
      modulosList.includes('funcionarios') ||
      modulosList.includes('comissão') ||
      modulosList.includes('comissao') ||
      modulosList.includes('consagração') ||
      modulosList.includes('consagracao') ||
      modulosList.includes('área kids') ||
      modulosList.includes('area kids') ||
      modulosList.includes('kids') ||
      modulosList.includes('apresentação de crianças') ||
      modulosList.includes('apresentacao de criancas') ||
      modulosList.includes('reuniões') ||
      modulosList.includes('reunioes')
    )
  ) {
    return 2;
  }

  // Tier 1: Starter
  if (
    !slug.includes('basic') &&
    !slug.includes('basico') &&
    (
      price >= 100 ||
      maxUsers >= 3 ||
      slug.includes('starter') ||
      modulosList.includes('agenda') ||
      modulosList.includes('ebd') ||
      modulosList.includes('escola bíblica') ||
      modulosList.includes('missões') ||
      modulosList.includes('missoes')
    )
  ) {
    return 1;
  }

  // Tier 0: Básico
  return 0;
}

/**
 * Resolve todas as Feature Flags ativas para um plano.
 * Retorna um mapa completo Record<FeatureFlag, boolean> resolvido em O(1).
 */
export function resolvePlanFeatures(plan?: any): Record<FeatureFlag, boolean> {
  const tierRank = getPlanTierRank(plan);

  // Inicializa mapa base com base no Tier do Plano
  const resolved: Record<FeatureFlag, boolean> = {
    financial_module:     tierRank >= 0,
    meetings_module:      tierRank >= 2, // Intermediário e superiores
    agenda_module:        tierRank >= 1, // Starter e superiores
    ebd_module:           tierRank >= 1, // Starter e superiores
    missions_module:      tierRank >= 1, // Starter e superiores
    student_portal:       tierRank >= 1,
    teacher_portal:       tierRank >= 1,
    digital_collection:   tierRank >= 2, // Intermediário e superiores
    employees_module:     tierRank >= 2, // Intermediário e superiores
    ordination_module:    tierRank >= 2, // Intermediário e superiores
    kids_module:          tierRank >= 2, // Intermediário e superiores
    presidency_module:    tierRank >= 3, // Profissional e superiores
    fiscal_council_module:tierRank >= 3, // Profissional e superiores
    accounting_module:    tierRank >= 3, // Profissional e superiores (Básico, Starter e Intermediário = false)
    advanced_finance:     tierRank >= 3,
    // [TEMPORÁRIO PARA TESTES]: Liberado provisoriamente para o 3º plano comercial (Intermediário / Tier >= 2) e superiores
    events_module:        LIBERACAO_TEMPORARIA_EVENTOS_PLANO_3 ? (tierRank >= 2 || isPlanoIntermediario(plan)) : tierRank >= 3,
    mobile_app:           tierRank >= 3,
    pastor_app:           false, // Avaliado especificamente abaixo para os planos autorizados (Starter, Intermediário, Profissional)
    whatsapp_integration: tierRank >= 3,
    integrations:         tierRank >= 3,
    advanced_bi:          tierRank >= 4,
    ai_assistant:         tierRank >= 4,
    digital_signature:    tierRank >= 4,
    ead_courses:          tierRank >= 4,
    premium_events:       tierRank >= 4,
    // ─── Acolhimento — Matriz Comercial Oficial ─────────────────────────────────
    // Tier 0 (Basic): Acolhimento I — recepção, cultos, visitantes, QR Code, bot, histórico, Livro Espiritual, relatórios
    // Tier 1+ (Starter e superiores): Acolhimento II — módulo completo (inclui Acolhimento I)
    // Junior (bloqueado / tier < 0): sem Acolhimento
    acolhimento_basico:     tierRank >= 0, // Basic e superiores (Junior = false via isExplicitlyJunior abaixo)
    acolhimento_jornada_v2: tierRank >= 1, // Starter e superiores por plano; sobrescrito por flag de tenant abaixo
  };

  if (!plan) return resolved;

  // 1. Regra Oficial Comercial do Aplicativo do Pastor (/pastor):
  // Liberado estritamente para os planos: Starter, Intermediário e Profissional. Demais planos bloqueados.
  // IDs Oficiais:
  // - Starter:       503104e9-d532-433f-98b5-c7345152e275
  // - Intermediário: 39c12fb2-dd08-4327-9411-f8bf4c0a226d
  // - Profissional:  3eed6a7e-f5dc-42e7-a976-de79fd397f3c
  const planId = String(plan.id ?? plan.subscription_plan_id ?? '').toLowerCase().trim();
  const planSlug = String(plan.slug ?? plan.plan ?? '').toLowerCase().trim();
  const planName = String(plan.name ?? '').toLowerCase().trim();

  const isStarter =
    planId === '503104e9-d532-433f-98b5-c7345152e275' ||
    planSlug === 'starter' ||
    planSlug.includes('starter') ||
    planName.includes('starter');

  const isIntermediario =
    planId === '39c12fb2-dd08-4327-9411-f8bf4c0a226d' ||
    isPlanoIntermediario(plan) ||
    planSlug.includes('intermediar') ||
    planName.includes('intermediar');

  const isProfissional =
    planId === '3eed6a7e-f5dc-42e7-a976-de79fd397f3c' ||
    planSlug === 'profissional' ||
    planSlug === 'professional' ||
    planSlug.includes('profissional') ||
    planSlug.includes('professional') ||
    planName.includes('profissional') ||
    planName.includes('professional');

  const isExplicitlyBlocked =
    planId === '187a57b1-b4cb-4f40-8517-6527df1d10c4' || // Basic
    planId === 'b958c5c1-24dc-40b2-9b89-6e576055d288' || // Junior
    planSlug === 'basic' ||
    planSlug === 'basico' ||
    planSlug.includes('basic') ||
    planSlug.includes('basico') ||
    planSlug === 'junior' ||
    planSlug.includes('junior') ||
    planName.includes('básico') ||
    planName.includes('basico') ||
    planName.includes('junior');

  // Plano Junior: identificado explicitamente — sem módulo de Acolhimento
  const isJunior =
    planId === 'b958c5c1-24dc-40b2-9b89-6e576055d288' ||
    planSlug === 'junior' ||
    planSlug.includes('junior') ||
    planName.includes('junior');

  // Plano Basic: Acolhimento I liberado, Acolhimento II bloqueado por plano
  const isBasic =
    !isJunior && (
      planId === '187a57b1-b4cb-4f40-8517-6527df1d10c4' ||
      planSlug === 'basic' ||
      planSlug === 'basico' ||
      planSlug.includes('basic') ||
      planSlug.includes('basico') ||
      planName.includes('básico') ||
      planName.includes('basico')
    );

  // ─── Acolhimento — Regras Comerciais Definitivas ─────────────────────────
  // Junior: sem Acolhimento (bloqueia o valor padrão do tier), mas possui Tesouraria I legítima
  if (isJunior) {
    resolved.acolhimento_basico = false;
    resolved.acolhimento_jornada_v2 = false;
    resolved.financial_module = true;
  }
  // Basic: Acolhimento I apenas (recepção, cultos, visitantes, QR Code, bot, histórico, Livro Espiritual, relatórios)
  //        Acolhimento II BLOQUEADO COMERCIALMENTE — nenhuma flag de tenant pode sobrepor.
  //        Tesouraria I e Apresentação de Crianças (Secretaria II) liberadas por contrato.
  if (isBasic) {
    resolved.acolhimento_basico = true;
    resolved.acolhimento_jornada_v2 = false; // bloqueio comercial definitivo — imutável por flag
    resolved.financial_module = true;
    resolved.kids_module = true;
  }
  // Starter e superiores: Acolhimento II completo por plano (inclui Acolhimento I implicitamente)
  if (!isJunior && !isBasic && tierRank >= 1) {
    resolved.acolhimento_basico = true;
    resolved.acolhimento_jornada_v2 = true; // liberado por plano para Starter e superiores
  }

  if ((isStarter || isIntermediario || isProfissional) && !isExplicitlyBlocked) {
    resolved.pastor_app = true;
  }

  // 2. Sobrescritas por colunas explícitas no banco (se presentes)
  if (typeof plan.has_modulo_financeiro === 'boolean' && !isJunior && !isBasic) resolved.financial_module = plan.has_modulo_financeiro;
  if (typeof plan.has_modulo_financeiro_avancado === 'boolean') resolved.advanced_finance = plan.has_modulo_financeiro_avancado;
  if (typeof plan.has_modulo_eventos === 'boolean') {
    // [TEMPORÁRIO PARA TESTES]: Se a liberação provisória estiver ativa e o tenant pertencer ao 3º plano comercial (Intermediário),
    // garante acesso liberado a Eventos mesmo que a coluna has_modulo_eventos do registro no banco ainda seja false.
    if (LIBERACAO_TEMPORARIA_EVENTOS_PLANO_3 && (isPlanoIntermediario(plan) || tierRank >= 2)) {
      resolved.events_module = true;
    } else {
      resolved.events_module = plan.has_modulo_eventos;
    }
  }
  if (typeof plan.has_modulo_reunioes === 'boolean') resolved.meetings_module = plan.has_modulo_reunioes;

  // 2. Sobrescritas por array de módulos customizados (modulos: string[])
  // REGRA COMERCIAL: flags de Acolhimento são IMUTÁVEIS por tenant para Junior e Basic.
  const modulosList = Array.isArray(plan.modulos) ? plan.modulos : [];
  for (const item of modulosList) {
    const raw = String(item).trim();
    const lower = raw.toLowerCase();

    // Bloquear sobrescrita de Acolhimento II para Junior e Basic — direito comercial irrevogável
    const isAcolhimentoV2Flag =
      lower === 'acolhimento_jornada_v2' ||
      lower === 'acolhimento_v2' ||
      lower === 'jornada_acolhimento' ||
      lower === 'acolhimento ii' ||
      lower === 'acolhimento avancado' ||
      lower === 'acolhimento avançado' ||
      (lower in ALIAS_MAP && ALIAS_MAP[lower] === 'acolhimento_jornada_v2');

    if (isAcolhimentoV2Flag && (isJunior || isBasic)) {
      continue; // bloqueio comercial — ignora a flag para Junior e Basic
    }

    // Bloquear qualquer Acolhimento para Junior
    const isAcolhimentoBasicoFlag =
      lower === 'acolhimento_basico' ||
      lower === 'acolhimento i' ||
      (lower in ALIAS_MAP && ALIAS_MAP[lower] === 'acolhimento_basico');

    if ((isAcolhimentoBasicoFlag || isAcolhimentoV2Flag) && isJunior) {
      continue; // Junior não tem Acolhimento por contrato
    }

    // Se for diretamente o nome da Feature Flag
    if (lower in resolved) {
      resolved[lower as FeatureFlag] = true;
    }
    // Se for um apelido em português cadastrado
    if (lower in ALIAS_MAP) {
      resolved[ALIAS_MAP[lower]] = true;
    }
  }

  // 3. Sobrescrita de Feature Flag explícita por tenant (ministry.feature_flags ou settings)
  // REGRA COMERCIAL: Acolhimento I e II são BLOQUEADOS COMERCIALMENTE para Junior.
  //                  Acolhimento II é BLOQUEADO COMERCIALMENTE para Basic.
  //                  Nenhuma flag de tenant pode sobrepor esses direitos.
  const tenantFlags = Array.isArray(plan.feature_flags)
    ? plan.feature_flags
    : typeof plan.feature_flags === 'object' && plan.feature_flags !== null
    ? Object.keys(plan.feature_flags).filter(k => plan.feature_flags[k] === true)
    : [];

  for (const f of tenantFlags) {
    const chave = String(f).trim().toLowerCase();

    const isAcolhimentoV2 =
      chave === 'acolhimento_jornada_v2' ||
      chave === 'acolhimento_v2' ||
      chave === 'jornada_acolhimento' ||
      chave === 'acolhimento ii' ||
      (chave in ALIAS_MAP && ALIAS_MAP[chave] === 'acolhimento_jornada_v2');

    // Junior: sem Acolhimento por nenhuma flag
    if (isJunior && (isAcolhimentoV2 || chave === 'acolhimento_basico' || chave === 'acolhimento i')) continue;

    // Basic: Acolhimento II bloqueado comercialmente por qualquer flag
    if (isBasic && isAcolhimentoV2) continue;

    if (chave in resolved) {
      resolved[chave as FeatureFlag] = true;
    }
    if (chave in ALIAS_MAP) {
      resolved[ALIAS_MAP[chave]] = true;
    }
  }

  // 4. Flags booleanas diretas no objeto do tenant/plano
  // REGRA COMERCIAL: Acolhimento II não pode ser ativado por flag direta para Junior ou Basic.
  if (!isJunior && !isBasic) {
    // Starter+: flag direta pode ativar (já está ativo por plano, mas aceita sobrescrita explícita false)
    if (plan.acolhimento_jornada_v2 === false) {
      resolved.acolhimento_jornada_v2 = false; // permite desativação pontual em Starter+
    }
  }
  // Para Junior e Basic: ignorar quaisquer flags diretas de acolhimento_jornada_v2
  // O valor já foi definido pelas regras comerciais acima e é imutável.

  return resolved;
}

/**
 * Verifica se uma Feature Flag específica está habilitada para o plano informado.
 */
export function isFeatureEnabled(plan: any, feature: FeatureFlag): boolean {
  const flags = resolvePlanFeatures(plan);
  return flags[feature] ?? false;
}
