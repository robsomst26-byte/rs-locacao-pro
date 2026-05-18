# Publicar no Netlify — RS Locação Pro (web)

## Opção A — Recomendada: site ligado ao Git (GitHub/GitLab/Bitbucket)

1. Envie o **repositório inteiro** para o Git (não precisa anexar pasta manual).
2. No Netlify: **Add new site → Import an existing project**, escolha o repositório.
3. O arquivo **`netlify.toml`** na raiz do projeto já define:
   - **Base directory:** `web`
   - **Build command:** `npm run build`
   - **Publish directory:** `dist` (ou seja, `web/dist` após o build)
   - **SPA redirect:** todas as rotas vão para `index.html`

**Variáveis de ambiente:** no Netlify, em **Site configuration → Environment variables**, cadastre as mesmas chaves do **`web/.env`** / **`web/.env.example`** (Firebase etc.). Sem isso o build ou o app em produção pode falhar.

---

## Opção B — Deploy manual (arrastar arquivo ou “Deploy manually”)

Você **não** envia o projeto inteiro nem `node_modules`.

1. No seu PC, na pasta **`web`**, rode:

   ```bash
   npm install
   npm run build
   ```

2. Será gerada a pasta **`web/dist`** — são os arquivos estáticos prontos (HTML, JS, CSS).

3. No Netlify (deploy manual / drag-and-drop), **compacte ou selecione só o conteúdo de `web/dist`**  
   — ou seja, ao abrir o ZIP, deve aparecer **`index.html`** na raiz, junto da pasta **`assets`**.

**Resumo:** o que vai para o Netlify no deploy manual é a pasta **`dist`** (resultado do build), não a pasta `web` inteira.

---

## Checklist rápido

| O que anexar / publicar | Correto? |
|-------------------------|----------|
| Pasta **`web/dist`** após `npm run build` | Sim (deploy manual) |
| Repositório Git com **`netlify.toml`** na raiz | Sim (deploy via Git) |
| Pasta **`web`** inteira sem build | Não |
| **`node_modules`** | Não |

---

## Arquivo de configuração do Netlify

Na raiz do projeto: **`netlify.toml`** — já versionado; não precisa “anexar” à parte se usar deploy pelo Git.
