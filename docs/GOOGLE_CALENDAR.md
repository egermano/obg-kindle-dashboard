# Google Agenda

Integração opcional. No **State**, configure
`OBG_KD_GOOGLE_WORKSPACE_DOMAIN=empresa.com.br` para aceitar apenas contas
verificadas desse domínio do Google Workspace, sem incluir subdomínios.
Se a variável estiver vazia ou ausente, o painel não restringe por domínio:
contas verificadas do Gmail e de outros domínios podem conectar, conforme
o público configurado no Google. A chave Web continua obrigatória para
iniciar a conexão. Se não quiser usar a integração, deixe os segredos em
branco e [oculte `agenda`](CONFIGURACAO.md).

## Configuração

1. Ative a API Google Calendar e configure a tela de consentimento.
   Use público **Interno** para limitar à sua organização no Google, ou
   **Externo** para contas pessoais e de outras organizações. No modo externo
   de teste, adicione as contas autorizadas como usuários de teste.
2. Crie um cliente OAuth do tipo aplicação Web. Cadastre o retorno exato
   `https://painel.example/api/oauth/google/callback`, trocando a origem
   pela da **Web**. Localmente use `http://localhost:3000/api/oauth/google/callback`.
3. Configure no State `OBG_KD_GOOGLE_CLIENT_ID`, `OBG_KD_GOOGLE_CLIENT_SECRET`,
   `OBG_KD_GOOGLE_REDIRECT_URI` e `OBG_KD_OAUTH_ENCRYPTION_KEY` (32 bytes
   aleatórios em Base64). Guarde a chave fora do DO; a troca exige reconexão.
4. Na Web, `OBG_KD_PUBLIC_ORIGIN` deve corresponder à origem do navegador.
   Em `/settings/calendar`, informe a chave Web e conecte a conta.

## Dados e segurança

O fluxo solicita `openid`, `email`, `https://www.googleapis.com/auth/calendar.events.readonly`
e `https://www.googleapis.com/auth/calendar.calendarlist.readonly`.
Inclui calendários legíveis, inclusive ocultos. Acesso apenas a livre/ocupado
não permite ler eventos. Não há edição de compromissos.

As operações de conexão e desconexão exigem a chave Web e a origem exata.
O callback público usa estado de uso único, cookie HttpOnly e PKCE. O State
valida assinatura, emissor, audiência, expiração, nonce e e-mail verificado.
Com domínio configurado, exige que tanto `hd` quanto o domínio do e-mail
correspondam ao valor configurado.
Os tokens ficam criptografados no DO. O alarme renova o acesso e sincroniza
os compromissos. Em caso de revogação, reconecte a conta. Aplicações externas
em modo de teste podem exigir nova autorização após sete dias.

A restrição é aplicada ao conectar uma conta; não revoga autorizações
existentes. Se mudar o domínio permitido, desconecte a conta atual e conecte
novamente para aplicar a nova regra.

Não registre códigos, query strings do callback, participantes, eventos ou
respostas do provedor. Para remover o acesso, desconecte no painel e confira
as autorizações na conta Google.
