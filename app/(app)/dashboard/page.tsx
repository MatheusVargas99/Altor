import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/PageHeader';
import { ToggleValores, VALORES_OCULTOS_KEY } from '@/components/ui/ToggleValores';
import { fmtBRL, valorEmAberto } from '@/lib/utils';
import { DashboardCharts } from './DashboardCharts';
import { DashboardPdfButton } from './DashboardPdfButton';
import { CAT_COLORS, OBRA_COLORS } from '@/lib/cores-graficos';
import { agruparPorForma } from '@/lib/financeiro';
import { hojeISO, menosDias } from '@/lib/periodo-relatorio';
import type { ContaPagar, ContaReceber, Empreendimento } from '@/types/db';

export const dynamic = 'force-dynamic';

const PERIODOS = {
  semana: { dias: 7, label: 'Semana', sufixo: '7d' },
  quinzena: { dias: 15, label: 'Quinzena', sufixo: '15d' },
  mes: { dias: 30, label: 'Mês', sufixo: '30d' },
  total: { dias: null, label: 'Total', sufixo: 'total' },
} as const;
type Periodo = keyof typeof PERIODOS;

// Chip de filtro: alvo de toque de 40px no celular, compacto a partir de md
const CHIP =
  'inline-flex min-h-[40px] items-center rounded border px-3 py-1 text-sm md:min-h-0';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { obra?: string; periodo?: string };
}) {
  const supabase = createClient();
  const hoje = new Date();
  const inicio6m = new Date(hoje.getFullYear(), hoje.getMonth() - 5, 1)
    .toISOString()
    .slice(0, 10);
  const fim6m = new Date(hoje.getFullYear(), hoje.getMonth() + 6, 0)
    .toISOString()
    .slice(0, 10);

  const { data: empreendimentos } = await supabase
    .from('empreendimentos')
    .select('*')
    .order('nome');

  const empreendList = (empreendimentos as Empreendimento[]) ?? [];
  const obraId = searchParams.obra ?? null;
  const periodo: Periodo =
    searchParams.periodo && searchParams.periodo in PERIODOS
      ? (searchParams.periodo as Periodo)
      : 'mes';
  const per = PERIODOS[periodo];
  const hrefDash = (o: string | null, p: Periodo) => {
    const q = new URLSearchParams();
    if (o) q.set('obra', o);
    if (p !== 'mes') q.set('periodo', p);
    const qs = q.toString();
    return qs ? `/dashboard?${qs}` : '/dashboard';
  };

  // Queries for 6-month window
  let crQuery = supabase
    .from('contas_receber')
    .select('*')
    .gte('data_vencimento', inicio6m)
    .lte('data_vencimento', fim6m);
  let cpQuery = supabase
    .from('contas_pagar')
    .select('*')
    .gte('data_vencimento', inicio6m)
    .lte('data_vencimento', fim6m);
  if (obraId) {
    crQuery = crQuery.eq('empreendimento_id', obraId);
    cpQuery = cpQuery.eq('empreendimento_id', obraId);
  }

  // Queries for totals (all time, no date filter)
  let crTotalQuery = supabase.from('contas_receber').select('valor_pago').eq('status', 'PAGO');
  let cpTotalQuery = supabase.from('contas_pagar').select('valor_pago').eq('status', 'PAGO');
  if (obraId) {
    crTotalQuery = crTotalQuery.eq('empreendimento_id', obraId);
    cpTotalQuery = cpTotalQuery.eq('empreendimento_id', obraId);
  }

  // Contas em aberto (qualquer data) — base dos cards de previsão e atrasados
  let crAbertoQuery = supabase
    .from('contas_receber')
    .select('*')
    .not('status', 'in', '("PAGO","CANCELADO")');
  let cpAbertoQuery = supabase
    .from('contas_pagar')
    .select('*')
    .not('status', 'in', '("PAGO","CANCELADO")');
  if (obraId) {
    crAbertoQuery = crAbertoQuery.eq('empreendimento_id', obraId);
    cpAbertoQuery = cpAbertoQuery.eq('empreendimento_id', obraId);
  }

  const [
    { data: cr },
    { data: cp },
    { data: crTotal },
    { data: cpTotal },
    { data: crAberto },
    { data: cpAberto },
  ] = await Promise.all([
    crQuery,
    cpQuery,
    crTotalQuery,
    cpTotalQuery,
    crAbertoQuery,
    cpAbertoQuery,
  ]);

  const crList = (cr as ContaReceber[]) ?? [];
  const cpList = (cp as ContaPagar[]) ?? [];
  const crAbertoList = (crAberto as ContaReceber[]) ?? [];
  const cpAbertoList = (cpAberto as ContaPagar[]) ?? [];

  const empreendAtivos = empreendList.filter(
    (e) => e.status === 'PLANEJAMENTO' || e.status === 'EM_OBRA' || e.status === 'PAUSADO',
  ).length;

  const hojeStr = hoje.toISOString().slice(0, 10);
  let fimPeriodoStr: string | null = null;
  if (per.dias !== null) {
    const fim = new Date(hoje);
    fim.setDate(fim.getDate() + per.dias);
    fimPeriodoStr = fim.toISOString().slice(0, 10);
  }
  const noPeriodo = (r: { data_vencimento: string }) =>
    r.data_vencimento >= hojeStr &&
    (fimPeriodoStr === null || r.data_vencimento <= fimPeriodoStr);

  let aReceber30 = 0;
  for (const r of crAbertoList) {
    if (noPeriodo(r)) aReceber30 += valorEmAberto(r);
  }
  let aPagar30 = 0;
  for (const r of cpAbertoList) {
    if (noPeriodo(r)) aPagar30 += valorEmAberto(r);
  }
  const saldo30 = aReceber30 - aPagar30;

  let atrasadoCR = 0;
  for (const r of crAbertoList) {
    if (r.data_vencimento < hojeStr) atrasadoCR += valorEmAberto(r);
  }
  let atrasadoCP = 0;
  for (const r of cpAbertoList) {
    if (r.data_vencimento < hojeStr) atrasadoCP += valorEmAberto(r);
  }

  // Total recebido e pago (all time)
  const totalRecebido = (crTotal ?? []).reduce(
    (s: number, r: { valor_pago: number }) => s + (Number(r.valor_pago) || 0),
    0,
  );
  const totalPago = (cpTotal ?? []).reduce(
    (s: number, r: { valor_pago: number }) => s + (Number(r.valor_pago) || 0),
    0,
  );
  const saldoCaixa = totalRecebido - totalPago;

  // Caixa de hoje + o que ainda entra/sai no período escolhido
  const saldoTotalPrevisto = saldoCaixa + saldo30;

  // 6-month flow
  const monthKey = (d: string) => d.slice(0, 7);
  const monthsArr: string[] = [];
  for (let i = -5; i <= 0; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    monthsArr.push(d.toISOString().slice(0, 7));
  }
  const fluxoMap: Record<string, { mes: string; receber: number; pagar: number }> = {};
  for (const m of monthsArr) fluxoMap[m] = { mes: m, receber: 0, pagar: 0 };
  for (const r of crList) {
    const k = monthKey(r.data_vencimento);
    if (fluxoMap[k]) fluxoMap[k].receber += Number(r.valor_original) || 0;
  }
  for (const r of cpList) {
    const k = monthKey(r.data_vencimento);
    if (fluxoMap[k]) fluxoMap[k].pagar += Number(r.valor_original) || 0;
  }
  const fluxo = monthsArr.map((m) => fluxoMap[m]);

  // CP by category (for category donut - keep this)
  const catMap: Record<string, number> = {};
  for (const r of cpList) {
    const k = r.categoria ?? 'OUTROS';
    catMap[k] = (catMap[k] ?? 0) + (Number(r.valor_original) || 0);
  }
  const categorias = Object.entries(catMap)
    .map(([nome, valor]) => ({ nome, valor }))
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor);

  // CP by empreendimento (bar + pie by obra)
  // Fetch all CP (not date-filtered) for obra pie
  let cpAllQuery = supabase.from('contas_pagar').select('empreendimento_id, valor_original');
  if (obraId) cpAllQuery = cpAllQuery.eq('empreendimento_id', obraId);
  const { data: cpAll } = await cpAllQuery;
  const obraMap: Record<string, number> = {};
  for (const r of cpAll ?? []) {
    if (!r.empreendimento_id) continue;
    obraMap[r.empreendimento_id] =
      (obraMap[r.empreendimento_id] ?? 0) + (Number(r.valor_original) || 0);
  }
  const obras = empreendList
    .map((e) => ({ id: e.id, nome: e.codigo_curto ?? e.nome, valor: obraMap[e.id] ?? 0 }))
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor);

  // Pago/recebido por forma de pagamento: olha para trás (pagamentos já feitos)
  // nos últimos N dias do período escolhido, ou tudo no "Total".
  const hojeSP = hojeISO();
  const inicioPago = per.dias !== null ? menosDias(hojeSP, per.dias) : null;
  let cpFormaQuery = supabase
    .from('contas_pagar')
    .select('forma_pagamento, valor_pago')
    .gt('valor_pago', 0)
    .not('data_pagamento', 'is', null)
    .neq('status', 'CANCELADO');
  let crFormaQuery = supabase
    .from('contas_receber')
    .select('forma_recebimento, valor_pago')
    .gt('valor_pago', 0)
    .not('data_pagamento', 'is', null)
    .neq('status', 'CANCELADO');
  if (inicioPago) {
    cpFormaQuery = cpFormaQuery.gte('data_pagamento', inicioPago).lte('data_pagamento', hojeSP);
    crFormaQuery = crFormaQuery.gte('data_pagamento', inicioPago).lte('data_pagamento', hojeSP);
  }
  if (obraId) {
    cpFormaQuery = cpFormaQuery.eq('empreendimento_id', obraId);
    crFormaQuery = crFormaQuery.eq('empreendimento_id', obraId);
  }
  const [{ data: cpForma }, { data: crForma }] = await Promise.all([cpFormaQuery, crFormaQuery]);
  const pagoPorForma = agruparPorForma(
    ((cpForma ?? []) as { forma_pagamento: string | null; valor_pago: number }[]).map((r) => ({
      forma: r.forma_pagamento,
      valor_pago: r.valor_pago,
    })),
  );
  const recebidoPorForma = agruparPorForma(
    ((crForma ?? []) as { forma_recebimento: string | null; valor_pago: number }[]).map((r) => ({
      forma: r.forma_recebimento,
      valor_pago: r.valor_pago,
    })),
  );
  const relFinanceiroHref = (() => {
    const q = new URLSearchParams({
      tipo: { semana: 'SEMANAL', quinzena: 'QUINZENAL', mes: 'MENSAL', total: 'TOTAL' }[periodo],
    });
    if (obraId) q.set('obra', obraId);
    return `/relatorios/financeiro?${q.toString()}`;
  })();
  const rotuloPagos = per.dias !== null ? `últimos ${per.dias} dias` : 'todo o período';

  const fmtMesAno = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const corObra = new Map(empreendList.map((e, i) => [e.id, OBRA_COLORS[i % OBRA_COLORS.length]]));
  const obraSel = obraId ? empreendList.find((e) => e.id === obraId) : null;
  const dadosPdf = {
    obraNome: obraSel ? obraSel.nome : null,
    periodoLabel: per.label,
    periodoTexto: fimPeriodoStr
      ? `vencimentos de hoje até ${fimPeriodoStr.split('-').reverse().join('/')}`
      : 'todos os vencimentos a partir de hoje',
    sufixo: per.sufixo,
    rotuloPagos,
    janelaCategorias: `vencimentos de ${fmtMesAno(inicio6m)} a ${fmtMesAno(fim6m)}`,
    kpis: {
      empreendAtivos,
      aReceber: aReceber30,
      aPagar: aPagar30,
      saldoPrevisto: saldo30,
      totalRecebido,
      totalPago,
      saldoCaixa,
      saldoTotalPrevisto,
      atrasadoCR,
      atrasadoCP,
    },
    fluxo,
    pagoPorForma,
    recebidoPorForma,
    obras: obras.map((o) => ({ nome: o.nome, valor: o.valor, cor: corObra.get(o.id) ?? OBRA_COLORS[0] })),
    categorias: categorias.map((c, i) => ({
      nome: c.nome.replaceAll('_', ' '),
      valor: c.valor,
      cor: CAT_COLORS[i % CAT_COLORS.length],
    })),
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Aplica o modo oculto antes da primeira pintura, evitando piscar os valores */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(localStorage.getItem('${VALORES_OCULTOS_KEY}')==='1')document.documentElement.classList.add('valores-ocultos')}catch(e){}`,
        }}
      />
      <PageHeader
        title="Dashboard"
        description="Visão geral físico-financeira."
        actions={
          <div className="flex items-center gap-2">
            <DashboardPdfButton dados={dadosPdf} />
            <ToggleValores />
          </div>
        }
      />

      {/* Obra filter */}
      <div className="flex flex-wrap gap-2">
        <Link
          href={hrefDash(null, periodo)}
          className={`${CHIP} ${
            !obraId
              ? 'border-primary text-primary bg-primary/10'
              : 'border-border text-text-dim hover:border-primary/50'
          }`}
        >
          Todas obras
        </Link>
        {empreendList.map((o) => (
          <Link
            key={o.id}
            href={hrefDash(o.id, periodo)}
            className={`${CHIP} ${
              obraId === o.id
                ? 'border-primary text-primary bg-primary/10'
                : 'border-border text-text-dim hover:border-primary/50'
            }`}
          >
            {o.codigo_curto ?? o.nome}
          </Link>
        ))}
      </div>

      {/* Período filter */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs uppercase text-text-dim mr-1">Período</span>
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <Link
            key={p}
            href={hrefDash(obraId, p)}
            className={`${CHIP} ${
              periodo === p
                ? 'border-primary text-primary bg-primary/10'
                : 'border-border text-text-dim hover:border-primary/50'
            }`}
          >
            {PERIODOS[p].label}
          </Link>
        ))}
        <span className="basis-full text-xs text-text-dim sm:ml-1 sm:basis-auto">
          {fimPeriodoStr
            ? `vencimentos de hoje até ${fimPeriodoStr.split('-').reverse().join('/')}`
            : 'todos os vencimentos a partir de hoje'}
        </span>
      </div>

      {/* Row 1: period widgets */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Empreendimentos ativos</div>
          <div className="text-base sm:text-xl md:text-2xl font-semibold tabular-nums break-words text-primary mt-1 valor-sensivel">{empreendAtivos}</div>
          <Link href="/empreendimentos" className="mt-1 inline-flex min-h-[36px] items-center text-xs text-info hover:underline md:min-h-0">
            ver obras →
          </Link>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">A receber ({per.sufixo})</div>
          <div className="text-base sm:text-xl md:text-2xl font-semibold tabular-nums break-words text-success mt-1 valor-sensivel">{fmtBRL(aReceber30)}</div>
          <Link href="/contas-receber" className="mt-1 inline-flex min-h-[36px] items-center text-xs text-info hover:underline md:min-h-0">
            CR →
          </Link>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">A pagar ({per.sufixo})</div>
          <div className="text-base sm:text-xl md:text-2xl font-semibold tabular-nums break-words text-warn mt-1 valor-sensivel">{fmtBRL(aPagar30)}</div>
          <Link href="/contas-pagar" className="mt-1 inline-flex min-h-[36px] items-center text-xs text-info hover:underline md:min-h-0">
            CP →
          </Link>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Saldo previsto ({per.sufixo})</div>
          <div className={`text-base sm:text-xl md:text-2xl font-semibold tabular-nums break-words mt-1 valor-sensivel ${saldo30 >= 0 ? 'text-success' : 'text-danger'}`}>
            {fmtBRL(saldo30)}
          </div>
        </div>
      </div>

      {/* Row 2: Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Total recebido (período total)</div>
          <div className="text-base sm:text-xl font-semibold tabular-nums break-words text-success mt-1 valor-sensivel">{fmtBRL(totalRecebido)}</div>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Total pago (período total)</div>
          <div className="text-base sm:text-xl font-semibold tabular-nums break-words text-warn mt-1 valor-sensivel">{fmtBRL(totalPago)}</div>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Saldo em caixa</div>
          <div className={`text-base sm:text-xl font-semibold tabular-nums break-words mt-1 valor-sensivel ${saldoCaixa >= 0 ? 'text-success' : 'text-danger'}`}>
            {fmtBRL(saldoCaixa)}
          </div>
        </div>
        <div className="card min-w-0 border-primary/40 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">
            Saldo total previsto em caixa
          </div>
          <div
            className={`text-base sm:text-xl font-semibold tabular-nums break-words mt-1 valor-sensivel ${
              saldoTotalPrevisto >= 0 ? 'text-success' : 'text-danger'
            }`}
          >
            {fmtBRL(saldoTotalPrevisto)}
          </div>
          <div className="text-xs text-text-dim mt-1">
            caixa + saldo previsto ({per.sufixo})
          </div>
        </div>
      </div>

      {/* Row 3: Atrasados */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Atrasado a receber</div>
          <div className="text-base sm:text-xl font-semibold tabular-nums break-words text-danger mt-1 valor-sensivel">{fmtBRL(atrasadoCR)}</div>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-[11px] uppercase leading-tight text-text-dim sm:text-xs">Atrasado a pagar</div>
          <div className="text-base sm:text-xl font-semibold tabular-nums break-words text-danger mt-1 valor-sensivel">{fmtBRL(atrasadoCP)}</div>
        </div>
      </div>

      <div className="valor-sensivel min-w-0">
        <DashboardCharts
          fluxo={fluxo}
          categorias={categorias}
          obras={obras}
          pagoPorForma={pagoPorForma}
          recebidoPorForma={recebidoPorForma}
          rotuloPagos={rotuloPagos}
          relFinanceiroHref={relFinanceiroHref}
          empreendimentos={empreendList.map((e) => ({ id: e.id, nome: e.codigo_curto ?? e.nome }))}
        />
      </div>
    </div>
  );
}
