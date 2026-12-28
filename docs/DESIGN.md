# Padrão visual BlockFrame para e-ink

O quadro tem **800 × 600 pixels em paisagem**. A prévia pode ser reduzida
no navegador; componha o slide nas dimensões originais.

- Reutilize `packages/dashboard/src/theme.ts` e `components/`. Use blocos de
  cantos retos, borda preta de 4 px e sombra sólida deslocada de 8 px.
- Use Inter pesada para números e títulos, Space Grotesk para rótulos e
  Noto Sans para o corpo. As fontes e licenças ficam em `apps/web/public/fonts`.
- Prefira texto grande, contraste alto e fundos em tons de cinza. Combine
  cores com texto ou símbolos. Preserve espaço para sombras, faixas e selos.
- Prefira flexbox e dimensões explícitas. Evite depender de JavaScript no
  aparelho, animações, CSS do navegador e fontes externas.
- Divida listas extensas em páginas antes de reduzir a fonte. Teste nomes longos,
  números grandes, acentos, dados ausentes, falha e última página incompleta.

Confira o PNG servido por `/api/slides/{id}` no painel autenticado.
Verifique se há cortes, sobreposição ou perda de contraste. A rotação física
do framebuffer é uma configuração separada do [Kindle](KINDLE.md).
