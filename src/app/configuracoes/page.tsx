'use client';

import { useState, useEffect, useMemo } from 'react';
import NotificationModal from '@/components/NotificationModal';
import { getCargosMinisteriais, saveCargosMinisteriais, normalizeCargosMinisteriais, CARGOS_NATIVOS_NOMES, type CargoMinisterial } from '@/lib/cargos-utils';
import { useAppDialog } from '@/providers/AppDialogProvider'
import { useAuditLog } from '@/hooks/useAuditLog';
import { createClient } from '@/lib/supabase-client'
import { formatCnpj, formatPhone } from '@/lib/mascaras';
import { formatarPreco } from '@/config/plans';
import type { SubscriptionPlan } from '@/types/admin';
import { NOMENCLATURAS_SCHEMA_VERSION, NOMENCLATURAS_SCHEMA_VERSION_KEY } from '@/lib/org-nomenclaturas';
import { useRequireModulo } from '@/hooks/useRequireModulo';
import { useUserContext } from '@/hooks/useUserContext';
import { podeAcessarGatewaysPagamento, podeAcessarPlanoMinisterio } from '@/lib/access-control';
import { fetchConfiguracaoIgrejaFromSupabase, updateConfiguracaoIgrejaInSupabase, formatarEnderecoCompleto } from '@/lib/igreja-config-utils';
import { EnderecoForm } from '@/components/configuracoes/EnderecoForm';
import AppMembroLinkModal from '@/components/configuracoes/AppMembroLinkModal';
import { Smartphone } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function ConfiguracoesPage() {
  const { ctx, bloqueado } = useRequireModulo('configuracoes');
  const [activeTab, setActiveTab] = useState('perfil');
  const [notification, setNotification] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ isOpen: false, title: '', message: '', type: 'success' });

  const canAccessGateways = ctx.isAdmin && podeAcessarGatewaysPagamento(ctx.nivel);
  const canAccessPlano = podeAcessarPlanoMinisterio(ctx.nivel);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && ['perfil', 'nomenclaturas', 'identidade', 'gateways', 'plano'].includes(tabParam)) {
        if (tabParam === 'gateways' && !canAccessGateways) {
          setActiveTab('perfil');
        } else if (tabParam === 'plano' && !canAccessPlano) {
          setActiveTab('perfil');
        } else {
          setActiveTab(tabParam);
        }
      }
    }
  }, [canAccessGateways, canAccessPlano]);

  // Se por qualquer motivo a aba ativa for proibida para o perfil, redireciona para 'perfil'
  useEffect(() => {
    if (activeTab === 'gateways' && !canAccessGateways) {
      setActiveTab('perfil');
    }
    if (activeTab === 'plano' && !canAccessPlano) {
      setActiveTab('perfil');
    }
  }, [activeTab, canAccessGateways, canAccessPlano]);

  if (ctx.loading) return <div className="p-8">Carregando...</div>;
  if (bloqueado) return null;

  return (
    <>
      <NotificationModal
        title={notification.title}
        message={notification.message}
        type={notification.type}
        isOpen={notification.isOpen}
        onClose={() => setNotification({ ...notification, isOpen: false })}
      />

      <div className="flex-1 overflow-auto">
        <div className="p-6">
          {/* Header */}
          <h1 className="text-3xl font-bold text-gray-800 mb-6">⚙️ Configurações do Ministério</h1>

          {/* Abas */}
          <div className="flex border-b border-gray-300 bg-white rounded-t-lg overflow-x-auto mb-6">
            <button
              onClick={() => setActiveTab('perfil')}
              className={`px-6 py-3 font-semibold transition whitespace-nowrap text-sm border-b-3 ${activeTab === 'perfil'
                ? 'text-teal-700 border-teal-600'
                : 'text-gray-600 border-transparent hover:text-teal-600'
                }`}
            >
              🏛️ Perfil do Ministério
            </button>
            <button
              onClick={() => setActiveTab('nomenclaturas')}
              className={`px-6 py-3 font-semibold transition whitespace-nowrap text-sm border-b-3 ${activeTab === 'nomenclaturas'
                ? 'text-teal-700 border-teal-600'
                : 'text-gray-600 border-transparent hover:text-teal-600'
                }`}
            >
              📝 Nomenclaturas
            </button>
            <button
              onClick={() => setActiveTab('identidade')}
              className={`px-6 py-3 font-semibold transition whitespace-nowrap text-sm border-b-3 ${activeTab === 'identidade'
                ? 'text-teal-700 border-teal-600'
                : 'text-gray-600 border-transparent hover:text-teal-600'
                }`}
            >
              🎨 Identidade Visual
            </button>
            {canAccessGateways && (
              <button
                onClick={() => setActiveTab('gateways')}
                className={`px-6 py-3 font-semibold transition whitespace-nowrap text-sm border-b-3 ${activeTab === 'gateways'
                  ? 'text-teal-700 border-teal-600'
                  : 'text-gray-600 border-transparent hover:text-teal-600'
                  }`}
              >
                💳 Gateways de Pagamento
              </button>
            )}
            {canAccessPlano && (
              <button
                onClick={() => setActiveTab('plano')}
                className={`px-6 py-3 font-semibold transition whitespace-nowrap text-sm border-b-3 ${activeTab === 'plano'
                  ? 'text-teal-700 border-teal-600'
                  : 'text-gray-600 border-transparent hover:text-teal-600'
                  }`}
              >
                📋 Plano
              </button>
            )}
          </div>

          {/* Conteúdo das Abas */}
          <div className="bg-white rounded-b-lg shadow-md p-6">
            {/* Aba: Perfil */}
            {activeTab === 'perfil' && (
              <PerfilContent onNotification={(title, message, type) => setNotification({ isOpen: true, title, message, type })} />
            )}

            {/* Aba: Nomenclaturas */}
            {activeTab === 'nomenclaturas' && (
              <NomenclaturaContent onNotification={(title, message, type) => setNotification({ isOpen: true, title, message, type })} />
            )}

            {/* Aba: Identidade Visual */}
            {activeTab === 'identidade' && (
              <BrandingContent onNotification={(title, message, type) => setNotification({ isOpen: true, title, message, type })} />
            )}

            {/* Aba: Gateways de Pagamento */}
            {activeTab === 'gateways' && canAccessGateways && (
              <GatewaysContent onNotification={(title, message, type) => setNotification({ isOpen: true, title, message, type })} />
            )}

            {/* Aba: Plano */}
            {activeTab === 'plano' && canAccessPlano && (
              <PlanoContent onNotification={(title, message, type) => setNotification({ isOpen: true, title, message, type })} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// Componente Perfil
function PerfilContent({ onNotification }: { onNotification: (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info') => void }) {
  const supabase = createClient();
  const { registrarAcao } = useAuditLog();
  // Fonte oficial do tenant — mesma utilizada por todo o restante da aplicação.
  // Em sessões de impersonação reflete o ministério impersonado, não o Super Admin.
  const { ministryId } = useUserContext();

  const [isEditing, setIsEditing] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    slug: '',
    logo: '',
    nomeMinisterio: '',
    cnpj: '',
    email: '',
    telefone: '',
    website: '',
    endereco: '',
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    estado: '',
    descricao: '',
    responsavel: '',
    dataCadastro: ''
  });

  useEffect(() => {
    console.log('[DIAGNOSTICO FRONT PERFIL] useEffect disparado. ministryId:', ministryId);
    if (!ministryId) return;
    fetchConfiguracaoIgrejaFromSupabase(supabase, ministryId)
      .then((config: any) => {
        console.log('[DIAGNOSTICO FRONT PERFIL] Objeto config recebido em .then():', config);
        const novoState = {
          nomeMinisterio: config.nome || 'Ministério',
          cnpj: config.cnpj || '',
          email: config.email || '',
          telefone: config.telefone || '',
          website: config.website || '',
          endereco: config.endereco || '',
          cep: config.cep || '',
          logradouro: config.logradouro || '',
          numero: config.numero || '',
          complemento: config.complemento || '',
          bairro: config.bairro || '',
          cidade: config.cidade || '',
          estado: config.estado || '',
          descricao: config.descricao || '',
          slug: config.slug || '',
          logo: config.logo || '',
          responsavel: config.responsavel || '',
          dataCadastro: config.dataCadastro || ''
        };
        console.log('[DIAGNOSTICO FRONT PERFIL] Chamando setFormData() com:', novoState);
        setFormData(novoState);
      })
      .catch((err) => console.error('[DIAGNOSTICO FRONT PERFIL] Erro em fetchConfiguracaoIgrejaFromSupabase:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ministryId]);

  console.log('[DIAGNOSTICO FRONT PERFIL] Render de PerfilContent. formData atual:', formData);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const nextValue = name === 'cnpj'
      ? formatCnpj(value)
      : name === 'telefone'
        ? formatPhone(value)
        : value;
    setFormData(prev => ({
      ...prev,
      [name]: nextValue
    }));
  };

  const handleAddressChange = (field: string, value: string) => {
    setFormData(prev => {
      const next = { ...prev, [field]: value };
      const computedEndereco = formatarEnderecoCompleto({
        logradouro: next.logradouro,
        numero: next.numero,
        complemento: next.complemento,
        bairro: next.bairro,
        cidade: next.cidade,
        estado: next.estado,
        cep: next.cep,
      });
      return {
        ...next,
        endereco: computedEndereco || next.endereco,
      };
    });
  };

  const handleAddressBulkChange = (updates: Partial<{ cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; estado: string }>) => {
    setFormData(prev => {
      const next = { ...prev, ...updates };
      const computedEndereco = formatarEnderecoCompleto({
        logradouro: next.logradouro,
        numero: next.numero,
        complemento: next.complemento,
        bairro: next.bairro,
        cidade: next.cidade,
        estado: next.estado,
        cep: next.cep,
      });
      return {
        ...next,
        endereco: computedEndereco || next.endereco,
      };
    });
  };

  const handleSave = async () => {
    try {
      const enderecoSincronizado = formatarEnderecoCompleto({
        logradouro: formData.logradouro,
        numero: formData.numero,
        complemento: formData.complemento,
        bairro: formData.bairro,
        cidade: formData.cidade,
        estado: formData.estado,
        cep: formData.cep,
      }) || formData.endereco;

      await updateConfiguracaoIgrejaInSupabase(supabase, {
        nome: formData.nomeMinisterio,
        cnpj: formData.cnpj,
        email: formData.email,
        telefone: formData.telefone,
        endereco: enderecoSincronizado,
        cep: formData.cep,
        logradouro: formData.logradouro,
        numero: formData.numero,
        complemento: formData.complemento,
        bairro: formData.bairro,
        cidade: formData.cidade,
        estado: formData.estado,
        descricao: formData.descricao,
        website: formData.website,
        responsavel: formData.responsavel
      }, ministryId);
      await registrarAcao({
        acao: 'editar',
        modulo: 'configuracoes',
        area: 'perfil',
        tabela_afetada: 'ministries',
        descricao: 'Perfil do ministério atualizado',
        status: 'sucesso',
      });
      onNotification('Sucesso', 'Dados do ministério atualizados com sucesso!', 'success');
      setIsEditing(false);
    } catch (error: any) {
      console.error('❌ Erro ao salvar perfil:', error);
      await registrarAcao({
        acao: 'editar',
        modulo: 'configuracoes',
        area: 'perfil',
        tabela_afetada: 'ministries',
        descricao: 'Falha ao atualizar perfil do ministério',
        status: 'erro',
        mensagem_erro: error?.message,
      });
      onNotification('Erro', error?.message || 'Erro ao salvar. Tente novamente.', 'error');
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Perfil do Ministério</h2>
          {formData.slug && (
            <p className="text-xs text-gray-500 font-mono mt-0.5">
              Slug público: <strong className="text-teal-700">{formData.slug}</strong>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {formData.slug && (
            <button
              type="button"
              onClick={() => setLinkModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition font-semibold text-sm flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Smartphone size={16} className="text-blue-600" />
              <span>Divulgar App do Membro</span>
            </button>
          )}
          <button
            onClick={() => setIsEditing(!isEditing)}
            className={`px-6 py-2 rounded-lg transition font-semibold cursor-pointer ${isEditing
              ? 'bg-gray-500 text-white hover:bg-gray-600'
              : 'bg-teal-600 text-white hover:bg-teal-700'
              }`}
          >
            {isEditing ? '❌ Cancelar' : '✏️ Editar'}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Nome do Ministério</label>
            <input
              type="text"
              name="nomeMinisterio"
              value={formData.nomeMinisterio}
              onChange={handleChange}
              disabled={!isEditing}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">CNPJ</label>
            <input
              type="text"
              name="cnpj"
              value={formData.cnpj}
              onChange={handleChange}
              disabled={!isEditing}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Email</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              disabled={!isEditing}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Telefone</label>
            <input
              type="tel"
              name="telefone"
              value={formData.telefone}
              onChange={handleChange}
              disabled={!isEditing}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Website</label>
            <input
              type="url"
              name="website"
              value={formData.website}
              onChange={handleChange}
              disabled={!isEditing}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Presidente</label>
            <input
              type="text"
              name="responsavel"
              value={formData.responsavel}
              onChange={handleChange}
              disabled={!isEditing}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-gray-100">
          <h3 className="text-base font-bold text-gray-800 mb-3">Endereço da Sede</h3>
          <EnderecoForm
            values={{
              cep: formData.cep,
              logradouro: formData.logradouro,
              numero: formData.numero,
              complemento: formData.complemento,
              bairro: formData.bairro,
              cidade: formData.cidade,
              estado: formData.estado,
            }}
            onChange={handleAddressChange}
            onBulkChange={handleAddressBulkChange}
            isEditing={isEditing}
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Descrição</label>
          <textarea
            name="descricao"
            value={formData.descricao}
            onChange={handleChange}
            disabled={!isEditing}
            rows={3}
            placeholder="Informações sobre seu ministério"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Data de Fundação</label>
          <input
            type="date"
            name="dataCadastro"
            value={formData.dataCadastro}
            onChange={handleChange}
            disabled={!isEditing}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        {isEditing && (
          <div className="flex gap-4 pt-4">
            <button
              onClick={handleSave}
              className="flex-1 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-semibold"
            >
              ✓ Salvar Alterações
            </button>
            <button
              onClick={() => setIsEditing(false)}
              className="flex-1 px-6 py-2 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition font-semibold"
            >
              ✕ Descartar
            </button>
          </div>
        )}
      </div>

      <AppMembroLinkModal
        isOpen={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        slug={formData.slug}
        igrejaNome={formData.nomeMinisterio}
        logoUrl={formData.logo}
      />
    </div>
  );
}

// Componente Branding
function BrandingContent({ onNotification }: { onNotification: (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info') => void }) {
  const supabase = createClient();
  const { registrarAcao } = useAuditLog();
  // Fonte oficial do tenant — garante logo do ministério impersonado em sessões de impersonação.
  const { ministryId } = useUserContext();

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [assinaturaPresidente, setAssinaturaPresidente] = useState<string | null>(null);
  const [assinaturaSecretarioGeral, setAssinaturaSecretarioGeral] = useState<string | null>(null);
  const [salvandoAssinaturas, setSalvandoAssinaturas] = useState(false);

  useEffect(() => {
    console.log('[DIAGNOSTICO FRONT BRANDING] useEffect disparado. ministryId:', ministryId);
    if (!ministryId) return;
    fetchConfiguracaoIgrejaFromSupabase(supabase, ministryId)
      .then((config: any) => {
        console.log('[DIAGNOSTICO FRONT BRANDING] Objeto config recebido em .then():', config);
        console.log('[DIAGNOSTICO FRONT BRANDING] Chamando setLogoPreview() com:', config.logo || null);
        setLogoPreview(config.logo || null);
        setAssinaturaPresidente(config.assinatura_presidente || null);
        setAssinaturaSecretarioGeral(config.assinatura_secretario_geral || null);
      })
      .catch((err) => console.error('[DIAGNOSTICO FRONT BRANDING] Erro em fetchConfiguracaoIgrejaFromSupabase:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ministryId]);

  console.log('[DIAGNOSTICO FRONT BRANDING] Render de BrandingContent. logoPreview atual:', logoPreview ? `${logoPreview.substring(0, 30)}...` : null);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          if (img.width < 200 || img.height < 200) {
            onNotification('Aviso', 'A imagem deve ter no mínimo 200x200 pixels', 'warning');
            return;
          }
          const logoBase64 = event.target?.result as string;
          setLogoPreview(logoBase64);
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveLogo = async () => {
    if (logoPreview) {
      try {
        await updateConfiguracaoIgrejaInSupabase(supabase, { logo: logoPreview }, ministryId);
        await registrarAcao({
          acao: 'editar',
          modulo: 'configuracoes',
          area: 'branding',
          tabela_afetada: 'ministries',
          descricao: 'Logomarca do ministério atualizada',
          status: 'sucesso',
        });
        onNotification('Sucesso', 'Logomarca salva com sucesso!', 'success');
      } catch (error: any) {
        await registrarAcao({
          acao: 'editar',
          modulo: 'configuracoes',
          area: 'branding',
          tabela_afetada: 'ministries',
          descricao: 'Falha ao salvar logomarca',
          status: 'erro',
          mensagem_erro: error?.message,
        });
        onNotification('Erro', 'Erro ao salvar logomarca. Tente novamente.', 'error');
      }
    }
  };

  // Upload e Validação de Assinaturas Institucionais (PNG com transparência, máx 2MB)
  const processarArquivoAssinatura = (
    file: File,
    onSuccess: (base64: string) => void
  ) => {
    // 1. Validação de formato (PNG estrito)
    if (file.type !== 'image/png') {
      onNotification(
        'Formato Inválido',
        'Envie a assinatura exclusivamente em formato PNG com fundo transparente.',
        'warning'
      );
      return;
    }

    // 2. Validação de tamanho (máximo 2MB)
    const MAX_SIZE = 2 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      onNotification(
        'Arquivo Muito Grande',
        'A assinatura deve ter no máximo 2MB.',
        'warning'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        // Validação de dimensões mínimas para nitidez
        if (img.width < 100 || img.height < 30) {
          onNotification(
            'Resolução Baixa',
            'A assinatura deve possuir no mínimo 100x30 pixels para garantir nitidez em impressões.',
            'warning'
          );
          return;
        }
        onSuccess(base64);
      };
      img.onerror = () => {
        onNotification('Erro de Leitura', 'Não foi possível carregar o arquivo da assinatura.', 'error');
      };
      img.src = base64;
    };
    reader.readAsDataURL(file);
  };

  const handleSalvarAssinatura = async (
    tipo: 'assinatura_presidente' | 'assinatura_secretario_geral',
    novaImagem: string | null
  ) => {
    setSalvandoAssinaturas(true);
    try {
      await updateConfiguracaoIgrejaInSupabase(
        supabase,
        { [tipo]: novaImagem },
        ministryId
      );

      if (tipo === 'assinatura_presidente') {
        setAssinaturaPresidente(novaImagem);
      } else {
        setAssinaturaSecretarioGeral(novaImagem);
      }

      await registrarAcao({
        acao: novaImagem ? 'editar' : 'deletar',
        modulo: 'configuracoes',
        area: 'branding',
        tabela_afetada: 'configurations',
        descricao: novaImagem
          ? `Assinatura institucional (${tipo === 'assinatura_presidente' ? 'Pastor Presidente' : 'Secretário-Geral'}) atualizada`
          : `Assinatura institucional (${tipo === 'assinatura_presidente' ? 'Pastor Presidente' : 'Secretário-Geral'}) removida`,
        status: 'sucesso',
      });

      onNotification(
        'Sucesso',
        novaImagem ? 'Assinatura salva com sucesso!' : 'Assinatura removida com sucesso.',
        'success'
      );
    } catch (err: any) {
      await registrarAcao({
        acao: 'editar',
        modulo: 'configuracoes',
        area: 'branding',
        tabela_afetada: 'configurations',
        descricao: `Falha ao gerenciar assinatura institucional (${tipo})`,
        status: 'erro',
        mensagem_erro: err?.message,
      });
      onNotification('Erro', err?.message || 'Falha ao salvar assinatura. Tente novamente.', 'error');
    } finally {
      setSalvandoAssinaturas(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* ── SEÇÃO 1: LOGOMARCA ────────────────────────────────────────── */}
      <div>
        <h2 className="text-2xl font-bold text-gray-800 mb-6">Identidade Visual - Logomarca</h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <h3 className="text-lg font-bold text-gray-800 mb-4">Upload da Logomarca</h3>

            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center bg-gray-50 mb-4">
              <div className="text-5xl mb-3">📤</div>
              <p className="text-gray-600 text-sm mb-3">Clique ou arraste a imagem aqui</p>
              <p className="text-gray-500 text-xs mb-4">Dimensões recomendadas: 500x500px<br />Formatos: PNG, JPG, SVG | Máximo: 5MB</p>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoChange}
                className="hidden"
                id="logo-input"
              />
              <label
                htmlFor="logo-input"
                className="inline-block px-6 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 cursor-pointer font-semibold"
              >
                📁 Escolher Imagem
              </label>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-gray-800 mb-4">Prévia da Logomarca</h3>

            <div className="border border-gray-300 rounded-lg p-8 text-center bg-gray-50 mb-4 h-64 flex items-center justify-center">
              {logoPreview ? (
                <img src={logoPreview} alt="Logo Preview" className="max-h-full max-w-full object-contain" />
              ) : (
                <div className="text-gray-400">
                  <div className="text-5xl mb-2">🖼️</div>
                  <p>Nenhuma imagem selecionada</p>
                </div>
              )}
            </div>

            {logoPreview && (
              <button
                onClick={handleSaveLogo}
                className="w-full px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-semibold"
              >
                ✓ Salvar Logomarca
              </button>
            )}
          </div>
        </div>
      </div>

      <hr className="border-gray-200" />

      {/* ── SEÇÃO 2: ASSINATURAS INSTITUCIONAIS DINÂMICAS ────────────── */}
      <div>
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl">✍️</span>
            <h2 className="text-2xl font-bold text-gray-800">Assinaturas Institucionais</h2>
          </div>
          <p className="text-sm text-gray-600">
            Cadastre as assinaturas digitais dos representantes institucionais para inclusão automática e governança em documentos oficiais, cartas e certificados.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card: Assinatura do Pastor Presidente */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900">Assinatura do Pastor Presidente</h3>
                {assinaturaPresidente ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Cadastrada
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                    Não cadastrada
                  </span>
                )}
              </div>

              <p className="text-xs text-gray-500 mb-4">
                Envie a assinatura com fundo transparente, preferencialmente em PNG.
              </p>

              {/* Prévia sobre fundo quadriculado (checkerboard) */}
              <div
                className="w-full h-36 rounded-lg border border-gray-300 flex items-center justify-center p-3 relative overflow-hidden mb-4"
                style={{
                  backgroundColor: '#ffffff',
                  backgroundImage: `
                    linear-gradient(45deg, #f0f0f0 25%, transparent 25%),
                    linear-gradient(-45deg, #f0f0f0 25%, transparent 25%),
                    linear-gradient(45deg, transparent 75%, #f0f0f0 75%),
                    linear-gradient(-45deg, transparent 75%, #f0f0f0 75%)
                  `,
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                {assinaturaPresidente ? (
                  <img
                    src={assinaturaPresidente}
                    alt="Assinatura Pastor Presidente"
                    className="max-h-full max-w-full object-contain filter drop-shadow-xs"
                  />
                ) : (
                  <div className="text-center text-gray-400">
                    <div className="text-3xl mb-1">✍️</div>
                    <span className="text-xs font-medium">Nenhuma assinatura cadastrada</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-gray-100">
              <input
                type="file"
                accept="image/png"
                id="assinatura-presidente-input"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    processarArquivoAssinatura(file, (base64) => {
                      handleSalvarAssinatura('assinatura_presidente', base64);
                    });
                  }
                  e.target.value = '';
                }}
              />

              <div className="flex gap-2">
                <label
                  htmlFor="assinatura-presidente-input"
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                    assinaturaPresidente
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300'
                      : 'bg-[#123b63] hover:bg-[#0f2a45] text-white shadow-xs'
                  }`}
                >
                  {assinaturaPresidente ? '🔄 Substituir' : '📤 Enviar Assinatura'}
                </label>

                {assinaturaPresidente && (
                  <button
                    type="button"
                    disabled={salvandoAssinaturas}
                    onClick={() => {
                      if (confirm('Deseja realmente remover a assinatura do Pastor Presidente?')) {
                        handleSalvarAssinatura('assinatura_presidente', null);
                      }
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold border border-red-200 text-red-600 hover:bg-red-50 transition disabled:opacity-50"
                  >
                    🗑️ Remover
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Card: Assinatura do Secretário-Geral */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900">Assinatura do Secretário-Geral</h3>
                {assinaturaSecretarioGeral ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Cadastrada
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                    Não cadastrada
                  </span>
                )}
              </div>

              <p className="text-xs text-gray-500 mb-4">
                Envie a assinatura com fundo transparente, preferencialmente em PNG.
              </p>

              {/* Prévia sobre fundo quadriculado (checkerboard) */}
              <div
                className="w-full h-36 rounded-lg border border-gray-300 flex items-center justify-center p-3 relative overflow-hidden mb-4"
                style={{
                  backgroundColor: '#ffffff',
                  backgroundImage: `
                    linear-gradient(45deg, #f0f0f0 25%, transparent 25%),
                    linear-gradient(-45deg, #f0f0f0 25%, transparent 25%),
                    linear-gradient(45deg, transparent 75%, #f0f0f0 75%),
                    linear-gradient(-45deg, transparent 75%, #f0f0f0 75%)
                  `,
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                {assinaturaSecretarioGeral ? (
                  <img
                    src={assinaturaSecretarioGeral}
                    alt="Assinatura Secretário-Geral"
                    className="max-h-full max-w-full object-contain filter drop-shadow-xs"
                  />
                ) : (
                  <div className="text-center text-gray-400">
                    <div className="text-3xl mb-1">✍️</div>
                    <span className="text-xs font-medium">Nenhuma assinatura cadastrada</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-gray-100">
              <input
                type="file"
                accept="image/png"
                id="assinatura-secretario-input"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    processarArquivoAssinatura(file, (base64) => {
                      handleSalvarAssinatura('assinatura_secretario_geral', base64);
                    });
                  }
                  e.target.value = '';
                }}
              />

              <div className="flex gap-2">
                <label
                  htmlFor="assinatura-secretario-input"
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                    assinaturaSecretarioGeral
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300'
                      : 'bg-[#123b63] hover:bg-[#0f2a45] text-white shadow-xs'
                  }`}
                >
                  {assinaturaSecretarioGeral ? '🔄 Substituir' : '📤 Enviar Assinatura'}
                </label>

                {assinaturaSecretarioGeral && (
                  <button
                    type="button"
                    disabled={salvandoAssinaturas}
                    onClick={() => {
                      if (confirm('Deseja realmente remover a assinatura do Secretário-Geral?')) {
                        handleSalvarAssinatura('assinatura_secretario_geral', null);
                      }
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold border border-red-200 text-red-600 hover:bg-red-50 transition disabled:opacity-50"
                  >
                    🗑️ Remover
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Alerta de Governança e Segurança */}
        <div className="mt-6 p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-900">
          <span className="text-base shrink-0">🛡️</span>
          <div className="space-y-1 leading-relaxed">
            <p className="font-bold">Regra de Segurança e Governança Institucional:</p>
            <p>
              As assinaturas institucionais são elementos gráficos protegidos e restritos ao ministério. Em documentos de alto impacto (como <strong>Cartas de Mudança e Desligamento</strong>), a assinatura do Pastor Presidente somente é inserida na emissão oficial após deliberação favorável registrada na Presidência, permanecendo bloqueada em pré-visualizações não autorizadas.
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <p className="text-sm text-gray-700">
          💡 <strong>Dica:</strong> As informações do ministério (nome, endereço, CNPJ, telefone, email) são configuradas na aba <strong>"Perfil do Ministério"</strong> e serão exibidas automaticamente no cabeçalho dos relatórios em PDF.
        </p>
      </div>
    </div>
  );
}

// Componente Plano
function PlanoContent({ onNotification }: { onNotification: (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info') => void }) {
  const userCtx = useUserContext();
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [planoSelecionado, setPlanoSelecionado] = useState<SubscriptionPlan | null>(null);
  const [criandoTicket, setCriandoTicket] = useState(false);
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const dialog = useAppDialog();
  const { registrarAcao } = useAuditLog();

  const [planosDB, setPlanosDB] = useState<SubscriptionPlan[]>([]);
  const [planoAtual, setPlanoAtual] = useState<SubscriptionPlan | null>(null);
  const [planoInicio, setPlanoInicio] = useState<string>('');
  const [planoRenovacao, setPlanoRenovacao] = useState<string>('');
  const [planoStatus, setPlanoStatus] = useState<string>('ativo');
  const [loading, setLoading] = useState(true);
  const [ministryId, setMinistryId] = useState<string>('');

  const buildRecursos = (plan: SubscriptionPlan): string[] => {
    const r: string[] = [];
    if (plan.max_users > 0) r.push(`Até ${plan.max_users} Usuários Administrativos`);
    if (plan.max_members > 0) r.push(`Até ${plan.max_members.toLocaleString('pt-BR')} Membros`);
    else r.push('Membros ilimitados');
    if ((plan as any).max_ministerios > 0) r.push(`Até ${(plan as any).max_ministerios} Igrejas inclusas`);
    if ((plan as any).additional_church_monthly_fee > 0) {
      r.push(`R$ ${Number((plan as any).additional_church_monthly_fee).toFixed(2)}/mês por igreja adicional`);
    }
    if ((plan as any).additional_admin_users_per_church > 0) {
      r.push(`+${(plan as any).additional_admin_users_per_church} admins por igreja adicional`);
    }
    if (plan.has_advanced_reports) r.push('Relatórios Avançados');
    if (plan.has_api_access) r.push('Acesso à API');
    if (plan.has_priority_support) r.push('Suporte Prioritário');
    if (plan.has_custom_domain) r.push('Domínio Personalizado');
    if (plan.has_white_label) r.push('White Label');
    if (plan.has_automation) r.push('Automação');
    return r;
  };

  const buildModulos = (plan: SubscriptionPlan): string[] => {
    const dbModulos = Array.isArray((plan as any).modulos) ? (plan as any).modulos : [];
    if (dbModulos.length > 0) return dbModulos;
    const normalizeKey = (v: string) =>
      v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
    const key = normalizeKey(plan.slug || plan.name || '');
    const base = ['Secretaria Geral', 'Achados e Perdidos', 'Patrimônio', 'Geolocalização', 'Auditoria'];
    if (key === 'basic' || key === 'basico') return base;
    if (key === 'starter') return [...base, 'Tesouraria', 'Missões', 'Chat Interno', 'EBD'];
    if (key === 'intermediario') return [...base, 'Tesouraria', 'Missões', 'Chat Interno', 'EBD', 'Funcionários', 'Comissão', 'Kids', 'Reuniões'];
    if (key === 'profissional' || key === 'professional') return [...base, 'Tesouraria', 'Missões', 'Chat Interno', 'EBD', 'Funcionários', 'Comissão', 'Kids', 'Reuniões', 'Eventos', 'Financeiro', 'Presidência'];
    if (key === 'expert' || key === 'enterprise') return [...base, 'Tesouraria', 'Missões', 'Chat Interno', 'EBD', 'Funcionários', 'Comissão', 'Kids', 'Reuniões', 'Eventos', 'Financeiro', 'Presidência', 'White Label', 'API', 'Suporte Prioritário'];
    // Fallback: usa flags do banco
    const m: string[] = [...base];
    if ((plan as any).has_modulo_financeiro) m.push('Tesouraria');
    if ((plan as any).has_modulo_eventos) m.push('Eventos');
    if ((plan as any).has_modulo_reunioes) m.push('Reuniões');
    if (plan.has_advanced_reports) m.push('Relatórios Avançados');
    if (plan.has_api_access) m.push('API');
    if (plan.has_priority_support) m.push('Suporte Prioritário');
    if (plan.has_white_label) m.push('White Label');
    return m;
  };

  const buildModulosDiff = (plan: SubscriptionPlan): { diff: string[]; base: string } => {
    const normalizeKey = (v: string) =>
      v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
    const key = normalizeKey(plan.slug || plan.name || '');
    if (key === 'basic' || key === 'basico') return { diff: ['Secretaria Geral', 'Achados e Perdidos', 'Patrimônio', 'Geolocalização', 'Auditoria'], base: '' };
    if (key === 'starter') return { diff: ['Tesouraria', 'Missões', 'Chat Interno', 'EBD'], base: 'Todos do Basic' };
    if (key === 'intermediario') return { diff: ['Funcionários', 'Comissão', 'Kids', 'Reuniões'], base: 'Todos do Starter' };
    if (key === 'profissional' || key === 'professional') return { diff: ['Eventos', 'Financeiro', 'Presidência'], base: 'Todos do Intermediário' };
    if (key === 'expert' || key === 'enterprise') return { diff: ['White Label', 'API', 'Suporte Prioritário'], base: 'Todos do Profissional' };
    return { diff: buildModulos(plan), base: '' };
  };

  useEffect(() => {
    if (userCtx.loading) return;
    if (!podeAcessarPlanoMinisterio(userCtx.nivel)) {
      setLoading(false);
      return;
    }
    const supabase = createClient();

    const load = async () => {
      try {
        // 1) Carregar planos ativos diretamente do banco
        const { data: plansData } = await supabase
          .from('subscription_plans')
          .select('*, has_modulo_financeiro, has_modulo_eventos, has_modulo_reunioes, additional_church_monthly_fee, additional_admin_users_per_church')
          .eq('is_active', true)
          .order('price_monthly', { ascending: true });

        const plans = (plansData || []) as SubscriptionPlan[];
        setPlanosDB(plans);

        // 2) Resolver ministryId
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const mId = userCtx.ministryId;
        if (!mId) return;
        setMinistryId(mId);

        // 3) Buscar dados do ministério com JOIN no plano (coluna subscription_plan_id existe após migration 20260403200000)
        const { data: mData } = await supabase
          .from('ministries')
          .select('plan, subscription_plan_id, subscription_status, subscription_start_date, subscription_end_date, created_at, subscription_plans:subscription_plan_id(id, slug, name, price_monthly, price_annually, description, max_users, max_members, max_ministerios, additional_church_monthly_fee, additional_admin_users_per_church, has_api_access, has_custom_domain, has_advanced_reports, has_priority_support, has_white_label, has_automation, has_modulo_financeiro, has_modulo_eventos, has_modulo_reunioes, is_active, display_order, is_price_on_request)')
          .eq('id', mId)
          .maybeSingle();

        setPlanoStatus(String((mData as any)?.subscription_status || 'ativo'));
        setPlanoInicio((mData as any)?.subscription_start_date || (mData as any)?.created_at || '');
        setPlanoRenovacao((mData as any)?.subscription_end_date || '');

        // 4) Plano atual: UUID via JOIN > slug exato no campo plan
        let found: SubscriptionPlan | null = null;
        const joinedPlan = (mData as any)?.subscription_plans;
        if (joinedPlan?.id) {
          found = plans.find(p => p.id === joinedPlan.id) || (joinedPlan as SubscriptionPlan);
        }
        if (!found) {
          const slug = String((mData as any)?.plan || '').toLowerCase().trim();
          if (slug) {
            found = plans.find(p => p.slug.toLowerCase() === slug)
              || plans.find(p => p.name.toLowerCase() === slug)
              || null;
          }
        }
        setPlanoAtual(found);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [userCtx.loading, userCtx.nivel, userCtx.ministryId]);

  const handleUpgradeClick = (plano: SubscriptionPlan) => {
    setPlanoSelecionado(plano);
    setShowUpgradeModal(true);
  };

  const handleConfirmUpgrade = async () => {
    if (!podeAcessarPlanoMinisterio(userCtx.nivel)) {
      await dialog.alert({ title: 'Acesso Negado', type: 'error', message: 'Você não tem permissão para alterar ou solicitar upgrade de plano.' });
      return;
    }
    try {
      setCriandoTicket(true);
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        await dialog.alert({ title: 'Erro', type: 'error', message: 'Você precisa estar logado para solicitar upgrade' });
        return;
      }

      const mId = ministryId || userCtx.ministryId;

      if (!mId) {
        await dialog.alert({ title: 'Erro', type: 'error', message: 'Ministério não encontrado' });
        return;
      }

      const titulo = `Solicitação de Upgrade de Plano: ${planoSelecionado?.name || 'Desconhecido'}`;
      const precoStr = planoSelecionado?.is_price_on_request ? 'Consulte-nos' : `${formatarPreco(planoSelecionado?.price_monthly || 0)}/mês`;
      const descricao = `Solicitação de upgrade do plano "${planoAtual?.name || 'Atual'}" para "${planoSelecionado?.name || 'Desconhecido'}".\n\nNovo plano: ${precoStr}\n\nFavor processar esta solicitação comercial.`;

      const { error: ticketError } = await supabase
        .from('support_tickets')
        .insert([{ ministry_id: mId, user_id: user.id, subject: titulo, description: descricao, category: 'Upgrade de Plano', priority: 'high', status: 'open' }])
        .select();

      if (ticketError) {
        await registrarAcao({ acao: 'criar', modulo: 'configuracoes', area: 'plano', tabela_afetada: 'support_tickets', descricao: 'Tentativa de criar ticket de upgrade falhou', status: 'erro', mensagem_erro: ticketError.message });
        await dialog.alert({ title: 'Erro', type: 'error', message: 'Erro ao criar ticket: ' + ticketError.message });
        return;
      }

      await registrarAcao({ acao: 'criar', modulo: 'configuracoes', area: 'plano', tabela_afetada: 'support_tickets', descricao: `Ticket de upgrade criado: ${titulo}`, dados_novos: { plano_atual: planoAtual?.slug, plano_solicitado: planoSelecionado?.slug, titulo }, status: 'sucesso' });

      setShowUpgradeModal(false);
      setPlanoSelecionado(null);
      onNotification('Sucesso!', 'Ticket comercial enviado com sucesso! Um membro da nossa equipe entrará em contato em breve para processar seu upgrade.', 'success');
    } catch (error: any) {
      console.error('Erro ao confirmar upgrade:', error);
      onNotification('Erro', 'Erro ao processar upgrade: ' + (error?.message || 'Erro desconhecido'), 'error');
    } finally {
      setCriandoTicket(false);
    }
  };

  // Plano recomendado = próximo nível acima do atual
  const recommendedPlanId = (() => {
    if (planosDB.length === 0) return null;
    if (!planoAtual) return planosDB[Math.floor(planosDB.length / 2)]?.id || null;
    const idx = planosDB.findIndex(p => p.id === planoAtual.id);
    return idx >= 0 && idx < planosDB.length - 1 ? planosDB[idx + 1].id : null;
  })();

  if (!podeAcessarPlanoMinisterio(userCtx.nivel)) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p className="font-semibold text-lg text-gray-700">Acesso Restrito</p>
        <p className="text-sm mt-1">A visualização e gerenciamento do plano institucional são restritos a Administradores e à Presidência.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-800 mb-6">Plano de Assinatura</h2>

      {loading && <p className="text-sm text-gray-500 mb-4">Carregando dados do plano...</p>}

      {/* Plano não identificado */}
      {!loading && !planoAtual && (
        <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-4 mb-6 text-yellow-800 text-sm">
          Plano atual não identificado. Entre em contato com o suporte para regularizar sua assinatura.
        </div>
      )}

      {/* Card plano atual */}
      {planoAtual && (
        <div className="bg-gradient-to-r from-teal-600 to-teal-700 text-white rounded-xl shadow-lg p-8 mb-8">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
            <div>
              <p className="text-teal-200 text-xs font-semibold uppercase tracking-widest mb-1">Seu Plano Atual</p>
              <h3 className="text-3xl font-bold">{planoAtual.name}</h3>
              {planoAtual.description && <p className="text-teal-200 text-sm mt-1">{planoAtual.description}</p>}
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
              planoStatus === 'ativo' ? 'bg-emerald-400/30 text-emerald-100 border border-emerald-300/40' : 'bg-yellow-400/30 text-yellow-100 border border-yellow-300/40'
            }`}>{planoStatus}</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pb-6 border-b border-white/20">
            <div>
              <p className="text-teal-200 text-xs mb-1">Valor mensal</p>
              {planoAtual.is_price_on_request ? (
                <p className="text-2xl font-bold">Consulte-nos</p>
              ) : (
                <>
                  <p className="text-2xl font-bold">{formatarPreco(planoAtual.price_monthly)}</p>
                  {(planoAtual.price_annually ?? 0) > 0 && (
                    <p className="text-teal-300 text-xs mt-0.5">{formatarPreco(planoAtual.price_annually ?? 0)}/ano</p>
                  )}
                </>
              )}
            </div>
            <div>
              <p className="text-teal-200 text-xs mb-1">Usuários</p>
              <p className="text-xl font-bold">{planoAtual.max_users > 0 ? `Até ${planoAtual.max_users}` : 'Ilimitados'}</p>
            </div>
            <div>
              <p className="text-teal-200 text-xs mb-1">Ativo desde</p>
              <p className="text-lg font-semibold">{planoInicio ? new Date(planoInicio).toLocaleDateString('pt-BR') : '—'}</p>
            </div>
            <div>
              <p className="text-teal-200 text-xs mb-1">Próxima renovação</p>
              <p className="text-lg font-semibold">{planoRenovacao ? new Date(planoRenovacao).toLocaleDateString('pt-BR') : '—'}</p>
            </div>
          </div>

          <div className="mt-6">
            <p className="text-teal-200 text-xs font-semibold uppercase tracking-widest mb-3">Módulos Incluídos</p>
            <div className="flex flex-wrap gap-2">
              {buildModulos(planoAtual).map((m, i) => (
                <span key={i} className="flex items-center gap-1.5 px-3 py-1 bg-white/15 hover:bg-white/25 text-white text-xs font-medium rounded-full border border-white/20 transition">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300"></span>{m}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Lista de planos disponíveis */}
      {!loading && planosDB.length > 0 && (
        <>
          <h3 className="text-xl font-bold text-gray-800 mb-4">Planos Disponíveis</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {planosDB.map((plano) => {
              const isAtual = plano.id === planoAtual?.id;
              const isRecomendado = plano.id === recommendedPlanId && !isAtual;
              const recursos = buildRecursos(plano as any);
              const { diff, base } = buildModulosDiff(plano);
              const isExpanded = expandedPlanId === plano.id;
              return (
                <div key={plano.id} className={`rounded-xl shadow-md overflow-hidden bg-white flex flex-col ${
                  isRecomendado ? 'ring-2 ring-teal-500' : isAtual ? 'ring-2 ring-blue-500' : 'border border-gray-200'
                }`}>
                  {isRecomendado && (
                    <div className="bg-teal-500 text-white px-4 py-2 text-center text-xs font-bold uppercase tracking-widest">⭐ Recomendado</div>
                  )}
                  {isAtual && (
                    <div className="bg-blue-600 text-white px-4 py-2 text-center text-xs font-bold uppercase tracking-widest">✓ Plano Atual</div>
                  )}
                  <div className="p-5 flex flex-col flex-1">
                    <h4 className="text-lg font-bold text-gray-900 mb-1">{plano.name}</h4>
                    {plano.description && <p className="text-gray-400 text-xs mb-3 leading-relaxed">{plano.description}</p>}

                    <div className="mb-4">
                      {plano.is_price_on_request ? (
                        <p className="text-3xl font-bold text-teal-600">Consulte-nos</p>
                      ) : (
                        <>
                          <p className="text-3xl font-bold text-teal-600">{formatarPreco(plano.price_monthly)}<span className="text-sm font-normal text-gray-400">/mês</span></p>
                          {(plano.price_annually ?? 0) > 0 && (
                            <p className="text-gray-400 text-xs mt-0.5">{formatarPreco(plano.price_annually ?? 0)}/ano</p>
                          )}
                        </>
                      )}
                    </div>

                    <ul className="space-y-1.5 mb-4">
                      {recursos.map((feature, idx) => (
                        <li key={idx} className="flex items-center gap-2 text-xs text-gray-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-teal-500 flex-shrink-0"></span>{feature}
                        </li>
                      ))}
                    </ul>

                    {/* Botão expansível de módulos */}
                    <button
                      type="button"
                      onClick={() => setExpandedPlanId(isExpanded ? null : plano.id)}
                      className="flex items-center justify-between w-full text-xs font-semibold text-teal-600 hover:text-teal-800 py-2 border-t border-gray-100 mt-auto transition"
                    >
                      <span>Módulos inclusos</span>
                      <span className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}>▾</span>
                    </button>
                    <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
                      <div className="pt-3 pb-1 space-y-1.5">
                        {base && (
                          <div className="flex items-center gap-2 text-xs font-semibold text-gray-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-teal-600"></span>{base}
                          </div>
                        )}
                        {diff.map((m, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-gray-600">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>{m}
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        if (isAtual) return;
                        if (plano.is_price_on_request) {
                          window.open(`https://wa.me/5585991823050?text=Olá,%20gostaria%20de%20saber%20mais%20sobre%20o%2520plano%2520${encodeURIComponent(plano.name)}%2520do%2520Gestão%2520Eklésia.`, '_blank');
                        } else {
                          handleUpgradeClick(plano);
                        }
                      }}
                      disabled={isAtual}
                      className={`w-full mt-4 py-2.5 rounded-lg font-semibold text-sm transition ${
                        isAtual 
                          ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                          : plano.is_price_on_request 
                            ? 'bg-blue-600 text-white hover:bg-blue-700' 
                            : 'bg-teal-600 text-white hover:bg-teal-700'
                      }`}
                    >
                      {isAtual ? '✓ Plano Atual' : plano.is_price_on_request ? 'Falar com consultor' : 'Solicitar Upgrade'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal upgrade */}
      {showUpgradeModal && planoSelecionado && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6">
            <h3 className="text-2xl font-bold text-gray-800 mb-4">Solicitar Upgrade</h3>
            <p className="text-gray-600 mb-4">
              Um ticket comercial será criado e nossa equipe de suporte entrará em contato para processar seu upgrade para o plano <strong>{planoSelecionado.name}</strong>.
            </p>
            <div className="bg-gray-50 rounded-lg p-4 mb-4 text-sm text-gray-700">
              <p>📦 <strong>{planoAtual?.name}</strong> → <strong>{planoSelecionado.name}</strong></p>
              <p className="mt-1">💰 {planoSelecionado.is_price_on_request ? 'Consulte-nos' : `${formatarPreco(planoSelecionado.price_monthly)}/mês`}</p>
            </div>
            <p className="text-sm text-gray-500 mb-6">Você receberá uma resposta por email em breve com os próximos passos.</p>
            <div className="flex gap-4">
              <button
                onClick={() => { setShowUpgradeModal(false); setPlanoSelecionado(null); }}
                disabled={criandoTicket}
                className="flex-1 px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 font-semibold disabled:opacity-50"
              >Cancelar</button>
              <button
                onClick={handleConfirmUpgrade}
                disabled={criandoTicket}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold disabled:opacity-50"
              >{criandoTicket ? 'Processando...' : 'Abrir Ticket'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



// Componente Nomenclaturas
function NomenclaturaContent({ onNotification }: { onNotification: (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info') => void }) {
  const dialog = useAppDialog();
  const userCtx = useUserContext();
  const { registrarAcao } = useAuditLog();
  const [isEditing, setIsEditing] = useState(false);

  const supabase = createClient();

  const ORG_NOMENCLATURAS_KEY = 'divisoes_organizacionais';
  const CARGOS_MINISTERIAIS_KEY = 'cargos_ministeriais';
  const ORG_NOMENCLATURAS_SCHEMA_VERSION = 3;

  type DivisionKey = 'divisaoPrincipal' | 'divisaoSecundaria' | 'divisaoTerciaria';
  type DivisionConfig = { opcao1: string; custom?: string[] };
  type NomenclaturasState = Record<DivisionKey, DivisionConfig>;

  const NATIVE_OPTIONS: Record<DivisionKey, string[]> = {
    // Divisão 1 agora usa as opções que eram da Divisão 3
    divisaoPrincipal: ['CONGREGAÇÃO', 'IGREJA', 'TEMPLO', 'NENHUMA'],
    divisaoSecundaria: ['CAMPO', 'SETOR', 'GRUPO', 'ÁREA', 'NENHUMA'],
    // Divisão 3: deixar apenas "NENHUMA" (usuário pode adicionar manualmente)
    divisaoTerciaria: ['NENHUMA']
  };

  const getDefaultNomenclaturas = (): NomenclaturasState => ({
    divisaoPrincipal: { opcao1: 'IGREJA', custom: [] },
    divisaoSecundaria: { opcao1: 'CAMPO', custom: [] },
    divisaoTerciaria: { opcao1: 'NENHUMA', custom: [] }
  });

  const normalizeCustomList = (custom: unknown): string[] => {
    if (!Array.isArray(custom)) return [];
    return custom
      .map(v => (typeof v === 'string' ? v.trim() : ''))
      .filter(Boolean)
      .map(v => v.toUpperCase());
  };

  const normalizeDivision = (key: DivisionKey, value: any, legacyThirdDivision = false): DivisionConfig => {
    const native = NATIVE_OPTIONS[key];
    const base = getDefaultNomenclaturas()[key];

    if (!value) return base;

    // Estrutura antiga: string direta
    if (typeof value === 'string') {
      const selected = value.trim().toUpperCase() || base.opcao1;
      if (key === 'divisaoTerciaria') {
        if (legacyThirdDivision) return { opcao1: 'NENHUMA', custom: [] };
        return { opcao1: native.includes(selected) ? selected : 'NENHUMA', custom: [] };
      }
      const custom = native.includes(selected) ? [] : [selected];
      return { opcao1: selected, custom };
    }

    const rawSelected = typeof value.opcao1 === 'string' ? value.opcao1 : base.opcao1;
    let selected = rawSelected.trim().toUpperCase() || base.opcao1;
    const custom = normalizeCustomList(value.custom);
    const customDedup = Array.from(new Set(custom));

    if (key === 'divisaoTerciaria') {
      if (legacyThirdDivision) return { opcao1: 'NENHUMA', custom: [] };
      const hasSelectedInCustom = customDedup.some(v => v.toUpperCase() === selected);
      if (!native.includes(selected) && !hasSelectedInCustom) selected = 'NENHUMA';
    }

    // Se o selecionado não for nativo nem custom, tratá-lo como custom.
    const all = new Set([...native, ...customDedup]);
    if (!all.has(selected) && key !== 'divisaoTerciaria') customDedup.push(selected);

    return { opcao1: selected, custom: Array.from(new Set(customDedup)) };
  };

  const normalizeNomenclaturas = (raw: any): NomenclaturasState => {
    const legacyThirdDivision = !!raw?.__legacyThirdDivision;
    return {
      divisaoPrincipal: normalizeDivision('divisaoPrincipal', raw?.divisaoPrincipal, legacyThirdDivision),
      divisaoSecundaria: normalizeDivision('divisaoSecundaria', raw?.divisaoSecundaria, legacyThirdDivision),
      divisaoTerciaria: normalizeDivision('divisaoTerciaria', raw?.divisaoTerciaria, legacyThirdDivision)
    };
  };

  const [nomenclaturas, setNomenclaturasState] = useState<NomenclaturasState>(() => getDefaultNomenclaturas());
  const [temp, setTemp] = useState<NomenclaturasState>(() => getDefaultNomenclaturas());
  const [novaOpcao, setNovaOpcao] = useState<Record<DivisionKey, string>>({
    divisaoPrincipal: '',
    divisaoSecundaria: '',
    divisaoTerciaria: ''
  });

  const [cargosMinisteriais, setCargosMinisteriais] = useState<CargoMinisterial[]>(() => getCargosMinisteriais());
  const [novoCargo, setNovoCargo] = useState('');

  const resolveMinistryId = async (): Promise<string | null> => {
    return userCtx.ministryId;
  };

  const buildOrgNomenclaturasPayload = (state: NomenclaturasState) => {
    return {
      schemaVersion: ORG_NOMENCLATURAS_SCHEMA_VERSION,
      divisaoPrincipal: state.divisaoPrincipal,
      divisaoSecundaria: state.divisaoSecundaria,
      divisaoTerciaria: state.divisaoTerciaria,
    };
  };

  const upsertOrgNomenclaturas = async (
    ministryId: string,
    state: NomenclaturasState,
    cargos: CargoMinisterial[]
  ) => {
    try {
      const { data: existingRow } = await supabase
        .from('configurations')
        .select('nomenclaturas')
        .eq('ministry_id', ministryId)
        .maybeSingle();

      const existingNomenclaturas = (existingRow as any)?.nomenclaturas || {};
      const payload = buildOrgNomenclaturasPayload(state);

      const { error: upsertErr } = await supabase
        .from('configurations')
        .upsert({
          ministry_id: ministryId,
          nomenclaturas: {
            ...existingNomenclaturas,
            [ORG_NOMENCLATURAS_KEY]: payload,
            [CARGOS_MINISTERIAIS_KEY]: cargos,
          },
          updated_at: new Date().toISOString(),
        } as any, { onConflict: 'ministry_id' });

      if (upsertErr) {
        console.error('❌ Erro ao salvar nomenclaturas:', upsertErr);
        throw new Error(upsertErr.message || 'Erro ao salvar nomenclaturas');
      }

      console.log('✅ Nomenclaturas salvas com sucesso!');
    } catch (error) {
      console.error('❌ Erro em upsertOrgNomenclaturas:', error);
      throw error;
    }
  };

  const loadFromSupabaseOrMigrate = async () => {
    const ministryId = await resolveMinistryId();
    if (!ministryId) return;

    const { data: configRow, error: configErr } = await supabase
      .from('configurations')
      .select('nomenclaturas')
      .eq('ministry_id', ministryId)
      .maybeSingle();

    if (!configErr) {
      const rawNomenclaturas = (configRow as any)?.nomenclaturas || {};
      const org = rawNomenclaturas?.[ORG_NOMENCLATURAS_KEY];
      const cargos = rawNomenclaturas?.[CARGOS_MINISTERIAIS_KEY];
      if (Array.isArray(cargos)) {
        const normalizedCargos = normalizeCargosMinisteriais(cargos);
        setCargosMinisteriais(normalizedCargos);
        saveCargosMinisteriais(normalizedCargos);
      }
      if (org) {
        const schemaVersion = Number(org?.schemaVersion || 0);
        const normalized = normalizeNomenclaturas({
          divisaoPrincipal: org?.divisaoPrincipal,
          divisaoSecundaria: org?.divisaoSecundaria,
          divisaoTerciaria: org?.divisaoTerciaria,
          __legacyThirdDivision: schemaVersion < ORG_NOMENCLATURAS_SCHEMA_VERSION,
        });
        setNomenclaturasState(normalized);
        setTemp(normalized);
        return;
      }
    }

    let nextState = getDefaultNomenclaturas();
    await upsertOrgNomenclaturas(ministryId, nextState, cargosMinisteriais);
    setNomenclaturasState(nextState);
    setTemp(nextState);
  };

  useEffect(() => {
    if (userCtx.ministryId) {
      loadFromSupabaseOrMigrate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userCtx.ministryId]);

  const handleSelectChange = (nivel: DivisionKey, value: string) => {
    const selected = (value || '').trim().toUpperCase();
    setTemp(prev => ({
      ...prev,
      [nivel]: {
        ...prev[nivel],
        opcao1: selected
      }
    }));
  };

  const handleAddCustomOption = (nivel: DivisionKey) => {
    const raw = novaOpcao[nivel] || '';
    const value = raw.trim().toUpperCase();

    if (!value) {
      onNotification('Aviso', 'Digite uma nomenclatura para adicionar.', 'warning');
      return;
    }

    const native = NATIVE_OPTIONS[nivel];
    const currentCustom = temp[nivel].custom || [];
    const exists = [...native, ...currentCustom].some(v => v.toUpperCase() === value);
    if (exists) {
      onNotification('Aviso', 'Essa opção já existe.', 'warning');
      return;
    }

    setTemp(prev => ({
      ...prev,
      [nivel]: {
        ...prev[nivel],
        opcao1: value,
        custom: [...(prev[nivel].custom || []), value]
      }
    }));
    setNovaOpcao(prev => ({ ...prev, [nivel]: '' }));
  };

  const handleDeleteCustomOption = (nivel: DivisionKey, value: string) => {
    const toDelete = (value || '').trim().toUpperCase();
    setTemp(prev => {
      const custom = (prev[nivel].custom || []).filter(v => v.toUpperCase() !== toDelete);
      const nextSelected = prev[nivel].opcao1?.toUpperCase() === toDelete ? 'NENHUMA' : prev[nivel].opcao1;
      return {
        ...prev,
        [nivel]: {
          ...prev[nivel],
          opcao1: nextSelected,
          custom
        }
      };
    });
  };

  const handleSave = async () => {
    console.log('💾 handleSave chamado');
    console.log('📋 Dados a salvar:', temp);
    setNomenclaturasState(temp);

    try {
      const ministryId = await resolveMinistryId();
      if (!ministryId) {
        onNotification('Erro', 'Não foi possível identificar seu ministério.', 'error');
        return;
      }

      await upsertOrgNomenclaturas(ministryId, temp, cargosMinisteriais);

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('nomenclaturas', JSON.stringify(temp));
          localStorage.setItem(NOMENCLATURAS_SCHEMA_VERSION_KEY, NOMENCLATURAS_SCHEMA_VERSION);
          window.dispatchEvent(new Event('nomenclaturas_updated'));
          window.dispatchEvent(new StorageEvent('storage', { key: 'nomenclaturas' }));
        } catch {
          // ignore
        }
      }

      setNomenclaturasState(temp);
      setIsEditing(false);
      await registrarAcao({
        acao: 'editar',
        modulo: 'configuracoes',
        area: 'nomenclaturas',
        tabela_afetada: 'configurations',
        descricao: 'Nomenclaturas e cargos ministeriais atualizados',
        status: 'sucesso',
      });
      onNotification('Sucesso', 'Nomenclaturas atualizadas com sucesso!', 'success');
    } catch (error: any) {
      console.error('❌ Erro ao salvar nomenclaturas:', error);
      await registrarAcao({
        acao: 'editar',
        modulo: 'configuracoes',
        area: 'nomenclaturas',
        tabela_afetada: 'configurations',
        descricao: 'Falha ao salvar nomenclaturas',
        status: 'erro',
        mensagem_erro: error?.message,
      });
      onNotification('Erro', `Erro ao salvar: ${error?.message || 'Tente novamente'}`, 'error');
    }
  };

  const handleCancel = () => {
    console.log('❌ Cancelando edição, revertendo para:', nomenclaturas);
    setTemp(nomenclaturas);
    setIsEditing(false);
  };

  const toggleCargo = (id: number) => {
    const nextCargos = cargosMinisteriais.map(cargo =>
      cargo.id === id ? { ...cargo, ativo: !cargo.ativo } : cargo
    );
    setCargosMinisteriais(nextCargos);
    saveCargosMinisteriais(nextCargos);
  };

  const adicionarCargo = () => {
    const nomeNormalizado = novoCargo.trim();

    // Validações
    if (!nomeNormalizado) {
      onNotification('Aviso', 'Por favor, digite o nome do cargo.', 'warning');
      return;
    }

    // Verificar duplicados (case insensitive)
    const jaExiste = cargosMinisteriais.some(
      cargo => cargo.nome.toLowerCase() === nomeNormalizado.toLowerCase()
    );

    if (jaExiste) {
      onNotification('Aviso', 'Este cargo já existe na lista.', 'warning');
      return;
    }

    // Adicionar novo cargo
    const novoId = Math.max(...cargosMinisteriais.map(c => c.id), 0) + 1;
    const novoCargoObj: CargoMinisterial = {
      id: novoId,
      nome: nomeNormalizado,
      ativo: true
    };

    const nextCargos = [...cargosMinisteriais, novoCargoObj];
    setCargosMinisteriais(nextCargos);
    saveCargosMinisteriais(nextCargos);
    setNovoCargo('');
    onNotification('Sucesso', `Cargo "${nomeNormalizado}" adicionado com sucesso!`, 'success');
  };

  const removerCargo = async (id: number) => {
    const cargo = cargosMinisteriais.find(c => c.id === id);
    if (!cargo) return;

    const ok = await dialog.confirm({
      title: 'Confirmar',
      type: 'warning',
      message: `Deseja realmente remover o cargo "${cargo.nome}"?`,
      confirmText: 'OK',
      cancelText: 'Cancelar',
    })

    if (ok) {
      const nextCargos = cargosMinisteriais.filter(c => c.id !== id);
      setCargosMinisteriais(nextCargos);
      saveCargosMinisteriais(nextCargos);
      onNotification('Sucesso', `Cargo "${cargo.nome}" removido com sucesso!`, 'success');
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Nomenclaturas da Organização</h2>
        <button
          onClick={() => setIsEditing(!isEditing)}
          className={`px-6 py-2 rounded-lg transition font-semibold ${isEditing
            ? 'bg-gray-500 text-white hover:bg-gray-600'
            : 'bg-teal-600 text-white hover:bg-teal-700'
            }`}
        >
          {isEditing ? '❌ Cancelar' : '✏️ Editar'}
        </button>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
        <p className="text-blue-900 text-sm">
          <strong>ℹ️</strong> Customize os nomes das divisões internas e os cargos ministeriais do seu ministério.
        </p>
      </div>

      {/* Seção: Divisões */}
      <div className="mb-8">
        <h3 className="text-xl font-bold text-gray-800 mb-4">🏢 Divisões Organizacionais</h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {(['divisaoPrincipal', 'divisaoSecundaria', 'divisaoTerciaria'] as DivisionKey[]).map((key, index) => (
            <div key={key} className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
              <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span>{index + 1}️⃣</span> {index === 0 ? 'Primeira' : index === 1 ? 'Segunda' : 'Terceira'} Divisão
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Nomenclatura</label>
                  {isEditing ? (
                    <div className="space-y-3">
                      <select
                        value={temp[key].opcao1}
                        onChange={(e) => handleSelectChange(key, e.target.value)}
                        autoFocus={index === 0}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
                      >
                        {Array.from(
                          new Set([
                            ...NATIVE_OPTIONS[key],
                            ...(temp[key].custom || [])
                          ])
                        ).map(option => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>

                      <div className="flex gap-3">
                        <input
                          type="text"
                          value={novaOpcao[key]}
                          onChange={(e) => setNovaOpcao(prev => ({ ...prev, [key]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddCustomOption(key);
                          }}
                          placeholder="Digite um novo valor"
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <button
                          onClick={() => handleAddCustomOption(key)}
                          className="px-5 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition font-semibold whitespace-nowrap"
                        >
                          ➕ Adicionar
                        </button>
                      </div>

                      {(temp[key].custom || []).length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs text-gray-600">Opções personalizadas:</p>
                          <div className="space-y-2">
                            {(temp[key].custom || []).map(option => (
                              <div key={option} className="flex items-center justify-between p-2 border border-gray-200 rounded-lg bg-gray-50">
                                <span className="text-sm font-semibold text-gray-800">{option}</span>
                                <button
                                  onClick={() => handleDeleteCustomOption(key, option)}
                                  className="text-red-500 hover:text-red-700 transition"
                                  title="Remover opção personalizada"
                                >
                                  🗑️
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-lg font-semibold text-teal-700">{nomenclaturas[key].opcao1}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Seção: Cargos Ministeriais */}
      <div className="mb-8">
        <h3 className="text-xl font-bold text-gray-800 mb-4">⛪ Cargos Ministeriais</h3>
        <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {cargosMinisteriais.map(cargo => (
              <div key={cargo.id} className={`flex items-center gap-3 p-3 border border-gray-300 rounded-lg ${isEditing ? 'hover:bg-gray-50' : 'bg-gray-50 opacity-75'}`}>
                <input
                  type="checkbox"
                  checked={cargo.ativo}
                  onChange={() => toggleCargo(cargo.id)}
                  disabled={!isEditing}
                  className={`w-5 h-5 ${isEditing ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                />
                <span className={`flex-1 font-semibold ${cargo.ativo ? 'text-gray-800' : 'text-gray-400 line-through'}`}>
                  {cargo.nome}
                </span>
                {isEditing && !CARGOS_NATIVOS_NOMES.some(n => n.toLowerCase() === cargo.nome.toLowerCase()) && (
                  <button
                    onClick={() => removerCargo(cargo.id)}
                    className="text-red-500 hover:text-red-700 transition"
                    title="Remover cargo"
                  >
                    🗑️
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Campo para adicionar novo cargo */}
          {isEditing && (
            <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h4 className="text-sm font-bold text-gray-800 mb-3">➕ Adicionar Novo Cargo</h4>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={novoCargo}
                  onChange={(e) => setNovoCargo(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && adicionarCargo()}
                  placeholder="Ex: Cooperador, Obreiro, etc."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <button
                  onClick={adicionarCargo}
                  className="px-6 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition font-semibold whitespace-nowrap"
                >
                  ➕ Adicionar
                </button>
              </div>
              <p className="text-xs text-gray-600 mt-2">
                💡 Digite o nome do novo cargo e clique em "Adicionar". Você pode remover cargos personalizados clicando no ícone 🗑️.
              </p>
            </div>
          )}

          <p className="text-xs text-gray-600 mt-4">
            💡 Marque os cargos que deseja disponibilizar no sistema. Eles aparecerão no formulário de cadastro de ministros.
          </p>
        </div>
      </div>

      {isEditing && (
        <div className="flex gap-4 mt-6">
          <button
            onClick={handleSave}
            className="flex-1 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-semibold"
          >
            ✓ Salvar
          </button>
          <button
            onClick={handleCancel}
            className="flex-1 px-6 py-3 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition font-semibold"
          >
            ✕ Descartar
          </button>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Componente: Gateways de Pagamento
// =============================================================================
// Exibe cards para ASAAS e EFI. Permite configurar credenciais e ativar/desativar.
// Apenas ADMINISTRADOR / owner pode ver e editar esta aba.
// =============================================================================

type GwStatus = 'not_configured' | 'configured' | 'connected' | 'error'

interface GatewayRow {
  id: string
  gateway: 'asaas' | 'efi'
  environment: 'sandbox' | 'production'
  display_name: string | null
  is_active: boolean
  status: GwStatus
  has_credentials: boolean
  masked_credentials: Record<string, string | null> | null
  webhook_token: string
  webhook_url_hint: string | null
  last_test_at: string | null
  last_test_ok: boolean | null
  last_error: string | null
  updated_at: string
  asaas_webhook_status: 'pending' | 'registered' | 'failed' | null
  asaas_webhook_registered_at: string | null
}

const GW_LABELS: Record<string, { name: string; color: string; bg: string; description: string }> = {
  asaas: {
    name: 'ASAAS',
    color: 'text-blue-700',
    bg: 'bg-blue-50 border-blue-200',
    description: 'Cobrança bancária, PIX, cartão e boleto. Plataforma brasileira mais utilizada por igrejas.',
  },
  efi: {
    name: 'EFI Bank (Gerencianet)',
    color: 'text-green-700',
    bg: 'bg-green-50 border-green-200',
    description: 'PIX, boleto e link de pagamento. Opção econômica com API própria.',
  },
}

const STATUS_BADGE: Record<GwStatus, { label: string; cls: string }> = {
  not_configured: { label: 'Não configurado', cls: 'bg-gray-100 text-gray-600' },
  configured:     { label: 'Configurado',     cls: 'bg-yellow-100 text-yellow-700' },
  connected:      { label: 'Conectado',       cls: 'bg-green-100 text-green-700' },
  error:          { label: 'Erro',            cls: 'bg-red-100 text-red-600' },
}

interface TestResult {
  ok: boolean
  latency_ms?: number
  message: string
  tested_at: string
}

function fmtDatetime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function GatewaysContent({ onNotification }: { onNotification: (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info') => void }) {
  const supabase = createClient()
  const [gateways, setGateways] = useState<GatewayRow[]>([])
  const [loading, setLoading] = useState(true)
  const [savingGw, setSavingGw] = useState<string | null>(null)
  const [testingGw, setTestingGw] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, TestResult | null>>({})
  const [modalGw, setModalGw] = useState<'asaas' | 'efi' | null>(null)
  const [formFields, setFormFields] = useState<Record<string, string>>({})
  const [envField, setEnvField] = useState<'sandbox' | 'production'>('sandbox')

  // Regra 2 & 3: Gerenciamento de Gateway Padrão
  const activeGateways = useMemo(() => gateways.filter((g: GatewayRow) => g.is_active && (g.status === 'connected' || g.status === 'configured')), [gateways])
  const [defaultGw, setDefaultGw] = useState<string>('')

  useEffect(() => {
    if (activeGateways.length === 1) {
      setDefaultGw(activeGateways[0].gateway)
    } else if (activeGateways.length > 1) {
      if (!defaultGw || !activeGateways.some((g: GatewayRow) => g.gateway === defaultGw)) {
        setDefaultGw(activeGateways[0].gateway)
      }
    } else {
      setDefaultGw('')
    }
  }, [activeGateways, defaultGw])

  async function fetchGateways() {
    setLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/v1/ministry/gateway', {
        headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
      })
      if (!res.ok) throw new Error(await res.text())
      const json = await res.json()
      setGateways((json.data as GatewayRow[]) || [])
    } catch (err) {
      console.error('[GatewaysContent] fetchGateways:', err)
      onNotification('Erro', 'Não foi possível carregar os gateways de pagamento.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchGateways()
    // fetchGateways é estável durante o mount — apenas carregamento inicial
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openModal(gw: 'asaas' | 'efi') {
    const existing = gateways.find(g => g.gateway === gw)
    setEnvField(existing?.environment ?? 'sandbox')
    setFormFields({})
    setModalGw(gw)
  }

  async function handleSave() {
    if (!modalGw) return
    setSavingGw(modalGw)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const body: Record<string, any> = {
        gateway:     modalGw,
        environment: envField,
      }
      if (Object.keys(formFields).length > 0) {
        body.credentials = formFields
      }
      const res = await fetch('/api/v1/ministry/gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Erro desconhecido')
      }
      onNotification('Sucesso', `Gateway ${modalGw.toUpperCase()} salvo com sucesso!`, 'success')
      setModalGw(null)
      await fetchGateways()
    } catch (err: any) {
      onNotification('Erro', err.message || 'Erro ao salvar gateway.', 'error')
    } finally {
      setSavingGw(null)
    }
  }

  async function handleToggle(gw: 'asaas' | 'efi', currentActive: boolean) {
    const row = gateways.find(g => g.gateway === gw)
    if (!row) return
    if (!row.has_credentials && !currentActive) {
      onNotification('Atenção', 'Configure as credenciais antes de ativar o gateway.', 'warning')
      return
    }
    setSavingGw(gw)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/v1/ministry/gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ gateway: gw, is_active: !currentActive }),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Erro desconhecido')
      }
      onNotification('Sucesso', `Gateway ${gw.toUpperCase()} ${!currentActive ? 'ativado' : 'desativado'}.`, 'success')
      await fetchGateways()
    } catch (err: any) {
      onNotification('Erro', err.message || 'Erro ao alternar gateway.', 'error')
    } finally {
      setSavingGw(null)
    }
  }

  async function handleRemove(gw: 'asaas' | 'efi') {
    setSavingGw(gw)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`/api/v1/ministry/gateway?gateway=${gw}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session?.access_token ?? ''}` },
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Erro desconhecido')
      }
      onNotification('Sucesso', `Credenciais do ${gw.toUpperCase()} removidas.`, 'success')
      setTestResults(r => ({ ...r, [gw]: null }))
      await fetchGateways()
    } catch (err: any) {
      onNotification('Erro', err.message || 'Erro ao remover credenciais.', 'error')
    } finally {
      setSavingGw(null)
    }
  }

  async function handleTest(gw: 'asaas' | 'efi') {
    setTestingGw(gw)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/v1/ministry/gateway/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ gateway: gw }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro desconhecido')
      const result: TestResult = {
        ok:         json.ok,
        latency_ms: json.latency_ms,
        message:    json.message,
        tested_at:  json.tested_at,
      }
      setTestResults(r => ({ ...r, [gw]: result }))
      // Atualiza o status local para refletir o resultado sem recarregar tudo
      setGateways(gs => gs.map(g =>
        g.gateway === gw
          ? { ...g, status: json.status as GwStatus, last_test_at: json.tested_at, last_test_ok: json.ok }
          : g
      ))
    } catch (err: any) {
      setTestResults(r => ({
        ...r,
        [gw]: { ok: false, message: err.message || 'Erro ao testar conexão.', tested_at: new Date().toISOString() },
      }))
    } finally {
      setTestingGw(null)
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Carregando configurações de pagamento...</div>
  }

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-800 mb-2">💳 Gateways de Pagamento</h2>
      <p className="text-gray-500 text-sm mb-6">
        Configure os gateways de pagamento do seu ministério. As credenciais são
        armazenadas criptografadas e nunca são exibidas em texto claro.
      </p>

      {/* Regra 3: Configuração de Gateway Padrão quando 2 ou mais gateways ativos */}
      {activeGateways.length >= 2 && (
        <div className="mb-6 p-4 bg-blue-50/80 border border-blue-200 rounded-xl flex items-center justify-between flex-wrap gap-4">
          <div>
            <h3 className="text-sm font-bold text-blue-900 flex items-center gap-2">
              ⭐ Gateway Padrão
            </h3>
            <p className="text-xs text-blue-700 mt-0.5">
              Escolha qual gateway de pagamento será utilizado automaticamente para a emissão de novos QR Codes e Links PIX.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-blue-900">Selecionar Padrão:</label>
            <select
              value={defaultGw}
              onChange={(e) => {
                setDefaultGw(e.target.value)
                onNotification('Sucesso', `Gateway padrão alterado para ${GW_LABELS[e.target.value]?.name ?? e.target.value.toUpperCase()}.`, 'info')
              }}
              className="bg-white border border-blue-300 text-blue-900 text-xs font-semibold rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
            >
              {activeGateways.map(g => (
                <option key={g.gateway} value={g.gateway}>
                  {GW_LABELS[g.gateway]?.name ?? g.gateway.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {(['asaas', 'efi'] as const).map(gw => {
          const meta       = GW_LABELS[gw]
          const row        = gateways.find(g => g.gateway === gw)
          const status     = row?.status ?? 'not_configured'
          const badge      = STATUS_BADGE[status]
          const masked     = row?.masked_credentials
          const isBusy     = savingGw === gw
          const isTesting  = testingGw === gw
          const isAnyBusy  = isBusy || isTesting
          const testResult = testResults[gw] ?? null
          const isDefault  = defaultGw === gw

          return (
            <div key={gw} className={`border rounded-xl p-5 relative ${meta.bg}`}>
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className={`text-lg font-bold ${meta.color}`}>{meta.name}</h3>
                    {isDefault && (
                      <span className="bg-amber-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-sm">
                        ★ Padrão
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">{meta.description}</p>
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>

              {/* Ambiente */}
              {row && (
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-3">
                  <span className={`px-2 py-0.5 rounded font-medium ${row.environment === 'production' ? 'bg-green-200 text-green-800' : 'bg-orange-100 text-orange-700'}`}>
                    {row.environment === 'production' ? 'Produção' : 'Sandbox'}
                  </span>
                  {row.is_active && (
                    <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded font-medium">Ativo</span>
                  )}
                </div>
              )}

              {/* Credenciais mascaradas */}
              {masked && row?.has_credentials && (
                <div className="bg-white bg-opacity-70 rounded-lg p-3 mb-3 text-xs font-mono text-gray-600 space-y-1">
                  {Object.entries(masked).map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <span className="text-gray-400 w-28 shrink-0">{k}:</span>
                      <span>{v ?? '—'}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Último teste */}
              {row && (row.last_test_at || testResult) && (
                <div className={`rounded-lg px-3 py-2 mb-3 text-xs ${
                  testResult
                    ? testResult.ok
                      ? 'bg-green-50 border border-green-200 text-green-800'
                      : 'bg-red-50 border border-red-200 text-red-800'
                    : row.last_test_ok === true
                      ? 'bg-green-50 border border-green-200 text-green-800'
                      : 'bg-red-50 border border-red-200 text-red-800'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold mb-0.5">
                    <span>{testResult ? (testResult.ok ? '✅' : '❌') : (row.last_test_ok ? '✅' : '❌')}</span>
                    <span>
                      {testResult
                        ? (testResult.ok ? 'Conexão OK' : 'Falha na conexão')
                        : (row.last_test_ok ? 'Último teste: OK' : 'Último teste: falhou')
                      }
                      {(testResult?.latency_ms) && (
                        <span className="font-normal text-gray-500 ml-1">({testResult.latency_ms}ms)</span>
                      )}
                    </span>
                  </div>
                  <p className="text-gray-600 leading-snug">
                    {testResult ? testResult.message : (row.last_error ?? 'Conexão verificada com sucesso.')}
                  </p>
                  <p className="text-gray-400 mt-0.5">
                    {fmtDatetime(testResult ? testResult.tested_at : row.last_test_at)}
                  </p>
                </div>
              )}

              {/* Webhook hint */}
              {row?.webhook_url_hint && (
                <div className="mb-3">
                  <p className="text-xs text-gray-400 mb-1">URL de Webhook:</p>
                  <code className="text-xs bg-white bg-opacity-70 px-2 py-1 rounded block break-all text-gray-500">
                    {row.webhook_url_hint.replace('{webhook_token}', row.webhook_token)}
                  </code>
                </div>
              )}

              {/* Badge de sincronização automática de webhook (ASAAS) */}
              {gw === 'asaas' && row && row.has_credentials && (
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs text-gray-400">Webhook:</span>
                  {row.asaas_webhook_status === 'registered' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                      <span>✅</span> Registrado automaticamente
                    </span>
                  )}
                  {row.asaas_webhook_status === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold bg-red-100 text-red-600 px-2 py-0.5 rounded-full" title="Configure o webhook manualmente usando a URL acima">
                      <span>❌</span> Falha no registro automático
                    </span>
                  )}
                  {row.asaas_webhook_status === 'pending' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">
                      <span>⏳</span> Registrando...
                    </span>
                  )}
                  {!row.asaas_webhook_status && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full" title="Salve as credenciais para registrar automaticamente">
                      <span>⚪</span> Não registrado
                    </span>
                  )}
                </div>
              )}

              {/* Ações */}
              <div className="flex gap-2 flex-wrap mt-4">
                <button
                  onClick={() => openModal(gw)}
                  disabled={isAnyBusy}
                  className="px-3 py-1.5 text-xs bg-white border border-gray-300 rounded-lg font-semibold text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
                >
                  {row?.has_credentials ? '✏️ Editar credenciais' : '⚙️ Configurar'}
                </button>

                {row && row.has_credentials && (
                  <button
                    onClick={() => handleTest(gw)}
                    disabled={isAnyBusy}
                    className="px-3 py-1.5 text-xs bg-indigo-50 border border-indigo-200 rounded-lg font-semibold text-indigo-700 hover:bg-indigo-100 transition disabled:opacity-50"
                  >
                    {isTesting ? '⏳ Testando...' : '🔌 Testar conexão'}
                  </button>
                )}

                {row && row.has_credentials && (
                  <button
                    onClick={() => handleToggle(gw, row.is_active)}
                    disabled={isAnyBusy}
                    className={`px-3 py-1.5 text-xs rounded-lg font-semibold transition disabled:opacity-50 ${
                      row.is_active
                        ? 'bg-red-100 text-red-700 hover:bg-red-200'
                        : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                    }`}
                  >
                    {row.is_active ? '⏸ Desativar' : '▶ Ativar'}
                  </button>
                )}

                {row && row.has_credentials && (
                  <button
                    onClick={() => handleRemove(gw)}
                    disabled={isAnyBusy}
                    className="px-3 py-1.5 text-xs bg-red-50 border border-red-200 rounded-lg font-semibold text-red-600 hover:bg-red-100 transition disabled:opacity-50"
                  >
                    🗑 Remover credenciais
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Modal de configuração */}
      {modalGw && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h3 className="text-xl font-bold text-gray-800 mb-4">
              Configurar {GW_LABELS[modalGw]?.name}
            </h3>

            {/* Ambiente */}
            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Ambiente</label>
              <select
                value={envField}
                onChange={e => setEnvField(e.target.value as 'sandbox' | 'production')}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="sandbox">Sandbox (testes)</option>
                <option value="production">Produção</option>
              </select>
              {envField === 'production' && (
                <p className="text-xs text-orange-600 mt-1">
                  ⚠️ Ambiente de produção — cobranças reais serão geradas.
                </p>
              )}
            </div>

            {/* Campos por gateway */}
            {modalGw === 'asaas' && (
              <div className="mb-4">
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  API Key <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  value={formFields.api_key ?? ''}
                  onChange={e => {
                    const val = e.target.value
                    setFormFields(f => ({ ...f, api_key: val }))
                    if (val.startsWith('$aact_prod_')) {
                      setEnvField('production')
                    } else if (val.startsWith('$aact_hmlg_')) {
                      setEnvField('sandbox')
                    }
                  }}
                  placeholder="$aact_..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
                  autoComplete="new-password"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Encontre em: ASAAS Dashboard → Configurações → Chaves de API
                </p>
              </div>
            )}

            {modalGw === 'efi' && (
              <>
                <div className="mb-3">
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Client ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={formFields.client_id ?? ''}
                    onChange={e => setFormFields(f => ({ ...f, client_id: e.target.value }))}
                    placeholder="Client_Id_..."
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
                    autoComplete="new-password"
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Client Secret <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={formFields.client_secret ?? ''}
                    onChange={e => setFormFields(f => ({ ...f, client_secret: e.target.value }))}
                    placeholder="Client_Secret_..."
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
                    autoComplete="new-password"
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    Encontre em: EFI → API → Credenciais
                  </p>
                </div>
              </>
            )}

            <p className="text-xs text-gray-400 mb-4">
              🔒 As credenciais são criptografadas com AES-256-GCM antes de serem armazenadas.
              Nunca são exibidas em texto claro.
            </p>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setModalGw(null)}
                className="px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition font-semibold"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={savingGw === modalGw}
                className="px-4 py-2 text-sm bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition font-semibold disabled:opacity-50"
              >
                {savingGw === modalGw ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
