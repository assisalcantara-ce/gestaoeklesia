export async function saveOrgNomenclaturasViaApi(params: {
  key: string;
  payload: Record<string, any>;
  cargosKey?: string;
  cargos?: any[];
}): Promise<void> {
  const res = await fetch('/api/v1/configuracoes/nomenclaturas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Erro ao salvar nomenclaturas');
  }
}
