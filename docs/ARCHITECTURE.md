# Arquitetura

Cada painel usa duas aplicações na Azion. A **Web** adapta o Next.js com
OpenNext. O **State** exporta `DashboardObject` diretamente como classe nativa,
sem depender do código gerado pelo adaptador Web.

```mermaid
flowchart LR
    Kindle -->|manifesto e PNG| Web
    Navegador --> Web
    Coletores -->|telemetria| Web
    Web -->|HTTPS autenticado| State
    Web -->|arquivos estáticos| Storage
    State -->|getByName| DO[(DashboardObject)]
    DO -->|alarme de 10 min| Provedores[Open-Meteo e Google Agenda]
    Web -->|por imagem de uso| Cotas[OpenAI, z.ai e Claude]
```

Cada serviço tem uma Workload (endereço HTTPS), um Deployment ativo que
seleciona uma Application, uma Function e sua instância. A Web também usa
um bucket e um conector para arquivos estáticos. O objeto e o alarme pertencem
ao State. Adicionar hosts ou páginas não exige novas aplicações.

| Diretório | Responsabilidade |
| --- | --- |
| `apps/web/app` | Demonstração, painel privado, rotas, autenticação e PNGs |
| `apps/web/lib` | Cliente do State, filtros de slides e consultas de uso |
| `apps/durable/src` | Telemetria, OAuth, sincronização e persistência |
| `apps/kindle` | Cliente POSIX que baixa, valida e exibe as imagens |
| `packages/dashboard/src/domain` | Tipos, catálogo, formatação e paginação sem React |
| `packages/dashboard/src/components` | Primitivas visuais compartilhadas |
| `packages/dashboard/src/slides` | Componentes por tipo e registro dos renderizadores |
| `packages/dashboard/src/providers` | Conversão e validação das respostas externas |
| `packages/dashboard/src/fixtures` | Exemplos fictícios |
| `tests` | Testes unitários e de contratos |

O navegador renderiza a demonstração localmente. As rotas privadas usam a
mesma biblioteca para produzir PNGs. A Web carrega fontes dos arquivos
estáticos e as mantém em memória. Os dados de uso não passam pelo State.

Veja a [API](API.md), a [persistência](PERSISTENCE.md) e a
[skill para criar slides](../.agents/skills/criar-slide/SKILL.md).
