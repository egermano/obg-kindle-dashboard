# Configuração do painel

Na Azion, as variáveis de runtime são compartilhadas pela conta. A coluna
“Serviço” indica quem lê cada valor. Para desenvolvimento local com dados
privados, copie [o exemplo Web](../apps/web/.env.example) para
`apps/web/.env.local`, preencha os valores e reinicie o servidor. Use um
[State de testes](PERSISTENCE.md). A demonstração pública dispensa configuração.

| Variável | Serviço | Valor |
| --- | --- | --- |
| `OBG_KD_API_KEY` | Web | Segredo de leitura e escrita usado no painel, nos coletores e no Kindle |
| `OBG_KD_DO_API_KEY` | Ambos | Outro segredo, exclusivo da comunicação Web → State |
| `OBG_KD_DASHBOARD_ID` | Ambos | `default` ou outro nome estável do objeto |
| `OBG_KD_STATE` | State | Vínculo não secreto `durable-object:DashboardObject` |
| `OBG_KD_DO_URL` | Web | Origem HTTPS do State |
| `OBG_KD_PUBLIC_ORIGIN` | Web | Origem exata do painel, sem barra final, para OAuth |

## Escolher slides

Defina na **Web** uma lista de tipos separados por vírgulas. Por exemplo,
para exibir apenas relógio com clima e a visão geral dos servidores:

```dotenv
OBG_KD_DISABLED_SLIDES=agenda,disks,tokens
```

| Tipo | Conteúdo | Duração por página |
| --- | --- | --- |
| `weather` | Relógio e clima | 60 s |
| `agenda` | Compromissos do dia | 60 s |
| `servers` | Visão geral por servidor | 30 s |
| `disks` | Discos por servidor | 30 s |
| `tokens` | Limites de uso | 60 s |

Vazio habilita todos. A mudança afeta todas as páginas do tipo no manifesto
privado, no Kindle e nas rotas de PNG (404). A demonstração continua completa.
Um tipo desconhecido ou uma lista sem nenhuma página disponível gera 503 no
manifesto. Mantenha pelo menos um tipo que não dependa de discos cadastrados.
O Kindle pode manter a lista anterior em cache quando o manifesto falha.

Ocultar um slide não apaga dados nem interrompe o alarme. Para desligar a
consulta meteorológica, use `OBG_KD_WEATHER_ENABLED=false`. Para interromper
a sincronização da agenda, desconecte a conta antes de remover as credenciais.

## Integrações opcionais

- State: [exemplo](../apps/durable/.env.example), [clima](WEATHER.md) e [agenda](GOOGLE_CALENDAR.md).
- Web: [OpenAI](OPENAI.md), [z.ai](ZAI.md) e [Claude](CLAUDE.md).
  Sem credenciais ou em falhas, cada cartão usa valores fictícios identificados.
- Dispositivo: [cliente Kindle](KINDLE.md).
