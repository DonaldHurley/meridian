import { getLabMeta } from '../utils/labs';
import { BrandLogo } from './BrandLogo';

interface LabBadgeProps {
  lab: string;
  showName?: boolean;
  small?: boolean;
  size?: number;
}

export function LabBadge({ lab, showName = true, small = false, size }: LabBadgeProps) {
  const meta = getLabMeta(lab);
  const logoSize = size ?? (small ? 18 : 22);
  return (
    <span className="lab-badge" title={meta.name}>
      <BrandLogo id={lab} size={logoSize} variant="lab" />
      {showName && <span className="lab-name">{meta.name}</span>}
    </span>
  );
}
