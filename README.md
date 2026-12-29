# Autonomia Tank 300

Simulador de energia e combustível do GWM Tank 300 PHEV Flex 2027. Funciona offline e sem conta.

- `src/`: código do app. `montar.py` gera `dist/app` (instalável) e `dist/artefato` (página no Claude).
- `testes/`: abra `testes/` num servidor local (`python -m http.server`) para rodar a bateria.
- `amostra/`: primeira versão, só para referência.

## Colocar no ar
Envie o conteúdo de `dist/app` para uma hospedagem estática com HTTPS. `_headers` vale para Netlify e Cloudflare Pages.
O endereço é público, mas só contém o programa: leituras e rotas ficam cifradas em cada aparelho.

## Segurança
- Dados cifrados com AES-256-GCM; chave embrulhada por frase secreta e código de recuperação (PBKDF2-SHA-256).
- Todo HTML passa por `h` + `poe()`, com Trusted Types. CSP sem scripts nem estilos embutidos e sem terceiros.
- Tudo que entra (backup, CSV, GPX, KML, link) é validado por `limpaD`, `lerTexto` e `lerArquivo`.
- Só saem do aparelho origem e destino, com permissão, para Photon e Valhalla (OpenStreetMap).

## Branches
`main` recebe cada funcionalidade por merge de uma branch `feat/...` ou `fix/...`.
