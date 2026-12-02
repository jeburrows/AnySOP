import type { ReactNode } from "react";

const base = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const svg = (children: ReactNode) => <svg {...base} aria-hidden>{children}</svg>;

export const Icons = {
  select: svg(<path d="M5 3l14 7-6 2-2 6z" />),
  rect: svg(<rect x="4" y="6" width="16" height="12" rx="1.5" />),
  oval: svg(<ellipse cx="12" cy="12" rx="8" ry="6" />),
  highlight: svg(<><path d="M4 20h7" /><path d="M14.5 4.5l5 5L10 19l-5 0 0-5z" fill="currentColor" fillOpacity=".25" /></>),
  line: svg(<><path d="M5 19L19 5" /><path d="M10 5h9v9" /></>),
  text: <svg {...base} aria-hidden><text x="3" y="17" fontSize="14" fontWeight="700" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif">Aa</text></svg>,
  badge: svg(<><circle cx="12" cy="12" r="8.5" /><path d="M10.5 9.5L12.5 8v8" /></>),
  blur: svg(<path d="M12 3.5C9 8 6.5 10.8 6.5 14a5.5 5.5 0 0011 0c0-3.2-2.5-6-5.5-10.5z" />),
  crop: svg(<><path d="M7 3v13a1 1 0 001 1h13" /><path d="M3 7h13a1 1 0 011 1v13" /></>),
  undo: svg(<><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></>),
  redo: svg(<><path d="M15 14l5-5-5-5" /><path d="M20 9H10a6 6 0 000 12h3" /></>),
  trash: svg(<><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></>),
  front: svg(<><rect x="4" y="4" width="10" height="10" rx="1.5" /><rect x="10" y="10" width="10" height="10" rx="1.5" fill="currentColor" fillOpacity=".3" /></>),
  back: svg(<><rect x="4" y="4" width="10" height="10" rx="1.5" fill="currentColor" fillOpacity=".3" /><rect x="10" y="10" width="10" height="10" rx="1.5" /></>),
  check: svg(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  x: svg(<path d="M6 6l12 12M18 6L6 18" />),
  newDoc: svg(<><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /><path d="M12 12v5M9.5 14.5h5" /></>),
  open: svg(<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />),
  save: svg(<><path d="M7 4h7l4 4v11a1 1 0 01-1 1H7a1 1 0 01-1-1V5a1 1 0 011-1z" /><path d="M9 4v5h6V4" /><path d="M9 20v-6h6v6" /></>),
  saveAs: svg(<><path d="M12 4v10" /><path d="M8 10l4 4 4-4" /><path d="M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3" /></>),
  export: svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7.5v8" /><path d="M8.5 12.5l3.5 3.5 3.5-3.5" /></>),
  plus: svg(<path d="M12 5v14M5 12h14" />),
  palette: svg(<><path d="M12 3a9 9 0 100 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 004-4c0-4.4-4-7.8-9-7.8z" /><circle cx="7.5" cy="11" r="1" fill="currentColor" /><circle cx="10" cy="7" r="1" fill="currentColor" /><circle cx="14.5" cy="7" r="1" fill="currentColor" /></>),
  image: svg(<><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5" /></>),
};
