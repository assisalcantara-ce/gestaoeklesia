'use client';

import { usePathname } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import TechnicalAccessBanner from '@/components/admin/technical/TechnicalAccessBanner';
import GlobalFinancialBanner from '@/components/financeiro/GlobalFinancialBanner';
import GlobalJuridicoGuard from '@/components/juridico/GlobalJuridicoGuard';
import { ReactNode } from 'react';
import { isPublicAcolhimentoPath } from '@/lib/public-routes';
import { usePlanFeatures } from '@/hooks/usePlanFeatures';
import { isRouteAllowedForJunior, isRouteAllowedForBasic } from '@/lib/plan-permissions';

// Prefixos de rota que exibem o Sidebar
const SIDEBAR_PREFIXES = [
  '/dashboard',
  '/tesouraria',
  '/secretaria',
  '/acolhimento',
  '/celulas',
  '/ebd',
  '/comissao',
  '/reunioes',
  '/missoes',
  '/eventos',
  '/presidencia',
  '/patrimonio',
  '/financeiro',
  '/auditoria',
  '/geolocalizacao',
  '/usuarios',
  '/suporte',
  '/configuracoes',
  '/agenda',
  '/juridico/meu-contrato',
];

const STANDALONE_PUBLIC_PREFIXES = [
  '/pastor',
  '/reunioes/painel',
  '/reunioes/checkin',
  '/eventos/check-in',
  '/eventos/e',
  '/ebd/chamada-rapida',
  '/formularios',
  '/membro',
  '/validar',
  '/revista',
  '/recepcao',
];

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const planFeatures = usePlanFeatures();

  // Páginas públicas e standalone (Check-in, Inscrição Pública de Eventos, Painel TV, Acolhimento Público, etc.)
  const isStandalone =
    STANDALONE_PUBLIC_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
    ) || isPublicAcolhimentoPath(pathname);

  if (isStandalone) {
    return <>{children}</>;
  }

  const showSidebar = SIDEBAR_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  );

  if (!showSidebar) {
    return (
      <>
        <TechnicalAccessBanner />
        <GlobalFinancialBanner />
        <GlobalJuridicoGuard />
        {children}
      </>
    );
  }

  const isPlanRouteBlocked =
    !planFeatures.loading &&
    planFeatures.plan_resolved &&
    ((planFeatures.is_junior && !isRouteAllowedForJunior(pathname)) ||
      (planFeatures.is_basic && !isRouteAllowedForBasic(pathname)));

  return (
    <div className="flex flex-col h-screen md:h-dvh bg-[#f4f6f9] overflow-hidden">
      <TechnicalAccessBanner />
      <GlobalFinancialBanner />
      <GlobalJuridicoGuard />
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden">
          {isPlanRouteBlocked ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-6 text-center shadow-sm">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">
                  Módulo não incluído no Plano {planFeatures.is_junior ? 'Junior' : 'Basic'}
                </h2>
                <p className="text-sm text-slate-600 mb-4">
                  Esta funcionalidade não faz parte do seu plano atual. Faça upgrade para liberar o acesso completo.
                </p>
                <a
                  href="/dashboard"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
                >
                  Voltar ao Dashboard
                </a>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

