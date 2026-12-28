# Limites do Claude Code

Na Web, configure `OBG_KD_CLAUDE_ACCESS_TOKEN` com o token OAuth da conta
Claude Code. `OBG_KD_CLAUDE_PLAN` é um rótulo opcional, como `PRO` ou `MAX`.
Uma chave de inferência não substitui o token. Atualize o segredo quando expirar.

O servidor consulta `https://api.anthropic.com/api/oauth/usage` com autenticação
Bearer e `anthropic-beta: oauth-2025-04-20` a cada PNG de limites. Exibe uso
e renovação das janelas de cinco horas e semanal, sem cache ou persistência.

`OBG_KD_CLAUDE_ENABLED=false`, token ausente ou falha ativam dados fictícios
identificados. Nunca envie o token ao navegador ou ao Kindle. Veja
[configuração](CONFIGURACAO.md).
