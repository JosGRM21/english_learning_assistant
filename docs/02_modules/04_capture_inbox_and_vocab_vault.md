---
doc_id: MOD-04
title: Bandeja de Captura Rápida y Vocabulario Personal
status: target
domain: vocab_and_inbox
depends_on: [02_pedagogical_science_foundation.md, ADR-001_personal_sentence_mining_only.md]
---

# Bandeja de Captura Rápida y Vocabulario Personal

## 1. Propósito
Permitir capturar expresiones reales en **2 segundos** (cero fricción) en una bóveda **100% personal** (vacía al inicio, sin mazos predefinidos), mostrando solo la información que de verdad ayuda a entender y usar la expresión.

---

## 2. Flujo de Captura y Enriquecimiento
1. **Bóveda 100% personal:** inicia vacía. Cada entrada proviene de lo que tú descubres fuera de la app (series, libros, podcasts, conversación), en tus textos de **Práctica de Escritura** o de un bloqueo al hablar.
2. **Captura rápida (2 segundos):** atajo global `Ctrl+Shift+K` o botón rápido con solo 2 campos (**Expresión o palabra** y **Oración donde la viste/oíste**). Guarda al instante sin esperar a la IA.
3. **Procesar Bandeja:** cuando te venga bien, enriqueces las capturas pendientes individualmente o en lote (usando tu modelo Gemini elegido) para pasarlas a tu vocabulario y activarlas en Repaso Inteligente.

---

## 3. Regla de 1 Sola Acepción por Contexto
Al enriquecer una expresión, la IA devuelve **únicamente el significado que corresponde a la oración guardada** (o el más común si no hay oración). No se generan listas de 4–6 acepciones ni listas anidadas de verbos compuestos. Si más adelante encuentras la misma palabra con otro significado real, la guardas con su nueva oración como una entrada distinta.

---

## 4. Qué Se Muestra en la Ficha
- **Siempre visible (mínimo de alto impacto):**
  1. **Palabra o expresión** + audio local (`1.0x` normal y `0.75x` lento).
  2. **Significado exacto en español en este contexto.**
  3. **Oración real** (resaltando la expresión) + traducción discreta + audio de la oración.
  4. **1 micro-nota práctica condicional** *(solo si aplica; si no hay trampa, no se muestra nada)*: falso amigo, preposición/estructura fija, incontable trampa, verbo compuesto separable o las 3 formas si es un **verbo irregular** (nunca tablas de verbos regulares).
- **Opcional bajo demanda (*"Ver detalles"*):** definición breve en inglés (o priorizada si activaste modo inmersión), 1–2 colocaciones frecuentes, 1 oración adicional y transcripción fonética de referencia oculta por defecto.
- **Detección de duplicados:** si capturas algo que ya existe, ofrece añadir la nueva oración de ejemplo o guardar un significado distinto.
- **Estados claros:** *"Aprendiendo"*, *"La reconozco"*, *"Ya la uso"*.

---

## 5. Reglas `DO / DO NOT`
- **DO:** permitir crear y editar entradas manualmente sin conexión ni IA.
- **DO NOT:** incluir mazos precargados, múltiples acepciones por defecto, tablas de verbos regulares ni etiquetas académicas innecesarias en las tarjetas.
