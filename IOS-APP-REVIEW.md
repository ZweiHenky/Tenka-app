# Reenvío de Tenka a App Review

## Antes de enviar el binario

1. Genera una nueva compilación iOS con el perfil de producción. EAS usa numeración
   remota automática. Comprueba que el número sea superior al 32 y prueba esa misma
   compilación en TestFlight, incluido un iPad.
2. En Inicio, pulsa **Cómo llegar** en una liga con dirección. Prueba Apple Maps,
   Google Maps y Cancelar. Repite desde la dirección del detalle público y el
   detalle administrativo. Deniega el permiso de ubicación de Tenka y comprueba que
   aún puedes abrir la sede. Prueba también una dirección sin coordenadas.
3. Con una cuenta organizadora, abre **Cuenta → Planes y facturación**. Comprueba
   precio mensual localizado, renovación, enlaces legales, compra, cancelación
   del diálogo, restauración tras reinstalar y administración en Apple.
   Comprueba que el servidor muestre Plan 1 activo y permita crear una cuarta
   división en una liga de prueba autorizada. Comprueba también el vencimiento.
4. **Bloqueo de reenvío:** si la compra de prueba se queda en verificación, detén
   el envío. TestFlight y App Review pueden producir transacciones Sandbox con
   una app conectada al servidor de producción. `backend/src/modules/billing/revenueCatClient.ts`
   consulta únicamente `production` cuando `APP_ENV=production` y `adFreeService.ts`
   exige el mismo ambiente. Validar en staging por sí solo no cubre este caso.
   Se necesita una ruta de verificación aislada para compras de prueba si no existe
   en el despliegue. No mezclar coberturas, aceptar un entorno indicado por el cliente
   ni conceder acceso real a partir de un recibo Sandbox.

## App Store Connect

- En **Monetización → Suscripciones**, revisa Plan 1 mensual
  (`studio.tenka.plan1.monthly.v1`). Completa los metadatos, disponibilidad y precio.
  En la información de revisión adjunta una captura real donde se vean el producto,
  el precio y el botón de suscripción. Utiliza una cuenta de prueba sin datos personales.
- En la versión de iOS, selecciona el nuevo binario y añade Plan 1 en
  **Compras dentro de la app y suscripciones**. Verifica que ambos formen parte del
  envío. Probar una compra en Sandbox no envía el producto a revisión.
- Comprueba la [política de privacidad](https://tenka.studio/aviso-de-privacidad)
  en el campo correspondiente. Incluye en la descripción el enlace a la
  [licencia estándar de Apple](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/)
  si es la que utiliza Tenka. Si hay una licencia personalizada, alinea la app y los metadatos.
- Facilita al equipo de revisión acceso de organizador y una liga con dirección.
  Usa los campos privados de acceso de App Store Connect. Documenta cualquier
  diferencia real de comportamiento por región.

## Privacidad

La búsqueda cercana solicita permiso en primer plano. Envía coordenadas
redondeadas a tres decimales al servidor para ordenar ligas. Apple clasifica esa
resolución como ubicación precisa. Revisa si se conserva más allá de atender la
petición, también en registros, intermediarios y SDK, y si se vincula a la cuenta.
Si corresponde declararla, indica su finalidad funcional. Revisa por separado la
dirección de la sede elegida por el organizador.

En el código revisado, `ADS_ENABLED=false` bloquea la inicialización de anuncios,
OneSignal tiene `disableLocation` configurado y RevenueCat gestiona las compras.
Comprueba el informe de privacidad del archivo nativo y el tráfico real de los SDK.
Si no hay rastreo según Apple, un administrador o titular debe corregir y publicar
las respuestas de **Privacidad de la app**, incluidos los demás tipos de datos
marcados para rastreo. Si existe rastreo, impídelo antes del consentimiento ATT
y cuando se rechace. El permiso de ubicación no sustituye ATT.

## Respuesta sugerida una vez comprobados los puntos anteriores

> Hola, gracias por la revisión. En Inicio → Cómo llegar y en el detalle de la
> liga se puede elegir Apple Maps o Google Maps. Adjuntamos la suscripción
> mensual Plan 1 a esta versión. Se accede con una cuenta organizadora desde
> Cuenta → Planes y facturación, donde también se pueden restaurar compras.
> La ubicación de Ligas cercanas se utiliza para ordenar los resultados.
> Hemos actualizado la información de privacidad en App Store Connect.

Añade la conclusión verificada sobre rastreo en iOS o la ubicación exacta de
la solicitud ATT, según corresponda.

Referencias: [privacidad de la app](https://developer.apple.com/app-store/app-privacy-details/),
[envío de compras y suscripciones](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/).
