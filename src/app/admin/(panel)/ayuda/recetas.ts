// Guía "¿Cómo hago…?" del panel (Raúl, 29-11-2026): todo lo común paso a paso, para manejar
// la tienda sin ayuda. Cuando cambie un botón o una pantalla del panel, actualizar aquí también.

export type Topic = "pedidos" | "precios" | "productos" | "plata";

export const TOPICS: Record<Topic, { label: string; color: string; soft: string; emoji: string }> = {
  pedidos: { label: "Pedidos y despachos", color: "#16a34a", soft: "#dcfce7", emoji: "📦" },
  precios: { label: "Precios y descuentos", color: "#7c3aed", soft: "#ede9fe", emoji: "🏷️" },
  productos: { label: "Productos", color: "#ea580c", soft: "#ffedd5", emoji: "💻" },
  plata: { label: "Plata y cuentas", color: "#0284c7", soft: "#e0f2fe", emoji: "💰" },
};

export type Recipe = {
  id: string;
  topic: Topic;
  title: string;
  // Palabras extra para que el buscador la encuentre aunque se escriba distinto.
  keywords: string;
  steps: string[];
  tip?: string;
  warn?: string;
  link?: { href: string; label: string };
};

export const RECIPES: Recipe[] = [
  // ───────────── Pedidos y despachos ─────────────
  {
    id: "confirmar-transferencia",
    topic: "pedidos",
    title: "Me llegó una transferencia: confirmar el pago",
    keywords: "pagado pago transferencia comprobante banco confirmar pendiente",
    steps: [
      "Revisa en el banco que llegó la plata. El asunto trae el número del pedido (por ejemplo #1A2B3C4D).",
      "Entra a Pedidos y abre ese pedido (sale como \"Pendiente de pago\").",
      "Compara el monto del banco con el total del pedido.",
      "En el cuadro \"Estado\" elige \"Pagado\" y apreta Guardar.",
      "Listo: al cliente le llega solo el correo \"¡Recibimos tu pago!\" y el stock baja en 1.",
    ],
    tip: "Si el cliente te manda el comprobante por WhatsApp, igual revisa el banco antes de marcar Pagado: un pantallazo se puede falsificar.",
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },
  {
    id: "pedido-manual",
    topic: "pedidos",
    title: "Vendí por WhatsApp, Marketplace o en persona: anotar el pedido",
    keywords: "pedido manual venta fuera web whatsapp marketplace mercado libre persona cliente agregar a mano anotar",
    steps: [
      "Entra a Pedidos y apreta \"＋ Nuevo pedido manual\".",
      "Elige por dónde llegó (WhatsApp, Marketplace…) y el día de la venta.",
      "Escribe el nombre del cliente. El celular, correo y dirección son opcionales, pero sirven para la garantía.",
      "Elige el equipo y escribe el precio real al que lo vendiste (con IVA).",
      "Marca en qué va: Esperando pago, Pagado, Enviado o Entregado.",
      "Si ya lo habías anotado en la Caja como \"Venta fuera de la web\", elige esa venta para unirla. Si no, deja \"No, anótala ahora\".",
      "Elige si le mandamos los correos automáticos y apreta Guardar pedido.",
    ],
    tip: "Con \"No, anótala ahora\" el pedido se suma solo a la Caja (como una compra de la web) y baja el stock: no lo registres otra vez en Registrar movimiento.",
    warn: "Si la venta ya estaba en la Caja y eliges \"No, anótala ahora\", se cuenta dos veces y el stock baja dos veces.",
    link: { href: "/admin/pedidos/nuevo", label: "Nuevo pedido manual" },
  },
  {
    id: "comprobante",
    topic: "pedidos",
    title: "El cliente subió su comprobante",
    keywords: "comprobante transferencia foto pdf subio cliente pago",
    steps: [
      "Te llega un correo \"Comprobante recibido\" y en Pedidos el pedido sale con la etiqueta verde \"🧾 Subió comprobante\".",
      "Abre el pedido: arriba ves la foto o el PDF del comprobante.",
      "Revisa en el banco que la plata llegó de verdad.",
      "Si llegó, cambia el estado a \"Pagado\" y Guardar (ver \"Me llegó una transferencia\").",
    ],
    warn: "El comprobante NO confirma el pago solo. Marca Pagado únicamente cuando veas la plata en la cuenta.",
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },
  {
    id: "sigue-tu-pedido",
    topic: "pedidos",
    title: "El cliente pregunta en qué va su pedido",
    keywords: "seguimiento donde va pedido estado cliente pregunta sigue tu pedido",
    steps: [
      "El cliente tiene un botón \"Sigue tu pedido\" en sus correos, que muestra en qué va: recibido, pagado, en camino, entregado.",
      "También puede entrar a terc.cl/seguimiento y escribir su número de pedido y su correo.",
      "Lo que ve depende de lo que tú marques en el panel: por eso es importante cambiar el estado y poner el código de seguimiento.",
    ],
    tip: "Si te pregunta por WhatsApp, mándale terc.cl/seguimiento.",
  },
  {
    id: "despachar",
    topic: "pedidos",
    title: "Despaché el equipo: mandar el código de seguimiento",
    keywords: "envio enviado despacho seguimiento tracking codigo courier shipit starken chilexpress",
    steps: [
      "Entra a Pedidos y abre el pedido (debe estar \"Pagado\").",
      "Escribe el código del courier en \"Código de seguimiento del envío\". Si lo llevas tú en la RM, escribe algo como \"Entrega directa TERC\".",
      "En \"Estado\" elige \"Enviado\" y apreta Guardar.",
      "Al cliente le llega solo el correo \"Tu pedido va en camino\" con el código.",
    ],
    warn: "El correo de envío solo sale si hay código escrito. Sin código, el pedido cambia a Enviado pero el cliente no se entera.",
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },
  {
    id: "entregado",
    topic: "pedidos",
    title: "El cliente ya recibió su equipo",
    keywords: "entregado recibio llego reseña opinion",
    steps: [
      "Abre el pedido en Pedidos.",
      "En \"Estado\" elige \"Entregado\" y apreta Guardar.",
      "Al cliente le llega el correo \"¡Llegó tu pedido! ¿Cómo te fue?\" y, más adelante, los correos de seguimiento de la garantía.",
    ],
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },
  {
    id: "reenviar-correo",
    topic: "pedidos",
    title: "Al cliente no le llegó un correo",
    keywords: "correo email reenviar no llego spam",
    steps: [
      "Pídele que revise la carpeta de spam o promociones.",
      "Abre el pedido en Pedidos y baja hasta \"Correos al cliente\".",
      "Apreta el botón para volver a enviar el correo que le falta (pago, envío o entrega).",
    ],
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },
  {
    id: "webpay",
    topic: "pedidos",
    title: "Alguien pagó con tarjeta (Webpay)",
    keywords: "tarjeta webpay credito debito transbank",
    steps: [
      "No tienes que hacer nada para el pago: el pedido se marca \"Pagado\" solo y el correo sale solo.",
      "Tú solo despachas y cargas el código de seguimiento (ver \"Despaché el equipo\").",
    ],
    tip: "Si hay que devolver un pago con tarjeta, se anula desde el portal de Transbank, no desde el panel.",
  },
  {
    id: "energia-solicitud",
    topic: "pedidos",
    title: "Llegó una solicitud de Energía (batería, inversor…)",
    keywords: "energia solicitud bateria inversor ups esol stock",
    steps: [
      "La solicitud aparece en Pedidos como \"Pendiente de pago\".",
      "Confírmale el stock a Esol antes de que el cliente transfiera, o apenas transfiera.",
      "Cuando veas la plata en el banco, marca el pedido \"Pagado\" (igual que una transferencia normal).",
      "Si Esol no tiene stock: devuélvele el 100 % al cliente, marca el pedido \"Cancelado\" y regístralo en \"Le devolví plata a un cliente\".",
    ],
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },
  {
    id: "no-pago",
    topic: "pedidos",
    title: "Un pedido nunca se pagó",
    keywords: "cancelar anular no pago vencido 48 horas abandonado",
    steps: [
      "Los pedidos por transferencia se guardan 48 horas.",
      "Si pasó ese tiempo, escríbele una vez por WhatsApp para preguntar si sigue interesado.",
      "Si no responde, abre el pedido, elige \"Cancelado\" y Guardar. No pasa nada con el stock porque nunca bajó.",
    ],
    link: { href: "/admin/pedidos", label: "Ir a Pedidos" },
  },

  // ───────────── Precios y descuentos ─────────────
  {
    id: "rebaja-un-cliente",
    topic: "precios",
    title: "Hacerle una rebaja a UN cliente (ej. $10.000 menos)",
    keywords: "descuento rebaja cupon precio especial un cliente bajar 10000 regatear link whatsapp",
    steps: [
      "Entra a Productos, abre el equipo y apreta el botón morado \"Precio especial para un cliente\" (o ve directo a Cupones).",
      "En \"Descuento\" escribe 10000 y al lado elige \"pesos\" (no %). Deja \"Cuántas veces se puede usar\" en 1.",
      "En \"Para quién es\" anota el nombre del cliente y apreta \"Crear cupón\".",
      "Aparece un cuadro morado con el link: apreta \"Mandar por WhatsApp\" (o \"Copiar link\") y mándaselo al cliente.",
      "El cliente abre el link, ve \"Tienes un precio especial\" y el descuento se pone solo en el carrito. Paga en la página como siempre.",
    ],
    tip: "El precio de la tienda no cambia para los demás, y la venta queda registrada con el precio real que pagó. El link también queda en la lista de cupones por si lo pierdes.",
    warn: "Sirve para computadores. En Energía (baterías, inversores) no hay cupones: acuerda el monto con el cliente por WhatsApp.",
    link: { href: "/admin/cupones", label: "Ir a Cupones" },
  },
  {
    id: "bajar-precio",
    topic: "precios",
    title: "Cambiar el precio de un producto para todos",
    keywords: "precio cambiar bajar subir editar valor",
    steps: [
      "Entra a Productos y busca el producto.",
      "Apreta Editar.",
      "Cambia \"Precio de venta con IVA (CLP)\". Es el precio por transferencia; el de tarjeta (4 % más) se calcula solo.",
      "Mira el margen que aparece al lado para no quedar perdiendo, y apreta Guardar. La tienda cambia al tiro.",
    ],
    tip: "Para productos de Energía también puedes cambiarlo directo en \"Tabla de precios\", donde ves al lado el precio de Esol y de otras tiendas.",
    link: { href: "/admin/productos", label: "Ir a Productos" },
  },
  {
    id: "oferta",
    topic: "precios",
    title: "Poner una oferta con el precio tachado",
    keywords: "oferta tachado black friday promocion descuento porcentaje cuenta regresiva",
    steps: [
      "Entra a Productos, busca el producto y apreta Editar.",
      "En \"Precio antes, para ofertas\" pon el precio al que lo vendías antes.",
      "En \"Precio de venta con IVA\" pon el precio rebajado.",
      "Opcional: \"Último día de la oferta\" (muestra cuenta regresiva y vuelve solo al precio de antes) y \"Nombre de la oferta\".",
      "Apreta Guardar. La tienda muestra el precio tachado y el % de descuento.",
    ],
    warn: "El precio de antes tiene que ser real (uno al que de verdad lo vendías). Inventarlo es publicidad engañosa y SERNAC puede multar.",
    link: { href: "/admin/productos", label: "Ir a Productos" },
  },
  {
    id: "envio-gratis",
    topic: "precios",
    title: "Regalar el envío a un cliente",
    keywords: "envio gratis cupon regiones despacho regalar",
    steps: [
      "Entra a Cupones, cuadro \"Envío gratis por 24 horas\".",
      "Anota para quién es y crea el cupón.",
      "Mándale el código: sirve una sola vez y vence en 24 horas.",
    ],
    tip: "En la Región Metropolitana el envío ya es gratis para todos; esto sirve para regiones.",
    link: { href: "/admin/cupones", label: "Ir a Cupones" },
  },

  // ───────────── Productos ─────────────
  {
    id: "ocultar",
    topic: "productos",
    title: "Ocultar un producto sin borrarlo",
    keywords: "ocultar esconder pausar sin stock visible borrar eliminar",
    steps: [
      "Entra a Productos, busca el producto y apreta Editar.",
      "Desmarca \"Visible en la tienda\" y apreta Guardar.",
      "Para volver a mostrarlo, marca la casilla otra vez.",
    ],
    tip: "Mejor ocultar que borrar: si lo borras se pierde su historia (ventas, costo, fotos).",
    link: { href: "/admin/productos", label: "Ir a Productos" },
  },
  {
    id: "stock",
    topic: "productos",
    title: "Cambiar cuántos quedan (stock)",
    keywords: "stock cantidad unidades quedan inventario agotado",
    steps: [
      "Entra a Productos, busca el producto y apreta Editar.",
      "Cambia \"Stock\" y apreta Guardar.",
      "Con stock 0 la tienda lo muestra agotado y nadie lo puede comprar.",
    ],
    tip: "Las ventas por la web y las que registras en \"Vendí fuera de la web\" bajan el stock solas. Energía usa 999 (sin límite) porque se pide a Esol.",
    link: { href: "/admin/productos", label: "Ir a Productos" },
  },
  {
    id: "nuevo-producto",
    topic: "productos",
    title: "Publicar un equipo nuevo",
    keywords: "nuevo producto publicar agregar subir equipo computador foto",
    steps: [
      "Entra a Productos y apreta \"Nuevo producto\".",
      "Completa nombre, marca, categoría, grado y la descripción.",
      "Pon el \"Costo neto\" (lo que pagas al proveedor sin IVA) y el \"Precio de venta con IVA\". Mira que el margen quede bien.",
      "Sube la foto principal y, si tienes, más fotos.",
      "Pon garantía en meses y stock, deja marcado \"Visible en la tienda\" y apreta Guardar.",
    ],
    tip: "Si es del proveedor y no lo tienes en la casa, marca \"Del proveedor\" para que la tienda sepa que se pide al comprar.",
    link: { href: "/admin/productos/nuevo", label: "Crear producto" },
  },
  {
    id: "cerrar-tienda",
    topic: "productos",
    title: "Cerrar las compras por unos días",
    keywords: "cerrar tienda vacaciones pausar compras abrir",
    steps: [
      "Entra a Inicio.",
      "Usa el interruptor \"La tienda está abierta\" para cerrarla. La tienda sigue visible, pero no deja comprar.",
      "Vuelve a apretarlo para abrir.",
    ],
    warn: "Si tienes campañas de Google o Meta prendidas, páusalas también, o pagarás por clics de gente que no puede comprar.",
    link: { href: "/admin", label: "Ir a Inicio" },
  },

  // ───────────── Plata y cuentas ─────────────
  {
    id: "venta-fuera",
    topic: "plata",
    title: "Vendí por WhatsApp o en persona",
    keywords: "venta whatsapp persona fuera de la web registrar boleta factura efectivo",
    steps: [
      "Entra a Inicio y apreta \"Registrar movimiento\".",
      "Elige \"Vendí fuera de la web\".",
      "Elige el equipo vendido, el monto que te pagaron y sube la boleta o factura.",
      "Guarda. El stock baja solo y la venta suma en \"¿Gané o perdí?\".",
    ],
    warn: "Las ventas hechas en la página (transferencia o tarjeta) ya cuentan solas. No las registres de nuevo aquí o quedarán dobles.",
    link: { href: "/admin/registrar?tipo=venta", label: "Registrar venta" },
  },
  {
    id: "gasto",
    topic: "plata",
    title: "Pagué algo (publicidad, cajas, envío, hosting)",
    keywords: "gasto pague publicidad google meta cajas envio hosting boleta",
    steps: [
      "Entra a Inicio y apreta \"Registrar movimiento\".",
      "Elige \"Pagué un gasto\" y el tipo (Publicidad, Envíos, Cajas…).",
      "Escribe el monto, sube la boleta o factura y guarda.",
    ],
    tip: "Si lo pagaste con la tarjeta de tu papá (por ejemplo Google Ads), marca \"Lo pagó la tarjeta de mi papá\": no resta de tu caja pero suma a lo que le debes.",
    link: { href: "/admin/registrar?tipo=gasto", label: "Registrar gasto" },
  },
  {
    id: "compra-equipos",
    topic: "plata",
    title: "Le compré equipos al proveedor",
    keywords: "compra proveedor equipos factura costo",
    steps: [
      "Entra a Inicio y apreta \"Registrar movimiento\".",
      "Elige \"Compré equipos para vender\".",
      "Escribe el monto, sube la factura del proveedor y guarda.",
    ],
    link: { href: "/admin/registrar?tipo=compra", label: "Registrar compra" },
  },
  {
    id: "devolver-cliente",
    topic: "plata",
    title: "Le devolví plata a un cliente",
    keywords: "devolucion reembolso retracto cliente nota de credito",
    steps: [
      "Haz la transferencia de vuelta al cliente.",
      "Entra a Inicio, \"Registrar movimiento\" y elige \"Le devolví plata a un cliente\".",
      "Escribe el monto y sube la nota de crédito si hubo boleta o factura.",
      "Abre el pedido en Pedidos y cámbialo a \"Cancelado\".",
    ],
    link: { href: "/admin/registrar?tipo=devolucion", label: "Registrar devolución" },
  },
  {
    id: "como-voy",
    topic: "plata",
    title: "¿Cómo voy este mes y cuánto le debo a mi papá?",
    keywords: "ganancia resultado mes deuda papa prestamo plan caja",
    steps: [
      "\"Plan del mes\": si el mes cubre los gastos y cuánto le debes a tu papá (préstamo + su tarjeta).",
      "\"¿Gané o perdí?\": ventas menos costo de los equipos menos gastos, mes a mes.",
      "\"Caja\": toda la plata que entró y salió, una por una.",
    ],
    link: { href: "/admin/plan", label: "Ir a Plan del mes" },
  },
];

// Cosas que todavía conviene pedirle a Claude (no tienen botón en el panel).
export const ASK_CLAUDE = [
  "Cambiar el diseño o los textos de la tienda (páginas, colores, avisos).",
  "Cargar muchos productos de una vez (por ejemplo, un lote nuevo de Esol).",
  "Cualquier cosa que diga \"correr SQL en Supabase\".",
  "Revisar si un precio, una oferta o una idea de campaña tiene sentido.",
];
