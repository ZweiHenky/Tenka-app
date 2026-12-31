export interface Faq {
  id: string;
  category: FaqCategoryId;
  question: string;
  answer: string;
  keywords: string[];
}

export type FaqCategoryId = "general" | "equipos" | "organizar-liga";

export interface FaqCategory {
  id: FaqCategoryId | "todas";
  label: string;
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  { id: "todas", label: "Todas" },
  { id: "general", label: "General" },
  { id: "equipos", label: "Jugadores y equipos" },
  { id: "organizar-liga", label: "Organizar una liga" },
];

export const FAQS: Faq[] = [
  {
    id: "ver-partidos",
    category: "general",
    question: "¿Cómo veo horarios y resultados?",
    answer:
      "Busca la liga en Inicio, elige la división y entra en Horario o Posiciones. Puedes consultar sin iniciar sesión.",
    keywords: ["buscar", "liga", "jornada", "partido", "marcador", "sin cuenta"],
  },
  {
    id: "notificaciones",
    category: "general",
    question: "¿Cómo recibo avisos?",
    answer:
      "Abre una liga, elige la división y toca “Seguir esta división”. Permite las notificaciones para recibir avisos de nuevas jornadas.",
    keywords: ["notificaciones", "seguir", "division", "jornada", "permiso"],
  },
  {
    id: "crear-perfil",
    category: "equipos",
    question: "¿Cómo creo mi perfil de jugador?",
    answer:
      "Inicia sesión con Google o Apple y entra en Mi perfil. Completa tu nombre, posición, teléfono y una foto clara del rostro; tu teléfono no es público.",
    keywords: ["cuenta", "sesion", "registrar", "foto", "telefono", "posicion"],
  },
  {
    id: "agregar-jugadores",
    category: "equipos",
    question: "¿Cómo creo un equipo y agrego jugadores?",
    answer:
      "En Mis equipos toca “+” y escribe el nombre. Abre el equipo → Jugadores → Agregar jugador, busca su código o escanea su QR y asigna un dorsal.",
    keywords: ["crear equipo", "plantilla", "codigo", "qr", "dorsal", "buscar"],
  },
  {
    id: "jugador-sin-cuenta",
    category: "equipos",
    question: "¿Puedo registrar un jugador sin cuenta?",
    answer:
      "Sí: en tu equipo → Jugadores → Agregar jugador, elige “Registrar jugador sin cuenta” y completa sus datos, teléfono y foto. Para jugar en otros equipos, deberá iniciar sesión y pedir a soporte que vincule ese mismo perfil a su cuenta.",
    keywords: ["sin app", "capitan", "registrar", "vincular", "soporte"],
  },
  {
    id: "registrar-telefono",
    category: "equipos",
    question: "¿Qué hago si mi teléfono ya está registrado?",
    answer:
      "Escribe a support@tenka.studio para recuperar o corregir tu perfil; incluye tu código de jugador si lo tienes. No crees otro perfil ni envíes teléfono o documentos por correo.",
    keywords: ["identidad", "duplicado", "recuperar", "corregir", "vincular"],
  },
  {
    id: "crear-liga",
    category: "organizar-liga",
    question: "¿Cómo creo una liga?",
    answer:
      "Entra en Mis ligas, activa “Administración de ligas” si se solicita y toca “+”. Crea la liga, agrega sus divisiones y usa “Publicar división” para que puedan verla los demás.",
    keywords: ["organizador", "crear division", "publicar", "borrador"],
  },
  {
    id: "agregar-equipos-division",
    category: "organizar-liga",
    question: "¿Cómo inscribo equipos en una división?",
    answer:
      "Abre la división → Equipos → Agregar → “Agregar equipo nuevo” y escanea el QR del equipo. Su capitán puede mostrarlo desde Mis equipos.",
    keywords: ["qr", "agregar equipo", "escanear", "inscribir", "capitan"],
  },
  {
    id: "generar-jornada",
    category: "organizar-liga",
    question: "¿Cómo genero una jornada?",
    answer:
      "En Equipos selecciona quiénes participan en la próxima jornada. En Programación revisa equipos, fechas, horas y canchas, y toca “Generar jornada”.",
    keywords: ["programacion", "horario", "habilitados", "arbitraje pagado"],
  },
  {
    id: "resultados",
    category: "organizar-liga",
    question: "¿Cómo registro los resultados?",
    answer:
      "Abre la jornada y el partido, captura el marcador y toca “Finalizar partido”. Para que lo haga el árbitro, abre “Acceso del árbitro” en el partido y toca “Crear y compartir”.",
    keywords: ["resultado", "marcador", "arbitro", "enlace", "finalizar"],
  },
];
