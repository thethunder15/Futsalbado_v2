import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { generatePixPayload } from '../services/pix';

interface PixModalProps {
  pixKey: string;
  amount: number;
  matchTitle: string;
  onClose: () => void;
}

const copyText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback abaixo
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

const PixModal: React.FC<PixModalProps> = ({ pixKey, amount, matchTitle, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const brCode = useMemo(
    () =>
      generatePixPayload({
        pixKey,
        amount,
        merchantName: 'FUTSALBADO',
        merchantCity: 'FLORIANOPOLIS',
        txid: 'FUTSALBADO',
        description: matchTitle,
      }),
    [pixKey, amount, matchTitle]
  );

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(brCode, {
      width: 260,
      margin: 2,
      color: { dark: '#111827', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('Erro ao gerar QR Code Pix:', err));

    return () => {
      active = false;
    };
  }, [brCode]);

  const formattedAmount = (Number(amount) || 0).toFixed(2).replace('.', ',');

  const handleCopyBrCode = async () => {
    const ok = await copyText(brCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const handleCopyRawKey = async () => {
    const ok = await copyText(pixKey);
    if (ok) {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/90 backdrop-blur-md z-[120] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#1e1e1e] w-full max-w-sm rounded-[2.5rem] shadow-2xl border-4 border-gray-100 dark:border-[#2a2a2a] overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="p-6 bg-emerald-600 text-white flex justify-between items-center">
          <div>
            <h2 className="text-xl font-black uppercase italic tracking-tighter flex items-center gap-2">
              <span>💠</span> Pagamento Pix
            </h2>
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/80 truncate max-w-[230px]">
              {matchTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-black/15 transition flex items-center justify-center font-bold text-lg"
          >
            ✕
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="bg-emerald-50 dark:bg-emerald-900/15 border border-emerald-200 dark:border-emerald-900/30 px-4 py-2 rounded-2xl">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400 block">
              Valor Exato da Pelada
            </span>
            <span className="text-2xl font-black italic text-emerald-600 dark:text-emerald-300">
              R$ {formattedAmount}
            </span>
          </div>

          <div className="bg-white p-3 rounded-3xl border-2 border-gray-100 shadow-inner">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code Pix" className="w-56 h-56 rounded-xl" />
            ) : (
              <div className="w-56 h-56 flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>

          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400">
            Aponte a câmera do app do seu banco ou use o Pix Copia e Cola abaixo:
          </p>

          <div className="w-full space-y-2.5">
            <button
              type="button"
              onClick={handleCopyBrCode}
              className={`w-full py-3.5 px-4 rounded-2xl font-black uppercase italic text-xs shadow-lg transition transform active:scale-95 ${
                copiedCode
                  ? 'bg-green-600 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-900/20'
              }`}
            >
              {copiedCode ? '✓ Pix Copia e Cola Copiado!' : '📋 Copiar Pix Copia e Cola (c/ valor)'}
            </button>

            <button
              type="button"
              onClick={handleCopyRawKey}
              className={`w-full py-3 px-4 rounded-2xl font-black uppercase italic text-[11px] border-2 transition ${
                copiedKey
                  ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                  : 'bg-gray-50 dark:bg-[#262626] border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-300 hover:border-emerald-500'
              }`}
            >
              {copiedKey ? '✓ Chave Pix Copiada!' : `Copiar só a chave: ${pixKey.slice(0, 22)}${pixKey.length > 22 ? '…' : ''}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PixModal;
