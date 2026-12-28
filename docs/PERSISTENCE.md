# Persistência e recuperação

Siga a [instalação](DEPLOYMENT.md) para provisionar o State. A Function nativa
exporta `DashboardObject` e usa `OBG_KD_STATE=durable-object:DashboardObject`.
O nome passado a `getByName` vem de `OBG_KD_DASHBOARD_ID` no servidor.
Cada instalação atende um painel. A API não permite escolher o objeto.

O State tem endereço HTTPS acessível pela rede. A Web autentica `/snapshot`,
`/servers`, `/telemetry` e `/oauth/*` com `OBG_KD_DO_API_KEY`. O Kindle e o
navegador só precisam da chave Web. A aplicação não usa arquivos locais,
Storage ou memória como alternativa ao Durable Object em produção.

## Ciclo dos dados

- Transações atômicas atualizam o último estado de cada servidor e seu histórico
  de CPU. Uma amostra repetida ou antiga não renova a presença do servidor.
- A primeira leitura autenticada de manifesto ou estado inicializa o alarme
  ausente. Um único alarme a cada 600 segundos atualiza clima e agenda.
  A conexão com o Google também solicita sincronização imediata.
- Cada provedor pode falhar independentemente. O painel identifica dados
  indisponíveis, parciais ou desatualizados. Eventos de ontem não substituem
  os de hoje. O State nunca grava os dados fictícios da demonstração.
- Uma falha de gravação retorna 503. O manifesto pode operar em modo degradado.
  O slide de limites consulta seus provedores diretamente na Web.

## Manutenção

Preserve o ID da Function de State, a classe, o nome do objeto e a chave
de criptografia. Não execute novo `link` para atualizar uma instalação.
Se perder os vínculos, recupere os arquivos do seu fork e confira os IDs
na conta. Recriar a Function pode selecionar outro objeto.

Configure alertas para atrasos, falhas de autorização e erros dos provedores.
Correlacione `requestId` e `runId` sem registrar credenciais ou eventos.
Retenção de logs, backup e recuperação precisam ser planejados pelo operador.
O E2E usa uma implementação em memória isolada; valide a entrega do alarme
no runtime nativo, ainda experimental.
