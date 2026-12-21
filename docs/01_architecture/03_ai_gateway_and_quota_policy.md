---
doc_id: ARCH-03
title: Política de IA Gratuita, Control Manual de Modelos y Uso Sin Conexión
status: target
domain: ai_gateway
depends_on: [03_scope_free_tier_and_non_goals.md, ADR-003_strict_manual_ai_model_selection.md]
---

# Política de IA Gratuita, Control Manual de Modelos y Uso Sin Conexión

## 1. Control Manual Estricto del Modelo
1. **Sin cambio automático entre modelos:** toda consulta usa únicamente el modelo seleccionado por el usuario. Si se agota la cuota diaria o el servicio no responde, se avisa con claridad y acceso a **Configuración**, sin cambiar de modelo en silencio.
2. **Rotación entre claves del mismo modelo:** si existen varias claves activas, ante un límite temporal la app puede rotar solo entre claves asignadas a **ese mismo modelo**.
3. **Catálogo editable en Configuración:** el usuario puede gestionar los modelos disponibles y sus claves fuera del menú diario de estudio.

---

## 2. Dónde Se Usa la IA (Solo en Tareas de Alto Valor)

| Uso | Qué hace | Regla de eficiencia |
| :--- | :--- | :--- |
| **Enriquecer vocabulario** | Devuelve la **única acepción** de la oración guardada, pronunciación, ejemplo y nota práctica condicional si aplica. | En lote cuando hay varias capturas pendientes. |
| **Pistas de escritura (Paso 2)** | Ofrece pistas breves en español sin revelar la solución exacta, priorizando comunicación natural. | Solo en la modalidad guiada de 3 pasos. |
| **Evaluación de escritura (Final / Rápida)** | Entrega versión natural y mínima, errores de inglés vivo, contrastes de naturalidad, estado real de las pistas previas y verificación de errores en prueba. | La práctica rápida resuelve todo en 1 consulta. |
| **Paquete de práctica de un error nuevo** | Crea **una sola vez** la explicación contrastiva, 2 ejemplos con audio y 2–3 ejercicios variados para practicar sin conexión. | **Cero consultas** si el patrón ya existía. |
| **Resolver bloqueo oral** | Convierte una idea en español en 1–2 expresiones naturales para guardar y repasar. | Solo bajo demanda después de hablar. |

---

## 3. Funcionamiento Sin Conexión
- **100% disponibles sin internet ni IA:** Inicio, Perfil, Plan de Estudio, Bandeja de Captura, Vocabulario manual, Repaso Inteligente completo, Corrección de Errores para patrones ya creados, Práctica Oral (4-3-2 e imitación con audio local) y Progreso.
- **Requieren conexión y clave de Gemini:** enriquecimiento automático de vocabulario, evaluación de escritura, creación inicial de ejercicios para un error nuevo y resolución de bloqueos orales.

---

## 4. Transparencia de Cuota
- Antes de crear ejercicios de errores nuevos, se indica cuántas consultas de IA se usarán.
- Si una consulta falla, se muestra un aviso claro con opción de reintentar (nunca fallos silenciosos).
