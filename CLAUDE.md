# Leonida Map

Mapa interativo de Leonida (Vite + Leaflet). Código em `src/`, entrada em `index.html` e `src/main.js`.

## Regra geral: orientação manual

Quando o usuário pedir "orientações", "direção" ou "passo a passo" de uma tarefa, ele quer implementar **manualmente, para aprender**. Nesse caso **não edite os arquivos do projeto**. Apenas oriente:

- Para cada alteração, informe o **arquivo**, a **linha exata** (leia o arquivo antes para confirmar o número), se é inserir, substituir ou remover, e o **código completo**.
- Explique brevemente o porquê de cada bloco.
- Se houver mais de um bloco no **mesmo arquivo**, ordene de **baixo para cima** (maior linha primeiro), para que as linhas dos passos seguintes não se desloquem.
- Passos em ordem lógica entre arquivos, com uma verificação ao final.

Só edite os arquivos se o usuário pedir explicitamente para você implementar.

## Painel esquerdo "Explorar"

Painel sobreposto no canto esquerdo do mapa, minimizável, que lista as localizações e leva o mapa até o item clicado. v1: duas abas, **Locais** (nomes agrupados por condado, com busca e filtro por tipo) e **Marcadores**.

**Regra:** toda região, nome ou marcador adicionado, renomeado ou removido também deve aparecer ou atualizar nesse painel. Ao criar um novo tipo de item, ligue-o ao painel pelo `onChange` do respectivo manager (`labels`, `markers`, `regions`).

Nota técnica: `labels.onChange` (`src/labels.js`) aceita um único callback e precisa virar uma lista de listeners para o painel poder se registrar sem sobrescrever o editor.
