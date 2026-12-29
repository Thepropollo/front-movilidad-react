import { formatDateTimeReadable } from '@/lib/datetime';
import {
  FUND_DECLARATION_DECLARED,
  FUND_DECLARATION_PENDING,
  FUND_DECLARATION_STATUS_LABEL,
  labelOf,
} from '@/lib/labels';

interface FundDeclarationBadgeProps {
  acceptedAt?: string | null;
  amount?: number | string | null;
}

/** Badge de constancia de fondos con monto proyectado y vista previa de la declaración. */
export default function FundDeclarationBadge({ acceptedAt, amount }: FundDeclarationBadgeProps) {
  const declared = Boolean(acceptedAt);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <span className={`sgv-badge ${declared ? 'is-ok' : 'is-warn'}`}>
        {labelOf(
          FUND_DECLARATION_STATUS_LABEL,
          declared ? FUND_DECLARATION_DECLARED : FUND_DECLARATION_PENDING
        )}
      </span>
      <span>Monto proyectado: <span className="font-semibold text-slate-800">USD {Number(amount ?? 0).toFixed(2)}</span></span>
      {acceptedAt && (
        <span className="text-slate-500">
          · Declarada el {formatDateTimeReadable(acceptedAt.replace(' ', 'T'))}
        </span>
      )}
    </div>
  );
}
