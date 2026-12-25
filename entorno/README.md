# Entorno de las prácticas

Aquí está lo necesario para hacer las prácticas en tu ordenador: el emulador de AWS y el clúster de Kubernetes. Todo se
maneja con `make`, **desde la raíz del repositorio**:

```bash
make -C entorno            # lista lo que se puede hacer
make -C entorno check      # comprueba qué tienes instalado
```

## Qué hay que instalar

| Herramienta | Para qué | Cuándo |
|---|---|---|
| [Docker](https://docs.docker.com/get-docker/) | ejecuta el emulador y el clúster | desde el principio |
| Python 3.12 o posterior | ejecuta los cuadernos | desde el principio |
| [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) | la orden `aws` | desde el principio |
| Git y `make` | descargar el material y usar este entorno | desde el principio |
| [k3d](https://k3d.io/) 5.9, [kubectl](https://kubernetes.io/docs/tasks/tools/) 1.36 y [Helm](https://helm.sh/docs/intro/install/) 4, o posteriores | el clúster de Kubernetes | desde el tema de Kubernetes |

Hacen falta 8 GB de RAM, con al menos 4 GB para Docker. En Windows, trabaja dentro de
[WSL 2](https://learn.microsoft.com/windows/wsl/install), con el repositorio en el disco de Linux.

## Cuadernos

```bash
make -C entorno install    # una vez: crea .venv con JupyterLab y las bibliotecas
make -C entorno lab        # abre JupyterLab
```

`lab` hereda las variables de la terminal desde la que lo lanzas. Si la práctica usa el emulador, expórtalas **antes**.

## Emulador de AWS

```bash
make -C entorno emulator-up      # lo arranca e imprime las variables
```

Copia y pega en la terminal las líneas `export` que imprime y comprueba con quién hablas:

```bash
aws sts get-caller-identity      # en el emulador, la cuenta es 000000000000
```

- La primera vez construye la imagen y tarda más.
- ¿Has abierto otra terminal? `make -C entorno emulator-env` vuelve a imprimir las variables.
- `emulator-up` empieza siempre **de cero**: lo que hubiera dentro se pierde.
- Si el puerto 9297 está ocupado: `make -C entorno emulator-up EMULATOR_PORT=9298`.
- Al terminar: `make -C entorno emulator-down`.

Es el [emulador oficial de AWS](https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html), con la
telemetría desactivada.

## Kubernetes en tu ordenador

```bash
make -C entorno k3d-up                 # crea el clúster `dsen-labs`
export KUBECONFIG=$PWD/.kube/config
kubectl get nodes -L topology.kubernetes.io/zone
make -C entorno k3d-down               # lo borra al terminar
```

Los nodos son contenedores de Docker y simulan un clúster repartido en tres zonas:

| Pieza | Cuántos | Qué es |
|---|---|---|
| *servers* | 3 | plano de control, con una copia de **etcd** en cada uno; no ejecutan tus aplicaciones |
| *agents* | 3 | nodos de trabajo, uno por «zona» (`topology.kubernetes.io/zone=zona-a`, `zona-b` y `zona-c`) |
| `serverlb` | 1 | balanceador: publica la API en `127.0.0.1:6550` y la entrada web en los puertos `8480` y `8843` |

**Con poca memoria** usa `make -C entorno k3d-up-lite`: un solo *server*. Con las aplicaciones de las prácticas ocupa
alrededor de 1,7 GB, frente a 2,7 GB. Solo se pierde el apartado de etcd.

## Si algo falla

| Qué ves | Qué probar |
|---|---|
| `Unable to locate credentials` | exporta las variables (`make -C entorno emulator-env`) y abre el cuaderno desde esa terminal |
| `Could not connect to the endpoint URL` | el emulador está parado: `make -C entorno emulator-up` |
| `port is already allocated` | otro programa usa el puerto: `EMULATOR_PORT=…`, o `K3D_INGRESS_PORT=…`, `K3D_INGRESS_TLS_PORT=…` y `K3D_API_PORT=…` |
| `inotify_init: too many open files` | `make -C entorno k3d-up K3D_RAISE_INOTIFY=1` |
| `kubectl` habla con otro clúster | `export KUBECONFIG=$PWD/.kube/config` desde la raíz del repositorio |
| Un *server* parado con `docker stop` no vuelve | páralos todos y arráncalos en orden (0, 1, 2), o borra el clúster y créalo de nuevo |

Si falla la creación del clúster, los registros de los nodos quedan en `.cache/k3d-logs/`.
