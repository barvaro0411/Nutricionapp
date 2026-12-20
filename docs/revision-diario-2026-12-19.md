# Revisión del diario y la planificación

19 de diciembre de 2026 · Nutrición App

La revisión parte de `feat/registro-diario-rapido` en `5f62d1e`. Conserva la corrección de porciones, el registro en otra fecha, el análisis local de varias páginas y la confirmación de las metas tras revisar una medición.

## Hallazgos y cambios

| Área | Hallazgo | Comportamiento de esta versión |
| --- | --- | --- |
| Inicio | El resumen ocupaba gran parte de la pantalla y repetía navegación. | El saldo, los macros y la actividad se leen en una sola tarjeta. Se puede repartir el saldo entre una y cuatro comidas sin guardar nada. |
| Ejercicio | Inicio, coach y recetas trataban el gasto de manera distinta. | La actividad queda separada de la meta. El registro muestra el total del día y permite sumar otra sesión estimada o reemplazar el total. |
| Registro | Había que convertir la porción de la etiqueta antes de escribirla. | Se puede anotar la cantidad consumida, usar valores por 100 g o ml, o elegir otra porción. Se conserva la proporción original al editar. |
| Progreso | El día de carga de hoy podía cambiar la interpretación de todos los días. | Cada fecha se contrasta con la pauta que le corresponde según el plan vigente. Los promedios solo incluyen días con comidas. No se reconstruyen versiones históricas del plan. |
| Perfil | Una meta de peso podía aparecer sin haber sido elegida. Las medidas y alergias se pasaban en la URL. | La meta de peso del perfil requiere un valor guardado. El borrador se mantiene en memoria hasta terminar la revisión. Al recargar la página se vuelve a pedir la información pendiente. |
| Plan personal | Una cifra excesiva de la IA podía transformarse en una meta de 8.000 kcal. | La meta estándar del borrador de IA usa los valores activos validados. La IA propone comidas y rutina. El usuario revisa el plan antes de activarlo. |
| Recetas | Si se agotaban las opciones filtradas, el generador reutilizaba todas las recetas. Cambiar porciones solo afectaba a Compras. | Se conserva la semana anterior cuando faltan opciones. Las porciones cuentan en macros, energía y compras. Sustituir una semana existente requiere confirmación. |
| Sin conexión | Una sesión nueva podía reutilizar credenciales para pendientes de otra cuenta. | Los reintentos en primer plano se filtran por usuario y conservan el identificador de cada operación. Los rechazos quedan pendientes para reintento. |
| Código | Había distintas funciones de suma, bloques duplicados y componentes sin uso. | Las reglas numéricas compartidas están en `src/utils`. La interfaz presenta los resultados y el servidor valida las entradas. |

## Cómo interpretar las cifras

- La energía declarada en una etiqueta tiene prioridad. El formulario estima las kcal cuando se deja el campo vacío y se completan los tres macros. Usa 4 kcal/g para proteína y carbohidratos y 9 kcal/g para grasa. Las unidades de masa y volumen se mantienen separadas.
- El cálculo automático de la app usa Mifflin–St Jeor y un multiplicador de actividad habitual. La opción de sexo neutro aproxima el promedio de las dos constantes. La revisión de un informe ofrece su valor basal si pasa el control de plausibilidad. La decisión de aplicarlo se confirma en pantalla.
- Los ajustes de producto para los objetivos son mantenimiento, 5 % de aumento para ganar músculo o 10 % de reducción con tope de 300 kcal. Para la proteína se usan 1,4 g/kg en el perfil sedentario, 1,6 para mantenimiento activo y 1,8 para los demás perfiles activos. Los topes y el reparto de grasa del 28 % son decisiones de la app. Las estimaciones pueden necesitar ajustes individuales.
- Los días de carga son opcionales. Una plantilla nueva reserva hasta 250 kcal adicionales en carbohidratos en esos días. Al editar la pauta estándar se conservan los días y las metas de carga ya configurados. Los valores de energía y proteína por comida son un reparto del presupuesto diario, no una medición de la receta.
- El gasto estimado de ejercicio descuenta 1 MET de reposo. La duración y los pasos se recalculan juntos. El gasto no se suma automáticamente al presupuesto de comida.
- La semana comienza el lunes en `America/Santiago`. La comparación semanal usa los mismos días transcurridos de la semana anterior. Las ventanas de 7 y 30 días usan el período inmediatamente anterior de igual longitud. Un día con una sola comida puede estar incompleto. Si uno de los dos períodos no tiene registros se omite la comparación.
- El IMC con categorías de adultos se muestra a partir de los 20 años. No se calculan metas automáticas para menores de 18 ni déficits automáticos para menores de 20 o con IMC inferior a 18,5. En embarazo, lactancia u otras situaciones que requieran atención individual se debe usar una pauta profesional. La app no conoce todas las condiciones clínicas.
- Los filtros de recetas comparan los nombres disponibles. No verifican trazas, contaminación cruzada ni la composición de los productos. Revisar ingredientes y etiquetas sigue siendo indispensable.

## Comprobaciones y publicación

Las pruebas de integración usan datos ficticios y respuestas simuladas de los servicios. No requieren acceder a una cuenta real ni a informes personales. Las pruebas del catálogo miden coherencia aritmética interna, no precisión clínica ni exactitud de una foto.

1. Ejecutar `npm ci`, `npx tsc --noEmit`, `npx eslint .` y `npm test -- --runInBand`. Comprobar las funciones de Supabase con la tarea Deno de `.github/workflows/ci.yml`.
2. Compilar la PWA con las variables de prueba del flujo de CI. Ejecutar `npm run test:e2e` con Chromium y WebKit disponibles. Las pruebas de perfil comprueban que la URL queda libre de medidas. Las de saldo comprueban el ejercicio y el guardado de una etiqueta en otra fecha.
3. Antes de publicar, comprobar en un entorno de prueba la autenticación, los permisos por usuario, dos cuentas en un dispositivo, la sincronización al reconectar y la actualización de una PWA instalada. Los registros antiguos sin propietario identificable no deben reasignarse a otra sesión.
4. Esta revisión no añade migraciones sobre su rama base. Verificar en el destino las migraciones de esa rama antes de integrar en `main`. Actualizar de forma coordinada la PWA y las funciones `nutrition-coach`, `coach-live-session` y `generate-personal-plan`. Mantener los archivos compartidos de `src/utils` y `src/types` al empaquetar las funciones.
5. Validar en un iPhone real el teclado, cámara, permisos, OCR y uso sin conexión. Las pruebas con tamaño de pantalla de iPhone y motor Chromium no reproducen Safari ni la app nativa.

## Referencias de los métodos

- [Mifflin y colaboradores, ecuación de gasto energético en reposo](https://pubmed.ncbi.nlm.nih.gov/2305711/).
- [USDA, Food and Nutrition Information Center](https://www.nal.usda.gov/programs/fnic).
- [NIDDK, alcance del planificador de peso y actividad](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner).
- [CDC, categorías de IMC en personas adultas](https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html).
- [Gasto de actividad por encima del reposo, metodología en MET](https://pmc.ncbi.nlm.nih.gov/articles/PMC3215175/).
- [Estudio exploratorio sobre superávit energético en entrenamiento de fuerza](https://pubmed.ncbi.nlm.nih.gov/37914977/). El 5 % es un parámetro inicial de la aplicación, sin garantía de un resultado específico.
