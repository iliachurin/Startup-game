const paths: Record<string, string> = {
  office: 'M3 21h18M5 21V5l7-2v18M19 21V9l-7-2M8 8h1M8 12h1M8 16h1',
  company: 'M4 8h16v12H4zM9 8V4h6v4M4 13h16',
  finance: 'M4 20V10M10 20V4M16 20v-7M3 20h18',
  staff: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6',
  supply: 'M2 6h11v10H2zM13 10h5l3 3v3h-8M6 19a2 2 0 1 0 0-.1M17 19a2 2 0 1 0 0-.1',
  production: 'M3 21V9l6 4V9l6 4V3h6v18z',
  marketing: 'M4 10v4h3l10 5V5L7 10zM20 9v6',
  growth: 'M3 17l6-6 4 4 8-9M15 6h6v6',
  news: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5',
  research: 'M9 3h6M10 3v6l-6 11h16L14 9V3M7 15h10',
  shop: 'M5 11V6h14v5M3 11h18v6H3zM5 17v3M19 17v3',
  market: 'M3 9l2-5h14l2 5M4 9v11h16V9M9 20v-6h6v6',
  tasks: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
  branch: 'M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};

export function Icon({ name }: { name: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 3 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
