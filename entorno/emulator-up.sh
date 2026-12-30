#!/bin/sh
# Arranca un emulador de AWS en Docker y deja sus credenciales en un
# directorio local legible por el usuario actual.
#
# Uso:
#   sh emulator-up.sh [imagen] [puerto] [directorio-estado]
#
# Variables:
#   EMULATOR_IMAGE   imagen (por defecto dsen-aws-emulator)
#   EMULATOR_PORT    puerto (por defecto 9297)
#   EMULATOR_STATE   directorio donde copiar ca.pem y credenciales
#                    (por defecto .emulator)
set -eu

IMAGE="${1:-${EMULATOR_IMAGE:-dsen-aws-emulator}}"
PORT="${2:-${EMULATOR_PORT:-9297}}"
STATE="${3:-${EMULATOR_STATE:-.emulator}}"
NAME="${EMULATOR_NAME:-dsen-emulator}"

# Solo la carpeta de este puerto: puede haber otro emulador en marcha
rm -rf "$STATE/$PORT"
mkdir -p "$STATE"
chmod 0777 "$STATE" 2>/dev/null || true

docker rm -f "$NAME" >/dev/null 2>&1 || true

# El contenedor escribe en su HOME; luego se copian los ficheros generados
# (ca.pem, config, emulator_credentials) al directorio de estado.
docker run -d --name "$NAME" \
    -p "127.0.0.1:${PORT}:${PORT}" \
    "$IMAGE" -p "$PORT"

# Espera a que el emulador escriba el certificado (máximo 60 s). Se comprueba
# dentro del contenedor: el directorio compartido puede pertenecer al uid del
# contenedor y no ser legible desde fuera.
i=0
while ! docker exec "$NAME" test -f "/home/emulator/.aws/emulator/$PORT/ca.pem"; do
    i=$((i + 1))
    if [ "$i" -gt 60 ]; then
        echo "El emulador no ha generado el certificado en el puerto $PORT" >&2
        docker logs "$NAME" >&2 || true
        exit 1
    fi
    sleep 1
done

# Los ficheros pueden pertenecer al uid del contenedor; se copian con docker
# cp para que sean de tu usuario y se pueda leer el certificado.
TMP="$(mktemp -d "$STATE/.tmp.XXXXXX")"
docker cp "$NAME:/home/emulator/.aws/emulator/$PORT" "$TMP/" >/dev/null
rm -rf "$STATE/$PORT"
cp -a "$TMP/$PORT" "$STATE/$PORT"
rm -rf "$TMP"
chmod -R a+rX "$STATE/$PORT" 2>/dev/null || true

echo "Emulador escuchando en https://127.0.0.1:$PORT"
echo "Credenciales: $STATE/$PORT/emulator_credentials"
