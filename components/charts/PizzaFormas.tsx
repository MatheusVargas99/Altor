'use client';

import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { FORMA_COR, type FatiaForma } from '@/lib/financeiro';
import { fmtBRL } from '@/lib/utils';

const TOOLTIP_STYLE = { background: '#1E293B', border: '1px solid #334155', color: '#F1F5F9' };
const LEGEND_STYLE = { fontSize: 12 };

/** Pizza de valores pagos/recebidos por forma de pagamento (PIX, boleto, dinheiro…). */
export function PizzaFormas({
  dados,
  alturaClasse = 'h-[260px] sm:h-[280px]',
}: {
  dados: FatiaForma[];
  alturaClasse?: string;
}) {
  const total = dados.reduce((s, d) => s + d.valor, 0);
  if (dados.length === 0 || total <= 0) {
    return <div className="py-12 text-center text-sm text-text-dim">Sem pagamentos no período.</div>;
  }
  const pct = (v: number) => `${((v / total) * 100).toFixed(1).replace('.', ',')}%`;

  return (
    <div className={`w-full ${alturaClasse}`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={dados}
            dataKey="valor"
            nameKey="nome"
            innerRadius="45%"
            outerRadius="80%"
            paddingAngle={dados.length > 1 ? 1 : 0}
            label={({ value }) => (Number(value) / total >= 0.06 ? pct(Number(value)) : '')}
            labelLine={false}
            isAnimationActive={false}
          >
            {dados.map((d) => (
              <Cell key={d.forma} fill={FORMA_COR[d.forma]} stroke="#0F172A" />
            ))}
          </Pie>
          <Tooltip
            formatter={(v, name) => [`${fmtBRL(Number(v))} (${pct(Number(v))})`, String(name)]}
            contentStyle={TOOLTIP_STYLE}
            itemStyle={{ color: '#F1F5F9' }}
          />
          <Legend wrapperStyle={LEGEND_STYLE} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
