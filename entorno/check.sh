#!/bin/sh
# Dice qué herramientas del curso están instaladas. Falla si falta alguna imprescindible.
missing=0

look() { # look <orden> <para qué> <imprescindible: si|no> <argumentos para ver la versión...>
    tool=$1 purpose=$2 required=$3
    shift 3
    if command -v "$tool" >/dev/null 2>&1; then
        printf '  sí  %-9s %s\n' "$tool" "$("$tool" "$@" 2>/dev/null | head -n 1)"
    elif [ "$required" = si ]; then
        printf '  NO  %-9s %s\n' "$tool" "$purpose"
        missing=1
    else
        printf '  --  %-9s aún no hace falta: %s\n' "$tool" "$purpose"
    fi
}

echo "Para empezar:"
look docker "ejecuta el emulador de AWS y el clúster" si --version
look python3 "ejecuta los cuadernos" si --version
look aws "AWS CLI, la orden de AWS en la terminal" si --version
look git "descarga el material y guarda vuestro trabajo" si --version
if command -v docker >/dev/null 2>&1 && ! docker info >/dev/null 2>&1; then
    echo "  NO  Docker está instalado, pero no responde: arráncalo o revisa los permisos de tu usuario"
    missing=1
fi

echo "Desde el tema de Kubernetes:"
look k3d "crea el clúster de prácticas (>= 5.9)" no version
look kubectl "habla con el clúster (>= 1.36)" no version --client
look helm "instala aplicaciones en el clúster (>= 4)" no version --short

[ "$missing" = 0 ] || { echo "Falta algo imprescindible: está marcado con NO."; exit 1; }
