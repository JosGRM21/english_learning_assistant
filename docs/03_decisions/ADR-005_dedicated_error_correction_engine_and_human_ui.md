---
doc_id: ADR-005
title: ADR-005 — Corrección de Errores Independiente (3 Pasos) e Interfaz 100% Humana
status: accepted
domain: decisions
depends_on: [02_pedagogical_science_foundation.md, 06_error_correction_lab.md]
---

# ADR-005: Corrección de Errores Independiente (3 Pasos) e Interfaz 100% Humana

- **Estado:** Aceptado
- **Decisión:**
  1. **Sección propia y simplificada de Corrección de Errores (3 pasos):**
     - Agrupa errores repetidos por patrón real (cero gasto de IA en recaídas) con un paquete compacto reutilizable sin conexión.
     - Flujo de **3 pasos claros** con sesiones cortas de 3–5 minutos y espaciado simple: *Entender → Practicar en contextos nuevos → Comprobar silenciosamente al escribir*.
     - Prioriza errores de inglés vivo que afectan comprensión o suenan claramente no nativos (sin normas editoriales por defecto).
  2. **Lenguaje 100% natural en toda la interfaz (incluida Progreso):** prohibido mostrar jerga técnica de programación, nombres de algoritmos o siglas académicas en pantalla.
- **Justificación:** memorizar una sola tarjeta *"frase mala → frase buena"* no transfiere a contextos nuevos, pero un motor de 5 fases con un segundo calendario complejo duplica la carga mental y de desarrollo. Los 3 pasos conservan el impacto pedagógico real con máxima simplicidad.
