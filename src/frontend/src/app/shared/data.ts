/** Converte `yyyy-MM-dd` (API) em `Date` local sem deslocar o dia. */
export function deIsoParaData(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }

  const trecho = iso.slice(0, 10);
  const partes = trecho.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!partes) {
    return null;
  }

  const ano = Number(partes[1]);
  const mes = Number(partes[2]) - 1;
  const dia = Number(partes[3]);
  const data = new Date(ano, mes, dia);
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Converte `Date` local em `yyyy-MM-dd` para a API. */
export function deDataParaIso(data: Date | null | undefined): string | null {
  if (!data || Number.isNaN(data.getTime())) {
    return null;
  }

  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

/** Máscara de digitação: só dígitos, com as barras entrando sozinhas (`dd/mm/aaaa`). */
export function mascararDataBr(texto: string): string {
  const digitos = texto.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 2) {
    return digitos;
  }
  if (digitos.length <= 4) {
    return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  }
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

/** Exibe data ISO ou Date como `dd/MM/yyyy`. */
export function formatarDataBr(valor: string | Date | null | undefined): string {
  if (!valor) {
    return '';
  }

  const data = valor instanceof Date ? valor : deIsoParaData(valor);
  if (!data) {
    return typeof valor === 'string' ? valor : '';
  }

  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const ano = data.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

/** Interpreta texto `dd/MM/yyyy` digitado no campo. */
export function parseDataBr(texto: string): Date | null {
  const limpo = texto.trim();
  const partes = limpo.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!partes) {
    return null;
  }

  const dia = Number(partes[1]);
  const mes = Number(partes[2]) - 1;
  const ano = Number(partes[3]);
  const data = new Date(ano, mes, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes || data.getDate() !== dia) {
    return null;
  }

  return data;
}

/**
 * Hoje no fuso de Brasília, como `yyyy-MM-dd` (SPEC-075 §5.2): "Hoje" e "Amanhã" do prazo não dependem do relógio
 * do computador. Sem suporte a fuso no `Intl` (navegador muito antigo), cai na data local.
 */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  try {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(agora);
    const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? '';
    return `${valor('year')}-${valor('month')}-${valor('day')}`;
  } catch {
    return deDataParaIso(agora) ?? '';
  }
}

/** Soma dias a uma data `yyyy-MM-dd`, sem passar por fuso (usa UTC só para a conta de calendário). */
export function somarDiasIso(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, '0')}-${String(data.getUTCDate()).padStart(2, '0')}`;
}

/** "sáb., 05/12": dia da semana abreviado com ponto e dia/mês, o formato da marca para a interface. */
export function formatarDiaCurto(iso: string | null | undefined): string {
  const data = deIsoParaData(iso);
  if (!data) {
    return '';
  }

  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(data);
  const ponto = semana.endsWith('.') ? semana : `${semana}.`;
  return `${ponto}, ${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}`;
}
