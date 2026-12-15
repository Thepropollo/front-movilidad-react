interface ShowFinishedToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

/** Control para mostrar registros finalizados/cerrados (ocultos por defecto en listas). */
export default function ShowFinishedToggle({
  checked,
  onChange,
  label = 'Mostrar finalizadas',
}: ShowFinishedToggleProps) {
  return (
    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
      <input
        type="checkbox"
        className="w-4 h-4"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
