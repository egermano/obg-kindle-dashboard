# Telemetria real no servidor Linux

Copie [`scripts/telemetry.sh`](../scripts/telemetry.sh) para cada servidor que
você quer monitorar. Rode no **host**, não dentro de um container.

## Instalação

No Debian/Ubuntu, instale as dependências se necessário:

```sh
sudo apt install bash curl ca-certificates jq iproute2 util-linux coreutils
```

O instalador usa systemd. Sem systemd, é preciso ter um daemon `cron`/`crond`
ativo que leia `/etc/cron.d`. O instalador não altera o daemon do sistema.

```sh
# Opcional: veja o JSON coletado sem enviar nada.
bash telemetry.sh sample

# Faz o primeiro envio e agenda os próximos a cada minuto.
sudo bash telemetry.sh install
```

Informe a origem HTTPS da **aplicação web**, por exemplo
`https://dashboard.example` (substitua pelo seu domínio), e a chave `OBG_KD_API_KEY` quando
solicitado. A chave não aparece ao digitar. Não use o endpoint State, a chave
`OBG_KD_DO_API_KEY` nem o token de administração da Azion.

Abra **`/dashboard`** e procure pelo nome do servidor. A página pública `/`
continua mostrando apenas dados fictícios. Não é preciso cadastrar hosts nem
fazer outro deploy. Cada instalação gera um ID estável e o guarda com a URL e
a chave em `/etc/obg-kd-telemetry/config`, acessível só a root. Não copie esse
arquivo para outros hosts.

## Operação

```sh
sudo obg-kd-telemetry status               # estado do agendamento
sudo obg-kd-telemetry logs                 # envios e falhas recentes
sudo obg-kd-telemetry send-now             # envia uma amostra agora
sudo obg-kd-telemetry disable              # pausa envios agendados
sudo obg-kd-telemetry enable               # retoma envios agendados
sudo obg-kd-telemetry configure            # testa e salva nova URL/chave
sudo obg-kd-telemetry update ./telemetry.sh # usa um arquivo local revisado
sudo obg-kd-telemetry uninstall            # remove coletor, chave e agendamento
```

`disable` não cancela uma coleta em andamento nem bloqueia `send-now`.
`configure` faz um envio de teste mesmo com o agendamento pausado. `update`
preserva o ID, a configuração e o agendamento. `uninstall` não apaga os dados
já registrados no painel; o host passa a aparecer como `OFFLINE`. Se o cron
não escreve no journal, consulte o syslog pela tag `obg-kd-telemetry`.

## O que é medido

- **CPU e rede:** duas leituras separadas por cerca de um segundo. A rede soma
  as interfaces das rotas padrão IPv4/IPv6, sem repetir interfaces. Sem rota
  padrão, a taxa é zero. A unidade é MB/s, não Mbps.
- **Memória:** total menos memória disponível (`MemAvailable`), em GB decimais.
- **Discos:** até 64 volumes locais montados, sem repetir bind mounts. Montagens
  de rede, sistemas virtuais como `tmpfs` e imagens loop ficam de fora. Se um
  volume selecionado não puder ser medido, o coletor não envia uma lista parcial.

**Se o host alternar entre `ONLINE` e `OFFLINE`:** o painel marca `OFFLINE`
após 60 segundos sem receber dados. Como a coleta também roda a cada 60
segundos, atrasos de rede ou do agendador podem causar uma breve indicação de
`OFFLINE` mesmo com o coletor ativo. Confira os logs e o último envio.

Em caso de `401`/`403`, confira a chave web. Em caso de falha de conexão,
confira URL, DNS, relógio e certificados CA. O coletor não desativa a
validação TLS e tenta uma nova amostra no próximo minuto.
