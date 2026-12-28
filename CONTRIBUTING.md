# Como contribuir

Comece pela [arquitetura](docs/ARCHITECTURE.md). Ao criar slides, siga o
[padrão visual](docs/DESIGN.md) e a [skill](.agents/skills/criar-slide/SKILL.md).
Use dados fictícios e não inclua credenciais nem IDs de infraestrutura do seu fork.

Na raiz, com a [CLI da Azion configurada](docs/DEPLOYMENT.md):

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm test:e2e
pnpm --filter @obg/kindle check
```

Para mudanças no State, rode também `pnpm test:azion`. Descreva o que testou
e inclua o PNG real para mudanças visuais. Alterações no aparelho devem ser
opcionais e reversíveis. Informe modelo, firmware e procedimento de recuperação.
Relate vulnerabilidades conforme [SECURITY.md](SECURITY.md).

As contribuições seguem a [licença MIT](LICENSE).
