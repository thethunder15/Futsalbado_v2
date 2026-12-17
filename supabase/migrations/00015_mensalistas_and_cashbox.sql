-- 1. Adiciona flag de Mensalista na tabela users
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS is_monthly BOOLEAN NOT NULL DEFAULT false;

-- Permite que administradores atualizem usuários (ex: marcar/desmarcar mensalista)
DROP POLICY IF EXISTS "Allow admins to update users" ON public.users;
CREATE POLICY "Allow admins to update users" ON public.users
FOR UPDATE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
);

-- 2. Cria tabela de Livro Caixa da Pelada (transparência para todos, gestão por admins)
CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  category TEXT NOT NULL DEFAULT 'Outros',
  description TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cash_transactions_date ON public.cash_transactions (date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_match_user ON public.cash_transactions (match_id, user_id);

ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;

-- Todos os jogadores autenticados podem visualizar o caixa (transparência)
DROP POLICY IF EXISTS "Authenticated users can read cash_transactions" ON public.cash_transactions;
CREATE POLICY "Authenticated users can read cash_transactions" ON public.cash_transactions
FOR SELECT TO authenticated USING (true);

-- Apenas administradores podem inserir, atualizar ou excluir movimentações
DROP POLICY IF EXISTS "Admins can insert cash_transactions" ON public.cash_transactions;
CREATE POLICY "Admins can insert cash_transactions" ON public.cash_transactions
FOR INSERT TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
);

DROP POLICY IF EXISTS "Admins can update cash_transactions" ON public.cash_transactions;
CREATE POLICY "Admins can update cash_transactions" ON public.cash_transactions
FOR UPDATE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
);

DROP POLICY IF EXISTS "Admins can delete cash_transactions" ON public.cash_transactions;
CREATE POLICY "Admins can delete cash_transactions" ON public.cash_transactions
FOR DELETE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
);
