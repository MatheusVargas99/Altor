export type TipoRelatorio = 'SEMANAL' | 'QUINZENAL' | 'MENSAL' | 'PERSONALIZADO' | 'TOTAL';

export const TIPOS_RELATORIO: TipoRelatorio[] = ['SEMANAL', 'QUINZENAL', 'MENSAL', 'PERSONALIZADO', 'TOTAL'];
const DIAS: Partial<Record<TipoRelatorio, number>> = { SEMANAL: 7, QUINZENAL: 15, MENSAL: 30 };

export const hojeISO = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export function menosDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

const dataValida = (v: string | undefined): v is string =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function parseTipoRelatorio(v: string | undefined): TipoRelatorio {
  return TIPOS_RELATORIO.includes(v as TipoRelatorio) ? (v as TipoRelatorio) : 'MENSAL';
}

/** Período do relatório: últimos N dias até hoje, um intervalo escolhido, ou tudo (null/null). */
export function getPeriodo(tipo: TipoRelatorio, de?: string, ate?: string) {
  const hoje = hojeISO();
  if (tipo === 'TOTAL') return { inicio: null, fim: null };
  if (tipo === 'PERSONALIZADO') {
    const fim = dataValida(ate) ? ate : hoje;
    const inicio = dataValida(de) ? de : `${hoje.slice(0, 8)}01`;
    return inicio <= fim ? { inicio, fim } : { inicio: fim, fim: inicio };
  }
  return { inicio: menosDias(hoje, DIAS[tipo] ?? 30), fim: hoje };
}
