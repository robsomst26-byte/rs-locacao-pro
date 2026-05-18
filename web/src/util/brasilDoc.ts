/** Apenas dígitos */
export function onlyDigits(s: string): string {
  return String(s ?? '').replace(/\D/g, '');
}

export function formatCpf(d: string): string {
  const x = onlyDigits(d).slice(0, 11);
  if (x.length <= 3) return x;
  if (x.length <= 6) return `${x.slice(0, 3)}.${x.slice(3)}`;
  if (x.length <= 9) return `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6)}`;
  return `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6, 9)}-${x.slice(9, 11)}`;
}

export function formatCnpj(d: string): string {
  const x = onlyDigits(d).slice(0, 14);
  if (x.length <= 2) return x;
  if (x.length <= 5) return `${x.slice(0, 2)}.${x.slice(2)}`;
  if (x.length <= 8) return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5)}`;
  if (x.length <= 12) return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8)}`;
  return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12, 14)}`;
}

function cpfDigit(base: number[]): number {
  let s = 0;
  for (let i = 0; i < base.length; i++) {
    s += base[i]! * (base.length + 1 - i);
  }
  const r = (s * 10) % 11;
  return r === 10 ? 0 : r;
}

/** Valida CPF (11 dígitos, não sequência óbvia, dígitos verificadores). */
export function isValidCpf(raw: string): boolean {
  const d = onlyDigits(raw);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;
  const n = d.split('').map(Number);
  const d1 = cpfDigit(n.slice(0, 9));
  if (d1 !== n[9]) return false;
  const d2 = cpfDigit(n.slice(0, 10));
  return d2 === n[10];
}

function cnpjCalcDigit(nums: number[], pos: number[]): number {
  let sum = 0;
  for (let i = 0; i < pos.length; i++) {
    sum += (nums[i] ?? 0) * pos[i]!;
  }
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

/** Valida CNPJ (14 dígitos, dígitos verificadores). */
export function isValidCnpj(raw: string): boolean {
  const d = onlyDigits(raw);
  if (d.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(d)) return false;
  const n = d.split('').map(Number);
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const p2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const dv1 = cnpjCalcDigit(n.slice(0, 12), p1);
  if (dv1 !== n[12]) return false;
  const dv2 = cnpjCalcDigit(n.slice(0, 13), p2);
  return dv2 === n[13];
}

export function validateDocumentoForTipo(tipo: 'PF' | 'PJ', raw: string): string | null {
  const d = onlyDigits(raw);
  if (!d) return 'Informe o documento.';
  if (tipo === 'PF') {
    if (!isValidCpf(d)) return 'CPF inválido (verifique os dígitos).';
    return null;
  }
  if (!isValidCnpj(d)) return 'CNPJ inválido (verifique os dígitos).';
  return null;
}

/**
 * Edição de clientes já cadastrados: só exige 11 (CPF) ou 14 (CNPJ) dígitos.
 * Evita bloquear cadastros legados com dígitos que não passam no algoritmo atual.
 */
export function validateDocumentoMinimoEdicao(tipo: 'PF' | 'PJ', raw: string): string | null {
  const d = onlyDigits(raw);
  if (!d) return 'Informe o documento.';
  if (tipo === 'PF') {
    if (d.length !== 11) return 'CPF deve ter 11 dígitos.';
    return null;
  }
  if (d.length !== 14) return 'CNPJ deve ter 14 dígitos.';
  return null;
}
