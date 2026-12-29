import { Star } from 'lucide-react';

export type RatingFieldProps = {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
};

export default function RatingField({ id, label, value, onChange, disabled }: RatingFieldProps) {
  return (
    <fieldset className="rating-field" disabled={disabled} aria-describedby={`${id}-hint`}>
      <legend>{label}</legend>
      <div className="rating-options">
        {[1, 2, 3, 4, 5].map(rating => (
          <label key={rating} className={`rating-option${value === rating ? ' is-selected' : ''}`}>
            <input className="sr-only" type="radio" name={id} value={rating}
              checked={value === rating} onChange={() => onChange(rating)} required
              aria-label={`${rating} de 5 estrellas`} />
            <Star size={26} aria-hidden />
            <span>{rating}</span>
          </label>
        ))}
      </div>
      <p id={`${id}-hint`} className="rating-hint">
        {value ? `${value} de 5 · ${value <= 2 ? 'Necesita atención' : value === 3 ? 'Aceptable' : 'Buen servicio'}` : 'Seleccione una calificación. Puede usar las flechas del teclado.'}
      </p>
    </fieldset>
  );
}
