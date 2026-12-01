import Link from 'next/link';

const ABAS = [
  { id: 'obra', href: '/relatorios', label: 'Relatório da obra' },
  { id: 'financeiro', href: '/relatorios/financeiro', label: 'Financeiro' },
] as const;

export function RelatoriosTabs({ ativa }: { ativa: (typeof ABAS)[number]['id'] }) {
  return (
    <div className="flex gap-1 border-b border-border">
      {ABAS.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          className={`-mb-px inline-flex min-h-[40px] items-center border-b-2 px-4 text-sm transition-colors md:min-h-0 md:py-2 ${
            ativa === a.id
              ? 'border-primary text-primary'
              : 'border-transparent text-text-dim hover:text-text'
          }`}
        >
          {a.label}
        </Link>
      ))}
    </div>
  );
}
