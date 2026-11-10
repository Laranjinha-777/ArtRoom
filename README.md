# ArtRoom

Uma galeria de arte em forma de TV antiga. Cada sala publicada vira um canal: uma imagem criada a partir do modelo oficial do site, acompanhada de uma música escolhida pelo artista.

**Site no ar: [artroom.com.br](https://artroom.com.br)**

![TV antiga com o nome ArtRoom na tela](public/og-image.jpg)

## O que dá para fazer

- Trocar de canal na TV, em ordem sorteada e sem repetir salas já vistas.
- Criar conta, montar um perfil com foto, cor e redes sociais.
- Publicar salas com imagem PNG e música do YouTube ou SoundCloud.
- Curtir salas e acompanhar as mais curtidas da semana e do mês em Destaques.
- Compartilhar links que mostram a miniatura da sala ou do perfil no WhatsApp e em outros apps.
- Denunciar salas, com um painel de moderação para a equipe.
- Receber doações pelo Ko-fi, que liberam recompensas no perfil.

## Tecnologias

| Parte | O que usa |
| --- | --- |
| Interface | React 19, Vite 6 e CSS puro, sem biblioteca de rotas ou de componentes |
| Banco, login e arquivos | Supabase (PostgreSQL, Auth e Storage) |
| Miniaturas de compartilhamento | Vercel Functions e `sharp` |
| Doações | Supabase Edge Function (Deno) recebendo o webhook do Ko-fi |
| Hospedagem | Vercel |

## Decisões técnicas

**As regras ficam no banco.** O site não depende do navegador para proteger os dados. Row Level Security, permissões por coluna, gatilhos e políticas de Storage definem o que cada conta pode fazer, inclusive o limite de 20 salas por dia. A validação na tela existe só para dar uma resposta mais rápida a quem usa.

**Miniaturas em um site de página única.** Apps como o WhatsApp não executam JavaScript, então não enxergariam os dados de cada sala. O `vercel.json` identifica esses robôs e os envia a funções em `/api`, que devolvem o título e uma imagem JPEG leve. Quem visita continua recebendo o site normal.

**Doações sem dados desnecessários.** O webhook confere o token de verificação com comparação em tempo constante e descarta o e-mail de quem doou antes de gravar. Se o Ko-fi reenviar um aviso, a doação não é contada duas vezes.

**Proteções do site.** Cabeçalhos contra clickjacking, bloqueio de redirecionamento externo após o login e limites nas funções de imagem para evitar abuso.

## Como rodar

Precisa de Node.js e de um projeto no Supabase.

```bash
npm install
cp .env.example .env
npm run dev
```

Preencha o `.env` com a URL e a chave pública do seu projeto e aplique as migrações de `supabase/migrations` nele. As funções de `/api` só rodam na Vercel ou com `vercel dev`.

## Organização

```text
src/components   telas e peças da interface
src/api          chamadas ao Supabase
src/hooks        estado compartilhado (sessão, perfil, canais)
src/lib          regras e utilitários
api              funções das miniaturas de compartilhamento
supabase         migrações do banco e webhook de doações
```

## Testes

O projeto ainda não tem testes automatizados. As regras de permissão foram verificadas com simulações de usuários comuns no banco, em transações desfeitas ao final, e as telas foram testadas no navegador. Testes automatizados são o próximo passo.

## Como foi feito

Criei o ArtRoom com o apoio do [Claude Code](https://claude.com/claude-code), uma ferramenta de programação com IA. A ideia, o visual, as regras do site, as decisões de produto e os testes são meus, e o código foi escrito em conjunto com a ferramenta.

## Licença

Código publicado para consulta. Todos os direitos reservados, veja [LICENSE](LICENSE).
