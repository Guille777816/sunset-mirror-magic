import { DICIEMBRE_2026_PARTE_1 } from "@/data/revista/diciembre-2026-parte1";
import { DICIEMBRE_2026_PARTE_2 } from "@/data/revista/diciembre-2026-parte2";
import { LANZAMIENTOS_ESPECIALES_1 } from "@/data/revista/lanzamientos-especiales-1";
import { LANZAMIENTOS_ESPECIALES_2 } from "@/data/revista/lanzamientos-especiales-2";

export type RevistaCategory =
  | "actualidad"
  | "lanzamientos"
  | "seguridad-vial"
  | "guias-tecnicas"
  | "mantenimiento"
  | "camiones-y-clasicos";

export const REVISTA_CATEGORY_META: Record<
  RevistaCategory,
  { label: string; shortLabel: string }
> = {
  actualidad: { label: "Actualidad del Sector", shortLabel: "Actualidad" },
  lanzamientos: { label: "Lanzamientos", shortLabel: "Lanzamientos" },
  "seguridad-vial": { label: "Seguridad Vial", shortLabel: "Seguridad" },
  "guias-tecnicas": { label: "Guías Técnicas", shortLabel: "Técnica" },
  mantenimiento: { label: "Mantenimiento", shortLabel: "Mantenimiento" },
  "camiones-y-clasicos": {
    label: "Camiones, Agro y 4x4",
    shortLabel: "Camiones y 4x4",
  },
};

export type ArticleBlock =
  | { type: "paragraph"; text: string }
  | { type: "callout"; tone: "warning" | "info"; title?: string; text: string }
  | { type: "bullets"; items: Array<{ lead?: string; text: string }> }
  | { type: "steps"; items: Array<{ title: string; text: string }> }
  | { type: "timeline"; items: Array<{ year: string; text: string }> }
  | {
      type: "table";
      headers: string[];
      rows: string[][];
    }
  | {
      type: "image";
      src: string;
      alt: string;
      caption: string;
    };

export interface ArticleSection {
  id: string;
  heading: string;
  blocks: ArticleBlock[];
}

export interface ArticleFaq {
  question: string;
  answer: string;
}

export interface RevistaArticle {
  slug: string;
  editionNumber: string;
  category: RevistaCategory;
  kicker: string;
  title: string;
  subtitle: string;
  excerpt: string;
  author: string;
  authorRole: string;
  publishedIso: string;
  publishedLabel: string;
  readingTime: string;
  coverImage: string;
  coverAlt: string;
  coverCaption: string;
  introParagraphs: string[];
  sections: ArticleSection[];
  conclusionParagraphs: string[];
  keyTakeaways: string[];
  faqs: ArticleFaq[];
  ctaTitle: string;
  ctaText: string;
  ctaWhatsappText: string;
}

const EDICION_BASE: RevistaArticle[] = [
  {
    slug: "son-peligrosas-las-llantas-partidas",
    editionNumber: "01",
    category: "seguridad-vial",
    kicker: "Seguridad Vial · Taller y Clásicos",
    title: "¿Son peligrosas las llantas partidas?",
    subtitle:
      "Por qué a un diseño clásico de camión se lo apodó «la hacedora de viudas», cómo distinguir en segundos los distintos tipos de llantas multipieza y qué hacer antes de acercarles una manguera de aire.",
    excerpt:
      "Algunas sí lo son, y un diseño en particular se ganó el peor apodo del oficio gomero. El problema es que solemos llamar «llanta partida» a tres ruedas muy distintas entre sí. Aprendé a identificar cuál tenés delante antes de tocar la válvula.",
    author: "Redacción Técnica Le Radial",
    authorRole: "Especialistas en Neumáticos · Buenos Aires",
    publishedIso: "2026-12-14",
    publishedLabel: "14 de diciembre de 2026",
    readingTime: "9 min de lectura",
    coverImage: "/images/revista/articulos/llanta-partida-portada.jpg",
    coverAlt:
      "Llanta de acero antigua y oxidada de camión con aro traba partido en el borde exterior y neumático viejo con cámara montado en un taller",
    coverCaption:
      "Llanta antigua de acero de camión con aro traba partido en el borde exterior y cubierta vieja con cámara montada. Identificar el tipo de llanta antes de inflar es la regla número uno.",
    introParagraphs: [
      "Algunas llantas partidas sí son extremadamente peligrosas, y un modelo en particular se ganó durante décadas el apodo más crudo de la historia del rubro: «la hacedora de viudas» (widow maker). La confusión nace porque en la calle se le dice «llanta partida» a tres diseños completamente diferentes.",
      "La llanta de dos mitades tipo Firestone RH-5°, usada en camionetas pesadas y camiones medianos de mediados del siglo XX, es la que conviene retirar de circulación. Una llanta con aro traba exterior es peligrosa si se la infla fuera de una jaula de seguridad o con piezas dañadas, pero sigue siendo atendida a diario en gomerías de camiones equipadas. Y las llantas desmontables de los autos de los años 20 juegan en otra liga por su baja presión. Acercate al vehículo, mirá la cara de la llanta y usá la tabla de abajo.",
    ],
    sections: [
      {
        id: "son-peligrosas",
        heading: "¿Son peligrosas las llantas partidas?",
        blocks: [
          {
            type: "paragraph",
            text: "Depende exactamente de qué tipo de llanta estés mirando, y por lo general podés diferenciarlas a pocos pasos de distancia sin desarmar nada.",
          },
          {
            type: "table",
            headers: ["Qué ves en la rueda", "Qué llanta es", "Quién la trabaja", "Qué conviene hacer"],
            rows: [
              [
                "No hay aro visible en la cara externa. Una costura elevada recorre el interior de la llanta cerca del centro.",
                "Llanta partida en dos mitades tipo Firestone RH-5° («hacedora de viudas»).",
                "Prácticamente nadie.",
                "No la infles. Desinflá y reemplazala por una de una pieza.",
              ],
              [
                "Un aro de acero alrededor del borde exterior de la llanta, con un corte o muesca visible.",
                "Llanta con aro traba (de 2 o 3 piezas).",
                "Gomerías de camiones y agro equipadas con jaula de inflado.",
                "Utilizable si las piezas coinciden y están sanas. Jamás inflar fuera de jaula.",
              ],
              [
                "Un único corte recto que atraviesa el aro, con traba mecánica, en autos de 1910 a 1929.",
                "Aro desmontable colapsable.",
                "Especialistas en autos antiguos y restauradores.",
                "Conservala y aprendé el armado correcto. Trabaja a baja presión.",
              ],
              [
                "Una corona de pequeños bulones alrededor de la cara de una llanta de aleación.",
                "Llanta modular de 2 o 3 piezas.",
                "Cualquier taller especializado en llantas deportivas.",
                "No es una llanta partida de camión. Nunca aflojes esos bulones con aire adentro.",
              ],
            ],
          },
          {
            type: "callout",
            tone: "warning",
            title: "Regla de oro ante la duda",
            text: "Si no estás 100 % seguro de en qué fila entra tu rueda, tratala como si fuera la primera hasta que la inspeccione un gomero especializado en pesados. Nunca le conectes la manguera de aire para «ver qué pasa».",
          },
        ],
      },
      {
        id: "por-que-hacedoras-de-viudas",
        heading: "¿Por qué las llaman «hacedoras de viudas»?",
        blocks: [
          {
            type: "paragraph",
            text: "Ese apodo pertenece a un diseño específico: la llanta Firestone RH-5°. Se desarrolló en la década de 1940 para camiones medianos y camionetas de trabajo pesado, y fue fabricada por Firestone, Budd, Kelsey-Hayes y Goodyear. Suele aparecer en pickups de 3/4 y 1 tonelada y camiones de hasta 2 toneladas fabricados entre fines de los años 40 y comienzos de los 70.",
          },
          {
            type: "paragraph",
            text: "Lo que la vuelve distinta —y traicionera— es el lugar donde se separa. En la mayoría de las llantas multipieza el aro removible está en el borde exterior, a la vista del operario. En la RH-5°, en cambio, la llanta se divide en dos mitades que encastran por el centro de la garganta: una vez colocada la cubierta, las superficies que la mantienen unida quedan totalmente ocultas a la vista.",
          },
          {
            type: "paragraph",
            text: "No podés comprobar visualmente si las dos mitades trabaron limpias, si hay óxido comiendo el labio de encastre o si el borde está vencido. Cuando esa unión cede bajo presión, la mitad exterior de la llanta sale despedida con toda la fuerza del aire comprimido. De ahí salió el nombre.",
          },
          {
            type: "paragraph",
            text: "El historial regulatorio sobre esta llanta es largo y vale conocerlo, porque en el ambiente suelen circular versiones incompletas:",
          },
          {
            type: "timeline",
            items: [
              {
                year: "1969",
                text: "La agencia de seguridad vial estadounidense (hoy NHTSA) abrió una investigación formal sobre los accidentes con la llanta RH-5°.",
              },
              {
                year: "1973",
                text: "NHTSA publicó una advertencia pública por mal armado, remarcando que jamás se debe reinflar una cubierta que rodó desinflada sin revisar antes el asiento del aro.",
              },
              {
                year: "1974",
                text: "El organismo cerró esa etapa sin declarar oficialmente un defecto de fabricación.",
              },
              {
                year: "1978",
                text: "El Instituto de Seguros para la Seguridad en Carreteras (IIHS) presentó una nueva petición formal por el riesgo de las llantas multipieza en camiones.",
              },
              {
                year: "1979",
                text: "La oficina de defectos de NHTSA invitó a los fabricantes a realizar un retiro voluntario de la RH-5° por su tasa de siniestros; Firestone rechazó el pedido.",
              },
              {
                year: "1982",
                text: "El proceso regulatorio se cerró sin una prohibición federal obligatoria.",
              },
            ],
          },
          {
            type: "paragraph",
            text: "Es decir: la RH-5° nunca tuvo un recall obligatorio ni una prohibición por ley, pero la propia industria la dejó atrás hace más de medio siglo. Firestone patentó la llanta de una sola pieza en 1957 y comenzó a retirar la RH-5° durante los años 60, luego de que en litigios judiciales se documentaran cientos de accidentes graves en talleres.",
          },
        ],
      },
      {
        id: "aro-traba-vs-llanta-partida",
        heading: "¿Las llantas con aro traba son lo mismo que una llanta partida?",
        blocks: [
          {
            type: "paragraph",
            text: "En la charla de todos los días se mete todo en la misma bolsa. En el oficio gomero, no, y conocer la diferencia cambia por completo la respuesta cuando llamás a un taller.",
          },
          {
            type: "paragraph",
            text: "Una llanta con aro traba tiene una base de una sola pieza con una canaleta mecanizada alrededor de su borde exterior. El neumático entra deslizado desde ese lado y luego se calza un aro de acero para retener el talón externo:",
          },
          {
            type: "bullets",
            items: [
              {
                lead: "De dos piezas:",
                text: "un único aro lateral partido, con un corte que permite abrirlo ligeramente para calzarlo dentro de la canaleta.",
              },
              {
                lead: "De tres piezas:",
                text: "un aro lateral continuo retenido en su sitio por un anillo traba partido independiente.",
              },
            ],
          },
          {
            type: "image",
            src: "/images/revista/articulos/aro-traba-detalle.jpg",
            alt: "Primer plano del corte y muesca en el aro traba oxidado dentro de la canaleta de una llanta antigua de camión",
            caption:
              "Primer plano del corte del aro traba asentado en la canaleta exterior. Cuando hay óxido, tierra o deformación en este canal, el anillo no termina de calzar.",
          },
          {
            type: "paragraph",
            text: "Estas ruedas fueron equipo estándar durante décadas en camiones medianos y pesados, colectivos, vehículos militares y maquinaria agrícola, y muchas todavía siguen trabajando. ¿Son peligrosas? Durante el inflado, sin ninguna duda: un aro mal calzado, doblado, afinado por la corrosión o perteneciente a otro modelo puede salir disparado al subir la presión. La gran diferencia con la RH-5° es que el aro está afuera, donde un técnico capacitado puede verlo, limpiar la canaleta y verificar el asiento antes de inflar dentro de la jaula.",
          },
        ],
      },
      {
        id: "por-que-explotan",
        heading: "¿Por qué explotan las llantas partidas?",
        blocks: [
          {
            type: "paragraph",
            text: "Porque una cubierta inflada es, literalmente, un recipiente a presión, y en una rueda multipieza una de las paredes que contiene toda esa energía es una pieza suelta de acero.",
          },
          {
            type: "paragraph",
            text: "En una llanta moderna de una sola pieza, la pestaña que sujeta el talón forma parte del mismo cuerpo metálico: no puede desprenderse. En una multipieza, el aire comprimido empuja el talón hacia afuera contra un aro cuya única sujeción es el encastre en la canaleta. Si el aro está bien apoyado en toda su circunferencia, la propia presión lo afirma. Si falla un solo tramo, la presión lo expulsa.",
          },
          {
            type: "paragraph",
            text: "Las cinco causas más frecuentes de desprendimiento son siempre las mismas:",
          },
          {
            type: "bullets",
            items: [
              {
                lead: "Óxido y suciedad en la canaleta:",
                text: "las escamas de herrumbre impiden que el anillo baje hasta el fondo de su alojamiento.",
              },
              {
                lead: "Aro doblado o forzado:",
                text: "un aro que fue palanqueado de más y quedó revirado ya no apoya parejo en los 360 grados.",
              },
              {
                lead: "Piezas mezcladas:",
                text: "aros y bases de distintos fabricantes pueden parecer idénticos a simple vista pero no traban con el mismo ángulo.",
              },
              {
                lead: "Rodar pinchada o con muy baja presión:",
                text: "al desinflarse el neumático, el talón se mueve y desplaza el aro; el accidente ocurre cuando alguien vuelve a darle aire sin desarmar ni inspeccionar.",
              },
              {
                lead: "Daños o reparaciones caseras:",
                text: "una pieza fisurada, soldada o calentada con soplete perdió su temple y no sirve más.",
              },
            ],
          },
          {
            type: "paragraph",
            text: "Fijate en qué momento suceden casi todos los accidentes: mientras se infla, se manipula o se desmonta la rueda, con la persona parada justo frente a la cara del aro. Por eso todo protocolo serio gira alrededor de dónde está parado el operario y qué barrera metálica hay en el medio.",
          },
        ],
      },
      {
        id: "son-ilegales",
        heading: "¿Son ilegales las llantas partidas?",
        blocks: [
          {
            type: "paragraph",
            text: "No existe una prohibición penal por poseer un vehículo clásico con llantas multipieza ni una orden de retiro masivo. Lo que sí existe —y es la razón por la que la mayoría de los talleres rechaza tocarlas— son normas estrictas de higiene y seguridad laboral para el servicio de ruedas pesadas (cuyo estándar internacional de referencia es la norma OSHA 29 CFR 1910.177).",
          },
          {
            type: "paragraph",
            text: "Ese protocolo exige condiciones precisas para trabajar una llanta multipieza sin arriesgar vidas:",
          },
          {
            type: "bullets",
            items: [
              {
                lead: "Capacitación específica:",
                text: "el operario debe estar entrenado en el armado, inspección y riesgos de cada diseño.",
              },
              {
                lead: "Jaula de contención homologada:",
                text: "el inflado se hace exclusivamente dentro de una jaula o bastidor capaz de contener las piezas al 150 % de la presión máxima del neumático.",
              },
              {
                lead: "Pico con traba y manguera larga:",
                text: "con válvula en línea para inflar a distancia, siempre fuera de la trayectoria frontal de la rueda.",
              },
              {
                lead: "Desinflado completo previo:",
                text: "se retira el óvulo de la válvula y se vacía todo el aire antes de desmontar. Si rodó al 80 % de presión o menos, se desinfla antes incluso de aflojar las tuercas de la maza.",
              },
              {
                lead: "Prohibido golpear con aire adentro:",
                text: "nunca se martilla ni acomoda un aro mientras la cubierta tenga presión.",
              },
              {
                lead: "Compatibilidad exacta y cero soldaduras:",
                text: "solo piezas emparejadas según tabla del fabricante; cualquier aro picado, torcido o fisurado se descarta y jamás se suelda.",
              },
            ],
          },
          {
            type: "image",
            src: "/images/revista/articulos/jaula-seguridad-inflado.jpg",
            alt: "Jaula metálica de seguridad amarilla y negra para inflado de neumáticos de camión en un taller comercial",
            caption:
              "Jaula de seguridad para inflado en una gomería pesada. La manguera larga permite cargar aire parado a un costado, nunca frente a la cara del aro.",
          },
          {
            type: "paragraph",
            text: "Aunque ese reglamento regula a los talleres y no al propietario en el garaje de su casa, releer la lista deja todo claro: en un garaje particular no hay jaula, no hay tablas de compatibilidad ni inflado remoto. Por eso no es un trabajo para hacer en casa.",
          },
        ],
      },
      {
        id: "las-trabajan-en-gomerias",
        heading: "¿Te las van a trabajar en una gomería común?",
        blocks: [
          {
            type: "paragraph",
            text: "En una gomería de autos particulares casi con seguridad te van a decir que no, y hacen bien: no tienen jaula de contención, ni herramientas de desarme pesado, ni seguro ni entrenamiento para ese tipo de rueda.",
          },
          {
            type: "paragraph",
            text: "Tus opciones reales según el tipo de llanta son estas:",
          },
          {
            type: "bullets",
            items: [
              {
                lead: "Llantas con aro traba:",
                text: "llamá a gomerías de camiones, flotas de transporte o maquinaria agrícola. Muchas siguen armando estos conjuntos a diario. Avisá por teléfono exactamente qué medida y tipo llevás.",
              },
              {
                lead: "Llantas RH-5° de dos mitades:",
                text: "incluso muchas gomerías de camiones las rechazan. Algunas aceptan desarmar una cubierta vieja solo para ayudarte a desechar la llanta, pero muy pocas van a armar e inflar una.",
              },
              {
                lead: "Aros colapsables de autos antiguos:",
                text: "buscá un club de autos clásicos o un taller de restauración. Una desarmadora moderna es la herramienta equivocada y la mayoría de los operarios actuales nunca vio una.",
              },
            ],
          },
          {
            type: "callout",
            tone: "warning",
            title: "Cuidado con los atajos caseros",
            text: "No dejes que nadie te convenza de envolver la rueda con una cadena e inflarla en el piso del patio o la estación de servicio. Una cadena no detiene un aro de acero a alta presión: una cadena no es una jaula.",
          },
        ],
      },
      {
        id: "autos-antiguos",
        heading: "¿Las llantas partidas de los autos de los años 1910 y 1920 son igual de peligrosas?",
        blocks: [
          {
            type: "paragraph",
            text: "Presentan un riesgo muy diferente y considerablemente menor, por lo que no conviene meterlas en la misma categoría que una rueda de camión.",
          },
          {
            type: "paragraph",
            text: "Muchos automóviles de las décadas de 1910 y 1920 —como los Ford T en sus últimos años con rodado 21— usaban un aro desmontable con un solo corte transversal, parecido a un anillo abierto con traba. Para montar la cubierta se colapsaba el aro en espiral con un expansor, se colocaba la goma y luego se lo volvía a abrir hasta encastrar el pestillo.",
          },
          {
            type: "paragraph",
            text: "Tres factores cambian por completo el escenario frente a un camión:",
          },
          {
            type: "bullets",
            items: [
              {
                lead: "No hay aro lateral suelto:",
                text: "no existe un anillo en el borde esperando salir disparado hacia afuera.",
              },
              {
                lead: "Presión baja:",
                text: "estas cubiertas trabajan alrededor de 30 a 35 PSI, una fracción mínima frente a las 70 a 100 PSI de un camión.",
              },
              {
                lead: "Respaldo estructural completo:",
                text: "una vez cerrado el pestillo y abulonado el aro sobre la rueda, queda contenido en todo su perímetro.",
              },
            ],
          },
          {
            type: "paragraph",
            text: "Eso no significa que no requieran cuidado: son aros de acero blando que se tuercen con facilidad, un aro ovalado no traba bien y es muy fácil pellizcar la cámara. Una buena práctica de restauradores experimentados es trabar el aro, inflar apenas unas 10 PSI para asentar el talón, montar y apretar la rueda en el vehículo, y recién ahí completar la presión final.",
          },
        ],
      },
      {
        id: "llantas-aleacion-2-y-3-piezas",
        heading: "¿Las llantas de aleación de 2 y 3 piezas son llantas partidas?",
        blocks: [
          {
            type: "paragraph",
            text: "Solo por una coincidencia de nombre. En mercados como el Reino Unido o Australia se suele llamar «split rims» a las llantas modulares atornilladas de autos deportivos y tuning, y de ahí viene gran parte de la confusión en búsquedas de internet.",
          },
          {
            type: "paragraph",
            text: "Una llanta modular consta de un centro y uno o dos aros (barriles) sellados y unidos entre sí por una corona de bulones de alta resistencia. No hay ningún aro suelto retenido por presión y se arma, infla y balancea como cualquier llanta de aleación actual. La única regla inviolable es idéntica a la de cualquier rueda atornillada: jamás aflojes los bulones perimetrales mientras el neumático tenga aire adentro.",
          },
        ],
      },
      {
        id: "conviene-reemplazar",
        heading: "¿Conviene cambiarlas por llantas modernas de una sola pieza?",
        blocks: [
          {
            type: "paragraph",
            text: "Si pensás usar la camioneta o el camión en la calle o la ruta, en la enorme mayoría de los casos la respuesta es sí. Una llanta de una sola pieza se repara en cualquier gomería del país, acepta neumáticos radiales modernos sin cámara y elimina de raíz la única pieza del vehículo capaz de lastimar gravemente a alguien durante un cambio.",
          },
          {
            type: "table",
            headers: ["Qué vehículo tenés", "Mejor camino", "Qué verificar antes de cambiar"],
            rows: [
              [
                "Pickup de 3/4 o 1 tonelada con llantas RH-5°",
                "Reemplazar por llantas de acero de una sola pieza. No pongas gomas nuevas en las viejas.",
                "Cantidad de bulones, distribución (centro), agujero central, desplazamiento (offset) y despeje de campana.",
              ],
              [
                "Pickup clásica con llantas de aro traba",
                "Reemplazar si la usás seguido; conservar solo para restauración estricta con servicio en gomería pesada.",
                "Las mismas medidas anteriores más la compatibilidad con las tazas originales.",
              ],
              [
                "Camión mediano de 1,5 a 2 toneladas con rodado 20″ multipieza",
                "Conversión a llantas de una pieza tubeless a través de proveedor de ruedas comerciales.",
                "Separación de duales, centrado en maza y tipo de espárragos. Es trabajo de especialista comercial.",
              ],
              [
                "Auto de los años 20 con aros colapsables",
                "Conservar las llantas originales y mantenerlas en buen estado.",
                "Aros redondos y planos, trabas firmes, cámaras y protectores (flaps) nuevos.",
              ],
              [
                "Vehículo de exposición que casi no rueda",
                "Aros traba originales aceptables si los atiende siempre una gomería de camiones.",
                "Revisar estado de canaleta y aro cada vez que se desmonta la cubierta.",
              ],
            ],
          },
          {
            type: "paragraph",
            text: "El cambio a una sola pieza también transforma tus opciones de neumáticos. Una llanta multipieza no es hermética, por lo que te obliga a usar cámara y protector (flap) siempre. Una llanta moderna de una pieza está pensada para cubiertas sin cámara (tubeless), que trabajan más frías en ruta, se consiguen en cientos de medidas actuales y se emparchan sin odiseas.",
          },
          {
            type: "image",
            src: "/images/revista/articulos/comparacion-una-pieza-vs-partida.jpg",
            alt: "Comparación en taller entre una llanta moderna de acero negra de una sola pieza y una llanta antigua oxidada multipieza con aro traba",
            caption:
              "A la izquierda, una llanta moderna de acero de una sola pieza lista para cubiertas tubeless. A la derecha, una llanta antigua multipieza corroída por décadas de humedad.",
          },
        ],
      },
      {
        id: "cuanto-te-cuesta-mantenerlas",
        heading: "Lo que te cuesta cada año seguir con llantas partidas viejas",
        blocks: [
          {
            type: "paragraph",
            text: "Mantener llantas multipieza oxidadas parece más barato el primer día, pero termina saliendo caro en escalones:",
          },
          {
            type: "bullets",
            items: [
              {
                lead: "El vehículo queda parado:",
                text: "ninguna gomería de barrio quiere tocar la rueda, un simple pinchazo te frena días y el proyecto se estanca.",
              },
              {
                lead: "Cada servicio es un viaje especial:",
                text: "tenés que cargar las ruedas hasta un centro de camiones y sumar cámaras y protectores nuevos en cada armado.",
              },
              {
                lead: "Cubiertas vencidas rodando sin aviso:",
                text: "muchas camionetas con estas llantas llevan gomas resecas de 15 o 20 años porque nadie quiere pasar por el trámite de cambiarlas.",
              },
              {
                lead: "Repuestos cada vez más escasos:",
                text: "un aro corroído solo puede reemplazarse por otro exactamente compatible, y ya casi no quedan sanos.",
              },
              {
                lead: "El riesgo que no tiene precio:",
                text: "basta que alguien intente inflar una rueda baja sin jaula para que ocurra una tragedia.",
              },
            ],
          },
          {
            type: "paragraph",
            text: "Un juego de llantas de una sola pieza es un gasto que se hace una sola vez. A partir de ese día, la camioneta vuelve a ser un vehículo normal de mantener.",
          },
        ],
      },
      {
        id: "seis-pasos",
        heading: "Cómo manejar una llanta partida en 6 pasos seguros",
        blocks: [
          {
            type: "steps",
            items: [
              {
                title: "Identificá la llanta antes de tocar la válvula",
                text: "Usá la primera tabla. Buscá el aro con corte en la cara exterior. Si no hay aro afuera y ves una costura central por dentro de la garganta, es una RH-5°.",
              },
              {
                title: "Nunca le agregues aire a una cubierta baja o pinchada",
                text: "Ni para correrla un metro ni para «probar si pierde». Si está desinflada, mové el vehículo en plancha o retirala ya desinflada.",
              },
              {
                title: "Sacale todo el aire antes de aflojar las tuercas",
                text: "Si la goma está muy baja o ves algo raro en el aro, retirá el óvulo de la válvula y dejá que quede completamente en cero antes de sacar la rueda de la maza.",
              },
              {
                title: "Mantenete siempre fuera de la línea de fuego",
                text: "Jamás te pares, arrodilles ni te inclines frente a la cara de una llanta multipieza mientras tenga presión.",
              },
              {
                title: "Llevala al taller correcto",
                text: "Gomería de camiones con jaula para aros traba; especialista en antiguos para aros colapsables. Si es RH-5°, pedí únicamente desarme para descartarla.",
              },
              {
                title: "Definí el futuro del vehículo",
                text: "Si la vas a usar en la calle o la ruta, convertila a llantas de una sola pieza con cubiertas tubeless. Si es pieza de museo, conservala pero siempre atendida en jaula.",
              },
            ],
          },
        ],
      },
    ],
    conclusionParagraphs: [
      "No todas las llantas llamadas «partidas» son iguales ni conllevan el mismo nivel de peligro. La Firestone RH-5° de dos mitades se ganó su fama porque oculta la unión dentro del neumático y hoy lo más sensato es jubilarla. Una llanta con aro traba exterior es un componente industrial legítimo que exige respeto, piezas hermanadas y jaula de inflado obligatoria.",
      "Si estás poniendo una camioneta clásica o un utilitario de trabajo nuevamente en la ruta, la solución definitiva y más práctica es pasar a llantas de una sola pieza y equipar neumáticos radiales modernos sin cámara. Ganás seguridad, mejor frenado y tranquilidad en cada viaje.",
    ],
    keyTakeaways: [
      "Se suele llamar «llanta partida» a tres diseños distintos: la RH-5° de dos mitades, la llanta con aro traba exterior y el aro colapsable de los autos de los años 20.",
      "La Firestone RH-5° es la verdadera «hacedora de viudas»: sus dos mitades se unen por dentro de la cubierta, donde no se puede inspeccionar el encastre.",
      "La RH-5° nunca tuvo una prohibición penal ni recall obligatorio, pero la industria la reemplazó hace décadas por llantas de una pieza.",
      "Las llantas con aro traba solo deben inflarse dentro de una jaula de contención homologada, siguiendo protocolos profesionales de seguridad.",
      "La gran mayoría de los accidentes ocurre durante el inflado o al reinflar una rueda que rodó desinflada.",
      "Las llantas de aleación modulares de 2 y 3 piezas no son llantas partidas de camión, pero nunca deben aflojarse sus bulones perimetrales con aire en la goma.",
      "Para cualquier camioneta que vaya a circular normalmente, migrar a llantas de una sola pieza con cubiertas tubeless es la solución definitiva.",
    ],
    faqs: [
      {
        question: "¿Son ilegales las llantas partidas?",
        answer:
          "No existe una prohibición legal general por tenerlas en un vehículo antiguo. Sin embargo, las normas de seguridad laboral obligan a los talleres a usar jaula de contención, tablas de compatibilidad y mangueras de inflado a distancia, motivo por el cual la mayoría de las gomerías particulares no las trabaja.",
      },
      {
        question: "¿Por qué las gomerías comunes se niegan a repararlas?",
        answer:
          "Porque trabajar una multipieza de forma segura requiere una jaula metálica certificada, equipamiento de inflado remoto y capacitación específica. Las gomerías de autos particulares no cuentan con esa infraestructura; las gomerías de camiones y maquinaria agrícola suelen ser las indicadas.",
      },
      {
        question: "¿Cómo sé a simple vista qué tipo de llanta partida tengo?",
        answer:
          "Mirá la cara exterior de la rueda: si ves un aro de acero perimetral con un corte o muesca, es una llanta con aro traba. Si no hay aro por fuera pero notás una costura elevada por la parte interna de la garganta, corresponde a una RH-5° de dos mitades. Un corte recto con pestillo en un auto de los años 20 indica un aro colapsable.",
      },
      {
        question: "¿Son seguras las llantas con aro traba?",
        answer:
          "Pueden operar con seguridad cuando el aro y la base son compatibles, están limpios y sin corrosión severa, y el inflado se hace dentro de una jaula por personal capacitado. Se vuelven peligrosas cuando el aro está torcido, oxidado, mezclado de otro modelo o cuando se reinfla una cubierta que rodó baja sin revisarla.",
      },
      {
        question: "¿Se pueden montar neumáticos sin cámara (tubeless) en llantas partidas?",
        answer:
          "No. Una llanta multipieza no es estanca y pierde aire por las uniones, por lo que requiere obligatoriamente cámara y protector (flap). Para pasar a neumáticos tubeless modernos necesitás llantas de una sola pieza diseñadas para ello.",
      },
      {
        question: "¿Puedo reemplazar mis llantas partidas por llantas modernas de una sola pieza?",
        answer:
          "En la mayoría de los casos sí. Muchas pickups clásicas de 3/4 y 1 tonelada admiten llantas de acero de una sola pieza rodado 16 o 17 verificando cantidad de bulones, distribución, agujero central, offset y despeje de frenos. En camiones con rodado 20 multipieza se realiza conversión a rodado 22.5 tubeless.",
      },
    ],
    ctaTitle: "¿Estás renovando las cubiertas de tu camioneta, SUV o camión?",
    ctaText:
      "En Le Radial SRL te asesoramos con medidas reales para autos, pickups, utilitarios, camiones y maquinaria agrícola, con stock en primeras marcas y envío gratis a todo el país desde 1 unidad.",
    ctaWhatsappText:
      "Hola Le Radial, leí la nota sobre llantas partidas en la Revista y quiero consultar por cubiertas para mi vehículo.",
  },
];

export const REVISTA_ARTICLES: RevistaArticle[] = [
  ...LANZAMIENTOS_ESPECIALES_1,
  ...LANZAMIENTOS_ESPECIALES_2,
  ...DICIEMBRE_2026_PARTE_1,
  ...DICIEMBRE_2026_PARTE_2,
  ...EDICION_BASE,
];

export function getRevistaArticle(slug: string): RevistaArticle | undefined {
  return REVISTA_ARTICLES.find((a) => a.slug === slug);
}
