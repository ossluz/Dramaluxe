# 🎬 DramaLuxe

> Central pessoal de Dramas Asiáticos — C-Drama, K-Drama, J-Drama e Thai-Drama  
> Desenvolvido por **Saieso Seraos** · Em homenagem a Eliene, Lorhuan e Oliver LBS

O DramaLuxe organiza dramas asiáticos dublados e legendados em português em um só
lugar: busca, filtros por região, tipo, gênero e áudio, favoritos, histórico,
avaliações e continuar assistindo de onde parou.

## Como funciona

- Os vídeos são incorporados das plataformas e canais onde já estão publicados
  (YouTube, OK.ru, Dailymotion, Bilibili e Vimeo). O DramaLuxe não hospeda vídeos;
  todos os direitos pertencem aos respectivos canais e plataformas.
- Favoritos, histórico, avaliações e progresso ficam salvos no próprio aparelho.
- Perfis locais permitem separar o que cada pessoa da casa está assistindo.

## Estrutura

| Arquivo | Função |
|---|---|
| `index.html` | Casca do app |
| `assets/style.css` | Estilos visuais |
| `js/catalog.js` | Catálogo de séries e filmes |
| `js/player.js` | Player multi-plataforma |
| `js/ui.js` | Componentes visuais |
| `js/app.js` | Histórico, favoritos, avaliações, progresso e filtros |
| `js/profiles.js` / `js/avatars.js` | Perfis locais |
| `js/auth.js` / `js/welcome.js` | Login com Google e tela de boas-vindas |
| `sw.js` | Service worker (cache) |

## Estado do projeto

Projeto pessoal em reorganização (2026): limpeza de segurança, catálogo revisado
título a título com fontes verificadas e, depois, instalação como app (PWA).
