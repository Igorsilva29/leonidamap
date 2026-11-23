# Leonida Map

Mapa interativo de Leonida **só com a base** (sem itens) — estilo **in-game Day**, a família visual do MapGenie.

Fan project — **não afiliado** à Rockstar, MapGenie ou IGN.

## Por que não as tiles do MapGenie?

O MapGenie serve arte própria em `tiles.mapgenie.io` (day/night). Isso é CDN proprietário deles (guia oficial IGN).

A alternativa pública mais próxima é o set **`day`** do [GTADB](https://map.gtadb.org): captura do mapa pause in-game, pirâmide CC BY 4.0.

## Como rodar

```bash
npm install
npm run dev
```

Abra `http://127.0.0.1:5173`. O Vite faz proxy de `/gtadb-tiles` (o CDN bloqueia hotlink de localhost).

## Produção

```bash
npm run mirror:tiles -- --set day
```

Depois: `VITE_TILES_BASE_URL=/tiles` e sirva `public/tiles/day/`.
