#!/bin/sh
# Copia `etcdctl` y `etcdutl` dentro de los contenedores *server* de k3d.
#
# k3s lleva etcd embebido en su proceso y su imagen no incluye `etcdctl`. Este guion
# los descarga (con comprobación SHA-256), los cachea en .cache/etcd y los copia a
# /bin de cada server (el etcd embebido de k3s 1.37 es 3.7.x), junto a un envoltorio
# `etcdctl-k3s` que ya apunta al endpoint local y a los certificados de k3s.
# `etcdutl` es la herramienta *offline* (estado y restauración de snapshots).
#
#   sh k3d-etcdctl.sh [nombre-del-clúster]      # por defecto: dsen-labs
#   docker exec k3d-dsen-labs-server-0 etcdctl-k3s endpoint status --cluster -w table
set -eu

CLUSTER="${1:-dsen-labs}"
ETCD_VERSION="${ETCD_VERSION:-v3.7.4}"
CACHE="${ETCD_CACHE:-.cache/etcd}"
TLS=/var/lib/rancher/k3s/server/tls/etcd

# SHA-256 de etcd-${ETCD_VERSION}-linux-<arch>.tar.gz (SHA256SUMS de la release).
sha_for() {
    case "$ETCD_VERSION/$1" in
        v3.7.4/amd64) echo a0d47d07d081c12611fe69dc81a16ae8dd758401c0fe3a83d508823a1dac558e ;;
        v3.7.4/arm64) echo 3f5d12a3b4119141bd5bc80a0a895100d049d6c85a2c76b1bb767204a899024a ;;
        *) echo "" ;;
    esac
}

servers=$(docker ps --filter "name=^k3d-${CLUSTER}-server-[0-9]+$" --format '{{.Names}}' | sort)
[ -n "$servers" ] || { echo "No hay servers de k3d para el clúster '$CLUSTER' (make -C entorno k3d-up)" >&2; exit 1; }

mkdir -p "$CACHE"
wrapper="$CACHE/etcdctl-k3s"
cat > "$wrapper" <<EOF
#!/bin/sh
# etcdctl contra el etcd local de este server de k3s.
exec /bin/etcdctl --endpoints=https://127.0.0.1:2379 \\
    --cacert=$TLS/server-ca.crt --cert=$TLS/client.crt --key=$TLS/client.key "\$@"
EOF
chmod +x "$wrapper"

for s in $servers; do
    case "$(docker exec "$s" uname -m)" in
        x86_64) arch=amd64 ;;
        aarch64|arm64) arch=arm64 ;;
        *) echo "Arquitectura no soportada en $s" >&2; exit 1 ;;
    esac
    bin="$CACHE/etcdctl-${ETCD_VERSION}-${arch}"
    utl="$CACHE/etcdutl-${ETCD_VERSION}-${arch}"
    if [ ! -x "$bin" ] || [ ! -x "$utl" ]; then
        tgz="$CACHE/etcd-${ETCD_VERSION}-linux-${arch}.tar.gz"
        curl -fsSL --retry 5 --retry-all-errors --connect-timeout 30 --max-time 300 -o "$tgz" \
            "https://github.com/etcd-io/etcd/releases/download/${ETCD_VERSION}/etcd-${ETCD_VERSION}-linux-${arch}.tar.gz"
        expected=$(sha_for "$arch")
        if [ -n "$expected" ]; then
            echo "$expected  $tgz" | sha256sum -c - >/dev/null \
                || { echo "SHA-256 incorrecto para $tgz" >&2; rm -f "$tgz"; exit 1; }
        else
            echo "AVISO: sin SHA-256 conocido para ${ETCD_VERSION}/${arch}; no se verifica" >&2
        fi
        tar -xzf "$tgz" -C "$CACHE" --strip-components=1 \
            "etcd-${ETCD_VERSION}-linux-${arch}/etcdctl" "etcd-${ETCD_VERSION}-linux-${arch}/etcdutl"
        mv "$CACHE/etcdctl" "$bin"
        mv "$CACHE/etcdutl" "$utl"
        rm -f "$tgz"
    fi
    docker cp "$bin" "$s:/bin/etcdctl"
    docker cp "$utl" "$s:/bin/etcdutl"
    docker cp "$wrapper" "$s:/bin/etcdctl-k3s"
    echo "etcdctl y etcdutl ${ETCD_VERSION} (${arch}) copiados en $s"
done
