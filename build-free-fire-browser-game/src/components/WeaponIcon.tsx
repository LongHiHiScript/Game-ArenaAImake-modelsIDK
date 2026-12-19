import type { WeaponId } from '../game/types';

interface Props {
  id: WeaponId;
  className?: string;
}

export function WeaponIcon({ id, className = 'w-14 h-6' }: Props) {
  switch (id) {
    case 'mp40':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 9h8v3H6zM14 8h34v6H14zM48 9.5h20v3H48zM68 9h4v4h-4zM36 14h5l-2 11h-4.5zM18 14h6l-4 10h-4.5zM26 5h10v3H26z" />
        </svg>
      );
    case 'm4a1':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 10h12v6H9l-3 5H3V10zM15 8h28v7H15zM43 9h14v5H43zM57 10.5h16v2.6H57zM73 9.5h4v4.5h-4zM60 5l4 5h-4V5zM22 4h16v4H22zm3 1.5v1.5h10v-1.5H25zM34 15h6l3 10h-5.5zM18 15h6l-3 9h-4.5z" />
        </svg>
      );
    case 'scar':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 9l10-1v11l-10 2V9zM14 7h40v8H14zM54 9.5h17v3H54zM71 8.5h4v5h-4zM38 15h6l2 10h-5.5zM20 15h6l-3 9h-5zM22 4h18v3H22z" />
        </svg>
      );
    case 'ak47':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 11l14-2v7L6 22l-3-2v-9zM17 8h24v7H17zM41 9h15v5H41zM44 7h10v2H44zM56 10.2h18v2.6H56zM74 9h3v5h-3zM67 6h2.5v4.2H67zM34 15h6.5l4.5 11H39l-5-11zM19 15h5.5l-3.5 9.5h-4.5z" />
        </svg>
      );
    case 'm1887':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M5 12l13-3h10v7H19l-8 7-6-4zM28 9h43v2.6H28zM28 12.6h43v2.6H28zM36 15.2h16v3.2H36zM23 16h7v3.5h-7z" />
        </svg>
      );
    case 'groza':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 8h39v8H12zM14 16h6l-2 9h-5.5zM26 16h6l1.5 9h-5.5zM51 9h22v5H51zM24 3h20v3H24zM26 6h3v2h-3zM39 6h3v2h-3zM6 9h6v9H6z" />
        </svg>
      );
    case 'awm':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M2 10h16v7h-5l-3 5H2V10zm5 2.5v3h5v-3H7zM18 10h27v6H18zM45 11.2h28v2.6H45zM73 10.2h5v4.6h-5zM31 16h6v6h-6zM21 16h5l-3 7h-4zM22 4.5h18v3.2H22zM20 3.8h3v4.6h-3zM39 3.8h4v4.6h-4zM28 7.7h2.5V10H28zM34 7.7h2.5V10H34z" />
        </svg>
      );
    case 'gatling':
      return (
        <svg viewBox="0 0 80 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M10 8h22v10H10zM14 4h18v2.5H14zM14 6.5h2.5V8H14zM29 6.5h2.5V8H29zM14 18h14a3 3 0 0 1 0 6H14a3 3 0 0 1 0-6zM32 9h40v2.1H32zM32 12h40v2.1H32zM32 15h40v2.1H32zM48 8h3.5v10H48zM66 8h3.5v10H66zM5 11h5v5H5z" />
        </svg>
      );
  }
}
