-- Adiciona metadados de convite na tabela match_players (sem sujar o nome do usuário)
ALTER TABLE public.match_players
ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.match_players
ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

-- Permite que quem convidou também consiga remover o próprio convidado da partida
DROP POLICY IF EXISTS "Allow inviters to delete their invited match_players" ON public.match_players;
CREATE POLICY "Allow inviters to delete their invited match_players" ON public.match_players
FOR DELETE TO authenticated USING (
  invited_by = (select auth.uid())
);
