# Painel no Kindle Touch (D01200)

O Kindle baixa as telas do servidor e alterna as imagens sem abrir o
navegador. Este guia pressupõe **acesso shell administrativo já
habilitado**. O procedimento de energia e a exibição ainda precisam ser
validados no aparelho físico com o seu firmware.

> [!WARNING]
> **Para uso contínuo, mantenha o Kindle na tomada** com carregador e cabo
> em bom estado, em local ventilado. O Kindle acordado e no Wi-Fi consome
> bateria mesmo quando a imagem e-ink parece parada. Não use bateria estufada
> e desligue o aparelho se houver aquecimento anormal. Carregar pela tomada
> também evita deixar o Kindle no modo de armazenamento USB.

## 1. Copiar o cliente

1. Conecte o Kindle ao Wi-Fi e confirme, em outro dispositivo, que o painel
   privado em `/dashboard` funciona com a chave web.
2. Copie [`apps/kindle/dashboard.sh`](../apps/kindle/dashboard.sh) para a raiz
   do armazenamento USB do Kindle. Ejete o armazenamento antes de rodar o cliente.
3. Obtenha um [FBInk para Kindle](https://github.com/NiLuJe/FBInk#how-do-i-install-this)
   com suporte a PNG e à opção `-i`. O exemplo usa um binário em
   `/var/local/obg-dashboard/fbink`; se ele já estiver instalado em outro
   caminho, use esse caminho no adaptador abaixo. Se copiar o binário via
   USB, mova-o para o diretório privado e dê permissão de execução com
   `chmod 700 /var/local/obg-dashboard/fbink`. O Kindle também precisa de
   `curl`, `awk`, `od` e `tr`.

No shell do Kindle:

```sh
umask 077
mkdir -p /var/local/obg-dashboard/cache
chmod 700 /var/local/obg-dashboard
cp /mnt/us/dashboard.sh /var/local/obg-dashboard/dashboard.sh
cd /var/local/obg-dashboard

cat >display.sh <<'EOF'
#!/bin/sh
exec /var/local/obg-dashboard/fbink -i "$1"
EOF
chmod 700 display.sh
```

Feche o KOReader e ajuste a orientação para paisagem pelo método disponível
no seu firmware. O painel envia PNGs de **800 × 600**. O adaptador não muda a
orientação do framebuffer: se a imagem ficar cortada ou girada, corrija a
orientação no teste manual antes de configurar o boot.

## 2. Configurar e testar uma tela

No mesmo diretório privado, crie `web.key` com um editor (`vi web.key`, se
disponível). Coloque **somente** a chave `OBG_KD_API_KEY` na primeira linha.
Não a coloque na URL, no histórico nem na partição USB. A chave web dá
acesso de leitura **e escrita**. Não use a chave State ou o token da Azion.
Antes de executar, substitua `https://dashboard.example` pela origem HTTPS
da **sua aplicação Web**, sem `/dashboard` ou barra final.

```sh
chmod 600 web.key

cat >run.sh <<'EOF'
#!/bin/sh
export OBG_KD_BASE_URL='https://dashboard.example'
export OBG_KD_API_KEY_FILE=/var/local/obg-dashboard/web.key
export OBG_KD_STATE_DIR=/var/local/obg-dashboard/cache
export OBG_KD_DISPLAY_COMMAND=/var/local/obg-dashboard/display.sh
exec sh /var/local/obg-dashboard/dashboard.sh "$@"
EOF
chmod 700 run.sh
sh run.sh --once
```

Confira se a imagem apareceu; um código de saída zero não comprova a exibição.
Em caso de erro TLS, confira data/hora, certificados CA e versão do `curl`.
Não use `curl -k` nem envie a chave por HTTP. Se houver `401`, confira a
chave web. Sem rede, o cliente reaproveita telas já baixadas; a primeira
execução precisa de conexão.

## 3. Manter o painel ativo

Teste se o `powerd` do firmware aceita desativar o protetor de tela via
[LIPC](https://kindlemodding.org/kindle-apps-and-services/):

```sh
lipc-set-prop com.lab126.powerd preventScreenSaver 1 &&
  sh /var/local/obg-dashboard/run.sh
```

Deixe o Kindle **na tomada** e verifique se o Wi-Fi permanece ligado e as
telas continuam mudando além do prazo normal de suspensão. Se o comando
falhar ou o Kindle ainda suspender, não configure o boot automático: a
alternativa depende da versão do firmware.

Para parar, pressione `Ctrl+C` no terminal e restaure o comportamento normal:

```sh
lipc-set-prop com.lab126.powerd preventScreenSaver 0
```

A última imagem pode continuar visível. Volte à tela inicial ou use o botão
de energia para que o Kindle redesenhe.

## 4. Iniciar no boot (opcional)

Só faça isso depois de validar o teste manual e confirmar que consegue
voltar ao shell (por exemplo, pelo USB networking já configurado). Use um
mecanismo de inicialização que seu firmware/mod ofereça. O repositório não
instala serviço no Kindle. Não substitua o job `framework` nem remonte a raiz
para seguir um exemplo de outro modelo.

Configure o mecanismo escolhido para chamar o seguinte **depois** que
`/mnt/us` e `powerd` estiverem disponíveis:

```sh
if [ -f /mnt/us/obg-dashboard.enabled ]; then
  lipc-set-prop com.lab126.powerd preventScreenSaver 1 &&
    sh /var/local/obg-dashboard/run.sh
fi
```

O serviço deve supervisionar o processo em primeiro plano, sem reinício
infinito. Não ponha o loop em um gancho síncrono que bloqueie o boot. Crie o
marcador com `touch /mnt/us/obg-dashboard.enabled` e reinicie uma vez para
verificar. Não rode o cliente manualmente em paralelo.

**Para voltar ao normal:** remova `obg-dashboard.enabled` via USB ou com
`rm -f /mnt/us/obg-dashboard.enabled`. Pare o serviço pelo mecanismo que o
iniciou e restaure `preventScreenSaver` para `0`. Se não conseguir parar pelo
shell, remova o marcador via USB e reinicie. Após uma parada forçada, só
remova a trava com `rmdir /var/local/obg-dashboard/cache/.lock` depois de
confirmar que não há instância de `dashboard.sh` rodando.
