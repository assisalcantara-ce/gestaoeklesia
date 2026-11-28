/**
 * Script de Simulação Dry-Run: Backfill Assistido e Defensivo
 * Módulo: Acolhimento > Visitantes (Gestão Eklésia)
 *
 * Diretrizes Mandatórias do Usuário:
 * 1. NUNCA fundir pessoas exclusivamente por telefone ou exclusivamente por nome.
 * 2. NUNCA incluir indiscriminadamente todos os visitantes na jornada pastoral ativa.
 * 3. Identificar e listar ambiguidades (nomes iguais com telefones diferentes, telefones compartilhados por cônjuges/parentes).
 * 4. Operar 100% em modo DRY-RUN (somente leitura / simulação em memória).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

function normalizarTelefone(tel: string | null | undefined): string | null {
  if (!tel) return null;
  const limpo = tel.replace(/\D/g, '');
  return limpo.length >= 8 ? limpo : null;
}

function normalizarNome(nome: string | null | undefined): string {
  if (!nome) return '';
  return nome.trim().toLowerCase().replace(/\s+/g, ' ');
}

interface CandidatoJornada {
  chaveComposta: string;
  nome: string;
  telefone: string | null;
  cidade: string | null;
  bairro: string | null;
  igrejaOrigem: string | null;
  totalVisitas: number;
  visitas: Array<{ culto_id: string; data: string }>;
  elegivelJornadaAtiva: boolean;
  motivoElegibilidade: string;
  etapaSugerida: string;
  possuiAmbiguidade: boolean;
  detalheAmbiguidade?: string;
}

function executarBackfillDryRun(visitantesBrutos: any[]) {
  // 1. Agrupamento defensivo por Chave Composta (Nome Normalizado + Telefone Normalizado)
  // Se não tiver telefone, NÃO funde com outros de mesmo nome para evitar falsos positivos
  const mapaIdentidades = new Map<string, CandidatoJornada>();
  const telefonesVistos = new Map<string, Set<string>>(); // Tel -> Nomes distintos
  const nomesVistos = new Map<string, Set<string>>(); // Nome -> Tels distintos

  visitantesBrutos.forEach((v) => {
    const nomeNorm = normalizarNome(v.nome);
    const telNorm = normalizarTelefone(v.telefone);

    if (telNorm) {
      if (!telefonesVistos.has(telNorm)) telefonesVistos.set(telNorm, new Set());
      telefonesVistos.get(telNorm)!.add(nomeNorm);
    }
    if (nomeNorm) {
      if (!nomesVistos.has(nomeNorm)) nomesVistos.set(nomeNorm, new Set());
      if (telNorm) nomesVistos.get(nomeNorm)!.add(telNorm);
    }

    // Regra Defensiva 1: Se não tem telefone, a chave é única por registro de visita (não funde)
    const chave = telNorm ? `${nomeNorm}::${telNorm}` : `sem_tel::${v.id}`;

    if (!mapaIdentidades.has(chave)) {
      mapaIdentidades.set(chave, {
        chaveComposta: chave,
        nome: v.nome.trim(),
        telefone: v.telefone || null,
        cidade: v.cidade || null,
        bairro: v.bairro || null,
        igrejaOrigem: v.igreja_origem || null,
        totalVisitas: 0,
        visitas: [],
        elegivelJornadaAtiva: false,
        motivoElegibilidade: '',
        etapaSugerida: 'novo_visitante',
        possuiAmbiguidade: false,
      });
    }

    const reg = mapaIdentidades.get(chave)!;
    reg.totalVisitas++;
    reg.visitas.push({ culto_id: v.culto_id, data: v.created_at || '2026-11-01' });
    if (!reg.igrejaOrigem && v.igreja_origem) reg.igrejaOrigem = v.igreja_origem;
  });

  const candidatos = Array.from(mapaIdentidades.values());
  let ambiguidadesTelefoneCompartilhado = 0;
  let ambiguidadesHomonymsSemTel = 0;
  let elegiveisJornada = 0;
  let retidosApenasHistorico = 0;

  candidatos.forEach((c) => {
    const nomeNorm = normalizarNome(c.nome);
    const telNorm = normalizarTelefone(c.telefone);

    // Detecção de Ambiguidade: Mesmo telefone usado por nomes diferentes (ex: cônjuges / parentes)
    if (telNorm && telefonesVistos.has(telNorm) && telefonesVistos.get(telNorm)!.size > 1) {
      c.possuiAmbiguidade = true;
      c.detalheAmbiguidade = `Telefone compartilhado com ${telefonesVistos.get(telNorm)!.size - 1} outro(s) visitante(s). Requer validação pastoral.`;
      ambiguidadesTelefoneCompartilhado++;
    }

    // Detecção de Ambiguidade: Nomes iguais sem telefone
    if (!telNorm && nomesVistos.has(nomeNorm) && nomesVistos.get(nomeNorm)!.size > 0) {
      c.possuiAmbiguidade = true;
      c.detalheAmbiguidade = `Homônimo registrado sem telefone. Mantido em cadastro independente sem unificação automática.`;
      ambiguidadesHomonymsSemTel++;
    }

    // Regra Defensiva 2: Inclusão Seletiva na Jornada Pastoral
    // NÃO inclui indiscriminadamente visitantes esporádicos de culto único sem telefone e sem decisão/origem
    const temMaisDeUmaVisita = c.totalVisitas > 1;
    const declarouIgrejaOuMinistro = !!c.igrejaOrigem;
    const temTelefoneValido = !!telNorm;

    if ((temMaisDeUmaVisita || declarouIgrejaOuMinistro) && temTelefoneValido && !c.possuiAmbiguidade) {
      c.elegivelJornadaAtiva = true;
      elegiveisJornada++;
      if (declarouIgrejaOuMinistro) {
        c.etapaSugerida = 'integracao';
        c.motivoElegibilidade = 'Cristão com histórico de igreja de origem / ministro';
      } else {
        c.etapaSugerida = 'relacionamento';
        c.motivoElegibilidade = `Visitante retornante com ${c.totalVisitas} cultos registrados`;
      }
    } else {
      c.elegivelJornadaAtiva = false;
      retidosApenasHistorico++;
      c.etapaSugerida = 'novo_visitante';
      c.motivoElegibilidade = 'Mantido no Histórico de Visitantes. Entrada na Jornada sob demanda via botão "Iniciar Acompanhamento".';
    }
  });

  return {
    totalVisitantesBrutos: visitantesBrutos.length,
    totalIdentidadesPersistentes: candidatos.length,
    elegiveisJornadaAtiva: elegiveisJornada,
    retidosApenasNoHistorico: retidosApenasHistorico,
    ambiguidadesDetectadas: {
      telefoneCompartilhado: ambiguidadesTelefoneCompartilhado,
      homonimosSemTelefone: ambiguidadesHomonymsSemTel,
    },
    candidatos,
  };
}

// ─── TESTE DE SIMULAÇÃO DRY-RUN ───

test('Dry-Run Backfill: Não funde por telefone isolado, não inclui indiscriminadamente e detecta ambiguidades', () => {
  const dadosSinteticos = [
    // Caso 1: Retornante legítimo (mesmo nome e telefone)
    { id: '1', culto_id: 'c-1', nome: 'Marcos Oliveira', telefone: '(11) 98888-1001', created_at: '2026-10-01' },
    { id: '2', culto_id: 'c-2', nome: 'Marcos Oliveira', telefone: '11988881001', created_at: '2026-10-15' },

    // Caso 2: Cônjuges com mesmo telefone (NÃO devem ser fundidos em uma só pessoa)
    { id: '3', culto_id: 'c-3', nome: 'Paulo Santos', telefone: '11977772002', created_at: '2026-10-10' },
    { id: '4', culto_id: 'c-3', nome: 'Luciana Santos', telefone: '11977772002', created_at: '2026-10-10' },

    // Caso 3: Homônimos sem telefone (NÃO devem ser fundidos)
    { id: '5', culto_id: 'c-1', nome: 'João Silva', telefone: null, created_at: '2026-09-01' },
    { id: '6', culto_id: 'c-4', nome: 'João Silva', telefone: null, created_at: '2026-10-20' },

    // Caso 4: Visitante de culto único sem dados complementares (NÃO entra na jornada ativa indiscriminadamente)
    { id: '7', culto_id: 'c-5', nome: 'Visitante Avulso', telefone: '11966663003', created_at: '2026-11-01' },

    // Caso 5: Cristão já declarado de outra igreja (Elegível à jornada de integração)
    { id: '8', culto_id: 'c-6', nome: 'Renata Lima', telefone: '11955554004', igreja_origem: 'Igreja Batista Central', created_at: '2026-11-05' },
  ];

  const resultado = executarBackfillDryRun(dadosSinteticos);

  // Assertivas Mandatórias:
  // 1. Total bruto = 8; Total identidades geradas = 7 (apenas Marcos Oliveira foi unificado)
  assert.equal(resultado.totalVisitantesBrutos, 8);
  assert.equal(resultado.totalIdentidadesPersistentes, 7);

  // 2. Cônjuges Paulo e Luciana permanecem como duas identidades separadas
  const paulo = resultado.candidatos.find(c => c.nome === 'Paulo Santos');
  const luciana = resultado.candidatos.find(c => c.nome === 'Luciana Santos');
  assert.ok(paulo && luciana);
  assert.notEqual(paulo.chaveComposta, luciana.chaveComposta);
  assert.equal(paulo.possuiAmbiguidade, true);
  assert.equal(luciana.possuiAmbiguidade, true);

  // 3. João Silva sem telefone gerou 2 identidades distintas (não fundiu)
  const joaos = resultado.candidatos.filter(c => c.nome === 'João Silva');
  assert.equal(joaos.length, 2);

  // 4. Inclusão seletiva: Visitante Avulso fica retido apenas no Histórico (sem poluir o Kanban com cards inativos)
  const avulso = resultado.candidatos.find(c => c.nome === 'Visitante Avulso');
  assert.equal(avulso?.elegivelJornadaAtiva, false);

  // 5. Marcos (retornante) e Renata (cristã com igreja de origem) são os únicos elegíveis à jornada ativa
  assert.equal(resultado.elegiveisJornadaAtiva, 2);
  assert.equal(resultado.retidosApenasNoHistorico, 5);
});
