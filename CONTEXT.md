# Contexto: Sistema Heladería (continuación)

## Qué es
Clon de mi "Sistema Inventario" (FastAPI + React + Postgres + Docker, con Caddy para HTTPS) para adaptarlo a una heladería.
Repo: https://github.com/jhaybermelo/Sistema-Heladeria.git (rama main, remoto origin ya configurado).
Carpeta local: C:\Users\Jhayber\Software\SistemaHeladeria
El repo original (SistemaInventario) no se toca.

## Lo que ya tiene el código (sirve tal cual)
- Ventas/POS: Sale, SaleItem (snapshot de precio/costo), POS.tsx, historial.
- Fiados: Customer, CustomerCredit, CreditPayment (abonos parciales; pending/partial/paid).
- Caja: CashSession (apertura/cierre/diferencia) y CashExpense (gastos).
- Compras a proveedores: Purchase / PurchaseItem.
- Reportes, usuarios/roles, notificaciones, import CSV.
- Product tiene stock entero, barcode, categoría y `attributes` JSONB (comentado para {sabor, tamaño}).
- Sale.payment_method hoy: cash | card | transfer.

## Lo que falta para heladería
1. Medios de pago: agregar Nequi y Daviplata.
2. Productos preparados (ensalada de frutas, helado en copa, malteadas): hoy Product solo maneja stock entero. Fase 1: campo `track_stock` (bool, default true); si es false el POS vende sin descontar stock.
3. Categorías iniciales de heladería (helados, ensaladas, bebidas, toppings).
4. Renombrar el proyecto a "Heladería" (títulos, textos, nombre de BD/contenedores).
5. Fase 2 (después): insumos y recetas — `quantity` decimal + unidad de medida (kg, litros, unidades), tablas Ingredient y RecipeItem, y que sale_service descuente insumos al vender. Así se calcula costo y ganancia por ensalada.

Plan acordado: empezar por Fase 1 y dejar las recetas para después (pendiente de confirmar).

## Despliegue
- El sistema de fútbol corre en un droplet de DigitalOcean con docker-compose.prod.yml + Caddy (puertos 80/443).
- PROBLEMA: si la heladería va en el mismo droplet, los dos Caddy chocan en 80/443. Opciones: (a) un Caddy compartido con dos dominios, o (b) droplet nuevo. Pendiente decidir, y tener el dominio de la heladería.
- Ya existe tooling (commit 0e15459):
  - `scripts/deploy.sh [setup|deploy|migrate|logs|status]` (SSH + `docker compose -f docker-compose.prod.yml`)
  - `.deploy.env.example` → copiar a `.deploy.env` (gitignored) con DEPLOY_HOST, DEPLOY_USER, DEPLOY_SSH_KEY, DEPLOY_PATH, DEPLOY_BRANCH, REPO_URL, DOMAIN
  - skill local `.claude/skills/deploy/SKILL.md` (`.claude/` está en .gitignore)
  - `.env.prod.example` para el `.env` del servidor
- No hay credenciales en el repo; `.env` y `.deploy.env` son locales/ignorados.

## Pendiente / siguiente paso
- Crear `.deploy.env` con los datos reales del droplet.
- Decidir droplet compartido vs nuevo y dominio.
- Implementar Fase 1 (renombrar, Nequi/Daviplata, track_stock + migración alembic, categorías), probando con curl/lint antes de desplegar.
