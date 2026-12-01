# Pedido backend: gráficas de los PDF iguales a las de Data Collection (2026-11-28)

**Reporte:** la gráfica del PDF *Behavior Analysis Assessment and Support Plan* no coincide con la de
Data Collection. Ejemplo revisado: item *physical aggression*, página 9.

El PDF lo genera backend (`GET /reports/assessment/behavior-analysis-support-plan?assessmentId=`);
el front solo lo muestra.

## 1. Diferencias observadas en el ejemplo

| # | En el PDF | En Data Collection |
|---|---|---|
| D1 | La línea **Treatment** cae **encima** del primer punto de tratamiento | Va **entre** el último baseline y el primer dato de tratamiento |
| D2 | Entre 09/16 y el final **no hay puntos** (quedan solo las columnas de STO 10/12 y 11/16) | Hay datos en octubre y noviembre. **Verificar primero: puede estar recortando datos** |
| D3 | Baseline en línea continua | Línea roja discontinua |
| D4 | Segmentos rectos | Línea suavizada (monotone) |
| D5 | Sin meta del objetivo ni environmental changes en esta gráfica | Ver reglas |

D2 se comparó contra una captura de la app del mismo item, no contra los registros: confirmar con
`GET /client-data-collection` del item.

## 2. Reglas vigentes en Data Collection

Fuente de verdad en el front: `lib/modules/data-collection-chart/`.

### Series y fases
- **Inicio de tratamiento:** `startDate` del primer STO del item.
- **Baseline** (roja, discontinua): **solo** los baselines con `show !== false`. Actualizado 2026-12-01
  (Rose): lo recolectado antes del inicio de tratamiento no debe existir; si existe, no se grafica.
- **Treatment** (azul): datos recolectados desde el inicio de tratamiento.
- La línea de datos nunca cruza el cambio de fase.
- Un **0 guardado es un dato** y se grafica.
- Todos los datos llevan punto, sin importar la cantidad.

### Marcas
- **Treatment:** línea negra continua, entre la columna anterior y la del inicio del primer STO.
- **Fases STO:** líneas grises discontinuas en inicio y fin; etiqueta `STO#n` en el tramo.
- **Environmental changes:** línea teal punteada, según `environmentalChanges.displayMode` del item.
- **Meta:** solo del STO abierto. Frequency y Duration: solo en la vista del período del objetivo (aunque el
  Weekly Value sea Average). Percentage e Interval: en cualquier vista.
- Salto de fechas entre baselines y el período mostrado: marca `//` en el eje.

### Valor por tipo
| Tipo | Valor graficado |
|---|---|
| Frequency / Count | El registrado |
| Duration, Latency, Interresponse | El registrado, en la unidad del item |
| Percentage of Opportunities | El porcentaje registrado (eje 0–100) |
| Time-sampling | Intervalos "+" / intervalos del item × 100; baseline: Daily Average % |
| Rate | Ocurrencias / duración de la cita; baseline: `normalizedValue` o valor / duración de sesión |

Con `normalizedValue` en un baseline, se usa ese valor.

### Apariencia
Colores, tipo de línea o barra, ejes y títulos salen de la configuración de chart del item; si no
tiene, de la categoría.

## 3. Preguntas
1. ¿Qué rango de fechas o límite de puntos aplica hoy el PDF? (explicaría D2)
2. ¿Qué otros PDF dibujan estas gráficas (Clinical Monthly u otros)? Deben usar las mismas reglas.
3. Relacionado: regla pendiente de 170 puntos para Assessment / Reassessment. Si aplica a este PDF,
   definirla junto con este pedido.

## 4. Alternativa si replicar las reglas es costoso
El front puede generar la imagen de cada gráfica con el mismo componente de la app y enviarla a
backend para insertarla en el PDF. Requiere acordar un contrato (endpoint, formato, qué rango) y
alguien tiene que abrir la app para generarlas.
