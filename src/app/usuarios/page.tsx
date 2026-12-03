'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useState } from 'react';
import { useRequireSupabaseAuth } from '@/hooks/useRequireSupabaseAuth';
import { useRequireModulo } from '@/hooks/useRequireModulo';
import { createClient } from '@/lib/supabase-client';
import { useAuditLog } from '@/hooks/useAuditLog';
import { useUserContext } from '@/hooks/useUserContext';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { JUNIOR_ALLOWED_PROFILES, BASIC_ALLOWED_PROFILES } from '@/lib/plan-permissions';
import { type NivelAcesso as NivelAcessoRole } from '@/lib/access-control';

interface Usuario {
  id: string;
  nome: string;
  email: string;
  email_confirmed?: boolean;
  nivel: NivelAcessoRole;
  congregacao?: string;
  congregacao_id?: string | null;
  supervisao?: string;
  supervisao_id?: string | null;
  status: 'ativo' | 'inativo';
}

interface NivelAcesso {
  id: string;
  nome: string;
  descricao: string;
  icon: string;
  cor: string;
}

interface CongregacaoOption {
  id: string;
  nome: string;
}

interface SupervisaoOption {
  id: string;
  nome: string;
}

export default function UsuariosPage() {
  const { loading: authLoading } = useRequireSupabaseAuth();
  const { bloqueado } = useRequireModulo('usuarios');
  const userCtx = useUserContext();
  const supabase = useMemo(() => createClient(), []);
  const planFeatures = usePlanFeatures();
  const { registrarAcao } = useAuditLog();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [usuariosLoading, setUsuariosLoading] = useState(true);
  const [usuariosError, setUsuariosError] = useState('');
  const [congregacoes, setCongregacoes] = useState<CongregacaoOption[]>([]);
  const [congregacoesLoading, setCongregacoesLoading] = useState(true);
  const [supervisoes, setSupervisoes] = useState<SupervisaoOption[]>([]);
  const [supervisoesLoading, setSupervisoesLoading] = useState(true);
  const [formData, setFormData] = useState({
    nome: '',
    email: '',
    nivel: '',
    congregacao_id: '',
    supervisao_id: '',
    senha: '',
    confirmar_senha: '',
  });
  const [formError, setFormError] = useState('');
  const [formStatus, setFormStatus] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [usuarioParaRemover, setUsuarioParaRemover] = useState<Usuario | null>(null);
  const [removendoUsuario, setRemovendoUsuario] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [editEmailConfirmed, setEditEmailConfirmed] = useState(true);
  const [editOriginalStatus, setEditOriginalStatus] = useState<'ativo' | 'inativo'>('ativo');
  const [editData, setEditData] = useState({
    user_id: '',
    nome: '',
    email: '',
    nivel: '',
    congregacao_id: '',
    supervisao_id: '',
    status: 'ativo',
    senha: '',
    confirmar_senha: '',
  });

  const [showForm, setShowForm] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);
  const [filtroNivel, setFiltroNivel] = useState('');
  const [busca, setBusca] = useState('');
  const itemsPerPage = 10;

  const [maxUsuarios, setMaxUsuarios] = useState<number>(1);
  const limiteUsuarios = maxUsuarios;
  const totalUsuarios = usuarios.length;
  const limiteAtingido = totalUsuarios >= limiteUsuarios;

  // LEGADO (Perfis 2.3): O perfil "financeiro" está descontinuado para novos cadastros.
  // Ocultado do formulário de criação de usuários e do dashboard de métricas, mas mantido para compatibilidade.
  const nivelAcessoInfo: (NivelAcesso & { categoria: string; legacy?: boolean })[] = [
    {
      id: 'administrador',
      nome: 'Administrador',
      categoria: 'Administração',
      descricao: 'Acesso total a todos os recursos do sistema',
      icon: '👑',
      cor: 'bg-purple-100 border-purple-300',
    },
    {
      id: 'equipe_ti',
      nome: 'Equipe de TI',
      categoria: 'Administração',
      descricao: 'Acesso técnico aos módulos contratados, exceto financeiro',
      icon: '🛡️',
      cor: 'bg-cyan-100 border-cyan-300',
    },
    {
      id: 'financeiro',
      nome: 'Financeiro',
      categoria: 'Administração',
      descricao: 'Acesso completo ao financeiro (Perfil Legado)',
      icon: '💳',
      cor: 'bg-blue-100 border-blue-300',
      legacy: true,
    },
    {
      id: 'secretario_geral',
      nome: 'Secretário Geral',
      categoria: 'Secretaria',
      descricao: 'Acesso completo à Secretaria de todas as congregações do ministério',
      icon: '📋',
      cor: 'bg-emerald-100 border-emerald-300',
    },
    {
      id: 'secretaria_local',
      nome: 'Secretário Local',
      categoria: 'Secretaria',
      descricao: 'Acesso restrito aos dados da sua congregação',
      icon: '👤',
      cor: 'bg-gray-100 border-gray-300',
    },
    {
      id: 'auxiliar_secretaria',
      nome: 'Auxiliar de Secretaria',
      categoria: 'Secretaria',
      descricao: 'Cadastramento e atualização operacional da Secretaria da sua congregação',
      icon: '✍️',
      cor: 'bg-sky-100 border-sky-300',
    },
    {
      id: 'tesoureiro_geral',
      nome: 'Tesoureiro Geral',
      categoria: 'Tesouraria',
      descricao: 'Acesso completo às informações financeiras de todas as congregações do ministério',
      icon: '💵',
      cor: 'bg-amber-100 border-amber-300',
    },
    {
      id: 'tesouraria_local',
      nome: 'Tesoureiro Local',
      categoria: 'Tesouraria',
      descricao: 'Acesso restrito à tesouraria da sua congregação',
      icon: '💰',
      cor: 'bg-yellow-50 border-yellow-300',
    },
    {
      id: 'superintendente_ebd',
      nome: 'Superintendente EBD',
      categoria: 'EBD',
      descricao: 'Acesso completo ao módulo EBD do ministério',
      icon: '📖',
      cor: 'bg-teal-100 border-teal-300',
    },
    {
      id: 'coordenador_ebd',
      nome: 'Coordenador EBD',
      categoria: 'EBD',
      descricao: 'Acesso restrito à EBD da sua congregação',
      icon: '🎓',
      cor: 'bg-indigo-100 border-indigo-300',
    },
  ];

  const getNivelInfo = (nivel: string) => {
    return nivelAcessoInfo.find(n => n.id === nivel) || {
      id: nivel,
      nome: nivel === 'equipe_ti' ? 'Equipe de TI' : nivel === 'secretario_geral' ? 'Secretário Geral' : nivel === 'auxiliar_secretaria' ? 'Auxiliar de Secretaria' : nivel === 'tesoureiro_geral' ? 'Tesoureiro Geral' : nivel === 'operador' ? 'Operador Local (Legado)' : nivel === 'admin_local' ? 'Admin Local (Legado)' : nivel === 'financeiro_local' ? 'Financeiro Local (Legado)' : nivel === 'superintendente' ? 'Superintendente EBD (Legado)' : nivel === 'coordenador' ? 'Coordenador EBD (Legado)' : nivel,
      descricao: nivel === 'equipe_ti' ? 'Acesso técnico aos módulos contratados, exceto financeiro' : '',
      icon: nivel === 'equipe_ti' ? '🛡️' : '👤',
      cor: nivel === 'equipe_ti' ? 'bg-cyan-100 border-cyan-300' : 'bg-gray-50 border-gray-200',
    };
  };

  const getCorNivel = (nivel: string) => {
    const info = getNivelInfo(nivel);
    return info?.cor || 'bg-gray-100 border-gray-300';
  };

  const getNomeNivel = (nivel: string) => {
    const info = getNivelInfo(nivel);
    return info?.nome || nivel;
  };

  const getIconNivel = (nivel: string) => {
    const info = getNivelInfo(nivel);
    return info?.icon || '👤';
  };

  const getCountByLevel = (nivelId: string) => {
    return usuarios.filter(u => u.nivel === nivelId).length;
  };

  useEffect(() => {
    const loadUsuarios = async () => {
      if (authLoading) return;
      setUsuariosLoading(true);
      setUsuariosError('');

      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setUsuariosError('Sessao expirada.');
        setUsuariosLoading(false);
        return;
      }

      const res = await fetch('/api/usuarios', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!res.ok) {
        const err = await res.json();
        setUsuariosError(err?.error || 'Falha ao carregar usuarios.');
        setUsuariosLoading(false);
        return;
      }

      const payload = await res.json();
      setUsuarios(payload?.data || []);
      setCurrentUserId(data.session?.user?.id ?? null);
      setUsuariosLoading(false);
    };

    loadUsuarios();
  }, [authLoading, supabase]);

  useEffect(() => {
    const loadCongregacoes = async () => {
      if (authLoading) return;
      setCongregacoesLoading(true);

      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setCongregacoes([]);
        setCongregacoesLoading(false);
        return;
      }

      const { data: rows, error } = await supabase
        .from('congregacoes')
        .select('id, nome')
        .order('nome');

      if (!error && rows) {
        setCongregacoes(rows as CongregacaoOption[]);
      } else {
        setCongregacoes([]);
      }

      setCongregacoesLoading(false);
    };

    const loadSupervisoes = async () => {
      if (authLoading) return;
      setSupervisoesLoading(true);
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) { setSupervisoes([]); setSupervisoesLoading(false); return; }
      const { data: rows, error } = await supabase
        .from('supervisoes')
        .select('id, nome')
        .eq('is_active', true)
        .order('nome');
      setSupervisoes(!error && rows ? (rows as SupervisaoOption[]) : []);
      setSupervisoesLoading(false);
    };

    loadCongregacoes();
    loadSupervisoes();
  }, [authLoading, supabase]);

  useEffect(() => {
    const resolveMaxUsuarios = async () => {
      const ministryId = userCtx.ministryId;
      if (!ministryId) return;

      const { data: row } = await supabase
        .from('ministries')
        .select('plan, subscription_plan_id, subscription_plans(max_users, additional_admin_users_per_church)')
        .eq('id', ministryId)
        .maybeSingle();

      const sp = (row as any)?.subscription_plans;
      let maxUsers = sp?.max_users;
      if (typeof maxUsers !== 'number' && (row as any)?.plan) {
        const { data: fallbackPlan } = await supabase
          .from('subscription_plans')
          .select('max_users')
          .eq('slug', (row as any).plan)
          .maybeSingle();
        maxUsers = fallbackPlan?.max_users;
      }
      if (typeof maxUsers === 'number') setMaxUsuarios(maxUsers);
    };
    resolveMaxUsuarios();
  }, [authLoading, supabase, userCtx.ministryId]);

  const openEditModal = (usuario: Usuario & { congregacao_id?: string | null; supervisao_id?: string | null }) => {
    setEditError('');
    setEditStatus('');
    setEditEmailConfirmed(Boolean(usuario.email_confirmed));
    setEditOriginalStatus(usuario.status);
    setEditData({
      user_id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      nivel: usuario.nivel,
      congregacao_id: usuario.congregacao_id || '',
      supervisao_id: usuario.supervisao_id || '',
      status: usuario.status,
      senha: '',
      confirmar_senha: '',
    });
    setEditOpen(true);
  };

  const handleEditChange = (field: keyof typeof editData, value: string) => {
    setEditData(prev => ({ ...prev, [field]: value }));
  };

  const handleSaveEdit = async () => {
    setEditError('');
    setEditStatus('');

    if (!editData.nome.trim() || !editData.email.trim() || !editData.nivel) {
      setEditError('Preencha nome, email e nivel de acesso.');
      return;
    }

    if (editData.senha && editData.senha.length < 6) {
      setEditError('Senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (editData.senha && editData.senha !== editData.confirmar_senha) {
      setEditError('As senhas nao coincidem.');
      return;
    }

    if (['secretaria_local', 'auxiliar_secretaria', 'tesouraria_local', 'coordenador_ebd', 'admin_local', 'financeiro_local', 'coordenador', 'operador'].includes(editData.nivel) && !editData.congregacao_id) {
      setEditError('Congregação obrigatória para este nível.');
      return;
    }

    if (editData.nivel === 'supervisor' && !editData.supervisao_id) {
      setEditError('Campo/Setor obrigatório para o nível Supervisor.');
      return;
    }

    if (editOriginalStatus === 'ativo' && editData.status === 'inativo') {
      const confirmed = window.confirm('Tem certeza que deseja desativar este usuario?');
      if (!confirmed) return;
    }

    setEditSaving(true);

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setEditError('Sessao expirada.');
      setEditSaving(false);
      return;
    }

    const res = await fetch('/api/usuarios', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        user_id: editData.user_id,
        nome: editData.nome.trim(),
        email: editData.email.trim(),
        nivel: editData.nivel,
        congregacao_id: editData.congregacao_id || null,
        supervisao_id: editData.supervisao_id || null,
        status: editData.status,
        senha: editData.senha ? editData.senha : undefined,
      })
    });

    if (!res.ok) {
      const err = await res.json();
      setEditError(err?.error || 'Falha ao salvar usuario.');
      await registrarAcao({
        acao: 'editar',
        modulo: 'usuarios',
        area: 'perfil',
        tabela_afetada: 'ministry_users',
        registro_id: editData.user_id,
        descricao: `Falha ao editar usuário: ${editData.email}`,
        status: 'erro',
        mensagem_erro: err?.error,
      });
      setEditSaving(false);
      return;
    }

    setEditStatus('Usuario atualizado com sucesso.');
    setEditSaving(false);

    await registrarAcao({
      acao: 'editar',
      modulo: 'usuarios',
      area: 'perfil',
      tabela_afetada: 'ministry_users',
      registro_id: editData.user_id,
      descricao: `Usuário editado: ${editData.email} (nível: ${editData.nivel})`,
      dados_novos: { nome: editData.nome, email: editData.email, nivel: editData.nivel, status: editData.status },
      status: 'sucesso',
    });

    const { data: sessionData } = await supabase.auth.getSession();
    const refreshToken = sessionData.session?.access_token;
    if (refreshToken) {
      const refresh = await fetch('/api/usuarios', {
        headers: { Authorization: `Bearer ${refreshToken}` }
      });
      if (refresh.ok) {
        const payload = await refresh.json();
        setUsuarios(payload?.data || []);
      }
    }
  };

  const handleRemoverUsuario = (usuario: Usuario) => {
    setUsuarioParaRemover(usuario);
  };

  const confirmarRemocao = async () => {
    if (!usuarioParaRemover) return;
    setRemovendoUsuario(true);

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const currentUserId = data.session?.user?.id;

    if (!token) {
      setRemovendoUsuario(false);
      return;
    }

    if (usuarioParaRemover.id === currentUserId) {
      alert('Você não pode remover sua própria conta.');
      setUsuarioParaRemover(null);
      setRemovendoUsuario(false);
      return;
    }

    const res = await fetch(`/api/usuarios?user_id=${encodeURIComponent(usuarioParaRemover.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      const err = await res.json();
      alert(err?.error || 'Falha ao remover usuário.');
      await registrarAcao({
        acao: 'deletar',
        modulo: 'usuarios',
        area: 'lista',
        tabela_afetada: 'ministry_users',
        registro_id: usuarioParaRemover.id,
        descricao: `Falha ao remover usuário: ${usuarioParaRemover.email}`,
        status: 'erro',
        mensagem_erro: err?.error,
      });
      setRemovendoUsuario(false);
      return;
    }

    await registrarAcao({
      acao: 'deletar',
      modulo: 'usuarios',
      area: 'lista',
      tabela_afetada: 'ministry_users',
      registro_id: usuarioParaRemover.id,
      descricao: `Usuário removido: ${usuarioParaRemover.email} (${usuarioParaRemover.nivel})`,
      dados_anteriores: { nome: usuarioParaRemover.nome, email: usuarioParaRemover.email, nivel: usuarioParaRemover.nivel },
      status: 'sucesso',
    });

    setUsuarios(prev => prev.filter(u => u.id !== usuarioParaRemover.id));
    setUsuarioParaRemover(null);
    setRemovendoUsuario(false);
  };

  const handleFormChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleCreateUser = async () => {
    setFormError('');
    setFormStatus('');

    if (!formData.nome.trim() || !formData.email.trim() || !formData.nivel) {
      setFormError('Preencha nome, email e nivel de acesso.');
      return;
    }

    if (!formData.senha.trim() || formData.senha.length < 6) {
      setFormError('Informe uma senha com pelo menos 6 caracteres.');
      return;
    }

    if (['secretaria_local', 'auxiliar_secretaria', 'tesouraria_local', 'coordenador_ebd', 'admin_local', 'financeiro_local', 'coordenador', 'operador'].includes(formData.nivel) && !formData.congregacao_id) {
      setFormError('Congregação obrigatória para este nível.');
      return;
    }

    if (formData.nivel === 'supervisor' && !formData.supervisao_id) {
      setFormError('Campo/Setor obrigatório para o nível Supervisor.');
      return;
    }

    if (formData.senha !== formData.confirmar_senha) {
      setFormError('As senhas nao coincidem.');
      return;
    }

    setCreatingUser(true);

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setFormError('Sessao expirada.');
      setCreatingUser(false);
      return;
    }

    const res = await fetch('/api/usuarios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        nome: formData.nome.trim(),
        email: formData.email.trim(),
        nivel: formData.nivel,
        congregacao_id: formData.congregacao_id || null,
        supervisao_id: formData.supervisao_id || null,
        senha: formData.senha,
      })
    });

    if (!res.ok) {
      const err = await res.json();
      setFormError(err?.error || 'Falha ao criar usuario.');
      await registrarAcao({
        acao: 'criar',
        modulo: 'usuarios',
        area: 'formulario',
        tabela_afetada: 'ministry_users',
        descricao: `Falha ao criar usuário: ${formData.email}`,
        status: 'erro',
        mensagem_erro: err?.error,
      });
      setCreatingUser(false);
      return;
    }

    setFormStatus('Usuario criado com sucesso.');
    await registrarAcao({
      acao: 'criar',
      modulo: 'usuarios',
      area: 'formulario',
      tabela_afetada: 'ministry_users',
      descricao: `Novo usuário criado: ${formData.email} (nível: ${formData.nivel})`,
      dados_novos: { nome: formData.nome.trim(), email: formData.email.trim(), nivel: formData.nivel },
      status: 'sucesso',
    });
    setFormData({
      nome: '',
      email: '',
      nivel: '',
      congregacao_id: '',
      supervisao_id: '',
      senha: '',
      confirmar_senha: '',
    });
    setSelectedLevel('');
    setCreatingUser(false);

    const { data: sessionData } = await supabase.auth.getSession();
    const refreshToken = sessionData.session?.access_token;
    if (refreshToken) {
      const refresh = await fetch('/api/usuarios', {
        headers: { Authorization: `Bearer ${refreshToken}` }
      });
      if (refresh.ok) {
        const payload = await refresh.json();
        setUsuarios(payload?.data || []);
      }
    }

    // Fecha o formulário e volta para a lista
    setFormStatus('');
    setShowForm(false);
  };

  // Filtro + Busca
  const usuariosFiltrados = useMemo(() =>
    usuarios.filter(u => {
      if (filtroNivel && u.nivel !== filtroNivel) return false;
      if (busca.trim()) {
        const q = busca.toLowerCase();
        if (!u.nome.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      }
      return true;
    }),
    [usuarios, filtroNivel, busca]
  );

  // Paginação
  const totalPages = Math.max(1, Math.ceil(usuariosFiltrados.length / itemsPerPage));
  const startIndex = usuariosFiltrados.length === 0 ? 0 : (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const usuariosPaginados = usuariosFiltrados.slice(startIndex, endIndex);

  if (bloqueado) return null;

  return (
    <div className="flex-1 overflow-auto">
      {/* MAIN CONTENT */}
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-4xl font-bold text-[#123b63]">Usuários</h1>
              <p className="text-gray-600 mt-2">Gerencie usuários e seus níveis de acesso</p>
              <p className="text-sm mt-1">
                <span className={limiteAtingido ? 'text-red-600 font-semibold' : 'text-gray-500'}>
                  {totalUsuarios}/{limiteUsuarios} usuários
                </span>

              </p>
            </div>
            <button
              onClick={() => {
                if (limiteAtingido) return;
                setShowForm(!showForm);
              }}
              disabled={limiteAtingido}
              title={limiteAtingido ? `Limite do plano atingido (${limiteUsuarios} usuários)` : ''}
              className={`px-6 py-3 rounded-lg font-semibold transition ${limiteAtingido ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-[#0284c7] text-white hover:bg-blue-700'}`}
            >
              + Novo Usuário
            </button>
          </div>

          {/* Níveis de Acesso */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 mb-6">
            {nivelAcessoInfo
              .filter(n => !n.legacy)
              .filter(n => !planFeatures.plan_resolved || !planFeatures.is_junior || JUNIOR_ALLOWED_PROFILES.has(n.id))
              .filter(n => !planFeatures.plan_resolved || !planFeatures.is_basic || BASIC_ALLOWED_PROFILES.has(n.id))
              .map(nivel => {
              const count = getCountByLevel(nivel.id);
              const isSelected = filtroNivel === nivel.id;
              return (
                <div
                  key={nivel.id}
                  onClick={() => { setFiltroNivel(prev => prev === nivel.id ? '' : nivel.id); setCurrentPage(1); }}
                  className={`${nivel.cor} border-2 rounded-xl p-4 cursor-pointer transition hover:shadow-md flex flex-col justify-between h-full min-h-[185px] select-none ${
                    isSelected ? 'ring-2 ring-[#123b63] ring-offset-1 shadow-md' : ''
                  }`}
                >
                  {/* Cabeçalho & Corpo */}
                  <div className="flex flex-col flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xl">{nivel.icon}</span>
                      <h3 className="font-bold text-[#123b63] text-sm leading-tight">{nivel.nome}</h3>
                    </div>
                    <p className="text-xs text-gray-700 leading-relaxed mb-3 flex-1">{nivel.descricao}</p>
                  </div>

                  {/* Rodapé com Badge Centralizado */}
                  <div className="pt-2.5 border-t border-black/10 flex items-center justify-center w-full mt-auto">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full bg-white/90 text-[#123b63] border border-black/10 shadow-sm">
                      👥 {count} {count === 1 ? 'usuário' : 'usuários'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {showForm && (
            <div className="bg-white rounded-lg p-6 shadow-md mb-6 border-2 border-[#123b63]">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-[#123b63]">Adicionar Novo Usuário</h2>
                  <p className="text-sm text-gray-500 mt-1">Sub-usuários têm acesso restrito ao escopo do seu nível</p>
                </div>
                <span className={`text-sm font-semibold px-3 py-1 rounded-full ${limiteAtingido ? 'bg-red-100 text-red-700' : totalUsuarios >= limiteUsuarios - 1 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>
                  {totalUsuarios}/{limiteUsuarios} usuários
                </span>
              </div>

              {/* Dados básicos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-semibold text-[#123b63] mb-1">Nome / Responsável *</label>
                  <input
                    type="text"
                    placeholder="Nome / Responsável"
                    value={formData.nome}
                    onChange={(e) => handleFormChange('nome', e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#123b63] mb-1">E-mail *</label>
                  <input
                    type="email"
                    placeholder="E-mail"
                    value={formData.email}
                    onChange={(e) => handleFormChange('email', e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                  />
                </div>
              </div>

              {/* Nível de acesso */}
              <div className="mb-4 space-y-4">
                <label className="block text-sm font-semibold text-[#123b63]">Nível de Acesso *</label>
                {['Administração', 'Secretaria', 'Tesouraria', 'EBD']
                  .filter(cat => !(userCtx.nivel === 'equipe_ti' && cat === 'Tesouraria'))
                  .map((cat) => {
                  const items = nivelAcessoInfo.filter(n => {
                    if (planFeatures.plan_resolved && planFeatures.is_junior && !JUNIOR_ALLOWED_PROFILES.has(n.id)) return false;
                    if (planFeatures.plan_resolved && planFeatures.is_basic && !BASIC_ALLOWED_PROFILES.has(n.id)) return false;
                    if (n.legacy) return false;
                    if (n.categoria !== cat) return false;
                    if (userCtx.nivel === 'equipe_ti' && (n.id === 'administrador' || n.categoria === 'Tesouraria')) return false;
                    return true;
                  });
                  if (items.length === 0) return null;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">{cat}</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {items.map(nivel => (
                          <button
                            key={nivel.id}
                            type="button"
                            onClick={() => {
                              handleFormChange('nivel', nivel.id);
                              setSelectedLevel(nivel.id);
                              handleFormChange('congregacao_id', '');
                              handleFormChange('supervisao_id', '');
                            }}
                            className={`text-left p-3 rounded-lg border-2 transition ${
                              formData.nivel === nivel.id
                                ? 'border-[#123b63] bg-[#123b63]/5 ring-2 ring-[#123b63]/30'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-lg">{nivel.icon}</span>
                              <span className="font-semibold text-sm text-[#123b63]">{nivel.nome}</span>
                            </div>
                            <p className="text-xs text-gray-500 leading-tight">{nivel.descricao}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Seleção de escopo: Supervisor → 2ª divisão; Admin/Fin Local → 1ª divisão */}
              {selectedLevel === 'supervisor' && (
                <div className="mb-4 p-4 bg-indigo-50 border border-indigo-200 rounded-lg">
                  <label className="block text-sm font-semibold text-indigo-800 mb-1">
                    Campo / Setor * <span className="font-normal text-indigo-600">(2ª divisão — área de visibilidade do Supervisor)</span>
                  </label>
                  <select
                    value={formData.supervisao_id}
                    onChange={(e) => handleFormChange('supervisao_id', e.target.value)}
                    className="w-full px-4 py-3 border border-indigo-300 rounded-lg focus:outline-none focus:border-indigo-600 bg-white"
                    disabled={supervisoesLoading}
                  >
                    <option value="">Selecione o Campo/Setor...</option>
                    {supervisoes.map((s) => (
                      <option key={s.id} value={s.id}>{s.nome}</option>
                    ))}
                  </select>
                  {supervisoes.length === 0 && !supervisoesLoading && (
                    <p className="text-xs text-indigo-500 mt-1">Nenhum Campo/Setor cadastrado. Crie em Configurações → Estrutura Hierárquica.</p>
                  )}
                </div>
              )}

              {['secretaria_local', 'auxiliar_secretaria', 'tesouraria_local', 'coordenador_ebd', 'admin_local', 'financeiro_local', 'coordenador', 'operador'].includes(selectedLevel) && (
                <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                  <label className="block text-sm font-semibold text-green-800 mb-1">
                    Congregação / Igreja * <span className="font-normal text-green-600">(1ª divisão — escopo de acesso)</span>
                  </label>
                  <select
                    value={formData.congregacao_id}
                    onChange={(e) => handleFormChange('congregacao_id', e.target.value)}
                    className="w-full px-4 py-3 border border-green-300 rounded-lg focus:outline-none focus:border-green-600 bg-white"
                    disabled={congregacoesLoading}
                  >
                    <option value="">Selecione a Congregação/Igreja...</option>
                    {congregacoes.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>
                  {congregacoes.length === 0 && !congregacoesLoading && (
                    <p className="text-xs text-green-600 mt-1">Nenhuma congregação cadastrada. Crie em Configurações → Congregações.</p>
                  )}
                </div>
              )}

              {/* Senha */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <div>
                  <label className="block text-sm font-semibold text-[#123b63] mb-1">Senha *</label>
                  <input
                    type="password"
                    placeholder="Mínimo 6 caracteres"
                    value={formData.senha}
                    onChange={(e) => handleFormChange('senha', e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#123b63] mb-1">Confirmar Senha *</label>
                  <input
                    type="password"
                    placeholder="Repita a senha"
                    value={formData.confirmar_senha}
                    onChange={(e) => handleFormChange('confirmar_senha', e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                  />
                </div>
              </div>

              {formError && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-sm text-red-700 rounded">
                  {formError}
                </div>
              )}
              {formStatus && (
                <div className="mb-4 p-3 bg-green-50 border border-green-200 text-sm text-green-700 rounded">
                  {formStatus}
                </div>
              )}

              <div className="flex gap-4">
                <button
                  onClick={() => setShowForm(false)}
                  className="flex-1 bg-gray-100 text-gray-700 px-6 py-3 rounded-lg hover:bg-gray-200 transition font-semibold"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleCreateUser}
                  disabled={creatingUser}
                  className="flex-1 bg-[#0284c7] text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition font-semibold disabled:opacity-60"
                >
                  {creatingUser ? 'Criando...' : 'Criar Usuário'}
                </button>
              </div>
            </div>
          )}

          {/* Lista de Usuários */}
          <div className="bg-white rounded-lg shadow-md overflow-hidden mt-4">
            <div className="bg-[#123b63] text-white px-6 py-3 flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold">
                Usuários Cadastrados
                {filtroNivel || busca.trim()
                  ? ` (${usuariosFiltrados.length} de ${usuarios.length})`
                  : ` (${usuarios.length})`}
              </h2>
              {filtroNivel && (
                <button
                  onClick={() => setFiltroNivel('')}
                  className="text-xs text-blue-200 hover:text-white underline shrink-0"
                >
                  Limpar: {getNomeNivel(filtroNivel)}
                </button>
              )}
            </div>

            <div className="px-6 py-3 border-b border-gray-100">
              <input
                type="text"
                placeholder="Buscar por nome ou e-mail..."
                value={busca}
                onChange={e => { setBusca(e.target.value); setCurrentPage(1); }}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-[#0284c7]"
              />
            </div>

            {usuariosError && (
              <div className="px-6 py-4 text-sm text-red-700 bg-red-50 border-b border-red-200">
                {usuariosError}
              </div>
            )}


            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-100 border-b">
                  <tr>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#123b63]">Nome</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#123b63]">E-mail</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#123b63]">Nível de Acesso</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#123b63]">Escopo</th>
                    <th className="px-6 py-4 text-left text-sm font-semibold text-[#123b63]">Status</th>
                    <th className="px-6 py-4 text-center text-sm font-semibold text-[#123b63]">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {usuariosLoading ? (
                    <tr>
                      <td className="px-6 py-6 text-sm text-gray-500" colSpan={6}>Carregando usuarios...</td>
                    </tr>
                  ) : usuariosPaginados.length === 0 ? (
                    <tr>
                      <td className="px-6 py-6 text-sm text-gray-500" colSpan={6}>Nenhum usuario encontrado.</td>
                    </tr>
                  ) : usuariosPaginados.map((usuario, index) => (
                    <tr
                      key={usuario.id}
                      className={`border-b hover:bg-gray-50 transition ${
                        index % 2 === 0 ? 'bg-white' : 'bg-gray-50'
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${getCorNivel(usuario.nivel)}`}>
                            {getIconNivel(usuario.nivel)}
                          </div>
                          <div>
                            <div className="font-semibold text-[#123b63]">{usuario.nome}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">{usuario.email}</td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 rounded-full text-sm font-semibold ${getCorNivel(usuario.nivel)} border border-gray-300`}>
                          {getNomeNivel(usuario.nivel)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-700">
                        {usuario.nivel === 'supervisor'
                          ? (usuario.supervisao || <span className="text-amber-500 text-xs font-medium">Campo não definido</span>)
                          : ['admin_local', 'financeiro_local'].includes(usuario.nivel)
                          ? (usuario.congregacao || <span className="text-amber-500 text-xs font-medium">Congregação não definida</span>)
                          : <span className="text-gray-400 text-xs">— Acesso geral —</span>
                        }
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                          usuario.status === 'ativo'
                            ? 'bg-green-100 text-green-800 border border-green-300'
                            : 'bg-red-100 text-red-800 border border-red-300'
                        }`}>
                          {usuario.status === 'ativo' ? '✓ Ativo' : '✗ Inativo'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex gap-2 justify-center">
                          <button
                            onClick={() => openEditModal(usuario)}
                            className="text-blue-600 hover:text-blue-800 font-semibold text-sm"
                          >
                            Editar
                          </button>
                          <span className="text-gray-300">|</span>
                          <button
                            onClick={() => handleRemoverUsuario(usuario)}
                            className="text-red-600 hover:text-red-800 font-semibold text-sm"
                          >Remover</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginação */}
            <div className="bg-gray-50 px-6 py-4 flex items-center justify-between border-t">
              <div className="text-sm text-gray-600">
                Mostrando {usuariosFiltrados.length === 0 ? 0 : startIndex + 1} a {Math.min(endIndex, usuariosFiltrados.length)} de {usuariosFiltrados.length} usuários
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition font-semibold text-sm"
                >
                  ← Anterior
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-2 rounded-lg font-semibold text-sm transition ${
                        currentPage === page
                          ? 'bg-[#0284c7] text-white'
                          : 'bg-gray-300 text-gray-700 hover:bg-gray-400'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition font-semibold text-sm"
                >
                  Próxima →
                </button>
              </div>
            </div>
          </div>
        </div>

        {editOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="bg-white w-full max-w-2xl rounded-lg shadow-lg">
              <div className="px-6 py-4 border-b flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#123b63]">Editar Usuário</h3>
                <button
                  onClick={() => setEditOpen(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Nome / Responsável</label>
                    <input
                      value={editData.nome}
                      onChange={(e) => handleEditChange('nome', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">E-mail</label>
                    <input
                      type="email"
                      value={editData.email}
                      onChange={(e) => handleEditChange('email', e.target.value)}
                      disabled={!editEmailConfirmed}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                    />
                    {!editEmailConfirmed && (
                      <p className="text-xs text-gray-500 mt-1">
                        Email nao confirmado. Alteracao bloqueada.
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Nível de Acesso</label>
                    <select
                      value={editData.nivel}
                      onChange={(e) => handleEditChange('nivel', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                    >
                      <option value="">Selecione</option>
                      {['Administração', 'Secretaria', 'Tesouraria', 'EBD']
                        .filter(cat => !(userCtx.nivel === 'equipe_ti' && cat === 'Tesouraria'))
                        .map((cat) => {
                          const items = nivelAcessoInfo.filter(n => {
                            if (planFeatures.plan_resolved && planFeatures.is_junior && !JUNIOR_ALLOWED_PROFILES.has(n.id)) return false;
                            if (planFeatures.plan_resolved && planFeatures.is_basic && !BASIC_ALLOWED_PROFILES.has(n.id)) return false;
                    if (planFeatures.plan_resolved && planFeatures.is_basic && !BASIC_ALLOWED_PROFILES.has(n.id)) return false;
                    if (planFeatures.plan_resolved && planFeatures.is_junior && !JUNIOR_ALLOWED_PROFILES.has(n.id)) return false;
                    if (planFeatures.plan_resolved && planFeatures.is_basic && !BASIC_ALLOWED_PROFILES.has(n.id)) return false;
                            if (n.categoria !== cat) return false;
                            if (n.legacy && editData.nivel !== n.id) return false;
                            if (userCtx.nivel === 'equipe_ti' && (n.id === 'administrador' || n.categoria === 'Tesouraria')) return false;
                            return true;
                          });
                          if (items.length === 0) return null;
                          return (
                            <optgroup key={cat} label={cat}>
                              {items.map(nivel => (
                                <option key={nivel.id} value={nivel.id}>
                                  {nivel.icon} {nivel.nome} {nivel.legacy ? '(Legado)' : ''}
                                </option>
                              ))}
                            </optgroup>
                          );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Status</label>
                    <select
                      value={editData.status}
                      onChange={(e) => handleEditChange('status', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                    >
                      <option value="ativo">Ativo</option>
                      <option value="inativo">Inativo</option>
                    </select>
                  </div>
                </div>

                {['secretaria_local', 'auxiliar_secretaria', 'tesouraria_local', 'coordenador_ebd', 'admin_local', 'financeiro_local', 'coordenador', 'operador'].includes(editData.nivel) && (
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Congregação / Igreja *</label>
                    <select
                      value={editData.congregacao_id}
                      onChange={(e) => handleEditChange('congregacao_id', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                      disabled={congregacoesLoading}
                    >
                      <option value="">Selecione a congregação</option>
                      {congregacoes.map((c) => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                      ))}
                    </select>
                  </div>
                )}

                {editData.nivel === 'supervisor' && (
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Campo / Setor *</label>
                    <select
                      value={editData.supervisao_id}
                      onChange={(e) => handleEditChange('supervisao_id', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                      disabled={supervisoesLoading}
                    >
                      <option value="">Selecione o Campo/Setor</option>
                      {supervisoes.map((s) => (
                        <option key={s.id} value={s.id}>{s.nome}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Nova Senha</label>
                    <input
                      type="password"
                      value={editData.senha}
                      onChange={(e) => handleEditChange('senha', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#123b63] mb-2">Confirmar Senha</label>
                    <input
                      type="password"
                      value={editData.confirmar_senha}
                      onChange={(e) => handleEditChange('confirmar_senha', e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[#0284c7]"
                    />
                  </div>
                </div>

                {editError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-sm text-red-700 rounded">
                    {editError}
                  </div>
                )}
                {editStatus && (
                  <div className="p-3 bg-green-50 border border-green-200 text-sm text-green-700 rounded">
                    {editStatus}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t flex flex-col sm:flex-row gap-2 justify-end">
                <button
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={editSaving}
                  className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {editSaving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>
        )}

        {usuarioParaRemover && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl overflow-hidden">
              <div className="bg-red-50 px-6 py-5 flex items-center gap-4 border-b border-red-100">
                <div className="flex-shrink-0 w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                  <svg className="w-6 h-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Remover Usuário</h3>
                  <p className="text-sm text-gray-500">Esta ação não pode ser desfeita</p>
                </div>
              </div>

              <div className="px-6 py-5">
                <p className="text-gray-700">
                  Você está prestes a remover permanentemente o usuário:
                </p>
                <div className="mt-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <p className="font-semibold text-gray-900">{usuarioParaRemover.nome}</p>
                  <p className="text-sm text-gray-500">{usuarioParaRemover.email}</p>
                </div>
                {usuarioParaRemover.id === currentUserId ? (
                  <p className="mt-3 text-sm text-amber-600 font-medium bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    ⚠️ Você não pode remover sua própria conta.
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-red-600 font-medium">
                    O acesso ao sistema será revogado imediatamente.
                  </p>
                )}
              </div>

              <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                <button
                  onClick={() => setUsuarioParaRemover(null)}
                  disabled={removendoUsuario}
                  className="px-5 py-2 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-100 disabled:opacity-50 transition-colors"
                >
                  Cancelar
                </button>
                {usuarioParaRemover.id !== currentUserId && (
                  <button
                    onClick={confirmarRemocao}
                    disabled={removendoUsuario}
                    className="px-5 py-2 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-60 transition-colors flex items-center gap-2"
                  >
                    {removendoUsuario ? (
                      <>
                        <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                        Removendo...
                      </>
                    ) : 'Remover Usuário'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
  );
}
