import { onlyDigits } from './brasilDoc';

/** Devolve número no formato wa.me (ex.: 5511999998888) ou null se inválido. */
export function telefoneParaWaMe(telefone: string): string | null {
  const d = onlyDigits(telefone);
  if (d.length >= 10 && d.length <= 11) return `55${d}`;
  if (d.length >= 12 && d.startsWith('55')) return d;
  return null;
}

export function montarUrlWhatsApp(numeroWaMe: string, texto: string): string {
  return `https://wa.me/${numeroWaMe}?text=${encodeURIComponent(texto)}`;
}
