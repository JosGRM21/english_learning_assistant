---
doc_id: ADR-003
title: ADR-003 — Control Manual Estricto del Modelo de IA con Catálogo Editable
status: accepted
domain: decisions
depends_on: [03_ai_gateway_and_quota_policy.md]
---

# ADR-003: Control Manual Estricto del Modelo de IA con Catálogo Editable

- **Estado:** Aceptado
- **Decisión:**
  1. **Sin cambio automático entre modelos:** toda consulta utiliza estrictamente el modelo seleccionado por el usuario. Si se agota la cuota diaria o el servicio no está disponible, se avisa con claridad y acceso directo a **Configuración**, nunca cambiando de modelo en silencio.
  2. **Rotación entre claves del mismo modelo:** si el usuario agrega varias claves activas, ante un límite temporal la app puede rotar únicamente entre claves configuradas para **ese mismo modelo**.
  3. **Catálogo editable:** la lista de modelos disponibles puede actualizarse desde **Configuración** sin listas rígidas.
- **Justificación:** cambiar silenciosamente a un modelo más débil degrada la calidad de las correcciones de escritura y enriquecimiento de vocabulario sin consentimiento del usuario.
