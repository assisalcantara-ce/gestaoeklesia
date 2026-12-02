import { SupabaseClient } from '@supabase/supabase-js';
import {
  FeatureFlag,
  isFeatureEnabled,
  isPlanoJunior,
} from '@/lib/feature-flags';

export type { FeatureFlag } from '@/lib/feature-flags';

/**
 * Retorna se a Feature Flag especificada está liberada para o objeto de plano fornecido.
 */
export function hasFeatureFlag(planObj?: any, feature: FeatureFlag = 'digital_collection'): boolean {
  return isFeatureEnabled(planObj, feature);
}

/**
 * Atalho de compatibilidade para Arrecadação Digital (delegação direta à Feature Flag 'digital_collection').
 */
export function hasArrecadacaoDigitalPlanAccess(planSlug?: string | null, planObj?: any): boolean {
  const mergedPlan = planObj ? { ...planObj, slug: planSlug || planObj.slug } : { slug: planSlug };
  return isFeatureEnabled(mergedPlan, 'digital_collection');
}

/**
 * Verifica no banco de dados (server-side) se o ministério do tenant possui acesso a uma Feature Flag específica.
 */
export async function isFeatureAllowedForTenant(
  adminClient: SupabaseClient,
  ministryId: string,
  feature: FeatureFlag
): Promise<boolean> {
  if (!ministryId) return false;

  const { data: ministry, error } = await adminClient
    .from('ministries')
    .select('plan, subscription_plan_id, subscription_status, subscription_end_date, subscription_plans(id, slug, name, price_monthly, max_users, modulos, has_modulo_financeiro, has_modulo_financeiro_avancado, has_modulo_eventos, has_modulo_reunioes)')
    .eq('id', ministryId)
    .maybeSingle();

  if (error || !ministry) return false;

  const planObj = (ministry as any)?.subscription_plans;
  const mergedPlan = planObj
    ? {
        ...planObj,
        plan: (ministry as any).plan,
      }
    : {
        slug: (ministry as any).plan,
        plan: (ministry as any).plan,
      };

  return isFeatureEnabled(mergedPlan, feature);
}

/**
 * Atalho de compatibilidade server-side para Arrecadação Digital.
 */
export async function isArrecadacaoDigitalAllowedForTenant(
  adminClient: SupabaseClient,
  ministryId: string
): Promise<boolean> {
  return isFeatureAllowedForTenant(adminClient, ministryId, 'digital_collection');
}

/**
 * Matriz oficial de menus e submenus autorizados para o plano Junior.
 * Fonte única de verdade compartilhada entre Sidebar, AppShell e rotas.
 */
export const JUNIOR_ALLOWED_MENU_IDS = new Set([
  'dashboard',
  'secretaria',
  'tesouraria',
  'geolocalizacao',
  'auditoria',
  'suporte',
  'configuracoes',
]);

export const JUNIOR_ALLOWED_SUBMENU_IDS: Record<string, Set<string>> = {
  secretaria: new Set(['estrutura-hierarquica', 'membros', 'sorteios']),
  configuracoes: new Set(['config-geral', 'config-cartoes', 'usuarios']),
};

const JUNIOR_ALLOWED_ROUTE_PREFIXES = [
  '/dashboard',
  '/secretaria/estrutura-hierarquica',
  '/secretaria/membros',
  '/secretaria/sorteios',
  '/tesouraria',
  '/geolocalizacao',
  '/auditoria',
  '/suporte',
  '/configuracoes/cartoes',
  '/usuarios',
];

/**
 * Perfis exclusivamente autorizados no plano Junior (identificadores reais de NivelAcesso).
 */
export const JUNIOR_ALLOWED_PROFILES = new Set([
  'administrador',
  'secretario_geral',
  'secretaria_local',
  'tesoureiro_geral',
  'tesouraria_local',
]);

/**
 * Verifica no banco de dados (server-side) se o ministério pertence ao plano Junior.
 */
export async function isJuniorPlanForTenant(
  adminClient: SupabaseClient,
  ministryId: string
): Promise<boolean> {
  if (!ministryId) return false;

  const { data: ministry, error } = await adminClient
    .from('ministries')
    .select('plan, subscription_plan_id, subscription_plans(id, slug, name)')
    .eq('id', ministryId)
    .maybeSingle();

  if (error || !ministry) return false;

  const planObj = (ministry as any)?.subscription_plans;
  const mergedPlan = planObj
    ? { ...planObj, plan: (ministry as any).plan }
    : { slug: (ministry as any).plan, plan: (ministry as any).plan };

  return isPlanoJunior(mergedPlan);
}

export interface EffectivePlanLimits {
  resolved: boolean;
  planSlug: string | null;
  planName: string;
  max_members: number;
  max_ministerios: number;
  max_users: number;
  additional_churches: number;
}

/**
 * Calcula os limites efetivos do tenant a partir de subscription_plans (fonte oficial)
 * preservando eventuais igrejas adicionais contratadas.
 */
export async function getEffectivePlanLimits(
  adminClient: SupabaseClient,
  ministryId: string
): Promise<EffectivePlanLimits> {
  if (!ministryId) {
    return {
      resolved: false,
      planSlug: null,
      planName: 'Desconhecido',
      max_members: 0,
      max_ministerios: 0,
      max_users: 0,
      additional_churches: 0,
    };
  }

  const { data: ministry, error } = await adminClient
    .from('ministries')
    .select('plan, subscription_plan_id, subscription_plans(id, slug, name, max_users, max_members, max_ministerios, additional_admin_users_per_church)')
    .eq('id', ministryId)
    .maybeSingle();

  if (error || !ministry) {
    return {
      resolved: false,
      planSlug: null,
      planName: 'Desconhecido',
      max_members: 0,
      max_ministerios: 0,
      max_users: 0,
      additional_churches: 0,
    };
  }

  const sp = (ministry as any)?.subscription_plans;
  const baseMembers = Number(sp?.max_members ?? 0);
  const baseMinisterios = Number(sp?.max_ministerios ?? 0);
  const baseUsers = Number(sp?.max_users ?? 0);

  return {
    resolved: true,
    planSlug: sp?.slug ?? (ministry as any)?.plan ?? null,
    planName: sp?.name ?? (ministry as any)?.plan ?? 'Plano',
    max_members: baseMembers,
    max_ministerios: baseMinisterios,
    max_users: baseUsers,
    additional_churches: 0,
  };
}

/**
 * Verifica se uma rota do AppShell é autorizada para o plano Junior.
 * `/configuracoes` exato é permitido (Geral); subrotas como `/configuracoes/certificados` ou `/configuracoes/cartas` são bloqueadas.
 */
export function isRouteAllowedForJunior(pathname: string): boolean {
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (clean === '/configuracoes' || clean === '/secretaria') return true;
  return JUNIOR_ALLOWED_ROUTE_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(prefix + '/')
  );
}
