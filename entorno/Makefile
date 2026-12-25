# Entorno de las prácticas de DSEN. Desde la raíz del repositorio:
#
#   make -C entorno            # lista lo que se puede hacer
#   make -C entorno check      # ¿tengo todo lo necesario?
#
MAKEFLAGS += --no-print-directory
.DEFAULT_GOAL := help
.PHONY: help check install lab emulator-build emulator-up emulator-env emulator-down \
	k3d-up k3d-up-lite k3d-etcdctl k3d-down

# Los ficheros que se generan (.venv, .emulator, .kube) van a la raíz del repositorio.
RAIZ ?= $(abspath ..)
PYTHON ?= python3

help:
	@echo "Uso, desde la raíz del repositorio: make -C entorno <etiqueta>"
	@echo
	@echo "  check          comprueba qué herramientas tienes instaladas"
	@echo "  install        crea .venv con JupyterLab y las bibliotecas de los cuadernos"
	@echo "  lab            abre JupyterLab con ese .venv"
	@echo "  emulator-up    arranca el emulador de AWS e imprime las variables que hay que exportar"
	@echo "  emulator-env   vuelve a imprimir esas variables"
	@echo "  emulator-down  para el emulador y borra lo que tenga dentro"
	@echo "  k3d-up         crea el clúster de Kubernetes de las prácticas (k3d-up-lite: menos memoria)"
	@echo "  k3d-down       borra el clúster"

check:
	@sh check.sh

# --- Python ------------------------------------------------------------------
install:
	$(PYTHON) -m venv "$(RAIZ)/.venv"
	"$(RAIZ)/.venv/bin/python" -m pip install --quiet --upgrade pip
	"$(RAIZ)/.venv/bin/python" -m pip install --quiet -r requirements.txt
	@echo "Listo. Abre los cuadernos con: make -C entorno lab"

# El .venv va el primero en PATH: las celdas de shell encuentran ahí sus órdenes.
lab:
	@test -x "$(RAIZ)/.venv/bin/jupyter" || { echo "Primero: make -C entorno install"; exit 1; }
	cd "$(RAIZ)" && PATH="$(RAIZ)/.venv/bin:$$PATH" .venv/bin/jupyter lab

# --- Emulador de AWS ---------------------------------------------------------
# Otro puerto: make -C entorno emulator-up EMULATOR_PORT=9298
EMULATOR_PORT ?= 9297
EMULATOR_IMAGE ?= dsen-aws-emulator
EMULATOR_FILES = $(RAIZ)/.emulator/$(EMULATOR_PORT)

emulator-build:
	docker build --platform linux/amd64 -f Dockerfile.emulator -t $(EMULATOR_IMAGE) .

emulator-up: emulator-build
	@sh emulator-up.sh $(EMULATOR_IMAGE) $(EMULATOR_PORT) "$(RAIZ)/.emulator"
	@echo
	@echo "Copia y pega estas líneas en la terminal desde la que abrirás el cuaderno:"
	@echo
	@$(MAKE) emulator-env

emulator-env:
	@test -f "$(EMULATOR_FILES)/emulator_credentials" || { echo "Primero: make -C entorno emulator-up" >&2; exit 1; }
	@echo "export AWS_ENDPOINT_URL=https://127.0.0.1:$(EMULATOR_PORT)"
	@echo "export AWS_SHARED_CREDENTIALS_FILE='$(EMULATOR_FILES)/emulator_credentials'"
	@echo "export AWS_CONFIG_FILE='$(EMULATOR_FILES)/config'"
	@echo "export AWS_CA_BUNDLE='$(EMULATOR_FILES)/ca.pem'"
	@echo "export AWS_EC2_METADATA_DISABLED=true AWS_DISABLE_HOST_PREFIX_INJECTION=true"
	@echo "export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1"

emulator-down:
	docker rm -f dsen-emulator 2>/dev/null || true

# --- Clúster de Kubernetes (k3d) ---------------------------------------------
# 3 servers con etcd y 3 agents en tres «zonas». Si un puerto está ocupado:
#   make -C entorno k3d-up K3D_INGRESS_PORT=9080
K3D ?= k3d
K3D_CLUSTER ?= dsen-labs
K3D_KUBECONFIG ?= $(RAIZ)/.kube/config
export K3D_INGRESS_PORT ?= 8480
export K3D_INGRESS_TLS_PORT ?= 8843
export K3D_API_PORT ?= 6550
export K3D_CONFIG ?= k3d-labs.yaml
export K3D_LOG_DIR ?= $(RAIZ)/.cache/k3d-logs
export ETCD_CACHE ?= $(RAIZ)/.cache/etcd

k3d-up:
	@$(K3D) cluster list 2>/dev/null | grep -q "^$(K3D_CLUSTER) " \
		|| sh k3d-create.sh $(K3D_CLUSTER)
	@mkdir -p "$(dir $(K3D_KUBECONFIG))"
	@$(K3D) kubeconfig get $(K3D_CLUSTER) > "$(K3D_KUBECONFIG)" && chmod 600 "$(K3D_KUBECONFIG)"
	@[ "$(K3D_CONFIG)" = k3d-labs-lite.yaml ] || sh k3d-etcdctl.sh $(K3D_CLUSTER)
	@echo "export KUBECONFIG='$(K3D_KUBECONFIG)'"
	@KUBECONFIG="$(K3D_KUBECONFIG)" kubectl get nodes -L topology.kubernetes.io/zone

# El mismo clúster con 1 server en vez de 3, para equipos con poca memoria.
k3d-up-lite:
	@$(MAKE) k3d-up K3D_CONFIG=k3d-labs-lite.yaml

# `k3d-up` ya lo hace: copia etcdctl y etcdutl dentro de los servers.
k3d-etcdctl:
	sh k3d-etcdctl.sh $(K3D_CLUSTER)

k3d-down:
	$(K3D) cluster delete $(K3D_CLUSTER)
