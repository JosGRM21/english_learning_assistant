---
doc_id: MOD-07
title: Práctica de Escritura (Comunicación Natural, Puente con Input Externo y Cierre de Ciclo)
status: target_v2
domain: writing
depends_on: [01_adaptive_learning_engine.md, 06_error_correction_lab.md]
---

# Práctica de Escritura

> **Principio rector:** En esta aplicación, escribir **no** es entrenar redacción académica ni corregir como un editor de estilo: es el principal laboratorio de **producción activa** para transformar tu exposición externa (series, libros, videos, podcasts) en capacidad real de expresarte con naturalidad en inglés.

En la interfaz visible se llama **"Práctica de Escritura"**, con dos modalidades claras: **"Práctica rápida (5 min)"** y **"Escritura guiada en 3 pasos (15 min)"**.

---

## 1. Criterio de Corrección: Inglés Vivo vs. Norma Editorial (`REQ-WRT-01`)

Un hablante nativo puede hablar con nivel avanzado y aun así cometer pequeños descuidos de puntuación o estilo al escribir. Corregir normas editoriales desde el inicio sobrecarga la memoria, frena la fluidez y desvía energía de los errores que sí importan al hablar.

Por eso el evaluador opera bajo **dos criterios**, con **Comunicación natural** activo por defecto:

| Enfoque | Qué incluye | Qué excluye |
| :--- | :--- | :--- |
| **Comunicación natural (por defecto)** | 1. Errores que rompen o confunden el mensaje.<br>2. Calcos estructurales del español y fallos gramaticales vivos que también ocurrirían al hablar (sujeto omitido, preposiciones clave, tiempos verbales, auxiliares, *make/do*, contables/incontables).<br>3. Expresiones poco naturales presentadas como alternativa (*"Así suena más natural"*), no como error. | Puntuación no ambigua (comas estilísticas, punto y coma), mayúsculas menores, repeticiones naturales del habla, conectores formales de ensayo y preferencias estéticas de redacción. |
| **Redacción formal (opcional)** | Todo lo anterior más tono profesional/académico, cohesión escrita, puntuación precisa y registro formal. | Solo se activa cuando el usuario lo elige explícitamente (p. ej. correos laborales o exámenes escritos). |

**Regla de oro:** los detalles puramente editoriales **nunca** se pre-seleccionan ni se envían automáticamente al módulo de **Corrección de Errores** en modo *Comunicación natural*.

---

## 2. Dos Modalidades y Puente Directo con tu Input Externo (`REQ-WRT-02`)

### 2.1 Formatos de Tema (Pensados para Quien Hace Input Fuera de la App)
Como gran parte de la escucha y lectura ocurre en series, libros y videos externos, el Paso 1 evita listas fijas de temas de ensayo y ofrece **4 formatos prácticos** con botón **"Otro tema"**:
1. **Resumen o reacción a algo externo:** escribir qué pasó o qué opinas sobre el último capítulo, película, podcast o lectura que viste/leíste fuera de la app (opcionalmente anotando el título o contexto en una línea).
2. **Opinión o anécdota cotidiana:** contar una experiencia, problema resuelto o punto de vista en tono conversacional.
3. **Mensaje o respuesta real:** responder a una situación cotidiana o laboral breve.
4. **Tema libre:** escribir sobre cualquier idea propia.

*(Si el usuario quiere resumir algo específico, basta con pegar o escribir una nota breve del tema o título en el campo de contexto).*

### 2.2 Modalidades
1. **Práctica rápida (5 min · ~40–80 palabras · 1 consulta de IA):**
   - Ideal para alta frecuencia diaria.
   - También recibe tus **expresiones en consolidación** y tus **recordatorios de errores frecuentes** para que el ciclo funcione igual que en la modalidad guiada.
   - Va directo a los resultados en una sola consulta.
2. **Escritura guiada en 3 pasos (15 min · ~100–200 palabras · 2 consultas de IA):**
   - **Paso 1 — Escribir:** editor limpio con validación mínima por **número de palabras** (no por caracteres, para evitar gastar cuota con textos de 3 palabras). El panel lateral prioriza:
     1. Tus 2 recordatorios de errores frecuentes.
     2. Tus expresiones recomendadas para activar hoy.
   - **Paso 2 — Mejorar con pistas enfocadas:**
     - Muestra el **Borrador 1 con los fragmentos relevantes resaltados** junto a pistas breves y amables en español (sin revelar la solución exacta y sin ejercicios de huecos incrustados, que viven en Corrección de Errores).
     - **Profundidad adaptativa real:** ajusta la sutilidad de cada pista según tu historial real en esa categoría de error (más sutil en temas que ya sueles reparar solo; más directa en los que repites).
     - Permite editar cómodamente el **Borrador 2**, guardando ambas revisiones para poder compararlas y conservar historial real.
   - **Paso 3 — Resultados en 3 bloques limpios:**
     1. **Tu texto mejorado:** muestra la versión natural (con audio local) y un botón discreto para alternar a *"Corrección mínima (con tus palabras)"*.
     2. **Errores clave para practicar + cómo suena más natural:**
        - Pre-selección inteligente de los **2–3 errores de mayor impacto comunicativo** (calcos del español, errores ya registrados o fallos que afectan claridad), confirmables en 1 clic.
        - **2–3 contrastes de naturalidad** (*"Así suena más natural al decirlo"*) con botón para guardar cada expresión en tu bandeja de vocabulario.
     3. **Resumen de logros y siguiente foco:**
        - Qué hiciste bien, qué pistas lograste resolver por tu cuenta y **un siguiente foco concreto en palabras** (sin notas numéricas `0–5` arbitrarias ni sello de nivel CEFR por texto corto, porque ambas fluctúan de forma poco fiable en textos breves).
        - Si se desea, una vista plegable **"Ver evaluación detallada"** muestra observaciones cualitativas claras por área (*Claridad*, *Variedad*, *Fluidez*, *Naturalidad*) en lugar de números sueltos sin criterio fijo.

---

## 3. Higiene de Sesión y Detección Precisa (`REQ-WRT-03`)
- **Autoguardado del borrador:** si cambias de pantalla o cierras la app antes de enviar, tu borrador no se pierde.
- **Mínimo por palabras:** se exige una extensión mínima real en palabras antes de habilitar el envío a la IA (p. ej. ~20 palabras en rápida, ~40 en guiada).
- **Duración realista:** el tiempo registrado de la sesión se acota para no contar pausas largas si dejaste la pestaña abierta horas después.
- **Detección exacta de vocabulario activado:** el sistema reconoce usos reales aunque cambie la conjugación, plural o forma irregular del verbo, evitando falsos positivos por coincidencia parcial de letras dentro de otras palabras.
- **Indicador real de auto-reparación:** solo mide si resolviste efectivamente las pistas del Paso 2 en tu Borrador 2. En **Práctica rápida** (donde no hay paso de pistas), no se muestra ni promedia como `100%`; simplemente figura como *no aplicable*.

---

## 4. Cierre de Ciclo con Corrección de Errores y Habla (`REQ-WRT-04`)

### 4.1 Guardado Resiliente y Transparente de Errores
- Antes de guardar, la interfaz indica con claridad **cuántos errores son nuevos** (requieren 1 consulta de IA cada uno para crear su paquete de práctica) y **cuántos ya existían** (0 consultas de IA; solo se refuerzan).
- Si alguna creación de ejercicios falla por cuota o conexión, la pantalla **avisa claramente**, nunca deja un fallo silencioso y permite **reintentar** ese punto después sin perder el resto.

### 4.2 Verificación Silenciosa (Paso 3) con Transparencia de Recaídas
- Al evaluar tu texto, el sistema comprueba en segundo plano los errores que están en *"Comprobando al escribir"*:
  - Si lo usaste correctamente de forma espontánea → lo celebra brevemente (*"¡Comprobado al escribir!"*) y avanza hacia **Superado**.
  - Si recaíste → muestra un aviso constructivo y breve explicando por qué ese punto volvió a tu práctica (*"Detectamos de nuevo este detalle: volvió a tu lista para afianzarlo"*), evitando la confusión de que reaparezca sin explicación.

### 4.3 Transferencia Directa a Práctica Oral
- Botón directo en los resultados: **"Practicar esto hablando"** → envía el texto natural a **Práctica Oral** (4-3-2 o imitación por bloques) para pasar del texto escrito a la fluidez al hablar.
- Los minutos reales dedicados se suman automáticamente al **Plan de Estudio** y a **Progreso**.

---

## 5. Reglas `DO / DO NOT`
- **DO:** priorizar inglés vivo y natural, conectar el taller con contenido visto/leído fuera de la app y mantener un flujo honesto (métricas reales, fallos visibles, cero notas arbitrarias).
- **DO NOT:** corregir estilo editorial/académico como si fuera un fallo de idioma en el modo por defecto, mostrar sello de nivel CEFR por texto corto, mostrar puntuaciones `0–5` sin criterio claro ni usar jerga académica en la interfaz.
