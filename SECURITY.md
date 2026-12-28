# Segurança

## Como relatar uma falha

Use **Security → Report a vulnerability** no repositório do GitHub, se
disponível. Se o canal privado estiver desativado, peça um contato privado
ao mantenedor sem publicar a falha. Inclua a revisão usada, o impacto,
passos para reproduzir em ambiente próprio e exemplos com dados fictícios.
Remova chaves, cookies, URLs de callback, eventos, IPs e dados de contas.

## Proteger a instalação

- `OBG_KD_API_KEY` permite ler e escrever. Se um Kindle ou coletor for perdido,
  troque a chave na Web, nos clientes e no ambiente de publicação.
- `OBG_KD_DO_API_KEY` é exclusiva dos serviços. Troque-a em ambos e no CI
  em caso de exposição. Nunca envie o token administrativo ao dispositivo.
- Guarde `.env.setup.local` e a chave de criptografia do OAuth em local
  privado. Se vazar um token, revogue-o no provedor; apagar o arquivo do Git
  não invalida credenciais já copiadas.
- Use HTTPS com validação de certificado. Proteja os PNGs e a lista em cache
  no aparelho. Imagens podem continuar visíveis após desligar uma tela e-ink.
- Aplique limites de requisições, restrinja logs e desabilite cache público
  nas APIs. Confira as origens antes de enviar qualquer chave.

O projeto é experimental. Consulte [implantação](docs/DEPLOYMENT.md) e
[persistência](docs/PERSISTENCE.md) antes de operar com dados pessoais.
