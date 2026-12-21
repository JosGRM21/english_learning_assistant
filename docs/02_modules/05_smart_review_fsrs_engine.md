---
doc_id: MOD-05
title: Repaso Inteligente (Memoria a Largo Plazo)
status: target
domain: smart_review_srs
depends_on: [01_adaptive_learning_engine.md, 02_pedagogical_science_foundation.md, 04_audio_tts_and_local_speech.md]
---

# Repaso Inteligente

> En la interfaz se llama **"Repaso Inteligente"** (o **"Tarjetas de repaso"**). Toda la programación interna de intervalos permanece invisible para el usuario.

---

## 1. Núcleo Esencial (Simple y Fiable)
1. **Algoritmo espaciado sólido:** programa cada tarjeta según qué tan bien la recuerdas, con los **4 botones clásicos** y atajos de teclado (`1–4`): **Repetir · Difícil · Bueno · Fácil**.
2. **Reintento en la misma sesión al fallar:** cuando pulsas **Repetir**, la tarjeta **no** desaparece hasta mañana; vuelve a salir 3–5 tarjetas más adelante hasta lograr recordarla en esa misma sesión.
3. **Tope diario de tarjetas nuevas:** respeta el máximo diario definido en tu Perfil para evitar avalanchas. Las tarjetas vencidas siempre tienen prioridad sobre las nuevas.
4. **Proyección sencilla de carga (opcional en Progreso):** aviso simple si conviene bajar las tarjetas nuevas porque se acumulan demasiadas.
5. **Protección de dominio:** acertar una tarjeta en repaso nunca degrada el estado de una palabra que ya usaste activamente al escribir.

*(Por qué no incluimos calibrador automático, cronómetro de latencia ni rotador complejo: con muestras pequeñas o distracciones cotidianas producen ruido, y añaden complejidad innecesaria sin mejorar realmente el recuerdo).*

---

## 2. Tres Modos de Repaso
1. **En contexto (Lectura):** ves la expresión dentro de tu oración real y compruebas si recuerdas su sentido.
2. **Solo audio:** escuchas la oración completa con audio local antes de ver el texto (`R` repetir, `S` lento). Ideal para acercar lo que lees a lo que oyes.
3. **Completar:** oración con hueco (`[ ... ]`) y pista en español para escribir la expresión.

*(En modo automático, las tarjetas nuevas empiezan **En contexto** y luego alternan **Solo audio** y **Completar**).*

---

## 3. Tarjeta Ultralimpia y Palabras Difíciles
- **Tarjeta sin ruido:** solo estímulo + audio + significado exacto + 1 nota práctica si aplica. Sin cronómetros visibles, sin selector de acento por tarjeta (vive en el Perfil), sin insignias de nivel ni paneles laterales durante la sesión.
- **Palabras difíciles (flujo simple):** cuando una tarjeta falla muchas veces, aparece en una vista sencilla donde puedes:
  1. Escribir una **nota o frase personal** que te ayude a recordarla.
  2. **Reiniciarla** para empezar de nuevo con calma.
  3. **Archivarla** si por ahora no te resulta útil.

---

## 4. Reglas `DO / DO NOT`
- **DO:** mantener sesiones rápidas y limpias con atajos (`Espacio`, `1–4`, `R`, `S`).
- **DO NOT:** mostrar cronómetros, jerga técnica ni heurísticas complejas de diagnóstico en palabras difíciles.
