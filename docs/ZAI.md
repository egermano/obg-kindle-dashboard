# Limites do GLM Coding Plan

Configure `OBG_KD_ZAI_API_KEY` na Web com uma chave do plano internacional.
A Web consulta `https://api.z.ai/api/monitor/usage/quota/limit` com a chave
direta no cabeçalho `Authorization`, sem prefixo Bearer.

O adaptador distingue as janelas por tipo, unidade e quantidade. Mostra
percentuais usados e renovação quando disponível. A consulta ocorre a cada
PNG de limites, sem cache ou persistência. Não envie a chave ao Kindle.

`OBG_KD_ZAI_ENABLED=false`, chave ausente ou falha ativam valores fictícios
identificados. Veja [configuração](CONFIGURACAO.md).
