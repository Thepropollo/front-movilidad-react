import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import RatingField from '../src/features/trips/components/RatingField';
import ConfirmModal from '../src/components/ConfirmModal';
import '../src/styles/index.css';
export default function Fixture() {
  const [value, setValue] = useState(0);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return <main className="p-6 max-w-xl mx-auto"><h1 className="text-xl font-bold">Prueba aislada de controles SIGMOV</h1>
    <p className="my-4">Datos de demostración. Esta pantalla no crea evaluaciones ni pagos.</p>
    <form onSubmit={e => { e.preventDefault(); setOpen(true); }}>
      <RatingField id="driver" label="Calificación del conductor" value={value} onChange={setValue} disabled={saved}/>
      <button className="btn btn-primary mt-4" type="submit" disabled={saved}>Revisar evaluación</button>
    </form>
    <ConfirmModal isOpen={open} title="Confirmar evaluación de prueba" message={<p>Conductor: {value}/5. Puede volver a revisar antes de guardar.</p>}
      confirmLabel="Guardar prueba" cancelLabel="Volver a revisar" onConfirm={() => {setOpen(false);setSaved(true);}} onCancel={() => setOpen(false)}/>
    {saved && <p role="status" className="mt-4">Prueba completada: {value}/5. No se enviaron datos al servidor.</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Fixture/></React.StrictMode>);
