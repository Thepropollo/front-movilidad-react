import { useMemo } from 'react';
import {
  CalendarDays,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_EXPERIENCE } from '../../config/roleExperience';
import type { RoleId } from '../../config/roles';
import OperationalDashboard from './OperationalDashboard';

type Props = {
  focusRoles: RoleId[];
  title: string;
};

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function RoleHomePage({ focusRoles, title }: Props) {
  const { user, roleIds } = useAuth();
  const active = focusRoles.filter((r) => roleIds.includes(r));
  const focusRole = (active[0] || roleIds[0]) as RoleId | undefined;
  const experience = focusRole ? ROLE_EXPERIENCE[focusRole] : undefined;

  const today = useMemo(
    () =>
      new Intl.DateTimeFormat('es-EC', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  return (
    <section className="role-home" aria-labelledby="role-home-title">
      <header className="sg-page-head">
        <div>
          <p className="sg-kicker">
            {greeting()}{user?.first_name ? `, ${user.first_name}` : ''}
          </p>
          <h1 id="role-home-title">{title}</h1>
          {experience && <p className="sg-lead">{experience.promise}</p>}
        </div>
        <div className="sg-page-head-aside">
          <span className="sg-chip">
            <CalendarDays size={15} aria-hidden="true" />
            <span style={{ textTransform: 'capitalize' }}>{today}</span>
          </span>
        </div>
      </header>


      <OperationalDashboard focusRole={focusRole} />
    </section>
  );
}
