'use client';

import { FileDown } from 'lucide-react';
import { abrirImpressao } from '@/lib/pdf';
import { montarHtmlDashboard, type DadosDashboardPdf } from '@/lib/pdf-dashboard';

export function DashboardPdfButton({ dados }: { dados: Omit<DadosDashboardPdf, 'geradoEm'> }) {
  const gerar = () => {
    const geradoEm = new Date().toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' });
    abrirImpressao(montarHtmlDashboard({ ...dados, geradoEm }));
  };
  return (
    <button
      type="button"
      onClick={gerar}
      className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-border px-3 py-1.5 text-sm text-text hover:border-primary/50 hover:text-primary md:min-h-0"
      title="Gerar PDF do dashboard para imprimir ou enviar"
    >
      <FileDown size={15} className="opacity-70" />
      Gerar PDF
    </button>
  );
}
