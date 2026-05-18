import QRCode from 'qrcode';
import { PixBR } from 'pixbrasil';

export async function gerarPixQrDataUrl(opts: {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  reference?: string;
}): Promise<{ ok: true; brCode: string; dataUrl: string } | { ok: false; message: string }> {
  const key = opts.pixKey.trim();
  if (!key) return { ok: false, message: 'Chave PIX não informada.' };

  const amount = Math.max(0, Number(opts.amount) || 0);
  if (amount <= 0) return { ok: false, message: 'Informe um valor maior que zero.' };

  const name = (opts.merchantName.trim() || 'Recebedor').slice(0, 25);
  const city = (opts.merchantCity.trim() || 'BRASIL').slice(0, 15);
  const tid = (opts.reference ?? 'LOC').replace(/\W/g, '').slice(0, 20) || 'LOC';

  try {
    const brCode = PixBR({
      key,
      name,
      city,
      amount,
      transactionId: tid,
      message: 'Locacao'
    });
    const dataUrl = await QRCode.toDataURL(brCode, { margin: 2, width: 256, errorCorrectionLevel: 'M' });
    return { ok: true, brCode, dataUrl };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? 'Não foi possível montar o código PIX.' };
  }
}
