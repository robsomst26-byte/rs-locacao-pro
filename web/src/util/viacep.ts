export type ViaCepOk = {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  erro?: boolean;
};

export async function consultarCep(cepRaw: string): Promise<ViaCepOk> {
  const cep = cepRaw.replace(/\D/g, '');
  if (cep.length !== 8) throw new Error('CEP deve ter 8 dígitos.');
  const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
  if (!res.ok) throw new Error('Falha ao consultar CEP.');
  const data = (await res.json()) as ViaCepOk & { erro?: boolean };
  if (data.erro) throw new Error('CEP não encontrado.');
  return data;
}
