---
doc_id: ARCH-04
title: Audio Local y Grabación en Memoria
status: target
domain: audio_and_speech
depends_on: [03_scope_free_tier_and_non_goals.md, ADR-002_no_whisper_or_acoustic_pronunciation_scoring.md]
---

# Audio Local y Grabación en Memoria

## 1. Síntesis de Voz Local
El audio funciona completamente en el dispositivo y a costo cero, usando el acento elegido en el perfil (**inglés americano o británico**):
- **Vocabulario y Repaso Inteligente:** reproducción normal (`1.0x`) y lenta (`0.75x`), y reproducción automática en el modo *Solo audio*.
- **Corrección de Errores:** ejemplos de referencia y cierre positivo de cada ejercicio siempre con audio.
- **Práctica de Escritura:** escuchar la versión natural o la corrección mínima de tu texto.
- **Práctica Oral (Imitación por bloques):** reproducción de frases cortas a ritmo cómodo (`0.85x → 1.0x`) para imitar de oído.

---

## 2. Grabación Local Sin Análisis Acústico ni Transcripción
Siguiendo [ADR-002](../03_decisions/ADR-002_no_whisper_or_acoustic_pronunciation_scoring.md), la aplicación **no** transcribe voz, **no** calcula notas de pronunciación y **no** realiza análisis acústico ni métricas automáticas de pausas.

En **Práctica Oral**, el audio grabado sirve únicamente para **auto-escucha comparada de oído**:
- En **4-3-2:** comparar tu Ronda 1 frente a tu Ronda 3.
- En **Imitación por bloques:** comparar el modelo local frente a tu propia voz.

## 3. Privacidad
Todas las grabaciones permanecen exclusivamente en memoria mientras dura la sesión y se descartan al terminar o salir de la pantalla. Nunca se guardan en disco ni salen del dispositivo.
