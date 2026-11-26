# Leonida --- Hierarquia geográfica relacionada

**Fonte principal:** mapa "The Great State of Leonida" enviado na
conversa.\
**Objetivo:** manter todos os locais conectados à sua região/condado,
sem forçar feições naturais, instalações ou rotas a serem "filhas" de
cidades ou bairros.

> **Confiabilidade:** os cinco Counties e vários rótulos são explícitos
> no mapa. Nem todos os nomes pequenos têm categoria ou limite definido.
> A classificação de "cidade/localidade", "bairro", "subdivisão" e a
> associação a um County pode ser inferida pela posição e pelo rótulo,
> portanto itens incertos estão marcados como **(a confirmar)**. Este
> documento é uma organização interpretativa do mapa, não uma
> confirmação oficial de lore.

------------------------------------------------------------------------

## 1. Modelo de relação

``` text
Leonida (State)
└── County
    ├── Subdivision (se houver)
    ├── Settlement (cidade/vila/localidade)
    │   └── Urban area (bairro/distrito/setor, se houver)
    ├── Geographic feature (ilha, baía, rio, lago, pântano etc.)
    └── Point of interest (parque, aeroporto, estabelecimento, instalação etc.)

Route (rodovia/rota)
└── Relaciona-se com os Counties e localidades que atravessa;
    não precisa ter um único County como pai.
```

**Princípio de relacionamento:** cada local deve ter um `county`/região
associado sempre que for possível inferir a localização no mapa. A
relação hierárquica (`parent`) é usada somente quando o local é
realmente uma subdivisão de outro (ex.: bairro → cidade). Elementos
naturais, POIs e vias ficam vinculados por relações de localização, não
necessariamente pela árvore `parent`.

------------------------------------------------------------------------

# 2. Leonida (State)

Leonida é o estado que contém todas as regiões do mapa.

## 2.1 Lummox County

### Subdivisões territoriais

-   South West Lummox County
-   East Lummox County

### Localidades / núcleos habitados

-   Bonanza
-   Grayson

### Bairros, áreas e rótulos menores

-   Moreau (área/localidade menor; categoria a confirmar)
-   Manifest Canyon (área/região)
-   MacKenzie Airfield (instalação; confirmar grafia)
-   Moreau (também aparece como nome associado à área/rio; verificar se
    o mapa indica uma localidade)

### Feições geográficas

**Ilhas e conjuntos insulares** - Featherstone Islands - Zephyr
Islands - Hyde Island - Saint Attaway Islands - Frampton Islands

**Baías / águas** - Okehilaha Bay - Partridge Bay - San Malao Bay -
Moreau River

### Pontos de interesse

-   Mount Kalaga National Park
-   MacAllister Gold Mine
-   Talisman Lakeside Resort

------------------------------------------------------------------------

## 2.2 Leonard County

### Subdivisões territoriais

-   North Leonard County
-   South Leonard County

### Localidades / núcleos habitados

-   Millport
-   Ambrosia
-   Belville
-   Waning Sands (categoria exata a confirmar; aparece como localidade
    destacada)

### Bairros, áreas e rótulos menores

-   East Lummox County (o rótulo fica próximo da fronteira; manter como
    subdivisão de Lummox, não de Leonard)
-   Vinewood Beach (área/praia; associação exata com County a confirmar)
-   Decor District (distrito/área; associação exata a confirmar)
-   Leaf Links (área, possivelmente campo de golfe; tipo a confirmar)

### Feições geográficas

**Ilhas** - Little Hardin Island - Penharche Isle (grafia a confirmar) -
Washington Island - Oldby Island

**Águas** - Lake Leonida - Millport Basin

### Pontos de interesse

-   Richard Barebone State Park
-   Mount Hikes Country Club
-   Washington Beach (praia/área; não tratar como cidade sem
    confirmação)

------------------------------------------------------------------------

## 2.3 Kelly County

### Subdivisões territoriais

-   North Kelly County
-   South Kelly County

### Localidades / núcleos habitados

-   Port Gellhorn
-   Capri

### Bairros, áreas e rótulos menores

-   Gellhorn (área/localidade menor; confirmar se é distinta de Port
    Gellhorn)
-   Frogswater (área/localidade)
-   Emerald Springs (área/localidade)
-   Big Pine (área/localidade)
-   Manifest Canyon (região; associação/limite a confirmar)

### Feições geográficas

**Ilhas e áreas insulares** - Draper Island - Crude Islands - Sandbars

**Águas e costa** - Draper Bay - Borrachero Sound - Capri Sound - Gulf
of Leonida

### Áreas naturais

-   Buckskin Swamp
-   Wild Hog Point

### Pontos de interesse

-   Father Scumps Red Apple Orchard
-   Thrillbilly Mud Club
-   Ambrosia Raceway Park
-   Ambrosia Raceway Association
-   Breakwater Quarry

------------------------------------------------------------------------

## 2.4 Vice-Dale County

### Subdivisões territoriais

-   West Vice-Dale County
-   South Vice-Dale (rótulo e categoria exata a confirmar)

### Localidades / núcleos habitados

-   Vice City
-   Vice Beach
-   Grassrivers
-   Hamlet

### Áreas urbanas / bairros / distritos

> A lista abaixo é uma associação provisória ao núcleo urbano de Vice
> City ou à área metropolitana. Confirmar limites e pertencimento antes
> de tratar como bairros oficiais.

-   Little Cuba
-   Downtown
-   Salton
-   Balsero
-   Rockridge
-   Crosstown
-   Bayside
-   Stockyard
-   La Perle
-   Decor District
-   Southside
-   Bluegrass
-   Port Vice City
-   Ocean Beach
-   Tequesta
-   Tequesta Retreat

### Feições geográficas

**Ilhas** - Catalan Island - Vespucci Island - Starfish Island - Waxman
Island - Dalton Island

**Keys** - Gloriana Key - Catalan Key

**Baías / águas** - Peacock Bay - Catalan Bay

### Pontos de interesse e instalações

-   VCIA --- Vice City International Airport
-   Salton Memorial Island (nome sugere ilha/memorial; categoria a
    confirmar)
-   Courtland Park
-   T.H. Pawn Station
-   Tequesta Community (rótulo pequeno; tipo a confirmar)

------------------------------------------------------------------------

## 2.5 Mariana County

### Subdivisões territoriais

-   Nenhuma subdivisão claramente identificada no mapa; não criar sem
    evidência.

### Localidades / núcleos habitados

-   Southwind
-   Key Lento
-   Watson Bay (associação ao County aproximada; verificar proximidade
    de divisa)

### Bairros, áreas e rótulos menores

-   Pelican Valley (região/área)
-   Paradise RV Park (POI, não bairro)
-   Bobcat (rótulo/localidade; categoria a confirmar)

### Feições geográficas

**Keys e ilhas** - Bobcat Key - Riquezas Keys - Goose Key - Permit
Keys - Maroon Key - Corsair Key - Shoeless Keys

**Águas** - Nehrling River - Bobcat Bight - Tidal Bay - Leonida Bay -
Gimbal Bay - Cottonmouth Lake (grafia/leitura a confirmar)

### Pontos de interesse e instalações

-   Boone Speedway
-   Mile Zero Air Station
-   Henry J. Edwards Airport
-   Hamlet Correctional Institution (próximo da divisa; County de
    localização a confirmar)

------------------------------------------------------------------------

# 3. Elementos que se relacionam com mais de um County

Esses elementos devem ser cadastrados uma única vez e associados a
vários Counties/localidades quando a extensão geográfica atravessar
fronteiras.

## 3.1 Águas e feições de grande extensão

-   Atlantic Ocean
-   Gulf of Leonida
-   Leonida Bay
-   Leonida Straits

## 3.2 Rodovias e rotas

Os números de rota visíveis no mapa: - 35 - 62 - 82 - 97 - 183 - 297 -
397 - 404 - 628 - 1A

A classificação (Interstate, State Route etc.) não deve ser preenchida
apenas pela leitura do número/escudo sem confirmação. Cada rota pode ser
associada a múltiplos Counties, settlements e POIs que atravessa.

------------------------------------------------------------------------

# 4. Relações sugeridas para um banco de dados

## 4.1 Hierarquia (`parent_id`)

Use para relações de subordinação territorial/urbana confirmadas:

``` text
Leonida
├── Lummox County
│   ├── Bonanza
│   ├── Grayson
│   ├── South West Lummox County
│   └── East Lummox County
├── Leonard County
│   ├── Millport
│   ├── Ambrosia
│   ├── Belville
│   ├── Waning Sands (provisório)
│   ├── North Leonard County
│   └── South Leonard County
├── Kelly County
│   ├── Port Gellhorn
│   ├── Capri
│   ├── North Kelly County
│   └── South Kelly County
├── Vice-Dale County
│   ├── Vice City
│   │   └── Urban areas (associação provisória)
│   ├── Vice Beach
│   ├── Grassrivers
│   ├── Hamlet
│   ├── West Vice-Dale County
│   └── South Vice-Dale
└── Mariana County
    ├── Southwind
    ├── Key Lento
    └── Watson Bay (provisório)
```

## 4.2 Relação de localização (`located_in`)

Usar para relacionar feições geográficas e POIs a County, Settlement,
Urban Area ou outro local, sem transformar a relação em hierarquia
administrativa.

Exemplos:

  Elemento                      `located_in` / associação proposta
  ----------------------------- ----------------------------------------------------------
  VCIA                          Vice-Dale County; área urbana de Vice City (a confirmar)
  Catalan Island                Vice-Dale County (provisório)
  Mount Kalaga National Park    Lummox County (provisório)
  Richard Barebone State Park   Leonard County (provisório)
  Draper Island                 Kelly County (provisório)
  Buckskin Swamp                Kelly County (provisório)
  Mile Zero Air Station         Mariana County (provisório)
  Henry J. Edwards Airport      Mariana County (provisório)
  T.H. Pawn Station             Vice-Dale County; área urbana a confirmar
  Rodovia 97                    Counties e localidades ao longo do percurso (múltiplos)

------------------------------------------------------------------------

# 5. Tipos (`type`) recomendados

Use uma lista controlada de tipos, sem confundir o tipo com a relação
hierárquica:

  `type`                 Significado
  ---------------------- --------------------------------------------------
  `state`                Estado
  `county`               Condado
  `county_subdivision`   Subdivisão de condado
  `settlement`           Cidade, vila ou núcleo habitado
  `urban_area`           Bairro, distrito ou setor urbano
  `region`               Área/região sem status administrativo confirmado
  `island`               Ilha
  `archipelago`          Arquipélago/conjunto de ilhas
  `key`                  Key/ilha costeira
  `bay`                  Baía
  `sound`                Sound/estuário/braço de mar
  `river`                Rio
  `lake`                 Lago
  `swamp`                Pântano
  `beach`                Praia
  `park`                 Parque
  `airport`              Aeroporto
  `airfield`             Aeródromo
  `poi`                  Ponto de interesse
  `business`             Estabelecimento/negócio
  `facility`             Instalação
  `route`                Rodovia/rota

------------------------------------------------------------------------

# 6. Campos recomendados

  Campo                    Uso
  ------------------------ --------------------------------------------------
  `id`                     Identificador único
  `name`                   Nome exibido
  `type`                   Tipo do local
  `parent_id`              Pai hierárquico, quando aplicável
  `located_in_id`          Local/County onde está situado, quando aplicável
  `related_location_ids`   Outras relações geográficas (pode ser N:N)
  `confidence`             `explicit`, `inferred` ou `unverified`
  `source`                 Fonte do nome/posição
  `notes`                  Observações, dúvidas e contexto

**Sugestão:** relações N:N devem ser permitidas. Uma rodovia, rio, baía
ou área natural pode estar relacionada a mais de um County. Uma
instalação pode estar dentro de um County e também ser associada a uma
cidade próxima, sem que isso signifique que ela esteja
administrativamente subordinada à cidade.

------------------------------------------------------------------------

# 7. Pendências de validação

1.  Confirmar se as localidades destacadas são cidades, vilas ou
    comunidades.
2.  Validar quais nomes menores são bairros de Vice City, Vice Beach ou
    de outra localidade.
3.  Confirmar os limites de County e relações de locais perto das
    divisas.
4.  Conferir grafia de nomes pequenos (ilhas, parques, instalações e
    áreas).
5.  Confirmar rótulos ambíguos como Waning Sands, Grassrivers, Hamlet,
    Southwind, Key Lento, Watson Bay, Gellhorn e Bobcat.
6.  Revisar associações provisórias antes de marcar
    `confidence = explicit`.

------------------------------------------------------------------------

## Regra final de organização

-   **County**: divisão administrativa principal; contém localidades e
    subdivisões quando confirmadas.
-   **Settlement**: núcleo habitado dentro de um County.
-   **Urban area**: bairro/distrito ligado a uma localidade urbana
    quando confirmado.
-   **Natural feature**: ilha, baía, rio, lago, pântano, praia etc.;
    fica relacionado ao County/região, mas não precisa ser filho de uma
    cidade.
-   **POI / facility / business**: ponto de interesse, instalação ou
    estabelecimento; associado ao County e, quando apropriado, à
    localidade ou bairro onde está.
-   **Route**: entidade independente com relações a todas as áreas
    atravessadas.

Essa abordagem mantém **todos os elementos relacionados
geograficamente**, mas não cria uma hierarquia artificial entre coisas
que possuem naturezas diferentes.
