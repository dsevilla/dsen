# Desarrollo de Software en la Nube

Material de la asignatura del Máster en Ingeniería del Software de la Universidad de Murcia, curso 2026-2027.

Las transparencias y la lista de prácticas están en **<https://dsevilla.github.io/dsen/>**. Se van publicando a lo largo
del curso.

## Primeros pasos

```bash
git clone https://github.com/dsevilla/dsen.git
cd dsen
make -C entorno check      # ¿tengo todo lo necesario?
make -C entorno install    # JupyterLab y las bibliotecas de los cuadernos
```

| Directorio | Qué contiene |
|---|---|
| [`entorno/`](entorno/README.md) | el emulador de AWS y el clúster de Kubernetes de las prácticas; se usa con `make -C entorno <etiqueta>` |
| `practicas/` | los cuadernos de prácticas, cuando se publiquen |
| `docs/` | la web de la asignatura |

## Para recibir lo nuevo

```bash
git pull
```

Trabaja sobre **una copia** de cada cuaderno, en el repositorio de tu grupo. Si modificas el original, `git pull` puede dar
conflictos.

## Licencia

El material se publica con licencia [Creative Commons Atribución 4.0 Internacional](LICENSE) (CC BY 4.0). Las tipografías de
`docs/fonts/` tienen la suya, la SIL Open Font License, incluida en ese directorio.
