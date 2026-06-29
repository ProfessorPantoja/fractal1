# Fractal Ultra

Gerador de fractais interativo para web e celular, inspirado no Ultra Fractal.
Renderiza na GPU (WebGL), com controle total por gestos e um painel de
parâmetros com ajuste fino.

## Funciona no celular

- **Pinça** — zoom
- **1 dedo** — arrastar (pan)
- **2 dedos girando** — rotacionar o fractal
- **Duplo toque** — centralizar no ponto tocado

No desktop: arrastar com o mouse (pan), roda do mouse (zoom).

## Funcionalidades desta versão (v1)

- **Fórmulas:** Mandelbrot, Julia, Burning Ship, Tricorn
- **Parâmetros por fórmula** com **ajuste fino** (slider + valor digitável +
  botões de passo configurável: 1 / 0.1 / 0.01 / 0.001 / 0.0001)
- **Cores:** 6 paletas com *smooth coloring* (degradê liso, sem anéis duros)
- **Variação e deslocamento de cor** ajustáveis
- **Iterações** ajustáveis (nível de detalhe)
- **Zoom profundo** — precisão estendida (emulação de "double" na GPU, ~46 bits)
  que liga automaticamente em mergulhos fundos para o fractal não virar borrão
  (fórmulas de potência 2: Mandelbrot, Julia, Burning Ship, Tricorn)
- **Iterações automáticas** — sobem com o zoom para revelar mais detalhe
- **Resolução adaptativa** — fluido ao mexer, nítido ao parar
- **Aleatorizar parâmetros** para descobrir formas novas
- **Salvar imagem** (PNG)
- **Leitura de coordenadas** (posição, zoom e rotação)

## Como rodar

É um site estático, sem build. Por usar módulos ES, precisa ser servido por
HTTP (abrir o arquivo direto via `file://` não funciona).

```bash
# na pasta do projeto
python3 -m http.server 8000
# depois abra http://localhost:8000 no navegador
```

Para usar no celular, hospede em qualquer servidor estático (ex.: GitHub Pages).

## Arquitetura (modular e expansível)

O código foi desenhado para crescer sem precisar reescrever nada:

| Arquivo | Responsabilidade |
|---|---|
| `js/formulas.js` | Registro de fórmulas (cada uma é um "plugin" com seu GLSL e parâmetros) |
| `js/palettes.js` | Paletas de cor procedurais (independentes da fórmula) |
| `js/camera.js`   | Estado de vista + conversão tela→plano complexo |
| `js/input.js`    | Gestos de toque/mouse (só mexe na câmera) |
| `js/renderer.js` | Gera e compila o shader WebGL a partir da fórmula |
| `js/ui.js`       | Monta o painel lendo os parâmetros da fórmula |
| `js/main.js`     | Liga tudo e mantém o estado central |

**Adicionar uma fórmula nova** = acrescentar um objeto em `js/formulas.js`.
Os sliders, o ajuste fino e o shader se ajustam sozinhos.

## Próximos passos (roadmap)

- Fórmula Newton e fórmulas personalizadas (digitadas pelo usuário)
- Presets de parâmetros salvos/compartilháveis
- Bookmarks de posições favoritas
- Animação de zoom automático (fly-through)
- Perturbação + aproximação por série (zoom ainda mais profundo, estilo Ultra Fractal)
- Atalhos de teclado no desktop (girar, zoom, ajuste fino)
