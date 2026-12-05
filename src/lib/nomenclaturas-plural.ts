const PLURAIS_EXATOS: Record<string, string> = {
  CONGREGAÇÃO: 'CONGREGAÇÕES',
  CONGREGACAO: 'CONGREGAÇÕES',
  REGIÃO: 'REGIÕES',
  REGIAO: 'REGIÕES',
  SUPERVISÃO: 'SUPERVISÕES',
  SUPERVISAO: 'SUPERVISÕES',
  MISSÃO: 'MISSÕES',
  MISSAO: 'MISSÕES',
  DIVISÃO: 'DIVISÕES',
  DIVISAO: 'DIVISÕES',
  SEÇÃO: 'SEÇÕES',
  SECAO: 'SEÇÕES',
  SETOR: 'SETORES',
  CAMPO: 'CAMPOS',
  NÚCLEO: 'NÚCLEOS',
  NUCLEO: 'NÚCLEOS',
  IGREJA: 'IGREJAS',
  FILIAL: 'FILIAIS',
  REGIONAL: 'REGIONAIS',
  ÁREA: 'ÁREAS',
  AREA: 'ÁREAS',
  DISTRITO: 'DISTRITOS',
  POLO: 'POLOS',
  PÓLO: 'PÓLOS',
  SEDE: 'SEDES',
};

function preserveCase(original: string, pluralUpper: string): string {
  if (original === original.toUpperCase()) return pluralUpper;
  if (original === original.toLowerCase()) return pluralUpper.toLowerCase();
  return pluralUpper.charAt(0).toUpperCase() + pluralUpper.slice(1).toLowerCase();
}

export function pluralizarNomenclatura(nome: string | null | undefined, fallback = ''): string {
  const raw = (nome || fallback || '').trim();
  if (!raw) return '';
  const upper = raw.toUpperCase();

  if (PLURAIS_EXATOS[upper]) {
    return preserveCase(raw, PLURAIS_EXATOS[upper]);
  }
  if (upper.endsWith('S')) return raw;
  if (upper.endsWith('R') || upper.endsWith('Z')) {
    return preserveCase(raw, upper + 'ES');
  }
  if (upper.endsWith('M')) {
    return preserveCase(raw, upper.slice(0, -1) + 'NS');
  }
  if (upper.endsWith('AL') || upper.endsWith('EL') || upper.endsWith('OL') || upper.endsWith('UL')) {
    return preserveCase(raw, upper.slice(0, -1) + 'IS');
  }
  return preserveCase(raw, upper + 'S');
}
