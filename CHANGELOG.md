# Changelog — Futsalbado

Todas as mudanças relevantes do projeto são documentadas neste arquivo seguindo versionamento semântico (`MAJOR.MINOR.PATCH`).

## [1.3.0] - 2026-12-17
### Adicionado
- **Mensalistas vs Avulsos:** nova flag `is_monthly` em `users` com gerenciamento 1-clique para admins, selo **`⭐ Mensalista`** automático nos cards das partidas (isentando da cobrança de avulso) e contagem de pagamentos restrita aos avulsos.
- **Caixa da Pelada (Livro Caixa):** novo modal acessível no menu para todos os jogadores (transparência de saldo, entradas e saídas com filtro por mês) e gestão exclusiva por admins (lançamentos de mensalidades, avulsos, quadra, goleiro, material).
- **Integração automática com pagamentos da partida:** marcar/desmarcar um jogador avulso como **`✓ Pago`** no card da partida lança ou estorna automaticamente a entrada correspondente no Livro Caixa.

## [1.2.0] - 2026-12-17
### Segurança
- **Proteção total da chave do Gemini (Server-Side):** todas as chamadas à API do Google Gemini (`balanceTeams` e `searchLocation`) foram movidas para a Supabase Edge Function `gemini-assistant`, com validação de JWT e permissão `isAdmin` no servidor.
- **Remoção da chave do frontend:** `VITE_GEMINI_API_KEY` e `GEMINI_API_KEY` removidas do bundle do navegador (`services/gemini.ts` e `vite.config.ts`), ficando armazenadas exclusivamente como Secret no Supabase.

## [1.1.0] - 2026-12-16
### Adicionado
- **Controle de versão visível no app:** versão sincronizada automaticamente com `package.json` exibida na tela de login e no rodapé da aplicação.
- **Supabase Storage para avatares:** upload de fotos de perfil no bucket público `avatars` com coluna otimizada `avatar_url` no banco (exibe fotos reais no Ranking e nas partidas sem carregar base64 pesado).
- **QR Code Pix + Copia e Cola com valor exato:** gerador oficial BR Code (EMV/CRC16) 100% local no navegador com modal de QR Code pronto para pagamento.
- **Troca rápida no sorteio (Swap):** administradores podem trocar 2 jogadores entre Colete Amarelo e Colete Laranja com 1 clique, recalculando equilíbrio de habilidade e peso em tempo real.
- **Previsão do tempo no card da partida:** exibição automática de temperatura e chance de chuva para a data e horário da pelada via Open-Meteo (gratuito).

## [1.0.0] - 2026-12-16
### Base Inicial Estabilizada
- Correção de segurança removendo `VITE_SUPABASE_SERVICE_ROLE_KEY` do frontend e publicando a Edge Function `admin-reset-password`.
- Correção do login intermitente, normalização de telefone `+55` e logout completo no Supabase Auth.
- Correção do modal de avaliação pós-jogo, formulário de alteração de senha e edição de partidas com GPS.
- Novo geolocalizador (Gemini Maps + Nominatim + link manual) com link de GPS garantido no WhatsApp.
- Chave Pix, controle de pagamentos (`✓ Pago`), Lista de Espera, Supabase Realtime, Histórico completo, Convites via WhatsApp (`/#invite=...`) e PWA instalável.
