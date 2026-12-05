import { NextRequest, NextResponse } from 'next/server';
import { resolveTenantAuth } from '@/lib/tenant-auth';
import { temAcesso, temAcessoEscrita } from '@/lib/access-control';

export const dynamic = 'force-dynamic';

type LevelTable = 'supervisoes' | 'campos' | 'congregacoes';

export async function GET(request: NextRequest) {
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

  if (!temAcesso(nivel, 'gestao') && !temAcesso(nivel, 'secretaria') && !temAcesso(nivel, 'secretaria_local')) {
    return NextResponse.json({ error: 'Acesso negado à Estrutura Hierárquica.' }, { status: 403 });
  }

  try {
    const [supRes, camposRes, congRes] = await Promise.all([
      admin
        .from('supervisoes')
        .select('*')
        .eq('ministry_id', ministryId)
        .order('codigo', { ascending: true, nullsFirst: false })
        .order('nome', { ascending: true }),
      admin
        .from('campos')
        .select('*')
        .eq('ministry_id', ministryId)
        .order('nome', { ascending: true }),
      admin
        .from('congregacoes')
        .select('*')
        .eq('ministry_id', ministryId)
        .order('nome', { ascending: true }),
    ]);

    if (supRes.error) throw supRes.error;
    if (camposRes.error) throw camposRes.error;
    if (congRes.error) throw congRes.error;

    return NextResponse.json({
      success: true,
      regioes: supRes.data ?? [],
      campos: camposRes.data ?? [],
      congregacoes: congRes.data ?? [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Erro ao carregar estrutura hierárquica.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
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

  if (!temAcessoEscrita(nivel, 'gestao') && !temAcessoEscrita(nivel, 'secretaria')) {
    return NextResponse.json({ error: 'Sem permissão para excluir registros da Estrutura Hierárquica.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const level = body?.level as LevelTable;
    const id = typeof body?.id === 'string' ? body.id.trim() : '';

    if (!id || !['supervisoes', 'campos', 'congregacoes'].includes(level)) {
      return NextResponse.json({ error: 'Parâmetros inválidos para exclusão.' }, { status: 400 });
    }

    // Verificação de dependências reais antes de excluir (sem exclusão em cascata indevida)
    if (level === 'supervisoes') {
      const [depCampos, depCong, depUsers] = await Promise.all([
        admin.from('campos').select('id', { count: 'exact', head: true }).eq('ministry_id', ministryId).eq('supervisao_id', id),
        admin.from('congregacoes').select('id', { count: 'exact', head: true }).eq('ministry_id', ministryId).eq('supervisao_id', id),
        admin.from('ministry_users').select('id', { count: 'exact', head: true }).eq('ministry_id', ministryId).eq('supervisao_id', id),
      ]);
      const blockers: string[] = [];
      if ((depCampos.count ?? 0) > 0) blockers.push(`${depCampos.count} registro(s) no 2º nível`);
      if ((depCong.count ?? 0) > 0) blockers.push(`${depCong.count} registro(s) no 1º nível`);
      if ((depUsers.count ?? 0) > 0) blockers.push(`${depUsers.count} usuário(s) vinculado(s)`);
      if (blockers.length > 0) {
        return NextResponse.json(
          { error: `Não é possível excluir: existem vínculos ativos (${blockers.join(', ')}). Desvincule-os antes de excluir.` },
          { status: 409 }
        );
      }
    } else if (level === 'campos') {
      const depCong = await admin
        .from('congregacoes')
        .select('id', { count: 'exact', head: true })
        .eq('ministry_id', ministryId)
        .eq('campo_id', id);
      if ((depCong.count ?? 0) > 0) {
        return NextResponse.json(
          { error: `Não é possível excluir: existem ${depCong.count} registro(s) vinculado(s) no 1º nível. Desvincule-os antes de excluir.` },
          { status: 409 }
        );
      }
    } else if (level === 'congregacoes') {
      const [depMembers, depUsers] = await Promise.all([
        admin.from('members').select('id', { count: 'exact', head: true }).eq('ministry_id', ministryId).eq('congregacao_id', id),
        admin.from('ministry_users').select('id', { count: 'exact', head: true }).eq('ministry_id', ministryId).eq('congregacao_id', id),
      ]);
      const blockers: string[] = [];
      if ((depMembers.count ?? 0) > 0) blockers.push(`${depMembers.count} membro(s)`);
      if ((depUsers.count ?? 0) > 0) blockers.push(`${depUsers.count} usuário(s)`);
      if (blockers.length > 0) {
        return NextResponse.json(
          { error: `Não é possível excluir: existem vínculos ativos (${blockers.join(', ')}). Transfira ou desvincule-os antes de excluir.` },
          { status: 409 }
        );
      }
    }

    const { data: deletedRows, error: delError } = await admin
      .from(level)
      .delete()
      .eq('id', id)
      .eq('ministry_id', ministryId)
      .select('id');

    if (delError) {
      if ((delError as any)?.code === '23503') {
        return NextResponse.json(
          { error: 'Não é possível excluir: existem registros vinculados a este item.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: delError.message || 'Erro ao excluir registro.' }, { status: 500 });
    }

    if (!deletedRows || deletedRows.length === 0) {
      return NextResponse.json({ error: 'Registro não encontrado ou já excluído.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Erro ao excluir registro.' }, { status: 500 });
  }
}
