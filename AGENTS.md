# AGENTS.md — Guía Maestra para Agentes de IA

> Punto de entrada obligatorio para cualquier agente de IA que lea, diseñe o modifique este repositorio (`English Learning Assistant`).

## 1. Misión y Filosofía

Ayudar a cualquier estudiante hispanohablante (`A1`–`C2`) a **dominar el inglés en el menor tiempo posible** con **100% herramientas gratuitas**, enfocándose en lo que mejor complementa la inmersión real fuera de la app (series, libros, podcasts, conversación): **Capturar → Repasar → Escribir (inglés vivo) → Pulir errores en 3 pasos → Hablar (4-3-2 e imitación)**.

### Heurísticas de Decisión
1. **Simplicidad y alto retorno > sobreingeniería:** menos pantallas, menos colas y cero métricas ruidosas o artificiales.
2. **Generalidad multi-usuario:** nivel CEFR autodeclarado, meta y horario básico configurable en el Perfil.
3. **Ciclo cerrado limpio:** Captura → Repaso Inteligente → Práctica de Escritura (puente con input externo) → Corrección de Errores (3 pasos con verificación al escribir) → Práctica Oral.
4. **UI 100% en español cotidiano:** prohibida la jerga técnica o académica en cualquier pantalla.
5. **Honestidad técnica a costo \$0:** no simular evaluación de fonemas, diagnóstico de oído sobre voz sintética ni métricas acústicas frágiles.

---

## 2. Decisiones Invariantes

1. **100% herramientas gratuitas** (local + Google Gemini Free Tier con clave del usuario).
2. **Nivel CEFR autodeclarado** (sin exámenes automáticos por IA).
3. **100% vocabulario personal** (bóveda vacía al inicio y 1 acepción por contexto, [ADR-001](docs/03_decisions/ADR-001_personal_sentence_mining_only.md)).
4. **Sin Whisper, sin evaluación de fonemas y sin análisis acústico oral**; Práctica Oral = **4-3-2 simple + imitación por bloques A/B** ([ADR-002](docs/03_decisions/ADR-002_no_whisper_or_acoustic_pronunciation_scoring.md)).
5. **Control manual estricto del modelo de Gemini** (sin cambio automático entre modelos, [ADR-003](docs/03_decisions/ADR-003_strict_manual_ai_model_selection.md)).
6. **Plan de Estudio semanal simple sin registro externo** ni balance rígido de 6 habilidades ([ADR-004](docs/03_decisions/ADR-004_holistic_learning_os_in_and_out_of_app.md)).
7. **Corrección de Errores como sección propia simplificada en 3 pasos** (*Entender → Practicar en contextos nuevos → Comprobar al escribir*) ([ADR-005](docs/03_decisions/ADR-005_dedicated_error_correction_engine_and_human_ui.md)).
8. **Funciones explícitamente eliminadas del alcance:** **NO** diseñar ni implementar Lector `i+1` / microlecturas con IA, analizador de cobertura léxica ni dictado diagnóstico de 5 categorías.
9. **Idioma:** documentación e interfaz en **español**; código, tipos y SQL en inglés.

---

## 3. Mapa de Documentación Funcional (`docs/`)

| Área | Documento |
| :--- | :--- |
| Índice maestro | [docs/README.md](docs/README.md) |
| Visión, pedagogía y alcance | [01_product_objectives_and_mission.md](docs/00_vision_and_principles/01_product_objectives_and_mission.md), [02_pedagogical_science_foundation.md](docs/00_vision_and_principles/02_pedagogical_science_foundation.md), [03_scope_free_tier_and_non_goals.md](docs/00_vision_and_principles/03_scope_free_tier_and_non_goals.md) |
| Flujo global, IA y audio | [01_system_architecture_and_data_flow.md](docs/01_architecture/01_system_architecture_and_data_flow.md), [03_ai_gateway_and_quota_policy.md](docs/01_architecture/03_ai_gateway_and_quota_policy.md), [04_audio_tts_and_local_speech.md](docs/01_architecture/04_audio_tts_and_local_speech.md) |
| Coordinador diario | [01_adaptive_learning_engine.md](docs/02_modules/01_adaptive_learning_engine.md) |
| Perfil e Inicio | [02_learner_profile_and_home_hub.md](docs/02_modules/02_learner_profile_and_home_hub.md) |
| Plan de Estudio simple | [03_study_plan_learning_os.md](docs/02_modules/03_study_plan_learning_os.md) |
| Captura y Vocabulario | [04_capture_inbox_and_vocab_vault.md](docs/02_modules/04_capture_inbox_and_vocab_vault.md) |
| Repaso Inteligente | [05_smart_review_fsrs_engine.md](docs/02_modules/05_smart_review_fsrs_engine.md) |
| Corrección de Errores (3 pasos) | [06_error_correction_lab.md](docs/02_modules/06_error_correction_lab.md) |
| Práctica de Escritura | [07_writing_studio.md](docs/02_modules/07_writing_studio.md) |
| Práctica Oral (4-3-2 e imitación) | [09_oral_fluency_and_shadowing_lab.md](docs/02_modules/09_oral_fluency_and_shadowing_lab.md) |
| Progreso y notificaciones | [10_progress_analytics_and_habits.md](docs/02_modules/10_progress_analytics_and_habits.md) |

---

## 4. Comandos Obligatorios al Implementar Código
1. `npm run lint` (`tsc --noEmit`)
2. `npm test` (`vitest run`)
3. `npm run build` (`tsc && vite build`)

*(Nota: la documentación en `docs/` es puramente conceptual y define el diseño objetivo; los cambios de código se realizan de forma incremental cuando el usuario lo indique).*
