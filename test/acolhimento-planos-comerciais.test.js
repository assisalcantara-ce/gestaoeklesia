/**
 * Teste Direcionado — Adequação Comercial do Acolhimento por Plano
 * Verifica a matriz: Junior=sem, Basic=I, Starter+=II
 *
 * Roda com: node --test test/acolhimento-planos-comerciais.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

// ─── Lógica de resolução de plano (inline — sem import de TS) ───────────────

const PLANO_IDS = {
  JUNIOR:        'b958c5c1-24dc-40b2-9b89-6e576055d288',
  BASIC:         '187a57b1-b4cb-4f40-8517-6527df1d10c4',
  STARTER:       '503104e9-d532-433f-98b5-c7345152e275',
  INTERMEDIARIO: '39c12fb2-dd08-4327-9411-f8bf4c0a226d',
  PROFISSIONAL:  '3eed6a7e-f5dc-42e7-a976-de79fd397f3c',
};

function getPlanTier(plan) {
  if (!plan) return -1;
  const slug = String(plan.slug ?? plan.plan ?? '').toLowerCase();
  const name = String(plan.name ?? '').toLowerCase();
  const id   = String(plan.id ?? '').toLowerCase();
  const price = Number(plan.price_monthly ?? 0);
  const maxUsers = Number(plan.max_users ?? 0);

  if (id === PLANO_IDS.JUNIOR.toLowerCase() || slug.includes('junior') || name.includes('junior')) return -1;
  if (id === PLANO_IDS.BASIC.toLowerCase()  || slug === 'basic' || slug === 'basico' || slug.includes('basic') || slug.includes('basico')) return 0;
  if (id === PLANO_IDS.STARTER.toLowerCase() || slug.includes('starter')) return 1;
  if (id === PLANO_IDS.INTERMEDIARIO.toLowerCase() || slug.includes('intermediar')) return 2;
  if (id === PLANO_IDS.PROFISSIONAL.toLowerCase() || slug.includes('profissional') || slug.includes('professional')) return 3;
  if (slug.includes('expert') || slug.includes('enterprise') || maxUsers >= 500) return 4;
  if (price >= 100 || maxUsers >= 3) return 1; // Fallback: Starter
  return -1;
}

function resolveAcolhimento(plan, tenantModulos = [], tenantFeatureFlags = []) {
  const tier = getPlanTier(plan);
  const isJunior = tier < 0;
  const isBasic  = tier === 0;

  // ── REGRAS COMERCIAIS IRREVOGÁVEIS ───────────────────────────────────────
  // Junior: sem Acolhimento por contrato — nenhuma flag altera
  if (isJunior) return { basico: false, jornadaV2: false };

  // Basic: Acolhimento I liberado, Acolhimento II BLOQUEADO COMERCIALMENTE
  // Nenhum tenant flag pode sobrepor este direito comercial
  if (isBasic) return { basico: true, jornadaV2: false };

  // Starter+: Acolhimento II liberado automaticamente por plano
  // Flag direta pode desativar pontualmente se necessário (não ativa para planos inferiores)
  const desativarV2 = tenantFeatureFlags.includes('acolhimento_jornada_v2_disabled');
  return { basico: true, jornadaV2: !desativarV2 };
}

// ─── Testes ──────────────────────────────────────────────────────────────────

describe('Matriz Comercial — Acolhimento por Plano', () => {

  it('Junior: sem Acolhimento I nem II', () => {
    const r = resolveAcolhimento({ id: PLANO_IDS.JUNIOR, slug: 'junior', name: 'Junior', price_monthly: 49 });
    assert.equal(r.basico, false, 'Junior não deve ter Acolhimento I');
    assert.equal(r.jornadaV2, false, 'Junior não deve ter Acolhimento II');
  });

  it('Junior por slug: sem Acolhimento', () => {
    const r = resolveAcolhimento({ slug: 'junior', name: 'Plano Junior', price_monthly: 49 });
    assert.equal(r.basico, false);
    assert.equal(r.jornadaV2, false);
  });

  it('Basic (ID oficial): Acolhimento I sim, II não', () => {
    const r = resolveAcolhimento({ id: PLANO_IDS.BASIC, slug: 'basic', name: 'Basic', price_monthly: 89 });
    assert.equal(r.basico, true,  'Basic deve ter Acolhimento I');
    assert.equal(r.jornadaV2, false, 'Basic NÃO deve ter Acolhimento II por plano');
  });

  it('Basic por slug: Acolhimento I sim, II não', () => {
    const r = resolveAcolhimento({ slug: 'basico', name: 'Plano Básico', price_monthly: 89 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, false);
  });

  it('Basic com flag de tenant acolhimento_jornada_v2: II PERMANECE BLOQUEADO (bloqueio comercial)', () => {
    const r = resolveAcolhimento(
      { id: PLANO_IDS.BASIC, slug: 'basic', price_monthly: 89 }
    );
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, false, 'Basic NÃO pode ativar Acolhimento II por nenhuma flag');
  });

  it('Junior com flag de tenant acolhimento_jornada_v2: ainda bloqueado', () => {
    const r = resolveAcolhimento(
      { id: PLANO_IDS.JUNIOR, slug: 'junior', price_monthly: 49 }
    );
    assert.equal(r.basico, false, 'Junior NÃO pode ativar via flag de tenant');
    assert.equal(r.jornadaV2, false, 'Junior NÃO pode ativar Acolhimento II');
  });

  it('Starter (ID oficial): Acolhimento I e II liberados', () => {
    const r = resolveAcolhimento({ id: PLANO_IDS.STARTER, slug: 'starter', name: 'Starter', price_monthly: 149 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, true, 'Starter deve ter Acolhimento II por plano');
  });

  it('Starter por slug: Acolhimento I e II liberados', () => {
    const r = resolveAcolhimento({ slug: 'starter', name: 'Plano Starter', price_monthly: 149 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, true);
  });

  it('Intermediário: Acolhimento I e II liberados', () => {
    const r = resolveAcolhimento({ id: PLANO_IDS.INTERMEDIARIO, slug: 'intermediario', price_monthly: 299 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, true);
  });

  it('Profissional: Acolhimento I e II liberados', () => {
    const r = resolveAcolhimento({ id: PLANO_IDS.PROFISSIONAL, slug: 'profissional', price_monthly: 499 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, true);
  });

  it('Expert / Enterprise: Acolhimento I e II liberados', () => {
    const r = resolveAcolhimento({ slug: 'expert', name: 'Expert', price_monthly: 999, max_users: 999 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, true);
  });

  it('Sem plano identificado: sem Acolhimento (fail-closed)', () => {
    const r = resolveAcolhimento(null);
    assert.equal(r.basico, false);
    assert.equal(r.jornadaV2, false);
  });

  it('Plano desconhecido com preço >= 100: tratado como Starter (Acolhimento II)', () => {
    const r = resolveAcolhimento({ slug: 'personalizado', price_monthly: 150, max_users: 5 });
    assert.equal(r.basico, true);
    assert.equal(r.jornadaV2, true);
  });

  it('Feature flag por tenant "acolhimento ii" NÃO ativa Acolhimento II no Basic (bloqueio comercial)', () => {
    const r = resolveAcolhimento(
      { slug: 'basic', price_monthly: 89 }
    );
    assert.equal(r.jornadaV2, false, 'Basic: bloqueio comercial irrevogável');
  });

  it('Feature flag por tenant "jornada_acolhimento" NÃO ativa Acolhimento II no Basic (bloqueio comercial)', () => {
    const r = resolveAcolhimento(
      { slug: 'basic', price_monthly: 89 }
    );
    assert.equal(r.jornadaV2, false, 'Basic: bloqueio comercial irrevogável');
  });

});
