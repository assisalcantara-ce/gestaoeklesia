export interface NavigationItem {
  id: string;
  label: string;
  icon: string;
  path: string;
  modulo?: string;
  planFeature?: string;
  featureFlag?: string;
  ebdMenu?: boolean;
  submenu?: {
    id: string;
    label: string;
    icon: string;
    path: string;
    modulo?: string;
    planFeature?: string;
    featureFlag?: string;
  }[];
}

export interface NavigationGroup {
  groupName: string;
  items: NavigationItem[];
}

export const NAVIGATION_STRUCTURE: NavigationGroup[] = [
  {
    groupName: "GERAL",
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: '📊', path: '/dashboard', modulo: 'dashboard' },
      { id: 'agenda', label: 'Agenda', icon: '📅', path: '/agenda', modulo: 'agenda', featureFlag: 'agenda_module' },
      {
        id: 'configuracoes',
        label: 'Configurações',
        icon: '⚙️',
        path: '/configuracoes',
        modulo: 'configuracoes',
        submenu: [
          { id: 'config-geral', label: 'Geral', icon: '⚙️', path: '/configuracoes' },
          { id: 'config-cartoes', label: 'Cartões', icon: '🎫', path: '/configuracoes/cartoes' },
          { id: 'certificados', label: 'Certificados', icon: '🎓', path: '/configuracoes/certificados', modulo: 'configuracoes' },
          { id: 'config-cartas', label: 'Cartas e Declarações', icon: '📜', path: '/configuracoes/cartas', modulo: 'configuracoes' },
          { id: 'ativar-fluxo', label: 'Ativar Fluxo', icon: '🔄', path: '/secretaria/ativar-fluxo' },
          { id: 'usuarios', label: 'Usuários', icon: '👤', path: '/usuarios', modulo: 'usuarios' },
        ]
      },
    ]
  },
  {
    groupName: "SECRETARIA",
    items: [
      { id: 'membros', label: 'Membros', icon: '👥', path: '/secretaria/membros', modulo: 'secretaria' },
      { id: 'escala-pregadores', label: 'Escala de Pregadores', icon: '🎙️', path: '/secretaria/escala-pregadores', modulo: 'secretaria_local' },
      { id: 'departamentos', label: 'Departamentos', icon: '🏷️', path: '/secretaria/departamentos', modulo: 'secretaria_local' },
      { id: 'apresentacao-criancas', label: 'Apresentação de Crianças', icon: '🧒', path: '/secretaria/apresentacao-criancas', modulo: 'secretaria_local', featureFlag: 'kids_module', planFeature: 'has_modulo_kids' },
      { id: 'batismo-aguas', label: 'Batismo nas Águas', icon: '✝️', path: '/secretaria/batismo-aguas', modulo: 'secretaria_local' },
      { id: 'casamento', label: 'Casamento', icon: '💍', path: '/secretaria/casamento', modulo: 'gestao' },
      { id: 'cartas', label: 'Cartas e Declarações', icon: '📜', path: '/secretaria/cartas', modulo: 'gestao' },
      { id: 'cartas-pedidos', label: 'Pedidos de Cartas', icon: '✉️', path: '/secretaria/cartas/pedidos', modulo: 'secretaria_local' },
      { id: 'relatorios-secretaria', label: 'Relatórios', icon: '📋', path: '/secretaria/relatorios', modulo: 'gestao' },
      { id: 'funcionarios', label: 'Funcionários', icon: '👔', path: '/secretaria/funcionarios', modulo: 'funcionarios', featureFlag: 'employees_module', planFeature: 'has_modulo_funcionarios' },
      { id: 'achados-perdidos', label: 'Achados e Perdidos', icon: '🔍', path: '/secretaria/achados-perdidos', modulo: 'gestao' },
      { id: 'sorteios', label: 'Sorteios', icon: '🎰', path: '/secretaria/sorteios', modulo: 'secretaria_local' },
      {
        id: 'comissao',
        label: 'Comissão',
        icon: '👥',
        path: '/comissao',
        modulo: 'comissao',
        featureFlag: 'ordination_module',
        planFeature: 'has_modulo_comissao',
        submenu: [
          { id: 'comissoes', label: 'Comissões', icon: '👥', path: '/comissao', modulo: 'gestao', featureFlag: 'ordination_module', planFeature: 'has_modulo_comissao' },
          { id: 'consagracao', label: 'Consagração (obreiros)', icon: '🙏', path: '/secretaria/consagracao', featureFlag: 'ordination_module', planFeature: 'has_modulo_comissao' },
        ]
      },
    ]
  },
  {
    groupName: "FINANCEIRO",
    items: [
      {
        id: 'tesouraria',
        label: 'Tesouraria',
        icon: '💰',
        path: '/tesouraria',
        modulo: 'tesouraria',
      },
      {
        id: 'presidencia',
        label: 'Presidência',
        icon: '👑',
        path: '/presidencia',
        modulo: 'presidencia',
        featureFlag: 'presidency_module',
        planFeature: 'has_modulo_presidencial',
        submenu: [
          { id: 'presidencia-geral', label: 'Central de Decisões', icon: '📋', path: '/presidencia', modulo: 'presidencia', featureFlag: 'presidency_module', planFeature: 'has_modulo_presidencial' },
          { id: 'consolidado-financeiro', label: 'Consolidado Financeiro', icon: '🏛️', path: '/presidencia/consolidado', modulo: 'consolidado_financeiro', featureFlag: 'presidency_module', planFeature: 'has_modulo_presidencial' },
          { id: 'prestacao-contas-oficial', label: 'Prestação de Contas Oficial', icon: '📋', path: '/presidencia/prestacao-contas-oficial', modulo: 'consolidado_financeiro', featureFlag: 'accounting_module', planFeature: 'has_modulo_contabilidade' },
          { id: 'conselho-fiscal', label: 'Conselho Fiscal', icon: '⚖️', path: '/presidencia/conselho-fiscal', modulo: 'conselho_fiscal', featureFlag: 'fiscal_council_module', planFeature: 'has_modulo_conselho_fiscal' },
        ]
      },
      { id: 'financeiro', label: 'Financeiro', icon: '💳', path: '/financeiro', modulo: 'financeiro' },
      { id: 'geolocalizacao', label: 'Geolocalização', icon: '📍', path: '/geolocalizacao', modulo: 'geolocalizacao' },
      { id: 'auditoria', label: 'Auditoria', icon: '✅', path: '/auditoria', modulo: 'auditoria' },
    ]
  },
  {
    groupName: "ACOLHIMENTO",
    items: [
      // Acolhimento I (Basic+): cultos, visitantes, histórico, Livro Espiritual, relatórios
      { id: 'cultos', label: 'Cultos', icon: '⛪', path: '/secretaria/cultos', modulo: 'gestao', featureFlag: 'acolhimento_basico' },
      { id: 'visitantes', label: 'Visitantes', icon: '👥', path: '/acolhimento/visitantes', modulo: 'secretaria_local', featureFlag: 'acolhimento_basico' },
      { id: 'relatorio-espiritual', label: 'Livro Espiritual', icon: '🕊️', path: '/secretaria/relatorio-espiritual', modulo: 'gestao', featureFlag: 'acolhimento_basico' },
      { id: 'relatorios-acolhimento', label: 'Relatórios', icon: '📋', path: '/acolhimento/relatorios', modulo: 'gestao', featureFlag: 'acolhimento_basico' },
      // Acolhimento II (Starter+): Discipulado e jornada avançada
      { id: 'discipulado', label: 'Discipulado', icon: '🌱', path: '/acolhimento/discipulado', modulo: 'secretaria_local', featureFlag: 'acolhimento_jornada_v2' },
    ]
  },
  {
    groupName: "CÉLULAS",
    items: [
      { id: 'celulas', label: 'Células', icon: '🏠', path: '/celulas', modulo: 'secretaria_local' },
    ]
  },
  {
    groupName: "ENSINO",
    items: [
      {
        id: 'ebd',
        label: 'EBD',
        icon: '📖',
        path: '/ebd/dashboard/geral',
        modulo: 'ebd',
        ebdMenu: true,
        featureFlag: 'ebd_module',
        planFeature: 'has_modulo_ebd',
      },
    ]
  },
  {
    groupName: "EVENTOS",
    items: [
      { id: 'eventos', label: 'Eventos', icon: '📅', path: '/eventos', modulo: 'eventos', featureFlag: 'events_module', planFeature: 'has_modulo_eventos' },
    ]
  },
  {
    groupName: "ADMINISTRAÇÃO",
    items: [
      { id: 'suporte', label: 'Suporte', icon: '🎫', path: '/suporte', modulo: 'suporte' },
      { id: 'reunioes', label: 'Reuniões', icon: '🤝', path: '/reunioes', modulo: 'reunioes', featureFlag: 'meetings_module', planFeature: 'has_modulo_reunioes' },
      { id: 'missoes', label: 'Missões', icon: '✈️', path: '/missoes', modulo: 'missoes', featureFlag: 'missions_module', planFeature: 'has_modulo_missoes' },
      { id: 'patrimonio', label: 'Patrimônio', icon: '🏢', path: '/patrimonio', modulo: 'patrimonio' },
    ]
  }
];
