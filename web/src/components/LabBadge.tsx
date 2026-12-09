import { getLabMeta } from '../utils/labs';

interface LabBadgeProps {
  lab: string;
  showName?: boolean;
  small?: boolean;
}

export function LabBadge({ lab, showName = true, small = false }: LabBadgeProps) {
  const meta = getLabMeta(lab);
  return (
    <span className="lab-badge" title={meta.name}>
      <span
        className={`lab-mark${small ? ' lab-mark-sm' : ''}`}
        style={{ backgroundColor: meta.color }}
        aria-hidden="true"
      >
        {meta.abbr}
      </span>
      {showName && <span className="lab-name">{meta.name}</span>}
    </span>
  );
}
