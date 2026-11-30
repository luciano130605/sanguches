# Sanguchería QR

El cliente escanea un QR, pone su nombre y arma su sánguche desde el celular. Recibe un comprobante con número, paga en la caja y recién ahí el pedido pasa a la cocina. Cuando está listo, el comprobante se pone de color y el celular vibra.

**Stack:** Vite + React + TypeScript + Tailwind v4 + Hugeicons · API en Vercel Functions + MongoDB Atlas.

**En producción:** https://sangucheria.qr.lucianodelapena.com

## Pantallas

| Ruta | Quién la usa | Qué hace |
|---|---|---|
| `/p/:slug` | Cliente (lo abre el QR) | Nombre → armarlo de cero o partir de uno "de la casa" y modificarlo, todo en una pantalla → acompañamientos → confirmar |
| `/p/:slug/pedido/:id` | Cliente | Comprobante en vivo: *Acercate a la caja* → *Pagado* → *¡Listo!* → calificación con estrellas |
| `/caja` | Cajero | Pedidos por cobrar (buscar por número o nombre), cobrado del día, listos para entregar |
| `/cocina` | Cocina | Solo pedidos **ya cobrados**, el más viejo primero, con el detalle por paso y las aclaraciones resaltadas |
| `/llamador/:slug` | Tele del local | "Preparando" y "Retirá tu pedido" con número y nombre |
| `/admin` | Dueño | Abrir o cerrar el local, ingredientes y precios, de la casa, acompañamientos, **opiniones**, QR |

## Cómo funciona el armado

- **Precio base** del sánguche, más lo que suma cada ingrediente.
- **Pasos** (Pan, Fiambre, Queso…), cada uno con mínimo y máximo. Por ejemplo, Pan: mín. 1 y máx. 1; Salsas: mín. 0 y máx. 3. Si el dueño agrega un paso "Aderezos", aparece solo en el flujo del cliente.
- Cuando se acaba un ingrediente, el dueño lo apaga y deja de aparecer. Los "de la casa" que lo usan muestran "Hoy no hay X, podés modificarlo".
- **De la casa:** armados predefinidos. El cliente los agrega con un toque o los modifica, y en la cocina sale "(modificado)" con el detalle completo.

## Reglas importantes

- **El cliente puede cancelar mientras no pagó.** En el comprobante tiene "Cancelar pedido", con dos opciones: cancelarlo del todo o "Cancelar y corregir", que lo devuelve al carrito con todo cargado. Una vez pagado ya no puede (lo resuelve la caja). Si la caja intenta cobrar un pedido que el cliente acaba de cancelar, no se cobra y aparece el aviso "El cliente canceló este pedido".
- **No se cocina nada sin pagar.** La cocina solo ve pedidos marcados como cobrados.
- Un pedido sin pagar **vence a los 15 minutos** (`EXPIRE_MINUTES` en `src/lib/types.ts`). La caja puede "cobrar igual" uno vencido si el cliente está ahí.
- El número de pedido arranca en 1 cada día (hora de Argentina).
- **El precio lo calcula el servidor.** El cliente manda solo los ids de los ingredientes. La función `create_order` valida las reglas, que no haya nada agotado y que el local esté abierto, y congela nombres y precios en el pedido. Así nadie puede mandar un total trucho, y si después cambiás un precio, los pedidos viejos no se alteran.

## Combos y tiempo estimado

- **Combos fijos** (panel → Ingredientes y precios → Combos): un "de la casa" + acompañamientos a precio cerrado. El panel muestra cuánto ahorra el cliente y avisa si el combo no tiene descuento. El cliente los ve arriba del todo, con el precio por separado tachado.
- **Tiempo estimado:** en el comprobante. Antes de pagar dice "si pagás ahora, está listo en ~X min"; después de pagar, "listo en ~X min" y va bajando. Se calcula como *(sánguches que hay antes en la cocina + los tuyos) × minutos por sánguche*, menos lo que la cocina ya avanzó. Los minutos por sánguche arrancan con el valor que pongas en **Local** y se van corriendo hacia el tiempo real medido en el día. Con 8 pedidos terminados usa solo el real.

## Correrlo

```bash
npm install
npm run dev
```

Sin `.env` arranca en **modo demo**, con la sanguchería "Don Tito" cargada. Mientras corre `npm run dev`, los datos se guardan en `.demo-db.json` y se **comparten entre todos los dispositivos**: el celular hace el pedido y la compu lo ve en la caja y en la cocina.

### Probar con el celular

- **Misma WiFi:** la terminal muestra una dirección `Network` (ej. `http://192.168.0.15:5173`). El panel la detecta sola en **QR y llamador**.
- **Túnel** (VS Code dev tunnels, ngrok, cloudflared): en **QR y llamador → Dirección del QR**, pegás la URL del túnel (ej. `https://xxxx-5173.brs.devtunnels.ms`) y el QR pasa a apuntar ahí. En VS Code el puerto tiene que estar en **Public**. Los dominios de túneles ya están habilitados en `vite.config.ts` (`allowedHosts`).

Para ver el circuito: escaneá el QR con el celular, hacé un pedido, cobralo en `/caja`, marcalo listo en `/cocina` y calificalo desde el comprobante.

## Producción: Vercel + MongoDB Atlas

```
navegador ──► Vercel (sitio estático, Vite)
          └─► /api/*  ──► api/handler.ts (una sola función) ──► server/api.ts ──► MongoDB Atlas
```

### Variables de entorno (Vercel → Settings → Environment Variables)

| Variable | Valor |
|---|---|
| `VITE_BACKEND` | `mongo` (hace que la app use la API en vez del modo demo) |
| `MONGODB_URI` | La URL de conexión de Atlas (`mongodb+srv://…`) |
| `MONGODB_DB` | `sanguches` |
| `SESSION_SECRET` | Texto largo al azar. Generalo con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ALLOW_SIGNUP` | `true` para crear tu cuenta; después ponelo en `false` para que nadie más se registre |
| `ABLY_API_KEY` | Opcional. Clave de [Ably](https://ably.com) para que cocina, caja, llamador y comprobante se actualicen al instante (WebSocket). Sin ella se actualizan cada 3 s |

En Atlas: **Network Access** tiene que permitir `0.0.0.0/0`, porque Vercel no tiene una IP fija.

### Primer uso

1. Entrá a la web, tocá **"¿No tenés cuenta? Creala"** y registrate.
2. Creá tu local con el link `don-tito` (o el que quieras). Arranca con la plantilla de fiambres.
3. Abrilo con el interruptor **Abierto** y listo: el QR está en **QR y llamador**.

### Probar la API en tu compu

En `.env.local`:

```
VITE_BACKEND=mongo
MONGODB_URI=memory          # o tu URL de Atlas
SESSION_SECRET=cualquier-texto-de-mas-de-16-caracteres
```

`npm run dev` levanta la app y la API juntas. Con `MONGODB_URI=memory` usa una base en memoria (se borra al reiniciar).

### Seguridad

- **Contraseñas** guardadas con scrypt y sal. La sesión es una cookie `httpOnly` firmada con HMAC (30 días).
- **Cada dueño solo ve y toca su local:** la API revisa el dueño en cada pedido, cada ingrediente y cada combo, y que las referencias (el grupo de un ingrediente, el sánguche de un combo) sean del mismo local.
- **El cliente no manda precios:** solo ids. El servidor arma el pedido con el catálogo actual, valida las reglas y el stock, y congela nombres y precios.
- **Número de pedido correlativo por día**, atómico aunque entren dos pedidos a la vez.
- **Estados protegidos:** no se cobra un pedido cancelado, no se cancela uno pagado.
- **Antispam:** máximo 30 pedidos sin pagar por local cada 15 minutos.

## Estructura

```
api/handler.ts          función de Vercel (todo /api/* llega acá)
server/
  api.ts                rutas, validación y permisos
  auth.ts               contraseñas y sesión
  db.ts                 conexión a MongoDB (reusada entre pedidos)
  memoryDb.ts           base en memoria para probar
src/
  lib/
    types.ts            modelo + interfaz Store
    pricing.ts          precios, reglas, combos (lo usan la app y el servidor)
    template.ts         plantilla de fiambres para locales nuevos
    eta.ts              tiempo estimado
    apiStore.ts         la app hablando con /api
    localStore.ts       modo demo
    store.ts            elige API o demo según VITE_BACKEND
  pages/                Pedir, Comprobante, Caja, Cocina, Llamador, Admin, Login
  components/           Builder, ArmadoTab, LocalTab, QrTab, RateCard, OpinionesTab…
demo-server.ts          modo demo compartido + API en desarrollo
vercel.json             /api/* → la función; el resto → la app
```

## Próximos pasos posibles

- **Pagar con Mercado Pago desde el celular** y saltear la caja: un webhook marca el pedido como `paid`.
- **Avisos en tiempo real** (por ejemplo con Server-Sent Events o Pusher) en lugar de consultar cada 3 s, si el local tiene mucho volumen.
- **Impresora térmica** en la caja o la cocina (ESC/POS vía WebUSB o un servidorcito local).
- **Estadísticas:** ventas por día, ingredientes más pedidos, horas pico.
- **Combos y descuentos.**
- **Varios usuarios por local** (cajero y cocinero con su propio login) con una tabla `shop_members`.
