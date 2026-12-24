<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />

# Nix

Aplicação moderna de gerenciamento de finanças pessoais com análise inteligente usando Gemini AI.

[![React](https://img.shields.io/badge/React-19.x-61DAFB?logo=react)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![MUI](https://img.shields.io/badge/MUI-7.x-007FFF?logo=mui)](https://mui.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase)](https://supabase.com/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF?logo=vite)](https://vitejs.dev/)

</div>

## Estrutura do repositório

| Pasta | Finalidade |
| --- | --- |
| [web/](web/) | Aplicação React e TypeScript para navegadores no desktop, tablet e celular, com instalação como PWA |
| [supabase/](supabase/) | Funções e migrações do backend |
| [docs/](docs/) | Requisitos, design, SQL e histórico de mudanças |

Configure o projeto Supabase em `web/.env` e execute os comandos npm dentro de `web/`.

## Funcionalidades da web

###  Gestão Financeira
- **Dashboard Financeiro** - Visualize receitas, despesas e saldo mensal com gráficos interativos
- **Transações** - Adicione, edite e gerencie suas transações com filtros avançados
- **Transações Recorrentes** - Suporte para lançamentos mensais/anuais automáticos
- **Parcelamentos** - Controle de compras parceladas com acompanhamento de parcelas
- **Gastos Compartilhados** - Divida despesas 50/50 com amigos e acompanhe quem deve o quê

###  Organização
- **Categorias Personalizadas** - Configure suas próprias categorias com cores e ícones
- **Métodos de Pagamento** - Gerencie cartões, contas e formas de pagamento
- **Contas/Carteiras** - Múltiplas contas (corrente, poupança, cartão de crédito, investimentos)
- **Tags** - Etiquetas personalizadas para classificação extra das transações

###  Planejamento
- **Orçamentos** - Defina limites por categoria e acompanhe seus gastos
- **Metas Financeiras** - Crie objetivos de economia com prazo e acompanhamento visual
- **Analytics** - Relatórios detalhados e insights sobre seus hábitos financeiros

###  Inteligência Artificial
- **Nix AI** - Chat com IA para insights financeiros personalizados (Gemini AI)
- **Smart Input** - Cadastro inteligente de transações via texto natural

###  Experiência
- **PWA** - Instalação pelo navegador e layout responsivo
- **Tema Escuro/Claro** - Interface adaptável com design glassmorphism
- **Internacionalização** - Suporte para Português (BR) e Inglês
- **Exportação** - Exporte seus dados em PDF ou Excel
- **Busca Global** - Encontre qualquer transação rapidamente
- **Autenticação** - Login seguro com Supabase Auth

## Pré-requisitos da web

- [Node.js](https://nodejs.org/) 22 ou superior
- Conta no [Supabase](https://supabase.com/)
- (Opcional) Chave de API do [Google Gemini](https://ai.google.dev/) para funcionalidades de IA

## Executar a web

### 1. Clone o repositório e instale as dependências

```bash
git clone https://github.com/paladini-qa/nix.git
cd nix/web
npm ci
```

### 2. Configure o Supabase

1. Crie um novo projeto no [Supabase Dashboard](https://supabase.com/dashboard)

2. No SQL Editor de um banco novo, execute [`docs/setup.sql`](docs/setup.sql) e depois a [migração de pagamentos e ocorrências](docs/migrations/20261118131256_normalize_transaction_payments_and_occurrences.sql). No projeto `nix`, essa migração já consta no histórico.

3. Copie suas credenciais em **Project Settings > API**:
   - `Project URL` → `SUPABASE_URL`
   - `anon public` key → `SUPABASE_ANON_KEY`

### 3. Configure as variáveis de ambiente

```bash
# Copie o arquivo de exemplo
cp .env.example .env

# Edite o arquivo .env com suas credenciais
```

Conteúdo do `.env`:

```env
# Supabase (Obrigatório)
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_ANON_KEY=sua_anon_key_aqui

# Google Gemini AI (Opcional - para insights e Smart Input)
GEMINI_API_KEY=sua_gemini_api_key_aqui
```

### 4. Execute o projeto

```bash
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000)

## Releases

Cada atualização da `main` gera uma [release no GitHub](https://github.com/paladini-qa/nix/releases) com a tag `v2.0.<número de commits>`. A tag aponta para o commit publicado. A descrição reúne os títulos dos commits, os pull requests e a comparação com a versão anterior.

## Empacotamento legado

O cliente Capacitor em `web/android/` pode ser compilado manualmente com `npm run android:build` dentro de `web/`.

## ️ Banco de Dados (Supabase)

### Tabelas

- **transactions** - Lançamentos com status calculado (`a_vista`, `splitted` ou `recurring`) e FK `payment_method_id`
- **payment_methods** - Meios de pagamento por usuário
- **recurring_transactions** - Data inicial e frequência vinculadas ao lançamento
- **splited_transactions** - Uma linha por parcela ou ocorrência, com FK `transaction_id`, vencimento, valor e situação de pagamento
- **user_settings** - Preferências de exibição, categorias e configurações de cartão
- **budgets** - Orçamentos mensais por categoria
- **goals** - Metas financeiras
- **accounts** - Contas/carteiras do usuário
- **tags** - Etiquetas personalizadas

### Row Level Security (RLS)

As tabelas de recorrências e ocorrências seguem as permissões da transação associada, inclusive para transações compartilhadas. Os meios de pagamento são restritos ao titular.

O banco gera as parcelas e ocorrências ao gravar a transação. Para recorrências, um job diário mantém uma janela de 12 meses à frente. O app usa os valores e a situação de pagamento do banco para as ocorrências disponíveis e calcula projeções fora da janela.

## Scripts da web (em `web/`)

| Comando             | Descrição                                 |
| ------------------- | ----------------------------------------- |
| `npm run dev`       | Inicia o servidor de desenvolvimento      |
| `npm run build`     | Gera build de produção                    |
| `npm run preview`   | Visualiza o build de produção             |
| `npm run test`      | Executa testes em modo watch              |
| `npm run test:run`  | Executa testes uma vez                    |
## ️ Tecnologias

### Frontend
- **React 19** - Biblioteca UI
- **TypeScript 5.8** - Tipagem estática
- **MUI (Material-UI) v7** - Componentes de interface
- **Framer Motion** - Animações e transições
- **Recharts** - Gráficos interativos
- **i18next** - Internacionalização

### Backend
- **Supabase** - PostgreSQL, Auth, RLS, Realtime

### IA
- **Google Gemini AI** - Análises inteligentes e Smart Input

### Build & Testes
- **Vite 6** - Build tool
- **Vitest** - Testes unitários
- **Testing Library** - Testes de componentes

### Utilitários
- **Zod** - Validação de schemas
- **Day.js** - Manipulação de datas
- **jsPDF / xlsx** - Exportação de relatórios

##  Licença

MIT
