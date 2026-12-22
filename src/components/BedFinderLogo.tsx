interface BedFinderLogoProps {
  className?: string;
}

export function BedFinderLogo({ className = 'w-8 h-8' }: BedFinderLogoProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#0B63CE" />
      <path
        d="M7 24V15C7 14.17 7.67 13.5 8.5 13.5H11.5C12.33 13.5 13 14.17 13 15V18H27C28.1 18 29 18.9 29 20V24"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M7 22H29" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M21.5 9.5V14.5M19 12H24" stroke="#BFDBFE" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
