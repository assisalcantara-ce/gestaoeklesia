import { NextRequest, NextResponse } from 'next/server';
import { resolveTenantAuth } from '@/lib/tenant-auth';
import { temAcessoEscrita } from '@/lib/access-control';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const reqId = crypto.randomUUID().slice(0, 8);
  console.info('[nomenclaturas] enter', { reqId });

  let ctx: Awaited<ReturnType<typeof resolveTenantAuth>>;
  try {
    ctx = await resolveTenantAuth(request);
  } catch (err: any) {
    const isUnauth = err?.message === 'UNAUTHORIZED';
    const status = isUnauth ? 401 : 403;
    console.info('[nomenclaturas] auth_fail', { reqId, status, reason: err?.message });
    return NextResponse.json(
      { error: isUnauth ? 'Não autenticado.' : 'Acesso negado: sem ministério associado.' },
      { status }
    );
  }

  const { admin, ministryId, nivel } = ctx;
  console.info('[nomenclaturas] auth_ok', {
    reqId,
    ministryId,
    nivel,
    hasServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  });

  if (!temAcessoEscrita(nivel, 'configuracoes')) {
    console.info('[nomenclaturas] rbac_denied', { reqId, ministryId, nivel, status: 403 });
    return NextResponse.json({ error: 'Sem permissão para editar nomenclaturas.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const key = typeof body?.key === 'string' && body.key ? body.key : 'org_nomenclaturas';
    const payload = body?.payload;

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

    const { error: upsertErr } = await admin
      .from('configurations')
      .upsert(
        {
          ministry_id: ministryId,
          nomenclaturas: { ...existingNomenclaturas, [key]: payload },
          updated_at: new Date().toISOString(),
        } as any,
        { onConflict: 'ministry_id' }
      );

    if (upsertErr) {
      console.info('[nomenclaturas] upsert_err', { reqId, ministryId, code: upsertErr.code, status: 500 });
      return NextResponse.json({ error: upsertErr.message || 'Erro ao salvar nomenclaturas.' }, { status: 500 });
    }

    console.info('[nomenclaturas] upsert_ok', { reqId, ministryId, status: 200 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Erro ao salvar nomenclaturas.' }, { status: 500 });
  }
}
