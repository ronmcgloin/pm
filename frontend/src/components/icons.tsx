import type { ReactNode } from "react";

const Icon = ({ size = 16, children }: { size?: number; children: ReactNode }) => (
  <svg aria-hidden="true" className="shrink-0" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

export const ChatIcon = () => (
  <Icon size={20}>
    <path d="M7 4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-7l-6 3v-5a4 4 0 0 1-1-2V8a4 4 0 0 1 4-4Z" />
    <path d="M8 10h8m-8 4h5" />
  </Icon>
);

export const CloseIcon = () => (
  <Icon size={20}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Icon>
);

export const EditIcon = () => (
  <Icon>
    <path d="m4 20 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" />
    <path d="m14.5 6.5 3 3" />
  </Icon>
);

export const DeleteIcon = () => (
  <Icon>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" />
  </Icon>
);

export const AddIcon = () => (
  <Icon>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const Logo = () => (
  <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-start justify-center gap-1 rounded-xl bg-[var(--navy-dark)] pt-3">
    <span className="h-5 w-1.5 rounded-full bg-[var(--accent-yellow)]" />
    <span className="h-3 w-1.5 rounded-full bg-white" />
    <span className="h-4 w-1.5 rounded-full bg-[var(--primary-blue)]" />
  </div>
);
