import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { getPeriodo, hojeISO, parseTipoRelatorio } from '@/lib/periodo-relatorio';
import { FORMAS_TODAS, type FormaKey } from '@/lib/financeiro';
import { CP_FORMAS, CR_FORMAS, type Empreendimento } from '@/types/db';
import { RelatoriosTabs } from '../RelatoriosTabs';
import { FinanceiroClient, type Movimento, type LancamentoPago } from './FinanceiroClient';

export const dynamic = 'force-dynamic';

const MOVIMENTOS: Movimento[] = ['SAIDAS', 'ENTRADAS', 'TODOS'];

type CpPagoRow = {
  id: string;
  descricao: string;
  numero_documento: string | null;
  categoria: string | null;
  valor_pago: number;
  data_pagamento: string;
  forma_pagamento: string | null;
  status: string;
  empreendimento_id: string | null;
  empresa: { razao_social: string; nome_fantasia: string | null } | null;
};

type CrPagoRow = {
  id: string;
  descricao: string;
  numero_parcela: string | null;
  valor_pago: number;
  data_pagamento: string;
  forma_recebimento: string | null;
  status: string;
  empreendimento_id: string | null;
  cliente: { nome_completo: string } | null;
};

export default async function RelatorioFinanceiroPage({
  searchParams,
}: {
  searchParams: { obra?: string; tipo?: string; de?: string; ate?: string; mov?: string; forma?: string };
}) {
  const supabase = createClient();
  const tipo = parseTipoRelatorio(searchParams.tipo);
  const obraId = searchParams.obra ?? '';
  const movimento: Movimento = MOVIMENTOS.includes(searchParams.mov as Movimento)
    ? (searchParams.mov as Movimento)
    : 'TODOS';
  const forma: FormaKey | '' = FORMAS_TODAS.includes(searchParams.forma as FormaKey)
    ? (searchParams.forma as FormaKey)
    : '';
  const { inicio, fim } = getPeriodo(tipo, searchParams.de, searchParams.ate);

  const { data: empreendimentos } = await supabase
    .from('empreendimentos')
    .select('id, nome, codigo_curto')
    .order('nome');
  const obras = (empreendimentos as Pick<Empreendimento, 'id' | 'nome' | 'codigo_curto'>[]) ?? [];
  const obraInfo = obraId ? obras.find((o) => o.id === obraId) : null;

  // "Pago" = tem valor pago e data de pagamento (inclui baixa parcial), exceto cancelado.
  let cpQuery = supabase
    .from('contas_pagar')
    .select(
      'id, descricao, numero_documento, categoria, valor_pago, data_pagamento, forma_pagamento, status, empreendimento_id, empresa:empresas(razao_social, nome_fantasia)',
    )
    .gt('valor_pago', 0)
    .not('data_pagamento', 'is', null)
    .neq('status', 'CANCELADO')
    .order('data_pagamento');
  let crQuery = supabase
    .from('contas_receber')
    .select(
      'id, descricao, numero_parcela, valor_pago, data_pagamento, forma_recebimento, status, empreendimento_id, cliente:clientes(nome_completo)',
    )
    .gt('valor_pago', 0)
    .not('data_pagamento', 'is', null)
    .neq('status', 'CANCELADO')
    .order('data_pagamento');

  if (inicio && fim) {
    cpQuery = cpQuery.gte('data_pagamento', inicio).lte('data_pagamento', fim);
    crQuery = crQuery.gte('data_pagamento', inicio).lte('data_pagamento', fim);
  }
  if (obraId) {
    cpQuery = cpQuery.eq('empreendimento_id', obraId);
    crQuery = crQuery.eq('empreendimento_id', obraId);
  }
  // Cada tabela tem o seu enum: só filtra pela forma se ela existir ali.
  const cpFormaValida = !forma || forma === 'NAO_INFORMADO' || (CP_FORMAS as string[]).includes(forma);
  const crFormaValida = !forma || forma === 'NAO_INFORMADO' || (CR_FORMAS as string[]).includes(forma);
  if (forma === 'NAO_INFORMADO') {
    cpQuery = cpQuery.is('forma_pagamento', null);
    crQuery = crQuery.is('forma_recebimento', null);
  } else if (forma) {
    if (cpFormaValida) cpQuery = cpQuery.eq('forma_pagamento', forma);
    if (crFormaValida) crQuery = crQuery.eq('forma_recebimento', forma);
  }

  const vazio = Promise.resolve({ data: [] as unknown[] });
  const [{ data: cpRows }, { data: crRows }] = await Promise.all([
    movimento !== 'ENTRADAS' && cpFormaValida ? cpQuery : vazio,
    movimento !== 'SAIDAS' && crFormaValida ? crQuery : vazio,
  ]);

  const nomeObra = new Map(obras.map((o) => [o.id, o.codigo_curto ?? o.nome]));
  const lancamentos: LancamentoPago[] = [
    ...((cpRows ?? []) as CpPagoRow[]).map((r) => ({
      id: r.id,
      tipo: 'SAIDA' as const,
      data: r.data_pagamento,
      descricao: r.descricao,
      complemento: r.numero_documento,
      parte: r.empresa ? r.empresa.nome_fantasia || r.empresa.razao_social : null,
      categoria: r.categoria,
      obraId: r.empreendimento_id,
      obra: r.empreendimento_id ? nomeObra.get(r.empreendimento_id) ?? null : null,
      forma: r.forma_pagamento,
      valor: Number(r.valor_pago) || 0,
      status: r.status,
    })),
    ...((crRows ?? []) as CrPagoRow[]).map((r) => ({
      id: r.id,
      tipo: 'ENTRADA' as const,
      data: r.data_pagamento,
      descricao: r.descricao,
      complemento: r.numero_parcela,
      parte: r.cliente?.nome_completo ?? null,
      categoria: null,
      obraId: r.empreendimento_id,
      obra: r.empreendimento_id ? nomeObra.get(r.empreendimento_id) ?? null : null,
      forma: r.forma_recebimento,
      valor: Number(r.valor_pago) || 0,
      status: r.status,
    })),
  ].sort((a, b) => a.data.localeCompare(b.data));

  let periodoInicio = inicio;
  let periodoFim = fim;
  if (tipo === 'TOTAL' && lancamentos.length > 0) {
    periodoInicio = lancamentos[0].data;
    periodoFim = lancamentos[lancamentos.length - 1].data;
  }

  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHeader
        title="Relatórios"
        description="Relatório financeiro: valores pagos e recebidos por forma de pagamento."
      />
      <RelatoriosTabs ativa="financeiro" />
      <FinanceiroClient
        empreendimentos={obras}
        obraAtual={obraId}
        tipoAtual={tipo}
        movimento={movimento}
        formaAtual={forma}
        periodoInicio={periodoInicio}
        periodoFim={periodoFim}
        hoje={hojeISO()}
        obraNome={obraInfo?.nome ?? null}
        lancamentos={lancamentos}
      />
    </div>
  );
}
