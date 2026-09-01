# 📋 Información que envía la Página Web al Sistema de Gestión

## 🔗 Endpoint de Conexión

**URL:** `https://hotel-santino-backend-production.up.railway.app/reservas-web`  
**Método:** `POST`  
**Content-Type:** `application/json`

---

## 📤 Datos que se Envían (Formato JSON)

Cuando un usuario completa el formulario de reserva y lo envía, la página web envía los siguientes datos al sistema de gestión:

```json
{
  "firstName": "Juan",
  "lastName": "Pérez",
  "email": "juan.perez@ejemplo.com",
  "phone": "1234567890",
  "checkin": "2024-12-25",
  "checkout": "2024-12-27",
  "roomType": "Estándar",
  "guests": 2,
  "requests": "Solicitudes especiales del cliente (opcional)",
  "pet": false
}
```

---

## 📝 Descripción Detallada de Cada Campo

### 1. **firstName** (string, requerido)
- **Descripción:** Nombre del huésped
- **Origen:** Campo del formulario `<input name="firstName">`
- **Ejemplo:** `"Juan"`
- **Validación:** Campo requerido en el formulario

### 2. **lastName** (string, requerido)
- **Descripción:** Apellido del huésped
- **Origen:** Campo del formulario `<input name="lastName">`
- **Ejemplo:** `"Pérez"`
- **Validación:** Campo requerido en el formulario

### 3. **email** (string, requerido)
- **Descripción:** Correo electrónico del huésped
- **Origen:** Campo del formulario `<input type="email" name="email">`
- **Ejemplo:** `"juan.perez@ejemplo.com"`
- **Validación:** Campo requerido, formato de email validado por HTML5

### 4. **phone** (string, requerido)
- **Descripción:** Teléfono del huésped
- **Origen:** Campo del formulario `<input type="tel" name="phone">`
- **Ejemplo:** `"1234567890"` o `"3756444420"`
- **Validación:** Campo requerido en el formulario

### 5. **checkin** (string, requerido)
- **Descripción:** Fecha de entrada (check-in)
- **Formato:** `YYYY-MM-DD` (formato ISO 8601)
- **Origen:** Campo del formulario `<input type="date" name="checkin">`
- **Ejemplo:** `"2024-12-25"`
- **Validación:** 
  - Campo requerido
  - Fecha mínima: fecha actual
  - Debe ser anterior a checkout

### 6. **checkout** (string, requerido)
- **Descripción:** Fecha de salida (check-out)
- **Formato:** `YYYY-MM-DD` (formato ISO 8601)
- **Origen:** Campo del formulario `<input type="date" name="checkout">`
- **Ejemplo:** `"2024-12-27"`
- **Validación:** 
  - Campo requerido
  - Debe ser posterior a checkin
  - Fecha mínima: día siguiente al checkin

### 7. **roomType** (string, requerido)
- **Descripción:** Tipo de habitación seleccionada
- **Valores posibles:** 
  - `"Estándar"`
  - `"Confort"`
- **Origen:** Campo del formulario `<select name="roomType">`
- **Ejemplo:** `"Estándar"`
- **Validación:** Campo requerido, debe seleccionar una opción

### 8. **guests** (number/integer, requerido)
- **Descripción:** Número de huéspedes
- **Origen:** Campo del formulario `<select name="guests">`
- **Procesamiento:** Se convierte a número entero con `parseInt()`
- **Valores posibles:** 1, 2, 3, 4, 5, 6, 7, 8
- **Ejemplo:** `2`
- **Validación:** Campo requerido

### 9. **requests** (string, opcional)
- **Descripción:** Solicitudes especiales o comentarios del cliente
- **Origen:** Campo del formulario `<textarea name="requests">`
- **Ejemplo:** `"Traerá mascota, necesita cuna para bebé, llegará tarde"`
- **Valor por defecto:** `null` si está vacío
- **Validación:** Campo opcional

### 10. **pet** (boolean, opcional)
- **Descripción:** Indica si el huésped viajará con mascota
- **Origen:** Campo del formulario `<input type="checkbox" name="pet">`
- **Valores posibles:**
  - `true` si el checkbox está marcado
  - `false` si el checkbox NO está marcado
- **Procesamiento:** Se convierte de `"on"` (valor del checkbox) a `true`, o `false` si no está marcado
- **Ejemplo:** `false` o `true`
- **Nota:** El costo de mascota ($7.000) se calcula en el frontend pero NO se envía como campo separado

### 11. **tipoPago** (string, opcional)
- **Descripción:** Tipo de pago seleccionado
- **Valor por defecto:** `"transferencia"`
- **Origen:** Se envía automáticamente con valor fijo `"transferencia"`
- **Ejemplo:** `"transferencia"`
- **Nota:** Actualmente la página web siempre envía `"transferencia"` como valor por defecto

### 12. **montoSeña** (number/float, opcional)
- **Descripción:** Monto de la seña calculado (50% del precio total)
- **Valor por defecto:** `null` (si no se puede calcular)
- **Origen:** Se calcula automáticamente antes de enviar:
  - Precio base = precio por noche × número de noches
  - Precio total = precio base + costo de mascota (si aplica)
  - Monto seña = 50% del precio total
- **Ejemplo:** `45000.0` o `null`
- **Nota:** Si el backend recibe `null`, calculará automáticamente el 50% del precio total

---

## 🔍 Ejemplo Real de Petición HTTP

### Headers enviados:
```
Content-Type: application/json
Accept: application/json
X-Requested-With: XMLHttpRequest
```

### Body (JSON):
```json
{
  "firstName": "María",
  "lastName": "González",
  "email": "maria.gonzalez@gmail.com",
  "phone": "3756123456",
  "checkin": "2024-12-20",
  "checkout": "2024-12-22",
  "roomType": "Confort",
  "guests": 3,
  "requests": "Llegaremos alrededor de las 14:00 hs",
  "pet": true,
  "tipoPago": "transferencia",
  "montoSeña": 45000.0
}
```

---

## 📊 Resumen de Campos

| Campo | Tipo | Requerido | Descripción |
|-------|------|-----------|-------------|
| `firstName` | string | ✅ Sí | Nombre del huésped |
| `lastName` | string | ✅ Sí | Apellido del huésped |
| `email` | string | ✅ Sí | Email del huésped |
| `phone` | string | ✅ Sí | Teléfono del huésped |
| `checkin` | string (YYYY-MM-DD) | ✅ Sí | Fecha de entrada |
| `checkout` | string (YYYY-MM-DD) | ✅ Sí | Fecha de salida |
| `roomType` | string | ✅ Sí | Tipo de habitación ("Estándar" o "Confort") |
| `guests` | number | ✅ Sí | Número de huéspedes (1-8) |
| `requests` | string | ❌ No | Solicitudes especiales (puede ser `null`) |
| `pet` | boolean | ❌ No | Si viaja con mascota (`true` o `false`) |
| `tipoPago` | string | ❌ No | Tipo de pago (por defecto `"transferencia"`) |
| `montoSeña` | number (float) | ❌ No | Monto de seña calculado (puede ser `null`) |

---

## ⚠️ Notas Importantes

1. **Formato de fechas:** Las fechas se envían en formato ISO 8601 (`YYYY-MM-DD`), sin hora.

2. **Conversión de tipos:**
   - `guests` se convierte a número entero antes de enviar
   - `pet` se convierte de string `"on"` a boolean `true/false`
   - `requests` puede ser `null` si está vacío

3. **Validación previa:** 
   - La página web valida que la disponibilidad esté verificada antes de permitir enviar la reserva
   - Los campos requeridos están validados en el HTML

4. **Respuesta esperada del sistema:**
   - El sistema debe responder con un JSON que contenga:
     - `success`: boolean
     - `confirmacion`: string (número de confirmación, ej: "CS12345678")
     - O `error`: string (si hay un error)

---

## 🔄 Flujo Completo

1. Usuario completa el formulario de reserva
2. Usuario verifica disponibilidad (esto consulta otro endpoint: `/verificar-disponibilidad`)
3. Si hay disponibilidad, el usuario puede enviar la reserva
4. Al enviar, se hace POST a `/reservas-web` con los datos del formulario
5. El sistema de gestión procesa la reserva y responde con número de confirmación
6. La página web muestra el número de confirmación al usuario

---

## 📍 Ubicación en el Código

- **Función que envía los datos:** `sendToManagementSystem()` en `script.js` (líneas 303-354)
- **Formulario HTML:** `<form id="reservationForm">` en `index.html` (línea 1739)

---

**Última actualización:** Diciembre 2024

