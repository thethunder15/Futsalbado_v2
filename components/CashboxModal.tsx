import React, { useEffect, useMemo, useState } from 'react';
import { CashTransaction, User } from '../types';
import { supabase } from '../services/supabase';

interface CashboxModalProps {
  currentUser: User;
  users: User[];
  onClose: () => void;
  onUserMonthlyChanged: (userId: string, isMonthly: boolean) => void;
}

const INCOME_CATEGORIES = ['Mensalidade', 'Avulso', 'Patrocínio', 'Outros'];
const EXPENSE_CATEGORIES = ['Quadra', 'Goleiro', 'Material', 'Água / Gelo', 'Outros'];

const CATEGORY_ICONS: Record<string, string> = {
  Mensalidade: '⭐',
  Avulso: '🎟️',
  Patrocínio: '🤝',
  Quadra: '🏟️',
  Goleiro: '🧤',
  Material: '⚽',
  'Água / Gelo': '🧊',
  Outros: '💵',
};

const formatCurrency = (val: number) =>
  val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDateBR = (dateStr: string) => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

const getTodayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getCurrentMonthLabel = () => {
  const now = new Date();
  const label = now.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const CashboxModal: React.FC<CashboxModalProps> = ({
  currentUser,
  users,
  onClose,
  onUserMonthlyChanged,
}) => {
  const isAdmin = Boolean(currentUser.isAdmin);
  const [activeTab, setActiveTab] = useState<'ledger' | 'members'>('ledger');
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [memberSearch, setMemberSearch] = useState('');
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  // Form de novo lançamento (Admin)
  const [showAddForm, setShowAddForm] = useState(false);
  const [txType, setTxType] = useState<'income' | 'expense'>('income');
  const [txCategory, setTxCategory] = useState('Mensalidade');
  const [txDescription, setTxDescription] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(getTodayIso());
  const [txUserId, setTxUserId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3000);
  };

  const fetchTransactions = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('cash_transactions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(300);

      if (error) throw error;

      setTransactions(
        (data || []).map((row: any) => ({
          id: row.id,
          type: row.type,
          category: row.category,
          description: row.description,
          amount: Number(row.amount),
          date: row.date,
          matchId: row.match_id,
          userId: row.user_id,
          createdBy: row.created_by,
          createdAt: row.created_at,
        }))
      );
    } catch (err) {
      console.error('Erro ao carregar caixa:', err);
      showFeedback('error', 'Não foi possível carregar o livro caixa.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, []);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    transactions.forEach((t) => {
      if (t.date && t.date.length >= 7) months.add(t.date.slice(0, 7));
    });
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    if (selectedMonth === 'all') return transactions;
    return transactions.filter((t) => t.date?.startsWith(selectedMonth));
  }, [transactions, selectedMonth]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    filteredTransactions.forEach((t) => {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    });
    return { income, expense, balance: income - expense };
  }, [filteredTransactions]);

  const realPlayers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return users
      .filter((u) => !u.name.toLowerCase().startsWith('goleiro ap'))
      .filter((u) => !q || u.name.toLowerCase().includes(q) || (u.phone || '').includes(q))
      .sort((a, b) => {
        if (Boolean(b.isMonthly) !== Boolean(a.isMonthly)) {
          return Number(Boolean(b.isMonthly)) - Number(Boolean(a.isMonthly));
        }
        return a.name.localeCompare(b.name);
      });
  }, [users, memberSearch]);

  const monthlyCount = useMemo(
    () => users.filter((u) => !u.name.toLowerCase().startsWith('goleiro ap') && u.isMonthly).length,
    [users]
  );
  const casualCount = useMemo(
    () => users.filter((u) => !u.name.toLowerCase().startsWith('goleiro ap') && !u.isMonthly).length,
    [users]
  );

  const handleTypeSwitch = (newType: 'income' | 'expense') => {
    setTxType(newType);
    setTxCategory(newType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const parsedAmount = parseFloat(txAmount.replace(',', '.'));
    if (!txDescription.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showFeedback('error', 'Informe uma descrição e um valor maior que zero.');
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase.from('cash_transactions').insert([
        {
          type: txType,
          category: txCategory,
          description: txDescription.trim(),
          amount: parsedAmount,
          date: txDate || getTodayIso(),
          user_id: txUserId,
          created_by: currentUser.id,
        },
      ]);

      if (error) throw error;

      setTxDescription('');
      setTxAmount('');
      setTxUserId(null);
      setShowAddForm(false);
      showFeedback('success', 'Lançamento salvo no Caixa da Pelada! 💰');
      fetchTransactions();
    } catch (err) {
      console.error('Erro ao salvar lançamento:', err);
      showFeedback('error', 'Erro ao salvar lançamento.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!isAdmin) return;
    try {
      const { error } = await supabase.from('cash_transactions').delete().eq('id', id);
      if (error) throw error;
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      showFeedback('success', 'Lançamento removido.');
    } catch (err) {
      console.error('Erro ao excluir lançamento:', err);
      showFeedback('error', 'Erro ao excluir lançamento.');
    }
  };

  const handleToggleMonthly = async (user: User) => {
    if (!isAdmin || togglingUserId) return;
    const nextValue = !user.isMonthly;
    setTogglingUserId(user.id);
    try {
      const { error } = await supabase
        .from('users')
        .update({ is_monthly: nextValue })
        .eq('id', user.id);

      if (error) throw error;
      onUserMonthlyChanged(user.id, nextValue);
      showFeedback(
        'success',
        nextValue
          ? `${user.name} agora é Mensalista! ⭐`
          : `${user.name} alterado para Avulso.`
      );
    } catch (err) {
      console.error('Erro ao alterar mensalista:', err);
      showFeedback('error', 'Erro ao atualizar status do jogador.');
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleQuickMonthlyPayment = (user: User) => {
    setActiveTab('ledger');
    setShowAddForm(true);
    setTxType('income');
    setTxCategory('Mensalidade');
    setTxDescription(`Mensalidade — ${user.name} (${getCurrentMonthLabel()})`);
    setTxUserId(user.id);
    setTxDate(getTodayIso());
  };

  const formatMonthOption = (ym: string) => {
    const [y, m] = ym.split('-');
    const date = new Date(Number(y), Number(m) - 1, 1);
    const label = date.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#1e1e1e] w-full max-w-xl max-h-[92vh] rounded-[2.5rem] shadow-2xl border-4 border-gray-100 dark:border-[#2a2a2a] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 bg-emerald-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center text-2xl">
              💰
            </div>
            <div>
              <h2 className="text-xl font-black uppercase italic tracking-tighter">Caixa da Pelada</h2>
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
                Mensalistas, Avulsos & Transparência
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-black/15 transition flex items-center justify-center font-bold text-lg"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 dark:bg-[#181818] border-b border-gray-100 dark:border-[#2a2a2a] shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`py-2.5 rounded-xl text-xs font-black uppercase italic transition ${
              activeTab === 'ledger'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#262626]'
            }`}
          >
            💰 Livro Caixa
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`py-2.5 rounded-xl text-xs font-black uppercase italic transition ${
              activeTab === 'members'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#262626]'
            }`}
          >
            ⭐ Mensalistas ({monthlyCount})
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-5 mt-3 px-4 py-2.5 rounded-2xl text-xs font-bold text-center ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 min-h-0 space-y-5">
          {activeTab === 'ledger' ? (
            <>
              {/* Cards de Resumo */}
              <div className="grid grid-cols-3 gap-2.5">
                <div
                  className={`p-3.5 rounded-2xl border text-center ${
                    summary.balance >= 0
                      ? 'bg-emerald-50 dark:bg-emerald-900/15 border-emerald-200 dark:border-emerald-900/40'
                      : 'bg-red-50 dark:bg-red-900/15 border-red-200 dark:border-red-900/40'
                  }`}
                >
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">
                    Saldo
                  </p>
                  <p
                    className={`text-sm sm:text-base font-black italic mt-0.5 ${
                      summary.balance >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {formatCurrency(summary.balance)}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#262626] border border-gray-100 dark:border-[#333] text-center">
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Entradas</p>
                  <p className="text-sm sm:text-base font-black italic text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(summary.income)}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#262626] border border-gray-100 dark:border-[#333] text-center">
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Saídas</p>
                  <p className="text-sm sm:text-base font-black italic text-red-500 mt-0.5">
                    {formatCurrency(summary.expense)}
                  </p>
                </div>
              </div>

              {/* Barra de Filtro + Botão Novo Lançamento */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-[#262626] border border-gray-200 dark:border-[#333] text-xs font-bold text-gray-700 dark:text-gray-200 outline-none focus:border-emerald-500"
                >
                  <option value="all">📅 Todo o Período</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthOption(ym)}
                    </option>
                  ))}
                </select>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase italic transition ${
                      showAddForm
                        ? 'bg-gray-200 dark:bg-[#333] text-gray-700 dark:text-gray-200'
                        : 'bg-[#f16d22] hover:bg-[#d95d1b] text-white shadow'
                    }`}
                  >
                    {showAddForm ? 'Fechar Formulário' : '+ Novo Lançamento'}
                  </button>
                )}
              </div>

              {/* Formulário Admin de Novo Lançamento */}
              {isAdmin && showAddForm && (
                <form
                  onSubmit={handleSaveTransaction}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-[#262626] border-2 border-gray-200 dark:border-[#333] space-y-3 animate-in slide-in-from-top-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleTypeSwitch('income')}
                      className={`py-2 rounded-xl text-xs font-black uppercase italic border transition ${
                        txType === 'income'
                          ? 'bg-emerald-500 border-emerald-600 text-white'
                          : 'bg-white dark:bg-[#1e1e1e] border-gray-200 dark:border-[#333] text-gray-500'
                      }`}
                    >
                      + Entrada
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTypeSwitch('expense')}
                      className={`py-2 rounded-xl text-xs font-black uppercase italic border transition ${
                        txType === 'expense'
                          ? 'bg-red-500 border-red-600 text-white'
                          : 'bg-white dark:bg-[#1e1e1e] border-gray-200 dark:border-[#333] text-gray-500'
                      }`}
                    >
                      - Saída (Despesa)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase mb-1 ml-1">
                        Categoria
                      </label>
                      <select
                        value={txCategory}
                        onChange={(e) => setTxCategory(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#333] text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                      >
                        {(txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_ICONS[cat] || '💵'} {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase mb-1 ml-1">
                        Data
                      </label>
                      <input
                        type="date"
                        required
                        value={txDate}
                        onChange={(e) => setTxDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#333] text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-black text-gray-400 uppercase mb-1 ml-1">
                        Descrição
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={
                          txType === 'income'
                            ? 'Ex: Mensalidade João — Dez/2026'
                            : 'Ex: Aluguel Quadra Arena Bate Bola'
                        }
                        value={txDescription}
                        onChange={(e) => setTxDescription(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#333] text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase mb-1 ml-1">
                        Valor (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        placeholder="0,00"
                        value={txAmount}
                        onChange={(e) => setTxAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#333] text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase italic text-xs shadow transition disabled:opacity-50"
                  >
                    {isSaving ? 'Salvando...' : '✓ Salvar Lançamento'}
                  </button>
                </form>
              )}

              {/* Lista de Lançamentos */}
              {isLoading ? (
                <div className="py-12 flex flex-col items-center gap-3">
                  <div className="w-9 h-9 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-bold text-gray-400 uppercase">Carregando movimentações...</p>
                </div>
              ) : filteredTransactions.length === 0 ? (
                <div className="text-center py-10 bg-gray-50 dark:bg-[#262626] rounded-2xl border border-dashed border-gray-200 dark:border-[#333]">
                  <span className="text-3xl block mb-2">📒</span>
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                    Nenhuma movimentação registrada neste período.
                  </p>
                  {isAdmin && (
                    <p className="text-[11px] text-gray-400 mt-1">
                      Marque avulsos como pagos na partida ou clique em "+ Novo Lançamento".
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTransactions.map((tx) => {
                    const isIncome = tx.type === 'income';
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gray-50 dark:bg-[#262626] border border-gray-100 dark:border-[#333]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                              isIncome
                                ? 'bg-emerald-100 dark:bg-emerald-900/30'
                                : 'bg-red-100 dark:bg-red-900/30'
                            }`}
                          >
                            {CATEGORY_ICONS[tx.category] || (isIncome ? '💰' : '💸')}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                              {tx.description}
                            </p>
                            <p className="text-[10px] font-bold text-gray-400 uppercase">
                              {tx.category} • {formatDateBR(tx.date)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-xs sm:text-sm font-black italic ${
                              isIncome
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-500'
                            }`}
                          >
                            {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTransaction(tx.id)}
                              title="Excluir lançamento"
                              className="w-7 h-7 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center transition text-xs"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* ABA MENSALISTAS */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-purple-50 dark:bg-purple-900/15 border border-purple-200/70 dark:border-purple-900/30">
                <p className="text-xs font-bold text-purple-800 dark:text-purple-300">
                  ⭐ <strong>{monthlyCount}</strong> mensalista{monthlyCount !== 1 ? 's' : ''} •{' '}
                  <strong>{casualCount}</strong> avulso{casualCount !== 1 ? 's' : ''}
                </p>
                <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase">
                  Mensalista não paga avulso
                </span>
              </div>

              <input
                type="text"
                placeholder="Buscar jogador..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 dark:bg-[#262626] border-2 border-gray-100 dark:border-[#333] rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none text-xs font-bold text-gray-900 dark:text-white"
              />

              <div className="space-y-2">
                {realPlayers.map((u) => (
                  <div
                    key={u.id}
                    className={`flex items-center justify-between gap-2 p-3 rounded-2xl border transition ${
                      u.isMonthly
                        ? 'bg-purple-50/60 dark:bg-purple-900/10 border-purple-200 dark:border-purple-900/40'
                        : 'bg-gray-50 dark:bg-[#262626] border-gray-100 dark:border-[#333]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={u.avatar}
                        alt={u.name}
                        className="w-9 h-9 rounded-full border-2 border-[#f16d22] object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                          {u.name}
                        </p>
                        <p className="text-[10px] font-bold text-gray-400 uppercase">
                          {u.position} • {u.isMonthly ? '⭐ Mensalista' : 'Avulso'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAdmin && u.isMonthly && (
                        <button
                          type="button"
                          onClick={() => handleQuickMonthlyPayment(u)}
                          title="Lançar pagamento de mensalidade no caixa"
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black uppercase italic transition"
                        >
                          + Mensalidade
                        </button>
                      )}
                      {isAdmin ? (
                        <button
                          type="button"
                          disabled={togglingUserId === u.id}
                          onClick={() => handleToggleMonthly(u)}
                          className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase italic border transition disabled:opacity-50 ${
                            u.isMonthly
                              ? 'bg-purple-600 border-purple-700 text-white hover:bg-purple-700'
                              : 'bg-white dark:bg-[#1e1e1e] border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-300 hover:border-purple-500 hover:text-purple-600'
                          }`}
                        >
                          {u.isMonthly ? '⭐ Mensalista' : 'Tornar Mensalista'}
                        </button>
                      ) : (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                            u.isMonthly
                              ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300'
                              : 'bg-gray-200 dark:bg-[#333] text-gray-500 dark:text-gray-400'
                          }`}
                        >
                          {u.isMonthly ? '⭐ Mensalista' : 'Avulso'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CashboxModal;
