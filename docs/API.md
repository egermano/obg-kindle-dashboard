# API privada

Use `X-API-Key` com a chave Web em todas as rotas de dados. Não use a URL
para transmitir segredos. Chave inválida ou ausente retorna 401; servidor sem
configuração retorna 503. As respostas usam `private, no-store`.
Veja [configuração local](CONFIGURACAO.md) e [política de segurança](../SECURITY.md).

## Manifesto e imagens

- `GET /api/manifest`: JSON com versão, modo, data de geração, intervalo
  de atualização, dimensões, indicador `degraded` e lista de slides.
  Cada entrada informa ID estável, tipo, título, duração, caminho relativo
  da imagem e, quando aplicável, página e servidor.
- `GET /api/manifest?format=tsv`: lista para o Kindle. Exemplo com tabulações:

```text
OBG-KINDLE	1	800	600
slide	servers-lab	30	/api/slides/servers-lab
slide	disks-lab-1	30	/api/slides/disks-lab-1
```

- `GET /api/slides/{id}`: PNG em paisagem. IDs desconhecidos ou ocultos
  retornam 404. O cliente não segue redirecionamentos e só aceita caminhos
  da mesma origem. O painel privado atualiza a lista a cada 15 segundos;
  o Kindle, entre imagens.

## `POST /api/telemetry`

Envie `Content-Type: application/json` com a amostra completa. Atualize a
data do exemplo antes de enviar. Para uso contínuo, instale o [coletor](TELEMETRY.md).

```json
{
  "serverId": "lab",
  "name": "Servidor local",
  "role": "Containers",
  "sampledAt": "2026-12-10T15:41:00Z",
  "cpu": 23,
  "memory": { "usedGB": 12.8, "totalGB": 32 },
  "network": { "upMBps": 2.4, "downMBps": 18 },
  "disks": [{ "path": "/", "usedGB": 42, "totalGB": 100 }]
}
```

- `serverId` estável com até 48 letras minúsculas, números ou hífens. O nome
  pode mudar. Sem `role`, o padrão é `Servidor`.
- CPU de 0 a 100, capacidades em GB decimais, taxas em MB/s. Valores finitos,
  não negativos, total positivo e uso menor ou igual ao total.
- Até 64 KiB, 64 volumes por servidor e 128 servidores. Caminhos duplicados
  e caracteres de controle são inválidos. Volumes omitidos desaparecem.
- Use data com fuso, no máximo cinco minutos no futuro ou sete dias atrás.
  Datas repetidas ou anteriores são ignoradas sem renovar o estado.
- Respostas: 201 `created`, 200 `updated` ou `ignored`, 400 amostra inválida,
  413 corpo grande, 415 formato incorreto e 503 falha de persistência.

Para enviar dados sintéticos ao seu ambiente local com State de testes:

```sh
OBG_KD_BASE_URL=http://127.0.0.1:3000 \
OBG_KD_API_KEY_FILE=/caminho/privado/web.key \
bash scripts/send-demo.sh lab
```

O script envia oito volumes. Verifique a descoberta em `/dashboard`.
A página pública não lê telemetria.

## Google Agenda

`GET /api/oauth/google` informa o estado da conexão. `POST /api/oauth/google/start`
e `DELETE /api/oauth/google` exigem também `Origin` igual a `OBG_KD_PUBLIC_ORIGIN`.
Somente `GET /api/oauth/google/callback` é público, protegido pelo
[fluxo de autorização](GOOGLE_CALENDAR.md). Nenhuma rota retorna tokens.
