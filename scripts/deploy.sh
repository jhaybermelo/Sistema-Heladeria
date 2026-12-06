#!/usr/bin/env bash
# Uso: scripts/deploy.sh [setup|deploy|logs|status|migrate]
#   setup   primera vez: clona el repo en el servidor y crea el .env remoto
#   deploy  git pull + build + up -d + migraciones + chequeo (por defecto)
#   migrate alembic upgrade head
#   logs    últimos logs del backend
#   status  docker compose ps
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .deploy.env ] || { echo "Falta .deploy.env (copia .deploy.env.example)"; exit 1; }
set -a; . ./.deploy.env; set +a
KEY="${DEPLOY_SSH_KEY/#\~/$HOME}"
SSH=(ssh -i "$KEY" -o StrictHostKeyChecking=accept-new "$DEPLOY_USER@$DEPLOY_HOST")
DC="docker compose -f docker-compose.prod.yml"
cmd="${1:-deploy}"

case "$cmd" in
  setup)
    "${SSH[@]}" "set -e
      [ -d $DEPLOY_PATH/.git ] || git clone -b $DEPLOY_BRANCH $REPO_URL $DEPLOY_PATH
      cd $DEPLOY_PATH
      if [ ! -f .env ]; then
        cp .env.prod.example .env
        SK=\$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')
        DBP=\$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')
        sed -i \"s|^DOMAIN=.*|DOMAIN=$DOMAIN|; s|^SECRET_KEY=.*|SECRET_KEY=\$SK|; s|cambia-esto|\$DBP|g; s|https://tu-dominio.duckdns.org|https://$DOMAIN|\" .env
        echo '.env creado en el servidor; revísalo antes del primer deploy.'
      fi"
    ;;
  deploy)
    # El repo privado/público se actualiza por git pull; sube tus commits antes.
    git diff --quiet && git diff --cached --quiet || echo "AVISO: tienes cambios sin commit; no se despliegan."
    git push origin "$DEPLOY_BRANCH"
    "${SSH[@]}" "set -e; cd $DEPLOY_PATH
      git pull --ff-only origin $DEPLOY_BRANCH
      $DC up -d --build
      $DC exec -T backend alembic upgrade head
      $DC ps"
    ;;
  migrate) "${SSH[@]}" "cd $DEPLOY_PATH && $DC exec -T backend alembic upgrade head" ;;
  logs)    "${SSH[@]}" "cd $DEPLOY_PATH && $DC logs --tail=100 backend" ;;
  status)  "${SSH[@]}" "cd $DEPLOY_PATH && $DC ps" ;;
  *) echo "Comando desconocido: $cmd"; exit 1 ;;
esac
