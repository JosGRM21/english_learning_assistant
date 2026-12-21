---
doc_id: ARCH-01
title: Funcionamiento Global, Flujo y Lenguaje Humano
status: target
domain: architecture
depends_on: [01_product_objectives_and_mission.md, 03_scope_free_tier_and_non_goals.md, ADR-005_dedicated_error_correction_engine_and_human_ui.md]
---

# Funcionamiento Global y Flujo de Aprendizaje

## 1. Filosofía: Simple por Fuera, Riguroso por Detrás
Una interfaz limpia, cálida y con pocas pantallas claras, respaldada por motores locales fiables que cuidan la memoria a largo plazo, la detección de errores repetidos y la fluidez del flujo diario — siempre en **español cotidiano**.

- **100% gratuita y local-first:** los datos permanecen en tu dispositivo y la mayoría de la práctica funciona sin conexión.
- **IA bajo control del usuario:** Google Gemini gratuito (con clave propia) solo donde aporta valor real, usando siempre el modelo elegido manualmente.
- **Audio local en el dispositivo:** voz natural (inglés americano o británico según el perfil) y grabación temporal en memoria para escucharte.

---

## 2. Flujo Cerrado Esencial

```mermaid
flowchart TD
    EXT["Vida real fuera de la app (Series, libros, podcasts, conversación)"] -->|"Captura rápida (2 seg)"| INBOX["Bandeja de Captura"]
    EXT -->|"Reacción o resumen"| WRITING["Práctica de Escritura"]

    PROF["Perfil y Plan Semanal Simple"] --> HOME["Inicio (Siguiente paso sugerido)"]
    HOME --> SRS["Repaso Inteligente"]
    HOME --> WRITING
    HOME --> ERRORS["Corrección de Errores (3 pasos)"]
    HOME --> ORAL["Práctica Oral (4-3-2 e imitación)"]

    INBOX -->|"1 acepción del contexto"| VAULT["Vocabulario Personal"]
    VAULT --> SRS
    SRS -->|"Expresiones para activar"| WRITING

    WRITING -->|"Selección 1 clic"| ERRORS
    ERRORS -->|"Verificación silenciosa al escribir"| WRITING
    WRITING -->|"Practicar hablando"| ORAL
    ORAL -->|"Ideas donde me trabé"| INBOX

    SRS & ERRORS & WRITING & ORAL --> PROGRESS["Progreso (métricas simples y honestas)"]
```

---

## 3. Navegación Principal (6 Áreas Claras + Configuración)

1. **Inicio:** tu siguiente paso sugerido, el resumen breve de hoy, acceso al modo de 15 minutos y captura rápida.
2. **Plan de Estudio:** guía semanal simple que organiza tus bloques internos y sugiere buenos hábitos fuera de la app (sin registro externo).
3. **Vocabulario y Repaso:** Bandeja de Captura, bóveda personal, Repaso Inteligente y lista simple de palabras difíciles.
4. **Corrección de Errores:** sección propia en 3 pasos para pulir tus errores frecuentes en sesiones cortas de 3–5 minutos.
5. **Escritura y Habla:** Práctica de Escritura (rápida y en 3 pasos) conectada directamente con Práctica Oral (4-3-2 e imitación por bloques).
6. **Progreso:** pocas métricas honestas y claras de constancia, recuerdo, errores superados y escritura.
- **Configuración y Acerca de:** perfil, modelos/claves de IA, recordatorios, respaldos y estado de la app.

---

## 4. Regla de Lenguaje 100% Humano en Toda la App

| Prohibido en pantalla | Usar en su lugar |
| :--- | :--- |
| *Socrático / ZPD / Andamiaje* | *Escritura guiada / Pistas de mejora* |
| *SRS / FSRS / Repetición espaciada* | *Repaso Inteligente / Tarjetas de repaso* |
| *Leeches / Clínica de Leeches* | *Palabras difíciles* |
| *Interlengua / Fosilización / Probation* | *Errores frecuentes / En comprobación final* |
| *Noticing the Gap / MTLD / Self-Repair* | *Cómo suena más natural / Variedad / Autocorrección* |
| *Shadowing / Breath-Group* | *Imitar ritmo por frases cortas* |
| *VAD / DSP / PTR / MLR / Input i+1* | *(Funciones eliminadas; nunca mostrar)* |
