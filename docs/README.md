---
doc_id: DOCS-INDEX
title: Índice de Documentación — English Learning Assistant
status: target
domain: root
depends_on: []
---

# Documentación Funcional — English Learning Assistant

> Especificación conceptual, pedagógica y funcional **simplificada**: pocos módulos bien conectados, enfocados en lo que mejor complementa tu inmersión real fuera de la app. Sin detalles de código, base de datos ni sobreingeniería.

---

## Mapa de Documentación

### 0. Visión y Principios (`00_vision_and_principles/`)
| Documento | Propósito |
| :--- | :--- |
| [01_product_objectives_and_mission.md](00_vision_and_principles/01_product_objectives_and_mission.md) | Misión, compromisos y heurísticas de decisión. |
| [02_pedagogical_science_foundation.md](00_vision_and_principles/02_pedagogical_science_foundation.md) | Los 6 principios pedagógicos esenciales y qué evitamos deliberadamente. |
| [03_scope_free_tier_and_non_goals.md](00_vision_and_principles/03_scope_free_tier_and_non_goals.md) | Qué vive dentro y fuera de la app y límites explícitos del programa. |

### 1. Funcionamiento Global (`01_architecture/`)
| Documento | Propósito |
| :--- | :--- |
| [01_system_architecture_and_data_flow.md](01_architecture/01_system_architecture_and_data_flow.md) | Flujo cerrado esencial, navegación de 6 áreas y tabla de lenguaje humano. |
| [03_ai_gateway_and_quota_policy.md](01_architecture/03_ai_gateway_and_quota_policy.md) | Control manual del modelo de IA, usos permitidos y funcionamiento sin conexión. |
| [04_audio_tts_and_local_speech.md](01_architecture/04_audio_tts_and_local_speech.md) | Audio local y grabación temporal en memoria (sin análisis acústico). |

### 2. Módulos Funcionales (`02_modules/`)
| Documento | Área |
| :--- | :--- |
| [01_adaptive_learning_engine.md](02_modules/01_adaptive_learning_engine.md) | Coordinador de flujo diario (sugerencia simple y 4 conexiones clave). |
| [02_learner_profile_and_home_hub.md](02_modules/02_learner_profile_and_home_hub.md) | Perfil del aprendiz e Inicio minimalista. |
| [03_study_plan_learning_os.md](02_modules/03_study_plan_learning_os.md) | Plan de Estudio (guía semanal simple, sin registro externo). |
| [04_capture_inbox_and_vocab_vault.md](02_modules/04_capture_inbox_and_vocab_vault.md) | Bandeja de Captura (2s) y Vocabulario personal (1 acepción). |
| [05_smart_review_fsrs_engine.md](02_modules/05_smart_review_fsrs_engine.md) | Repaso Inteligente (esencial y limpio, 3 modos). |
| [06_error_correction_lab.md](02_modules/06_error_correction_lab.md) | Corrección de Errores (sección propia en **3 pasos**). |
| [07_writing_studio.md](02_modules/07_writing_studio.md) | Práctica de Escritura (inglés vivo, puente externo, resultados honestos). |
| [09_oral_fluency_and_shadowing_lab.md](02_modules/09_oral_fluency_and_shadowing_lab.md) | Práctica Oral simple (**4-3-2** e imitación por bloques A/B). |
| [10_progress_analytics_and_habits.md](02_modules/10_progress_analytics_and_habits.md) | Progreso simple (4 indicadores), hábitos y notificaciones fijas. |

### 3. Decisiones de Producto (`03_decisions/`)
| ADR | Decisión |
| :--- | :--- |
| [ADR-001](03_decisions/ADR-001_personal_sentence_mining_only.md) | Bóveda 100% personal y 1 acepción por defecto. |
| [ADR-002](03_decisions/ADR-002_no_whisper_or_acoustic_pronunciation_scoring.md) | Sin transcripción, evaluación de fonemas ni análisis acústico oral. |
| [ADR-003](03_decisions/ADR-003_strict_manual_ai_model_selection.md) | Control manual estricto del modelo de Gemini. |
| [ADR-004](03_decisions/ADR-004_holistic_learning_os_in_and_out_of_app.md) | Plan semanal simple sin registro externo. |
| [ADR-005](03_decisions/ADR-005_dedicated_error_correction_engine_and_human_ui.md) | Corrección de Errores en 3 pasos e interfaz 100% humana. |
