## Duality · Control Center

Base web para o MVP de **Duality: Cidade de Influência**, construída em Next.js (App Router) com integração direta ao Supabase.

### Stack
- Next.js 15 · TypeScript · Tailwind (modo `@import "tailwindcss"`)
- Supabase (`@supabase/supabase-js` + `@supabase/ssr`)
- Estrutura preparada para futura partilha de código com app móvel (React Native / Expo)

### Setup rápido
1. Node.js 20+ e npm 10+.
2. Copiar `.env.local` com as chaves:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (uso apenas no backend/server actions).
3. Instalar dependências:
   ```bash
   npm install
   ```
4. Arrancar servidor:
   ```bash
   npm run dev
   ```
5. (Opcional) Executar testes unitários:
   ```bash
   npm run test
   ```
6. (Opcional) Executar testes E2E (login, ações, descanso):
   ```bash
   npm run test:e2e
   ```
   Ou tudo de uma vez:
   ```bash
   npm run test:all
   ```
7. Abrir [http://localhost:3000](http://localhost:3000).

### Estrutura
- `src/app` – rotas App Router.
- `src/lib/supabase` – clientes Supabase (browser/server/admin).
- `src/app/docs/setup` – documentação viva de setup interno.
- `Sobre_jogo/` – documentação de design e roadmap (fora do bundle Next).
- `supabase/schema.sql` – script inicial para criar tabelas no projeto Supabase.
- `supabase/onboarding.sql` – função/trigger para criar entradas em `players` quando novos utilizadores confirmam o e-mail.
- `supabase/seeds.sql` – dados de exemplo (cidades, ações, eventos) para acelerar o playtest.

### Próximos passos
Consulta o roadmap diário em `Sobre_jogo/roadmap_diario.txt` e a página `/docs/setup` para detalhes. A partir daqui seguimos com:
- Modelação da base de dados (players, cities, actions, events).
- Fluxos de sessão/autenticação.
- Componentes partilháveis para futura app móvel.
- Execução do script `supabase/schema.sql` no editor SQL do Supabase para preparar o backend.
- Executar `supabase/onboarding.sql` para ativar a criação automática de perfis `players`.
- (Opcional) Aplicar `supabase/seeds.sql` para gerar cidades, ações e eventos de teste.
- Garantir que existe pelo menos uma cidade criada em `public.cities` (necessária para o onboarding).
- Executar `supabase/player-rest.sql` (ou `npm run db:player-rest` com `SUPABASE_DB_URL`) para ativar descanso com custo/risco.
- Testar o fluxo `Entrar / Criar conta` em `/auth` (verifica e-mails de confirmação na Supabase).
