import { NextRequest, NextResponse } from 'next/server';
import { resolveTenantAuth } from '@/lib/tenant-auth';
import { temAcessoEscrita } from '@/lib/access-control';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  let ctx: Awaited<ReturnType<typeof resolveTenantAuth>>;
  try {
    ctx = await resolveTenantAuth(request);
  } catch (err: any) {
    const isUnauth = err?.message === 'UNAUTHORIZED';
    return NextResponse.json(
      { error: isUnauth ? 'Não autenticado.' : 'Acesso negado: sem ministério associado.' },
      { status: isUnauth ? 401 : 403 }
    );
  }

  const { admin, ministryId, nivel } = ctx;

  if (!temAcessoEscrita(nivel, 'configuracoes')) {
    return NextResponse.json({ error: 'Sem permissão para editar nomenclaturas.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const key = typeof body?.key === 'string' && body.key ? body.key : 'org_nomenclaturas';
    const payload = body?.payload;
    const cargosKey = typeof body?.cargosKey === 'string' && body.cargosKey ? body.cargosKey : 'cargos_ministeriais';
    const cargos = Array.isArray(body?.cargos) ? body.cargos : undefined;

    if (!payload || typeof payload !== 'object') {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    const { data: existingRow, error: existingErr } = await admin
      .from('configurations')
      .select('nomenclaturas')
      .eq('ministry_id', ministryId)
      .maybeSingle();

    if (existingErr) {
      return NextResponse.json({ error: existingErr.message || 'Erro ao carregar configurações atuais.' }, { status: 500 });
    }

    const existingNomenclaturas = (existingRow as any)?.nomenclaturas || {};
    const nextNomenclaturas: Record<string, any> = {
      ...existingNomenclaturas,
      [key]: payload,
    };

    if (cargos !== undefined) {
      nextNomenclaturas[cargosKey] = cargos;
    }

    const { error: upsertErr } = await admin
      .from('configurations')
      .upsert(
        {
          ministry_id: ministryId,
          nomenclaturas: nextNomenclaturas,
          updated_at: new Date().toISOString(),
        } as any,
        { onConflict: 'ministry_id' }
      );

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message || 'Erro ao salvar nomenclaturas.' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Erro ao salvar nomenclaturas.' }, { status: 500 });
  }
}
