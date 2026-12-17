import React, { useState, useMemo } from 'react';
import { Match, User } from '../types';

interface AddGuestModalProps {
  match: Match;
  currentUser: User;
  registeredUsers: User[];
  isLoadingUsers?: boolean;
  onClose: () => void;
  onAddExistingUser: (userId: string) => void;
}

const copyTextToClipboard = async (text: string): Promise<boolean> => {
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

const formatDate = (dateStr: string) => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

const AddGuestModal: React.FC<AddGuestModalProps> = ({
  match,
  currentUser,
  registeredUsers,
  isLoadingUsers,
  onClose,
  onAddExistingUser,
}) => {
  const [activeTab, setActiveTab] = useState<'whatsapp' | 'existing'>('whatsapp');
  const [copiedLink, setCopiedLink] = useState(false);
  const [search, setSearch] = useState('');

  const inviteUrl = `${window.location.origin}/#invite=${match.id}&by=${currentUser.id}`;
  const formattedPrice = (Number(match.pricePerPlayer) || 0).toFixed(2).replace('.', ',');

  const whatsappMessage = [
    `⚽ *CONVITE FUTSALBADO!*`,
    ``,
    `${currentUser.name} está te convidando para jogar:`,
    `🏆 *${match.title}*`,
    `📅 ${formatDate(match.date)} às ${match.time}`,
    `📍 ${match.location}`,
    `💰 Valor: R$ ${formattedPrice}`,
    ``,
    `Clique no link abaixo para criar seu acesso (ou entrar) e já confirmar sua vaga automaticamente:`,
    inviteUrl,
  ].join('\n');

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handleCopyInvite = async () => {
    const ok = await copyTextToClipboard(inviteUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const availableUsers = useMemo(() => {
    const inMatchIds = new Set(match.players.map(p => p.userId));
    const q = search.trim().toLowerCase();
    return registeredUsers
      .filter(u => !inMatchIds.has(u.id))
      .filter(u => !u.name.toLowerCase().startsWith('goleiro ap'))
      .filter(u => !q || u.name.toLowerCase().includes(q) || (u.phone || '').includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [registeredUsers, match.players, search]);

  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/90 backdrop-blur-md z-[100] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#1e1e1e] w-full max-w-md rounded-[2.5rem] shadow-2xl animate-scale-in border-4 border-gray-100 dark:border-[#2a2a2a] overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 dark:border-[#2a2a2a] flex justify-between items-center bg-[#f16d22] text-white shrink-0">
          <div className="flex flex-col">
            <h2 className="text-xl font-black uppercase italic tracking-tighter flex items-center gap-2">
              <span className="text-2xl">🎟️</span> Convidar Amigo
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/80">
              O convidado cria seu próprio acesso definitivo
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-black/10 transition flex items-center justify-center font-bold text-lg"
          >
            ✕
          </button>
        </div>

        {currentUser.isAdmin && (
          <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 dark:bg-[#181818] border-b border-gray-100 dark:border-[#2a2a2a] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('whatsapp')}
              className={`py-2.5 rounded-xl text-xs font-black uppercase italic transition ${
                activeTab === 'whatsapp'
                  ? 'bg-[#f16d22] text-white shadow'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#262626]'
              }`}
            >
              📲 Convite WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('existing')}
              className={`py-2.5 rounded-xl text-xs font-black uppercase italic transition ${
                activeTab === 'existing'
                  ? 'bg-[#f16d22] text-white shadow'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#262626]'
              }`}
            >
              👥 Já Cadastrado
            </button>
          </div>
        )}

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {activeTab === 'whatsapp' ? (
            <div className="space-y-4">
              <div className="bg-orange-50 dark:bg-orange-900/10 border border-orange-200/70 dark:border-orange-900/30 rounded-2xl p-4 text-xs font-bold text-gray-600 dark:text-gray-300 leading-relaxed">
                Envie o link abaixo para o seu amigo no WhatsApp. Ele mesmo cadastra o nome, telefone real e senha — e já entra confirmado em <span className="text-[#f16d22]">{match.title}</span>!
              </div>

              <div className="bg-gray-50 dark:bg-[#262626] border border-gray-200 dark:border-[#333] rounded-2xl p-3.5">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5">Link do Convite</p>
                <p className="text-xs font-mono text-gray-700 dark:text-gray-300 break-all select-all">{inviteUrl}</p>
              </div>

              <div className="space-y-2.5 pt-1">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-4 px-5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black uppercase italic text-sm shadow-xl shadow-emerald-900/20 transition transform active:scale-95 flex items-center justify-center gap-2"
                >
                  <span>📲</span> Enviar pelo WhatsApp
                </a>

                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className={`w-full py-3.5 px-5 rounded-2xl font-black uppercase italic text-xs border-2 transition transform active:scale-95 ${
                    copiedLink
                      ? 'bg-green-500 border-green-600 text-white'
                      : 'bg-gray-50 dark:bg-[#262626] border-gray-200 dark:border-[#333] text-gray-700 dark:text-gray-200 hover:border-[#f16d22] hover:text-[#f16d22]'
                  }`}
                >
                  {copiedLink ? '✓ Link Copiado!' : '📋 Copiar Link de Convite'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Buscar jogador cadastrado..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 dark:bg-[#262626] border-2 border-gray-100 dark:border-[#333333] rounded-2xl focus:ring-2 focus:ring-[#f16d22] outline-none transition font-bold text-sm text-gray-900 dark:text-white"
              />

              {isLoadingUsers ? (
                <div className="py-10 flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-4 border-[#f16d22] border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-bold text-gray-400 uppercase">Carregando atletas...</p>
                </div>
              ) : availableUsers.length === 0 ? (
                <p className="text-center text-xs font-bold text-gray-400 py-8">
                  Nenhum jogador cadastrado disponível para adicionar.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                  {availableUsers.map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onAddExistingUser(u.id)}
                      className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-[#262626] border border-gray-100 dark:border-[#333] hover:border-[#f16d22] rounded-2xl transition text-left group"
                    >
                      <div className="min-w-0">
                        <p className="font-black text-sm text-gray-900 dark:text-white group-hover:text-[#f16d22] truncate">
                          {u.name}
                        </p>
                        <p className="text-[10px] font-bold text-gray-400 uppercase">
                          {u.position} • ⭐ {Number(u.rating).toFixed(1)}
                        </p>
                      </div>
                      <span className="shrink-0 px-3 py-1.5 bg-[#f16d22]/10 text-[#f16d22] group-hover:bg-[#f16d22] group-hover:text-white rounded-xl text-[10px] font-black uppercase transition">
                        + Adicionar
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AddGuestModal;
