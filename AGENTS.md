# Tenka · app

App de Expo, React Native y TypeScript. Usa **npm** desde `frontend/`. Conserva cambios locales.
No instales dependencias ni modifiques `app.json`, Babel, Metro u otra configuración de proyecto
sin autorización. El usuario realiza las compilaciones nativas.

## Comandos y versiones

| Tarea | Comando |
| --- | --- |
| Iniciar Expo | `npm start` |
| Web | `npm run web` |
| Tipos | `npm run typecheck` |
| Lint | `npm run lint` |
| Pruebas unitarias | `npm test` |
| Pruebas por ruta | `npm test -- src/features/jugador` |
| Grupos de pruebas | `npm run test:division`, `npm run test:stores`, `npm run test:shared`, `npm run test:arbitraje` |

Antes de escribir código de la app, confirma las versiones en `package.json` y consulta
la documentación del SDK instalado: [Expo 57](https://docs.expo.dev/versions/v57.0.0/).
Comprueba la compatibilidad nativa de iOS y Android. Algunas funciones requieren un cliente
de desarrollo o una build nativa y no se pueden validar en Expo Go.

## Dónde trabajar

Rutas relativas a `src/`. Sigue los patrones de la funcionalidad que estás cambiando.

| Directorio | Responsabilidad |
| --- | --- |
| `app/` | Rutas Expo Router, grupos `(auth)`, `(drawer)` y `(public)`, layouts y composición |
| `features/` | API, hooks, pantallas, componentes y utilidades por dominio |
| `domain/interfaces/` | Contratos de datos de la app |
| `infrastructure/` | Clientes HTTP, sesión, entorno, medios y proveedores nativos |
| `stores/` | Estado local Zustand y persistencia explícita |
| `shared/` | Controles reutilizables, hooks y funciones independientes del dominio |
| `constants/` | Paletas, tema y valores compartidos |

## Datos, caché y privacidad

- TanStack Query maneja datos remotos. Reutiliza hooks y claves existentes. Activa consultas
  según sesión, foco, formato y disponibilidad de IDs. Diferencia carga, error y colección vacía.
- Después de una mutación, sincroniza detalle, listas, páginas infinitas y consultas derivadas.
  Comprueba el resultado canónico si se perdió la respuesta. Evita duplicar escrituras al reintentar.
  Una cancelación `ERR_CANCELED` no requiere aviso de fallo de red.
- El backend puede desplegarse por separado. Declara opcionales las relaciones que puedan faltar
  en respuestas antiguas y usa acceso seguro. No inventes resultados, permisos ni estadísticas.
- Las consultas públicas excluyen borradores incluso para el propietario. La pantalla administrativa
  obtiene divisiones con `useDivisions`. Respeta las proyecciones y los permisos de cada ruta.
- Usa `api` para sesión y `anonymousApi` para el enlace arbitral. No envíes cookies junto con
  el token del árbitro. Redacta parámetros sensibles y cuerpos de errores antes de almacenarlos.
- Persiste únicamente los datos necesarios. Cuida hidratación, migración y cambio de usuario.
  Mantén secretos, tokens de enlaces, teléfonos y coordenadas fuera de AsyncStorage y registros.

## Interfaz y navegación

- Usa `usePalette()` y los tokens de `constants/theme.ts`. Recalcula estilos dependientes del tema.
  Conserva formularios y navegación al cambiar de tema. Mantén textos en español y controles accesibles.
- Reutiliza los controles de `shared/components/`. En `AppBottomSheetModal` usa el desplazamiento
  de la hoja o una lista compatible de `@gorhom/bottom-sheet` con `scrollable={false}`.
- Protege entradas repetidas con `useNavGuard`. En formularios, confirma la salida si hay cambios.
  Marca la salida permitida **antes** de volver tras guardar. Cubre el botón de Android y el teclado.
- Coordina tours, consentimiento, permisos, compras y autenticación mediante `nativePresentation`.
  Usa `tourConfig` y un único `ManagedTourOverlay`. `TOURS_QUE_SE_REPITEN` debe publicarse vacío.
- Para imágenes, usa la carga firmada de `infrastructure/cloudinary/upload.ts` y el tipo de recurso
  adecuado. Envía el `mediaAssetId` confirmado a la API y conserva el manejo de intentos abandonados.
- Consulta [Interfaz y flujos](../docs/FRONTEND-UI.md) para hojas, formularios, tours, ubicación y temas.

## Reglas por funcionalidad

- **Sesión y perfiles:** acceso social y consulta de Mi perfil por sesión. El teléfono privado
  es único entre perfiles y solo se valida su formato. Sin OTP. La app recibe `telefonoRegistrado`.
  Comparte `PlayerProfileForm` entre Mi perfil y el alta sin cuenta. Usa código o QR para buscar.
  El capitán gestiona al jugador sin cuenta solo en su equipo de origen. El dorsal se resuelve
  por `equipoId`. Ver [Identidad deportiva](../docs/PLAYER-IDENTITY.md).
- **Programación:** conserva la selección manual de semana en el borrador y salta fechas vencidas.
  Mover la semana no crea jornadas. Respeta días por cancha, reservas, cruces, descanso y partidas
  de eliminatorias con fechas independientes. Ver [Programación](../docs/SCHEDULING.md).
- **Competencia:** usa `TipoCompetencia.codigo`, `EstadoLiga.codigo` y las capacidades del formato.
  No cambies el formato al editar. Distingue cuadro puro y liga, y revisa visibilidad de pestañas,
  cierre, reapertura y palmarés. Ver [Competencia](../docs/COMPETITION.md).
- **Resultados:** conserva preferencias e historial. Usa las utilidades comunes para captura
  administrativa y arbitral. Consulta [Registro](../docs/MATCH-REGISTRATION.md)
  y [Tarjetas](../docs/MATCH-CARDS.md).
- **Ligas cercanas:** permiso en primer plano, activación explícita y precisión de `location-policy.ts`.
  Al desactivar, limpia coordenadas en memoria y consultas relacionadas.
- **Notificaciones:** conserva la sincronización de sesión, dispositivo y seguimiento de divisiones.
  Los favoritos son locales. Consulta [Notificaciones](../docs/NOTIFICATIONS.md).
- **Planes:** Gratis y Plan 1 son las opciones de lanzamiento. Usa `ManagementAccessGate` y los
  permisos del servidor. No concedas acceso desde el SDK de compras. Consulta
  [monetización](../docs/MONETIZATION-ADS.md) y [configuración](../docs/AD-FREE-SUBSCRIPTION-SETUP.md).
- **Publicidad:** revisa `features/ads/config.ts` y `policy.ts` antes de asumir que está habilitada.
  Conserva consentimiento, cobertura, límites y unidades de prueba. Ver [Android](../docs/ADMOB-ANDROID-SETUP.md)
  e [iOS](../docs/ADMOB-IOS-SETUP.md).
- **Plataforma y sesión:** la medición de plataforma requiere sesión, deduplicación y cancelación.
  Consulta [Panel privado](../landing/ADMIN-DASHBOARD.md) y [Apple](../docs/APPLE-SIGN-IN.md).

## Antes de entregar

Ejecuta las pruebas relacionadas, tipos y lint. Para cambios de interfaz verifica tema claro y
oscuro, teclado, accesibilidad, navegación y tamaños de pantalla cuando el entorno lo permita.
Indica qué no se pudo probar en dispositivo. Mantén los detalles extensos en la guía temática.
`CLAUDE.md` únicamente importa este archivo.
