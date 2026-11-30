import { notFound } from 'next/navigation';

// Cualquier direccion del panel que no exista cae aqui, para que el 404 se
// muestre dentro del panel (con su menu) y no como una pagina suelta.
export default function RutaInexistente() {
  notFound();
}
