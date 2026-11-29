# MindHub

Aplicativo web de gestão pessoal e produtividade. O MindHub reúne ferramentas para organizar a rotina em uma única interface.

**Acesse:** https://matheustesthk.github.io/mindhub2.0/

## Recursos

- Dashboard com visão geral
- Gerenciamento de tarefas
- Controle de receitas e despesas
- Acompanhamento de hábitos
- Notas e ideias
- Timer Pomodoro
- Lista de desejos e metas de economia
- Aplicativo web progressivo (PWA), com suporte a instalação e cache para uso offline

## Tecnologias

- HTML5, CSS e JavaScript
- Tailwind CSS, carregado por CDN
- Chart.js para gráficos
- Font Awesome e Google Fonts
- Web App Manifest e Service Worker

O projeto é estático e não exige etapa de compilação ou instalação de dependências para ser executado.

## Executar localmente

Você pode abrir o `index.html` no navegador. Para testar com um servidor HTTP local, execute na pasta do projeto:

```bash
python -m http.server 8000
```

Depois, acesse http://localhost:8000.

## Dados

Os dados do aplicativo são armazenados no `localStorage` do navegador. Eles permanecem no navegador e dispositivo em que foram criados; limpar os dados do site ou trocar de navegador/dispositivo pode removê-los ou torná-los indisponíveis.

## Publicação

O site é publicado pelo GitHub Pages a partir dos arquivos estáticos do repositório. O arquivo `.nojekyll` na raiz desativa o processamento Jekyll, pois o projeto não utiliza esse gerador.
