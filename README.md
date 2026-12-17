<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# ⚽ Futsalbado — A Pelada Oficial

**Futsalbado** é uma aplicação web instalável (**PWA**) desenvolvida para organizar peladas de futebol e futsal entre amigos. Construída com **React 19**, **TypeScript**, **TailwindCSS**, **Vite**, **Google Gemini** e **Supabase** (PostgreSQL, Auth, Realtime e Edge Functions).

🌐 **Produção:** https://app.futsalbado.com.br  
🏷️ **Versão Atual:** `v1.3.0`

---

## 📦 Histórico de Versões

### `v1.3.0` — 17/12/2026
- **Mensalistas vs Avulsos:** marcação de jogadores mensalistas (selo `⭐ Mensalista` nas partidas, isentos de cobrança avulsa) e atalho `+ Mensalidade` para admins.
- **Caixa da Pelada (Livro Caixa):** painel financeiro transparente para todos os jogadores (saldo atual, entradas, saídas e filtro por mês) com lançamentos de receitas e despesas controlados por administradores via RLS (`cash_transactions`).
- **Baixa Automática no Caixa:** marcar ou desmarcar um avulso como `✓ Pago` na partida lança ou estorna automaticamente o valor no Livro Caixa.

### `v1.2.0` — 17/12/2026
- **Blindagem da API do Gemini (Server-Side):** todas as chamadas de IA (sorteio de times e busca de quadras no Maps) agora rodam exclusivamente na Supabase Edge Function `gemini-assistant`, validando autenticação e permissão `isAdmin` no servidor.
- **Zero exposição no navegador:** `VITE_GEMINI_API_KEY` removida do frontend — a chave fica salva apenas nos **Edge Function Secrets** do Supabase (100% gratuito no plano Free).

### `v1.1.0` — 16/12/2026
- **Controle de Versionamento:** versão sincronizada automaticamente com `package.json`, exibida na tela de login e no rodapé da aplicação, com histórico em [`CHANGELOG.md`](./CHANGELOG.md).
- **Supabase Storage para Avatares:** bucket público `avatars` com políticas RLS e coluna otimizada `avatar_url` no banco (upload de fotos compactadas no Storage sem sobrecarregar o banco com base64 legado).
- **QR Code Pix + Copia e Cola com Valor Exato:** gerador oficial BR Code (EMV/CRC16) 100% local no navegador com modal de QR Code escaneável.
- **Troca Rápida no Sorteio (Swap):** administradores podem trocar 2 jogadores entre Colete Amarelo e Colete Laranja com 1 toque, exibindo a soma de habilidade (`⭐`) e peso (`⚖️ kg`) de cada time em tempo real.
- **Previsão Clima no Card:** exibição automática de temperatura e chance de chuva para a data e horário da pelada via Open-Meteo (gratuito).

### `v1.0.0` — 16/12/2026
- **Segurança & Autenticação:** remoção de `VITE_SUPABASE_SERVICE_ROLE_KEY` do frontend, publicação da Edge Function `admin-reset-password`, correção do login intermitente, normalização de telefone com `+55` e logout real no Supabase Auth.
- **Convites via WhatsApp (`/#invite=...`):** auto-cadastro definitivo de convidados com confirmação automática na partida, selo `🎟️ Convidado`, atalho de admin para adicionar jogadores já cadastrados e limpeza de contas fantasma.
- **Geolocalizador & WhatsApp:** busca de quadras com Gemini Maps + Nominatim, campo para colar link do Google Maps e link de GPS garantido na convocação do WhatsApp.
- **Gestão da Pelada:** Chave Pix opcional, controle de pagamentos (`✓ Pago`), Lista de Espera automática, atualização em tempo real (Supabase Realtime), correção das avaliações pós-jogo, histórico completo com escalações, sorteio com `gemini-2.5-flash` + fallback local e PWA instalável.

---

## 🌟 Funcionalidades Principais

### 🔐 Autenticação & Perfis de Atletas
- **Cadastro e Login por Telefone (WhatsApp):** autenticação via Supabase Auth com normalização automática de telefone (suporte inclusive a preenchimento automático com `+55`), retry em falhas transitórias e sincronização de perfil com o banco.
- **Perfil Completo:** nome/apelido, posição (`Goleiro`, `Zagueiro`, `Lateral`, `Meio`, `Atacante`), peso em kg, nota de habilidade (`1.0` a `5.0`), foto da câmera/galeria compactada (`256×256`) e armazenada no **Supabase Storage** (bucket público `avatars` com coluna otimizada `avatar_url`) ou avatar gerado.
- **Segurança na Redefinição de Senha:** administradores podem redefinir a senha de jogadores através da **Edge Function** segura `admin-reset-password` (com validação de `isAdmin` no servidor — sem expor `SERVICE_ROLE_KEY` no frontend).

### 📅 Agenda de Partidas, GPS e Controle Financeiro
- **Gestão de Peladas (Admins):** criação, edição, encerramento com placar e exclusão de partidas com data, horário, limite de vagas, valor avulso (suporte a centavos) e **Chave Pix opcional**.
- **Geolocalizador Inteligente & WhatsApp:** busca de quadras/arenas combinando **Google Maps Grounding (Gemini)** + **OpenStreetMap (Nominatim)** com preview no mapa, opção de colar link direto do Google Maps e botão **Convocar** que sempre inclui o link do GPS e a Chave Pix formatados para o WhatsApp (com deep link `/#match=<id>`).
- **Controle de Pagamentos, Mensalistas & Caixa da Pelada:** botão **📱 QR Code** com gerador oficial **BR Code (EMV/CRC16)** 100% local já preenchido com o valor exato da pelada, **Pix Copia e Cola**, selo **`⭐ Mensalista`** para isentos de avulso, marcação de **Pago (`✓ Pago`)** com lançamento/estorno automático no **Livro Caixa** e painel transparente **Caixa da Pelada** no menu principal.
- **Previsão Clima no Card:** exibição automática de temperatura e chance de chuva para a data e horário da partida via **Open-Meteo** (gratuito e sem chave de API).

### ⏳ Presença, Lista de Espera e Tempo Real
- **Confirmação em 1 Clique + Lista de Espera:** quando a partida atinge o limite de vagas, novos jogadores entram automaticamente na **Lista de Espera** (`⏳`). Se um confirmado cancelar, a vaga é liberada para o próximo da fila.
- **Atualização em Tempo Real (Supabase Realtime):** confirmações, desistências, sorteios e atualizações de partidas refletem automaticamente na tela de todos os jogadores conectados.

### 🎟️ Convites via WhatsApp (Auto-Cadastro)
- **Link de Convite Exclusivo (`/#invite=...`):** qualquer jogador pode clicar em **Convidar 🎟️** e enviar um convite pelo WhatsApp ou copiar o link da partida.
- **Acesso Definitivo Sem Duplicatas:** ao abrir o link, o convidado cai direto na tela de **Aceitar Convite** com banner personalizado, cria seu próprio login definitivo e já é confirmado automaticamente na partida com o selo **`🎟️ Convidado`** — mantendo a base limpa e sem contas fantasma.
- **Atalho para Admins:** aba **Já Cadastrado** para adicionar rapidamente atletas reais que já possuem conta no app.

### 🤖 Sorteio Equilibrado por IA (Gemini + Fallback Local)
- O botão **"SORTEIA AI"** envia os confirmados (posição, habilidade e peso em kg) para o **Google Gemini (`gemini-2.5-flash`)**, gerando duas equipes equilibradas (**Colete Amarelo** vs **Colete Laranja**) com justificativa técnica.
- **Fallback Local Inteligente:** caso a API esteja indisponível, um algoritmo local equilibra os times automaticamente por posição, rating e peso físico.
- **Troca Rápida no Sorteio (Swap) & Equilíbrio:** administradores podem trocar 2 jogadores entre **Colete Amarelo** e **Colete Laranja** com 1 toque, visualizando em tempo real a soma de habilidade (`⭐`) e peso (`⚖️ kg`) de cada equipe.
- **Compartilhar Times:** botão **Copiar Times** no card do sorteio para colar a escalação pronta direto no grupo do WhatsApp.

### 🧤 Goleiros de Aluguel (Goleiro Ap)
- Administradores podem convocar ou dispensar até dois goleiros genéricos (**Goleiro Ap 1** e **Goleiro Ap 2**) em 1 clique. Eles entram no sorteio com `75kg` e nota `5.0`, garantindo equilíbrio entre os times, e ficam fora do Ranking de atletas.

### ⭐️ Avaliações, Ranking e Histórico Completo
- **Avaliação Pós-Jogo:** após encerrar uma partida, os participantes podem avaliar os colegas de quadra de `1 a 5 estrelas` (atualizando automaticamente a média no banco via trigger SQL).
- **Ranking de Atletas:** classificação rápida de todos os jogadores ativos ordenados por desempenho.
- **Histórico & Estatísticas:** placar geral **Amarelo vs Laranja**, resumo de jogos, empates, **Suas Presenças**, listagem completa de todas as peladas finalizadas e expansão de escalações por jogo.

### 📱 PWA Instalável, Modo Escuro e Versionamento
- Suporte a instalação na tela inicial do celular (`manifest.json` + Service Worker network-first), alternância entre **Modo Claro** e **Modo Escuro**, controle de versão semântico sincronizado com `package.json` exibido na interface e histórico de releases em [`CHANGELOG.md`](./CHANGELOG.md).

---

## 🛠️ Tecnologias Utilizadas

- **Frontend:** React 19, TypeScript, TailwindCSS, Vite 6, PWA, `qrcode` (Pix BR Code)
- **Inteligência Artificial, Mapas & Clima:** Google Gemini SDK (`@google/genai` — `gemini-2.5-flash`), OpenStreetMap Nominatim e Open-Meteo
- **Backend & Banco de Dados:** Supabase (PostgreSQL, Auth, Storage, Row Level Security, Triggers, Realtime e Edge Functions)
- **Hospedagem:** Vercel

---

## 🚀 Rodando Localmente

Pré-requisito: **Node.js 18+**.

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Crie o arquivo `.env.local` na raiz do projeto (ignorado pelo `.gitignore`):
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua_chave_publica_ou_anon_do_supabase
   ```
   > ⚠️ **Segurança:** nunca adicione `SUPABASE_SERVICE_ROLE_KEY` nem `GEMINI_API_KEY` em variáveis `VITE_*` no frontend nem na Vercel. Ambas ficam exclusivamente nos **Edge Function Secrets** do Supabase.
3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
4. Acesse em `http://localhost:3000`.

### Scripts Disponíveis
- `npm run dev` — inicia o servidor local na porta `3000`
- `npm run build` — gera o build de produção em `dist/`
- `npm run preview` — pré-visualiza o build de produção localmente

### Banco de Dados & Edge Functions
- As migrations SQL ficam versionadas em [`supabase/migrations/`](./supabase/migrations/) (incluindo `00012_pix_and_payments.sql`, `00013_guest_invites.sql`, `00014_avatars_storage.sql` e `00015_mensalistas_and_cashbox.sql`).
- As Edge Functions ficam em [`supabase/functions/`](./supabase/functions/): `admin-reset-password` (redefinição de senha por admins) e `gemini-assistant` (sorteio IA e busca Maps protegidos no servidor).
