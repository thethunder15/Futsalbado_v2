// Gerador oficial de Pix Copia e Cola (BR Code / EMV QRCPS-MPM) com CRC16-CCITT
// 100% client-side, gratuito e sem dependência de gateways pagos.

const sanitizeText = (text: string, maxLen: number): string => {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, maxLen) || 'FUTSALBADO';
};

const tlv = (id: string, value: string): string => {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
};

const crc16ccitt = (payload: string): string => {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

const normalizePixKey = (rawKey: string): string => {
  const trimmed = rawKey.trim();
  // Se for email ou chave aleatória (UUID), mantém como está
  if (trimmed.includes('@') || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return trimmed;
  }
  // Se começar com +, mantém formato internacional de telefone (+55...)
  if (trimmed.startsWith('+')) {
    return '+' + trimmed.replace(/\D/g, '');
  }
  // Se parecer telefone formatado com parênteses/hífen (10 ou 11 dígitos), formata +55
  if (/[()-]/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) {
      return `+55${digits}`;
    }
    return digits;
  }
  // CPF (11 dígitos) ou CNPJ (14 dígitos) com pontos/traço -> remove pontuação
  if (/^[0-9.\-/ ]+$/.test(trimmed)) {
    return trimmed.replace(/\D/g, '');
  }
  return trimmed;
};

export interface PixPayloadParams {
  pixKey: string;
  amount?: number;
  merchantName?: string;
  merchantCity?: string;
  txid?: string;
  description?: string;
}

export const generatePixPayload = ({
  pixKey,
  amount,
  merchantName = 'FUTSALBADO',
  merchantCity = 'FLORIANOPOLIS',
  txid = 'FUTSALBADO',
  description,
}: PixPayloadParams): string => {
  const normalizedKey = normalizePixKey(pixKey);
  const gui = tlv('00', 'br.gov.bcb.pix');
  const keyField = tlv('01', normalizedKey);
  const descField = description ? tlv('02', sanitizeText(description, 40)) : '';
  const merchantAccountInfo = tlv('26', `${gui}${keyField}${descField}`);

  const cleanTxid = txid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 25) || '***';
  const additionalData = tlv('62', tlv('05', cleanTxid));

  const parts = [
    tlv('00', '01'), // Payload Format Indicator
    merchantAccountInfo,
    tlv('52', '0000'), // Merchant Category Code
    tlv('53', '986'), // Currency: BRL
  ];

  if (amount && amount > 0) {
    parts.push(tlv('54', amount.toFixed(2)));
  }

  parts.push(
    tlv('58', 'BR'), // Country Code
    tlv('59', sanitizeText(merchantName, 25)),
    tlv('60', sanitizeText(merchantCity, 15)),
    additionalData,
    '6304' // CRC16 ID + length
  );

  const payloadWithoutCrc = parts.join('');
  return `${payloadWithoutCrc}${crc16ccitt(payloadWithoutCrc)}`;
};
