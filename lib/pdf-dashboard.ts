import { FORMA_COR, type FatiaForma } from './financeiro';
import { donutSvg, esc, fmtBRLpdf as fmtBRL, fmtPctPdf as fmtPct } from './pdf';

export type DadosDashboardPdf = {
  obraNome: string | null;
  periodoLabel: string;
  periodoTexto: string;
  sufixo: string;
  rotuloPagos: string;
  janelaCategorias: string;
  geradoEm: string;
  kpis: {
    empreendAtivos: number;
    aReceber: number;
    aPagar: number;
    saldoPrevisto: number;
    totalRecebido: number;
    totalPago: number;
    saldoCaixa: number;
    saldoTotalPrevisto: number;
    atrasadoCR: number;
    atrasadoCP: number;
  };
  fluxo: { mes: string; receber: number; pagar: number }[];
  pagoPorForma: FatiaForma[];
  recebidoPorForma: FatiaForma[];
  obras: { nome: string; valor: number; cor: string }[];
  categorias: { nome: string; valor: number; cor: string }[];
};

const VERDE = '#1a6b3c';
const VERMELHO = '#a31515';
const AMBAR = '#7a5c00';
const corSaldo = (v: number) => (v >= 0 ? VERDE : VERMELHO);

const mesLabel = (yyyymm: string) => {
  const [y, m] = yyyymm.split('-');
  return `${m}/${y.slice(2)}`;
};

const fmtCurto = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (a >= 1000) return `${Math.round(v / 1000)}k`;
  return String(Math.round(v));
};

/** Barras agrupadas (receber × pagar) por mês, em SVG. */
function fluxoSvg(fluxo: DadosDashboardPdf['fluxo']) {
  const W = 680;
  const H = 210;
  const esq = 48;
  const base = H - 26;
  const topo = 12;
  const max = Math.max(1, ...fluxo.flatMap((f) => [f.receber, f.pagar]));
  // Escala "redonda" para as linhas de grade
  const passoBruto = max / 4;
  const mag = 10 ** Math.floor(Math.log10(passoBruto));
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((p) => p >= passoBruto) ?? passoBruto;
  const teto = passo * 4;
  const y = (v: number) => base - (v / teto) * (base - topo);
  const larguraGrupo = (W - esq - 8) / Math.max(fluxo.length, 1);
  const larguraBarra = Math.min(34, larguraGrupo * 0.32);

  const grade = [0, 1, 2, 3, 4]
    .map((i) => {
      const v = passo * i;
      return `<line x1="${esq}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" stroke="${i === 0 ? '#bbb' : '#ece8e0'}" stroke-width="1"/>
      <text x="${esq - 6}" y="${y(v) + 3.5}" font-size="10" fill="#888" text-anchor="end">${fmtCurto(v)}</text>`;
    })
    .join('');
  const barras = fluxo
    .map((f, i) => {
      const cx = esq + larguraGrupo * i + larguraGrupo / 2;
      const r = `<rect x="${cx - larguraBarra - 2}" y="${y(f.receber)}" width="${larguraBarra}" height="${base - y(f.receber)}" fill="#10B981" rx="2"/>`;
      const p = `<rect x="${cx + 2}" y="${y(f.pagar)}" width="${larguraBarra}" height="${base - y(f.pagar)}" fill="#EF4444" rx="2"/>`;
      const t = `<text x="${cx}" y="${base + 16}" font-size="11" fill="#4A4A4A" text-anchor="middle">${mesLabel(f.mes)}</text>`;
      return r + p + t;
    })
    .join('');
  return `<svg width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Arial, sans-serif">${grade}${barras}</svg>`;
}

function blocoRosca(titulo: string, subtitulo: string, fatias: { nome: string; valor: number; cor: string }[]) {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const corpo =
    fatias.length === 0 || total <= 0
      ? '<div class="vazio">Sem dados.</div>'
      : `<div class="rosca">
          ${donutSvg(fatias, 120)}
          <table class="legenda">
            ${fatias
              .map(
                (f) => `<tr>
              <td><div class="leg-nome"><span class="dot" style="background:${f.cor}"></span><span>${esc(f.nome)}</span></div></td>
              <td class="r">${fmtBRL(f.valor)}</td>
              <td class="r pct">${fmtPct(f.valor, total)}</td>
            </tr>`,
              )
              .join('')}
            <tr class="tot"><td>Total</td><td class="r">${fmtBRL(total)}</td><td></td></tr>
          </table>
        </div>`;
  return `<div class="caixa">
    <div class="caixa-titulo">${titulo}${subtitulo ? `<span>${subtitulo}</span>` : ''}</div>
    ${corpo}
  </div>`;
}

const kpi = (label: string, valor: string, cor = '#0A0A0A', nota = '') =>
  `<div class="kpi"><div class="kpi-label">${label}</div><div class="kpi-value" style="color:${cor}">${valor}</div>${nota ? `<div class="kpi-nota">${nota}</div>` : ''}</div>`;

/** HTML do "Painel gerencial" (dashboard) pronto para imprimir/salvar em PDF. */
export function montarHtmlDashboard(d: DadosDashboardPdf) {
  const k = d.kpis;
  const obraLabel = d.obraNome ?? 'Todas as obras';
  const fmtFormas = (f: FatiaForma[]) => f.map((x) => ({ nome: x.nome, valor: x.valor, cor: FORMA_COR[x.forma] }));
  const maxObra = Math.max(1, ...d.obras.map((o) => o.valor));
  const totalObras = d.obras.reduce((s, o) => s + o.valor, 0);

  const fluxoLinhas = d.fluxo
    .map((f, i) => {
      const saldo = f.receber - f.pagar;
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#f9f7f3'}">
        <td>${mesLabel(f.mes)}</td>
        <td class="r" style="color:${VERDE}">${fmtBRL(f.receber)}</td>
        <td class="r" style="color:${VERMELHO}">${fmtBRL(f.pagar)}</td>
        <td class="r b" style="color:${corSaldo(saldo)}">${fmtBRL(saldo)}</td>
      </tr>`;
    })
    .join('');
  const somaRec = d.fluxo.reduce((s, f) => s + f.receber, 0);
  const somaPag = d.fluxo.reduce((s, f) => s + f.pagar, 0);

  const barrasObras =
    d.obras.length === 0
      ? '<div class="vazio">Sem dados.</div>'
      : d.obras
          .map(
            (o) => `<div class="hbar">
        <div class="hbar-nome">${esc(o.nome)}</div>
        <div class="hbar-trilho"><div style="width:${((o.valor / maxObra) * 100).toFixed(1)}%;background:${o.cor}"></div></div>
        <div class="hbar-valor">${fmtBRL(o.valor)} <span>${fmtPct(o.valor, totalObras)}</span></div>
      </div>`,
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Painel Gerencial — ${esc(obraLabel)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  @page { size: A4; margin: 10mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #1a1a1a; background: #fff; }
  .header { background: #0A0A0A; color: #F5F1E8; padding: 24px 32px 18px; display: flex; align-items: center; justify-content: space-between; }
  .header-left { display: flex; align-items: center; gap: 16px; }
  .logo-mark { width: 44px; height: 44px; }
  .brand-name { font-family: Georgia, 'Times New Roman', serif; font-size: 22px; letter-spacing: 6px; color: #B8923A; text-transform: uppercase; line-height: 1; }
  .brand-sub { font-size: 9px; letter-spacing: 4px; color: #888; text-transform: uppercase; margin-top: 3px; }
  .header-right { text-align: right; font-size: 11px; color: #aaa; line-height: 1.6; }
  .gold-rule { height: 2px; background: linear-gradient(90deg, #B8923A 0%, #E8C97A 50%, #B8923A 100%); }
  .report-meta { padding: 16px 32px; background: #F5F1E8; border-bottom: 1px solid #e0d8cc; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .report-title { font-family: Georgia, serif; font-size: 17px; color: #0A0A0A; }
  .report-obra { font-size: 11px; color: #B8923A; font-weight: 600; margin-top: 2px; }
  .report-period { font-size: 11px; color: #4A4A4A; text-align: right; line-height: 1.5; }
  .content { padding: 8px 32px 16px; }
  .section { page-break-inside: avoid; break-inside: avoid; }
  .section-title { font-family: Georgia, serif; font-size: 13px; color: #0A0A0A; text-transform: uppercase; letter-spacing: 2px; margin: 22px 0 10px; padding-bottom: 6px; border-bottom: 1.5px solid #B8923A; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 8px; }
  .kpis.dois { grid-template-columns: repeat(2, 1fr); }
  .kpi { background: #F5F1E8; border: 1px solid #e0d8cc; border-radius: 4px; padding: 10px 12px; }
  .kpi.destaque { border-color: #B8923A; }
  .kpi-label { font-size: 9.5px; color: #777; text-transform: uppercase; letter-spacing: .4px; line-height: 1.3; }
  .kpi-value { font-family: Georgia, serif; font-size: 16px; font-weight: 700; margin-top: 4px; white-space: nowrap; }
  .kpi-nota { font-size: 9.5px; color: #888; margin-top: 2px; }
  .grupo { font-size: 10px; font-weight: 600; color: #4A4A4A; text-transform: uppercase; letter-spacing: 1px; margin: 12px 0 6px; }
  .grid2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
  .caixa { min-width: 0; border: 1px solid #e0d8cc; border-radius: 4px; padding: 12px 14px; page-break-inside: avoid; break-inside: avoid; }
  .caixa-titulo { font-size: 11px; font-weight: 600; color: #0A0A0A; text-transform: uppercase; letter-spacing: .8px; margin-bottom: 10px; }
  .caixa-titulo span { display: block; font-size: 9.5px; font-weight: normal; color: #888; text-transform: none; letter-spacing: 0; margin-top: 2px; }
  .rosca { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .leg-nome { display: flex; align-items: baseline; gap: 6px; }
  .leg-nome .dot { flex-shrink: 0; margin-right: 0; }
  .rosca svg { flex-shrink: 0; }
  .legenda { width: 100%; min-width: 0; border-collapse: collapse; }
  .legenda td { padding: 3px 4px; font-size: 10.5px; border-bottom: 1px solid #f0ece4; }
  .legenda tr.tot td { font-weight: 700; border-bottom: none; border-top: 1.5px solid #B8923A; padding-top: 5px; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  .vazio { color: #888; font-style: italic; padding: 24px 0; text-align: center; }
  table.dados { width: 100%; border-collapse: collapse; margin-top: 6px; }
  table.dados thead tr { background: #0A0A0A; }
  table.dados th { padding: 7px 10px; text-align: left; font-size: 10px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: #F5F1E8; }
  table.dados th.r { text-align: right; }
  table.dados td { padding: 5px 10px; border-bottom: 1px solid #ece8e0; }
  table.dados tr.tot td { font-weight: 700; border-top: 1.5px solid #B8923A; border-bottom: none; background: #F5F1E8; }
  td.r { text-align: right; white-space: nowrap; }
  td.b { font-weight: 600; }
  td.pct { color: #888; }
  .leg-fluxo { display: flex; gap: 16px; font-size: 10.5px; color: #4A4A4A; margin-bottom: 2px; }
  .hbar { display: grid; grid-template-columns: 130px 1fr 170px; align-items: center; gap: 10px; padding: 5px 0; border-bottom: 1px solid #f0ece4; }
  .hbar-nome { font-weight: 600; font-size: 11px; }
  .hbar-trilho { background: #f0ece4; border-radius: 3px; height: 12px; }
  .hbar-trilho div { height: 12px; border-radius: 3px; }
  .hbar-valor { text-align: right; font-size: 11px; white-space: nowrap; }
  .hbar-valor span { color: #888; margin-left: 4px; }
  .notas { border: 1px solid #e0d8cc; border-radius: 4px; padding: 6px 14px 14px; }
  .notas div { border-bottom: 1px solid #e0d8cc; height: 28px; }
  .nota-rodape { font-size: 9.5px; color: #888; margin-top: 6px; line-height: 1.5; }
  .footer { margin-top: 24px; padding: 14px 32px; border-top: 1px solid #e0d8cc; display: flex; justify-content: space-between; align-items: center; }
  .footer-brand { font-family: Georgia, serif; font-size: 10px; letter-spacing: 3px; color: #B8923A; text-transform: uppercase; }
  .footer-meta { font-size: 10px; color: #aaa; text-align: right; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
__MOBILE_BAR__
<div class="header">
  <div class="header-left">
    <svg class="logo-mark" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M28 6 L50 50 H6 Z" fill="none" stroke="#B8923A" stroke-width="2.5" stroke-linejoin="round"/>
      <line x1="16.5" y1="37" x2="39.5" y2="37" stroke="#B8923A" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
    <div>
      <div class="brand-name">Altor</div>
      <div class="brand-sub">Construtora e Incorporadora</div>
    </div>
  </div>
  <div class="header-right">
    <div>Painel Gerencial</div>
    <div>${esc(d.geradoEm)}</div>
  </div>
</div>
<div class="gold-rule"></div>

<div class="report-meta">
  <div>
    <div class="report-title">Visão geral físico-financeira</div>
    <div class="report-obra">${esc(obraLabel)}</div>
  </div>
  <div class="report-period">Período: <strong>${esc(d.periodoLabel)}</strong><br>${esc(d.periodoTexto)}</div>
</div>

<div class="content">
  <div class="section">
    <div class="section-title">Indicadores</div>
    <div class="grupo">Próximos vencimentos (${esc(d.sufixo)})</div>
    <div class="kpis">
      ${kpi('Empreendimentos ativos', String(k.empreendAtivos), '#B8923A')}
      ${kpi(`A receber (${esc(d.sufixo)})`, fmtBRL(k.aReceber), VERDE)}
      ${kpi(`A pagar (${esc(d.sufixo)})`, fmtBRL(k.aPagar), AMBAR)}
      ${kpi(`Saldo previsto (${esc(d.sufixo)})`, fmtBRL(k.saldoPrevisto), corSaldo(k.saldoPrevisto))}
    </div>
    <div class="grupo">Caixa (desde o início)</div>
    <div class="kpis">
      ${kpi('Total recebido', fmtBRL(k.totalRecebido), VERDE)}
      ${kpi('Total pago', fmtBRL(k.totalPago), AMBAR)}
      ${kpi('Saldo em caixa', fmtBRL(k.saldoCaixa), corSaldo(k.saldoCaixa))}
      <div class="kpi destaque"><div class="kpi-label">Saldo total previsto em caixa</div><div class="kpi-value" style="color:${corSaldo(k.saldoTotalPrevisto)}">${fmtBRL(k.saldoTotalPrevisto)}</div><div class="kpi-nota">caixa + saldo previsto (${esc(d.sufixo)})</div></div>
    </div>
    <div class="grupo">Em atraso</div>
    <div class="kpis dois">
      ${kpi('Atrasado a receber', fmtBRL(k.atrasadoCR), VERMELHO)}
      ${kpi('Atrasado a pagar', fmtBRL(k.atrasadoCP), VERMELHO)}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Fluxo previsto — 6 meses</div>
    <div class="leg-fluxo"><span><span class="dot" style="background:#10B981"></span>A receber</span><span><span class="dot" style="background:#EF4444"></span>A pagar</span><span style="color:#888">por mês de vencimento</span></div>
    ${fluxoSvg(d.fluxo)}
    <table class="dados">
      <thead><tr><th>Mês</th><th class="r">A receber</th><th class="r">A pagar</th><th class="r">Saldo</th></tr></thead>
      <tbody>
        ${fluxoLinhas}
        <tr class="tot"><td>Total</td><td class="r" style="color:${VERDE}">${fmtBRL(somaRec)}</td><td class="r" style="color:${VERMELHO}">${fmtBRL(somaPag)}</td><td class="r" style="color:${corSaldo(somaRec - somaPag)}">${fmtBRL(somaRec - somaPag)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Formas de pagamento</div>
    <div class="grid2">
      ${blocoRosca('Pago por forma de pagamento', esc(d.rotuloPagos), fmtFormas(d.pagoPorForma))}
      ${blocoRosca('Recebido por forma de pagamento', esc(d.rotuloPagos), fmtFormas(d.recebidoPorForma))}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Gastos</div>
    <div class="grid2">
      ${blocoRosca('Gasto por obra', 'todas as contas a pagar lançadas', d.obras)}
      ${blocoRosca('Despesas por categoria', esc(d.janelaCategorias), d.categorias)}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Gasto total por empreendimento</div>
    ${barrasObras}
  </div>

  <div class="section">
    <div class="section-title">Pontos para discussão</div>
    <div class="notas">${'<div></div>'.repeat(8)}</div>
    <div class="nota-rodape">Valores do sistema Altor na data de geração. "A receber/A pagar" consideram o saldo em aberto das contas com vencimento no período; o caixa considera tudo que já foi pago e recebido.</div>
  </div>
</div>

<div class="footer">
  <div class="footer-brand">Altor — Construtora e Incorporadora</div>
  <div class="footer-meta">Documento gerado em ${esc(d.geradoEm)}<br>Uso interno — confidencial</div>
</div>
</body>
</html>`;
}
