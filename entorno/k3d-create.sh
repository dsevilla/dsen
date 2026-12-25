#!/bin/sh
# Crea el clúster k3d de los laboratorios (k3d-labs.yaml) con puertos
# configurables y reintentos. Lo usa `make -C entorno k3d-up`.
#
#   sh k3d-create.sh [nombre]      (por defecto: dsen-labs)
#
# Variables (todas opcionales):
#   K3D_INGRESS_PORT      puerto del host para HTTP del Ingress (Traefik)    [8480]
#   K3D_INGRESS_TLS_PORT  puerto del host para HTTPS del Ingress             [8843]
#   K3D_API_PORT          puerto del host para la API de Kubernetes          [6550]
#   K3D_CONFIG            topología: k3d-labs.yaml o k3d-labs-lite.yaml   [k3d-labs.yaml]
#   K3D_ATTEMPTS          intentos de creación                                [3]
#   K3D_LOG_DIR           dónde guardar los registros de un intento fallido   [.cache/k3d-logs]
#   K3D_REGISTRY_CONFIG   fichero `registries.yaml` con las credenciales de un registro privado [ninguno]
#   K3D_RAISE_INOTIFY=1   sube los límites de inotify del kernel (ver abajo)
#
# Si los *agents* se quedan en «Restarting» con `inotify_init: too many open files` en su
# registro, el kernel tiene pocos «inotify instances»: cada nodo (kubelet + cAdvisor +
# containerd) consume varios y el límite es por usuario, compartido con todo lo que corra
# en la máquina. Solución en tu equipo (no la aplica este script, es global):
#   sudo sysctl fs.inotify.max_user_instances=1024 fs.inotify.max_user_watches=1048576
# K3D_RAISE_INOTIFY=1 lo intenta desde un contenedor privilegiado de Docker.
#
# Nada espera que el Ingress esté en un puerto concreto: los cuadernos lo leen del
# balanceador `k3d-<nombre>-serverlb`. Si un puerto está ocupado en tu máquina (otra
# herramienta en 8080, por ejemplo), cambia la variable: `make -C entorno k3d-up K3D_INGRESS_PORT=9080`.
set -eu

# k3d 5.9+ es necesario para `k3d.io/v1alpha5` y para el clúster de 3 servers
# con la imagen de k3s 1.37 que usa el curso. Falla pronto y con un mensaje claro.
K3D_MIN_VERSION="${K3D_MIN_VERSION:-5.9.0}"
if ! command -v k3d >/dev/null 2>&1; then
  echo "k3d no está instalado. Instala k3d >= ${K3D_MIN_VERSION}: https://k3d.io/" >&2
  exit 1
fi
K3D_VERSION_ACTUAL="$(k3d version | awk '/^k3d version/{print $3; exit}')"
K3D_VERSION_ACTUAL="${K3D_VERSION_ACTUAL#v}"
if [ -n "${K3D_VERSION_ACTUAL}" ] && \
   [ "$(printf '%s\n%s\n' "${K3D_MIN_VERSION}" "${K3D_VERSION_ACTUAL}" | sort -V | head -n 1)" != "${K3D_MIN_VERSION}" ]; then
  echo "k3d ${K3D_VERSION_ACTUAL} es demasiado antiguo; se necesita >= ${K3D_MIN_VERSION}." >&2
  echo "Actualiza k3d o define K3D_MIN_VERSION si sabes que tu versión es compatible." >&2
  exit 1
fi

CLUSTER="${1:-dsen-labs}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
HTTP="${K3D_INGRESS_PORT:-8480}"
TLS="${K3D_INGRESS_TLS_PORT:-8843}"
API="${K3D_API_PORT:-6550}"
INTENTOS="${K3D_ATTEMPTS:-3}"
LOGS="${K3D_LOG_DIR:-.cache/k3d-logs}"

inotify() {
  docker run --rm --privileged busybox:stable sh -c '
    ver() { echo "inotify $1: instances=$(cat /proc/sys/fs/inotify/max_user_instances) watches=$(cat /proc/sys/fs/inotify/max_user_watches)"; }
    ver actual
    if [ "$1" = subir ]; then
      sysctl -w fs.inotify.max_user_instances=8192 fs.inotify.max_user_watches=1048576 >/dev/null 2>&1 \
        && ver nuevo || echo "no se pudieron subir los límites de inotify (sin permiso)"
    fi' sh "$1" || true
}
[ "${K3D_RAISE_INOTIFY:-}" = 1 ] && inotify subir || true

n=1
while :; do
  echo "Creando el clúster $CLUSTER (intento $n/$INTENTOS): Ingress :$HTTP/:$TLS, API 127.0.0.1:$API"
  # --no-rollback: si falla, los contenedores siguen ahí para poder leer sus registros.
  if k3d cluster create "$CLUSTER" --config "$AQUI/${K3D_CONFIG:-k3d-labs.yaml}" \
       --port "$HTTP:80@loadbalancer" --port "$TLS:443@loadbalancer" \
       --api-port "127.0.0.1:$API" --no-rollback \
       --kubeconfig-update-default=false --kubeconfig-switch-context=false \
       ${K3D_REGISTRY_CONFIG:+--registry-config "$K3D_REGISTRY_CONFIG"}; then
    exit 0
  fi
  echo "Falló la creación del clúster (intento $n/$INTENTOS). Estado de los nodos:" >&2
  docker ps -a --filter "name=k3d-$CLUSTER" --format '  {{.Names}}: {{.Status}}' >&2 || true
  mkdir -p "$LOGS"
  for c in $(docker ps -a --filter "name=k3d-$CLUSTER" --format '{{.Names}}'); do
    docker logs --tail 300 "$c" > "$LOGS/intento-$n-$c.log" 2>&1 || true
    # La causa se ve en el propio log del job, sin bajar el artefacto.
    if grep -q "too many open files" "$LOGS/intento-$n-$c.log"; then
      echo "  $c: «too many open files» (inotify). Ver la nota de arriba sobre fs.inotify.max_user_instances" >&2
      inotify actual >&2
    elif docker ps -a --filter "name=^$c$" --format '{{.Status}}' | grep -qE "Restarting|Exited"; then
      echo "  $c: últimas líneas de su registro:" >&2
      tail -n 5 "$LOGS/intento-$n-$c.log" | cut -c1-240 | sed 's/^/    /' >&2
    fi
  done
  k3d cluster delete "$CLUSTER" >/dev/null 2>&1 || true
  [ "$n" -lt "$INTENTOS" ] || { echo "Se agotaron los intentos" >&2; exit 1; }
  n=$((n + 1))
  sleep 5
done
