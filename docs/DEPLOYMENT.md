# Instalação na Azion

Você precisa de Git, Node.js 22 atualizado, pnpm 10, Azion CLI 4.29.0
autenticada na **sua conta** com API v4, acesso a Storage e Durable Objects
(experimental). Confira permissões, limites e custos antes de publicar.

## 1. Preparar um clone novo

Faça um fork para manter suas configurações no GitHub ou clone o repositório
diretamente. Deixe o workflow de produção desativado até concluir a instalação.
Os IDs e o domínio presentes no clone original pertencem a outra instalação.

```sh
pnpm install --frozen-lockfile
pnpm run setup meu-painel
```

Escolha um nome disponível para a aplicação e o bucket, de 3 a 31 caracteres,
começando com letra minúscula e usando letras minúsculas, números e hífens.
Para configurar um domínio próprio na Web, use **em vez** do segundo comando
`pnpm run setup meu-painel painel.exemplo.com.br`. Configure o DNS e o
certificado na Azion. Sem esse argumento, use o endereço atribuído à Workload.

Use `pnpm run`, pois `setup` e `deploy` também são comandos do pnpm.
O setup executa `azion link` localmente nos presets `typescript` e `opennextjs`,
substitui os vínculos herdados e ajusta os nomes em ambos os `azion.config.mjs`.
Ele exige os arquivos originais sem alterações, grava `azion-target.json`
e cria `.env.setup.local` com permissões privadas. **Não repita o setup para atualizar.**

Confira `git diff -- apps/durable apps/web`: os dois `azion/azion.json`
devem estar sem IDs atribuídos. Execute na raiz:

```sh
pnpm test
pnpm typecheck
pnpm test:azion
pnpm --filter @obg/kindle check
```

O teste da CLI faz um vínculo temporário, compila o State e verifica o módulo
nativo e a rejeição de um artefato inválido. Nenhum desses testes publica recursos.

## 2. Publicar State

Abra `.env.setup.local` em um editor privado e transfira os quatro valores para
as variáveis de execução da Azion conforme a [configuração](CONFIGURACAO.md).
Esse arquivo não é enviado pelo script. Verifique se já existem variáveis com
os mesmos nomes na conta. Configure as duas chaves como segredos.

```sh
pnpm run deploy state
```

Confira a Function, o vínculo `OBG_KD_STATE` e a Workload criada na sua conta.
Configure `OBG_KD_DO_URL` com a origem HTTPS do State informada ao final,
sem caminho ou barra final. Não adicione cache público ao State.

## 3. Publicar Web

```sh
pnpm run deploy web
```

Configure `OBG_KD_PUBLIC_ORIGIN` com a origem HTTPS da Web. Em ambos os
projetos a CLI executa o build durante `azion deploy --local`. O bucket e o
conector da Web servem arquivos estáticos. Garanta que `/api/*` respeite
`private, no-store`. Se houver falha, confira os IDs no console antes de repetir.

## 4. Verificar

1. Abra `/api/manifest` sem chave na Web: espere 401. Em `/dashboard`,
   informe `OBG_KD_API_KEY` e confira um PNG de 800 × 600. A página `/`
   sempre mostra a demonstração, mesmo se o State estiver indisponível.
2. Confira se o manifesto não está degradado. Envie uma [amostra](API.md)
   e verifique a descoberta e o estado OFFLINE após 60 s sem atualização.
3. Confira os logs das duas Functions. A primeira leitura inicializa o
   alarme; após dez minutos sem navegador aberto, confira a próxima execução.
4. [Teste o Kindle](KINDLE.md). Se o aparelho já tiver imagens em cache,
   verifique se ele realmente recebeu dados novos.

## Atualizações e GitHub Actions

Guarde no seu fork `azion-target.json`, os dois `azion.config.mjs` e os dois
`azion/azion.json` atualizados pela CLI. Revise os diffs ao incorporar mudanças
do projeto original. **Não versione `.env.setup.local` nem coloque segredos em
`args.json`.** Preserve a identidade da [Function de State](PERSISTENCE.md).
Para atualizações manuais, repita os comandos de publicação dos serviços
alterados. Se mudar o contrato, publique State antes da Web.

Para automatizar, crie o ambiente `production` no GitHub, limite-o a `main`
e configure:

| Tipo | Nomes |
| --- | --- |
| Segredos | `AZION_PERSONAL_TOKEN`, `OBG_KD_API_KEY`, `OBG_KD_DO_API_KEY` |
| Variáveis | `OBG_KD_DO_URL`, `OBG_KD_PUBLIC_ORIGIN` |

O token administrativo precisa de permissão para atualizar as duas aplicações
e enviar arquivos ao Storage. O workflow o mapeia para `OBG_KD_AZION_DEPLOY_TOKEN`.
As origens devem corresponder às Workloads e as chaves ao runtime. Veja
[scripts/.env.example](../scripts/.env.example). A automação não configura segredos na Azion.

Habilite [deploy.yml](../.github/workflows/deploy.yml) após revisar os alvos.
Cada push em `main`, inclusive direto, ou disparo manual nessa branch inicia
uma publicação serializada. O fluxo valida configuração, testes e tipos,
publica State, verifica o vínculo e publica Web. Os testes E2E e a verificação
dos endpoints públicos e autenticados ocorrem **após** a publicação correspondente.
Não há reversão automática: em caso de falha parcial, confira qual serviço
mudou e republique uma revisão compatível preservando os IDs.
