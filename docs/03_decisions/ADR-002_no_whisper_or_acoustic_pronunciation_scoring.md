---
doc_id: ADR-002
title: ADR-002 — Sin Transcripción, Evaluación de Fonemas ni Análisis Acústico Oral
status: accepted
domain: decisions
depends_on: [03_scope_free_tier_and_non_goals.md, 04_audio_tts_and_local_speech.md]
---

# ADR-002: Sin Transcripción, Evaluación de Fonemas ni Análisis Acústico Oral

- **Estado:** Aceptado
- **Decisión:** NO integrar transcripción de voz (Whisper/ASR), puntuación automática de pronunciación por fonema ni **análisis acústico/métricas automáticas de pausas o ritmo**.
- **Alternativa elegida:**
  1. **4-3-2 simple:** temporizador decreciente + notas breves + grabación local opcional en memoria para comparar Ronda 1 vs. Ronda 3 de oído.
  2. **Imitación simple por bloques:** escuchar audio local y grabarte para comparar modelo vs. tu voz de oído.
  3. **Exposición real externa:** afinar pronunciación y oído escuchando y hablando con voces nativas reales fuera de la app.
- **Justificación:** los modelos de transcripción autocorrigen errores de pronunciación generando falsos positivos; los detectores simples de energía acústica fallan con ruido ambiente real y no garantizan mejor calidad al hablar. Escucharte tú mismo entrega la mayor parte del valor con honestidad total y cero complejidad frágil.
