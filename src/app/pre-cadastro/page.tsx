'use client';

import { useEffect, useRef, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Lock, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase-client';
import { formatCpfOrCnpj, formatPhone, onlyDigits } from '@/lib/mascaras';
import { formatarPreco } from '@/config/plans';

type PlanoDB = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price_monthly: number;
  price_annually: number | null;
  max_users: number;
  max_members: number;
  max_ministerios: number;
  additional_church_monthly_fee: number;
  additional_admin_users_per_church: number;
  has_advanced_reports: boolean;
  has_api_access: boolean;
  has_priority_support: boolean;
  has_custom_domain: boolean;
  has_white_label: boolean;
  has_automation: boolean;
  has_modulo_financeiro: boolean;
  has_modulo_eventos: boolean;
  has_modulo_reunioes: boolean;
  modulos: string[] | null;
};



const INTERMEDIARIO_OFFICIAL_MODULES = [
  'Secretaria IV',
  'Tesouraria II',
  'Área de Eventos I',
  'Funcionários',
  'Comissão/Consagração',
  'Reuniões de Ministério',
  'EBD',
  'Missões',
  'Agenda Ministerial',
  'Achados e Perdidos',
  'Patrimônio',
  'Geolocalização',
  'Auditoria',
  'Suporte Incluso',
];

function buildPlanModuleList(plan: PlanoDB, allPlans: PlanoDB[]): string[] {
  const slug = plan.slug?.toLowerCase();
  if (slug === 'intermediario') {
    return INTERMEDIARIO_OFFICIAL_MODULES;
  }

  // Se for o Júnior, utiliza os módulos oficiais cadastrados em subscription_plans
  if (slug === 'junior') {
    const dbModulos = Array.isArray(plan.modulos) ? plan.modulos.filter((m) => !m.startsWith('+ Todos do')) : [];
    if (dbModulos.length > 0) return dbModulos;
  }

  // Para outros planos (Basic, Starter, Profissional), resolve a lista completa desmembrando "+ Todos do..."
  const rawModulos = Array.isArray(plan.modulos) ? plan.modulos : [];
  const result: string[] = [];

  for (const m of rawModulos) {
    if (m.startsWith('+ Todos do')) {
      const baseName = m.replace('+ Todos do', '').trim().toLowerCase();
      const basePlan = allPlans.find(
        (p) => p.name.toLowerCase() === baseName || p.slug.toLowerCase() === baseName
      );
      if (basePlan) {
        const inherited = buildPlanModuleList(basePlan, allPlans);
        result.push(...inherited);
      }
    } else {
      result.push(m);
    }
  }

  return [...new Set(result)];
}

const formatCep = (value: string) => {
  const digits = onlyDigits(value).slice(0, 8);
  if (!digits) return '';
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
};

export default function PreCadastroPage() {
  const searchParams = useSearchParams();
  const planParam  = useMemo(() => (searchParams.get('plan')  || '').toLowerCase().trim(), [searchParams]);
  // isTrial: fluxo de teste grátis (iniciado via URL ou alternado pelo usuário na tela).
  const initialTrial = useMemo(() => searchParams.get('trial') === 'true', [searchParams]);
  const [isTrial, setIsTrial] = useState(initialTrial);

  // Sincroniza caso searchParams mude externamente
  useEffect(() => {
    setIsTrial(initialTrial);
  }, [initialTrial]);
  // lead_id + token: link vindo do e-mail de ativação do trial
  const leadId     = useMemo(() => searchParams.get('lead_id')?.trim() || '', [searchParams]);
  const leadToken  = useMemo(() => searchParams.get('token')?.trim()   || '', [searchParams]);
  const supabase   = useMemo(() => createClient(), []);

  const [leadPrefilled, setLeadPrefilled] = useState(false);
  const [leadLoading, setLeadLoading]     = useState(false);
  const [leadError, setLeadError]         = useState('');

  const [isOnboarding, setIsOnboarding]         = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const [planos, setPlanos] = useState<PlanoDB[]>([]);
  const [planoAtivo, setPlanoAtivo] = useState<PlanoDB | null>(null);

  const [formData, setFormData] = useState<{
    ministry_name: string;
    responsible_name: string;
    cpf_cnpj: string;
    email: string;
    password: string;
    whatsapp: string;
    phone: string;
    website: string;
    address_zip: string;
    address_street: string;
    address_number: string;
    address_neighborhood: string;
    address_complement: string;
    address_city: string;
    address_state: string;
    description: string;
    plan: string;
  }>({
    ministry_name: '',
    responsible_name: '',
    cpf_cnpj: '',
    email: '',
    password: '',
    whatsapp: '',
    phone: '',
    website: '',
    address_zip: '',
    address_street: '',
    address_number: '',
    address_neighborhood: '',
    address_complement: '',
    address_city: '',
    address_state: '',
    description: '',
    plan: planParam || 'basic'
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{
    isTrial: boolean;
    emailSent: boolean;
    trialExpiresAt: string | null;
    plan: string;
  } | null>(null);
  const successMessageRef = useRef<HTMLDivElement>(null);
  const errorMessageRef = useRef<HTMLDivElement>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState('');
  const lastCepLookup = useRef('');

  // Busca dados do lead pelo link do e-mail de ativação do trial (lead_id + token)
  useEffect(() => {
    if (!leadId || !leadToken) return;
    setLeadLoading(true);
    setLeadError('');
    fetch(`/api/v1/trial/activate?lead_id=${encodeURIComponent(leadId)}&token=${encodeURIComponent(leadToken)}`)
      .then(res => res.json())
      .then(data => {
        if (data?.lead) {
          setFormData(prev => ({
            ...prev,
            ministry_name:    data.lead.ministry_name    || prev.ministry_name,
            responsible_name: data.lead.responsible_name || prev.responsible_name,
            cpf_cnpj:         data.lead.cpf_cnpj         || prev.cpf_cnpj,
            whatsapp:         data.lead.whatsapp         || prev.whatsapp,
            email:            data.lead.email            || prev.email,
            phone:            data.lead.phone            || prev.phone,
            website:          data.lead.website          || prev.website,
            plan:             data.lead.plan             || prev.plan,
          }));
          setLeadPrefilled(true);
        } else {
          setLeadError(data?.error || 'Link inválido ou expirado.');
        }
      })
      .catch(() => setLeadError('Erro ao carregar seus dados. Preencha o formulário manualmente.'))
      .finally(() => setLeadLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId, leadToken]);

  // Busca planos ativos do banco
  useEffect(() => {
    supabase
      .from('subscription_plans')
      .select('id,name,slug,description,price_monthly,price_annually,max_users,max_members,max_ministerios,additional_church_monthly_fee,additional_admin_users_per_church,has_api_access,has_advanced_reports,has_priority_support,has_custom_domain,has_white_label,has_automation,has_modulo_financeiro,has_modulo_eventos,has_modulo_reunioes,modulos')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('price_monthly', { ascending: true })
      .then(({ data }: { data: PlanoDB[] | null }) => {
        if (!data?.length) return;
        setPlanos(data);
      });
  }, [supabase]);

  // Sincroniza planoAtivo e formData.plan quando isTrial é ativado ou planos carregam
  useEffect(() => {
    if (!planos.length) return;
    if (isTrial) {
      const intermediario = planos.find(p => p.slug?.toLowerCase() === 'intermediario' || p.name?.toLowerCase() === 'intermediário') || planos[0];
      setPlanoAtivo(intermediario);
      setFormData(prev => ({ ...prev, plan: intermediario.slug || 'intermediario' }));
    } else {
      const targetSlug = planParam || formData.plan;
      const matched = planos.find(p => p.slug?.toLowerCase() === targetSlug || p.name?.toLowerCase() === targetSlug) || planos[0];
      setPlanoAtivo(matched);
      setFormData(prev => ({ ...prev, plan: matched.slug || matched.name.toLowerCase() }));
    }
  }, [isTrial, planos, planParam]);

  // Sincroniza planoAtivo ao mudar select no fluxo comercial
  useEffect(() => {
    if (!planos.length || isTrial) return;
    const matched = planos.find((p) => p.slug === formData.plan || p.name?.toLowerCase() === formData.plan);
    if (matched) setPlanoAtivo(matched);
  }, [formData.plan, planos, isTrial]);

  useEffect(() => {
    const cepDigits = onlyDigits(formData.address_zip);

    if (cepDigits.length !== 8) {
      setCepLoading(false);
      setCepError('');
      lastCepLookup.current = '';
      return;
    }

    if (cepDigits === lastCepLookup.current) return;

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setCepLoading(true);
      setCepError('');

      try {
        const res = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`, {
          signal: controller.signal
        });

        if (!res.ok) {
          throw new Error('Falha ao consultar CEP');
        }

        const data = await res.json();
        if (data?.erro) {
          setCepError('CEP nao encontrado');
          return;
        }

        lastCepLookup.current = cepDigits;
        setFormData((prev) => ({
          ...prev,
          address_street: data.logradouro || prev.address_street,
          address_neighborhood: data.bairro || prev.address_neighborhood,
          address_city: data.localidade || prev.address_city,
          address_state: data.uf || prev.address_state
        }));
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setCepError('Nao foi possivel consultar o CEP');
      } finally {
        setCepLoading(false);
      }
    }, 350);

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [formData.address_zip]);

  useEffect(() => {
    if (success) {
      // Vai ao topo da página para que o bloco de sucesso não fique cortado
      setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 50);
    }
  }, [success]);

  useEffect(() => {
    if (error && errorMessageRef.current) {
      errorMessageRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      errorMessageRef.current.focus();
    }
  }, [error]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    if (name === 'cpf_cnpj') {
      setFormData((prev) => ({ ...prev, cpf_cnpj: formatCpfOrCnpj(value) }));
      return;
    }

    if (name === 'whatsapp' || name === 'phone') {
      setFormData((prev) => ({ ...prev, [name]: formatPhone(value) }));
      return;
    }

    if (name === 'address_zip') {
      setFormData((prev) => ({ ...prev, address_zip: formatCep(value) }));
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (!formData.ministry_name.trim()) {
      setError('Nome da instituição é obrigatório.');
      return;
    }

    if (!formData.responsible_name.trim()) {
      setError('Nome do responsável é obrigatório.');
      return;
    }

    if (!formData.cpf_cnpj.trim()) {
      setError('CPF/CNPJ é obrigatório.');
      return;
    }

    if (!formData.whatsapp.trim()) {
      setError('WhatsApp é obrigatório.');
      return;
    }

    if (!formData.email.trim()) {
      setError('Email é obrigatório.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      setError('Email inválido.');
      return;
    }

    if (!formData.password.trim() || formData.password.length < 8) {
      setError('Senha deve ter no mínimo 8 caracteres.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/v1/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ministerio: formData.ministry_name,
          pastor: formData.responsible_name,
          cpf: formData.cpf_cnpj,
          whatsapp: formData.whatsapp,
          email: formData.email,
          senha: formData.password,
          phone: formData.phone,
          website: formData.website,
          responsible_name: formData.responsible_name,
          address_zip: formData.address_zip,
          address_street: formData.address_street,
          address_number: formData.address_number,
          address_neighborhood: formData.address_neighborhood,
          address_complement: formData.address_complement,
          address_city: formData.address_city,
          address_state: formData.address_state,
          description: formData.description,
          plan: isTrial ? 'intermediario' : formData.plan,
          trial: isTrial,
        })
      });

      const data = await response.json();
      if (!response.ok) {
        const rawError: string = data?.error || 'Erro ao enviar. Tente novamente.'
        // Mapeia mensagens da API para textos mais amigáveis
        let friendlyError = rawError
        if (rawError.includes('MINISTRY_CREATE_FAILED'))
          friendlyError = 'Não foi possível criar o ambiente da sua igreja. Aguarde alguns minutos e tente novamente, ou fale com o suporte.'
        else if (rawError.includes('PERM_CREATE_FAILED'))
          friendlyError = 'Não foi possível configurar o acesso. Aguarde alguns minutos e tente novamente, ou fale com o suporte.'
        else if (rawError.includes('PRECAD_SAVE_FAILED'))
          friendlyError = 'Erro ao salvar os dados do pré-cadastro. Verifique os campos e tente novamente.'
        setError(friendlyError);
        setLoading(false);
        return;
      }

      if (isTrial) {
        // Fluxo com Onboarding animado
        setIsOnboarding(true);
        setCurrentStepIndex(0);

        const stepsLength = 5; // 5 etapas no total
        const runSteps = (index: number) => {
          if (index < stepsLength) {
            setTimeout(() => {
              setCurrentStepIndex(index + 1);
              runSteps(index + 1);
            }, 900);
          } else {
            setIsOnboarding(false);
            setSuccess(true);
            setSuccessInfo({
              isTrial,
              emailSent: data?.data?.email_sent ?? false,
              trialExpiresAt: data?.data?.trial_expires_at ?? null,
              plan: data?.data?.plan ?? 'starter',
            });
          }
        };
        runSteps(0);
      } else {
        // Fluxo normal/manual direto para o sucesso
        setSuccess(true);
        setSuccessInfo({
          isTrial,
          emailSent: data?.data?.email_sent ?? false,
          trialExpiresAt: data?.data?.trial_expires_at ?? null,
          plan: data?.data?.plan ?? 'starter',
        });
      }

      setFormData((prev) => ({
        ...prev,
        ministry_name: '',
        responsible_name: '',
        cpf_cnpj: '',
        email: '',
        password: '',
        whatsapp: '',
        phone: '',
        website: '',
        address_zip: '',
        address_street: '',
        address_number: '',
        address_neighborhood: '',
        address_complement: '',
        address_city: '',
        address_state: '',
        description: ''
      }));
    } catch (err) {
      setError('Erro ao enviar. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f2ea] text-[#1f1b16] relative overflow-hidden">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&family=Cormorant+Garamond:wght@500;600;700&display=swap');
        body {
          font-family: 'Space Grotesk', 'Segoe UI', sans-serif;
          background: radial-gradient(circle at top, #f8f5ef 0%, #eef5f2 55%, #f6f2ea 100%);
        }
        .landing-title {
          font-family: 'Cormorant Garamond', 'Georgia', serif;
          letter-spacing: -0.02em;
        }
        .landing-orb {
          position: absolute;
          border-radius: 9999px;
          filter: blur(80px);
          opacity: 0.55;
          pointer-events: none;
        }
        .landing-orb.orb-a {
          width: 420px;
          height: 420px;
          background: #ccebe3;
          top: -120px;
          left: -140px;
        }
        .landing-orb.orb-b {
          width: 520px;
          height: 520px;
          background: #f3d8bf;
          bottom: -220px;
          right: -160px;
        }
      `}</style>
      <div className="landing-orb orb-a" />
      <div className="landing-orb orb-b" />
      <div className="max-w-6xl mx-auto px-6 py-16 relative">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] items-start">
          <div className="space-y-6">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-emerald-700 hover:text-emerald-800 transition"
            >
              <span aria-hidden="true">←</span>
              Voltar ao site
            </a>
            <span className="inline-flex items-center px-4 py-1 rounded-full bg-emerald-50 text-xs uppercase tracking-[0.4em] text-emerald-700 border border-emerald-100">
              Pré-cadastro ministerial
            </span>
            <h1 className="landing-title text-4xl md:text-5xl font-bold leading-tight">
              Sua igreja pronta para crescer com organização e clareza.
            </h1>
            <p className="text-lg text-slate-600">
              Preencha os dados da igreja ou ministério e crie o acesso para iniciar o período de teste.
            </p>

            <div className={`rounded-3xl border p-6 sm:p-7 space-y-5 shadow-xl ${
              isTrial
                ? 'bg-gradient-to-b from-blue-900 via-blue-950 to-slate-900 border-blue-500 text-white relative overflow-hidden'
                : 'bg-white text-slate-900 border-slate-200'
            }`}>
              {isTrial && (
                <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
              )}
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase tracking-[0.25em] ${
                  isTrial ? 'text-amber-400' : 'text-emerald-700'
                }`}>
                  {isTrial ? 'Seu plano de teste — 7 dias grátis' : 'Plano comercial selecionado'}
                </span>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                  isTrial
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30 shadow-sm'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}>
                  {isTrial ? '100% Gratuito no período' : 'Assinatura Comercial'}
                </span>
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${isTrial ? 'text-white' : 'text-slate-900'}`}>
                    {isTrial ? 'Intermediário' : (planoAtivo?.name || 'Plano')}
                  </p>
                  {!isTrial && planoAtivo && (
                    <span className="text-xl sm:text-2xl font-black text-[#062E6F]">
                      {formatarPreco(planoAtivo.price_monthly)}/mês
                    </span>
                  )}
                </div>
                <p className={`text-xs sm:text-sm font-semibold mt-1.5 ${isTrial ? 'text-blue-200' : 'text-slate-600'}`}>
                  {isTrial
                    ? 'Experimente todas as ferramentas avançadas do Gestão Eklésia sem nenhum compromisso ou cobrança agora.'
                    : (planoAtivo?.description || 'Plano contratado para gestão completa do ministério.')}
                </p>
              </div>

              {/* Limites Oficiais do Plano Selecionado */}
              <div className={`rounded-xl p-3.5 border ${
                isTrial
                  ? 'bg-blue-950/60 border-blue-800/80 text-blue-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <p className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${
                  isTrial ? 'text-amber-400' : 'text-slate-700'
                }`}>
                  {isTrial ? 'Limites inclusos no teste' : 'Limites do plano contratado'}
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>
                      {isTrial
                        ? 'Membros ilimitados'
                        : (planoAtivo?.max_members && planoAtivo.max_members > 0
                            ? `Até ${planoAtivo.max_members.toLocaleString('pt-BR')} membros`
                            : 'Membros ilimitados')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>
                      {isTrial
                        ? 'Até 51 congregações'
                        : (planoAtivo?.max_ministerios && planoAtivo.max_ministerios > 0
                            ? `Até ${planoAtivo.max_ministerios} congregações`
                            : '1 congregação')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>
                      {isTrial
                        ? 'Até 200 usuários'
                        : (planoAtivo?.max_users && planoAtivo.max_users > 0
                            ? `Até ${planoAtivo.max_users} usuários`
                            : 'Usuários inclusos')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>Gestão centralizada</span>
                  </div>
                </div>
              </div>

              {/* Módulos Oficiais do Plano em 2 Colunas */}
              <div className="space-y-3 pt-1">
                <p className={`text-xs font-bold uppercase tracking-[0.2em] ${
                  isTrial ? 'text-blue-200' : 'text-slate-700'
                }`}>
                  {isTrial ? 'Módulos liberados para uso imediato:' : 'Módulos inclusos neste plano:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  {(isTrial
                    ? INTERMEDIARIO_OFFICIAL_MODULES
                    : (planoAtivo ? buildPlanModuleList(planoAtivo, planos) : [])
                  ).map((modulo) => (
                    <div key={modulo} className="flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isTrial ? 'bg-amber-400' : 'bg-emerald-600'
                      }`} />
                      <span className={`font-medium ${isTrial ? 'text-blue-100' : 'text-slate-800'}`}>
                        {modulo}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Aviso explícito de ativação financeira para o fluxo comercial */}
              {!isTrial && (
                <div className="space-y-4 pt-1">
                  <div className="rounded-xl p-3 bg-amber-50/80 border border-amber-200/90 text-[11px] text-amber-900 font-medium leading-relaxed">
                    <strong>Aviso de Ativação:</strong> O plano <strong>{planoAtivo?.name || 'selecionado'}</strong> e seus recursos completos serão ativados mediante a confirmação do pagamento.
                  </div>

                  {/* Chamada elegante para experimentar antes de assinar */}
                  <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 text-slate-800 space-y-2.5 shadow-sm">
                    <div>
                      <p className="text-xs font-bold text-blue-900">
                        Quer experimentar antes de assinar?
                      </p>
                      <p className="text-xs text-blue-800 font-medium mt-0.5">
                        Teste grátis por 7 dias com o plano Intermediário.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsTrial(true)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs font-bold shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      Experimentar grátis por 7 dias
                    </button>
                  </div>
                </div>
              )}
            </div>

            <a
              href="https://wa.me/5591981755021"
              target="_blank"
              rel="noreferrer"
              className="block rounded-2xl bg-white/90 border border-[#e7e0d6] p-4 hover:border-emerald-300 hover:bg-emerald-50/70 transition shadow-sm"
            >
              <p className="text-sm font-semibold flex items-center gap-2 text-slate-900">
                <img
                  src="/img/zap1.png"
                  alt="WhatsApp"
                  className="h-4 w-4"
                />
                DÚVIDAS? Fale com nossa equipe comercial
              </p>
              <p className="text-xs text-slate-600 mt-1.5">
                Atendimento personalizado via WhatsApp: (91) 98175-5021
              </p>
            </a>
          </div>

          <form onSubmit={handleSubmit} className="bg-white/95 text-slate-900 rounded-3xl p-8 shadow-2xl space-y-6 border border-[#e7e0d6]">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-emerald-700">Dados da igreja</p>
              <h2 className="text-2xl font-bold text-slate-900 mt-2">Formulário de pré-cadastro</h2>
            </div>

            {leadLoading && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 animate-pulse flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" />
                Carregando seus dados com segurança...
              </div>
            )}

            {leadPrefilled && !leadLoading && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                ✨ Seus dados de contato foram carregados automaticamente. Complete os campos abaixo para ativar sua conta de 7 dias grátis!
              </div>
            )}

            {leadError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                ⚠️ {leadError} Preencha o formulário abaixo manualmente para criar seu cadastro.
              </div>
            )}

            {error && (
              <div
                ref={errorMessageRef}
                role="alert"
                tabIndex={-1}
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 outline-none"
              >
                {error}
              </div>
            )}


            {isOnboarding && (
              <div className="space-y-6 py-6 flex flex-col items-center justify-center">
                <div className="flex flex-col items-center gap-2 text-center">
                  <div className="w-12 h-12 rounded-full border-4 border-emerald-200 border-t-emerald-700 animate-spin" />
                  <h3 className="text-xl font-bold text-slate-800 mt-4">Estamos preparando seu ambiente...</h3>
                  <p className="text-sm text-slate-500">Configurando tudo para sua igreja iniciar.</p>
                </div>

                <div className="w-full max-w-sm space-y-3 mt-4">
                  {[
                    'Criando ministério',
                    'Configurando ambiente',
                    'Aplicando plano Intermediário',
                    'Ativando trial de 7 dias',
                    'Finalizando acesso',
                  ].map((step, idx) => {
                    const isDone = currentStepIndex > idx;
                    const isActive = currentStepIndex === idx;
                    return (
                      <div key={step} className="flex items-center gap-3 text-sm transition-all duration-300">
                        {isDone ? (
                          <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px] font-bold">✓</span>
                        ) : isActive ? (
                          <span className="w-5 h-5 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                        ) : (
                          <span className="w-5 h-5 rounded-full bg-slate-100 border border-slate-200" />
                        )}
                        <span className={`font-medium ${isDone ? 'text-slate-700' : isActive ? 'text-emerald-700 font-bold' : 'text-slate-400'}`}>
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {success && successInfo && !isOnboarding && (
              <div ref={successMessageRef} className="space-y-5 py-2">
                {/* ─── Cabeçalho ─── */}
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-xl font-bold text-slate-900">
                      {successInfo.isTrial
                        ? '🎉 Tudo pronto! Bem-vindo ao Gestão Eklésia.'
                        : 'Dados enviados com sucesso!'}
                    </p>
                    <p className="text-sm text-slate-600 mt-0.5">
                      {successInfo.isTrial
                        ? 'Seu acesso de testes está configurado e pronto para uso!'
                        : 'Nosso time vai entrar em contato em breve.'}
                    </p>
                  </div>
                </div>

                {/* ─── Detalhes do trial ─── */}
                {successInfo.isTrial && (
                  <>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 text-sm">
                      <div className="flex items-center gap-2 text-slate-700">
                        <Lock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span className="font-semibold text-slate-900">Plano Intermediário</span>
                        <span className="ml-auto text-emerald-700 font-semibold">7 dias grátis</span>
                      </div>
                      {successInfo.trialExpiresAt && (
                        <p className="text-slate-500 text-xs">
                          Acesso expira em{' '}
                          <strong className="text-slate-700">
                            {new Date(successInfo.trialExpiresAt).toLocaleDateString('pt-BR')}
                          </strong>
                        </p>
                      )}
                    </div>

                    {!successInfo.emailSent && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
                        O e-mail de boas-vindas não pôde ser enviado neste momento. Use seu e-mail e a senha cadastrada para fazer login diretamente.
                      </div>
                    )}

                    <a
                      href={`${process.env.NEXT_PUBLIC_APP_URL || 'https://app.gestaoeklesia.com.br'}/login?next=/boas-vindas`}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white hover:bg-emerald-800 transition"
                    >
                      Acessar meu painel →
                    </a>


                    <p className="text-xs text-center text-slate-400">
                      Se o e-mail não chegar, verifique a pasta de spam ou entre em contato com o suporte.
                    </p>
                  </>
                )}
              </div>
            )}

            {!success && !isOnboarding && (<>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">Nome da igreja ou ministério *</label>
                <input
                  name="ministry_name"
                  value={formData.ministry_name}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="Ex: Igreja Comunidade Viva"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">CPF / CNPJ *</label>
                <input
                  name="cpf_cnpj"
                  value={formData.cpf_cnpj}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="00.000.000/0000-00"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Plano</label>
                {isTrial ? (
                  <div className="w-full rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-blue-900 flex flex-col justify-center">
                    <span className="text-sm font-bold leading-tight text-blue-950">Intermediário</span>
                    <span className="text-xs text-blue-700 font-medium leading-tight mt-0.5">Teste grátis por 7 dias</span>
                  </div>
                ) : (
                  <select
                    name="plan"
                    value={formData.plan}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  >
                    {planos.map((p) => (
                      <option key={p.id} value={p.slug || p.name.toLowerCase()}>
                        {p.name} — {formatarPreco(p.price_monthly)}/mês
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nome do pastor ou dirigente *</label>
              <input
                name="responsible_name"
                value={formData.responsible_name}
                onChange={handleChange}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                placeholder="Nome completo do responsavel"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Email do responsável *</label>
                <input
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="contato@igreja.com"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Senha de acesso *</label>
                <input
                  name="password"
                  type="password"
                  value={formData.password}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="Mínimo 8 caracteres"
                />
                <p className="text-xs text-slate-500 mt-1">Senha do acesso expira em 7 dias se o plano nao for ativado.</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">WhatsApp do responsável *</label>
                <input
                  name="whatsapp"
                  value={formData.whatsapp}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="(11) 99000-0000"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Telefone</label>
                <input
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="(11) 3000-0000"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Site ou rede social</label>
                <input
                  name="website"
                  value={formData.website}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="https://"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">CEP</label>
                <input
                  name="address_zip"
                  value={formData.address_zip}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="00000-000"
                />
                {cepLoading && <p className="text-xs text-slate-500 mt-1">Buscando endereco...</p>}
                {cepError && <p className="text-xs text-red-600 mt-1">{cepError}</p>}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">Rua</label>
                <input
                  name="address_street"
                  value={formData.address_street}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="Rua das Flores"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Número</label>
                <input
                  name="address_number"
                  value={formData.address_number}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="123"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Bairro</label>
                <input
                  name="address_neighborhood"
                  value={formData.address_neighborhood}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="Bairro"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Cidade</label>
                <input
                  name="address_city"
                  value={formData.address_city}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="Cidade"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Complemento</label>
                <input
                  name="address_complement"
                  value={formData.address_complement}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                  placeholder="Apto 42"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Estado (UF)</label>
                <select
                  name="address_state"
                  value={formData.address_state}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                >
                  <option value="">Selecione...</option>
                  <option value="AC">AC</option>
                  <option value="AL">AL</option>
                  <option value="AP">AP</option>
                  <option value="AM">AM</option>
                  <option value="BA">BA</option>
                  <option value="CE">CE</option>
                  <option value="DF">DF</option>
                  <option value="ES">ES</option>
                  <option value="GO">GO</option>
                  <option value="MA">MA</option>
                  <option value="MT">MT</option>
                  <option value="MS">MS</option>
                  <option value="MG">MG</option>
                  <option value="PA">PA</option>
                  <option value="PB">PB</option>
                  <option value="PR">PR</option>
                  <option value="PE">PE</option>
                  <option value="PI">PI</option>
                  <option value="RJ">RJ</option>
                  <option value="RN">RN</option>
                  <option value="RS">RS</option>
                  <option value="RO">RO</option>
                  <option value="RR">RR</option>
                  <option value="SC">SC</option>
                  <option value="SP">SP</option>
                  <option value="SE">SE</option>
                  <option value="TO">TO</option>
                </select>
              </div>
            </div>

            <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Conte sobre a igreja</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
                rows={4}
                placeholder="Conte um pouco sobre a igreja e seus departamentos"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-white font-semibold hover:bg-emerald-800 transition disabled:opacity-60"
            >
              {loading ? 'Enviando...' : 'Enviar pré-cadastro'}
            </button>
            </>)}
          </form>
        </div>
      </div>
    </div>
  );
}
