import { Link } from 'react-router-dom';

interface BrandProps {
  to?: string;
  detail?: string;
}

export default function Brand({ to = '/', detail = 'BUILDING FUTURE LEADERS' }: BrandProps) {
  return <Link className="brand" to={to}>
    <img className="brand-logo" src="/images/coriander-logo.png" alt="Coriander Seed College logo" />
    <span className="brand-copy"><b>Coriander School</b><small>{detail}</small></span>
  </Link>;
}
