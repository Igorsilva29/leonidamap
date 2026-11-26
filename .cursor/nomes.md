from pathlib import Path
import pypandoc

content = r"""# Leonida — Hierarquia geográfica

> **Fonte:** mapa ilustrado “The Great State of Leonida” enviado na conversa.  
> **Critério:** a estrutura abaixo organiza os nomes conforme a hierarquia que o próprio mapa permite inferir. O mapa identifica explicitamente cinco *Counties*, mas não fornece uma legenda administrativa completa para todas as localidades. Por isso, termos como cidade, bairro, distrito e região são usados com cautela. Quando o status não é explícito, o item aparece como **localidade/área** ou **sub-região a confirmar**.

## 1. Estado

- **Leonida** — estado fictício que engloba todo o território representado.

## 2. Divisão administrativa principal: Counties

O mapa destaca cinco condados:

1. **Lummox County**
2. **Leonard County**
3. **Kelly County**
4. **Vice-Dale County**
5. **Mariana County**

> Os nomes “County” são a divisão administrativa mais clara do mapa. As localidades e áreas abaixo foram associadas ao condado pela posição geográfica em que aparecem. A associação é aproximada quando uma área fica junto a uma divisa.

## 3. Hierarquia territorial por County

### 3.1 Lummox County

**Localidades/núcleos nomeados**
- Bonanza
- Grayson

**Subdivisões indicadas no mapa**
- South West Lummox County
- East Lummox County

**Áreas, comunidades ou pontos nomeados**
- Moreau
- MacKenzie Airfield
- Mount Kalaga National Park
- Featherstone Islands
- Hyde Island
- Saint Attaway Islands
- Frampton Islands
- Partridge Bay
- Okehilaha Bay
- San Malao Bay

**Observação:** as ilhas e baías são elementos geográficos associados à área costeira de Lummox; não são bairros nem municípios.

### 3.2 Leonard County

**Localidades/núcleos nomeados**
- Millport
- Ambrosia
- Belville
- Waning Sands

**Subdivisões indicadas no mapa**
- North Leonard County
- South Leonard County

**Áreas, comunidades ou pontos nomeados**
- Richard Barebone State Park
- Little Hardin Island
- Vinewood Beach
- Leaf Links
- Deco District
- Washington Island
- Banshee Isle
- Millport Basin
- Lake Leonida

**Observação:** “Waning Sands” aparece como uma localidade destacada, mas o mapa não esclarece se é cidade, bairro ou distrito. “Vinewood Beach” e “Leaf Links” devem ser tratados como áreas/pontos de interesse até confirmação adicional.

### 3.3 Kelly County

**Localidades/núcleos nomeados**
- Port Gellhorn
- Capri

**Subdivisões indicadas no mapa**
- North Kelly County
- South Kelly County

**Áreas, comunidades ou pontos nomeados**
- Draper Island
- Manifest Canyon
- Gellhorn
- Frogswater
- Wild Hog Point
- Buckskin Swamp
- Emerald Springs
- Big Pine
- Breakwater Quarry
- Belpoint

**Ilhas, águas e áreas costeiras próximas**
- Zephyr Islands
- Crude Islands
- Sandbars
- Draper Bay
- Borrachero Sound
- Capri Sound
- Gulf of Leonida

**Observação:** Draper Island é identificada como ilha no próprio nome; Port Gellhorn e Capri são núcleos nomeados no mapa. “Gellhorn” aparece como rótulo de área menor e não deve ser automaticamente tratado como outro município.

### 3.4 Vice-Dale County

**Localidades/núcleos nomeados**
- Vice City
- Vice Beach
- Hamlet
- Grassrivers
- Watson Bay

**Subdivisões indicadas no mapa**
- West Vice-Dale County
- South Vice-Dale County

**Bairros, setores ou áreas urbanas nomeadas**
- Little Cuba
- Bayside
- Rockridge
- Crosstown
- Salton
- Southside
- Stockyard
- Ocean Beach
- Ocean Drive
- Port VC
- Tisha-Wocka
- Sickleway
- La Perla
- Peacock Beach
- Catalan Bay
- Catalan Island
- Tequesta
- Tequesta Retreat
- Gloriana Key
- Olaton Island

**Outras áreas e pontos nomeados**
- VCIA (aeroporto identificado no mapa)
- Balsero
- South Vice-Dale
- Vinewood Beach (na zona costeira próxima à divisa com Leonard County)

**Observação:** Vice City e Vice Beach são os grandes núcleos urbanos destacados. Os rótulos menores listados como bairros/setores são uma leitura funcional da concentração urbana e não uma confirmação oficial de limites de bairro. Alguns nomes costeiros podem ser ilhas, praias ou áreas, não bairros.

### 3.5 Mariana County

**Localidades/núcleos nomeados**
- Southwind
- Key Lento
- Watson Bay (próximo à transição entre Mariana e Vice-Dale; associação aproximada)

**Áreas, comunidades ou pontos nomeados**
- Pelican Valley
- Mile Zero Air Station
- Bobcat
- Corsair Key
- Shoeless Keys
- Abisho Key
- Maroon Key
- Permit Keys
- Riquezas Keys
- Goose Key
- Cayo? (rótulo pequeno, leitura incerta; não usar como nome confirmado)

**Áreas aquáticas próximas**
- Leonida Bay
- Gimbal Bay
- Leonida Straits

**Observação:** Southwind e Key Lento aparecem como localidades destacadas na cadeia de ilhas ao sul. O mapa não define se são cidades, vilas ou comunidades. “Mile Zero Air Station” é uma instalação, não uma localidade administrativa.

## 4. Elementos geográficos que não devem entrar como cidades ou bairros

### 4.1 Ilhas, Keys e arquipélagos

- Featherstone Islands
- Hyde Island
- Saint Attaway Islands
- Frampton Islands
- Zephyr Islands
- Little Hardin Island
- Draper Island
- Crude Islands
- Sandbars
- Washington Island
- Catalan Island
- Olaton Island
- Gloriana Key
- Corsair Key
- Shoeless Keys
- Abisho Key
- Maroon Key
- Permit Keys
- Riquezas Keys
- Goose Key
- Belpoint

### 4.2 Parques, reservas, pântanos e áreas naturais

- Mount Kalaga National Park
- Richard Barebone State Park
- Buckskin Swamp
- Pelican Valley
- Wild Hog Point

### 4.3 Baías, golfos, sons, estreitos, lagos e bacias

- Atlantic Ocean
- Gulf of Leonida
- Leonida Bay
- Okehilaha Bay
- Partridge Bay
- San Malao Bay
- Draper Bay
- Borrachero Sound
- Capri Sound
- Millport Basin
- Lake Leonida
- Leonida Straits
- Gimbal Bay
- Catalan Bay

### 4.4 Instalações e pontos de interesse

- VCIA — aeroporto (sigla mostrada no mapa)
- Mile Zero Air Station
- MacKenzie Airfield
- Breakwater Quarry

## 5. Infraestrutura viária identificada

O mapa mostra escudos/identificadores de rotas e rodovias:

- 35
- 62
- 82
- 97
- 183
- 297
- 397
- 404
- 628
- 1A

A imagem não oferece informação suficiente para atribuir com segurança a classificação oficial de cada via (interstate, state route etc.) apenas pelo número. Para uma base de dados, mantenha inicialmente o campo `route_number` e deixe `route_type` como não confirmado.

## 6. Modelo de hierarquia recomendado

Para cadastrar o mundo de Leonida sem misturar divisões administrativas com feições geográficas, use entidades separadas:

```text
Leonida (estado)
└── County (condado)
    ├── Subdivision (subdivisão territorial, quando indicada)
    ├── Settlement (cidade, vila ou localidade)
    │   └── Urban area (bairro, distrito ou setor urbano)
    ├── Natural feature (ilha, baía, rio, lago, pântano etc.)
    └── Point of interest (parque, aeroporto, instalação, atração etc.)
```

### Exemplo de cadastro

```text
Leonida
└── Vice-Dale County
    ├── Settlement: Vice City
    │   ├── Urban area: Little Cuba
    │   ├── Urban area: Bayside
    │   ├── Urban area: Rockridge
    │   └── Urban area: Crosstown
    ├── Settlement: Vice Beach
    ├── Settlement: Hamlet
    ├── Natural feature: Catalan Island
    └── Point of interest: VCIA
```

O exemplo ilustra a estrutura de dados recomendada; a relação exata de cada área urbana com uma cidade deve ser validada antes de ser considerada definitiva.

## 7. Campos recomendados para uma base de dados

| Campo | Finalidade | Exemplo |
|---|---|---|
| `name` | Nome oficial exibido | Vice City |
| `type` | Tipo de entidade | settlement |
| `parent_id` | Entidade territorial superior | Vice-Dale County |
| `county_id` | Condado associado | Vice-Dale County |
| `status` | Grau de confirmação | map_label / inferred |
| `notes` | Observações e ambiguidades | Núcleo urbano destacado |
| `source` | Origem da informação | Leonida Map Poster |

### Vocabulário controlado para `type`

- `state` — estado
- `county` — condado
- `county_subdivision` — subdivisão de condado
- `settlement` — cidade, vila ou localidade
- `urban_area` — bairro, distrito ou setor urbano
- `island` — ilha
- `archipelago` — arquipélago
- `key` — ilha/ilhota de cadeia costeira
- `bay` — baía
- `sound` — braço de mar/estuário
- `lake` — lago
- `river` — rio
- `swamp` — pântano
- `park` — parque
- `airport` — aeroporto ou instalação aérea
- `poi` — ponto de interesse
- `route` — rodovia ou rota

## 8. Pendências de validação

Antes de tratar esta hierarquia como definitiva, é necessário confirmar:

1. Se Bonanza, Grayson, Millport, Port Gellhorn, Ambrosia, Belville, Waning Sands, Capri, Vice City, Vice Beach, Grassrivers, Hamlet, Southwind, Watson Bay e Key Lento são formalmente cidades, vilas ou localidades.
2. Quais rótulos menores são bairros e quais são comunidades, regiões, praias ou pontos de interesse.
3. Os limites exatos entre os cinco condados.
4. A associação de localidades próximas às divisas, especialmente Watson Bay e Vinewood Beach.
5. A grafia dos rótulos muito pequenos, que podem exigir uma imagem em resolução superior.

---

**Regra de modelagem:** o condado deve ser o pai administrativo das localidades quando essa relação estiver confirmada. Bairros devem ser filhos de uma cidade/localidade, e ilhas, parques, baías e instalações devem ser cadastrados como feições geográficas ou pontos de interesse — não como cidades ou bairros. Quando a relação não estiver comprovada pelo mapa, registre-a como inferida ou pendente de validação.
"""

out = "/mnt/data/Leonida_hierarquia_geografica.md"
pypandoc.convert_text(content, "md", format="md", outputfile=out, extra_args=["--standalone"])
print(out, Path(out).stat().st_size)
