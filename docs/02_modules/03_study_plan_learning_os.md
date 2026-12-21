---
doc_id: MOD-03
title: Plan de Estudio (Guía Textual de Aprendizaje)
status: target
domain: study_plan
depends_on: [01_adaptive_learning_engine.md, 02_pedagogical_science_foundation.md, ADR-004_holistic_learning_os_in_and_out_of_app.md]
---

# Plan de Estudio (Guía Textual de Aprendizaje)

## 1. Propósito
Ofrecer una **descripción textual clara, honesta y sin ruido** de cómo estudiar inglés combinando la práctica dentro de la app y la exposición real fuera de la pantalla. **No es una lista de tareas ni tiene vista de "Semana completa".**

**Por qué sin lista de tareas ni registro externo:** convertir el plan en un checklist con minutos fijos para actividades condicionales genera tareas absurdas (p. ej. "Corrección de errores" sin errores activos o "13 min de repaso" sin tarjetas pendientes) y empuja al abandono.

---

## 2. Estructura de la Guía Textual
1. **Tu ritmo general:** párrafo breve basado en tu nivel actual, meta, enfoque y presupuesto de tiempo (`L–V`, `S–D`, y `día ocupado`), dejando claro que el presupuesto del Perfil aplica al trabajo activo **dentro de la app**.
2. **Dentro de la aplicación:**
   - **Solo si tienes pendientes (con tope diario):**
     - *Repaso inteligente de tarjetas:* su tiempo real depende de las tarjetas pendientes. El tope diario se calcula a partir de `srsDailyReviewCap` y `srsNewCardsCap` (no de un porcentaje ciego del presupuesto total). Si no tienes tarjetas pendientes, se indica explícitamente que puedes saltarlo.
     - *Corrección de errores (3 pasos):* solo aplica si tienes errores activos por practicar, con tope de **6 ejercicios (~3–5 min máx.)**. Si no hay errores activos, se indica que no aplica.
   - **Tu práctica principal (alternando días):**
     - *Práctica de escritura* (`L–Mi–V`) y *Práctica oral 4-3-2 / imitación* (`Ma–J–S`), usando el tiempo restante realista del presupuesto interno.
3. **Fuera de la aplicación (orientativo, sin registro):**
   - *Exposición real (input):* series, películas, podcasts, videos o lectura acorde a tu nivel, con tip de usar Captura rápida (`Ctrl+Shift+K`) para guardar expresiones útiles.
   - *Conversación real (output externo):* cuando tengas ocasión, sin cronómetro ni minutos obligatorios.
4. **Si un día estás muy ocupado (`minimumViableMinutes`):** resumen textual breve de la rutina mínima para sostener la constancia sin culpa.

---

## 3. Reglas `DO / DO NOT`
- **DO:** calcular el tope de repaso con base en los límites reales de tarjetas (`srsDailyReviewCap` / `srsNewCardsCap`) y mostrar estado real en vivo (*0 tarjetas*, *0 errores activos*).
- **DO:** separar claramente lo que ocurre **dentro** y **fuera** de la app sin mezclar minutos externos en el presupuesto interno.
- **DO NOT:** mostrar el plan como lista de tareas con checkboxes, incluir la sección "Semana completa", asignar minutos fijos a actividades sin pendientes ni incluir formularios de registro externo.
