'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PizzaFormas } from '@/components/charts/PizzaFormas';
import {
  FORMA_COR,
  FORMA_LABEL,
  FORMAS_TODAS,
  agruparPorForma,
  formaKey,
  type FatiaForma,
  type FormaKey,
} from '@/lib/financeiro';
import type { TipoRelatorio } from '@/lib/periodo-relatorio';

export type Movimento = 'SAIDAS' | 'ENTRADAS' | 'TODOS';

export type LancamentoPago = {
  id: string;
  tipo: 'SAIDA' | 'ENTRADA';
  data: string;
  descricao: string;
  complemento: string | null;
  parte: string | null;
  categoria: string | null;
  obraId: string | null;
  obra: string | null;
  forma: string | null;
  valor: number;
  status: string;
};

const TIPO_OPCOES: { value: TipoRelatorio; label: string }[] = [
  { value: 'SEMANAL', label: 'Últimos 7 dias' },
  { value: 'QUINZENAL', label: 'Últimos 15 dias' },
  { value: 'MENSAL', label: 'Últimos 30 dias' },
  { value: 'PERSONALIZADO', label: 'Escolher período' },
  { value: 'TOTAL', label: 'Todo o período' },
];

const MOV_OPCOES: { value: Movimento; label: string }[] = [
  { value: 'TODOS', label: 'Pagamentos e recebimentos' },
  { value: 'SAIDAS', label: 'Só pagamentos (saídas)' },
  { value: 'ENTRADAS', label: 'Só recebimentos (entradas)' },
];

function fmtBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

const fmtPct = (v: number, total: number) =>
  `${total > 0 ? ((v / total) * 100).toFixed(1).replace('.', ',') : '0,0'}%`;

function esc(v: string | null | undefined) {
  return (v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function ehCelularOuTablet() {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod|Android/i.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

function primeiroDiaMes(iso: string, deslocamento = 0) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + deslocamento, 1)).toISOString().slice(0, 10);
}

function ultimoDiaMes(iso: string, deslocamento = 0) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m + deslocamento, 0)).toISOString().slice(0, 10);
}

/** Pizza em SVG puro para o PDF (o Recharts não entra no HTML impresso). */
function pizzaSvg(fatias: FatiaForma[], tamanho = 170) {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  const r = tamanho / 2;
  const ri = r * 0.5;
  if (total <= 0) return '';
  if (fatias.length === 1) {
    const cor = FORMA_COR[fatias[0].forma];
    return `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 ${tamanho} ${tamanho}"><circle cx="${r}" cy="${r}" r="${(r + ri) / 2}" fill="none" stroke="${cor}" stroke-width="${r - ri}"/></svg>`;
  }
  let ang = -Math.PI / 2;
  const ponto = (raio: number, a: number) => `${(r + raio * Math.cos(a)).toFixed(2)} ${(r + raio * Math.sin(a)).toFixed(2)}`;
  const paths = fatias.map((f) => {
    const delta = (f.valor / total) * Math.PI * 2;
    const a0 = ang;
    const a1 = ang + delta;
    ang = a1;
    const grande = delta > Math.PI ? 1 : 0;
    return `<path d="M ${ponto(r, a0)} A ${r} ${r} 0 ${grande} 1 ${ponto(r, a1)} L ${ponto(ri, a1)} A ${ri} ${ri} 0 ${grande} 0 ${ponto(ri, a0)} Z" fill="${FORMA_COR[f.forma]}" stroke="#fff" stroke-width="1.5"/>`;
  });
  return `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 ${tamanho} ${tamanho}">${paths.join('')}</svg>`;
}

export function FinanceiroClient({
  empreendimentos,
  obraAtual,
  tipoAtual,
  movimento,
  formaAtual,
  periodoInicio,
  periodoFim,
  hoje,
  obraNome,
  lancamentos,
}: {
  empreendimentos: { id: string; nome: string; codigo_curto: string | null }[];
  obraAtual: string;
  tipoAtual: TipoRelatorio;
  movimento: Movimento;
  formaAtual: FormaKey | '';
  periodoInicio: string | null;
  periodoFim: string | null;
  hoje: string;
  obraNome: string | null;
  lancamentos: LancamentoPago[];
}) {
  const router = useRouter();
  const total = tipoAtual === 'TOTAL';
  const [de, setDe] = useState(
    tipoAtual === 'PERSONALIZADO' && periodoInicio ? periodoInicio : primeiroDiaMes(hoje),
  );
  const [ate, setAte] = useState(tipoAtual === 'PERSONALIZADO' && periodoFim ? periodoFim : hoje);

  type Filtros = { tipo: TipoRelatorio; obra: string; mov: Movimento; forma: FormaKey | '' };
  const atuais: Filtros = { tipo: tipoAtual, obra: obraAtual, mov: movimento, forma: formaAtual };
  const ir = (muda: Partial<Filtros>, periodo?: { de: string; ate: string }) => {
    const f = { ...atuais, ...muda };
    const params = new URLSearchParams({ tipo: f.tipo });
    if (f.obra) params.set('obra', f.obra);
    if (f.mov !== 'TODOS') params.set('mov', f.mov);
    if (f.forma) params.set('forma', f.forma);
    if (f.tipo === 'PERSONALIZADO') {
      const p = periodo ?? { de, ate };
      params.set('de', p.de);
      params.set('ate', p.ate);
    }
    router.push(`/relatorios/financeiro?${params.toString()}`);
  };
  const aplicarPeriodo = (p: { de: string; ate: string }) => {
    setDe(p.de);
    setAte(p.ate);
    ir({ tipo: 'PERSONALIZADO' }, p);
  };

  const saidas = lancamentos.filter((l) => l.tipo === 'SAIDA');
  const entradas = lancamentos.filter((l) => l.tipo === 'ENTRADA');
  const totalSaidas = saidas.reduce((s, l) => s + l.valor, 0);
  const totalEntradas = entradas.reduce((s, l) => s + l.valor, 0);
  const saldo = totalEntradas - totalSaidas;
  const formasSaidas = agruparPorForma(saidas.map((l) => ({ forma: l.forma, valor_pago: l.valor })));
  const formasEntradas = agruparPorForma(entradas.map((l) => ({ forma: l.forma, valor_pago: l.valor })));
  const mostraSaidas = movimento !== 'ENTRADAS';
  const mostraEntradas = movimento !== 'SAIDAS';

  // Resumo por forma, juntando saídas e entradas numa linha por forma
  const resumo = FORMAS_TODAS.map((k) => {
    const s = formasSaidas.find((f) => f.forma === k);
    const e = formasEntradas.find((f) => f.forma === k);
    return {
      forma: k,
      saiQtd: s?.qtd ?? 0,
      saiValor: s?.valor ?? 0,
      entQtd: e?.qtd ?? 0,
      entValor: e?.valor ?? 0,
    };
  })
    .filter((r) => r.saiQtd + r.entQtd > 0)
    .sort((a, b) => b.saiValor + b.entValor - (a.saiValor + a.entValor));

  // Saídas por obra × forma (só quando estão todas as obras)
  const formasNaMatriz = formasSaidas.map((f) => f.forma);
  const matrizObras = !obraAtual
    ? Object.values(
        saidas.reduce<Record<string, { id: string; obra: string; total: number; porForma: Partial<Record<FormaKey, number>> }>>(
          (acc, l) => {
            const k = l.obraId ?? '__sem__';
            acc[k] ??= { id: k, obra: l.obra ?? 'Sem obra', total: 0, porForma: {} };
            const fk = formaKey(l.forma);
            acc[k].porForma[fk] = (acc[k].porForma[fk] ?? 0) + l.valor;
            acc[k].total += l.valor;
            return acc;
          },
          {},
        ),
      ).sort((a, b) => b.total - a.total)
    : [];

  const textoPeriodo = total
    ? periodoInicio && periodoFim
      ? `Todo o período: ${fmtDate(periodoInicio)} a ${fmtDate(periodoFim)}`
      : 'Todo o período'
    : `Período: ${fmtDate(periodoInicio)} a ${fmtDate(periodoFim)}`;
  const filtrosTexto = [
    obraNome ?? 'Todas as obras',
    MOV_OPCOES.find((m) => m.value === movimento)?.label,
    formaAtual ? `Forma: ${FORMA_LABEL[formaAtual]}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const exportarCSV = () => {
    const cab = ['Data pagamento', 'Tipo', 'Descrição', 'Documento/Parcela', 'Fornecedor/Cliente', 'Obra', 'Categoria', 'Forma', 'Valor pago', 'Status'];
    const q = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const linhas = lancamentos.map((l) =>
      [
        fmtDate(l.data),
        l.tipo === 'SAIDA' ? 'Pagamento' : 'Recebimento',
        l.descricao,
        l.complemento ?? '',
        l.parte ?? '',
        l.obra ?? '',
        l.categoria?.replaceAll('_', ' ') ?? '',
        FORMA_LABEL[formaKey(l.forma)],
        l.valor.toFixed(2).replace('.', ','),
        l.status,
      ]
        .map((c) => q(String(c)))
        .join(';'),
    );
    const blob = new Blob(['﻿' + [cab.map(q).join(';'), ...linhas].join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeiro_${periodoInicio ?? 'inicio'}_${periodoFim ?? hoje}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGerarPDF = () => {
    const geradoEm = new Date().toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' });
    const zebra = (i: number) => (i % 2 === 0 ? '#ffffff' : '#f9f7f3');

    const blocoPizza = (titulo: string, fatias: FatiaForma[], totalBloco: number, cor: string) => `
      <div class="pie-box">
        <div class="sub-title" style="margin-top:0">${titulo}</div>
        ${fatias.length === 0
          ? '<div style="color:#888;font-style:italic;padding:24px 0">Nenhum lançamento.</div>'
          : `<div style="display:flex;align-items:center;gap:18px">
          ${pizzaSvg(fatias)}
          <table class="legend">
            ${fatias.map((f) => `<tr>
              <td><span class="dot" style="background:${FORMA_COR[f.forma]}"></span>${esc(f.nome)}</td>
              <td class="r">${fmtBRL(f.valor)}</td>
              <td class="r pct">${fmtPct(f.valor, totalBloco)}</td>
            </tr>`).join('')}
            <tr class="tot"><td>Total</td><td class="r" style="color:${cor}">${fmtBRL(totalBloco)}</td><td></td></tr>
          </table>
        </div>`}
      </div>`;

    const pizzasHtml = `<div class="pies">
      ${mostraSaidas ? blocoPizza('Pagamentos por forma', formasSaidas, totalSaidas, '#a31515') : ''}
      ${mostraEntradas ? blocoPizza('Recebimentos por forma', formasEntradas, totalEntradas, '#1a6b3c') : ''}
    </div>`;

    const resumoHtml = `
  <div class="section-title">Resumo por forma de pagamento</div>
  <table>
    <thead><tr>
      <th>Forma</th>
      ${mostraSaidas ? '<th class="right">Pagamentos</th><th class="right">Valor pago</th><th class="right">%</th>' : ''}
      ${mostraEntradas ? '<th class="right">Recebimentos</th><th class="right">Valor recebido</th><th class="right">%</th>' : ''}
    </tr></thead>
    <tbody>
      ${resumo.length === 0 ? '<tr><td colspan="7" style="text-align:center;padding:12px;color:#888;font-style:italic">Nenhum lançamento no período</td></tr>' : resumo.map((r, i) => `<tr style="background:${zebra(i)}">
        <td style="padding:6px 10px"><span class="dot" style="background:${FORMA_COR[r.forma]}"></span>${FORMA_LABEL[r.forma]}</td>
        ${mostraSaidas ? `<td class="r">${r.saiQtd}</td><td class="r b" style="color:#a31515">${fmtBRL(r.saiValor)}</td><td class="r pct">${fmtPct(r.saiValor, totalSaidas)}</td>` : ''}
        ${mostraEntradas ? `<td class="r">${r.entQtd}</td><td class="r b" style="color:#1a6b3c">${fmtBRL(r.entValor)}</td><td class="r pct">${fmtPct(r.entValor, totalEntradas)}</td>` : ''}
      </tr>`).join('')}
    </tbody>
  </table>`;

    const matrizHtml = matrizObras.length < 2 || !mostraSaidas ? '' : `
  <div class="section-title">Pagamentos por obra e forma</div>
  <table>
    <thead><tr>
      <th>Obra</th>
      ${formasNaMatriz.map((f) => `<th class="right">${FORMA_LABEL[f]}</th>`).join('')}
      <th class="right">Total</th>
    </tr></thead>
    <tbody>
      ${matrizObras.map((o, i) => `<tr style="background:${zebra(i)}">
        <td style="padding:6px 10px;font-weight:600">${esc(o.obra)}</td>
        ${formasNaMatriz.map((f) => `<td class="r">${o.porForma[f] ? fmtBRL(o.porForma[f] ?? 0) : '—'}</td>`).join('')}
        <td class="r b">${fmtBRL(o.total)}</td>
      </tr>`).join('')}
    </tbody>
  </table>`;

    const linhasHtml = lancamentos.length === 0
      ? '<tr><td colspan="6" style="text-align:center;padding:12px;color:#888;font-style:italic">Nenhum lançamento no período</td></tr>'
      : lancamentos.map((l, i) => `<tr style="background:${zebra(i)}">
        <td style="padding:6px 10px;white-space:nowrap">${fmtDate(l.data)}</td>
        <td style="padding:6px 10px">${esc(l.descricao)}${l.complemento ? ` <span style="color:#888;font-size:11px">(${esc(l.complemento)})</span>` : ''}${l.parte ? `<div style="font-size:10px;color:#888">${esc(l.parte)}</div>` : ''}</td>
        <td style="padding:6px 10px;font-size:11px;color:#555">${esc(l.obra ?? '—')}</td>
        <td style="padding:6px 10px;white-space:nowrap"><span class="dot" style="background:${FORMA_COR[formaKey(l.forma)]}"></span>${FORMA_LABEL[formaKey(l.forma)]}</td>
        <td style="padding:6px 10px;font-size:11px">${l.tipo === 'SAIDA' ? 'Pagamento' : 'Recebimento'}${l.status === 'PARCIAL' ? ' <span style="color:#7a5c00">(parcial)</span>' : ''}</td>
        <td class="r b" style="color:${l.tipo === 'SAIDA' ? '#a31515' : '#1a6b3c'}">${l.tipo === 'SAIDA' ? '−' : '+'} ${fmtBRL(l.valor)}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Relatório Financeiro — ${esc(obraNome ?? 'Todas as obras')}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #1a1a1a; background: #fff; }
  .header { background: #0A0A0A; color: #F5F1E8; padding: 28px 36px 20px; display: flex; align-items: center; justify-content: space-between; }
  .header-left { display: flex; align-items: center; gap: 16px; }
  .logo-mark { width: 44px; height: 44px; }
  .brand-name { font-family: Georgia, 'Times New Roman', serif; font-size: 22px; letter-spacing: 6px; color: #B8923A; text-transform: uppercase; line-height: 1; }
  .brand-sub { font-size: 9px; letter-spacing: 4px; color: #888; text-transform: uppercase; margin-top: 3px; }
  .header-right { text-align: right; font-size: 11px; color: #aaa; line-height: 1.6; }
  .gold-rule { height: 2px; background: linear-gradient(90deg, #B8923A 0%, #E8C97A 50%, #B8923A 100%); }
  .report-meta { padding: 18px 36px; background: #F5F1E8; border-bottom: 1px solid #e0d8cc; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .report-title { font-family: Georgia, serif; font-size: 16px; color: #0A0A0A; }
  .report-period { font-size: 11px; color: #4A4A4A; text-align: right; }
  .report-obra { font-size: 11px; color: #B8923A; font-weight: 600; margin-top: 2px; }
  .content { padding: 24px 36px; }
  .section-title { font-family: Georgia, serif; font-size: 13px; color: #0A0A0A; text-transform: uppercase; letter-spacing: 2px; margin: 26px 0 8px; padding-bottom: 6px; border-bottom: 1.5px solid #B8923A; }
  .sub-title { font-size: 11px; font-weight: 600; color: #4A4A4A; text-transform: uppercase; letter-spacing: 1px; margin: 18px 0 8px; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid #e0d8cc; border-radius: 4px; overflow: hidden; }
  .kpi { padding: 14px 18px; background: #F5F1E8; }
  .kpi + .kpi { border-left: 1px solid #e0d8cc; }
  .kpi-label { font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: .5px; }
  .kpi-value { font-family: Georgia, serif; font-size: 18px; font-weight: 700; margin-top: 4px; }
  .pies { display: flex; gap: 24px; flex-wrap: wrap; margin-top: 8px; page-break-inside: avoid; }
  .pie-box { flex: 1; min-width: 300px; }
  .legend { width: auto; flex: 1; }
  .legend td { padding: 3px 6px; font-size: 11px; border-bottom: 1px solid #f0ece4; }
  .legend tr.tot td { font-weight: 700; border-bottom: none; border-top: 1.5px solid #B8923A; padding-top: 5px; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  thead { display: table-header-group; }
  thead tr { background: #0A0A0A; }
  thead th { padding: 8px 10px; text-align: left; font-size: 10px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: #F5F1E8; }
  thead th.right { text-align: right; }
  tbody tr { border-bottom: 1px solid #ece8e0; page-break-inside: avoid; }
  td.r { padding: 6px 10px; text-align: right; white-space: nowrap; }
  td.b { font-weight: 600; }
  td.pct { color: #888; font-size: 11px; }
  .table-count { font-size: 10px; color: #888; text-align: right; margin-bottom: 4px; }
  .footer { margin-top: 32px; padding: 16px 36px; border-top: 1px solid #e0d8cc; display: flex; justify-content: space-between; align-items: center; }
  .footer-brand { font-family: Georgia, serif; font-size: 10px; letter-spacing: 3px; color: #B8923A; text-transform: uppercase; }
  .footer-meta { font-size: 10px; color: #aaa; text-align: right; }
  .mobile-bar { position: sticky; top: 0; z-index: 10; display: flex; gap: 16px; padding: 20px 36px; background: #F5F1E8; border-bottom: 1px solid #e0d8cc; }
  .mobile-bar button { flex: 1; font: 600 40px Arial, sans-serif; padding: 28px 16px; border-radius: 10px; border: 2px solid #B8923A; background: #fff; color: #0A0A0A; }
  .mobile-bar button.primary { background: #B8923A; }
  @media print {
    .mobile-bar { display: none !important; }
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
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
    <div>Relatório Financeiro</div>
    <div>${geradoEm}</div>
  </div>
</div>
<div class="gold-rule"></div>

<div class="report-meta">
  <div>
    <div class="report-title">Pagamentos e recebimentos por forma</div>
    <div class="report-obra">${esc(filtrosTexto)}</div>
  </div>
  <div class="report-period">${textoPeriodo}<br><span style="color:#888">pela data de pagamento</span></div>
</div>

<div class="content">
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Total pago (saídas)</div><div class="kpi-value" style="color:#a31515">${mostraSaidas ? fmtBRL(totalSaidas) : '—'}</div></div>
    <div class="kpi"><div class="kpi-label">Total recebido (entradas)</div><div class="kpi-value" style="color:#1a6b3c">${mostraEntradas ? fmtBRL(totalEntradas) : '—'}</div></div>
    <div class="kpi"><div class="kpi-label">Saldo do período</div><div class="kpi-value" style="color:${saldo >= 0 ? '#1a6b3c' : '#a31515'}">${movimento === 'TODOS' ? fmtBRL(saldo) : '—'}</div></div>
  </div>

  ${pizzasHtml}
  ${resumoHtml}
  ${matrizHtml}

  <div class="section-title">Lançamentos pagos</div>
  <div class="table-count">${lancamentos.length} lançamento(s)</div>
  <table>
    <thead><tr>
      <th>Data</th><th>Descrição</th><th>Obra</th><th>Forma</th><th>Tipo</th><th class="right">Valor</th>
    </tr></thead>
    <tbody>${linhasHtml}</tbody>
  </table>
</div>

<div class="footer">
  <div class="footer-brand">Altor — Construtora e Incorporadora</div>
  <div class="footer-meta">Documento gerado em ${geradoEm}<br>Uso interno — confidencial</div>
</div>
</body>
</html>`;

    if (ehCelularOuTablet()) {
      const barra = `<div class="mobile-bar">
  <button type="button" onclick="window.close()">Fechar</button>
  <button type="button" class="primary" onclick="window.print()">Imprimir / Salvar PDF</button>
</div>
<script>(function(){var ok=false;function p(){if(ok)return;ok=true;setTimeout(function(){window.print()},400)}window.addEventListener('load',p);setTimeout(p,1500)})()</script>`;
      const w = window.open('', '_blank');
      if (w) {
        w.document.open();
        w.document.write(html.replace('__MOBILE_BAR__', barra));
        w.document.close();
        return;
      }
    }

    const existing = document.getElementById('__pdf_iframe__');
    if (existing) existing.remove();
    const iframe = document.createElement('iframe');
    iframe.id = '__pdf_iframe__';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;top:0;left:-10000px;width:900px;height:1200px;border:0;';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(html.replace('__MOBILE_BAR__', ''));
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 400);
  };

  const periodoInvalido = !de || !ate || de > ate;

  return (
    <div className="min-w-0 space-y-4 max-w-5xl">
      <div className="card space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">Empreendimento</label>
            <select className="input" value={obraAtual} onChange={(e) => ir({ obra: e.target.value })}>
              <option value="">Todos</option>
              {empreendimentos.map((e) => (
                <option key={e.id} value={e.id}>{e.nome}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Período (data do pagamento)</label>
            <select
              className="input"
              value={tipoAtual}
              onChange={(e) => ir({ tipo: e.target.value as TipoRelatorio })}
            >
              {TIPO_OPCOES.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Movimento</label>
            <select className="input" value={movimento} onChange={(e) => ir({ mov: e.target.value as Movimento })}>
              {MOV_OPCOES.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Forma de pagamento</label>
            <select
              className="input"
              value={formaAtual}
              onChange={(e) => ir({ forma: e.target.value as FormaKey | '' })}
            >
              <option value="">Todas</option>
              {FORMAS_TODAS.map((f) => (
                <option key={f} value={f}>{FORMA_LABEL[f]}</option>
              ))}
            </select>
          </div>
        </div>

        {tipoAtual === 'PERSONALIZADO' && (
          <div className="space-y-3 border-t border-border pt-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label className="label">De</label>
                <input type="date" className="input" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} />
              </div>
              <div>
                <label className="label">Até</label>
                <input type="date" className="input" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn-primary col-span-2 sm:col-span-1"
                disabled={periodoInvalido}
                onClick={() => aplicarPeriodo({ de, ate })}
              >
                Aplicar período
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                { label: 'Mês atual', de: primeiroDiaMes(hoje), ate: hoje },
                { label: 'Mês anterior', de: primeiroDiaMes(hoje, -1), ate: ultimoDiaMes(hoje, -1) },
                { label: 'Últimos 3 meses', de: primeiroDiaMes(hoje, -2), ate: hoje },
                { label: 'Ano atual', de: `${hoje.slice(0, 4)}-01-01`, ate: hoje },
              ].map((atalho) => (
                <button
                  key={atalho.label}
                  type="button"
                  className="rounded border border-border px-3 py-1.5 text-text-dim hover:border-primary/50 hover:text-primary"
                  onClick={() => aplicarPeriodo({ de: atalho.de, ate: atalho.ate })}
                >
                  {atalho.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-text-dim">
            {total ? (
              <>
                Todo o período
                {periodoInicio && periodoFim && (
                  <>: <strong className="text-text">{fmtDate(periodoInicio)}</strong> a <strong className="text-text">{fmtDate(periodoFim)}</strong></>
                )}
              </>
            ) : (
              <>
                Pagos de <strong className="text-text">{fmtDate(periodoInicio)}</strong> a{' '}
                <strong className="text-text">{fmtDate(periodoFim)}</strong>
              </>
            )}
            {obraNome && <> · Obra: <strong className="text-text">{obraNome}</strong></>}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded border border-border px-4 py-2 text-sm text-text hover:border-primary/50 hover:text-primary disabled:opacity-50"
              onClick={exportarCSV}
              disabled={lancamentos.length === 0}
            >
              Exportar Excel (CSV)
            </button>
            <button type="button" className="btn-primary" onClick={handleGerarPDF}>
              Gerar PDF / Imprimir
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-xs uppercase text-text-dim">Total pago</div>
          <div className="mt-1 break-words text-base font-semibold tabular-nums text-warn sm:text-lg">
            {mostraSaidas ? fmtBRL(totalSaidas) : '—'}
          </div>
          <div className="text-xs text-text-dim">{saidas.length} pagamento(s)</div>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-xs uppercase text-text-dim">Total recebido</div>
          <div className="mt-1 break-words text-base font-semibold tabular-nums text-success sm:text-lg">
            {mostraEntradas ? fmtBRL(totalEntradas) : '—'}
          </div>
          <div className="text-xs text-text-dim">{entradas.length} recebimento(s)</div>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-xs uppercase text-text-dim">Saldo do período</div>
          <div
            className={`mt-1 break-words text-base font-semibold tabular-nums sm:text-lg ${
              movimento !== 'TODOS' ? 'text-text-dim' : saldo >= 0 ? 'text-success' : 'text-danger'
            }`}
          >
            {movimento === 'TODOS' ? fmtBRL(saldo) : '—'}
          </div>
          <div className="text-xs text-text-dim">recebido − pago</div>
        </div>
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="text-xs uppercase text-text-dim">Forma mais usada</div>
          <div className="mt-1 break-words text-base font-semibold text-primary sm:text-lg">
            {formasSaidas[0]?.nome ?? formasEntradas[0]?.nome ?? '—'}
          </div>
          <div className="text-xs text-text-dim">
            {formasSaidas[0]
              ? `${fmtPct(formasSaidas[0].valor, totalSaidas)} dos pagamentos`
              : formasEntradas[0]
                ? `${fmtPct(formasEntradas[0].valor, totalEntradas)} dos recebimentos`
                : 'sem lançamentos'}
          </div>
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-3 sm:gap-4 ${mostraSaidas && mostraEntradas ? 'lg:grid-cols-2' : ''}`}>
        {mostraSaidas && (
          <div className="card min-w-0 p-3 sm:p-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="text-sm text-text-dim">Pagamentos por forma</span>
              <span className="text-sm font-semibold tabular-nums text-warn">{fmtBRL(totalSaidas)}</span>
            </div>
            <PizzaFormas dados={formasSaidas} />
          </div>
        )}
        {mostraEntradas && (
          <div className="card min-w-0 p-3 sm:p-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="text-sm text-text-dim">Recebimentos por forma</span>
              <span className="text-sm font-semibold tabular-nums text-success">{fmtBRL(totalEntradas)}</span>
            </div>
            <PizzaFormas dados={formasEntradas} />
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium text-text">Resumo por forma de pagamento</h3>
        <div className="overflow-x-auto overscroll-x-contain rounded border border-border">
          <table className="w-full text-xs">
            <thead className="bg-bg-3 text-text-dim">
              <tr>
                <th className="whitespace-nowrap px-3 py-2 text-left">Forma</th>
                {mostraSaidas && (
                  <>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Pagamentos</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Valor pago</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">%</th>
                  </>
                )}
                {mostraEntradas && (
                  <>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Recebimentos</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Valor recebido</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">%</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {resumo.map((r) => (
                <tr key={r.forma} className="border-t border-border">
                  <td className="whitespace-nowrap px-3 py-1.5">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: FORMA_COR[r.forma] }} />
                    {FORMA_LABEL[r.forma]}
                  </td>
                  {mostraSaidas && (
                    <>
                      <td className="px-3 py-1.5 text-right tabular-nums">{r.saiQtd}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right font-medium tabular-nums text-warn">{fmtBRL(r.saiValor)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-text-dim">{fmtPct(r.saiValor, totalSaidas)}</td>
                    </>
                  )}
                  {mostraEntradas && (
                    <>
                      <td className="px-3 py-1.5 text-right tabular-nums">{r.entQtd}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right font-medium tabular-nums text-success">{fmtBRL(r.entValor)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-text-dim">{fmtPct(r.entValor, totalEntradas)}</td>
                    </>
                  )}
                </tr>
              ))}
              {resumo.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-4 text-center text-text-dim">Nenhum pagamento no período.</td></tr>
              )}
              {resumo.length > 0 && (
                <tr className="border-t-2 border-border bg-bg-2 font-semibold">
                  <td className="px-3 py-1.5">Total</td>
                  {mostraSaidas && (
                    <>
                      <td className="px-3 py-1.5 text-right tabular-nums">{saidas.length}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-warn">{fmtBRL(totalSaidas)}</td>
                      <td className="px-3 py-1.5 text-right text-text-dim">100%</td>
                    </>
                  )}
                  {mostraEntradas && (
                    <>
                      <td className="px-3 py-1.5 text-right tabular-nums">{entradas.length}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-success">{fmtBRL(totalEntradas)}</td>
                      <td className="px-3 py-1.5 text-right text-text-dim">100%</td>
                    </>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {mostraSaidas && matrizObras.length > 1 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-text">Pagamentos por obra e forma</h3>
          <div className="overflow-x-auto overscroll-x-contain rounded border border-border">
            <table className="w-full text-xs">
              <thead className="bg-bg-3 text-text-dim">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2 text-left">Obra</th>
                  {formasNaMatriz.map((f) => (
                    <th key={f} className="whitespace-nowrap px-3 py-2 text-right">{FORMA_LABEL[f]}</th>
                  ))}
                  <th className="whitespace-nowrap px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {matrizObras.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium">{o.obra}</td>
                    {formasNaMatriz.map((f) => (
                      <td key={f} className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                        {o.porForma[f] ? fmtBRL(o.porForma[f] ?? 0) : <span className="text-text-dim">—</span>}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-3 py-1.5 text-right font-semibold tabular-nums">{fmtBRL(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-medium text-text">Lançamentos pagos ({lancamentos.length})</h3>
        <div className="max-h-[520px] overflow-auto overscroll-contain rounded border border-border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-bg-3 text-text-dim">
              <tr>
                <th className="whitespace-nowrap px-3 py-2 text-left">Data</th>
                <th className="whitespace-nowrap px-3 py-2 text-left">Descrição</th>
                <th className="whitespace-nowrap px-3 py-2 text-left">Obra</th>
                <th className="whitespace-nowrap px-3 py-2 text-left">Forma</th>
                <th className="whitespace-nowrap px-3 py-2 text-left">Tipo</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {lancamentos.map((l) => {
                const fk = formaKey(l.forma);
                return (
                  <tr key={`${l.tipo}-${l.id}`} className="border-t border-border">
                    <td className="whitespace-nowrap px-3 py-1.5">{fmtDate(l.data)}</td>
                    <td className="min-w-[180px] px-3 py-1.5">
                      {l.descricao}
                      {l.complemento ? <span className="text-text-dim"> ({l.complemento})</span> : null}
                      {l.parte && <div className="text-[10px] text-text-dim">{l.parte}</div>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-text-dim">{l.obra ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: FORMA_COR[fk] }} />
                      {FORMA_LABEL[fk]}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      {l.tipo === 'SAIDA' ? 'Pagamento' : 'Recebimento'}
                      {l.status === 'PARCIAL' && <span className="text-warn"> (parcial)</span>}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-1.5 text-right font-medium tabular-nums ${
                        l.tipo === 'SAIDA' ? 'text-warn' : 'text-success'
                      }`}
                    >
                      {l.tipo === 'SAIDA' ? '− ' : '+ '}
                      {fmtBRL(l.valor)}
                    </td>
                  </tr>
                );
              })}
              {lancamentos.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-4 text-center text-text-dim">Nenhum pagamento no período.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
