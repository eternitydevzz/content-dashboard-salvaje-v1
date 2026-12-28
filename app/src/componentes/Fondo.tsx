// 5B.3 · Fondo de la marca (marca.css): luces siempre; la bandera, solo si no hay marca propia. Va como hijo directo de <body>.
export function Fondo({ propia = false }: { propia?: boolean }) {
  return (
    <>
      <div className="fondo" aria-hidden="true"><i /><i /><i /><i /></div>
      {!propia && <div className="bandera" aria-hidden="true" />}
    </>
  );
}
