---
name: criar-slide
description: Crie ou estenda slides do painel Kindle deste repositório. Use para novos tipos de tela, cartões paginados, dados de provedores e integração com a playlist e o PNG e-ink. Não use para apresentações ou para cadastrar mais um servidor existente.
---

# Criar um slide para o Kindle

Leia `AGENTS.md`, `docs/DESIGN.md` e `docs/ARCHITECTURE.md`. Trabalhe a partir
da raiz. Identifique a informação principal, a origem, a frequência, a duração
e o que exibir quando não houver dados. Se bastar enviar telemetria de outro
host, use `docs/TELEMETRY.md`.

## Implementação

Os caminhos abaixo são relativos a `packages/dashboard/src`:

1. Escolha um identificador curto e estável, por exemplo `energia`.
   Compare um slide simples em `slides/weather/` com a paginação de `playlist.ts`.
2. Estenda `SlideId` e os dados tipados em `domain/types.ts`. Mantenha
   `domain/` livre de React, rede e armazenamento. Prepare exemplos fictícios
   em `fixtures/mock.ts` para a demonstração pública.
3. Registre o tipo, rótulo, fundo e duração em `domain/slide-catalog.ts`.
   Em `playlist.ts`, crie entradas com título e ID único, usando a duração do
   catálogo. Use 30 s para hosts. Para páginas, derive o ID de uma chave estável
   e da página. O Kindle aceita `[a-z0-9-]` com até 120 caracteres.
4. Crie `slides/<tipo>/<tipo>-slide.tsx` com propriedades tipadas. Reutilize
   `components/` e `theme.ts`. Não importe mocks, variáveis de ambiente, rede
   ou armazenamento no componente. Registre o renderizador em `slides/registry.tsx`.
5. Na raiz, confira `apps/web/app/api/manifest/route.ts` e
   `apps/web/app/api/slides/[id]/route.tsx`. As duas rotas precisam gerar
   os mesmos IDs e respeitar `OBG_KD_DISABLED_SLIDES`. Carregue dados reais
   somente após `authorizeApi`. Na indisponibilidade, sinalize o estado
   claramente. Nunca apresente um dado fictício como real.
6. Se precisar persistir dados, use `apps/durable/src` e o alarme existente.
   Mantenha segredos no servidor, documente novas variáveis `OBG_KD_*` no
   `.env.example` correspondente e atualize `docs/CONFIGURACAO.md`.

## Verificação e entrega

- Teste identificação, duração, paginação, filtro e limites. Confirme que
  `/` continua inteiramente fictício e que o JSON e o TSV privados concordam.
- Rode os comandos de `CONTRIBUTING.md`. Inspecione o PNG real em 800 × 600,
  com o maior conteúdo previsto e com dados ausentes. Não publique na Azion
  nem modifique um aparelho sem pedido explícito.
- Informe arquivos alterados, como habilitar/desabilitar o tipo e quais
  verificações foram executadas. Não inclua chaves ou imagens privadas.
