# Autonomia Tank 300

Simulador de energia e combustível do GWM Tank 300 PHEV Flex 2027. App web instalável, sem servidor próprio, sem conta e sem internet depois do primeiro acesso. Projeto pessoal, sem vínculo com a GWM.

## Instalar

Abra o endereço do app:

- **iPhone (Safari):** Compartilhar → Adicionar à Tela de Início. Instale antes de criar o diário de bordo.
- **Android (Chrome):** menu ⋮ → Instalar app.
- **Computador (Chrome ou Edge):** ícone de instalar na barra de endereço.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `src/index.html`, `src/css/app.css` | Página e estilos |
| `src/js/base.js` | HTML sempre escapado, números e datas |
| `src/js/cofre.js` | Cifra, gravação, junção de duas janelas e backup |
| `src/js/motor.js` | Consumo, viagem, cidade, etanol, acampamento e aprendizado |
| `src/js/rota.js` | Google Maps, GPX, KML e mapas abertos |
| `src/js/telas.js`, `src/js/app.js` | Telas, ações, bloqueio e instalação |
| `src/pwa/` | Modo offline e manifesto |
| `ferramentas/montar.py` | Gera `docs/` (app no GitHub Pages) e `dist/artefato` (página no Claude) |
| `docs/` | App pronto. Não edite: é gerado |
| `amostra/` | Primeira versão, só para referência |

## Segurança

- Leituras, rotas e ajustes são cifrados no navegador com AES-256-GCM e ficam só no aparelho.
- A chave é aleatória e fica guardada duas vezes, embrulhada pela frase secreta (PBKDF2-SHA-256, 2 milhões de iterações) e pelo código de recuperação. Frase e código nunca são gravados.
- Sem a frase e sem o código, não há como recuperar os dados.
- Só origem e destino saem do aparelho, com permissão, para Photon (Komoot) e Valhalla (FOSSGIS).
- CSP sem scripts nem estilos embutidos, com Trusted Types. Nenhuma biblioteca externa.
- Tudo que entra (backup, CSV, GPX, KML, link) é conferido antes de usar.

Nunca versione backups nem leituras. O `.gitignore` já bloqueia os backups.

## Testes

```powershell
python -m http.server 8792 --bind 127.0.0.1
```

`http://127.0.0.1:8792/testes/` roda os testes automáticos.

## Publicar uma atualização

1. Edite em `src/`, numa branch `feature/...` ou `fix/...`.
2. Rode `python ferramentas/montar.py` (precisa do Pillow) e os testes.
3. Atualize o `CHANGELOG.md` e una à `main`. O GitHub Pages serve a pasta `docs/`.

Quem já instalou recebe o aviso “Há uma versão nova” ao abrir o app com internet.

## Dados

Ficha técnica da GWM para o Tank 300 PHEV Flex 2027. Fatores de terreno, pneus, teto e condução são estimativas, ajustadas pelas leituras. Mapas © colaboradores do OpenStreetMap.
