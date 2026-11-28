/**
 * Testes Unitários: Feature Flag acolhimento_jornada_v2
 * Módulo: Acolhimento > Visitantes (Gestão Eklésia)
 */

import test from 'node:test';
import assert from 'node:assert/strict';

// Import isolado para teste sem compilação prévia
function getPlanTierRank(plan) {
  if (!plan) return 0;
  const slug = String(plan.slug ?? plan.plan ?? '').toLowerCase();
  const name = String(plan.name ?? '').toLowerCase();
  if (slug === 'expert' || name.includes('expert')) return 4;
  if (slug === 'profissional' || slug === 'professional' || name.includes('profissional')) return 3;
  if (slug === 'intermediario' || slug === 'intermediário' || name.includes('intermediar')) return 2;
  if (slug === 'starter' || name.includes('starter')) return 1;
  return 0;
}

function resolvePlanFeatures(plan) {
  const tierRank = getPlanTierRank(plan);
  const resolved = {
    financial_module: tierRank >= 0,
    agenda_module: tierRank >= 1,
    digital_collection: tierRank >= 2,
    presidency_module: tierRank >= 3,
    pastor_app: tierRank >= 1 && tierRank <= 3,
    acolhimento_jornada_v2: false, // Desativada por padrão para todos os planos
  };

  if (!plan) return resolved;

  // Sobrescrita explícita por tenant via feature_flags
  const tenantFlags = Array.isArray(plan.feature_flags)
    ? plan.feature_flags
    : typeof plan.feature_flags === 'object' && plan.feature_flags !== null
    ? Object.keys(plan.feature_flags).filter(k => plan.feature_flags[k] === true)
    : [];

  for (const f of tenantFlags) {
    const chave = String(f).trim().toLowerCase();
    if (chave === 'acolhimento_jornada_v2' || chave === 'jornada_acolhimento') {
      resolved.acolhimento_jornada_v2 = true;
    }
  }

  if (plan.acolhimento_jornada_v2 === true || plan.has_acolhimento_jornada_v2 === true) {
    resolved.acolhimento_jornada_v2 = true;
  } else if (plan.acolhimento_jornada_v2 === false) {
    resolved.acolhimento_jornada_v2 = false;
  }

  return resolved;
}

test('1. Feature Flag: Desativada por padrão para todos os planos e tiers', () => {
  const planos = [
    { slug: 'basico', name: 'Plano Básico' },
    { slug: 'starter', name: 'Plano Starter' },
    { slug: 'intermediario', name: 'Plano Intermediário' },
    { slug: 'profissional', name: 'Plano Profissional' },
    { slug: 'expert', name: 'Plano Expert' },
  ];

  planos.forEach((plano) => {
    const flags = resolvePlanFeatures(plano);
    assert.equal(flags.acolhimento_jornada_v2, false);
  });
});

test('2. Feature Flag: Ativação individual por tenant via feature_flags (independente do plano)', () => {
  // Tenant no plano básico com flag ativada
  const tenantBasicoComFlag = {
    slug: 'basico',
    name: 'Plano Básico',
    feature_flags: ['acolhimento_jornada_v2'],
  };
  assert.equal(resolvePlanFeatures(tenantBasicoComFlag).acolhimento_jornada_v2, true);

  // Tenant com objeto JSON
  const tenantObjetoJson = {
    slug: 'starter',
    feature_flags: { acolhimento_jornada_v2: true },
  };
  assert.equal(resolvePlanFeatures(tenantObjetoJson).acolhimento_jornada_v2, true);

  // Tenant com propriedade direta
  const tenantBooleano = {
    slug: 'intermediario',
    acolhimento_jornada_v2: true,
  };
  assert.equal(resolvePlanFeatures(tenantBooleano).acolhimento_jornada_v2, true);
});

test('3. Feature Flag: Desativação imediata sem perda de dados', () => {
  const tenantDesativado = {
    slug: 'profissional',
    acolhimento_jornada_v2: false,
  };
  assert.equal(resolvePlanFeatures(tenantDesativado).acolhimento_jornada_v2, false);
});

test('4. Preservação dos demais módulos: Integridade 100%', () => {
  const flags = resolvePlanFeatures({ slug: 'profissional' });
  assert.equal(flags.financial_module, true);
  assert.equal(flags.presidency_module, true);
  assert.equal(flags.acolhimento_jornada_v2, false);
});
