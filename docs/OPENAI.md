# Limites do ChatGPT/Codex

Na Web, configure `OBG_KD_OPENAI_ACCESS_TOKEN` com o token OAuth e
`OBG_KD_OPENAI_ACCOUNT_ID` com a conta correspondente. Uma chave da API
de inferência não substitui essas credenciais. Renove o token quando expirar.
O runtime não lê arquivos de autenticação locais.

O adaptador consulta `https://chatgpt.com/backend-api/wham/usage` a cada PNG
de limites e exibe porcentagens e horários de renovação das janelas de cinco
horas e semanal. Não mede tokens ou custos. O endpoint pode mudar.

`OBG_KD_OPENAI_ENABLED=false`, credenciais ausentes ou falhas ativam dados
fictícios identificados. A Web não persiste nem armazena a resposta em cache.
Não exponha IDs ou tokens nos clientes. Veja [configuração](CONFIGURACAO.md).
