// Mensaje que acompaña al link de precio especial cuando se manda por WhatsApp.
export function couponMessage(productName: string): string {
  return `¡Hola! Te dejo tu precio especial para el ${productName}. Entra a este link y el descuento se aplica solo en el carrito:`;
}
