// Grado estético del equipo reacondicionado.
export type Grade = "A" | "B" | "C";

export type Product = {
  id: string;
  sku: string; // código propio de TERC, solo números (10001), lo pone la base de datos
  slug: string;
  name: string;
  brand: string;
  category: string;
  grade: Grade;
  price: number; // en pesos chilenos, sin decimales
  list_price: number | null; // precio de un equipo nuevo equivalente, para mostrar el ahorro
  compare_price: number | null; // precio anterior de TERC cuando el equipo está en oferta
  offer_ends_at: string | null; // último día de la oferta (AAAA-MM-DD, hora de Chile), si tiene
  offer_name: string | null; // nombre de la promoción, por ejemplo "3 Días Terqui"
  stock: number;
  on_demand: boolean; // del proveedor: el stock es lo que él informa, no es inversión propia (el cliente no lo ve)
  battery_health: number | null; // porcentaje, si aplica
  warranty_months: number;
  // Oferta con garantía reducida: mientras dure la oferta el equipo trae `offer_warranty_months`
  // y el cliente puede volver a la garantía normal pagando `warranty_extra_price` (pago único).
  offer_warranty_months?: number | null;
  warranty_extra_price?: number | null;
  // Lo calcula la tienda (no está en la base): la extensión que se ofrece en el carrito, si hay.
  warranty_upgrade?: { months: number; price: number } | null;
  description: string;
  tech_sheet?: string | null; // ficha técnica: una línea por dato ("Etiqueta: valor"), "## " abre un grupo
  documents?: string | null; // PDF para descargar, uno por línea: "Ficha técnica | https://…"
  image_url: string | null;
  images: string[]; // fotos extra, en el orden en que se muestran
  // Paquete listo para despachar (con caja, plumavit y cables), para cotizar el envío.
  ship_weight_kg: number | null;
  ship_length_cm: number | null;
  ship_width_cm: number | null;
  ship_height_cm: number | null;
};

// El carrito guarda una copia del nombre y precio solo para mostrarlos.
// Al pagar, el servidor vuelve a leer el precio real desde el catálogo.
export type CartItem = {
  productId: string;
  slug: string;
  name: string;
  price: number;
  quantity: number;
  maxQuantity: number;
  cosmetic?: boolean; // el equipo tiene detalles estéticos leves (grado B o C)
  // Solo para mostrar en el carrito (los carritos guardados antes no los tienen).
  image?: string | null;
  specs?: string; // "Core i7 12ª gen · 16 GB RAM · SSD 512 GB"
  onDemand?: boolean; // del proveedor: cambia la fecha estimada de llegada
  savings?: number | null; // cuánto ahorra frente a uno nuevo, por unidad
  warrantyMonths?: number;
  // Equipos en oferta con garantía reducida: extensión opcional (pago único por unidad).
  warrantyUpgrade?: { months: number; price: number } | null;
  warrantyExtended?: boolean; // el cliente marcó la casilla para extenderla
  // Producto de Energía (TERC 2.1): no se paga en la página, va como solicitud y se paga por transferencia.
  energy?: boolean;
};

// Lo que se cobra por unidad en el carrito: el equipo más la extensión de garantía, si la eligió.
export function cartUnitPrice(item: Pick<CartItem, "price" | "warrantyUpgrade" | "warrantyExtended">) {
  return item.price + (item.warrantyExtended && item.warrantyUpgrade ? item.warrantyUpgrade.price : 0);
}

// Datos completos que solo ve el panel de administración.
export type AdminProduct = Product & {
  cost: number | null;
  active: boolean;
  supplier: string | null; // proveedor de los productos a pedido
  supplier_sku: string | null; // código del producto en la lista del proveedor
  created_at: string;
};

export type OrderStatus = "pending" | "paid" | "failed" | "shipped" | "delivered" | "cancelled";

export type Order = {
  id: string;
  status: OrderStatus;
  customer: Record<string, string>;
  items: {
    product_id: string;
    name: string;
    unit_price: number;
    unit_cost?: number | null; // costo al momento de la venta (pedidos nuevos)
    quantity: number;
    warranty_months?: number; // garantía con la que se vendió (pedidos nuevos)
    warranty_extra?: number; // lo que pagó por unidad por extender la garantía (ya va en unit_price)
    energy?: boolean; // producto de Energía (nuevo, garantía de fábrica)
  }[];
  shipping_zone: string;
  shipping_cost: number;
  subtotal: number;
  total: number;
  payment_id: string | null;
  tracking_code: string | null;
  created_at: string;
  paid_at: string | null;
  paid_email_at?: string | null; // cuándo se envió al cliente el correo de pago recibido
  shipped_email_at?: string | null; // cuándo se envió el correo con el código de seguimiento
  delivered_email_at?: string | null; // cuándo se envió el correo de "¿cómo te fue?"
  delivered_at?: string | null; // cuándo quedó entregado: desde ahí corren los correos de seguimiento
  care_email_at?: string | null; // correo del día 10 (cuidado del equipo)
  referral_email_at?: string | null; // correo del día 30 (código de amigo)
  referral_reward_at?: string | null; // cuándo se premió a quien recomendó, si el pedido usó un código de amigo
  utm: Record<string, string> | null;
  coupon_code?: string | null; // cupón usado en el pedido
  discount?: number; // pesos descontados con el cupón (con IVA); total = subtotal − descuento + envío
  shipping_fund?: number; // lo que trajeron los equipos para el envío (envío gratis en la RM), ya incluido en el subtotal
  shipping_quote?: number | null; // lo que cotizó el courier al pagar
  shipping_real?: number | null; // lo que realmente se le pagó al courier, si se corrigió en el panel
  channel?: string | null; // por dónde llegó la venta (pedidos manuales); vacío = terc.cl
  movement_id?: string | null; // venta fuera de la web en la Caja que respalda este pedido (no se cuenta dos veces)
  emails_off?: boolean; // se anotó a mano sin correos automáticos al cliente
};

// Cupón de descuento para un equipo. Solo lo ve el panel.
export type Coupon = {
  code: string; // en mayúsculas, por ejemplo PRIMERO7
  product_id: string | null; // vacío = sirve para cualquier equipo (códigos de amigo y sus premios)
  kind: "percent" | "amount" | "shipping"; // porcentaje del precio, monto fijo en pesos (con IVA) o envío gratis
  value: number;
  max_uses: number;
  expires_on: string | null; // último día en que sirve (AAAA-MM-DD)
  expires_at?: string | null; // vence a esta hora exacta (cupones de 24 horas)
  note: string;
  active: boolean;
  created_at: string;
  referrer_email?: string | null; // si es el código de amigo de un cliente, su correo
};

export type MovementKind = "ingreso" | "egreso";

// Entrada o salida de plata que no es una venta de la web.
export type Movement = {
  id: string;
  date: string; // AAAA-MM-DD
  kind: MovementKind;
  category: string;
  amount: number; // siempre positivo, en CLP
  description: string;
  campaign_id: string | null;
  doc_type: DocType | null; // documento que respalda el movimiento
  doc_number: string | null;
  supplier: string | null; // proveedor o quien pagó/recibió
  supplier_rut: string | null;
  vat: number | null; // IVA del documento (factura de compra, venta o nota de crédito)
  attachment: string | null; // ruta del archivo en el bucket privado "documentos"
  product_id: string | null; // equipo vendido, en ventas fuera de la web
  unit_cost: number | null; // costo neto de ese equipo al momento de la venta
  apertura?: boolean; // gasto para abrir la tienda: no cuenta en el plan del mes (se devuelve aparte)
  paid_with?: string | null; // "tarjeta_papa": lo pagó la tarjeta del papá (TERC se lo debe)
  created_at: string;
};

export type DocType = "factura" | "boleta" | "otro" | "nota_credito";

export type Campaign = {
  id: string;
  name: string;
  channel: string;
  code: string; // valor de utm_campaign en el enlace del anuncio
  monthly_budget: number | null;
  active: boolean;
  created_at: string;
};

// Costo que se repite en cada venta (caja, relleno, comisión…). Solo lo ve el panel.
export type ExtraCost = {
  id: string;
  name: string;
  category: string | null; // categoría de producto a la que aplica; null = a todos
  amount: number; // pesos sin IVA por cada equipo vendido
  percent: number; // % del precio con IVA (por ejemplo, la comisión de pago)
  note: string;
  active: boolean;
  created_at: string;
};

// Solicitud de "Empresas y cotizaciones". Solo la ve el panel.
export type QuoteKind = "volumen" | "arriendo" | "otro" | "energia";
export type QuoteStatus = "nueva" | "respondida" | "cerrada";

export type Quote = {
  id: string;
  created_at: string;
  name: string;
  company: string | null;
  email: string;
  phone: string | null;
  kind: QuoteKind;
  quantity: number | null;
  message: string;
  status: QuoteStatus;
};
