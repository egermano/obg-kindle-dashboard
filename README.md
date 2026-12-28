# Painel para Kindle antigo

Transforme um Kindle com tela e-ink em um painel de relógio, clima, agenda,
servidores e limites de uso. A Azion gera imagens PNG em **800 × 600**.
O Kindle baixa as imagens e alterna as telas sem abrir o navegador.

![Demonstração acelerada dos slides no Kindle](docs/assets/kindle-demo.gif)

**Protótipo:** a referência é o Kindle Touch D01200 com acesso administrativo
ao shell, HTTPS e FBInk. A exibição no aparelho físico e os alarmes no ambiente
nativo da Azion ainda precisam de validação. Veja os [requisitos do Kindle](docs/KINDLE.md)
antes de criar recursos.

## Experimentar no computador

Faça um fork ou clone o projeto. Na raiz, com Node.js 22 atualizado e pnpm 10:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Abra [localhost:3000](http://localhost:3000). A demonstração usa apenas dados
fictícios e funciona sem conta na Azion.

## Publicar seu painel

Em um **clone novo**, siga o [guia de instalação na Azion](docs/DEPLOYMENT.md).
O primeiro passo com a CLI configurada é:

```sh
pnpm run setup meu-painel
```

O script prepara dois projetos e gera chaves locais. Configure-as na Azion,
publique primeiro o State e depois a Web. Não publique os vínculos originais
do repositório. Abra `/dashboard` com sua chave Web e
[teste uma tela no Kindle](docs/KINDLE.md).

## Personalizar

- [Escolher slides e configurar variáveis](docs/CONFIGURACAO.md)
- [Mudar a cidade](docs/WEATHER.md) · [Google Agenda e restrições de acesso](docs/GOOGLE_CALENDAR.md)
- [Monitorar servidores Linux](docs/TELEMETRY.md) · [Entender as métricas](docs/HOMELAB.md)
- Limites de uso: [OpenAI](docs/OPENAI.md) · [z.ai](docs/ZAI.md) · [Claude](docs/CLAUDE.md)
- [Criar slides com a skill](.agents/skills/criar-slide/SKILL.md) · [Padrão visual](docs/DESIGN.md)

[Arquitetura](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Persistência](docs/PERSISTENCE.md)
· [Contribuir](CONTRIBUTING.md) · [Segurança](SECURITY.md) · [Licença MIT](LICENSE)
