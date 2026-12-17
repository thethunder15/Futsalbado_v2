-- Adiciona chave Pix opcional na tabela de partidas
ALTER TABLE public.matches
ADD COLUMN IF NOT EXISTS pix_key TEXT;

-- Adiciona flag de pagamento na tabela de jogadores da partida
ALTER TABLE public.match_players
ADD COLUMN IF NOT EXISTS paid BOOLEAN NOT NULL DEFAULT false;

-- Permite que administradores atualizem status/pagamento em match_players
DROP POLICY IF EXISTS "Allow admins to update match_players" ON public.match_players;
CREATE POLICY "Allow admins to update match_players" ON public.match_players
FOR UPDATE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = (select auth.uid()) AND u."isAdmin" = true
  )
);
