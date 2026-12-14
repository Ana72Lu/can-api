# Can Games API

A **Can Games API** é uma API REST desenvolvida em JavaScript com Node.js e Express. Ela reúne informações de jogos e ofertas por meio das APIs da [CheapShark](https://www.cheapshark.com/api) e da [Steam Store](https://store.steampowered.com/api), disponibilizando os dados em um formato organizado para consumo pelo front-end.

Além da consulta ao catálogo, a API oferece funcionalidades de cadastro e autenticação de usuários, carrinho, lista de desejos, biblioteca e pedidos. O projeto tem finalidade acadêmica e utiliza armazenamento temporário em memória, sem banco de dados.

🔗 **Acesse a API:** [https://api-can.arisesystem.com.br/](https://api-can.arisesystem.com.br/). Para verificar se ela está em funcionamento, acesse [`/health`](https://api-can.arisesystem.com.br/health).

---

## 🎮 Funcionalidades

- Consulta e pesquisa de jogos, com filtros, paginação e ordenação.
- Exibição de preços, descontos, imagens, gêneros, avaliações e detalhes dos jogos.
- Cadastro, login, logout e gerenciamento do perfil de usuário.
- Gerenciamento de carrinho e lista de desejos.
- Consulta da biblioteca e registro da última vez em que um jogo foi executado.
- Finalização simulada de pedidos, com inclusão dos jogos comprados na biblioteca.
- Proteção de rotas, validação de dados e tratamento padronizado de erros.

---

## 🛠️ Tecnologias

| Tecnologia | Utilização |
|---|---|
| JavaScript (ES Modules) | Linguagem e organização dos módulos |
| Node.js 20+ | Ambiente de execução |
| Express 4 | Criação do servidor e das rotas HTTP |
| CheapShark API | Consulta de ofertas, preços e informações de vendas |
| Steam Store API | Consulta de detalhes, imagens, gêneros, plataformas e informações complementares dos jogos |
| JSON Web Token (`jsonwebtoken`) | Geração e verificação de tokens de autenticação |
| `bcryptjs` | Hash e verificação de senhas |
| `dotenv` | Leitura das variáveis de ambiente |
| `cors`, `helmet` e `express-rate-limit` | Configurações básicas de segurança e controle de requisições |
| Jest e Supertest | Testes automatizados |
| ESLint e Prettier | Análise e formatação do código |
| Nodemon | Reinicialização automática durante o desenvolvimento |
| Docker | Execução da API em contêiner no servidor de produção |
| Portainer | Gerenciamento dos contêineres no servidor |
| Cloudflare Tunnel (`cloudflared`) | Publicação da API na internet, com HTTPS |

### Servidor de produção

Em produção, a API é executada em um contêiner Docker em um servidor caseiro, junto com o front-end, e os contêineres são gerenciados pelo Portainer. A publicação na internet é feita pelo Cloudflare Tunnel: o `cloudflared`, em execução no servidor, mantém uma conexão de saída com a Cloudflare, que disponibiliza a API em `https://api-can.arisesystem.com.br` com HTTPS. Dessa forma, não é necessário abrir portas no roteador nem expor o endereço IP do servidor.

As instruções estão na seção [Execução com Docker](#execução-com-docker).

---

## 📁 Estrutura do projeto

```text
can-api/
├── src/
│   ├── config/          # Configurações e variáveis de ambiente
│   ├── controllers/     # Controladores das requisições HTTP
│   ├── middlewares/     # Autenticação, validação e tratamento de erros
│   ├── models/          # Modelos e estruturas de armazenamento
│   ├── routes/          # Definição dos endpoints
│   ├── services/        # Regras de negócio e integrações externas
│   ├── utils/           # Funções auxiliares
│   ├── app.js           # Configuração da aplicação Express
│   ├── data.js          # Acesso aos dados em memória
│   └── server.js        # Inicialização do servidor
├── tests/               # Testes automatizados
├── .dockerignore        # Arquivos que ficam fora da imagem Docker
├── .env                 # Variáveis de ambiente (criado localmente)
├── .gitignore
├── Dockerfile           # Imagem de produção da API
├── eslint.config.js
├── jest.config.js
├── nodemon.json
├── package.json
└── package-lock.json
```

---

## 🏗️ Arquitetura e Integrações

A Can Games API consulta duas fontes externas e combina os dados recebidos para disponibilizar informações de jogos, ofertas e preços.

```mermaid
graph TD
    CS["<b>CheapShark API</b><br/>Ofertas e preços dos jogos"] --> API["<b>Can Games API</b><br/>Node.js + Express"]
    SS["<b>Steam Store API</b><br/>Detalhes dos jogos"] --> API
```

### APIs utilizadas

- **[CheapShark API](https://www.cheapshark.com/api):** fornece ofertas e preços. A integração consulta a loja Steam (`storeID=1`) e utiliza informações como preço, economia/desconto e identificador do jogo na Steam, quando disponível.
- **[Steam Store API](https://store.steampowered.com/api):** complementa os dados dos jogos por meio do endpoint `appdetails`, com informações como descrição, desenvolvedores, publicadoras, gêneros, imagens, plataformas, idiomas, requisitos e preço regional, quando disponível.

A API combina e normaliza os dados recebidos antes de utilizá-los nas respostas. As consultas externas são armazenadas em cache temporário por 10 minutos para reduzir chamadas repetidas.

---

## 🔐 Autenticação, armazenamento e limitações

### Autenticação

A autenticação utiliza **JWT (JSON Web Token)**. Após o login, a API gera um token assinado com o segredo configurado em `JWT_SECRET`. Nas rotas protegidas, o cliente deve enviá-lo no cabeçalho:

```http
Authorization: Bearer <token>
```

As senhas são armazenadas como hash, utilizando `bcryptjs` com fator de custo 12. A senha original não é armazenada. Além da verificação da assinatura e da validade do JWT, a API verifica se o token ainda está registrado no controle de sessões mantido em memória.

O token vale pelo tempo definido em `JWT_EXPIRES_IN` (7 dias por padrão). Cada login registra o token no controle de sessões. O logout (`DELETE /api/sessions`) remove o token desse controle, então ele deixa de funcionar antes de expirar. A exclusão da conta remove todas as sessões do usuário. Um token com assinatura válida, mas fora do controle de sessões, recebe `401` com a mensagem "Sessão inválida ou expirada. Entre novamente."

### Armazenamento

Não há integração com banco de dados. A API é um projeto acadêmico, com foco na integração com a CheapShark e a Steam Store e nas regras da loja, e a persistência ficou fora do escopo. Por isso, a API funciona sem nenhum serviço além do próprio Node.js.

Os dados permanecem em estruturas JavaScript na memória do processo Node.js: os da loja em `src/models/store.js`, e o cache em `src/services/externalGamesService.js`.

| Dado | Estrutura em memória |
|---|---|
| Usuários | Lista de contas, com o hash da senha. |
| Sessões | Mapa do token para o usuário e o horário do login. |
| Carrinhos, listas de desejos e bibliotecas | Um mapa por coleção, do usuário para os jogos dele. |
| Pedidos | Lista de pedidos, com os totais por moeda. |
| Cache das APIs externas | Respostas da CheapShark e da Steam Store, guardadas por até 10 minutos. |

**Consequência:** ao parar ou reiniciar o servidor, os dados armazenados em memória são perdidos. Isso inclui contas cadastradas, hashes de senha, sessões, carrinhos, listas, bibliotecas, pedidos e cache. O armazenamento não é compartilhado entre diferentes instâncias do servidor.

Para os clientes, isso significa que, depois de um reinício (em produção, a cada nova implantação, que recria o contêiner), o token salvo no site ou no app desktop recebe `401`. O site e o app desktop encerram a sessão ao receber esse status, e o usuário precisa criar a conta de novo. Os pacotes de instalação dos jogos não são afetados, porque são arquivos em `games-distros/`, e não dados em memória.

### Limitações e regras de negócio

- **Finalidade acadêmica:** a API é uma implementação demonstrativa, não um serviço de produção.
- **Sem persistência:** não utiliza banco de dados nem grava os dados das funcionalidades da loja em disco.
- **Dependência externa:** a consulta de ofertas e detalhes depende da disponibilidade e das respostas da CheapShark e da Steam Store.
- **Cache temporário:** os resultados externos ficam em cache por até 10 minutos. Na listagem de jogos, `onSale` é `true` por padrão; use `onSale=false` para solicitar resultados sem restringir a ofertas.
- **Preços e moedas:** a Steam em BRL gera `priceInCents` em centavos de real. Quando o preço vem da CheapShark em USD, o valor é multiplicado por `100`, mas não convertido para BRL. O objeto `price.currency` informa a moeda original.
- **Biblioteca:** jogos só são adicionados após a finalização de um pedido. Não existem endpoints para adicionar ou remover jogos diretamente da biblioteca.
- **Pagamento:** a finalização do pedido é simulada. Nenhuma cobrança ou transação financeira real é realizada.
- **Testes:** os testes automatizados existentes não cobrem necessariamente todos os endpoints e cenários. As funcionalidades sem cobertura devem ser verificadas manualmente.

---

## 🔌 Endpoints

A API utiliza o protocolo HTTP e retorna os dados no formato JSON. A URL-base padrão para execução local é:

```text
http://localhost:4000
```

Todas as rotas funcionais, exceto `/health`, utilizam o prefixo `/api`.

**Sobre a autenticação:**
- **Pública:** não exige token.
- **Obrigatória:** exige um JWT válido no cabeçalho `Authorization`.
- **Opcional:** funciona sem token, associando os dados ao visitante (`guest`); com um token válido, associa os dados ao usuário autenticado.

Nas requisições com corpo JSON, informe o cabeçalho `Content-Type: application/json`.

### Visão geral

| Recurso | Método e endpoint | Autenticação | Finalidade |
|---|---|---|---|
| Health check | `GET /health` | Pública | Verificar se a API está ativa. |
| Jogos | `GET /api/games` | Pública | Listar, pesquisar e filtrar jogos e ofertas. |
| Jogos | `GET /api/games/:identifier` | Pública | Consultar os detalhes de um jogo. |
| Carrinho | `GET /api/cart` | Opcional | Consultar os itens do carrinho. |
| Carrinho | `POST /api/cart` | Opcional | Adicionar um jogo ao carrinho. |
| Carrinho | `DELETE /api/cart/:gameId` | Opcional | Remover um jogo do carrinho. |
| Lista de desejos | `GET /api/wishlist` | Opcional | Consultar a lista de desejos. |
| Lista de desejos | `POST /api/wishlist` | Opcional | Adicionar um jogo à lista. |
| Lista de desejos | `DELETE /api/wishlist/:gameId` | Opcional | Remover um jogo da lista. |
| Lista de desejos | `PATCH /api/wishlist/:gameId` | Opcional | Alterar a posição de um jogo na lista. |
| Biblioteca | `GET /api/library` | Obrigatória | Consultar os jogos adquiridos. |
| Biblioteca | `PATCH /api/library/:gameId` | Obrigatória | Atualizar a data da última execução. |
| Biblioteca | `GET /api/library/packages` | Obrigatória | Listar os instaladores dos jogos adquiridos. |
| Biblioteca | `GET /api/library/:gameId/package` | Obrigatória | Baixar o pacote de instalação de um jogo adquirido. |
| Usuários | `POST /api/users` | Pública | Cadastrar uma conta. |
| Usuários | `GET /api/users/me` | Obrigatória | Consultar o próprio perfil. |
| Usuários | `PATCH /api/users/:id` | Obrigatória | Atualizar o próprio perfil. |
| Usuários | `DELETE /api/users/:id` | Obrigatória | Excluir a própria conta. |
| Sessões | `POST /api/sessions` | Pública | Realizar login e obter um JWT. |
| Sessões | `DELETE /api/sessions` | Obrigatória | Encerrar a sessão atual. |
| Pedidos | `GET /api/orders` | Obrigatória | Consultar os próprios pedidos. |
| Pedidos | `POST /api/orders` | Obrigatória | Finalizar uma compra simulada. |

### Health check

Verifica se o servidor está em execução. Não exige autenticação.

```http
GET /health
```

Uma resposta bem-sucedida indica que a API está operacional.

### Jogos

As rotas de jogos integram informações da CheapShark e da Steam Store. A listagem permite paginação, pesquisa, filtros e ordenação.

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/games` | Retorna uma lista de jogos e ofertas. |
| `GET` | `/api/games/:identifier` | Retorna os detalhes pelo Steam App ID numérico ou por título/slug textual localizado nos resultados da CheapShark. |

**Parâmetros de consulta de `GET /api/games`:**

| Parâmetro | Descrição | Exemplo |
|---|---|---|
| `page` | Índice da página, começando em `0`. O padrão é `0`; valores negativos são ajustados para `0`. | `page=0` |
| `limit` | Quantidade máxima de jogos solicitada por página. O padrão é `60` e o valor é limitado ao intervalo de `1` a `60`. | `limit=24` |
| `search` | Pesquisa por título na CheapShark. | `search=counter` |
| `onSale` | Define se a consulta deve retornar apenas ofertas (`true`, padrão) ou também jogos fora de promoção (`false`). | `onSale=false` |
| `genre` | Filtra localmente os resultados pelo nome ou identificador do gênero. A comparação ignora diferenças entre maiúsculas, minúsculas e acentos, normalizando o texto. | `genre=action` |
| `sort` | Ordena localmente os resultados da página por preço crescente (`price-asc`) ou percentual de desconto decrescente (`discount-desc`). | `sort=price-asc` |

**Exemplos de requisição:**

```http
GET /api/games?page=0&limit=24&onSale=true
GET /api/games?search=counter
GET /api/games?genre=action
GET /api/games?sort=price-asc
GET /api/games?sort=discount-desc
GET /api/games/570
```

**Observações sobre a listagem:**
- A CheapShark fornece a página de resultados; os filtros de gênero e a ordenação são aplicados pela API localmente sobre essa página, e não sobre todo o catálogo.
- Portanto, ao combinar `genre` ou `sort` com paginação, a seleção/ordenação considera apenas os jogos retornados para a página solicitada.
- `pagination.count` informa quantos jogos foram retornados após o filtro local, não o total de jogos existentes no catálogo.
- `onSale` é encaminhado à consulta CheapShark. Quando omitido, assume `true`.

As respostas dos endpoints de jogos incluem o campo `source`, que identifica as fontes consultadas: `["CheapShark", "Steam Store"]`. Na listagem (`GET /api/games`), a resposta contém `data` (lista de jogos), `pagination` (metadados da página) e `source`. Na consulta individual (`GET /api/games/:identifier`), a resposta contém `data` (detalhes do jogo) e `source`.

A listagem retorna informações resumidas normalizadas, como identificação, título, descrição resumida, desenvolvedores, lançamento, gêneros/tags, imagens, preços, desconto, promoção e resumo de avaliações.

A consulta individual acrescenta os seguintes campos, quando disponíveis nas fontes externas:

| Campo | Descrição |
|---|---|
| `features` | Recursos/categorias de jogo identificados a partir das categorias da Steam. |
| `accessibilityFeatures` | Recursos de acessibilidade reconhecidos pela API, representados por identificadores normalizados. |
| `categories` | Categorias da Steam, cada uma com `id` e `name`. |
| `minimumWindowsRequirements` / `recommendedWindowsRequirements` | Texto dos requisitos mínimos e recomendados para Windows/PC. |
| `minimumMacRequirements` / `recommendedMacRequirements` | Texto dos requisitos mínimos e recomendados para macOS. |
| `minimumLinuxRequirements` / `recommendedLinuxRequirements` | Texto dos requisitos mínimos e recomendados para Linux. |
| `ageRating` | Classificação etária DEJUS, quando fornecida pela Steam. |
| `ageRatingSteam` | Classificação etária original da Steam, contendo `requiredAge` (idade mínima exigida) e `contentDescriptorIds` (IDs dos descritores de conteúdo). |
| `ageRatingDescriptors` | Descritores associados à classificação DEJUS. |
| `platforms` | Plataformas suportadas identificadas: `windows`, `macos` e/ou `linux`. |
| `languages` | Idiomas informados pela Steam, com indicação de áudio quando detectada. |
| `images` | URLs de imagens como cabeçalho, cápsulas e fundos (`header`, `capsule`, `capsuleSmall`, `background`, `backgroundRaw`). |
| `aboutSections` | Seção textual “Sobre o jogo”, contendo título e descrição limpa de HTML. |
| `reviews` | Resumo de avaliações CheapShark/Steam e Metacritic, incluindo texto, percentual, quantidade e URL Metacritic quando disponíveis. |
| `deal` | Metadados da oferta CheapShark, incluindo IDs, percentual de economia e URL de redirecionamento. |

A resposta detalhada também disponibiliza `description` (texto limpo) e `descriptionHtml` (descrição original em HTML), `screenshots`, `developers` e `publishers`. Campos dependentes de dados externos podem ser `null` ou arrays vazios quando a fonte não fornece informação.

**Observações sobre preços:**
- `price.current` e `price.original` representam valores na unidade da moeda indicada em `price.currency`.
- Quando a Steam fornece um preço regional em BRL, `priceInCents` recebe o preço final da Steam em centavos de real.
- Na ausência de preço da Steam em BRL, o serviço utiliza `salePrice` da CheapShark multiplicado por `100`. Nesse caso, `price.currency` é `USD` e `priceInCents` corresponde a centavos de dólar, não a centavos de real. Não é realizada conversão cambial.
- Jogos gratuitos possuem `priceInCents` igual a `0`.
- **Atenção à integração com carrinho e pedidos:** `priceInCents` representa centavos da moeda indicada em `price.currency`. O carrinho aceita moedas diferentes, mas os pedidos não realizam conversão cambial.

### Carrinho

Permite consultar, adicionar e remover jogos do carrinho. A autenticação é opcional.

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/cart` | Consulta os itens do carrinho. |
| `POST` | `/api/cart` | Adiciona um jogo ao carrinho. |
| `DELETE` | `/api/cart/:gameId` | Remove um jogo do carrinho pelo identificador. |

**Adicionar um jogo — `POST /api/cart`:**

```http
POST /api/cart
Content-Type: application/json
```

Corpo da requisição:

```json
{
  "game": {
    "id": "570",
    "title": "Dota 2",
    "priceInCents": 0,
    "price": {
      "current": 0,
      "currency": "BRL"
    }
  }
}
```

O objeto `game` deve conter, no mínimo, `id` e `title`. Para participar da finalização de um pedido, também deve possuir um `priceInCents` inteiro e não negativo, além da moeda correspondente em `price.currency`, quando disponível.

**Consultar o carrinho:**

```http
GET /api/cart
```

**Remover um jogo:**

```http
DELETE /api/cart/570
```

Quando a requisição é feita sem token, o carrinho pertence ao visitante (`guest`). Quando é feita com um JWT válido, os itens são associados ao usuário autenticado.

### Lista de desejos

Permite organizar os jogos que o usuário ou visitante pretende adquirir futuramente. A autenticação é opcional.

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/wishlist` | Consulta a lista de desejos. |
| `POST` | `/api/wishlist` | Adiciona um jogo à lista. |
| `DELETE` | `/api/wishlist/:gameId` | Remove um jogo da lista. |
| `PATCH` | `/api/wishlist/:gameId` | Altera a posição de um jogo na lista. |

**Adicionar um jogo — `POST /api/wishlist`:**

O corpo utiliza a mesma estrutura do cadastro de um item no carrinho:

```json
{
  "game": {
    "id": "570",
    "title": "Dota 2",
    "priceInCents": 0
  }
}
```

**Consultar a lista:**

```http
GET /api/wishlist
```

**Alterar a posição — `PATCH /api/wishlist/:gameId`:**

```http
PATCH /api/wishlist/570
Content-Type: application/json
```

```json
{
  "position": 0
}
```

**Remover um jogo:**

```http
DELETE /api/wishlist/570
```

Assim como no carrinho, os dados são associados ao visitante quando não há token e ao usuário quando há autenticação válida.

### Biblioteca

A biblioteca reúne os jogos adquiridos pelo usuário. Todas as rotas exigem autenticação.

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/library` | Consulta os jogos da biblioteca. |
| `PATCH` | `/api/library/:gameId` | Atualiza a data da última execução (`lastPlayedAt`). |
| `GET` | `/api/library/packages` | Lista os instaladores dos jogos da biblioteca. |
| `GET` | `/api/library/:gameId/package` | Baixa o pacote `.zip` de instalação de um jogo da biblioteca. |

**Consultar a biblioteca:**

```http
GET /api/library
Authorization: Bearer <token>
```

**Registrar ou atualizar a última execução:**

```http
PATCH /api/library/570
Authorization: Bearer <token>
```

A biblioteca possui uma regra de negócio específica: jogos só podem ser adicionados após a finalização de uma compra aprovada. Por isso, não existem endpoints `POST /api/library` ou `DELETE /api/library/:gameId`. A inclusão é realizada pelo serviço de pedidos, e os jogos não podem ser removidos diretamente da biblioteca.

Os registros da biblioteca contêm informações como o identificador do jogo, a data de aquisição (`addedAt`) e a data da última execução (`lastPlayedAt`).

#### Instaladores dos jogos

Os jogos da biblioteca podem ser instalados e abertos pelo app desktop da Can. Os pacotes ficam na pasta `games-distros/`, descritos no catálogo `games-distros/packages.json`:

```json
[
  {
    "gameId": "*",
    "title": "Mindustry",
    "version": "160.8",
    "platform": "windows-x64",
    "file": "Mindustry-160.8-windows-x64.zip",
    "executable": "Mindustry.exe",
    "url": "https://github.com/Ana72Lu/can-api/releases/download/mindustry-160.8/Mindustry-160.8-windows-x64.zip",
    "sha256": "c1c8421f3eac8c3cf5a1a8ab91de9a0318e1c795f6127d9259057cf0e2dd20d5"
  }
]
```

`file` é o nome do `.zip` dentro de `games-distros/`, e `executable` é o caminho do programa que abre o jogo, relativo à raiz do `.zip`. `url` e `sha256` dizem de onde baixar o `.zip` e como conferi-lo (veja "Publicar um pacote", abaixo). O catálogo é lido a cada requisição, então um pacote novo passa a valer sem reiniciar a API.

`gameId` pode ser o id de um jogo ou `*`. Os jogos da loja não têm pacotes de verdade, então a entrada `*` serve de demonstração: qualquer jogo comprado sem instalador próprio instala o Mindustry. Uma entrada com o id do jogo vale mais que a `*`.

**Listar os instaladores disponíveis:**

```http
GET /api/library/packages
Authorization: Bearer <token>
```

A resposta traz um item para cada jogo comprado que tem pacote (o próprio ou o `*`) com o `.zip` na pasta. `gameId` é o jogo da biblioteca, e `title` é o jogo que o pacote contém:

```json
{
  "data": [
    {
      "gameId": "292030",
      "title": "Mindustry",
      "version": "160.8",
      "platform": "windows-x64",
      "executable": "Mindustry.exe",
      "fileName": "Mindustry-160.8-windows-x64.zip",
      "sizeInBytes": 123456789,
      "sha256": "..."
    }
  ]
}
```

O `sha256` permite que o app confira se o download chegou inteiro antes de instalar.

**Baixar o pacote:**

```http
GET /api/library/1127400/package
Authorization: Bearer <token>
```

A resposta é o próprio `.zip`, com `Content-Length` e suporte a `Range`. Se o jogo não estiver na biblioteca, a API responde `403`; se o jogo não tiver instalador, ou se o arquivo não estiver na pasta, responde `404`.

**Publicar um pacote:** os arquivos `.zip` não vão para o Git, porque o GitHub recusa arquivos acima de 100 MB (o do Mindustry tem 118 MB). Eles ficam anexados a uma release do GitHub, que aceita arquivos de até 2 GB:

1. Crie uma release no repositório (para o Mindustry, a tag `mindustry-160.8`) e anexe o `.zip`.
2. No catálogo, aponte `url` para o arquivo da release e informe o `sha256` do `.zip` (no Windows: `certutil -hashfile arquivo.zip SHA256`).
3. Reconstrua a imagem. O `Dockerfile` roda `scripts/download-game-packages.js`, que baixa os pacotes que faltam e confere o SHA-256.

Se o download falhar, o build segue com um aviso, e a API sobe sem o pacote (o app mostra "Tentar de novo" na biblioteca). Se o SHA-256 não conferir, o build para, porque o arquivo pode ter sido trocado. Um `.zip` que já esteja em `games-distros/` não é baixado de novo. Para baixar os pacotes na execução local, use `npm run packages:download`.

O código-fonte do jogo, em `games-distros/source/`, não entra na imagem.

### Usuários

Gerencia o cadastro e os dados da conta. As operações de consulta, atualização e exclusão exigem autenticação e são restritas ao próprio usuário.

| Método | Endpoint | Autenticação | Descrição |
|---|---|---|---|
| `POST` | `/api/users` | Pública | Cadastra um novo usuário. |
| `GET` | `/api/users/me` | Obrigatória | Consulta o perfil autenticado. |
| `PATCH` | `/api/users/:id` | Obrigatória | Atualiza os dados do próprio perfil. |
| `DELETE` | `/api/users/:id` | Obrigatória | Exclui a própria conta e os dados associados. |

**Cadastrar usuário — `POST /api/users`:**

```http
POST /api/users
Content-Type: application/json
```

```json
{
  "fullName": "Usuário de Teste",
  "nickname": "teste123",
  "birthDate": "2000-01-15",
  "address": "Rua de Teste, 123",
  "email": "teste@exemplo.com",
  "password": "CanGames123"
}
```

Todos os campos são obrigatórios. O nome deve ter pelo menos 3 caracteres; o apelido, de 3 a 20 caracteres, usando letras sem acento (A-Z e a-z), números, sublinhado (_) ou hífen (-); o e-mail deve ter um formato válido; e o endereço não pode estar vazio. A senha deve possuir pelo menos oito caracteres, incluindo letras e números. A data de nascimento deve ser válida e indicar idade mínima de 13 anos. E-mail ou apelido já cadastrados são rejeitados com 409 Conflict.

**Consultar o próprio perfil:**

```http
GET /api/users/me
Authorization: Bearer <token>
```

**Atualizar o perfil — `PATCH /api/users/:id`:**

```http
PATCH /api/users/ID_DO_USUARIO
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "fullName": "Usuário Atualizado",
  "nickname": "novoapelido",
  "address": "Nova Rua, 456",
  "email": "novoemail@exemplo.com"
}
```

A atualização é parcial: envie apenas os campos que deseja alterar. Os campos permitidos são `fullName`, `nickname`, `address` e `email`; campos omitidos permanecem inalterados. Campos não permitidos, incluindo `password`, `passwordHash` e `birthDate`, são rejeitados com `400`. Os campos enviados passam pelas validações de perfil: nome com pelo menos três caracteres, apelido com 3 a 20 caracteres (letras sem acento, números, `_` ou `-`), e-mail válido e endereço não vazio. E-mail ou apelido já pertencentes a outra conta são rejeitados com `409`.

**Excluir a própria conta:**

```http
DELETE /api/users/ID_DO_USUARIO
Authorization: Bearer <token>
```

A exclusão remove a conta e os dados associados mantidos pela aplicação.

### Sessões

Responsável pelo login e pelo encerramento da sessão autenticada.

| Método | Endpoint | Autenticação | Descrição |
|---|---|---|---|
| `POST` | `/api/sessions` | Pública | Realiza login e retorna um JWT. |
| `DELETE` | `/api/sessions` | Obrigatória | Encerra a sessão atual. |

**Login — `POST /api/sessions`:**

```http
POST /api/sessions
Content-Type: application/json
```

```json
{
  "email": "teste@exemplo.com",
  "password": "CanGames123"
}
```

Em caso de credenciais válidas, a resposta contém um token JWT e os dados públicos do usuário. O token deve ser utilizado nas demais requisições protegidas.

Exemplo simplificado da estrutura de resposta:

```json
{
  "data": {
    "token": "<token>",
    "user": {
      "id": "uuid",
      "fullName": "Usuário de Teste",
      "nickname": "teste123",
      "email": "teste@exemplo.com"
    }
  }
}
```

**Logout — `DELETE /api/sessions`:**

```http
DELETE /api/sessions
Authorization: Bearer <token>
```

O logout invalida a sessão mantida em memória e retorna `204 No Content`.

### Pedidos

Gerencia a consulta e a finalização de compras. As duas rotas exigem autenticação.

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/orders` | Consulta os pedidos do usuário autenticado. |
| `POST` | `/api/orders` | Finaliza a compra simulada dos jogos do carrinho. |

**Finalizar compra — `POST /api/orders`:**

```http
POST /api/orders
Authorization: Bearer <token>
Content-Type: application/json
```

Corpo da requisição:

```json
{
  "gameIds": ["570"],
  "paymentMethod": "pix"
}
```

Os métodos de pagamento aceitos são:
- `credit-card`
- `debit-card`
- `boleto`
- `pix`
- `bank-deposit`

A API verifica se os identificadores enviados correspondem exatamente aos jogos presentes no carrinho e valida o método de pagamento. Após a validação, a compra é aprovada de maneira simulada e as seguintes operações são realizadas:

1. Criação do pedido com identificador no formato `CAN-XXXXXX`;
2. Agrupamento dos preços por moeda, sem conversão cambial;
3. Inclusão dos jogos adquiridos na biblioteca;
4. Remoção dos jogos comprados da lista de desejos;
5. Esvaziamento do carrinho.

A resposta inclui `totalsByCurrency`, contendo o total em cada moeda encontrada no carrinho. Para um pedido com uma única moeda, os campos `total` e `currency` são preenchidos com os valores correspondentes. Para moedas misturadas, `total` e `currency` ficam como `null`, e os valores devem ser obtidos de `totalsByCurrency`.

**Exemplo de pedido com moedas misturadas:**

```json
{
  "total": null,
  "currency": null,
  "totalsByCurrency": [
    {
      "currency": "BRL",
      "totalInCents": 2599,
      "total": 25.99
    },
    {
      "currency": "USD",
      "totalInCents": 1999,
      "total": 19.99
    }
  ]
}
```

**Consultar os pedidos:**

```http
GET /api/orders
Authorization: Bearer <token>
```

> **Importante:** o processo de pagamento é inteiramente simulado para fins acadêmicos. Nenhuma cobrança, integração com gateway ou transação financeira real é realizada.

### Fluxo básico de utilização

Para testar as principais funcionalidades em sequência:

1. Consulte os jogos em `GET /api/games`.
2. Cadastre uma conta em `POST /api/users`.
3. Faça login em `POST /api/sessions` e copie o JWT retornado.
4. Envie jogos ao carrinho com `POST /api/cart`.
5. Consulte ou organize a lista de desejos com os endpoints de `/api/wishlist`.
6. Finalize a compra com `POST /api/orders`, enviando o JWT.
7. Consulte os jogos adquiridos em `GET /api/library`.
8. Consulte o histórico de compras em `GET /api/orders`.

Para as rotas protegidas, envie o token no cabeçalho `Authorization: Bearer <token>`.

---

## 🚀 Instalação e execução local

### Pré-requisitos

- **Node.js:** versão 20 ou superior.
- **npm:** instalado junto com o Node.js.
- **Git:** opcional, caso queira clonar o repositório.
- **Conexão com a internet:** necessária para consultar as APIs CheapShark e Steam Store.

### 1. Obter o projeto

Clone o repositório e entre na pasta:

```bash
git clone https://github.com/Ana72Lu/can-api.git
cd can-api
```

Se você baixou os arquivos ZIP, extraia-os e abra um terminal na pasta do projeto.

### 2. Instalar as dependências

```bash
npm install
```

### 3. Configurar as variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto, no mesmo nível do `package.json`:

```env
PORT=4000
NODE_ENV=development
FRONTEND_ORIGIN=http://localhost:3000
JWT_SECRET=COLE_AQUI_UM_SEGREDO_FORTE
JWT_EXPIRES_IN=7d
CHEAPSHARK_BASE_URL=https://www.cheapshark.com/api/1.0
STEAM_STORE_BASE_URL=https://store.steampowered.com/api
CHEAPSHARK_USER_AGENT=CanGamesAPI/1.0 (academic project)
TRUST_PROXY=0
```

Gere um segredo aleatório para `JWT_SECRET` com o Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copie o valor gerado e substitua `COLE_AQUI_UM_SEGREDO_FORTE` no `.env`.

**Atenção:** não publique o arquivo `.env` nem compartilhe o `JWT_SECRET`. Não utilize o segredo de exemplo em um ambiente de produção. O projeto possui um segredo de fallback apenas para desenvolvimento; em produção, a aplicação exige que `JWT_SECRET` seja configurado.

`FRONTEND_ORIGIN` deve corresponder à origem do front-end. Se houver mais de uma origem autorizada, informe-as separadas por vírgula.

`GAME_PACKAGES_DIR` é opcional e troca a pasta dos instaladores dos jogos. Sem ele, a API usa `games-distros/`, na raiz do projeto.

`TRUST_PROXY` informa quantos proxies ficam na frente da API. Na execução local, utilize `0`. Atrás do Cloudflare Tunnel, utilize `1`. Dessa forma, o limite de requisições considera o IP de cada usuário, e não o IP do `cloudflared`, compartilhado por todos.

### 4. Iniciar o servidor

Modo de desenvolvimento, com reinicialização automática:

```bash
npm run dev
```

Modo normal:

```bash
npm start
```

Por padrão, a API ficará disponível em `http://localhost:4000`. Para verificar seu funcionamento, acesse:

```text
http://localhost:4000/health
```

Uma resposta com `status: "ok"` indica que o servidor está operacional.

### Execução com Docker

O `Dockerfile` gera a imagem de produção da API. Em produção, essa imagem é construída pelo `docker-compose.yml` do [repositório do front-end](https://github.com/Wesley-Sousa-Dev/can), que também inicia o front-end e o Cloudflare Tunnel. As instruções estão na seção "Deploy no servidor" do README do front-end.

---

## 📜 Comandos disponíveis

| Comando | Descrição |
|---|---|
| `npm install` | Instala as dependências do projeto. |
| `npm run dev` | Inicia o servidor com Nodemon. |
| `npm start` | Inicia o servidor sem reinicialização automática. |
| `npm run packages:download` | Baixa os pacotes de jogos do catálogo que faltam em `games-distros/`. |
| `npm test` | Executa os testes automatizados implementados. |
| `npm run test:watch` | Executa os testes em modo de observação. |
| `npm run lint` | Verifica problemas no código com ESLint. |
| `npm run lint:fix` | Corrige automaticamente problemas corrigíveis pelo ESLint. |
| `npm run format` | Formata os arquivos com Prettier. |
| `npm run format:check` | Verifica a formatação sem modificar os arquivos. |

---

## 🙏 Créditos

### Mindustry

O jogo que a Can instala, como demonstração, para qualquer jogo comprado é o **Mindustry**, criado por **Anuken** ([github.com/Anuken](https://github.com/Anuken)) e pela comunidade do projeto. Todos os créditos do jogo são dele.

- Código-fonte: [github.com/Anuken/Mindustry](https://github.com/Anuken/Mindustry)
- Releases: [github.com/Anuken/Mindustry/releases](https://github.com/Anuken/Mindustry/releases)
- Versão distribuída: [v8 Build 160.8](https://github.com/Anuken/Mindustry/releases/tag/v160.8)
- Licença: [GNU GPL v3.0](https://github.com/Anuken/Mindustry/blob/master/LICENSE)

O pacote `Mindustry-160.8-windows-x64.zip` traz o `Mindustry.jar` oficial da release, sem nenhuma alteração, empacotado com o `jpackage` em um `Mindustry.exe` com o Java embutido, para abrir sem instalar o Java. O pacote inclui a licença GPL v3.0 e um arquivo de créditos. O código-fonte correspondente está na release oficial e em `games-distros/source/`.

O Java embutido é o [Eclipse Temurin 17](https://adoptium.net/), da Eclipse Adoptium, distribuído sob a licença GPL v2 com Classpath Exception.

A Can é um projeto acadêmico e não tem vínculo com o autor do jogo.