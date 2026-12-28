# Servidores e discos

Instale o [coletor Linux](TELEMETRY.md) ou use a [API](API.md). Cada host
gera uma visão geral seguida de uma página para cada oito volumes.
Sem volumes, aparece apenas a visão geral. Cada página dura 30 segundos.

A visão geral exibe CPU e histórico das últimas 12 amostras em escala
de 0 a 100%, memória usada, livre e total, upload e download em **MB/s**,
nome e horário. Após 60 segundos sem nova amostra, o servidor aparece
como OFFLINE e preserva as últimas leituras.

Os discos usam quatro colunas e duas linhas. Cada anel indica o percentual
usado. Com 90% ou mais, o cartão inverte o contraste e exibe `!`.
Caminhos longos podem ser abreviados. O coletor evita duplicar montagens.
Use GB decimais ao integrar outro coletor.
