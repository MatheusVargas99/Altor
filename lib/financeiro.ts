import type { CpForma, CrForma } from '@/types/db';

export type FormaKey = CpForma | CrForma | 'NAO_INFORMADO';

export const FORMA_LABEL: Record<FormaKey, string> = {
  PIX: 'PIX',
  BOLETO: 'Boleto',
  DINHEIRO: 'Dinheiro',
  TRANSFERENCIA: 'Transferência',
  CARTAO: 'Cartão',
  FINANCIAMENTO_CAIXA: 'Financiamento Caixa',
  OUTROS: 'Outros',
  NAO_INFORMADO: 'Não informado',
};

/** Cor fixa por forma: a mesma no dashboard, no relatório e no PDF. */
export const FORMA_COR: Record<FormaKey, string> = {
  PIX: '#10B981',
  BOLETO: '#3B82F6',
  DINHEIRO: '#C9A961',
  TRANSFERENCIA: '#8B5CF6',
  CARTAO: '#F59E0B',
  FINANCIAMENTO_CAIXA: '#06B6D4',
  OUTROS: '#F472B6',
  NAO_INFORMADO: '#94A3B8',
};

export const FORMAS_TODAS = Object.keys(FORMA_LABEL) as FormaKey[];

export const formaKey = (f: string | null | undefined): FormaKey =>
  f && f in FORMA_LABEL ? (f as FormaKey) : 'NAO_INFORMADO';

export type FatiaForma = { forma: FormaKey; nome: string; valor: number; qtd: number };

export function agruparPorForma(
  rows: { forma: string | null; valor_pago: number | string | null }[],
): FatiaForma[] {
  const mapa = new Map<FormaKey, FatiaForma>();
  for (const r of rows) {
    const valor = Number(r.valor_pago) || 0;
    if (valor <= 0) continue;
    const k = formaKey(r.forma);
    const atual = mapa.get(k) ?? { forma: k, nome: FORMA_LABEL[k], valor: 0, qtd: 0 };
    atual.valor += valor;
    atual.qtd += 1;
    mapa.set(k, atual);
  }
  return Array.from(mapa.values()).sort((a, b) => b.valor - a.valor);
}
