/** Utilitários dos relatórios em PDF (HTML impresso pelo navegador). */

export function esc(v: string | null | undefined) {
  return (v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export const fmtBRLpdf = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

export const fmtPctPdf = (v: number, total: number) =>
  `${total > 0 ? ((v / total) * 100).toFixed(1).replace('.', ',') : '0,0'}%`;

/** Rosca em SVG puro (o Recharts não entra no HTML impresso). */
export function donutSvg(fatias: { valor: number; cor: string }[], tamanho = 170) {
  const validas = fatias.filter((f) => f.valor > 0);
  const total = validas.reduce((s, f) => s + f.valor, 0);
  const r = tamanho / 2;
  const ri = r * 0.5;
  if (total <= 0) return '';
  if (validas.length === 1) {
    return `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 ${tamanho} ${tamanho}"><circle cx="${r}" cy="${r}" r="${(r + ri) / 2}" fill="none" stroke="${validas[0].cor}" stroke-width="${r - ri}"/></svg>`;
  }
  let ang = -Math.PI / 2;
  const ponto = (raio: number, a: number) =>
    `${(r + raio * Math.cos(a)).toFixed(2)} ${(r + raio * Math.sin(a)).toFixed(2)}`;
  const paths = validas.map((f) => {
    const delta = (f.valor / total) * Math.PI * 2;
    const a0 = ang;
    const a1 = ang + delta;
    ang = a1;
    const grande = delta > Math.PI ? 1 : 0;
    return `<path d="M ${ponto(r, a0)} A ${r} ${r} 0 ${grande} 1 ${ponto(r, a1)} L ${ponto(ri, a1)} A ${ri} ${ri} 0 ${grande} 0 ${ponto(ri, a0)} Z" fill="${f.cor}" stroke="#fff" stroke-width="1.5"/>`;
  });
  return `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 ${tamanho} ${tamanho}">${paths.join('')}</svg>`;
}

function ehCelularOuTablet() {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod|Android/i.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

/**
 * Abre a impressão do HTML. O HTML deve conter `__MOBILE_BAR__` logo após `<body>`.
 * Celular/tablet: Safari iOS ignora print() em iframe oculto, então abre numa aba
 * própria com botões de fechar/imprimir. Desktop: iframe fora da tela.
 */
export function abrirImpressao(html: string) {
  if (ehCelularOuTablet()) {
    const barra = `<style>
  .mobile-bar { position: sticky; top: 0; z-index: 10; display: flex; gap: 16px; padding: 20px 36px; background: #F5F1E8; border-bottom: 1px solid #e0d8cc; }
  .mobile-bar button { flex: 1; font: 600 40px Arial, sans-serif; padding: 28px 16px; border-radius: 10px; border: 2px solid #B8923A; background: #fff; color: #0A0A0A; }
  .mobile-bar button.primary { background: #B8923A; }
  @media print { .mobile-bar { display: none !important; } }
</style>
<div class="mobile-bar">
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
}
