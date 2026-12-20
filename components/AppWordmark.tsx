interface AppWordmarkProps {
  placement: 'sidebar' | 'settings';
}

export function AppWordmark({ placement }: AppWordmarkProps) {
  const inSidebar = placement === 'sidebar';
  const size = inSidebar ? 'text-[1.375rem]' : 'text-4xl';

  return (
    <span
      aria-hidden={inSidebar || undefined}
      className={`block font-['Mona_Sans',sans-serif] font-black not-italic leading-none text-foreground ${size}`}
    >
      PiTTY
    </span>
  );
}

export default AppWordmark;
